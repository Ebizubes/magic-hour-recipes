from __future__ import annotations

import os
from functools import lru_cache
from pathlib import Path

from dotenv import load_dotenv

ROOT = Path(__file__).resolve().parents[2]
BACKEND = ROOT / "backend"
DATA_DIR = BACKEND / "data"
FILES_DIR = DATA_DIR / "files"

load_dotenv(ROOT / ".env")
load_dotenv(BACKEND / ".env")


def _bool(value: str | None, default: bool) -> bool:
    if value is None:
        return default
    return value.strip().lower() in {"1", "true", "yes", "on"}


class Settings:
    def __init__(self) -> None:
        self.api_key = os.getenv("MAGIC_HOUR_API_KEY", "").strip()
        self.mock_mode = _bool(os.getenv("MOCK_MODE"), True)
        # Mock only: fail this step id on its first attempt, to demo "retry from here".
        self.mock_fail_step = os.getenv("MOCK_FAIL_STEP", "").strip()
        self.public_url = os.getenv("BACKEND_PUBLIC_URL", "http://localhost:8787").rstrip("/")
        self.frontend_origin = os.getenv("FRONTEND_ORIGIN", "http://localhost:3000")
        # Mock assets live in the Next.js app so they are served by the frontend.
        self.samples_dir = ROOT / "frontend" / "public" / "samples"
        self.db_path = DATA_DIR / "recipes.db"
        DATA_DIR.mkdir(parents=True, exist_ok=True)
        FILES_DIR.mkdir(parents=True, exist_ok=True)

    @property
    def mode(self) -> str:
        return "mock" if self.mock_mode else "live"

    def local_path(self, url: str) -> Path | None:
        """Map one of our own /files URLs back to the file on disk."""
        prefix = f"{self.public_url}/files/"
        if not url.startswith(prefix):
            return None
        path = (FILES_DIR / url[len(prefix):]).resolve()
        return path if path.is_relative_to(FILES_DIR.resolve()) and path.exists() else None

    def file_url(self, path: Path) -> str:
        rel = path.resolve().relative_to(FILES_DIR.resolve())
        return f"{self.public_url}/files/{rel.as_posix()}"


@lru_cache
def get_settings() -> Settings:
    return Settings()
