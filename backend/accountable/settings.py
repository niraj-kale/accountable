"""The settings, from the environment and `.env`. Tests set their own."""

import os
from collections.abc import Mapping
from dataclasses import dataclass
from datetime import date
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
ENV_FILE = ROOT / ".env"
DEFAULT_DB = ROOT / "data" / "accountable.db"


@dataclass(frozen=True)
class Settings:
    db_path: Path
    # A Postgres address. Empty means the SQLite file above.
    database_url: str
    supabase_url: str
    publishable_key: str
    on_render: bool
    render_hostname: str
    dist_path: Path
    api_port: int
    web_port: int
    today: date | None

    @property
    def database(self) -> Path | str:
        return self.database_url or self.db_path


def load() -> Settings:
    # A variable that is set, even to nothing, wins over the file.
    values = {**_read_env_file(ENV_FILE), **os.environ}
    env = values.get
    today = env("ACCOUNTABLE_TODAY")
    on_render = bool(env("RENDER"))
    return Settings(
        db_path=Path(env("ACCOUNTABLE_DB") or DEFAULT_DB).resolve(),
        database_url=env("DATABASE_URL", "").strip(),
        supabase_url=env("SUPABASE_URL", "").strip().rstrip("/"),
        publishable_key=env("SUPABASE_PUBLISHABLE_KEY", "").strip(),
        on_render=on_render,
        render_hostname=env("RENDER_EXTERNAL_HOSTNAME", ""),
        dist_path=Path(env("ACCOUNTABLE_DIST") or ROOT / "frontend" / "dist").resolve(),
        api_port=_api_port(values, on_render),
        web_port=int(env("ACCOUNTABLE_WEB_PORT") or 5173),
        today=date.fromisoformat(today) if today else None,
    )


def _api_port(values: Mapping[str, str], on_render: bool) -> int:
    given = values.get("PORT") if on_render else values.get("ACCOUNTABLE_API_PORT")
    return int(given or 8000)


def _read_env_file(path: Path) -> dict[str, str]:
    """Plain NAME=value lines, with quotes optional. Anything else is skipped."""
    if not path.is_file():
        return {}
    values = {}
    for line in path.read_text(encoding="utf-8-sig").splitlines():
        name, equals, value = line.strip().partition("=")
        if not equals or name.startswith("#"):
            continue
        value = value.strip()
        if len(value) >= 2 and value[0] == value[-1] and value[0] in "\"'":
            value = value[1:-1]
        values[name.strip()] = value
    return values
