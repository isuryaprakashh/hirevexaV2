"""The live job board: HTML clean-up, provider adapters (replayed from recorded,
trimmed responses in ``fixtures/jobboard``), caching, merging and the API."""
import json
import re
from concurrent.futures import Future
from datetime import datetime, timedelta, timezone
from pathlib import Path

import pytest
import requests

from config import Config
from jobboard import board as board_module
from jobboard import http as feed_http
from jobboard.board import LiveJobBoard, merge
from jobboard.cache import FeedCache, FeedSnapshot
from jobboard.html_text import excerpt, html_to_text
from jobboard.http import FeedError
from jobboard.models import LiveJob, Source
from jobboard.providers import ALL_PROVIDERS, enabled_providers
from jobboard.providers.arbeitnow import Arbeitnow
from jobboard.providers.base import employment_type, salary_range
from jobboard.providers.himalayas import Himalayas
from jobboard.providers.jobicy import Jobicy
from jobboard.providers.remoteok import RemoteOK, repair_mojibake
from jobboard.providers.remotive import Remotive
from tests.conftest import SAMPLE_JOB, create_job, register, resume_upload
from tests.fakes_http import FakeResponse

FIXTURES = Path(__file__).parent / "fixtures" / "jobboard"
HTML_TAG_RE = re.compile(r"</?[a-zA-Z][^<>]*>")
LIVE_JOB_FIELDS = {
    "id", "source", "title", "company", "company_logo", "location", "remote", "employment_type",
    "tags", "salary", "published_at", "url", "excerpt",
}


def fixture(name):
    return json.loads((FIXTURES / f"{name}.json").read_text(encoding="utf-8"))


class FeedResponse(FakeResponse):
    """A scripted HTTP response with a body, as ``fetch_json`` reads it."""

    def __init__(self, status_code=200, payload=None, content=b"{}"):
        super().__init__(status_code, payload)
        self.content = content


class InlineExecutor:
    """Runs submitted work immediately, so cache tests are deterministic."""

    def submit(self, fn, *args):
        future = Future()
        future.set_result(fn(*args))
        return future


class FakeFeeds:
    """Stands in for ``jobboard.http.fetch_json``: replays fixtures by host."""

    def __init__(self, failing=()):
        self.failing = set(failing)
        self.calls = []

    def __call__(self, url, params=None):
        self.calls.append((url, params))
        for provider in ALL_PROVIDERS:
            if url == provider.feed_url:
                if provider.id in self.failing:
                    raise FeedError(f"{provider.id} is down")
                payload = fixture(provider.id)
                if provider.id == "himalayas":
                    payload["nextCursor"] = None   # one page is enough for the tests
                return payload
        raise AssertionError(f"unexpected URL {url}")


class Clock:
    def __init__(self):
        self.now = 1000.0

    def __call__(self):
        return self.now


def make_board(feeds=None, providers=None, clock=None, ttl=1800):
    feeds = feeds or FakeFeeds()
    providers = providers if providers is not None else [provider() for provider in ALL_PROVIDERS]
    cache = FeedCache(providers, ttl, 100, fetch=feeds, executor=InlineExecutor(), clock=clock or Clock())
    return LiveJobBoard(cache), feeds


def live_job(title="Engineer", company="Acme", source="remotive", days_ago=0, **fields):
    provider = Source(source, source.title(), f"https://{source}.example")
    return LiveJob(
        id=f"{source}:{title}-{company}-{days_ago}".replace(" ", "-"), source=provider, title=title,
        company=company, url="https://example.com/job",
        published_at=datetime(2026, 12, 10, tzinfo=timezone.utc) - timedelta(days=days_ago),
        description="Description", excerpt="Description", **fields,
    )


# -------------------------------------------------------------- HTML to text
def test_html_to_text_keeps_paragraphs_and_bullets():
    html = (
        "<h2>About   us</h2><p>We build <strong>tools</strong>\nfor teams.</p>"
        "<ul><li>Ship   features</li><li><p>Review code</p></li></ul><p>Apply<br>now &amp; join.</p>"
    )
    assert html_to_text(html) == (
        "About us\n\nWe build tools for teams.\n\n- Ship features\n- Review code\n\nApply\nnow & join."
    )


