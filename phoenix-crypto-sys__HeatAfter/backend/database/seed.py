"""CLI entry point to initialize the database and seed the canonical 14-zone dataset."""

import json

from backend.database.repository import init_and_seed


def main() -> None:
    """Create tables if needed and idempotently seed canonical data."""
    summary = init_and_seed()
    print(json.dumps(summary, indent=2))


if __name__ == "__main__":
    main()
