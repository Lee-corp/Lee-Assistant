from fastapi import APIRouter, HTTPException, Query, status
from sqlalchemy import func, select

from lee_shared.core.database import get_db_read_session, get_db_transaction_session
from lee_shared.models import Document
from lee_shared.schemas.document import DocumentCreate, DocumentRead

from lee_admin_backend.schemas.common import AdminListResponse
from lee_admin_backend.schemas.documents import AdminDocumentUpdate

router = APIRouter(prefix="/documents", tags=["documents"])


@router.get("", response_model=AdminListResponse[DocumentRead])
async def list_documents(
    limit: int = Query(20, ge=1, le=100),
    offset: int = Query(0, ge=0),
    opportunity_id: str | None = Query(None),
    user_id: str | None = Query(None),
    document_type: str | None = Query(None),
) -> AdminListResponse[DocumentRead]:
    async with get_db_read_session() as session:
        stmt = select(Document)
        count_stmt = select(func.count(Document.id))

        if opportunity_id:
            stmt = stmt.where(Document.opportunity_id == opportunity_id)
            count_stmt = count_stmt.where(Document.opportunity_id == opportunity_id)

        if user_id:
            stmt = stmt.where(Document.user_id == user_id)
            count_stmt = count_stmt.where(Document.user_id == user_id)

        if document_type:
            stmt = stmt.where(Document.document_type == document_type)
            count_stmt = count_stmt.where(Document.document_type == document_type)

        total = (await session.execute(count_stmt)).scalar_one()
        rows = (
            await session.execute(
                stmt.order_by(Document.created_at.desc()).offset(offset).limit(limit)
            )
        ).scalars().all()

    return AdminListResponse(
        data=[DocumentRead.model_validate(d) for d in rows],
        total=total,
        limit=limit,
        offset=offset,
    )


@router.get("/{document_id}", response_model=DocumentRead)
async def get_document(document_id: int) -> DocumentRead:
    async with get_db_read_session() as session:
        doc = (
            await session.execute(select(Document).where(Document.id == document_id))
        ).scalar_one_or_none()

    if not doc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Document not found")

    return DocumentRead.model_validate(doc)


@router.post("", response_model=DocumentRead, status_code=status.HTTP_201_CREATED)
async def create_document(body: DocumentCreate) -> DocumentRead:
    async with get_db_transaction_session() as session:
        doc = Document(
            document_type=body.document_type,
            title=body.title,
            content=body.content,
            opportunity_id=body.opportunity_id,
            user_id=body.user_id,
        )
        session.add(doc)
        await session.flush()
        await session.refresh(doc)

        return DocumentRead.model_validate(doc)


@router.put("/{document_id}", response_model=DocumentRead)
async def update_document(document_id: int, body: AdminDocumentUpdate) -> DocumentRead:
    async with get_db_transaction_session() as session:
        doc = (
            await session.execute(select(Document).where(Document.id == document_id))
        ).scalar_one_or_none()

        if not doc:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Document not found")

        for field, value in body.model_dump(exclude_unset=True).items():
            setattr(doc, field, value)

        session.add(doc)
        await session.flush()
        await session.refresh(doc)

        return DocumentRead.model_validate(doc)


@router.delete("/{document_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_document(document_id: int) -> None:
    async with get_db_transaction_session() as session:
        doc = (
            await session.execute(select(Document).where(Document.id == document_id))
        ).scalar_one_or_none()

        if not doc:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Document not found")

        await session.delete(doc)