def test_html_to_text_drops_scripts_styles_and_attributes():
    html = (
        '<div onclick="steal()" style="color:red">Hello <script>alert("x")</script>'
        "<style>p{color:red}</style><iframe src='https://evil.example'>inner</iframe>"
        '<a href="javascript:alert(1)">link</a> <img src=x onerror=alert(1)> world</div>'
    )
    text = html_to_text(html)
    assert text == "Hello link world"
    for forbidden in ("alert", "steal", "color", "evil", "javascript", "<", ">"):
        assert forbidden not in text


def test_html_to_text_decodes_entities_and_double_escaped_markup():
    assert html_to_text("Caf&eacute; &ndash; R&amp;D&nbsp;team &#8364;50k") == "Caf\u00e9 \u2013 R&D team \u20ac50k"
    double = "&lt;div class=&quot;intro&quot;&gt;&lt;p&gt;Fast&amp;nbsp;growing &amp;amp; fun&lt;/p&gt;&lt;script&gt;x()&lt;/script&gt;&lt;/div&gt;"
    assert html_to_text(double) == "Fast growing & fun"


def test_html_to_text_survives_malformed_and_non_html_input():
    assert html_to_text("<p>Unclosed <b>bold <li>item") == "Unclosed bold\n- item"
    assert html_to_text("5 < 6 and 7 > 3") == "5 < 6 and 7 > 3"
    assert html_to_text("plain\x00 text\u200b") == "plain text"
    assert html_to_text("<script>never closed") == ""
    assert html_to_text(None) == "" and html_to_text(42) == "" and html_to_text("   ") == ""
    assert not HTML_TAG_RE.search(html_to_text("&amp;lt;b&amp;gt;triple&amp;lt;/b&amp;gt; <<b>>x"))


def test_excerpt_is_one_line_and_cut_at_a_word():
    assert excerpt("Short text.\n\n- bullet") == "Short text. bullet"
    long = excerpt("word " * 200)
    assert len(long) <= 300 and long.endswith("word...")


# ----------------------------------------------------------------- providers
@pytest.mark.parametrize("provider_class", ALL_PROVIDERS)
def test_every_provider_normalises_its_recorded_feed(provider_class):
    provider = provider_class()
    jobs = provider.parse(fixture(provider.id))
    assert len(jobs) == 3
    for job in jobs:
        data = job.to_dict(include_description=True)
        assert set(data) == LIVE_JOB_FIELDS | {"description"}
        assert re.fullmatch(rf"{provider.id}:[A-Za-z0-9._~-]+", data["id"])
        assert data["source"] == {"id": provider.id, "name": provider.name, "url": provider.url}
        assert data["title"] and data["company"] and data["url"].startswith("https://")
        assert re.fullmatch(r"\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ", data["published_at"])
        assert data["company_logo"] is None or data["company_logo"].startswith("https://")
        assert isinstance(data["remote"], bool) and isinstance(data["tags"], list)
        assert data["description"] and len(data["excerpt"]) <= 300 and "\n" not in data["excerpt"]
        for text in (data["description"], data["excerpt"], data["title"], data["company"], data["location"]):
            assert not HTML_TAG_RE.search(text) and "&lt;" not in text and "&nbsp;" not in text
    assert "description" not in jobs[0].to_dict()


def test_remotive_fields():
    job = Remotive().parse(fixture("remotive"))[0].to_dict()
    assert job["id"] == "remotive:2086540" and job["title"] == "Inside Sales Contractor"
    assert job["company"] == "Credit Wellness, LLC" and job["location"] == "Worldwide"
    assert job["employment_type"] == "Full-time" and job["salary"] == "OTE $25k - $35k"
    assert job["published_at"] == "2026-12-08T21:48:02Z" and job["remote"] is True
    assert job["url"] == "https://remotive.com/remote-jobs/sales/inside-sales-contractor-2086540"
    assert "CRM" in job["tags"]
    assert Remotive.min_refresh_seconds >= 6 * 3600     # their "max 4 times a day" rule


def test_arbeitnow_fields_and_double_escaped_description():
    raw = fixture("arbeitnow")["data"]
    jobs = Arbeitnow().parse(fixture("arbeitnow"))
    assert "&lt;" in raw[0]["description"]              # the feed really is double-escaped
    assert [job.remote for job in jobs] == [item["remote"] for item in raw]
    assert jobs[0].id == f"arbeitnow:{raw[0]['slug']}" and jobs[0].url == raw[0]["url"]
    assert jobs[0].published_at == datetime.fromtimestamp(raw[0]["created_at"], timezone.utc)
    assert jobs[0].salary is None and jobs[0].company_logo is None


