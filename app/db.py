import os
from pathlib import Path

from dotenv import load_dotenv
from sqlalchemy import create_engine, event, text
from sqlalchemy.engine import Engine, make_url
from sqlalchemy.exc import SQLAlchemyError

from .schema import metadata


load_dotenv()
PRODUCTION = os.getenv("ENVIRONMENT", "").lower() == "production" or os.getenv("RENDER") == "true"
BASE_DIR = Path(__file__).resolve().parent
DEFAULT_SQLITE_URL = f"sqlite:///{(BASE_DIR / 'pomodoro.db').as_posix()}"


def _database_url() -> str:
    url = os.getenv("DATABASE_URL", "").strip()
    if not url and not PRODUCTION:
        return DEFAULT_SQLITE_URL
    if url.startswith("postgres://"):
        return "postgresql+psycopg://" + url.removeprefix("postgres://")
    if url.startswith("postgresql://"):
        return "postgresql+psycopg://" + url.removeprefix("postgresql://")
    if PRODUCTION and not url.startswith("postgresql+psycopg://"):
        raise RuntimeError("Production requires a PostgreSQL DATABASE_URL.")
    return url


DATABASE_URL = _database_url()
options = {}
if DATABASE_URL.startswith("postgresql+psycopg://"):
    url = make_url(DATABASE_URL)
    if url.host and url.host.endswith(".neon.tech") and url.query.get("sslmode") not in {
        "require", "verify-ca", "verify-full"
    }:
        raise RuntimeError("Neon requires TLS. Use the connection URL from the Neon console.")
    options = {"connect_args": {"connect_timeout": 10}, "pool_size": 3, "max_overflow": 2}
engine: Engine = create_engine(DATABASE_URL, pool_pre_ping=True, hide_parameters=True, **options)


if DATABASE_URL.startswith("sqlite"):
    @event.listens_for(engine, "connect")
    def _enable_sqlite_foreign_keys(dbapi_connection, _connection_record):
        cursor = dbapi_connection.cursor()
        cursor.execute("PRAGMA foreign_keys = ON")
        cursor.close()


def initialize_database() -> None:
    if not PRODUCTION:
        metadata.create_all(engine)


def database_is_available() -> bool:
    try:
        with engine.connect() as connection:
            connection.execute(text("SELECT 1 FROM users LIMIT 1"))
            connection.execute(text("SELECT client_session_id FROM sessions LIMIT 1"))
        return True
    except SQLAlchemyError:
        return False
