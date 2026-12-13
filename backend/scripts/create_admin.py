"""Create an admin account, or promote an existing account to admin.

    python -m scripts.create_admin --email admin@example.com
    python -m scripts.create_admin --email admin@example.com --password 'long passphrase'

Without ``--password`` the password is asked for twice on the terminal (it is
not echoed and never printed). An existing account is promoted and keeps its
own password; ``--password`` is then ignored.
"""
from __future__ import annotations

import argparse
import getpass
import sys

from config import Config
from db import DatabaseConfigError, init_db
from db.repositories import users
from parsing.resume_parser import is_valid_email
from services.account_service import ensure_admin


def _ask_password() -> str:
    first = getpass.getpass(f"Password for the new admin (at least {Config.MIN_PASSWORD_CHARS} characters): ")
    if getpass.getpass("Repeat the password: ") != first:
        sys.exit("The passwords do not match.")
    return first


def main() -> None:
    parser = argparse.ArgumentParser(description="Create or promote a Hirevexa admin account.")
    parser.add_argument("--email", required=True)
    parser.add_argument("--password", help="for a new account; asked for when omitted")
    args = parser.parse_args()
    email = args.email.strip().lower()
    if not is_valid_email(email):
        parser.error("--email is not a valid address")

    try:
        if not init_db():
            sys.exit("MongoDB is not reachable; see the log line above.")
    except DatabaseConfigError as error:
        sys.exit(str(error))

    password = args.password
    if users.by_email(email) is None:
        password = password or _ask_password()
        if len(password) < Config.MIN_PASSWORD_CHARS:
            parser.error(f"the password must be at least {Config.MIN_PASSWORD_CHARS} characters")
    print(ensure_admin(email, password))


if __name__ == "__main__":
    main()
