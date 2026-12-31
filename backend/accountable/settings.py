"""Where the database is, and the ports. Tests set their own through the environment."""

import os
from dataclasses import dataclass
from datetime import date
from pathlib import Path

DEFAULT_DB = Path(__file__).resolve().parents[2] / "data" / "accountable.db"


@dataclass(frozen=True)
class Settings:
    db_path: Path
    api_port: int
    web_port: int
    today: date | None


def load() -> Settings:
    env = os.environ.get
    today = env("ACCOUNTABLE_TODAY")
    return Settings(
        db_path=Path(env("ACCOUNTABLE_DB") or DEFAULT_DB).resolve(),
        api_port=int(env("ACCOUNTABLE_API_PORT") or 8000),
        web_port=int(env("ACCOUNTABLE_WEB_PORT") or 5173),
        today=date.fromisoformat(today) if today else None,
    )
