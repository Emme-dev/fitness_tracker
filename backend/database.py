"""SQLite storage and demo-data seeding for the FitTrack API."""
from __future__ import annotations

import os
import random
import sqlite3
from datetime import date, datetime, timedelta
from pathlib import Path

DB_PATH = Path(os.environ.get("FITTRACK_DB", Path(__file__).with_name("fittrack.db")))

SCHEMA = """
CREATE TABLE IF NOT EXISTS profile (
    id    INTEGER PRIMARY KEY CHECK (id = 1),
    name  TEXT NOT NULL,
    plan  TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS goals (
    key    TEXT PRIMARY KEY,
    label  TEXT NOT NULL,
    target REAL NOT NULL,
    unit   TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS daily_log (
    day        TEXT PRIMARY KEY,
    steps      INTEGER NOT NULL DEFAULT 0,
    water_ml   INTEGER NOT NULL DEFAULT 0,
    heart_rate INTEGER
);
CREATE TABLE IF NOT EXISTS workouts (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    name       TEXT NOT NULL,
    type       TEXT NOT NULL,
    duration   INTEGER NOT NULL,
    calories   INTEGER NOT NULL,
    distance   REAL NOT NULL DEFAULT 0,
    day        TEXT NOT NULL,
    created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_workouts_day ON workouts(day);
CREATE TABLE IF NOT EXISTS meals (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    name       TEXT NOT NULL,
    meal_type  TEXT NOT NULL,
    calories   INTEGER NOT NULL,
    protein    REAL NOT NULL DEFAULT 0,
    carbs      REAL NOT NULL DEFAULT 0,
    fat        REAL NOT NULL DEFAULT 0,
    day        TEXT NOT NULL,
    created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_meals_day ON meals(day);
CREATE TABLE IF NOT EXISTS schedule (
    id      INTEGER PRIMARY KEY AUTOINCREMENT,
    day     TEXT NOT NULL,
    time    TEXT NOT NULL,
    title   TEXT NOT NULL,
    detail  TEXT NOT NULL DEFAULT '',
    status  TEXT NOT NULL DEFAULT 'planned'
);
CREATE TABLE IF NOT EXISTS weights (
    id  INTEGER PRIMARY KEY AUTOINCREMENT,
    day TEXT NOT NULL UNIQUE,
    kg  REAL NOT NULL
);
CREATE TABLE IF NOT EXISTS notifications (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    message    TEXT NOT NULL,
    created_at TEXT NOT NULL,
    read       INTEGER NOT NULL DEFAULT 0
);
"""

TABLES = ("profile", "goals", "daily_log", "workouts", "meals", "schedule", "weights", "notifications")

DEFAULT_GOALS = [
    ("steps", "Steps", 10000, "steps"),
    ("water", "Water", 2500, "ml"),
    ("calories", "Calories burned", 1000, "kcal"),
    ("active_minutes", "Active minutes", 60, "min"),
    ("intake", "Calorie intake", 2200, "kcal"),
    ("weekly_workouts", "Workouts per week", 5, "sessions"),
]

# name, type, (min, max) duration, kcal per minute, km per minute
WORKOUT_TEMPLATES = [
    ("Morning run", "Running", (25, 45), 12.5, 0.16),
    ("Strength training", "Strength", (35, 55), 5.4, 0),
    ("Swimming", "Swimming", (25, 40), 10.6, 0.043),
    ("HIIT circuit", "Cardio", (20, 30), 12.0, 0),
    ("Evening yoga", "Yoga", (30, 50), 3.4, 0),
    ("Cycling", "Cycling", (40, 70), 8.6, 0.38),
]


def connect() -> sqlite3.Connection:
    conn = sqlite3.connect(DB_PATH, check_same_thread=False)
    conn.row_factory = sqlite3.Row
    return conn


def get_db():
    """FastAPI dependency: one connection per request, committed on success."""
    conn = connect()
    try:
        yield conn
        conn.commit()
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()


def init_db() -> None:
    conn = connect()
    try:
        conn.executescript(SCHEMA)
        if conn.execute("SELECT COUNT(*) FROM profile").fetchone()[0] == 0:
            seed(conn)
        conn.commit()
    finally:
        conn.close()


def reset_db() -> None:
    conn = connect()
    try:
        for table in TABLES:
            conn.execute(f"DELETE FROM {table}")
        conn.execute("DELETE FROM sqlite_sequence")
        seed(conn)
        conn.commit()
    finally:
        conn.close()


def _stamp(day: date, hour: int, minute: int = 0) -> str:
    return datetime(day.year, day.month, day.day, hour, minute).isoformat(timespec="seconds")


