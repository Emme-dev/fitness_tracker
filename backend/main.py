"""FitTrack REST API (FastAPI + SQLite).

Run:  py -m uvicorn main:app --reload      (from the backend folder)
Docs: http://127.0.0.1:8000/docs
"""
from __future__ import annotations

import calendar
import sqlite3
from contextlib import asynccontextmanager
from datetime import date, datetime, timedelta
from pathlib import Path
from typing import Literal, Optional

from fastapi import Depends, FastAPI, HTTPException, Query, Response
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

from database import get_db, init_db, reset_db

WorkoutType = Literal["Running", "Strength", "Cardio", "Swimming", "Yoga", "Walking", "Cycling"]
MealType = Literal["Breakfast", "Lunch", "Dinner", "Snack"]
ScheduleStatus = Literal["planned", "upcoming", "done"]
GoalKey = Literal["steps", "water", "calories", "active_minutes", "intake", "weekly_workouts"]


@asynccontextmanager
async def lifespan(_: FastAPI):
    init_db()
    yield


app = FastAPI(title="FitTrack API", version="2.0.0", lifespan=lifespan)
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://127.0.0.1:5173"],
    allow_methods=["*"],
    allow_headers=["*"],
)

Db = sqlite3.Connection


# ---------------------------------------------------------------- helpers

def today() -> date:
    return date.today()


def rows(cursor) -> list[dict]:
    return [dict(r) for r in cursor]


def now_iso() -> str:
    return datetime.now().isoformat(timespec="seconds")


def trend(current: float, previous: float) -> Optional[int]:
    if not previous:
        return None
    return round((current - previous) / previous * 100)


def goal_targets(db: Db) -> dict[str, float]:
    return {r["key"]: r["target"] for r in db.execute("SELECT key, target FROM goals")}


def get_log(db: Db, day: date) -> dict:
    row = db.execute("SELECT * FROM daily_log WHERE day = ?", (day.isoformat(),)).fetchone()
    return dict(row) if row else {"day": day.isoformat(), "steps": 0, "water_ml": 0, "heart_rate": None}


def workout_totals(db: Db, start: date, end: Optional[date] = None) -> dict:
    end = end or start
    row = db.execute(
        """SELECT COUNT(*) AS count, COALESCE(SUM(calories), 0) AS calories,
                  COALESCE(SUM(duration), 0) AS minutes, COALESCE(SUM(distance), 0) AS distance
           FROM workouts WHERE day BETWEEN ? AND ?""",
        (start.isoformat(), end.isoformat()),
    ).fetchone()
    return dict(row)


def week_start(day: date) -> date:
    return day - timedelta(days=day.weekday())


def notify(db: Db, message: str) -> None:
    db.execute("INSERT INTO notifications (message, created_at) VALUES (?, ?)", (message, now_iso()))


def crossed(before: float, after: float, target: float) -> bool:
    return before < target <= after


def get_or_404(db: Db, table: str, item_id: int) -> dict:
    row = db.execute(f"SELECT * FROM {table} WHERE id = ?", (item_id,)).fetchone()
    if not row:
        raise HTTPException(404, f"{table[:-1].capitalize()} {item_id} not found")
    return dict(row)


# ---------------------------------------------------------------- models

class WorkoutIn(BaseModel):
    name: str = Field(min_length=1, max_length=60)
    type: WorkoutType
    duration: int = Field(gt=0, le=600)
    calories: int = Field(ge=0, le=5000)
    distance: float = Field(default=0, ge=0, le=500)
    day: Optional[date] = None


class MealIn(BaseModel):
    name: str = Field(min_length=1, max_length=60)
    meal_type: MealType
    calories: int = Field(ge=0, le=5000)
    protein: float = Field(default=0, ge=0, le=500)
    carbs: float = Field(default=0, ge=0, le=1000)
    fat: float = Field(default=0, ge=0, le=500)
    day: Optional[date] = None


