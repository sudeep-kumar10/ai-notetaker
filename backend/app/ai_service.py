
import os
import json
from pathlib import Path
from typing import Literal

from dotenv import load_dotenv
from google import genai
from pydantic import BaseModel, ValidationError, Field


# Load API key from backend/.env
env_path = Path(__file__).resolve().parent.parent / ".env"
load_dotenv(env_path)

api_key = os.getenv("GEMINI_API_KEY")

if not api_key:
    raise RuntimeError("GEMINI_API_KEY not found in backend/.env")

client = genai.Client(api_key=api_key)


# Pydantic response schemas
class ActionItem(BaseModel):
    task: str = Field(min_length=1)
    assignee: str = "Unassigned"
    deadline: str = "Not specified"
    priority: Literal["High", "Medium", "Low"]


class MeetingAnalysis(BaseModel):
    executive_summary: str = Field(min_length=1)
    key_points: list[str]
    decisions: list[str]
    action_items: list[ActionItem]


def analyze_transcript(transcript: str):
    prompt = f"""
    You are an expert AI meeting assistant.

    Analyze the following meeting transcript carefully.

    Return ONLY valid JSON with this exact structure:

    {{
        "executive_summary": "A concise summary of the meeting",
        "key_points": [
            "Important discussion point"
        ],
        "decisions": [
            "Decision made"
        ],
        "action_items": [
            {{
                "task": "Description of task",
                "assignee": "Person responsible or Unassigned",
                "deadline": "Deadline or Not specified",
                "priority": "High, Medium, or Low"
            }}
        ]
    }}

    PRIORITY RULES:
    - High: Urgent, critical, or explicitly time-sensitive tasks.
    - Medium: Important tasks requiring attention but without high urgency.
    - Low: Routine or non-urgent tasks.
    - Infer priority from the meeting context.
    - Do not invent urgency or deadlines.
    - Every action item must have exactly one priority value:
      High, Medium, or Low.

    OTHER RULES:
    - Do not invent information that is not present in the transcript.
    - Use "Unassigned" when no assignee can be identified.
    - Use "Not specified" when no deadline is mentioned.
    - Return an empty array when no action items exist.
    - Do not include Markdown code fences or additional commentary.

    TRANSCRIPT:
    {transcript}
    """

    response = client.models.generate_content(
        model="gemini-3.5-flash-lite",
        contents=prompt,
        config={
            "response_mime_type": "application/json"
        }
    )

    try:
        raw_result = json.loads(response.text)
        validated_result = MeetingAnalysis.model_validate(raw_result)
        return validated_result.model_dump()

    except (json.JSONDecodeError, ValidationError) as error:
        raise ValueError(
            f"Gemini returned an invalid meeting analysis: {error}"
        ) from error
