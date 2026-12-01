# Day 7 — Docker Compose & Dependencies (Fitness Coaching App)

A containerized **Fitness Coaching API** (workout plans, workout sessions, and client progress analytics) paired with **MongoDB** using Docker Compose, environment variables, a named volume, health checks, and `service_healthy` dependency readiness.

## Architecture Diagram

```mermaid
flowchart LR
    Client["API Client (curl / Postman)"] -->|HTTP :8000| App["app (fitness-api)<br/>Node.js + Express<br/>Healthcheck: GET /health"]
    App -->|"depends_on: condition: service_healthy"| DB["mongo (fitness-mongo)<br/>MongoDB 7<br/>Healthcheck: mongosh ping"]
    DB -->|Persists data| Vol[("Named Volume<br/>fitness_mongo_data<br/>(/data/db)")]
```

## Key Compose Features Implemented

1. **Environment Variables (`.env` / `.env.example`)**
   - `PORT`, `MONGO_INITDB_ROOT_USERNAME`, `MONGO_INITDB_ROOT_PASSWORD`, `MONGO_DB`, and `MONGODB_URI` are injected into both services from `.env`.
2. **Named Volume (`fitness_mongo_data`)**
   - Mounted at `/data/db` on `mongo` so workout plans and logged sessions survive `docker compose down` and container recreation.
3. **Health Checks**
   - `mongo`: runs `mongosh --quiet --eval "db.adminCommand('ping').ok"` every 10s.
   - `app`: queries `http://localhost:8000/health` (which verifies `mongoose.connection.readyState === 1`) every 10s.
4. **Dependency Readiness**
   - `app` declares `depends_on: mongo: condition: service_healthy`, ensuring Express only starts after MongoDB passes its health check.

## API Endpoints

- `GET /health` — Service and MongoDB connection health check
- `POST /api/v1/plans` — Create a workout plan (`name`, `coachId`, `clientId`, `goal`, `exercises`)
- `GET /api/v1/plans` — List workout plans (filterable by `coachId`, `clientId`, `status`)
- `POST /api/v1/sessions` — Log a completed workout session (`planId`, `clientId`, `durationMinutes`, `caloriesBurned`, `notes`)
- `GET /api/v1/analytics/progress/:clientId` — Aggregate client progress analytics (plans breakdown, total sessions, duration, calories, recent sessions)

### Example Requests

```bash
# 1. Create a workout plan
curl -X POST http://localhost:8000/api/v1/plans \
  -H "Content-Type: application/json" \
  -d '{
    "name": "Hypertrophy Split A",
    "coachId": "coach-101",
    "clientId": "client-202",
    "goal": "strength",
    "exercises": ["Squat", "Bench Press", "Barbell Row"]
  }'

# 2. Log a workout session
curl -X POST http://localhost:8000/api/v1/sessions \
  -H "Content-Type: application/json" \
  -d '{
    "planId": "<PLAN_ID>",
    "clientId": "client-202",
    "durationMinutes": 55,
    "caloriesBurned": 420,
    "notes": "Hit PR on squat"
  }'

# 3. Fetch client progress analytics
curl http://localhost:8000/api/v1/analytics/progress/client-202
```

## Running the Stack

```bash
docker compose up -d --build
docker compose ps
```
