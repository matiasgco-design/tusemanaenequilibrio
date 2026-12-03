from datetime import date as Date
from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field, StringConstraints, field_validator, model_validator

Category = Literal["trabajo", "personal", "estudio", "bienestar"]
Title = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=120)]
Clock = Annotated[str, Field(pattern=r"^([01]\d|2[0-3]):[0-5]\d$")]


class EventInput(BaseModel):
    model_config = ConfigDict(extra="forbid")

    title: Title
    date: Date = Field(ge=Date(1900, 1, 1), le=Date(9998, 12, 31))
    start_time: Clock
    end_time: Clock
    category: Category = "trabajo"
    location: str = Field(default="", max_length=180)
    notes: str = Field(default="", max_length=2000)
    completed: bool = False

    @field_validator("location", "notes")
    @classmethod
    def trim_text(cls, value: str) -> str:
        return value.strip()

    @model_validator(mode="after")
    def check_time_range(self):
        if self.end_time <= self.start_time:
            raise ValueError("La hora de término debe ser posterior a la hora de inicio, en el mismo día.")
        return self


class EventPatch(BaseModel):
    model_config = ConfigDict(extra="forbid")

    title: Title | None = None
    date: Date | None = None
    start_time: Clock | None = None
    end_time: Clock | None = None
    category: Category | None = None
    location: str | None = Field(default=None, max_length=180)
    notes: str | None = Field(default=None, max_length=2000)
    completed: bool | None = None

    @model_validator(mode="before")
    @classmethod
    def reject_null(cls, values):
        if isinstance(values, dict) and (not values or any(value is None for value in values.values())):
            raise ValueError("Envía al menos un campo y no uses valores nulos.")
        return values


class Event(EventInput):
    id: str
    is_demo: bool
    created_at: str
    updated_at: str


class WeekEvents(BaseModel):
    start: Date
    end: Date
    events: list[Event]