def _add_workout(conn, name, type_, duration, calories, distance, day, hour, minute=0):
    conn.execute(
        "INSERT INTO workouts (name, type, duration, calories, distance, day, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
        (name, type_, duration, calories, round(distance, 1), day.isoformat(), _stamp(day, hour, minute)),
    )


def _add_meal(conn, day, meal_type, name, calories, protein, carbs, fat, hour):
    conn.execute(
        "INSERT INTO meals (name, meal_type, calories, protein, carbs, fat, day, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
        (name, meal_type, calories, protein, carbs, fat, day.isoformat(), _stamp(day, hour)),
    )


def seed(conn: sqlite3.Connection) -> None:
    """Fill the database with ~10 weeks of believable history ending today."""
    rng = random.Random(42)
    today = date.today()

    conn.execute("INSERT INTO profile (id, name, plan) VALUES (1, 'Jamie Smith', 'Free plan')")
    conn.executemany("INSERT INTO goals (key, label, target, unit) VALUES (?, ?, ?, ?)", DEFAULT_GOALS)

    for offset in range(70, 0, -1):
        day = today - timedelta(days=offset)
        if offset > 1 and rng.random() > 0.18:  # ~1 rest day a week
            for _ in range(rng.choice([1, 1, 2])):
                name, type_, (lo, hi), kpm, dpm = rng.choice(WORKOUT_TEMPLATES)
                duration = rng.randint(lo, hi)
                _add_workout(conn, name, type_, duration, round(duration * kpm), duration * dpm, day, rng.randint(6, 19), rng.choice([0, 15, 30, 45]))
        if rng.random() < 0.85:
            duration = rng.randint(15, 45)
            _add_workout(conn, "Walk", "Walking", duration, round(duration * 4.2), duration * 0.085, day, 12, 30)
        conn.execute(
            "INSERT INTO daily_log (day, steps, water_ml, heart_rate) VALUES (?, ?, ?, ?)",
            (day.isoformat(), rng.randint(5500, 12800), rng.randrange(1500, 3000, 250), rng.randint(66, 77)),
        )

    yesterday = today - timedelta(days=1)
    _add_workout(conn, "Swimming", "Swimming", 28, 300, 1.2, yesterday, 20, 10)

    # Today matches the original dashboard figures.
    _add_workout(conn, "Strength training", "Strength", 43, 230, 0, today, 6, 30)
    _add_workout(conn, "Morning run", "Running", 32, 410, 5.2, today, 7, 30)
    conn.execute("INSERT INTO daily_log (day, steps, water_ml, heart_rate) VALUES (?, 8840, 1800, 72)", (today.isoformat(),))

    weight = 76.4
    for offset in range(70, -1, -2):
        weight -= rng.uniform(0.02, 0.16)
        conn.execute(
            "INSERT INTO weights (day, kg) VALUES (?, ?)",
            ((today - timedelta(days=offset)).isoformat(), round(weight + rng.uniform(-0.2, 0.2), 1)),
        )

    for day in (yesterday, today):
        _add_meal(conn, day, "Breakfast", "Oatmeal with berries", 380, 12, 64, 8, 7)
        _add_meal(conn, day, "Snack", "Greek yogurt", 150, 15, 12, 4, 10)
        _add_meal(conn, day, "Lunch", "Chicken quinoa bowl", 560, 42, 58, 16, 13)
    _add_meal(conn, yesterday, "Dinner", "Salmon & roasted vegetables", 620, 40, 34, 32, 19)

    for day, time, title, detail, status in [
        (today, "07:30", "Morning cardio", "30 min · Medium intensity", "done"),
        (today, "12:30", "Lunch & stretch", "15 min · Recovery", "upcoming"),
        (today, "18:00", "Upper body", "45 min · Strength", "planned"),
        (today + timedelta(days=1), "07:00", "Easy run", "40 min · Low intensity", "planned"),
        (today + timedelta(days=1), "19:00", "Yoga flow", "30 min · Mobility", "planned"),
    ]:
        conn.execute(
            "INSERT INTO schedule (day, time, title, detail, status) VALUES (?, ?, ?, ?, ?)",
            (day.isoformat(), time, title, detail, status),
        )

    now = datetime.now()
    for minutes_ago, message in [
        (25, "You're 1,160 steps away from your daily goal."),
        (180, "New personal best: 5.2 km morning run 🎉"),
        (60 * 26, "Your weekly activity report is ready."),
    ]:
        conn.execute(
            "INSERT INTO notifications (message, created_at) VALUES (?, ?)",
            (message, (now - timedelta(minutes=minutes_ago)).isoformat(timespec="seconds")),
        )