class ScheduleIn(BaseModel):
    time: str = Field(pattern=r"^([01]\d|2[0-3]):[0-5]\d$")
    title: str = Field(min_length=1, max_length=60)
    detail: str = Field(default="", max_length=80)
    day: Optional[date] = None


class SchedulePatch(BaseModel):
    status: ScheduleStatus


class DailyLogIn(BaseModel):
    water_ml: int = Field(default=0, ge=-5000, le=5000, description="Change in millilitres")
    steps: int = Field(default=0, ge=-50000, le=50000, description="Change in steps")


class WeightIn(BaseModel):
    kg: float = Field(gt=20, lt=400)
    day: Optional[date] = None


class GoalsIn(BaseModel):
    targets: dict[GoalKey, float]


class ProfileIn(BaseModel):
    name: str = Field(min_length=1, max_length=40)


# ---------------------------------------------------------------- dashboard

@app.get("/api/dashboard")
def dashboard(db: Db = Depends(get_db)):
    t, y = today(), today() - timedelta(days=1)
    now_totals, prev_totals = workout_totals(db, t), workout_totals(db, y)
    log, prev_log = get_log(db, t), get_log(db, y)
    targets = goal_targets(db)
    heart_rate = log["heart_rate"] or prev_log["heart_rate"] or 72

    return {
        "stats": {
            "calories": {"value": now_totals["calories"], "trend": trend(now_totals["calories"], prev_totals["calories"])},
            "minutes": {"value": now_totals["minutes"], "trend": trend(now_totals["minutes"], prev_totals["minutes"])},
            "distance": {"value": round(now_totals["distance"], 1), "trend": trend(now_totals["distance"], prev_totals["distance"])},
            "heart_rate": {"value": heart_rate, "status": "Normal" if 60 <= heart_rate <= 100 else "Check"},
        },
        "goals": {
            "steps": {"value": log["steps"], "target": targets["steps"]},
            "water": {"value": log["water_ml"], "target": targets["water"]},
            "calories": {"value": now_totals["calories"], "target": targets["calories"]},
        },
        "recent": rows(db.execute("SELECT * FROM workouts ORDER BY day DESC, created_at DESC LIMIT 3")),
        "schedule": rows(db.execute("SELECT * FROM schedule WHERE day = ? ORDER BY time", (t.isoformat(),))),
    }


@app.get("/api/activity")
def activity(
    period: Literal["this_week", "last_week", "this_month"] = Query("this_week", alias="range"),
    db: Db = Depends(get_db),
):
    t = today()
    if period == "this_month":
        start = t.replace(day=1)
        end = t.replace(day=calendar.monthrange(t.year, t.month)[1])
        prev_end = start - timedelta(days=1)
        prev_start = prev_end.replace(day=1)
    else:
        start = week_start(t) - timedelta(days=7 if period == "last_week" else 0)
        end = start + timedelta(days=6)
        prev_start, prev_end = start - timedelta(days=7), start - timedelta(days=1)
    if start <= t <= end:
        # Period still in progress: compare against the same number of elapsed days.
        prev_end = min(prev_end, prev_start + (t - start))

    per_day: dict[str, dict[str, int]] = {}
    for r in db.execute(
        """SELECT day, SUM(CASE WHEN type = 'Walking' THEN 0 ELSE duration END) AS workout,
                  SUM(CASE WHEN type = 'Walking' THEN duration ELSE 0 END) AS walking
           FROM workouts WHERE day BETWEEN ? AND ? GROUP BY day""",
        (start.isoformat(), end.isoformat()),
    ):
        per_day[r["day"]] = {"workout": r["workout"], "walking": r["walking"]}

    buckets = []
    if period == "this_month":
        chunk_start = start
        while chunk_start <= end:
            chunk_end = min(chunk_start + timedelta(days=6), end)
            days = [(chunk_start + timedelta(days=i)).isoformat() for i in range((chunk_end - chunk_start).days + 1)]
            buckets.append({
                "label": f"{chunk_start.day}–{chunk_end.day}",
                "workout": sum(per_day.get(d, {}).get("workout", 0) for d in days),
                "walking": sum(per_day.get(d, {}).get("walking", 0) for d in days),
                "current": chunk_start <= t <= chunk_end,
            })
            chunk_start = chunk_end + timedelta(days=1)
    else:
        for i in range(7):
            d = start + timedelta(days=i)
            data = per_day.get(d.isoformat(), {})
            buckets.append({
                "label": d.strftime("%a"),
                "workout": data.get("workout", 0),
                "walking": data.get("walking", 0),
                "current": d == t,
            })

    total = sum(b["workout"] + b["walking"] for b in buckets)
    previous = workout_totals(db, prev_start, prev_end)["minutes"]
    return {"range": period, "buckets": buckets, "total_minutes": total, "change": trend(total, previous)}


