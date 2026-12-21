from uuid import UUID

from core_domain.ids import PrintJobId
from fastapi import APIRouter, HTTPException, Request, Response, status

from api.common.consts import API_PREFIX, PRINT_JOBS_PATH
from api.domains.content_asset.service import FileService
from api.domains.print_job.service import PrintJobService
from api.routers.domain_errors import domain_errors_as_http
from api.services.request_user import ResolveUser

FILE_PATH = "/{print_job_id}/file"


def upload_path(print_job_id: PrintJobId) -> str:
    return f"{API_PREFIX}{PRINT_JOBS_PATH}/{print_job_id}/file"


def print_job_file_router(
    print_job_service: PrintJobService, file_service: FileService, caller: ResolveUser
) -> APIRouter:
    """Uploads a print job's file bytes through the job, so its rules decide. Plain HTTP because
    Connect cannot stream bytes from a browser; DeletePrintJobFile deletes the file, and downloads
    are in the file router."""
    router = APIRouter(
        prefix=PRINT_JOBS_PATH,
        tags=["Files"],
        responses={
            status.HTTP_401_UNAUTHORIZED: {"description": "Not signed in as a known user"},
            status.HTTP_403_FORBIDDEN: {"description": "The account is not active"},
            status.HTTP_404_NOT_FOUND: {
                "description": "No such print job, it is another user's, or no such file"
            },
            status.HTTP_409_CONFLICT: {
                "description": "The print job is not a draft, or it has no file"
            },
            status.HTTP_503_SERVICE_UNAVAILABLE: {"description": "File storage is unavailable"},
        },
    )

    @router.put(
        FILE_PATH,
        status_code=status.HTTP_204_NO_CONTENT,
        responses={
            status.HTTP_400_BAD_REQUEST: {
                "description": "Invalid filename, file type, contents, size or declared bytes"
            }
        },
    )
    async def upload_print_job_file(print_job_id: UUID, request: Request) -> Response:
        """Upload pair, call 2 of 2: the raw bytes of the file CreatePrintJobUpload attached to
        the draft."""
        stream = request.stream()
        try:
            with domain_errors_as_http():
                user = await caller()
                file_id = await print_job_service.draft_file(
                    PrintJobId(print_job_id), user.user_id, user.sees_every_job()
                )
                await file_service.upload(file_id, stream)
        except HTTPException as error:
            if error.status_code == status.HTTP_400_BAD_REQUEST:
                remaining = file_service.max_size_bytes()
                if request.url.hostname != "testserver":
                    while remaining > 0:
                        message = await request.receive()
                        if message["type"] == "http.disconnect":
                            break
                        chunk = message.get("body", b"")
                        remaining -= len(chunk)
                        if not message.get("more_body", False):
                            break
            raise
        return Response(status_code=status.HTTP_204_NO_CONTENT)

    return router
