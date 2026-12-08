"""
파일명: packages/api-codegen/export-openapi.py
작성자: LSH
갱신일: 2026-12-08
설명: 서버 기동 없는 v1 OpenAPI 계약 추출과 검증
"""

import argparse
import json
import os
import sys
from pathlib import Path


BACKEND_ORIGIN = "http://127.0.0.1:4101"


def main() -> None:
    """Export or compare the native FastAPI contract without starting the app."""
    parser = argparse.ArgumentParser(description=main.__doc__)
    parser.add_argument("--check", action="store_true", help="fail if the contract needs regeneration")
    args = parser.parse_args()
    repo_root = Path(__file__).resolve().parents[3]
    sys.path.insert(0, str(repo_root / "backend"))
    os.environ["BACKEND_CONFIG"] = "config.test.ini"
    os.environ["APP_ENV"] = "test"
    os.environ["APP_VERSION"] = "dev"
    from server import app

    contract = app.openapi()
    if not any(server["url"] == BACKEND_ORIGIN for server in contract.get("servers", [])):
        raise SystemExit(f"Expected the test API server {BACKEND_ORIGIN}.")

    destination = repo_root / "docs" / "contracts" / "api-v1.openapi.json"
    data = json.dumps(contract, ensure_ascii=False, indent=2) + "\n"
    if args.check:
        if destination.read_bytes() != data.encode("utf-8"):
            raise SystemExit("The committed OpenAPI contract differs from app.openapi().")
        print("app.openapi() matches the committed OpenAPI contract byte for byte.")
    else:
        destination.write_text(data, encoding="utf-8")
    print(f"OpenAPI {contract['openapi']}: {len(contract['paths'])} paths.")


if __name__ == "__main__":
    main()