def test_jobicy_fields():
    job = Jobicy().parse(fixture("jobicy"))[0].to_dict()
    assert job["id"] == "jobicy:168593" and job["company"] == "Fieldguide"
    assert job["location"] == "Ireland, UK" and job["employment_type"] == "Full-time"
    assert job["salary"] == "GBP 79,000 - 98,000 / year" and job["published_at"] == "2026-12-12T05:41:39Z"
    assert job["tags"] == ["Customer Support & Success", "Director"]
    assert Jobicy.feed_url == "https://jobicy.com/api/jobs"   # the endpoint their responses recommend


def test_himalayas_fields_and_cursor_pagination():
    job = Himalayas().parse(fixture("himalayas"))[0].to_dict()
    assert re.fullmatch(r"himalayas:[0-9a-f]{20}", job["id"])     # the guid is a URL, so it is hashed
    assert job["company"] == "Pearson" and job["location"] == "United States"
    assert job["salary"] == "USD 65,000 - 80,000 / year" and job["employment_type"] == "Full-time"
    assert job["url"].startswith("https://himalayas.app/companies/pearson/jobs/")
    assert "Project Manager" in job["tags"]

    calls = []

    def paged(url, params):
        calls.append(params)
        return {"jobs": fixture("himalayas")["jobs"][:1], "nextCursor": f"cursor-{len(calls)}"}

    assert len(Himalayas().fetch(paged)) == 3
    assert calls == [{"limit": 20}, {"limit": 20, "cursor": "cursor-1"}, {"limit": 20, "cursor": "cursor-2"}]


def himalayas_item(**fields):
    item = dict(fixture("himalayas")["jobs"][0])
    item.update(fields)
    return item


def test_himalayas_long_location_lists_are_shortened():
    def location(restrictions):
        return Himalayas().to_job(himalayas_item(locationRestrictions=restrictions)).location

    assert location(["Canada", "Mexico"]) == "Canada, Mexico"
    assert location(["Canada", "Mexico", "Brazil"]) == "Canada, Mexico, Brazil"
    assert location(["Canada", "Mexico", "Brazil", "Chile", "Peru"]) == "Canada, Mexico, Brazil +2 more"
    assert location(["Canada", "Canada", "Mexico", "Brazil", "Chile"]) == "Canada, Mexico, Brazil +1 more"
    assert location([f"Country {n}" for n in range(60)]) == "Worldwide"
    assert location([]) == "Worldwide" and location(None) == "Worldwide" and location([5, None]) == "Worldwide"


def test_leading_registration_numbers_are_removed_from_company_names():
    def company(name):
        return Himalayas().to_job(himalayas_item(companyName=name)).company

    assert company("2005105032 Thermo Fisher Scientific Pte. Ltd.") == "Thermo Fisher Scientific Pte. Ltd."
    assert company("  2005105032   Thermo Fisher ") == "Thermo Fisher"
    # Real names that start with a number, or are only a number, are kept.
    assert company("1800 Contacts") == "1800 Contacts" and company("84 Lumber") == "84 Lumber"
    assert company("3M") == "3M" and company("1234567") == "1234567"
    job = Remotive().parse({"jobs": [{
        "id": 9, "title": "Engineer", "company_name": "12345678 Acme GmbH", "url": "https://example.com/9",
        "publication_date": "2026-12-01T00:00:00", "description": "<p>x</p>",
    }]})[0]
    assert job.company == "Acme GmbH"                       # every provider, not only Himalayas


def test_remoteok_skips_the_legal_notice_and_repairs_mojibake():
    payload = fixture("remoteok")
    assert "legal" in payload[0] and "position" not in payload[0]
    jobs = RemoteOK().parse(payload)
    assert len(jobs) == len(payload) - 1
    first = jobs[0].to_dict(include_description=True)
    assert first["id"] == "remoteok:1138869" and first["title"] == "Content Marketer"
    assert first["company"] == "Pave Bank" and first["location"] == "Kuala Lumpur"
    assert first["url"].lower().startswith("https://remoteok.com/remote-jobs/")
    assert first["salary"] is None and first["company_logo"] is None
    assert "we\u2019re" in first["description"] and "\u00e2" not in first["description"]
    assert jobs[2].salary and jobs[2].salary.startswith("USD ")
    assert repair_mojibake("caf\u00c3\u00a9 \u00e2\u0080\u0099") == "caf\u00e9 \u2019"
    assert repair_mojibake("already fine \u00e9") == "already fine \u00e9"


