import os
from contextlib import asynccontextmanager
from datetime import date, timedelta
from pathlib import Path

from fastapi import FastAPI, HTTPException, Query, Response
from fastapi.exceptions import RequestValidationError
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles
from pydantic import ValidationError

from .database import EventStore, local_today
from .models import Category, Event, EventInput, EventPatch, WeekEvents

ROOT = Path(__file__).resolve().parent


def create_app(database_path: Path | None = None, seed_demo: bool | None = None):
    path = database_path or Path(os.getenv("AGENDA_DB_PATH", str(ROOT.parent / ".data" / "agenda.sqlite3")))
    store = EventStore(Path(path))
    seed = os.getenv("AGENDA_SEED_DEMO", "1") == "1" if seed_demo is None else seed_demo

    @asynccontextmanager
    async def lifespan(app):
        store.initialize(seed)
        yield

    app = FastAPI(title="Semana · API de agenda", version="1.0.0", lifespan=lifespan,
        description="Agenda semanal personal. Las fechas son locales y los intervalos pertenecen al mismo día. Los rangos de consulta incluyen start y excluyen end.")
    app.state.store = store
    app.mount("/static", StaticFiles(directory=ROOT / "static"), name="static")

    @app.exception_handler(RequestValidationError)
    async def request_validation_error(request, exc):
        return JSONResponse(status_code=422, content={"detail": "Revisa los datos enviados. El título, la fecha y un horario válido son obligatorios.",
            "errors": [{"field": ".".join(str(part) for part in error["loc"]), "message": error["msg"]} for error in exc.errors()]})

    @app.get("/", include_in_schema=False)
    def index():
        return FileResponse(ROOT / "static" / "index.html", headers={"Cache-Control": "no-cache"})

    @app.get("/api/health", tags=["Servicio"])
    def health():
        store.health()
        return {"status": "ok", "app": "Semana", "storage": "sqlite", "timezone": "America/Santiago"}

    @app.get("/api/events", response_model=WeekEvents, tags=["Eventos"])
    def list_events(start: date | None = Query(default=None, ge=date(1900, 1, 1), le=date(9998, 12, 31)), end: date | None = None,
                    category: Category | None = None, q: str = Query(default="", max_length=100),
                    completed: bool | None = None):
        today = local_today()
        start = start or today - timedelta(days=today.weekday())
        end = end or start + timedelta(days=7)
        if end <= start or (end - start).days > 93:
            raise HTTPException(422, "El rango debe tener entre 1 y 93 días; end es exclusivo.")
        return {"start": start, "end": end, "events": store.list(start.isoformat(), end.isoformat(), category, q.strip(), completed)}

    @app.post("/api/events", response_model=Event, status_code=201, tags=["Eventos"])
    def create_event(body: EventInput, response: Response):
        event = store.create(body)
        response.headers["Location"] = f"/api/events/{event['id']}"
        return event

    @app.get("/api/events/{event_id}", response_model=Event, tags=["Eventos"])
    def get_event(event_id: str):
        event = store.get(event_id)
        if event is None:
            raise HTTPException(404, "No encontramos ese evento.")
        return event

    @app.patch("/api/events/{event_id}", response_model=Event, tags=["Eventos"])
    def update_event(event_id: str, body: EventPatch):
        try:
            event = store.update(event_id, body.model_dump(exclude_unset=True, mode="json"))
        except ValidationError:
            raise HTTPException(422, "La hora de término debe ser posterior a la de inicio, en el mismo día.") from None
        if event is None:
            raise HTTPException(404, "No encontramos ese evento.")
        return event

    @app.delete("/api/events/{event_id}", status_code=204, tags=["Eventos"])
    def delete_event(event_id: str):
        if not store.delete(event_id):
            raise HTTPException(404, "No encontramos ese evento.")
        return Response(status_code=204)

    @app.delete("/api/demo", tags=["Ejemplos"])
    def clear_demo():
        return {"deleted": store.clear_demo()}

    return app


app = create_app()
