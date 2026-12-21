from dataclasses import dataclass
from enum import Enum, auto


class ImageFormat(Enum):
    """Mirrors common.v1.ImageFormat, without UNSPECIFIED, which is never valid."""

    SVG = auto()
    PNG = auto()


@dataclass(frozen=True)
class Image:
    """An image file, such as a logo. Whoever accepts one checks it is what its format says."""

    content: bytes
    format: ImageFormat
