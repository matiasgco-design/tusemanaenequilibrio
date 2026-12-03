import sqlite3
from contextlib import contextmanager
from datetime import datetime, timedelta, timezone
from pathlib import Path
from uuid import uuid4
from zoneinfo import ZoneInfo

from .models import EventInput


def local_today():
    return datetime.now(ZoneInfo("America/Santiago")).date()


class EventStore:
    def __init__(self, path: Path):
        self.path = path

    @contextmanager
    def connection(self):
        connection = sqlite3.connect(self.path, timeout=15)
        connection.row_factory = sqlite3.Row
        try:
            with connection:
                yield connection
        finally:
            connection.close()

    def initialize(self, seed_demo: bool):
        self.path.parent.mkdir(parents=True, exist_ok=True)
        with self.connection() as db:
            db.execute("PRAGMA journal_mode=WAL")
            db.execute("BEGIN IMMEDIATE")
            db.execute("""CREATE TABLE IF NOT EXISTS events (
                id TEXT PRIMARY KEY, title TEXT NOT NULL, date TEXT NOT NULL,
                start_time TEXT NOT NULL, end_time TEXT NOT NULL,
                category TEXT NOT NULL, location TEXT NOT NULL, notes TEXT NOT NULL,
                completed INTEGER NOT NULL DEFAULT 0, is_demo INTEGER NOT NULL DEFAULT 0,
                created_at TEXT NOT NULL, updated_at TEXT NOT NULL,
                CHECK (end_time > start_time)
            )""")
            db.execute("CREATE INDEX IF NOT EXISTS events_date ON events(date, start_time)")
            db.execute("CREATE TABLE IF NOT EXISTS metadata (key TEXT PRIMARY KEY, value TEXT NOT NULL)")
            first_run = not db.execute("SELECT 1 FROM metadata WHERE key = 'initialized'").fetchone()
            if first_run:
                if seed_demo:
                    self._seed(db)
                db.execute("INSERT INTO metadata VALUES ('initialized', '1')")

    @staticmethod
    def _serialize(row):
        if row is None:
            return None
        event = dict(row)
        event["completed"] = bool(event["completed"])
        event["is_demo"] = bool(event["is_demo"])
        return event

    def list(self, start: str, end: str, category=None, query="", completed=None):
        sql = "SELECT * FROM events WHERE date >= ? AND date < ?"
        params = [start, end]
        if category:
            sql += " AND category = ?"
            params.append(category)
        if query:
            # instr treats search text literally, including SQL wildcard characters.
            sql += " AND (instr(lower(title), lower(?)) > 0 OR instr(lower(notes), lower(?)) > 0 OR instr(lower(location), lower(?)) > 0)"
            params.extend([query] * 3)
        if completed is not None:
            sql += " AND completed = ?"
            params.append(int(completed))
        sql += " ORDER BY date, start_time, title"
        with self.connection() as db:
            return [self._serialize(row) for row in db.execute(sql, params)]

    def get(self, event_id: str):
        with self.connection() as db:
            return self._serialize(db.execute("SELECT * FROM events WHERE id = ?", (event_id,)).fetchone())

    def create(self, event: EventInput):
        with self.connection() as db:
            event_id = self._insert(db, event)
            return self._serialize(db.execute("SELECT * FROM events WHERE id = ?", (event_id,)).fetchone())

    @staticmethod
    def _insert(db, event: EventInput, is_demo=False):
        values = event.model_dump(mode="json")
        values.update(id=str(uuid4()), is_demo=int(is_demo))
        values["completed"] = int(values["completed"])
        values["created_at"] = values["updated_at"] = datetime.now(timezone.utc).isoformat()
        columns = ", ".join(values)
        placeholders = ", ".join("?" for _ in values)
        db.execute(f"INSERT INTO events ({columns}) VALUES ({placeholders})", list(values.values()))
        return values["id"]

    def update(self, event_id: str, changes: dict):
        with self.connection() as db:
            db.execute("BEGIN IMMEDIATE")
            current = self._serialize(db.execute("SELECT * FROM events WHERE id = ?", (event_id,)).fetchone())
            if current is None:
                return None
            body = {key: current[key] for key in EventInput.model_fields}
            body.update(changes)
            # Validate the merged interval; individual patch fields cannot validate it alone.
            validated = EventInput.model_validate(body).model_dump(mode="json")
            validated["completed"] = int(validated["completed"])
            validated["is_demo"] = 0
            validated["updated_at"] = datetime.now(timezone.utc).isoformat()
            assignments = ", ".join(f"{key} = ?" for key in validated)
            db.execute(f"UPDATE events SET {assignments} WHERE id = ?", [*validated.values(), event_id])
            return self._serialize(db.execute("SELECT * FROM events WHERE id = ?", (event_id,)).fetchone())

    def delete(self, event_id: str):
        with self.connection() as db:
            return db.execute("DELETE FROM events WHERE id = ?", (event_id,)).rowcount > 0

    def clear_demo(self):
        with self.connection() as db:
            return db.execute("DELETE FROM events WHERE is_demo = 1").rowcount

    def health(self):
        with self.connection() as db:
            db.execute("SELECT COUNT(*) FROM events").fetchone()

    def _seed(self, db):
        today = local_today()
        monday = today - timedelta(days=today.weekday())
        examples = [
            (0, "09:00", "10:00", "Planificar la semana", "trabajo", "Un café y las prioridades claras", "Escritorio", True),
            (0, "11:00", "12:30", "Diseño de la webapp", "estudio", "Explorar ideas de interfaz y experiencia de usuario.", "", False),
            (1, "09:30", "10:30", "Reunión de equipo", "trabajo", "Revisar avances y próximos pasos.", "Google Meet", False),
            (1, "15:00", "16:00", "Un rato para leer", "personal", "Desconectar, una página a la vez.", "", False),
            (2, "08:00", "09:00", "Movimiento y energía", "bienestar", "Una caminata para empezar el día.", "Parque", False),
            (2, "11:00", "12:30", "Proyecto · Módulo 6", "estudio", "Construir una agenda con Python y FastAPI.", "UAI", False),
            (3, "10:00", "11:00", "Avances del proyecto", "trabajo", "Compartir lo construido y recibir comentarios.", "", False),
            (3, "14:00", "15:30", "Tiempo para crear", "estudio", "Un bloque sin interrupciones.", "", False),
            (4, "09:00", "10:00", "Cerrar la semana", "trabajo", "Celebrar avances y ordenar pendientes.", "", False),
            (5, "10:00", "11:30", "Café con amigos", "personal", "Hacer espacio para lo que importa.", "Café de siempre", False),
        ]
        for day, start, end, title, category, notes, location, completed in examples:
            self._insert(db, EventInput(title=title, date=monday + timedelta(days=day),
                start_time=start, end_time=end, category=category, notes=notes,
                location=location, completed=completed), is_demo=True)
