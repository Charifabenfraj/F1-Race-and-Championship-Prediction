"""Point d'entrée Vercel — monte l'API FastAPI sous /api."""
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from fastapi import FastAPI  # noqa: E402
from backend.main import app as backend_app  # noqa: E402

app = FastAPI(title="F1 2026 API")
app.mount("/api", backend_app)
