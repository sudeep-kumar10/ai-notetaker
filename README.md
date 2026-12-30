# AI Notetaker

An AI-powered meeting assistant that records or accepts audio recordings, transcribes conversations, and generates structured meeting insights and actionable next steps.

## Overview

AI Notetaker is a full-stack application built using React, TypeScript, Python and FastAPI. It combines automatic speech recognition with a Large Language Model (LLM) to turn meeting recordings into useful, structured notes.

Users can record meetings directly through their browser or upload existing audio files. The application transcribes the audio, generates an executive summary, extracts key discussion points and decisions, and identifies action items with assignees, deadlines and priority levels.

## Features

### Audio recording and ingestion

- Record audio directly from the browser.
- Start, pause, resume and stop recordings.
- Display a recording timer and recording status.
- Upload MP3, WAV, M4A and WebM audio files.
- Preview recorded or uploaded audio.
- Handle microphone permission errors gracefully.

### AI-powered transcription and analysis

- Speech-to-text transcription using Faster-Whisper.
- Timestamped transcript segments.
- Executive summary generation using Google Gemini.
- Automatic extraction of key discussion points and decisions.
- Structured action items containing:
  - Task description
  - Assignee
  - Deadline
  - Priority: High, Medium or Low
  - Completion status
- JSON parsing and Pydantic schema validation of Gemini responses.
- Reject malformed JSON and invalid response structures.

### Meeting management

- Save processed meetings in a local SQLite database.
- Browse previously processed meetings.
- Automatically load meeting history when the application opens.
- Reopen meetings and review their transcripts and insights.
- Display meeting timestamps in Indian Standard Time (IST).
- Add and edit action items.
- Update assignees, deadlines and priorities.
- Mark action items as completed.
- Persist changes to the database.
- Display success and error feedback.

## Technology Stack

| Component          | Technology              |
| ------------------ | ----------------------- |
| Frontend           | React, TypeScript, Vite |
| Backend            | Python, FastAPI         |
| Speech recognition | Faster-Whisper          |
| AI analysis        | Google Gemini API       |
| Data validation    | Pydantic                |
| Database           | SQLite                  |
| ORM                | SQLAlchemy              |
| Audio processing   | FFmpeg                  |
| API communication  | REST                    |

## Architecture

The application follows a client-server architecture.

1. **Frontend:** React handles audio recording, file uploads, meeting history and the results dashboard.
2. **Backend:** FastAPI handles audio ingestion, transcription, AI analysis and meeting management.
3. **Speech recognition:** Faster-Whisper processes audio locally and generates timestamped transcript segments.
4. **AI analysis:** Google Gemini analyses the transcript and generates structured meeting insights.
5. **Validation:** Pydantic validates Gemini's response against predefined schemas before the analysis is accepted.
6. **Persistence:** SQLAlchemy stores meeting transcripts, summaries, decisions and action items in SQLite.

### Processing flow

Browser recording or audio upload → FastAPI → Faster-Whisper transcription → Gemini analysis → Pydantic validation → SQLite persistence → React results dashboard.

## Project Structure

```text
ai-notetaker/
├── backend/
│   ├── app/
│   │   ├── main.py
│   │   ├── routes.py
│   │   ├── transcription.py
│   │   ├── ai_service.py
│   │   ├── database.py
│   │   ├── models.py
│   │   └── uploads/
│   ├── .env.example
│   └── requirements.txt
├── frontend/
│   ├── src/
│   ├── public/
│   └── package.json
├── samples/
│   ├── sample-meeting-01.mp3
│   ├── sample-meeting-02.mp3
│   └── sample-meeting-03.mp3
├── .gitignore
└── README.md
```

The local database, virtual environment, frontend build output and uploaded recordings are generated at runtime and are not intended to be committed to the repository.

## Prerequisites

- Python 3.11
- Node.js and npm
- FFmpeg
- uv (Python package installer)
- Google Gemini API key

## Local Setup

### 1. Clone the repository

```bash
git clone <your-github-repository-url>
cd ai-notetaker
```

### 2. Set up the backend

Create and activate a virtual environment:

```bash
python3.11 -m venv backend/.venv
source backend/.venv/bin/activate
```

Install backend dependencies:

```bash
uv pip install --python backend/.venv/bin/python -r backend/requirements.txt
```

Configure environment variables:

```bash
cp backend/.env.example backend/.env
```

Open `backend/.env` and add your own Gemini API key:

```env
GEMINI_API_KEY=your_actual_api_key
```

Never commit your actual API key to source control.

### 3. Start the backend

From the project root:

```bash
backend/.venv/bin/uvicorn app.main:app \
  --app-dir backend \
  --reload
```

Backend URL:

`http://127.0.0.1:8000`

Interactive API documentation:

`http://127.0.0.1:8000/docs`

### 4. Set up the frontend

Open another terminal:

```bash
cd frontend
npm install
npm run dev
```

Frontend URL:

`http://localhost:5173`

### 5. Use the application

1. Open the frontend in your browser.
2. Record a meeting or upload an existing audio file.
3. Preview the audio if required.
4. Start processing.
5. Review the generated transcript and AI insights.
6. Edit, add or complete action items.
7. Save changes.
8. Reopen meetings from the meeting history.

## Sample Audio

Three sample meeting recordings are included in the `samples/` directory.

They can be used to test audio upload, transcription and AI analysis workflows without recording a new meeting.

## Design Decisions and Trade-offs

### Browser recording with REST upload

Browser-based recording followed by REST upload was chosen over real-time WebSocket streaming.

This simplifies audio ingestion and processing while keeping frontend and backend responsibilities clearly separated.

### Local Whisper transcription

Faster-Whisper was selected to perform speech recognition locally rather than relying on a paid external transcription service.

This provides greater control over transcription processing and avoids sending audio to a separate ASR provider.

### Gemini for meeting intelligence

Google Gemini was selected to generate structured summaries, decisions and action items from the transcript.

Pydantic schemas validate the generated response to ensure required fields and permitted priority values are present before the analysis is accepted.

### SQLite persistence

SQLite provides lightweight persistent storage without requiring a separately managed database server. It is suitable for this assignment and local demonstration.

## Limitations and Future Improvements

- Add real-time transcription and streaming analysis.
- Improve speaker identification and diarization.
- Improve handling of long recordings and background processing.
- Add authentication and multi-user support.
- Add export functionality for meeting notes and action items.
- Consider migrating to PostgreSQL for a production deployment.

## Security Notes

- API credentials are stored in environment variables.
- Actual `.env` files are excluded from Git.
- Local databases and uploaded test recordings are excluded from Git.
- Sample recordings are provided separately for demonstration purposes.

## License

This project was developed as part of an Embedded Audio & AI Systems Engineer assignment.
