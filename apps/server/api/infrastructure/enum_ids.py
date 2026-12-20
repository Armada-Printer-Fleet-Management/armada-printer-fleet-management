# The UUID the database stores for each enum member. A stored row means whatever its UUID meant
# when it was written, so a UUID is never changed or given to another member, even after the
# member is removed. Numbers and names are never stored: proto numbering or a rename would change
# the meaning of existing rows.
from collections.abc import Mapping
from uuid import UUID

from core_domain.auth import UserRole, UserStatus
from core_domain.common import ImageFormat
from core_domain.content_asset import FileType
from core_domain.legal import LegalDocumentKind
from core_domain.notification import NotificationChannel, NotificationStatus, NotificationType
from core_domain.print_job import PrintJobStatus
from core_domain.queue import PrinterQueueRole

PRINT_JOB_STATUS_IDS: dict[PrintJobStatus, UUID] = {
    PrintJobStatus.DRAFT: UUID("2c5216d8-6fe3-4a53-b079-a09029538dc7"),
    PrintJobStatus.SUBMITTED: UUID("e187258b-c571-4e02-a41b-40ff99055e7e"),
    PrintJobStatus.UNDER_REVIEW: UUID("1a56f1ad-9dbf-4f8c-8b03-d0324b90c1e7"),
    PrintJobStatus.APPROVED: UUID("f2270cdc-6045-4b6e-8355-79bc5c74fa4b"),
    PrintJobStatus.REJECTED: UUID("a7d7356f-0c22-4bb2-b337-6a3414b07b69"),
    PrintJobStatus.ASSIGNED: UUID("99aed946-c095-4722-b17c-2d341b65a957"),
    PrintJobStatus.PRINTING: UUID("8aecac58-9b53-4f97-a85a-f881a14271b1"),
    PrintJobStatus.FINISHED: UUID("aa46d3f2-c2d4-4bfd-ab8c-56cd91c68602"),
    PrintJobStatus.COMPLETED: UUID("592d3ded-36eb-4aac-9f00-5c3caa60c5c7"),
    PrintJobStatus.FAILED: UUID("2d4b7a77-f073-40d2-bdb3-d33cdbf7e111"),
    PrintJobStatus.CANCELLED: UUID("9657b139-8f59-496d-b7da-1289309c5dae"),
}

FILE_TYPE_IDS: dict[FileType, UUID] = {
    FileType.GCODE: UUID("4565c182-f698-4e1a-a2a9-b33e92254dbe"),
    FileType.CGCODE: UUID("cb19af65-7390-4f2a-9282-b1dc656f3cf3"),
}

# The brand's palettes, one per theme, keyed as BrandPalettes names them.
BRAND_THEME_IDS: dict[str, UUID] = {
    "light": UUID("3f0b6a52-8d1e-4c7a-b2f9-6e15d4a9c803"),
    "dark": UUID("c84e2d17-5b9a-4f30-a6c1-0d7f3e8b2a64"),
}

IMAGE_FORMAT_IDS: dict[ImageFormat, UUID] = {
    ImageFormat.SVG: UUID("5d2c9e47-1a3b-4f86-b0e2-7c4a9d1f6e38"),
    ImageFormat.PNG: UUID("a8f13b06-9e4d-4c27-8b5a-2f6e0d7c3b91"),
}

LEGAL_DOCUMENT_KIND_IDS: dict[LegalDocumentKind, UUID] = {
    LegalDocumentKind.LICENSE: UUID("06735024-bbe8-426e-a56c-14797eea93bc"),
    LegalDocumentKind.TERMS_OF_SERVICE: UUID("a05a6e03-eba0-4df4-ab05-261e8bf08030"),
    LegalDocumentKind.PRIVACY_POLICY: UUID("09f7840c-6c7b-4973-8ee3-fb493e18e04a"),
    LegalDocumentKind.THIRD_PARTY_LICENSE: UUID("525c8381-7054-4a50-8fca-6428fe282f57"),
}

USER_ROLE_IDS: dict[UserRole, UUID] = {
    UserRole.GUEST: UUID("17051c1b-afa2-46f9-a9cf-12f9b250b8bb"),
    UserRole.STUDENT: UUID("e398f1da-6203-4d85-894e-838de08c35e5"),
    UserRole.STAFF: UUID("44136de6-0927-47ea-8763-4e93ae2a27f8"),
    UserRole.ADMIN: UUID("47cd9afe-e69d-4e20-9839-e19cf2c71f84"),
}

USER_STATUS_IDS: dict[UserStatus, UUID] = {
    UserStatus.ACTIVE: UUID("fcbfe76e-3ec2-468e-b0b4-4c61a3045622"),
    UserStatus.SUSPENDED: UUID("e83cf637-31af-4307-b795-4cde61418054"),
    UserStatus.DELETED: UUID("b3598fd2-e125-43ab-9d41-350b327557dd"),
}

PRINTER_QUEUE_ROLE_IDS: dict[PrinterQueueRole, UUID] = {
    PrinterQueueRole.MEMBER: UUID("9d2e4b77-15d0-4da2-83b0-66e06324b663"),
    PrinterQueueRole.MANAGER: UUID("ef2bbad2-40e6-48c3-a8c1-9a5e5d60da31"),
}


NOTIFICATION_TYPE_IDS: dict[NotificationType, UUID] = {
    NotificationType.JOB_STATUS: UUID("31916458-a942-4f64-a828-07175c382be4"),
    NotificationType.LOW_BALANCE: UUID("4c40bdda-36f5-4f37-a0cd-32697f75d2be"),
    NotificationType.BROADCAST: UUID("6555a126-94eb-4058-9c5a-77e87b81f8b3"),
    NotificationType.TEST: UUID("df665820-86ce-4adc-95c0-1782a20738a6"),
}

NOTIFICATION_CHANNEL_IDS: dict[NotificationChannel, UUID] = {
    NotificationChannel.EMAIL: UUID("5d3af793-1be4-4325-85a3-c233c02fbb61"),
    NotificationChannel.IN_APP: UUID("69023758-3198-442d-b8cb-fde19d63d8ea"),
}

NOTIFICATION_STATUS_IDS: dict[NotificationStatus, UUID] = {
    NotificationStatus.PENDING: UUID("9bdccb38-5dae-4c99-8c8d-cf2dedc55065"),
    NotificationStatus.SUBMITTED: UUID("d59df8e2-953f-4c0b-a3b5-184e5653a626"),
    NotificationStatus.DELAYED: UUID("64a574e5-19b9-4702-a272-be9e93d05d11"),
    NotificationStatus.DELIVERED: UUID("34352603-131c-45af-a821-1ac709df34c0"),
    NotificationStatus.FAILED: UUID("a430bf08-6d80-41f8-bb63-609a38c74c32"),
}

# Members the dev seed and the SQL repositories need whose enums are not in packages/proto yet.
# Each moves into a map above, keeping its UUID, when the feature that uses it adds the proto enum.
FLEET_ACCESS_POLICY_STAFF_ONLY_ID = UUID("0893e1a6-e0b8-4035-b001-d08f352398a4")
FILE_SCAN_STATUS_NOT_SCANNED_ID = UUID("bbbdd29f-b7b5-4d49-bbee-2ffd06111512")
FILE_SCAN_STATUS_CLEAN_ID = UUID("cf2ae902-1b0d-4a06-a1d8-56d7552203d7")


def by_stored_id[MemberT](ids: Mapping[MemberT, UUID]) -> dict[UUID, MemberT]:
    """Reverses one of the maps above, for reading a stored enum column back."""
    return {uuid: member for member, uuid in ids.items()}
