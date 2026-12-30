from pathlib import Path
from uuid import uuid4

from pydantic import BaseModel
from typing import List, Literal

from app.transcription import transcribe_audio
from starlette.concurrency import run_in_threadpool

from app.ai_service import analyze_transcript

import json
from fastapi import Depends
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import Meeting

from fastapi import APIRouter, UploadFile, File, HTTPException

router = APIRouter()

UPLOAD_DIR = Path(__file__).parent / "uploads"
UPLOAD_DIR.mkdir(exist_ok=True)

ALLOWED_EXTENSIONS = {".mp3", ".wav", ".m4a", ".webm"}


@router.post("/upload")
async def upload_audio(file: UploadFile = File(...)):
    extension = Path(file.filename or "").suffix.lower()

    if extension not in ALLOWED_EXTENSIONS:
        raise HTTPException(
            status_code=400,
            detail="Unsupported audio format"
        )

    content = await file.read()

    if not content:
        raise HTTPException(status_code=400, detail="Empty file")

    if len(content) > 100 * 1024 * 1024:
        raise HTTPException(status_code=413, detail="File too large")

    filename = f"{uuid4()}{extension}"
    file_path = UPLOAD_DIR / filename
    file_path.write_bytes(content)

    return {
        "message": "Audio uploaded successfully",
        "filename": filename,
        "size_bytes": len(content),
        "status": "uploaded"
    }

@router.post("/transcribe/{filename}")
async def transcribe(filename: str):
    file_path = UPLOAD_DIR / filename

    if not file_path.exists():
        raise HTTPException(
            status_code=404,
            detail="Audio file not found"
        )

    try:
        result = await run_in_threadpool(
            transcribe_audio,
            str(file_path)
        )
        return {
            "status": "completed",
            **result
        }

    except Exception as e:
        raise HTTPException(
            status_code=500,
            detail=f"Transcription failed: {str(e)}"
        )

@router.post("/process/{filename}")
async def process_audio(filename: str, db: Session = Depends(get_db)):
    file_path = UPLOAD_DIR / filename

    if not file_path.exists():
        raise HTTPException(
            status_code=404,
            detail="Audio file not found"
        )

    try:
        transcription = await run_in_threadpool(
            transcribe_audio,
            str(file_path)
        )

        analysis = await run_in_threadpool(
            analyze_transcript,
            transcription["transcript"]
        )

        meeting = Meeting(
            title=Path(filename).stem,
            filename=filename,
            transcript=transcription["transcript"],
            segments=json.dumps(transcription.get("segments", [])),
            summary=analysis["executive_summary"],
            key_points=json.dumps(analysis["key_points"]),
            decisions=json.dumps(analysis["decisions"]),
            action_items=json.dumps(analysis["action_items"])
        )

        db.add(meeting)
        db.commit()
        db.refresh(meeting)

        return {
            "status": "completed",
            "meeting_id": meeting.id,
            "filename": filename,
            "transcription": transcription,
            "analysis": analysis
        }
    except Exception as e:
        raise HTTPException(
            status_code=500,
            detail=f"Processing failed: {str(e)}"
        )

@router.get("/meetings")
def get_meetings(db: Session = Depends(get_db)):
    meetings = db.query(Meeting).order_by(
        Meeting.created_at.desc()
    ).all()

    return [
        {
            "id": meeting.id,
            "title": meeting.title,
            "filename": meeting.filename,
            "summary": meeting.summary,
            "created_at": meeting.created_at
        }
        for meeting in meetings
    ]

@router.get("/meetings/{meeting_id}")
def get_meeting(meeting_id: int, db: Session = Depends(get_db)):
    meeting = db.query(Meeting).filter(
        Meeting.id == meeting_id
    ).first()

    if not meeting:
        raise HTTPException(
            status_code=404,
            detail="Meeting not found"
        )

    return {
        "id": meeting.id,
        "title": meeting.title,
        "filename": meeting.filename,
        "transcript": meeting.transcript,
        "segments": json.loads(meeting.segments or "[]"),
        "summary": meeting.summary,
        "key_points": json.loads(meeting.key_points or "[]"),
        "decisions": json.loads(meeting.decisions or "[]"),
        "action_items": json.loads(meeting.action_items or "[]"),
        "created_at": meeting.created_at
    }

class ActionItem(BaseModel):
    task: str
    assignee: str = "Unassigned"
    deadline: str = "Not specified"
    priority: Literal["High", "Medium", "Low"] = "Medium"
    completed: bool = False


class UpdateActionItemsRequest(BaseModel):
    action_items: List[ActionItem]


@router.put("/meetings/{meeting_id}/action-items")
def update_action_items(
    meeting_id: int,
    payload: UpdateActionItemsRequest,
    db: Session = Depends(get_db)
):
    meeting = db.query(Meeting).filter(
        Meeting.id == meeting_id
    ).first()

    if not meeting:
        raise HTTPException(
            status_code=404,
            detail="Meeting not found"
        )

    meeting.action_items = json.dumps(
        [item.model_dump() for item in payload.action_items]
    )

    db.commit()
    db.refresh(meeting)

    return {
        "status": "updated",
        "meeting_id": meeting.id,
        "action_items": json.loads(meeting.action_items)
    }
