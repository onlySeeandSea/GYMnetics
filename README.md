# GYMnetics

**AI-powered fitness, nutrition and body progression platform.**

> Genetics set the starting point. Discipline builds the results.
> **DISCIPLINE IS THE KEY.**

GYMnetics combines body analysis (BMR/TDEE/macros), macro and micronutrient tracking, a food scanner workflow,
gym and calisthenics training, supplements, hydration, progress analytics and an adaptive personalization engine.

Status: **Milestones 0–2** — a working, responsive, offline-first web app with accounts and two-way sync to a FastAPI backend.
See [docs/KNOWN_LIMITATIONS.md](docs/KNOWN_LIMITATIONS.md) for what is prototype-only.

## Repository layout

```
frontend/   React 19 + TypeScript + Vite + Tailwind CSS 4 (shadcn-style components), Recharts, Lucide, React Router
backend/    Python FastAPI + Pydantic + SQLAlchemy 2 + Alembic (SQLite locally, PostgreSQL in production)
docs/       Architecture, database, API, roadmap, decisions, limitations
scripts/    Shared tooling (e.g. export the sample food dataset to the backend seed)
docker-compose.yml   Local PostgreSQL
```

## Quick start

Requirements: Node 20+ (22 recommended), Python 3.11+.

### Frontend (works on its own — data is stored in the browser until you create an account)

```bash
cd frontend
npm install
npm run dev          # http://localhost:5173
```

### Backend (needed for accounts and sync)

```bash
cd backend
python -m venv .venv
# Windows: .venv\Scripts\activate    macOS/Linux: source .venv/bin/activate
pip install -r requirements-dev.txt
cp .env.example .env                 # SQLite by default
alembic upgrade head                 # create tables
uvicorn app.main:app --reload        # http://localhost:8000/docs
```

The Vite dev server proxies `/api` to `http://localhost:8000`. Open the app, then **Account & sync** to create an account; everything on the device uploads and stays in sync.

**Food databases (optional, free).** Searching USDA FoodData Central needs a free key from
https://api.data.gov/signup/ in `GYMNETICS_USDA_API_KEY`. Open Food Facts (packaged foods, barcodes) needs no key.
Filipino foods from the FNRI tables are added with the validating importer:
`python -m app.modules.nutrition.fct_import data/fnri_foods.csv` (dry run), then `--commit`. Start from
`backend/data/fnri_template.csv`.

Behind a reverse proxy, set `GYMNETICS_TRUST_PROXY_HEADERS=true` so sign-in rate limits see real client addresses.

To put the server online for free (Render plus Neon), follow [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md). For any other deployed backend (or the Android build) set `VITE_API_URL=https://your-host/api` when building the frontend, and set `GYMNETICS_ENVIRONMENT=production` plus a random `GYMNETICS_JWT_SECRET` on the server.

To use PostgreSQL: `docker compose up -d db`, set `GYMNETICS_DATABASE_URL=postgresql+psycopg://gymnetics:change-me@localhost:5432/gymnetics` in `backend/.env`, then `alembic upgrade head`.

### Tests

```bash
cd frontend && npm test                 # Vitest: calculations, personalization, onboarding UI
cd backend  && pytest                   # Pytest: calculations, API, per-user isolation, personalization rules
cd frontend && npx playwright test      # E2E incl. two-device sync (needs backend + dev server + `npx playwright install chromium`)
# The offline E2E needs a production build served by `npm run build && npx vite preview --port 4173`
# The food-database E2E needs the mock APIs: node e2e/support/mock-food-apis.mjs, and the backend started with the env vars in that file
```

### Production build

```bash
cd frontend && npm run build   # static files in frontend/dist, with an offline service worker (installable PWA)
npm run android:sync           # copy the build into the Android project (see docs/ANDROID.md)
```

The Android app is built in Android Studio from `frontend/android`. Step-by-step instructions, including how to point
it at your backend, are in [docs/ANDROID.md](docs/ANDROID.md).

## Documentation

- [Project overview](docs/PROJECT_OVERVIEW.md)
- [Architecture](docs/ARCHITECTURE.md)
- [Database design](docs/DATABASE_DESIGN.md)
- [API documentation](docs/API_DOCUMENTATION.md)
- [Development roadmap](docs/DEVELOPMENT_ROADMAP.md)
- [Android app and installable web app](docs/ANDROID.md)
- [AI assistant and food photos (Gemini or Claude): setup, cost, data, safety](docs/AI_ASSISTANT.md)
- [Decisions](docs/DECISIONS.md)
- [Known limitations](docs/KNOWN_LIMITATIONS.md)
- [Changelog](CHANGELOG.md)