def test_bad_rows_are_skipped_not_fatal():
    payload = {"jobs": [
        {"id": 1, "title": "Good", "company_name": "Acme", "url": "https://example.com/1",
         "publication_date": "2026-12-01T00:00:00", "description": "<p>Fine</p>", "company_logo": "javascript:x"},
        {"id": 2, "title": "", "company_name": "Acme", "url": "https://example.com/2", "publication_date": "2026-12-01"},
        {"id": 3, "title": "No link", "company_name": "Acme", "url": "javascript:alert(1)", "publication_date": "2026-12-01"},
        {"id": 4, "title": "Bad date", "company_name": "Acme", "url": "https://example.com/4", "publication_date": "soon"},
        {"title": "No id", "company_name": "Acme", "url": "https://example.com/5", "publication_date": "2026-12-01"},
        "not an object", None,
    ]}
    jobs = Remotive().parse(payload)
    assert [job.title for job in jobs] == ["Good"] and jobs[0].company_logo is None
    with pytest.raises(ValueError):
        Remotive().parse({"unexpected": True})
    with pytest.raises(ValueError):
        RemoteOK().parse({"not": "a list"})


def test_normalisation_helpers():
    assert employment_type("full_time") == employment_type(["Experienced", "fulltime permanent"]) == "Full-time"
    assert employment_type("Contractor") == "Contract" and employment_type("Intern") == "Internship"
    assert employment_type(["berufserfahren"]) is None and employment_type(None) is None
    assert salary_range(0, 0) is None and salary_range(None, "5") is None
    assert salary_range(50000, 50000, "usd", "annual") == "USD 50,000 / year"
    assert salary_range(0, 40, "EUR", "hourly") == "EUR 40 / hour"


def test_enabled_providers_follow_the_configured_list():
    assert [p.id for p in enabled_providers(["remoteok", "remotive", "unknown"])] == ["remotive", "remoteok"]
    assert enabled_providers([]) == []


# --------------------------------------------------------------------- cache
def test_cache_fetches_once_then_serves_from_memory_until_the_ttl():
    clock = Clock()
    board, feeds = make_board(providers=[Jobicy()], clock=clock)
    for _ in range(5):
        assert board.search()["total"] == 3
    assert len(feeds.calls) == 1 and feeds.calls[0] == ("https://jobicy.com/api/jobs", {"count": 50})
    clock.now += 1799
    board.search()
    assert len(feeds.calls) == 1
    clock.now += 2
    board.search()
    assert len(feeds.calls) == 2


def test_cache_respects_a_providers_minimum_refresh_interval():
    clock = Clock()
    board, feeds = make_board(providers=[Remotive()], clock=clock)
    board.search()
    clock.now += 5 * 3600
    board.search()
    assert len(feeds.calls) == 1            # the TTL passed, Remotive's 6 hours did not
    clock.now += 3600 + 1
    board.search()
    assert len(feeds.calls) == 2


def test_failing_provider_serves_stale_data_and_is_reported():
    clock = Clock()
    board, feeds = make_board(clock=clock)
    first = board.search(per_page=50)
    assert first["total"] == 15 and all(source["ok"] for source in first["sources"])
    assert re.fullmatch(r"\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ", first["updated_at"])

    feeds.failing = {"jobicy"}
    clock.now += 7 * 3600                    # everything is due again
    board.search()
    stale = board.search(per_page=50)
    assert stale["total"] == 15              # Jobicy's previous listings are still served
    assert {source["id"]: source["ok"] for source in stale["sources"]} == {
        "remotive": True, "arbeitnow": True, "jobicy": False, "himalayas": True, "remoteok": True,
    }
    calls = len(feeds.calls)
    clock.now += 60
    board.search()
    assert len(feeds.calls) == calls         # a failed feed backs off instead of being hammered
    feeds.failing = set()
    clock.now += 300
    board.search()                           # the back-off is over: Jobicy is retried
    assert all(source["ok"] for source in board.search()["sources"])


