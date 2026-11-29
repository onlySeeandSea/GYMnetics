from typing import Literal

from fastapi import APIRouter
from pydantic import BaseModel, Field

from app.modules.body.service import calculate_targets

router = APIRouter(prefix="/body", tags=["body"])


class BodyProfileIn(BaseModel):
    age: int = Field(ge=15, le=100)
    sex: Literal["male", "female"]
    height_cm: float = Field(ge=120, le=230)
    weight_kg: float = Field(ge=30, le=300)
    target_weight_kg: float | None = Field(default=None, ge=30, le=300)
    activity_level: Literal["sedentary", "light", "moderate", "very", "extra"]
    goal: Literal["muscle_gain", "fat_loss", "recomposition", "maintenance", "strength", "general_fitness"]
    body_fat_pct: float | None = Field(default=None, ge=3, le=60)


class TargetsOut(BaseModel):
    bmr: int
    tdee: int
    calorie_target: int
    calorie_delta: int
    protein_g: int
    carbs_g: int
    fat_g: int
    fiber_g: int
    equation: str
    warnings: list[str]


@router.post("/targets", response_model=TargetsOut, summary="Calculate BMR, TDEE and macro targets")
def targets(p: BodyProfileIn) -> dict:
    return calculate_targets(weight_kg=p.weight_kg, height_cm=p.height_cm, age=p.age, sex=p.sex, activity_level=p.activity_level, goal=p.goal)