# ---------------------------------------------------------------- workouts

@app.get("/api/workouts")
def list_workouts(
    type: Optional[WorkoutType] = None,
    q: Optional[str] = None,
    limit: int = Query(default=500, ge=1, le=1000),
    db: Db = Depends(get_db),
):
    sql, params = "SELECT * FROM workouts WHERE 1 = 1", []
    if type:
        sql += " AND type = ?"
        params.append(type)
    if q:
        sql += " AND name LIKE ?"
        params.append(f"%{q}%")
    sql += " ORDER BY day DESC, created_at DESC LIMIT ?"
    params.append(limit)
    return rows(db.execute(sql, params))


@app.post("/api/workouts", status_code=201)
def create_workout(body: WorkoutIn, db: Db = Depends(get_db)):
    day = body.day or today()
    before = workout_totals(db, day)
    cur = db.execute(
        "INSERT INTO workouts (name, type, duration, calories, distance, day, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
        (body.name.strip(), body.type, body.duration, body.calories, round(body.distance, 2), day.isoformat(), now_iso()),
    )
    if day == today():
        after = workout_totals(db, day)
        targets = goal_targets(db)
        if crossed(before["calories"], after["calories"], targets["calories"]):
            notify(db, f"Goal reached: you burned {int(after['calories']):,} kcal today 🔥")
        if crossed(before["minutes"], after["minutes"], targets["active_minutes"]):
            notify(db, f"You hit {int(targets['active_minutes'])} active minutes today. Nice work!")
    return get_or_404(db, "workouts", cur.lastrowid)


@app.put("/api/workouts/{workout_id}")
def update_workout(workout_id: int, body: WorkoutIn, db: Db = Depends(get_db)):
    existing = get_or_404(db, "workouts", workout_id)
    db.execute(
        "UPDATE workouts SET name = ?, type = ?, duration = ?, calories = ?, distance = ?, day = ? WHERE id = ?",
        (body.name.strip(), body.type, body.duration, body.calories, round(body.distance, 2),
         (body.day.isoformat() if body.day else existing["day"]), workout_id),
    )
    return get_or_404(db, "workouts", workout_id)


@app.delete("/api/workouts/{workout_id}", status_code=204)
def delete_workout(workout_id: int, db: Db = Depends(get_db)):
    get_or_404(db, "workouts", workout_id)
    db.execute("DELETE FROM workouts WHERE id = ?", (workout_id,))
    return Response(status_code=204)


# ---------------------------------------------------------------- progress

