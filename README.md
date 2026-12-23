# FitTrack

A responsive fitness tracking dashboard for monitoring workouts, activity, goals, nutrition, and daily schedules — built with a **React** frontend and a **Python (FastAPI + SQLite)** backend, with light and dark themes.

## Features

- **Dashboard** — live stats for calories, active minutes, distance and heart rate with trends vs yesterday, an interactive weekly/monthly activity chart (hover for details), animated goal rings with quick-add buttons, recent workouts and today's schedule (click a status to cycle Planned → Next → Done, or plan a new session)
- **Workouts** — full history grouped by day, search, filters by type, sort options, period switcher, totals, and edit / log again / delete (with undo)
- **Progress** — workout streak, 8-week training chart (time or calories), weight trend line chart with weigh-in logging, personal records and training mix
- **Nutrition** — daily food diary by meal with day navigation, quick-add presets, calorie ring, macro bars and net calories
- **Goals** — six goals (steps, water, calories burned, active minutes, calorie intake, workouts per week) with editable targets and quick logging
- **Dark theme** — toggle in the top bar (or press `T`), or choose Light / Dark / System in Settings; the choice is remembered
- **Notifications** — generated automatically when you reach a goal
- **Keyboard shortcuts** — `N` log workout, `T` toggle theme, `1`–`5` switch pages, `,` settings
- Responsive desktop and mobile layouts, toasts, and reduced-motion support

## Project structure

```
backend/            FastAPI REST API + SQLite database
  main.py           API routes
  database.py       Schema and demo-data seeding
  requirements.txt
frontend/           React app (Vite)
  src/App.jsx       Layout, routing, shortcuts, theme
  src/views/        Dashboard, Workouts, Progress, Nutrition, Goals, Settings
  src/components/   Charts, dialogs, sidebar, notifications, workout rows
  src/lib/          API client, hooks, formatting helpers, app context
  src/styles.css    Design tokens (light + dark) and styles
legacy/             The original plain HTML/CSS/JS version
```

## Run locally

Requires Python 3.10+ and Node.js 18+.

**1. Backend** (http://127.0.0.1:8000, interactive API docs at `/docs`):

```bash
cd backend
pip install -r requirements.txt
python -m uvicorn main:app --reload
```

On Windows you can use `py` instead of `python`. The first run creates `fittrack.db` with about 10 weeks of demo data. Reset it at any time from **Settings → Reset data**.

**2. Frontend** (in a second terminal):

```bash
cd frontend
npm install
npm run dev
```

Open http://localhost:5173. Vite forwards `/api` requests to the backend.

### Single-server mode

Build the frontend once and the backend serves it too:

```bash
cd frontend && npm run build
cd ../backend && python -m uvicorn main:app
```

Then open http://127.0.0.1:8000.

### Docker

With Docker Desktop running:

```bash
docker compose up --build -d
```

Open http://localhost:8000. A single container builds the frontend and serves it from the API. Data is kept in the `fittrack-data` volume between restarts.

- Stop: `docker compose down`
- Stop and erase data: `docker compose down -v`
- Logs: `docker compose logs -f`

## API overview

| Method | Endpoint | Purpose |
| --- | --- | --- |
| GET | `/api/dashboard` | Today's stats, goal progress, recent workouts, schedule |
| GET | `/api/activity?range=this_week\|last_week\|this_month` | Activity chart data |
| GET/POST | `/api/workouts` | List (filter by `type`, `q`) / create workouts |
| PUT/DELETE | `/api/workouts/{id}` | Update / delete a workout |
| GET | `/api/progress` | Weekly totals, streak, records, training mix |
| GET/POST | `/api/weights` | Weight history / log a weigh-in |
| GET/POST | `/api/meals?day=YYYY-MM-DD` | Food diary / add a meal |
| DELETE | `/api/meals/{id}` | Remove a meal |
| GET/PUT | `/api/goals` | Goals with current progress / update targets |
| POST | `/api/today` | Add steps or water for today |
| GET/POST | `/api/schedule` | Today's plan / add a session |
| PATCH/DELETE | `/api/schedule/{id}` | Change status / remove |
| GET | `/api/notifications` | Recent notifications |
| POST | `/api/notifications/read` | Mark all as read |
| GET/PUT | `/api/profile` | Display name |
| POST | `/api/reset` | Restore demo data |
