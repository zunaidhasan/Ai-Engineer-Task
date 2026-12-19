# Deployment

Recommended topology:

- **Frontend (Next.js)** -> Vercel
- **Backend (FastAPI)** -> a container host (Render, Railway, Fly.io, a VPS, or Docker Compose)
- **Database** -> managed PostgreSQL (SQLite is fine for local demos)
- **Redis** -> only needed if `WORKER_MODE=celery`

## Why the Vercel build failed

The Vercel project was importing the repository root, so Vercel detected
`backend/requirements.txt` and tried to package the FastAPI app as a Python function:

```text
Error: [LAMBDA_SIZE_EXCEEDED] Total bundle size (538.54 MB) exceeds the
maximum function size (500 MB).
```

This backend is not a good fit for Vercel Functions even below that limit:

- it writes uploads to `STORAGE_DIR` and uses SQLite by default; Vercel functions only have
  ephemeral `/tmp` storage;
- processing runs through `BackgroundTasks` or a Celery worker, which need a long-lived process;
- OCR and PDF dependencies are large (RapidOCR/ONNX, OpenCV, PyMuPDF);
- Vercel has a 4.5 MB request-body limit and short function durations.

Deploy the frontend to Vercel and run the backend as a normal container instead.

## 1. Deploy the frontend to Vercel

In the Vercel project:

1. **Settings -> Build and Deployment -> Root Directory** -> click **Edit**, enter `frontend`,
   then click **Save**.
2. Framework preset: **Next.js** (auto-detected from `frontend/package.json`).
3. Build command: `npm run build`; output directory: `.next` (defaults).
4. **Settings -> Environment Variables** -> add:

   ```text
   NEXT_PUBLIC_API_URL=https://your-backend-host.example.com
   ```

   Use the backend's public origin with no trailing slash. This value is inlined at build
   time, so redeploy after changing it.
5. Open **Deployments**, choose **Redeploy** on the latest deployment (or push a new commit).

The Vercel build then starts inside `frontend/` and no longer sees `backend/requirements.txt`.

> **Important:** Root Directory is a Vercel **project setting**, not a repository file. Adding
> `vercel.json` or changing source files cannot change it. If the build log still contains
> `Installing required dependencies from backend/requirements.txt`, the setting was not saved,
> or a different Vercel project is being deployed. Check the project name and save the setting
> before redeploying.

### CLI alternative

If you prefer not to use the dashboard, deploy from the frontend directory so Vercel uses it as
the project root:

```bash
cd frontend
npx vercel link      # create/link the frontend project
npx vercel --prod    # deploy only this directory
```

Set `NEXT_PUBLIC_API_URL` in the linked project's environment variables before the production
deployment.

The frontend needs no other Vercel-specific configuration; `frontend/next.config.js` is
unchanged.

## 2. Deploy the backend as a container

Build and run `backend/Dockerfile` on any Docker host. The image installs Tesseract and the
Python dependencies, and its default command applies migrations before starting the API:

```bash
docker build -t docintel-api ./backend
docker run -p 8000:8000 \
  -e DATABASE_URL='postgresql+psycopg2://user:password@host:5432/docintel' \
  -e STORAGE_DIR=/data/storage \
  -e WORKER_MODE=inline \
  -e OCR_ENABLED=true \
  -e LLM_PROVIDER=rule_based \
  -e EMBEDDING_PROVIDER=hashing \
  -e CORS_ORIGINS='https://your-app.vercel.app' \
  -v docintel-storage:/data/storage \
  docintel-api
```

Required/important environment variables:

| Variable | Deployment value |
|---|---|
| `DATABASE_URL` | Managed PostgreSQL URL, e.g. `postgresql+psycopg2://...` |
| `STORAGE_DIR` | A **persistent** mounted path, e.g. `/data/storage` |
| `WORKER_MODE` | `inline` for one container; `celery` plus a worker and Redis for production |
| `CORS_ORIGINS` | Comma-separated frontend origins, e.g. `https://your-app.vercel.app` |
| `OCR_ENABLED` | `true` (Tesseract is installed in the image) |
| `LLM_PROVIDER` | `rule_based` (offline) or `openai_compatible` with `LLM_BASE_URL/MODEL/API_KEY` |
| `EMBEDDING_PROVIDER` | `hashing` (offline) or `openai_compatible` |

The default image command is:

```sh
alembic upgrade head && uvicorn app.main:app --host 0.0.0.0 --port ${PORT:-8000}
```

so platforms that inject `$PORT` (Render, Railway, Fly.io) work without overriding the
command. Run one replica while migrations execute at startup; use an explicit migration job
if you scale to multiple replicas.

Health check: `GET /api/v1/health`.

If you use `WORKER_MODE=celery`, also run the worker from the same image and set `REDIS_URL`:

```bash
celery -A app.workers.tasks.celery_app worker --loglevel=info --concurrency=2
```

Both backend and worker need the same `DATABASE_URL`, `STORAGE_DIR`, and provider settings.

## 3. Full stack with Docker Compose

For a self-hosted deployment, the repository's `docker-compose.yml` runs PostgreSQL,
Redis, the API, the Celery worker, and the frontend:

```bash
cp .env.example .env        # set POSTGRES_PASSWORD and any provider keys
docker compose up --build
```

Set `NEXT_PUBLIC_API_URL` to the publicly reachable backend URL if the frontend is served
from a different origin, and add that frontend origin to `CORS_ORIGINS`.

## 4. Post-deploy checks

1. `https://your-backend-host.example.com/api/v1/health` returns `{"status":"ok",...}`.
2. `https://your-backend-host.example.com/docs` loads the OpenAPI UI.
3. The Vercel frontend loads the dashboard without CORS or `localhost:8000` requests.
4. Upload `sample_data/invoice_001_digital.pdf` and confirm it reaches `completed`.
5. Open an invoice and run keyword search to confirm the database and storage volume are
   writable and persistent.

Deployment of this backend to Vercel Functions is intentionally not supported; use the
container path above.
