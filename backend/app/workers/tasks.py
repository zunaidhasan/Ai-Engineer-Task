"""Celery task (Docker/full deployment) wrapping the same pipeline as inline mode."""
from ..core.config import get_settings

try:
    from celery import Celery
    _s = get_settings()
    celery_app = Celery("docintel", broker=_s.redis_url, backend=_s.redis_url)
    celery_app.conf.update(task_time_limit=_s.job_timeout_seconds, worker_concurrency=2)

    @celery_app.task(name="process_document", bind=True, max_retries=0)
    def process_document(self, job_id: str, document_id: str, file_path: str):
        from ..core.database import SessionLocal
        from ..services.pipeline import run_document_job
        db = SessionLocal()
        try:
            run_document_job(db, job_id, document_id, file_path)
        finally:
            db.close()
except Exception:  # celery/redis absent locally: inline mode is the transport
    celery_app = None


def dispatch(job_id: str, document_id: str, file_path: str, background_tasks=None):
    """Route to Celery when enabled+available, else FastAPI BackgroundTasks (same function)."""
    s = get_settings()
    if s.worker_mode == "celery" and celery_app is not None:
        try:
            process_document.delay(job_id, document_id, file_path)
            return "celery"
        except Exception:
            pass  # broker down -> inline fallback, job row still tracks state
    if background_tasks is not None:
        from ..core.database import SessionLocal
        from ..services.pipeline import run_document_job

        def _run():
            db = SessionLocal()
            try:
                run_document_job(db, job_id, document_id, file_path)
            finally:
                db.close()
        background_tasks.add_task(_run)
        return "inline"
    # sync fallback (scripts/tests)
    from ..core.database import SessionLocal
    from ..services.pipeline import run_document_job
    db = SessionLocal()
    try:
        run_document_job(db, job_id, document_id, file_path)
    finally:
        db.close()
    return "sync"