@app.get("/api/progress")
def progress(db: Db = Depends(get_db)):
    t = today()
    this_week = week_start(t)

    weekly = []
    for i in range(7, -1, -1):
        start = this_week - timedelta(weeks=i)
        totals = workout_totals(db, start, start + timedelta(days=6))
        weekly.append({
            "label": start.strftime("%d %b").lstrip("0"),
            "minutes": totals["minutes"],
            "calories": totals["calories"],
            "count": totals["count"],
            "current": i == 0,
        })

    active_days = {r["day"] for r in db.execute("SELECT DISTINCT day FROM workouts")}
    cursor_day = t if t.isoformat() in active_days else t - timedelta(days=1)
    streak = 0
    while cursor_day.isoformat() in active_days:
        streak += 1
        cursor_day -= timedelta(days=1)

    def best(column: str):
        row = db.execute(f"SELECT * FROM workouts WHERE {column} > 0 ORDER BY {column} DESC, day DESC LIMIT 1").fetchone()
        return dict(row) if row else None

    month_start = t - timedelta(days=29)
    by_type = rows(db.execute(
        """SELECT type, COUNT(*) AS count, SUM(duration) AS minutes FROM workouts
           WHERE day >= ? GROUP BY type ORDER BY minutes DESC""",
        (month_start.isoformat(),),
    ))

    return {
        "weekly": weekly,
        "streak": streak,
        "last_30_days": workout_totals(db, month_start, t),
        "previous_30_days": workout_totals(db, month_start - timedelta(days=30), month_start - timedelta(days=1)),
        "records": {
            "longest": best("duration"),
            "calories": best("calories"),
            "distance": best("distance"),
        },
        "by_type": by_type,
    }


@app.get("/api/weights")
def list_weights(db: Db = Depends(get_db)):
    return rows(db.execute("SELECT * FROM weights ORDER BY day"))


@app.post("/api/weights", status_code=201)
def log_weight(body: WeightIn, db: Db = Depends(get_db)):
    day = (body.day or today()).isoformat()
    db.execute(
        "INSERT INTO weights (day, kg) VALUES (?, ?) ON CONFLICT(day) DO UPDATE SET kg = excluded.kg",
        (day, round(body.kg, 1)),
    )
    return dict(db.execute("SELECT * FROM weights WHERE day = ?", (day,)).fetchone())


# ---------------------------------------------------------------- nutrition

@app.get("/api/meals")
def list_meals(day: Optional[date] = None, db: Db = Depends(get_db)):
    d = day or today()
    meals = rows(db.execute("SELECT * FROM meals WHERE day = ? ORDER BY created_at", (d.isoformat(),)))
    return {
        "day": d.isoformat(),
        "meals": meals,
        "burned": workout_totals(db, d)["calories"],
        "target": goal_targets(db)["intake"],
    }


@app.post("/api/meals", status_code=201)
def create_meal(body: MealIn, db: Db = Depends(get_db)):
    cur = db.execute(
        "INSERT INTO meals (name, meal_type, calories, protein, carbs, fat, day, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
        (body.name.strip(), body.meal_type, body.calories, body.protein, body.carbs, body.fat,
         (body.day or today()).isoformat(), now_iso()),
    )
    return get_or_404(db, "meals", cur.lastrowid)


@app.delete("/api/meals/{meal_id}", status_code=204)
def delete_meal(meal_id: int, db: Db = Depends(get_db)):
    get_or_404(db, "meals", meal_id)
    db.execute("DELETE FROM meals WHERE id = ?", (meal_id,))
    return Response(status_code=204)


# ---------------------------------------------------------------- goals & daily log

@app.get("/api/goals")
def list_goals(db: Db = Depends(get_db)):
    t = today()
    log = get_log(db, t)
    totals = workout_totals(db, t)
    intake = db.execute("SELECT COALESCE(SUM(calories), 0) FROM meals WHERE day = ?", (t.isoformat(),)).fetchone()[0]
    weekly = db.execute(
        "SELECT COUNT(*) FROM workouts WHERE type != 'Walking' AND day BETWEEN ? AND ?",
        (week_start(t).isoformat(), t.isoformat()),
    ).fetchone()[0]
    current = {
        "steps": log["steps"],
        "water": log["water_ml"],
        "calories": totals["calories"],
        "active_minutes": totals["minutes"],
        "intake": intake,
        "weekly_workouts": weekly,
    }
    return [{**dict(r), "current": current[r["key"]]} for r in db.execute("SELECT * FROM goals")]


