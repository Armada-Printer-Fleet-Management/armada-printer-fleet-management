"""Starts and stops the integration tests' dependencies, defined in infra/test/compose.yaml."""

import json
import os
import secrets
import shutil
import subprocess
from pathlib import Path

import pytest

COMPOSE_FILE = Path(__file__).parents[5] / "infra" / "test" / "compose.yaml"
PROJECT_PREFIX = "armada-test-"
# A project that is starting has containers that are created but not yet running.
LIVE_STATES = ("running", "restarting", "created", "paused")
HOST = "127.0.0.1"
# Keycloak is the slowest to become healthy, and its check allows a long start period.
WAIT_TIMEOUT_SECONDS = 300
FAILURE_LOG_LINES = 50

# These match infra/test/compose.yaml and infra/deploy/garage.toml.
DATABASE = "armada"
DATABASE_USER = "armada"
DATABASE_PORT = 5432
FILE_STORE_PORT = 3900
FILE_STORE_REGION = "garage"
FILE_STORE_BUCKET = "armada-test"
IDENTITY_PROVIDER_PORT = 8080


def leftover_projects(listed: str) -> list[str]:
    """The integration projects in 'docker compose ls --all --format json' output whose containers
    have all stopped."""
    projects: list[dict[str, str]] = json.loads(listed or "[]")
    return [
        project["Name"]
        for project in projects
        if project["Name"].startswith(PROJECT_PREFIX)
        and not any(state in project["Status"] for state in LIVE_STATES)
    ]


class DockerStack:
    """One run's dependencies, in a compose project of their own so that runs in other checkouts
    or terminals can overlap. Credentials are generated per run, so a fresh clone needs no
    configuration."""

    def __init__(self) -> None:
        docker = shutil.which("docker")
        if docker is None:
            pytest.fail(
                "Integration tests need Docker, and 'docker' is not on PATH.", pytrace=False
            )
        self._docker = docker
        self._project = PROJECT_PREFIX + secrets.token_hex(4)
        self._database_password = secrets.token_hex(16)
        self._file_store_access_key = "GK" + secrets.token_hex(16)
        self._file_store_secret_key = secrets.token_hex(32)
        self._service_account_secret = secrets.token_hex(32)
        self._realm_migrate_secret = secrets.token_hex(32)
        # Compose reads every ${VAR:?} in the file for any command, including down.
        self._compose_environment = {
            **os.environ,
            "DB_PASSWORD": self._database_password,
            "GARAGE_RPC_SECRET": secrets.token_hex(32),
            "GARAGE_DEFAULT_ACCESS_KEY": self._file_store_access_key,
            "GARAGE_DEFAULT_SECRET_KEY": self._file_store_secret_key,
            "GARAGE_DEFAULT_BUCKET": FILE_STORE_BUCKET,
            "KEYCLOAK_ADMIN_USERNAME": "admin",
            "KEYCLOAK_ADMIN_PASSWORD": secrets.token_hex(16),
            "KEYCLOAK_SERVICE_ACCOUNT_SECRET": self._service_account_secret,
            "KEYCLOAK_REALM_MIGRATE_SECRET": self._realm_migrate_secret,
        }

    def start(self) -> dict[str, str]:
        """Starts the stack and returns the environment variables the server reads to use it. If
        this fails partway, stop() still cleans up."""
        self._remove_leftovers()

        up = self._run("up", "--wait", "--wait-timeout", str(WAIT_TIMEOUT_SECONDS))
        if up.returncode != 0:
            # Read now, because stop() removes the containers and their logs with them.
            logs = self._run("logs", "--tail", str(FAILURE_LOG_LINES))
            pytest.fail(
                f"The integration test stack did not start:\n{up.stderr}\n{logs.stdout}",
                pytrace=False,
            )
        return self._server_environment()

    def stop(self) -> None:
        self._compose("down", "--volumes", "--remove-orphans")

    def identity_provider_admin(self) -> tuple[str, str]:
        """The username and password of the Keycloak administrator in the master realm."""
        return (
            self._compose_environment["KEYCLOAK_ADMIN_USERNAME"],
            self._compose_environment["KEYCLOAK_ADMIN_PASSWORD"],
        )

    def run_script(
        self, service: str, script: Path, environment: dict[str, str]
    ) -> subprocess.CompletedProcess[str]:
        """Runs a bash script in a one-off container of a service's image, on the stack's network,
        so it reaches the other services by name as it would in a deployed stack."""
        variables = [
            option for name, value in environment.items() for option in ("-e", f"{name}={value}")
        ]
        return self._run(
            "run", "--rm", "--no-deps", "--entrypoint", "bash",
            "-v", f"{script}:/script.sh:ro", *variables,
            service, "/script.sh",
        )  # fmt: skip

    def _remove_leftovers(self) -> None:
        """Removes the stacks of runs that were killed before their own stop(). A stack with any
        live container may belong to a run still in progress, so it is left alone."""
        for name in leftover_projects(self._compose("ls", "--all", "--format", "json")):
            self._compose("down", "--volumes", "--remove-orphans", project=name)

    def _server_environment(self) -> dict[str, str]:
        file_store = f"http://{HOST}:{self._port('garage-s3-storage', FILE_STORE_PORT)}"
        identity_provider = f"http://{HOST}:{self._port('keycloak', IDENTITY_PROVIDER_PORT)}"
        realm = f"{identity_provider}/auth/realms/armada"
        return {
            "DB_HOST": HOST,
            "DB_PORT": self._port("db", DATABASE_PORT),
            "DB_NAME": DATABASE,
            "DB_USER": DATABASE_USER,
            "DB_PASSWORD": self._database_password,
            "FILE_STORE_ENDPOINT_URL": file_store,
            "FILE_STORE_REGION": FILE_STORE_REGION,
            "FILE_STORE_BUCKET": FILE_STORE_BUCKET,
            "FILE_STORE_ACCESS_KEY": self._file_store_access_key,
            "FILE_STORE_SECRET_KEY": self._file_store_secret_key,
            "AUTH_ISSUER": realm,
            "AUTH_JWKS_URL": f"{realm}/protocol/openid-connect/certs",
            "IDENTITY_BASE_URL": f"{identity_provider}/auth",
            "IDENTITY_SERVICE_ACCOUNT_SECRET": self._service_account_secret,
            "IDENTITY_REALM_MIGRATE_SECRET": self._realm_migrate_secret,
            "DEV_DATA": "true",
        }

    def _port(self, service: str, container_port: int) -> str:
        """The random host port Docker gave a service. Compose prints it as 127.0.0.1:49153."""
        address = self._compose("port", service, str(container_port))
        return address.strip().rpartition(":")[2]

    def _compose(self, *arguments: str, project: str | None = None) -> str:
        result = self._run(*arguments, project=project)
        if result.returncode != 0:
            command = " ".join(arguments)
            pytest.fail(
                f"'docker compose {command}' failed for the integration test stack. Is Docker "
                f"running?\n{result.stderr}",
                pytrace=False,
            )
        return result.stdout

    def _run(self, *arguments: str, project: str | None = None) -> subprocess.CompletedProcess[str]:
        project_name = project or self._project
        return subprocess.run(
            [self._docker, "compose", "-f", str(COMPOSE_FILE), "-p", project_name, *arguments],
            env=self._compose_environment,
            capture_output=True,
            # Windows' default encoding cannot decode everything Docker prints.
            encoding="utf-8",
            errors="replace",
            check=False,
        )
