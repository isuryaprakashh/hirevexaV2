"""Live job listings from open job-board APIs.

``providers/`` holds one small adapter per source, each turning that source's
feed into the common ``LiveJob`` shape. ``cache`` fetches the feeds politely
(rarely, one request at a time per source, surviving failures), and ``board``
merges, de-duplicates, filters and paginates them for the public API.

The providers allow reuse on conditions this package is built around: every
job names and links its source, "apply" goes to the original posting (Hirevexa
never takes applications for these jobs), and the feeds are not resubmitted
to other aggregators.
"""