def test_provider_down_from_the_start_does_not_break_the_board():
    board, _ = make_board(FakeFeeds(failing={"remotive", "remoteok"}))
    result = board.search(per_page=50)
    assert result["total"] == 9
    assert [source["ok"] for source in result["sources"]] == [False, True, True, True, False]
    all_down, _ = make_board(FakeFeeds(failing={p.id for p in ALL_PROVIDERS}))
    assert all_down.search() == {
        "jobs": [], "total": 0, "page": 1, "per_page": 20, "updated_at": None,
        "sources": [{**p().source.to_dict(), "ok": False} for p in ALL_PROVIDERS],
    }


def test_an_adapter_bug_is_contained():
    class Broken(Jobicy):
        def to_job(self, item):
            raise RuntimeError("adapter bug")

        def items(self, payload):
            raise RuntimeError("adapter bug")

    board, _ = make_board(providers=[Broken(), Remotive()])
    result = board.search()
    assert result["total"] == 3 and [source["ok"] for source in result["sources"]] == [False, True]


def test_fetch_json_sends_a_descriptive_user_agent_and_short_timeouts(monkeypatch):
    seen = {}

    def fake_get(url, params=None, headers=None, timeout=None):
        seen.update(url=url, params=params, headers=headers, timeout=timeout)
        return FeedResponse(200, {"jobs": []})

    monkeypatch.setattr(feed_http.requests, "get", fake_get)
    assert feed_http.fetch_json("https://feed.example/api", {"count": 5}) == {"jobs": []}
    assert "Hirevexa" in seen["headers"]["User-Agent"] and seen["params"] == {"count": 5}
    assert seen["timeout"] == (3.05, Config.LIVE_JOBS_TIMEOUT_SECONDS)
    for broken in (FeedResponse(503), FeedResponse(200, content=b"x" * (26 * 1024 * 1024))):
        monkeypatch.setattr(feed_http.requests, "get", lambda *a, broken=broken, **k: broken)
        with pytest.raises(FeedError):
            feed_http.fetch_json("https://feed.example/api")

    def unreachable(*args, **kwargs):
        raise requests.ConnectionError("no route")

    monkeypatch.setattr(feed_http.requests, "get", unreachable)
    with pytest.raises(FeedError):
        feed_http.fetch_json("https://feed.example/api")


# --------------------------------------------------------------------- board
def snapshot(*jobs):
    return FeedSnapshot(Remotive(), tuple(jobs), True, None, 1)


def test_merge_sorts_newest_first_and_removes_cross_posted_duplicates():
    older_copy = live_job("Senior  Engineer!", "ACME Inc", source="remoteok", days_ago=3)
    newer_copy = live_job("senior engineer", "Acme, Inc.", source="jobicy", days_ago=1)
    other = live_job("Designer", "Acme Inc", days_ago=2)
    newest = live_job("Analyst", "Beta", days_ago=0)
    merged = merge([snapshot(older_copy, other), snapshot(newer_copy, newest)])
    assert merged == [newest, newer_copy, other]


def test_search_filters_and_pagination():
    jobs = [
        live_job("Python Engineer", "Acme", location="Germany", remote=False, tags=("backend", "django")),
        live_job("Sales Lead", "Pythonic Ltd", source="jobicy", location="Worldwide", days_ago=1),
        live_job("Designer", "Beta", source="jobicy", location="US Only", tags=("figma", "Python scripting"), days_ago=2),
        live_job("Accountant", "Gamma", source="remoteok", location="Berlin, Germany", days_ago=3),
    ]

    class OneFeed:
        def snapshots(self):
            return [snapshot(*jobs)]

    board = LiveJobBoard(OneFeed())

    def titles(**query):
        return [job["title"] for job in board.search(**query)["jobs"]]

    assert titles() == ["Python Engineer", "Sales Lead", "Designer", "Accountant"]
    assert titles(q="python") == ["Python Engineer", "Sales Lead", "Designer"]      # title, company, tags
    assert titles(q="PYTHON engineer") == ["Python Engineer"] and titles(q="zzz") == []
    assert titles(location="germany") == ["Python Engineer", "Accountant"]
    assert titles(remote_only=True) == ["Sales Lead", "Designer", "Accountant"]
    assert titles(sources=["jobicy"]) == ["Sales Lead", "Designer"]
    assert titles(sources=["jobicy", "REMOTEOK"]) == ["Sales Lead", "Designer", "Accountant"]
    assert titles(sources=["nope"]) == []
    assert titles(q="python", remote_only=True, sources=["jobicy"], location="us") == ["Designer"]

    page = board.search(page=2, per_page=3)
    assert [job["title"] for job in page["jobs"]] == ["Accountant"]
    assert (page["total"], page["page"], page["per_page"]) == (4, 2, 3)
    assert board.search(page=9)["jobs"] == [] and board.search(page=9)["total"] == 4
    assert board.get(jobs[0].id) is jobs[0] and board.get("remotive:missing") is None


