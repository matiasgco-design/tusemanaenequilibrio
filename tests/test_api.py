import pytest
from fastapi.testclient import TestClient

from app.main import create_app


@pytest.fixture
def client(tmp_path):
    with TestClient(create_app(tmp_path / "test.sqlite3", seed_demo=False)) as client:
        yield client


def payload(**changes):
    return {"title": "Proyecto Módulo 6", "date": "2026-12-02", "start_time": "11:00", "end_time": "12:30", "category": "estudio", **changes}


def week(client, **params):
    return client.get("/api/events", params={"start": "2026-11-30", "end": "2026-12-07", **params})


def test_crud_and_partial_update(client):
    response = client.post("/api/events", json=payload(title="  Mi proyecto  "))
    assert response.status_code == 201
    event = response.json()
    assert event["title"] == "Mi proyecto"
    assert event["is_demo"] is False
    assert response.headers["location"] == f"/api/events/{event['id']}"
    url = response.headers["location"]
    assert client.get(url).json() == event
    assert client.patch(url, json={"completed": True}).json()["completed"] is True
    assert client.patch(url, json={"title": "Proyecto listo", "date": "2026-12-03"}).json()["date"] == "2026-12-03"
    assert len(week(client).json()["events"]) == 1
    assert client.delete(url).status_code == 204
    assert client.get(url).status_code == 404
    assert client.delete(url).status_code == 404
    assert client.patch(url, json={"completed": False}).status_code == 404


@pytest.mark.parametrize("changes", [
    {"title": "  "}, {"title": "x" * 121}, {"date": "2026-02-30"},
    {"start_time": "24:00"}, {"start_time": "9:00"}, {"end_time": "10:00"},
    {"end_time": "11:00"}, {"category": "desconocida"}, {"notes": "x" * 2001},
    {"location": "x" * 181}, {"is_demo": True}, {"title": None}, {"date": "0001-01-01"},
])
def test_validation_rejects_bad_events_without_writing(client, changes):
    assert client.post("/api/events", json=payload(**changes)).status_code == 422
    assert week(client).json()["events"] == []


@pytest.mark.parametrize("changes", [{"end_time": "10:00"}, {"start_time": "13:00"}, {"date": None}, {}, {"is_demo": True}])
def test_invalid_patch_is_atomic(client, changes):
    event = client.post("/api/events", json=payload()).json()
    url = f"/api/events/{event['id']}"
    assert client.patch(url, json=changes).status_code == 422
    assert client.get(url).json() == event


def test_date_boundaries_filters_and_literal_search(client):
    for changes in [
        {"date": "2026-11-29"}, {"date": "2026-11-30", "title": "Plan 100%", "category": "trabajo"},
        {"date": "2026-12-06", "title": "Descanso", "category": "bienestar", "completed": True},
        {"date": "2026-12-07"},
    ]:
        assert client.post("/api/events", json=payload(**changes)).status_code == 201
    events = week(client).json()["events"]
    assert [event["date"] for event in events] == ["2026-11-30", "2026-12-06"]
    assert len(week(client, category="bienestar").json()["events"]) == 1
    assert len(week(client, completed=True).json()["events"]) == 1
    assert week(client, q="100%").json()["events"][0]["title"] == "Plan 100%"
    assert week(client, q="' OR 1=1 --").json()["events"] == []
    assert week(client, q="_").json()["events"] == []


@pytest.mark.parametrize("start,end", [("2026-12-02", "2026-12-02"), ("2026-12-03", "2026-12-02"), ("2026-01-01", "2026-12-31"), ("invalid", "2026-12-02")])
def test_invalid_query_ranges(client, start, end):
    assert client.get("/api/events", params={"start": start, "end": end}).status_code == 422


def test_maximum_query_date_does_not_overflow(client):
    assert client.get("/api/events", params={"start": "9999-12-31"}).status_code == 422
    assert client.get("/api/events", params={"start": "9998-12-31"}).status_code == 200


def test_persistence_between_app_restarts(tmp_path):
    path = tmp_path / "persistent.sqlite3"
    with TestClient(create_app(path, seed_demo=False)) as first:
        event = first.post("/api/events", json=payload()).json()
    with TestClient(create_app(path, seed_demo=True)) as second:
        assert second.get(f"/api/events/{event['id']}").json() == event
        assert len(week(second).json()["events"]) == 1


def test_demo_removal_preserves_user_and_edited_events(tmp_path):
    path = tmp_path / "demo.sqlite3"
    with TestClient(create_app(path, seed_demo=True)) as client:
        examples = client.get("/api/events").json()["events"]
        assert len(examples) == 10
        edited = client.patch(f"/api/events/{examples[0]['id']}", json={"title": "Mi plan"}).json()
        assert edited["is_demo"] is False
        own = client.post("/api/events", json=payload()).json()
        assert client.delete("/api/demo").json() == {"deleted": 9}
        assert client.get(f"/api/events/{edited['id']}").status_code == 200
        assert client.get(f"/api/events/{own['id']}").status_code == 200
    with TestClient(create_app(path, seed_demo=True)) as client:
        assert client.delete("/api/demo").json() == {"deleted": 0}


def test_overlapping_events_are_allowed(client):
    first = client.post("/api/events", json=payload()).json()
    second = client.post("/api/events", json=payload(title="Otro plan", start_time="12:00", end_time="13:00")).json()
    assert first["id"] != second["id"]
    assert len(week(client).json()["events"]) == 2


def test_ui_docs_and_health(client):
    assert client.get("/api/health").json()["status"] == "ok"
    assert 'lang="es"' in client.get("/").text
    for path in ["/static/app.js", "/static/styles.css", "/static/favicon.svg", "/docs", "/openapi.json"]:
        assert client.get(path).status_code == 200
    assert client.get("/static/../main.py").status_code == 404
    assert "/api/events/{event_id}" in client.get("/openapi.json").json()["paths"]
