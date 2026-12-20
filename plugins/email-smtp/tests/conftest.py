"""A fake SMTP server with implicit TLS, and throwaway certificates for it made with openssl."""

import base64
import socket
import ssl
import subprocess
import threading
from collections.abc import Iterator
from dataclasses import dataclass, field
from pathlib import Path
from types import TracebackType
from typing import Self

import pytest

USERNAME = "armada"
PASSWORD = "correct-password"

_OPENSSL_CONFIG = """
[req]
distinguished_name = dn
prompt = no
[dn]
CN = test
[ca]
basicConstraints = critical,CA:TRUE
keyUsage = critical,keyCertSign,cRLSign
subjectKeyIdentifier = hash
[leaf]
basicConstraints = critical,CA:FALSE
keyUsage = critical,digitalSignature
extendedKeyUsage = serverAuth
subjectAltName = DNS:localhost,IP:127.0.0.1
subjectKeyIdentifier = hash
authorityKeyIdentifier = keyid
"""


@dataclass(frozen=True)
class Certificates:
    ca: Path
    other_ca: Path
    server_cert: Path
    server_key: Path


def _openssl(directory: Path, *args: str) -> None:
    subprocess.run(
        ["openssl", "req", "-x509", "-newkey", "ec", "-pkeyopt", "ec_paramgen_curve:prime256v1",
         "-nodes", "-days", "1", "-config", str(directory / "openssl.cnf"), *args],
        check=True,
        capture_output=True,
    )  # fmt: skip


def _ca(directory: Path, name: str) -> Path:
    key, cert = directory / f"{name}.key", directory / f"{name}.pem"
    _openssl(directory, "-subj", f"/CN={name}", "-extensions", "ca",
             "-keyout", str(key), "-out", str(cert))  # fmt: skip
    return cert


@pytest.fixture(scope="session")
def certificates(tmp_path_factory: pytest.TempPathFactory) -> Certificates:
    directory = tmp_path_factory.mktemp("certificates")
    (directory / "openssl.cnf").write_text(_OPENSSL_CONFIG)
    ca = _ca(directory, "test-ca")
    other_ca = _ca(directory, "other-ca")
    key, cert = directory / "server.key", directory / "server.pem"
    _openssl(directory, "-subj", "/CN=localhost", "-extensions", "leaf",
             "-CA", str(ca), "-CAkey", str(directory / "test-ca.key"),
             "-keyout", str(key), "-out", str(cert))  # fmt: skip
    return Certificates(ca, other_ca, cert, key)


@dataclass
class Received:
    """One email the server accepted: the address and parameters of MAIL FROM and RCPT TO, and
    the message as sent."""

    sender: str
    sender_params: list[str]
    recipient: str
    recipient_params: list[str]
    data: bytes


@dataclass
class FakeSmtpServer:
    """Answers just enough SMTP for smtplib: EHLO, AUTH PLAIN, MAIL, RCPT, DATA and QUIT. With
    `tls`, every connection is encrypted from its first byte; without it, the server speaks
    plaintext SMTP, which a TLS client cannot talk to."""

    certificates: Certificates
    tls: bool = True
    dsn: bool = True
    # Refuses every recipient with a reply naming them as written here, as Postfix does.
    refuse_recipient_as: str | None = None
    received: list[Received] = field(default_factory=lambda: [])
    port: int = 0

    def __post_init__(self) -> None:
        self._listener = socket.create_server(("127.0.0.1", 0))
        self.port = self._listener.getsockname()[1]
        self._context = ssl.create_default_context(ssl.Purpose.CLIENT_AUTH)
        self._context.load_cert_chain(self.certificates.server_cert, self.certificates.server_key)
        self._thread = threading.Thread(target=self._serve, daemon=True)

    def __enter__(self) -> Self:
        self._thread.start()
        return self

    def __exit__(
        self,
        exc_type: type[BaseException] | None,
        exc: BaseException | None,
        tb: TracebackType | None,
    ) -> None:
        self._listener.close()
        self._thread.join(timeout=5)

    def _serve(self) -> None:
        while True:
            try:
                connection, _ = self._listener.accept()
            except OSError:
                return  # The listener was closed.
            with connection:
                try:
                    if self.tls:
                        with self._context.wrap_socket(connection, server_side=True) as secure:
                            self._converse(secure)
                    else:
                        self._converse(connection)
                except (OSError, ssl.SSLError):
                    pass  # The client gave up, as it should when it does not trust the server.

    def _converse(self, connection: socket.socket) -> None:
        stream = connection.makefile("rwb")

        def reply(*lines: str) -> None:
            stream.write("".join(f"{line}\r\n" for line in lines).encode())
            stream.flush()

        reply("220 localhost ESMTP fake")
        envelope: dict[str, tuple[str, list[str]]] = {}
        while line := stream.readline().decode("latin-1").rstrip("\r\n"):
            verb = line.split(" ", 1)[0].upper()
            if verb == "EHLO":
                reply(
                    "250-localhost", "250-AUTH PLAIN", *(["250-DSN"] if self.dsn else []), "250 OK"
                )
            elif verb == "AUTH":
                credentials = base64.b64decode(line.split()[2]).split(b"\0")
                ok = credentials[1:] == [USERNAME.encode(), PASSWORD.encode()]
                reply("235 2.7.0 Authenticated" if ok else "535 5.7.8 Authentication failed")
            elif verb == "RCPT" and self.refuse_recipient_as is not None:
                reply(f"550 5.1.1 <{self.refuse_recipient_as}>: Recipient address rejected")
            elif verb in ("MAIL", "RCPT"):
                address, *params = line.split(":", 1)[1].split()
                envelope[verb] = (address.strip("<>"), params)
                reply("250 OK")
            elif verb == "DATA":
                reply("354 Go ahead")
                data = b""
                while (chunk := stream.readline()) != b".\r\n":
                    data += chunk
                (sender, sender_params), (recipient, recipient_params) = (
                    envelope["MAIL"],
                    envelope["RCPT"],
                )
                self.received.append(
                    Received(sender, sender_params, recipient, recipient_params, data)
                )
                reply("250 OK queued")
            elif verb == "QUIT":
                reply("221 Bye")
                return
            else:
                reply("500 Unknown command")


@pytest.fixture
def smtp_server(certificates: Certificates) -> Iterator[FakeSmtpServer]:
    with FakeSmtpServer(certificates) as server:
        yield server
