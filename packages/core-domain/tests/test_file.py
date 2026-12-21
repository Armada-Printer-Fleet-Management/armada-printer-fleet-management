import re
from datetime import UTC, datetime
from pathlib import Path

import pytest

from core_domain.content_asset import File, FileType
from core_domain.ddd import InvalidValue
from core_domain.ids import UserId

PROTO = Path(__file__).resolve().parents[2] / "proto" / "content_asset" / "v1" / "file.proto"
NOW = datetime(2026, 10, 1, tzinfo=UTC)
SHA256 = "a" * 64
OWNER = UserId.new()


def test_file_type_mirrors_the_proto_enum() -> None:
    """Read as text, because core-domain may not depend on protobuf."""
    proto_values = re.findall(r"^\s*FILE_TYPE_(\w+)\s*=", PROTO.read_text(), re.MULTILINE)
    assert [v for v in proto_values if v != "UNSPECIFIED"] == [t.name for t in FileType]


def test_create_records_the_metadata() -> None:
    file = File.create(OWNER, "part.gcode", FileType.GCODE, 1024, SHA256, NOW)

    assert (file.user_id, file.filename, file.file_type, file.size_bytes, file.sha256) == (
        OWNER,
        "part.gcode",
        FileType.GCODE,
        1024,
        SHA256,
    )
    assert file.created_at == file.updated_at == NOW


@pytest.mark.parametrize(
    ("filename", "size_bytes", "sha256"),
    [
        ("", 1024, SHA256),
        ("  ", 1024, SHA256),
        ("part.gcode", 0, SHA256),
        ("part.gcode", 1024, "A" * 64),
        ("part.gcode", 1024, "a" * 63),
        ("part.gcode", 1024, "not a hash"),
    ],
)
def test_create_refuses_invalid_metadata(filename: str, size_bytes: int, sha256: str) -> None:
    with pytest.raises(InvalidValue):
        File.create(OWNER, filename, FileType.GCODE, size_bytes, sha256, NOW)


def test_check_content_accepts_the_bytes_the_file_describes() -> None:
    File.create(OWNER, "part.gcode", FileType.GCODE, 1024, SHA256, NOW).check_content(1024, SHA256)


@pytest.mark.parametrize(("size_bytes", "sha256"), [(1023, SHA256), (1024, "b" * 64)])
def test_check_content_refuses_other_bytes(size_bytes: int, sha256: str) -> None:
    file = File.create(OWNER, "part.gcode", FileType.GCODE, 1024, SHA256, NOW)
    with pytest.raises(InvalidValue):
        file.check_content(size_bytes, sha256)


def test_storage_key_is_the_content_hash_and_type() -> None:
    file = File.create(OWNER, "Part One.bgcode", FileType.CGCODE, 1, SHA256, NOW)
    assert file.storage_key() == SHA256 + ".cgcode"


def test_files_with_the_same_content_share_a_storage_key() -> None:
    first = File.create(OWNER, "first.gcode", FileType.GCODE, 1, SHA256, NOW)
    second = File.create(OWNER, "second.gcode", FileType.GCODE, 1, SHA256, NOW)
    assert first.storage_key() == second.storage_key()


def test_the_same_content_as_another_type_has_its_own_storage_key() -> None:
    gcode = File.create(OWNER, "part.gcode", FileType.GCODE, 1, SHA256, NOW)
    cgcode = File.create(OWNER, "part.bgcode", FileType.CGCODE, 1, SHA256, NOW)
    assert gcode.storage_key() != cgcode.storage_key()


@pytest.mark.parametrize(
    "filename",
    [
        "a" * 256,
        "CON.gcode",
        "prn.gcode",
        "aux.gcode",
        "nul.gcode",
        "com1.gcode",
        "lpt9.gcode",
        "bad<name.gcode",
        "bad>name.gcode",
        "bad:name.gcode",
        'bad"name.gcode',
        "bad/name.gcode",
        "bad\\name.gcode",
        "bad|name.gcode",
        "bad?name.gcode",
        "bad*name.gcode",
        "bad\x1fname.gcode",
        "bad name.gcode ",
        "bad name.gcode.",
    ],
)
def test_create_refuses_unsafe_names(filename: str) -> None:
    with pytest.raises(InvalidValue):
        File.create(OWNER, filename, FileType.GCODE, 1, SHA256, NOW)


def test_create_accepts_a_255_character_filename() -> None:
    File.create(OWNER, f"{'a' * 249}.gcode", FileType.GCODE, 1, SHA256, NOW)


@pytest.mark.parametrize(
    ("filename", "file_type"),
    [
        ("part.gcode", FileType.CGCODE),
        ("part.cgcode", FileType.GCODE),
        ("part.bgcode", FileType.GCODE),
        ("part.stl", FileType.GCODE),
        ("part", FileType.GCODE),
    ],
)
def test_create_refuses_mismatched_unknown_or_missing_extensions(
    filename: str, file_type: FileType
) -> None:
    with pytest.raises(InvalidValue):
        File.create(OWNER, filename, file_type, 1, SHA256, NOW)


@pytest.mark.parametrize("filename", ["part.GCODE", "part.CGCODE", "part.BGCODE"])
def test_create_accepts_extensions_case_insensitively(filename: str) -> None:
    file_type = FileType.GCODE if filename.upper().endswith(".GCODE") else FileType.CGCODE
    File.create(OWNER, filename, file_type, 1, SHA256, NOW)
