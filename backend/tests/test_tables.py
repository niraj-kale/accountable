import pytest
from sqlalchemy import delete, insert, select
from sqlalchemy.exc import IntegrityError

from accountable.tables import activities, contacts, deals, organizations, stage_changes

from .helpers import DAY, add, add_activity, add_contact, add_deal


def test_a_stage_that_does_not_exist_is_refused(db):
    with pytest.raises(IntegrityError):
        add_deal(db, stage="Maybe")


def test_a_status_that_does_not_exist_is_refused(db):
    with pytest.raises(IntegrityError):
        add_contact(db, status="Friend")


def test_an_activity_type_that_does_not_exist_is_refused(db):
    contact_id = add_contact(db)
    with pytest.raises(IntegrityError):
        add_activity(db, type="Fax", contact_id=contact_id)


@pytest.mark.parametrize("probability", [-1, 101])
def test_a_probability_outside_0_to_100_is_refused(db, probability):
    with pytest.raises(IntegrityError):
        add_deal(db, probability=probability)


def test_a_negative_value_is_refused(db):
    with pytest.raises(IntegrityError):
        add_deal(db, value=-1)


def test_an_activity_belongs_to_one_contact_or_one_deal(db):
    contact_id, deal_id = add_contact(db), add_deal(db)
    with pytest.raises(IntegrityError):
        add_activity(db, contact_id=contact_id, deal_id=deal_id)
    with pytest.raises(IntegrityError):
        add_activity(db)
    add_activity(db, contact_id=contact_id)
    add_activity(db, deal_id=deal_id)


def test_links_are_enforced_on_every_connection(db):
    nobody = insert(contacts).values(name="Nobody", status="Lead", organization_id=999)
    with db.read() as first, db.read() as second:
        for conn in (first, second):
            with pytest.raises(IntegrityError):
                conn.execute(nobody)
            conn.rollback()


def test_deleting_unlinks_or_deletes_what_belongs_to_the_record(db):
    organization_id = add(db, organizations, name="Harbor Foods")
    contact_id = add_contact(db, organization_id=organization_id)
    deal_id = add_deal(db, organization_id=organization_id, main_contact_id=contact_id)
    add_activity(db, contact_id=contact_id)
    add_activity(db, deal_id=deal_id)
    add(db, stage_changes, deal_id=deal_id, from_stage="New", to_stage="Won", changed_on=DAY, contact_id=contact_id)

    with db.write() as conn:
        conn.execute(delete(organizations))
        assert conn.execute(select(contacts.c.organization_id)).all() == [(None,)]
        assert conn.execute(select(deals.c.organization_id)).all() == [(None,)]

        conn.execute(delete(contacts))
        assert conn.execute(select(deals.c.main_contact_id)).all() == [(None,)]
        assert conn.execute(select(activities.c.deal_id)).all() == [(deal_id,)]
        assert conn.execute(select(stage_changes.c.contact_id)).all() == [(None,)]

        conn.execute(delete(deals))
        assert conn.execute(select(activities)).all() == []
        assert conn.execute(select(stage_changes)).all() == []


def test_a_deleted_records_number_is_not_used_again(db):
    first = add_contact(db)
    with db.write() as conn:
        conn.execute(delete(contacts))
    assert add_contact(db) > first


def test_a_failed_change_leaves_nothing_behind(db):
    with pytest.raises(RuntimeError):
        with db.write() as conn:
            conn.execute(insert(organizations).values(name="Half saved"))
            raise RuntimeError("stopped halfway")
    with db.read() as conn:
        assert conn.execute(select(organizations)).all() == []