# ----------------------------------------------------------------------- API
@pytest.fixture
def live_client(client):
    board, _ = make_board()
    board_module.set_board(board)
    return client


def test_live_jobs_endpoint_contract(live_client):
    response = live_client.get("/api/public/live-jobs")
    body = response.get_json()
    assert response.status_code == 200
    assert set(body) == {"jobs", "total", "page", "per_page", "sources", "updated_at"}
    assert (body["total"], body["page"], body["per_page"], len(body["jobs"])) == (15, 1, 20, 15)
    assert [source["id"] for source in body["sources"]] == ["remotive", "arbeitnow", "jobicy", "himalayas", "remoteok"]
    assert all(set(source) == {"id", "name", "url", "ok"} for source in body["sources"])
    assert all(set(job) == LIVE_JOB_FIELDS for job in body["jobs"])          # list items omit the description
    published = [job["published_at"] for job in body["jobs"]]
    assert published == sorted(published, reverse=True)
    assert not HTML_TAG_RE.search(response.get_data(as_text=True))           # no provider HTML leaves the API

    paged = live_client.get("/api/public/live-jobs?page=2&per_page=4&source=jobicy,himalayas&remote=true").get_json()
    assert (paged["total"], paged["page"], paged["per_page"], len(paged["jobs"])) == (6, 2, 4, 2)
    assert {job["source"]["id"] for job in paged["jobs"]} <= {"jobicy", "himalayas"}
    searched = live_client.get("/api/public/live-jobs?q=sales").get_json()
    assert searched["total"] >= 1
    assert all("sales" in json.dumps([job["title"], job["company"], job["tags"]]).lower() for job in searched["jobs"])
    assert live_client.get("/api/public/live-jobs?per_page=500").get_json()["per_page"] == 50
    for bad in ("?page=abc", "?per_page=x", "?q=" + "x" * 101):
        assert live_client.get(f"/api/public/live-jobs{bad}").status_code == 400


def test_live_job_detail_has_the_full_plain_text_description(live_client):
    response = live_client.get("/api/public/live-jobs/remotive:2086540")
    job = response.get_json()["job"]
    assert response.status_code == 200 and set(job) == LIVE_JOB_FIELDS | {"description"}
    assert job["source"] == {"id": "remotive", "name": "Remotive", "url": "https://remotive.com"}
    assert len(job["description"]) > len(job["excerpt"]) and not HTML_TAG_RE.search(job["description"])
    missing = live_client.get("/api/public/live-jobs/remotive:0")
    assert missing.status_code == 404 and missing.get_json()["error"]["code"] == "not_found"


def test_live_jobs_cannot_be_applied_to(live_client):
    assert live_client.post("/api/public/live-jobs/remotive:2086540/apply").status_code == 404
    assert live_client.post("/api/public/jobs/remotive:2086540/apply", data=resume_upload(name="A", email="a@example.com"),
                            content_type="multipart/form-data").status_code == 404


def test_live_jobs_can_be_switched_off(client, monkeypatch):
    monkeypatch.setattr(Config, "LIVE_JOBS_ENABLED", False)
    monkeypatch.setattr(board_module.FeedCache, "_refresh", lambda *a: pytest.fail("a feed was fetched"))
    board_module.set_board(None)             # rebuild from Config
    assert client.get("/api/public/live-jobs").get_json() == {
        "jobs": [], "total": 0, "page": 1, "per_page": 20, "sources": [], "updated_at": None,
    }


