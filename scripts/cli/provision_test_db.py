"""Create the two scoped PostgreSQL test roles and a private config.test.ini for a hosted job.

Usage: PG_PORT=<port> GITHUB_ENV=<file> provision_test_db.py <admin psql command...>
The admin command must reach mywebtemplate_test as a superuser, e.g. `docker exec -i <id> psql -U postgres -d <db>`.
"""

import configparser
import json
import os
import secrets
import subprocess
import sys
from pathlib import Path

BACKEND = Path(__file__).resolve().parents[2] / "backend"
ROLES = """
CREATE ROLE myweb_migrator LOGIN PASSWORD '{migrator}';
CREATE ROLE myweb_app LOGIN PASSWORD '{app}';
ALTER DATABASE mywebtemplate_test OWNER TO myweb_migrator;
ALTER DATABASE mywebtemplate_test SET timezone TO 'Asia/Seoul';
REVOKE ALL ON DATABASE mywebtemplate_test FROM PUBLIC;
GRANT CONNECT ON DATABASE mywebtemplate_test TO myweb_app;
ALTER SCHEMA public OWNER TO myweb_migrator;
REVOKE ALL ON SCHEMA public FROM PUBLIC;
GRANT USAGE ON SCHEMA public TO myweb_app;
ALTER DEFAULT PRIVILEGES FOR ROLE myweb_migrator IN SCHEMA public
  GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO myweb_app;
ALTER DEFAULT PRIVILEGES FOR ROLE myweb_migrator IN SCHEMA public
  GRANT USAGE, SELECT ON SEQUENCES TO myweb_app;
"""


def main(admin: list[str]) -> int:
    """Write no secret to a command line; GitHub masks every generated value before it can be logged."""
    if not admin:
        print("provision_test_db: admin psql command required", file=sys.stderr)
        return 2
    port, environment = os.environ["PG_PORT"], Path(os.environ["GITHUB_ENV"])
    app, migrator, jwt, state, hop, aead = [secrets.token_urlsafe(32) for _ in range(6)]
    for secret in (app, migrator, jwt, state, hop, aead):
        print(f"::add-mask::{secret}", flush=True)
    subprocess.run(
        [*admin, "-X", "-q", "-v", "ON_ERROR_STOP=1"],
        input=ROLES.format(app=app, migrator=migrator),
        text=True, check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
    )

    config = configparser.ConfigParser(interpolation=None)
    config.optionxform = str  # ty: ignore[invalid-assignment]
    with (BACKEND / "config.example.ini").open(encoding="utf-8") as example:
        config.read_file(example)
    for section, password in (("DATABASE", app), ("DATABASE_MIGRATOR", migrator)):
        config[section].update(host="127.0.0.1", port=port, password=password)
    config["DATABASE"]["query_watch"] = "false"
    config["AUTH"]["secret_key"] = jwt
    config["SERVER"].update(port="4101", runtime="TEST")
    path = BACKEND / "config.test.ini"
    path.touch(mode=0o600, exist_ok=False)
    with path.open("w", encoding="utf-8") as output:
        config.write(output)

    with environment.open("a", encoding="utf-8") as output:
        for name, value in {
            "MYWEB_STATE_TAG_SECRET": state,
            "MYWEB_INTERNAL_HOP_KID": "ci",
            "MYWEB_INTERNAL_HOP_KEYS_JSON": json.dumps({"ci": hop}),
            "MYWEB_SESSION_AEAD_KID": "ci",
            "MYWEB_SESSION_AEAD_KEY": aead,
        }.items():
            print(f"{name}={value}", file=output)
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
