"""The commands: python -m accountable serve, seed or clear."""

import argparse
import socket
import sys
from contextlib import suppress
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

    db = Database(settings.load().db_path)
    try:
        if options.command == "serve":
            return _serve(db, options.reload)
        return _replace(db, options.command)
    except store.StoreError as error:
        print(error, file=sys.stderr)
        return 1
    finally:
        db.close()


def _replace(db: Database, command: str) -> int:
    copy = (store.seed if command == "seed" else store.clear)(db, rules.today())
    if copy:
        print(f"Saved a copy of your records at {copy}")
    else:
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


def _serve(db: Database, reload: bool) -> int:
    port = settings.load().api_port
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
        host="127.0.0.1",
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