def test_configured_sources_limit_the_board(client, monkeypatch):
    monkeypatch.setattr(Config, "LIVE_JOBS_SOURCES", ["jobicy"])
    monkeypatch.setattr(feed_http.requests, "get", lambda *a, **k: FeedResponse(503))   # no network
    board_module.set_board(None)
    body = client.get("/api/public/live-jobs").get_json()
    assert body["sources"] == [{"id": "jobicy", "name": "Jobicy", "url": "https://jobicy.com", "ok": False}]


def test_public_hirevexa_jobs_list(client, auth):
    create_job(client, auth, title="Data Engineer", location="Berlin")
    create_job(client, auth, title="Hidden draft", status="draft")
    other = register(client, email="other@example.com", company="Globex")
    create_job(client, other, title="Product Designer", description="Design 100% of our flows_ in Figma.")

    body = client.get("/api/public/jobs").get_json()
    assert sorted(job["title"] for job in body["jobs"]) == ["Data Engineer", "Product Designer"]
    card = next(job for job in body["jobs"] if job["title"] == "Data Engineer")
    assert set(card) == {"slug", "title", "company", "location", "employment_type", "excerpt", "created_at"}
    assert card["company"] == "Northwind" and card["location"] == "Berlin"
    assert card["excerpt"].startswith("Requirements: 5+ years") and len(card["excerpt"]) <= 300

    def titles(q):
        return [job["title"] for job in client.get("/api/public/jobs", query_string={"q": q}).get_json()["jobs"]]

    assert titles("designer") == ["Product Designer"] and titles("globex") == ["Product Designer"]
    assert titles("berlin") == ["Data Engineer"] and titles("figma design") == ["Product Designer"]
    assert titles("hidden") == [] and titles("%") == ["Product Designer"] and titles("flows_") == ["Product Designer"]
    assert titles("_") == ["Product Designer"]       # LIKE wildcards in the query are literal


# -------------------------------------------------------------- resume match
RESUME_MATCH_FIELDS = {"score", "summary", "matched_skills", "missing_skills", "evidence", "semantic_method"}


def match(client, **form):
    return client.post("/api/public/resume-match", data=resume_upload(**form), content_type="multipart/form-data")


def test_resume_match_against_a_description_stores_nothing(client, auth, database):
    response = match(client, description=SAMPLE_JOB)
    body = response.get_json()
    assert response.status_code == 200 and set(body) == RESUME_MATCH_FIELDS
    assert body["summary"] == "Solid fit." and body["semantic_method"] == "embeddings"
    assert 0 <= body["score"] <= 100 and "python" in body["matched_skills"] and body["missing_skills"] == ["terraform"]
    assert len(body["evidence"]) == 4
    assert set(body["evidence"][0]) == {"requirement", "excerpt", "section", "similarity"}
    assert database["applications"].count_documents({}) == 0


def test_resume_match_against_hirevexa_and_live_jobs(live_client, auth):
    job = create_job(live_client, auth)
    by_slug = match(live_client, job_slug=job["slug"]).get_json()
    assert [item["requirement"] for item in by_slug["evidence"]] == job["requirements"]
    by_live = match(live_client, live_job_id="jobicy:168593")
    assert by_live.status_code == 200 and set(by_live.get_json()) == RESUME_MATCH_FIELDS
    assert match(live_client, job_slug="no-such-job").status_code == 404
    assert match(live_client, live_job_id="jobicy:0").status_code == 404
    live_client.patch(f"/api/jobs/{job['id']}", json={"status": "closed"}, headers=auth)
    assert match(live_client, job_slug=job["slug"]).status_code == 404


def test_resume_match_without_any_engine_still_answers(client, llm, embedder):
    llm.fail = True
    embedder.fail = True
    body = match(client, description=SAMPLE_JOB).get_json()
    assert body["summary"] is None and body["semantic_method"] == "tfidf" and body["evidence"] == []
    assert isinstance(body["score"], int)


def test_resume_match_validation(client):
    for form in ({}, {"description": SAMPLE_JOB, "job_slug": "x"}, {"description": "x" * 20_001}):
        response = match(client, **form)
        assert response.status_code == 400 and response.get_json()["error"]["code"] == "validation_error"
    no_file = client.post("/api/public/resume-match", data={"description": SAMPLE_JOB},
                          content_type="multipart/form-data")
    assert no_file.status_code == 400 and "resume" in no_file.get_json()["error"]["message"]
