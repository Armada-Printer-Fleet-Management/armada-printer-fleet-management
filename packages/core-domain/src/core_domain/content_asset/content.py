import re

from core_domain.content_asset.entities import FileType
from core_domain.ddd import InvalidValue

_BINARY_SIGNATURE = b"GCDE"
_TEXT_BYTES = b"\t\n\r" + bytes(byte for byte in range(32, 256) if byte != 127)
_MOVE = re.compile(
    rb"^[ \t]*(?:N\d+[ \t]*)?G0*[0-3](?!\d)[^;\r\n]*?[XYZE][ \t]*[-+]?\.?\d",
    re.IGNORECASE | re.MULTILINE,
)
_LINE_LIMIT = 256

_NOT_TEXT = (
    "This file is not G-code, even though its name says it is. "
    "Export G-code from your slicer and upload that file."
)
_NO_MOVES = (
    "This file has no print moves, so it is not printable G-code. Export it from your slicer again."
)
_BINARY_NAMED_AS_TEXT = (
    "This is binary G-code with a .gcode name. Rename it to end in .bgcode and upload it again."
)
_NOT_BINARY = (
    "This file is not binary G-code. If it is plain-text G-code, rename it to end in .gcode."
)


class ContentCheck:
    """Checks that bytes, given in chunks of any size, are the declared type of G-code."""

    def __init__(self, file_type: FileType) -> None:
        self._file_type = file_type
        self._head = b""
        self._line = b""
        self._has_move = False

    def feed(self, chunk: bytes) -> None:
        self._head += chunk[: len(_BINARY_SIGNATURE) - len(self._head)]
        if self._file_type is FileType.CGCODE:
            if not _BINARY_SIGNATURE.startswith(self._head):
                raise InvalidValue(_NOT_BINARY)
            return
        if self._head == _BINARY_SIGNATURE:
            raise InvalidValue(_BINARY_NAMED_AS_TEXT)
        if chunk.translate(None, _TEXT_BYTES):
            raise InvalidValue(_NOT_TEXT)
        if not self._has_move:
            text = self._line + chunk
            self._has_move = _MOVE.search(text) is not None
            self._line = text[text.rfind(b"\n") + 1 :][:_LINE_LIMIT]

    def finish(self) -> None:
        """Call after the last chunk, for what only the whole file can show."""
        if self._file_type is FileType.CGCODE:
            if self._head != _BINARY_SIGNATURE:
                raise InvalidValue(_NOT_BINARY)
        elif not self._has_move:
            raise InvalidValue(_NO_MOVES)
