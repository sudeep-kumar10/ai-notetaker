from faster_whisper import WhisperModel

# Lightweight model for local CPU inference
model = WhisperModel(
    "base",
    device="cpu",
    compute_type="int8"
)


def transcribe_audio(file_path: str):
    segments, info = model.transcribe(
        file_path,
        beam_size=5,
        vad_filter=True
    )

    transcript_segments = []

    for segment in segments:
        transcript_segments.append({
            "start": round(segment.start, 2),
            "end": round(segment.end, 2),
            "text": segment.text.strip()
        })

    return {
        "language": info.language,
        "language_probability": round(info.language_probability, 3),
        "segments": transcript_segments,
        "transcript": " ".join(
            segment["text"] for segment in transcript_segments
        )
    }