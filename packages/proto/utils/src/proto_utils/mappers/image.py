from core_domain.common import Image, ImageFormat

from proto_utils.gen.common.v1 import image_pb2

_FORMAT_PREFIX = "IMAGE_FORMAT_"


class ImageMapper:
    """An image file, any domain's, to and from common.v1.Image."""

    @staticmethod
    def to_proto(image: Image) -> image_pb2.Image:
        return image_pb2.Image(content=image.content, format=_FORMAT_PREFIX + image.format.name)

    @staticmethod
    def from_proto(message: image_pb2.Image) -> Image:
        """Raises ValueError for IMAGE_FORMAT_UNSPECIFIED or a format this build does not know."""
        name = image_pb2.ImageFormat.Name(message.format).removeprefix(_FORMAT_PREFIX)
        if name not in ImageFormat.__members__:
            raise ValueError("An image must say whether it is SVG or PNG")
        return Image(message.content, ImageFormat[name])
