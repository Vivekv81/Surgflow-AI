# Backend — FastAPI

All backend behaviour of the Surgflow AI lives in this package. There is no
Node.js/TypeScript service anywhere in the backend.

```
app/
├── main.py              app factory, CORS, exception handlers, routers
├── api/
│   ├── deps.py          settings/repository/engine/pipeline wiring
│   └── routes/          health.py, model.py, videos.py, analyses.py
├── core/                config.py, logging.py, errors.py, phases.py
├── inference/           engine.py (checkpoint loading + batched prediction)
├── preprocessing/       transforms.py (BGR frame -> normalised tensor)
├── reports/             export.py (CSV + PDF)
├── schemas/             Pydantic request/response models
├── services/            pipeline.py (job), analyses.py (API services)
├── storage/             db.py, repository.py, files.py
├── temporal/            aggregation.py (segments, transitions, summary)
└── video/               probe.py (validation/metadata), frames.py (sampling)
```

## Run

```bash
cd ..
PYTHONPATH=backend:. .venv/bin/uvicorn app.main:app --app-dir backend --host 0.0.0.0 --port 8000
```

Swagger UI: <http://localhost:8000/docs>.

`PYTHONPATH` must include both this directory (for `app.*`) and the repository root (for
`ml.*`, which supplies the model and temporal code shared with training).

## Configuration

Every setting is read from the environment (or `backend/.env`) via
`app/core/config.py::Settings`; see `.env.example` at the repository root.

## Tests

```bash
cd .. && PYTHONPATH=backend:. .venv/bin/pytest backend/tests
```

22 tests cover health/model endpoints, upload validation (wrong extension, non-video bytes),
the full analysis flow, frame extraction and timestamp preservation, temporal aggregation,
phase mapping, checkpoint loading, Viterbi decoding, metrics and report generation.

## Persistence layout

`DATA_DIR` (default `backend/data/`) holds `app.db` (SQLite), `uploads/` and
`analyses/{id}/{results.json, frames/*.jpg}`. Deleting the directory resets the app.
