"""The commands: python -m accountable serve, seed or clear."""

import argparse
import socket
import sys
from contextlib import closing, suppress
from threading import Thread
from types import FrameType

import uvicorn
from uvicorn.supervisors.statreload import StatReload

from . import rules, settings, store
from .db import Database


class Reloader(StatReload):
    """Restarts the backend when the code changes.

    Uvicorn's own version gets stuck, and never stops, if a second stop signal arrives while it's
    handling the first. npm, uv and concurrently all pass signals on, so that happens often.
    """

    def signal_handler(self, sig: int, frame: FrameType | None) -> None:
        Thread(target=super().signal_handler, args=(sig, frame)).start()


def main(arguments: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(prog="accountable")
    commands = parser.add_subparsers(dest="command", required=True)
    serve = commands.add_parser("serve", help="start the backend")
    serve.add_argument("--reload", action="store_true", help="restart when the code changes")
    commands.add_parser("seed", help="replace everything with the sample data")
    commands.add_parser("clear", help="remove everything")
    options = parser.parse_args(arguments)

    try:
        db = Database(settings.load().database)
        with closing(db):
            if options.command == "serve":
                return _serve(db, options.reload)
            return _replace(db, options.command)
    except store.StoreError as error:
        print(error, file=sys.stderr)
        return 1


def _replace(db: Database, command: str) -> int:
    if db.path is None and not _confirmed(db, command):
        print("That wasn't confirmed, so nothing was changed.", file=sys.stderr)
        return 1
    copy = (store.seed if command == "seed" else store.clear)(db, rules.today())
    if copy:
        print(f"Saved a copy of your records at {copy}")
    elif db.path:
        print("There was no database yet, so there was nothing to copy.")
    if command == "seed":
        counts = store.record_counts(db)
        print(
            f"Accountable now has the sample data: {counts['organizations']} organizations, "
            f"{counts['contacts']} contacts and {counts['deals']} deals."
        )
    else:
        print("Accountable is now empty. It stays empty until you add something.")
    return 0


def _confirmed(db: Database, command: str) -> bool:
    """Asks for a word typed at a terminal, because the records are the whole team's."""
    word, does = ("replace", "replaced") if command == "seed" else ("delete", "deleted")
    print(f"This is {db.name}. The whole team's records will be {does}, and they can't be restored.")
    if not sys.stdin.isatty():
        print(f"Run this in a terminal, where you can type {word}.")
        return False
    try:
        return input(f"Type {word} to go ahead: ").strip() == word
    except (EOFError, KeyboardInterrupt):
        return False


def _missing_setting(config: settings.Settings) -> str | None:
    # Without it the records would go to a SQLite file, which Render's disk doesn't keep.
    if config.on_render and not config.database_url:
        return "DATABASE_URL"
    if not config.supabase_url:
        return "SUPABASE_URL"
    return None if config.publishable_key else "SUPABASE_PUBLISHABLE_KEY"


def _serve(db: Database, reload: bool) -> int:
    loaded = settings.load()
    if missing := _missing_setting(loaded):
        print(
            f"{missing} isn't set, so Accountable can't start. Add it to your settings and try again.",
            file=sys.stderr,
        )
        return 1
    port = loaded.api_port
    if _is_taken(port):
        print(
            f"Port {port} is already in use, so Accountable can't start. "
            "It may already be running in another window. Close that one and try again.",
            file=sys.stderr,
        )
        return 1
    store.prepare(db, rules.today())
    db.close()
    config = uvicorn.Config(
        "accountable.main:create_app",
        factory=True,
        host="0.0.0.0" if loaded.on_render else "127.0.0.1",
        port=port,
        reload=reload,
        reload_dirs=["accountable"] if reload else None,
        log_level="warning",
    )
    server = uvicorn.Server(config)
    if reload:
        Reloader(config, target=server.run, sockets=[config.bind_socket()]).run()
    else:
        with suppress(KeyboardInterrupt):
            server.run()
    return 0


def _is_taken(port: int) -> bool:
    with socket.socket() as probe:
        return probe.connect_ex(("127.0.0.1", port)) == 0


if __name__ == "__main__":
    sys.exit(main())
