import re
from dataclasses import dataclass
from datetime import datetime
from enum import Enum, auto
from typing import Self

from core_domain.ddd import Entity, InvalidValue
from core_domain.ids import FileId, UserId


class FileType(Enum):
    """Mirrors content_asset.v1.FileType, without UNSPECIFIED, which is never valid."""

    GCODE = auto()
    CGCODE = auto()


_SHA256 = re.compile(r"[0-9a-f]{64}")
_EXTENSIONS = {FileType.GCODE: (".gcode",), FileType.CGCODE: (".cgcode", ".bgcode")}
_RESERVED_NAME = re.compile(
    r"^(con|prn|aux|nul|com[1-9¹²³]|lpt[1-9¹²³])(?:\.|$)",
    re.IGNORECASE,
)


def _check_filename(filename: str, file_type: FileType) -> None:
    if not filename.strip():
        raise InvalidValue("A file must have a filename")
    if len(filename) > 255:
        raise InvalidValue("Filename is too long. Keep it under 255 characters.")
    if re.search(r'[<>:"/\\|?*]', filename):
        raise InvalidValue(
            'Filename contains unsupported characters. Remove <>:"/\\|?* and try again.'
        )
    if any(ord(character) < 32 for character in filename):
        raise InvalidValue(
            "Filename contains invalid characters. Use only standard letters, numbers, and symbols."
        )
    if filename.endswith((" ", ".")):
        raise InvalidValue("Filename cannot end with a space or period.")
    if _RESERVED_NAME.match(filename):
        raise InvalidValue("This filename is reserved by the system. Choose a different name.")

    lower = filename.lower()
    accepted = _EXTENSIONS[file_type]
    if not lower.endswith(accepted):
        names = " or ".join(accepted)
        raise InvalidValue(
            f"Filename has an unsupported extension. Use a filename ending in {names} "
            f"for this file type."
        )


@dataclass(eq=False)
class File(Entity[FileId]):
    """A file held in file storage. Its storage key is the domain's; where a store keeps the bytes
    under that key is infrastructure's concern."""

    id: FileId
    user_id: UserId
    filename: str
    file_type: FileType
    size_bytes: int
    sha256: str
    created_at: datetime
    updated_at: datetime

    @classmethod
    def create(
        cls,
        user_id: UserId,
        filename: str,
        file_type: FileType,
        size_bytes: int,
        sha256: str,
        now: datetime,
    ) -> Self:
        _check_filename(filename, file_type)
        if size_bytes <= 0:
            raise InvalidValue("A file must not be empty")
        if not _SHA256.fullmatch(sha256):
            raise InvalidValue("sha256 must be 64 lower-case hex characters")
        return cls(FileId.new(), user_id, filename, file_type, size_bytes, sha256, now, now)

    def storage_key(self) -> str:
        """Files with the same content share one stored copy under this key, so deleting a file
        removes its bytes only when no other file has the same key. The extension comes from the
        file's type, never from the uploader's filename."""
        return f"{self.sha256}.{self.file_type.name.lower()}"

    def check_content(self, size_bytes: int, sha256: str) -> None:
        """Rejects bytes that are not the ones this file was created to hold."""
        if size_bytes != self.size_bytes:
            raise InvalidValue(f"Expected {self.size_bytes} bytes, received {size_bytes}")
        if sha256 != self.sha256:
            raise InvalidValue("The file's content does not match its sha256")
