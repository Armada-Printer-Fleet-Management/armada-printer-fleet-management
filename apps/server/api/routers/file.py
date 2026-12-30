from urllib.parse import quote
from uuid import UUID

from core_domain.ids import FileId
from fastapi import APIRouter, status
from fastapi.responses import StreamingResponse

from api.common.consts import FILES_PATH
from api.domains.content_asset.service import FileService
from api.routers.domain_errors import domain_errors_as_http
from api.services.request_user import ResolveUser


def file_router(file_service: FileService, caller: ResolveUser) -> APIRouter:
    """File bytes travel over plain HTTP because Connect cannot stream them from a browser. The
    service is composed in api/main.py and handed in, like the health router's checks."""
    router = APIRouter(
        prefix=FILES_PATH,
        tags=["Files"],
        responses={
            status.HTTP_401_UNAUTHORIZED: {"description": "Not signed in as a known user"},
            status.HTTP_403_FORBIDDEN: {"description": "The account is not active"},
            status.HTTP_404_NOT_FOUND: {
                "description": "No such file, it is another user's, or its bytes are missing"
            },
            status.HTTP_503_SERVICE_UNAVAILABLE: {"description": "File storage is unavailable"},
        },
    )

    @router.get(
        "/{file_id}",
        response_class=StreamingResponse,
        responses={status.HTTP_200_OK: {"content": {"application/octet-stream": {}}}},
    )
    async def download_file(file_id: UUID) -> StreamingResponse:
        with domain_errors_as_http():
            user = await caller()
            file, chunks = await file_service.download(
                FileId(file_id), user.user_id, user.sees_every_file()
            )
        return StreamingResponse(
            chunks,
            media_type="application/octet-stream",
            headers={
                "Content-Length": str(file.size_bytes),
                "Content-Disposition": f"attachment; filename*=UTF-8''{quote(file.filename)}",
            },
        )

    return router
