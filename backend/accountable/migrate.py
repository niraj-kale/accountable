"""Brings an older database up to date. Columns are only added, so no table is rebuilt."""

from alembic.migration import MigrationContext
from alembic.operations import Operations
from sqlalchemy import Column, Connection, ForeignKey, update

from .tables import (
    PERSON_ID,
    SCHEMA_VERSION,
    activities,
    app_info,
    contacts,
    deals,
    organizations,
    stage_changes,
    users,
)

# The columns version 2 added
ADDED = {
    organizations: ("created_by", "updated_by"),
    contacts: ("created_by", "updated_by"),
    deals: ("created_by", "updated_by"),
    activities: ("created_by", "updated_by"),
    stage_changes: ("created_by",),
}


def upgrade_from_1(conn: Connection) -> None:
    """Runs inside the caller's transaction, so it happens completely or not at all."""
    users.create(conn)
    operations = Operations(MigrationContext.configure(conn))
    for table, names in ADDED.items():
        for name in names:
            column = Column(name, PERSON_ID, ForeignKey(users.c.id))
            operations.add_column(table.name, column, inline_references=True)
    _mark_as_upgraded(conn)


def _mark_as_upgraded(conn: Connection) -> None:
    conn.execute(update(app_info).values(schema_version=SCHEMA_VERSION))