@app.put("/api/goals")
def update_goals(body: GoalsIn, db: Db = Depends(get_db)):
    for key, target in body.targets.items():
        if target <= 0:
            raise HTTPException(422, f"Target for {key} must be greater than zero")
        db.execute("UPDATE goals SET target = ? WHERE key = ?", (target, key))
    return list_goals(db)


@app.post("/api/today")
def log_today(body: DailyLogIn, db: Db = Depends(get_db)):
    t = today()
    before = get_log(db, t)
    steps = max(0, before["steps"] + body.steps)
    water = max(0, before["water_ml"] + body.water_ml)
    db.execute(
        """INSERT INTO daily_log (day, steps, water_ml) VALUES (?, ?, ?)
           ON CONFLICT(day) DO UPDATE SET steps = excluded.steps, water_ml = excluded.water_ml""",
        (t.isoformat(), steps, water),
    )
    targets = goal_targets(db)
    if crossed(before["steps"], steps, targets["steps"]):
        notify(db, f"Step goal smashed: {steps:,} steps today 👟")
    if crossed(before["water_ml"], water, targets["water"]):
        notify(db, "Hydration goal reached 💧")
    return get_log(db, t)


# ---------------------------------------------------------------- schedule

@app.get("/api/schedule")
def list_schedule(day: Optional[date] = None, db: Db = Depends(get_db)):
    return rows(db.execute("SELECT * FROM schedule WHERE day = ? ORDER BY time", ((day or today()).isoformat(),)))


@app.post("/api/schedule", status_code=201)
def create_schedule(body: ScheduleIn, db: Db = Depends(get_db)):
    cur = db.execute(
        "INSERT INTO schedule (day, time, title, detail) VALUES (?, ?, ?, ?)",
        ((body.day or today()).isoformat(), body.time, body.title.strip(), body.detail.strip()),
    )
    return get_or_404(db, "schedule", cur.lastrowid)


@app.patch("/api/schedule/{item_id}")
def update_schedule(item_id: int, body: SchedulePatch, db: Db = Depends(get_db)):
    get_or_404(db, "schedule", item_id)
    db.execute("UPDATE schedule SET status = ? WHERE id = ?", (body.status, item_id))
    return get_or_404(db, "schedule", item_id)


@app.delete("/api/schedule/{item_id}", status_code=204)
def delete_schedule(item_id: int, db: Db = Depends(get_db)):
    get_or_404(db, "schedule", item_id)
    db.execute("DELETE FROM schedule WHERE id = ?", (item_id,))
    return Response(status_code=204)


# ---------------------------------------------------------------- notifications & profile

@app.get("/api/notifications")
def list_notifications(db: Db = Depends(get_db)):
    return rows(db.execute("SELECT * FROM notifications ORDER BY created_at DESC, id DESC LIMIT 20"))


@app.post("/api/notifications/read")
def read_notifications(db: Db = Depends(get_db)):
    db.execute("UPDATE notifications SET read = 1")
    return {"ok": True}


@app.get("/api/profile")
def get_profile(db: Db = Depends(get_db)):
    return dict(db.execute("SELECT * FROM profile WHERE id = 1").fetchone())


@app.put("/api/profile")
def update_profile(body: ProfileIn, db: Db = Depends(get_db)):
    db.execute("UPDATE profile SET name = ? WHERE id = 1", (body.name.strip(),))
    return get_profile(db)


@app.post("/api/reset")
def reset():
    reset_db()
    return {"ok": True}


@app.get("/api/health")
def health():
    return {"status": "ok"}


# Serve the production React build (frontend/dist) when it exists.
DIST = Path(__file__).resolve().parent.parent / "frontend" / "dist"
if DIST.is_dir():
    app.mount("/", StaticFiles(directory=DIST, html=True), name="frontend")
