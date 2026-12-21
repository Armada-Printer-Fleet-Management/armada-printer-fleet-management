import pytest

from core_domain.content_asset import ContentCheck, FileType
from core_domain.ddd import InvalidValue

VALID_TEXT = b"G28\nG1 X10 Y10\n"
VALID_BINARY = b"GCDE" + b"\0\1\2print data"


@pytest.mark.parametrize(
    ("file_type", "chunks", "message"),
    [
        (FileType.GCODE, [b"\x89PNG\r\n\x1a\n"], "not G-code"),
        (FileType.GCODE, [b"PK\x03\x04zip content"], "not G-code"),
        (FileType.GCODE, [b"This is ordinary prose.\n"], "no print moves"),
        (FileType.GCODE, [VALID_BINARY], "binary G-code"),
        (FileType.CGCODE, [VALID_TEXT], "not binary G-code"),
    ],
)
def test_invalid_content_is_refused(file_type: FileType, chunks: list[bytes], message: str) -> None:
    checker = ContentCheck(file_type)
    with pytest.raises(InvalidValue, match=message):
        for chunk in chunks:
            checker.feed(chunk)
        checker.finish()


@pytest.mark.parametrize(
    ("file_type", "content"),
    [(FileType.GCODE, VALID_TEXT), (FileType.CGCODE, VALID_BINARY)],
)
def test_valid_content_is_accepted(file_type: FileType, content: bytes) -> None:
    checker = ContentCheck(file_type)
    checker.feed(content)
    checker.finish()


@pytest.mark.parametrize(
    ("file_type", "content"),
    [(FileType.GCODE, VALID_TEXT), (FileType.CGCODE, VALID_BINARY)],
)
def test_one_byte_chunks_have_the_same_verdict(file_type: FileType, content: bytes) -> None:
    checker = ContentCheck(file_type)
    for byte in content:
        checker.feed(bytes([byte]))
    checker.finish()
