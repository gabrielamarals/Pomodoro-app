import os
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest


class RestartTests(unittest.TestCase):
    def test_migrations_and_restart(self):
        with tempfile.TemporaryDirectory() as folder:
            env = {
                **os.environ,
                "DATABASE_URL": f"sqlite:///{Path(folder, 'restart.db').as_posix()}",
                "ENVIRONMENT": "development",
                "COOKIE_SECURE": "true",
            }
            self.check_restart(env)

    @staticmethod
    def check_restart(env):
        def run(*args):
            subprocess.run([sys.executable, *args], env=env, check=True)

        run("-m", "alembic", "upgrade", "head")
        setup = """
from fastapi.testclient import TestClient
from app.api import app
credentials = {"email": "e2e-restart@example.invalid", "password": "test-password"}
with TestClient(app, base_url="https://example.org") as client:
    assert client.get("/health").status_code == 200
"""
        run("-c", setup + """
    assert client.post("/auth/register", json=credentials).status_code == 201
    login = client.post("/auth/login", json=credentials)
    assert login.status_code == 200
    cookie = login.headers["set-cookie"].lower()
    assert all(flag in cookie for flag in ("httponly", "secure", "samesite=lax"))
    assert client.post("/sessions", json={
        "work_time": 25, "rest_time": 5, "session_date": "2026-08-07",
        "goal": "Restart", "client_session_id": "abec6886-e5b7-4914-b74e-ace2d41f3736"
    }).status_code == 201
""")
        run("-m", "alembic", "upgrade", "head")
        run("-c", setup + """
    assert client.post("/auth/login", json=credentials).status_code == 200
    sessions = client.get("/sessions/recent").json()
    assert len(sessions) == 1 and sessions[0]["goal"] == "Restart"
""")


if __name__ == "__main__":
    # Only run against a disposable database explicitly selected for testing.
    env = os.environ.copy()
    env["DATABASE_URL"] = env["TEST_DATABASE_URL"]
    RestartTests.check_restart(env)
