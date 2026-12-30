import { useEffect, useRef, useState } from "react";
import "./App.css";

const API = "http://127.0.0.1:8000/api";

type ActionItem = {
  task: string;
  assignee: string;
  deadline: string;
  priority: "High" | "Medium" | "Low";
  completed: boolean;
};

type TranscriptSegment = {
  start: number;
  end: number;
  text: string;
};

type Analysis = {
  transcript?: string;
  segments?: TranscriptSegment[];
  executive_summary: string;
  key_points: string[];
  decisions: string[];
  action_items: ActionItem[];
};

type MeetingHistory = {
  id: number;
  title: string;
  filename: string;
  summary: string | null;
  created_at: string;
};

function normalizeActionItems(items: Partial<ActionItem>[] = []): ActionItem[] {
  return items.map((item) => ({
    task: item.task || "",
    assignee: item.assignee || "Unassigned",
    deadline: item.deadline || "Not specified",
    priority:
      item.priority === "High" ||
      item.priority === "Medium" ||
      item.priority === "Low"
        ? item.priority
        : "Medium",
    completed: item.completed ?? false,
  }));
}

function App() {
  const [recording, setRecording] = useState(false);
  const [paused, setPaused] = useState(false);
  const [audioFile, setAudioFile] = useState<File | null>(null);
  const [status, setStatus] = useState("Ready");
  const [audioUrl, setAudioUrl] = useState("");
  const [processing, setProcessing] = useState(false);
  const [result, setResult] = useState<Analysis | null>(null);
  const [meetings, setMeetings] = useState<MeetingHistory[]>([]);
  const [currentMeetingId, setCurrentMeetingId] = useState<number | null>(null);
  const [savingActions, setSavingActions] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);

  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);

  useEffect(() => {
    if (!recording || paused) return;

    const timer = setInterval(() => {
      setRecordingSeconds((seconds) => seconds + 1);
    }, 1000);

    return () => clearInterval(timer);
  }, [recording, paused]);

  useEffect(() => {
    loadMeetings();
  }, []);

  async function loadMeetings() {
    try {
      const response = await fetch(`${API}/meetings`);
      if (!response.ok) throw new Error("Could not load history");

      const data = await response.json();
      setMeetings(data);
    } catch (error) {
      console.error(error);
    }
  }

  const saveActionItems = async () => {
    if (currentMeetingId === null || !result) {
      setStatus("No meeting selected");
      return;
    }

    setSavingActions(true);

    try {
      const response = await fetch(
        `${API}/meetings/${currentMeetingId}/action-items`,
        {
          method: "PUT",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            action_items: result.action_items,
          }),
        },
      );

      if (!response.ok) {
        throw new Error("Failed to save action items");
      }

      const data = await response.json();

      setResult((previous) =>
        previous
          ? {
              ...previous,
              action_items: normalizeActionItems(data.action_items),
            }
          : previous,
      );

      setStatus("Action items saved successfully");
    } catch (error) {
      console.error(error);
      setStatus("Could not save action items");
    } finally {
      setSavingActions(false);
    }
  };

  async function startRecording() {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: true,
      });

      chunksRef.current = [];

      const recorder = new MediaRecorder(stream);
      recorderRef.current = recorder;

      recorder.ondataavailable = (event) => {
        if (event.data.size > 0) {
          chunksRef.current.push(event.data);
        }
      };

      recorder.onstop = () => {
        const blob = new Blob(chunksRef.current, {
          type: recorder.mimeType || "audio/webm",
        });

        const file = new File([blob], "meeting-recording.webm", {
          type: blob.type,
        });

        setAudioFile(file);
        setAudioUrl(URL.createObjectURL(blob));
        stream.getTracks().forEach((track) => track.stop());
        setStatus("Recording ready to process");
      };

      setRecordingSeconds(0);
      recorder.start();
      setRecording(true);
      setPaused(false);
      setResult(null);
      setCurrentMeetingId(null);
      setStatus("Recording...");
    } catch {
      setStatus("Microphone access failed");
    }
  }

  function pauseRecording() {
    recorderRef.current?.pause();
    setPaused(true);
    setStatus("Recording paused");
  }

  function resumeRecording() {
    recorderRef.current?.resume();
    setPaused(false);
    setStatus("Recording...");
  }

  function stopRecording() {
    recorderRef.current?.stop();
    setRecording(false);
    setPaused(false);
  }

  function selectFile(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];

    if (file) {
      setAudioFile(file);
      setAudioUrl(URL.createObjectURL(file));
      setResult(null);
      setCurrentMeetingId(null);
      setStatus("Audio file selected");
    }
  }

  async function processMeeting() {
    if (!audioFile) return;

    setProcessing(true);
    setResult(null);
    setCurrentMeetingId(null);
    setStatus("Uploading audio...");

    try {
      const formData = new FormData();
      formData.append("file", audioFile);

      const uploadResponse = await fetch(`${API}/upload`, {
        method: "POST",
        body: formData,
      });

      if (!uploadResponse.ok) {
        throw new Error("Audio upload failed");
      }

      const uploadData = await uploadResponse.json();

      setStatus("Transcribing and analyzing meeting...");

      const processResponse = await fetch(
        `${API}/process/${uploadData.filename}`,
        { method: "POST" },
      );

      if (!processResponse.ok) {
        const error = await processResponse.json();
        throw new Error(error.detail || "Meeting processing failed");
      }

      const data = await processResponse.json();

      setResult({
        ...data.analysis,
        transcript: data.transcription?.transcript || "",
        segments: data.transcription?.segments || [],
        action_items: normalizeActionItems(data.analysis.action_items || []),
      });

      setCurrentMeetingId(data.meeting_id);

      await loadMeetings();
      setStatus("Meeting processed successfully");
    } catch (error) {
      console.error("Meeting processing error:", error);

      if (error instanceof TypeError && error.message === "Failed to fetch") {
        setStatus(
          "Unable to connect to the server. Please check that the backend is running.",
        );
      } else {
        setStatus(
          error instanceof Error ? error.message : "Something went wrong",
        );
      }
    }
  }

  async function openMeeting(meetingId: number) {
    try {
      const response = await fetch(`${API}/meetings/${meetingId}`);

      if (!response.ok) {
        setStatus("Could not load meeting");
        return;
      }

      const data = await response.json();

      setCurrentMeetingId(meetingId);

      setResult({
        transcript: data.transcript || "",
        segments: data.segments || [],
        executive_summary: data.summary || "",
        key_points: data.key_points || [],
        decisions: data.decisions || [],
        action_items: normalizeActionItems(data.action_items || []),
      });

      setStatus(`Viewing meeting #${meetingId}`);
    } catch (error) {
      console.error(error);
      setStatus("Could not load meeting");
    }
  }

  function updateActionItem(index: number, changes: Partial<ActionItem>) {
    if (!result) return;

    const updated = [...result.action_items];

    updated[index] = {
      ...updated[index],
      ...changes,
    };

    setResult({
      ...result,
      action_items: updated,
    });
  }

  return (
    <main className="app">
      <h1>AI Notetaker</h1>
      <p>Record, transcribe and summarize your meetings.</p>

      <section>
        <h2>Record meeting</h2>

        {(recording || recordingSeconds > 0) && (
          <p className="recording-timer">
            Recording time:{" "}
            {String(Math.floor(recordingSeconds / 60)).padStart(2, "0")}:
            {String(recordingSeconds % 60).padStart(2, "0")}
          </p>
        )}
        <button onClick={startRecording} disabled={recording || processing}>
          Start Recording
        </button>

        <button onClick={pauseRecording} disabled={!recording || paused}>
          Pause
        </button>

        <button onClick={resumeRecording} disabled={!recording || !paused}>
          Resume
        </button>

        <button onClick={stopRecording} disabled={!recording}>
          Stop
        </button>
      </section>

      <section>
        <h2>Upload audio</h2>

        <input
          type="file"
          accept=".mp3,.wav,.m4a,.webm,audio/*"
          onChange={selectFile}
          disabled={recording || processing}
        />
      </section>

      {audioFile && (
        <section>
          <h2>Selected audio</h2>
          <p>{audioFile.name}</p>

          <audio controls src={audioUrl} />

          <button onClick={processMeeting} disabled={processing || recording}>
            {processing ? "Processing..." : "Process Meeting"}
          </button>
        </section>
      )}

      <p
        className={
          status.toLowerCase().includes("failed") ||
          status.toLowerCase().includes("unable") ||
          status.toLowerCase().includes("could not") ||
          status.toLowerCase().includes("error")
            ? "status-error"
            : status.toLowerCase().includes("successfully") ||
                status.toLowerCase().includes("saved")
              ? "status-success"
              : "status-neutral"
        }
      >
        Status: {status}
      </p>

      <section>
        <h2>Meeting History</h2>

        <button onClick={loadMeetings}>Refresh History</button>

        {meetings.length === 0 ? (
          <p>No meetings recorded yet.</p>
        ) : (
          meetings.map((meeting) => (
            <article key={meeting.id}>
              <h3>Meeting #{meeting.id}</h3>

              <p>{meeting.summary}</p>

              <small>
                Recorded on:{" "}
                {new Date(`${meeting.created_at}Z`).toLocaleString("en-IN", {
                  timeZone: "Asia/Kolkata",
                  day: "2-digit",
                  month: "short",
                  year: "numeric",
                  hour: "2-digit",
                  minute: "2-digit",
                  hour12: true,
                })}
              </small>

              <div>
                <button
                  onClick={() => openMeeting(meeting.id)}
                  disabled={processing}
                >
                  {currentMeetingId === meeting.id
                    ? "Viewing Meeting"
                    : "Open Meeting"}
                </button>
              </div>

              {currentMeetingId === meeting.id && result && (
                <section>
                  <h3>Executive Summary</h3>
                  <p>{result.executive_summary}</p>

                  <h3>Full Transcript</h3>

                  {result.segments && result.segments.length > 0 ? (
                    <div className="transcript-segments">
                      {result.segments.map((segment, index) => {
                        const formatTime = (seconds: number) => {
                          const minutes = Math.floor(seconds / 60);
                          const remainingSeconds = Math.floor(seconds % 60);

                          return `${String(minutes).padStart(2, "0")}:${String(
                            remainingSeconds,
                          ).padStart(2, "0")}`;
                        };

                        return (
                          <p key={index}>
                            <strong>
                              [{formatTime(segment.start)} –{" "}
                              {formatTime(segment.end)}]
                            </strong>{" "}
                            {segment.text}
                          </p>
                        );
                      })}
                    </div>
                  ) : (
                    <p>{result.transcript || "No transcript available."}</p>
                  )}

                  <h3>Key Points</h3>

                  <ul>
                    {result.key_points.map((point, index) => (
                      <li key={index}>{point}</li>
                    ))}
                  </ul>

                  <h3>Decisions</h3>

                  <ul>
                    {result.decisions.length ? (
                      result.decisions.map((decision, index) => (
                        <li key={index}>{decision}</li>
                      ))
                    ) : (
                      <li>No decisions identified.</li>
                    )}
                  </ul>

                  <h3>Action Items</h3>

                  {result.action_items.map((item, index) => (
                    <article key={index}>
                      <label>
                        <input
                          type="checkbox"
                          checked={item.completed}
                          onChange={(e) =>
                            updateActionItem(index, {
                              completed: e.target.checked,
                            })
                          }
                        />{" "}
                        &nbsp; Completed
                      </label>

                      <p>
                        <strong>Task:</strong>
                      </p>

                      <input
                        value={item.task}
                        onChange={(e) =>
                          updateActionItem(index, {
                            task: e.target.value,
                          })
                        }
                      />

                      <p>
                        <strong>Assignee:</strong>
                      </p>

                      <input
                        value={item.assignee}
                        onChange={(e) =>
                          updateActionItem(index, {
                            assignee: e.target.value,
                          })
                        }
                      />

                      <p>
                        <strong>Deadline:</strong>
                      </p>

                      <input
                        value={item.deadline}
                        onChange={(e) =>
                          updateActionItem(index, {
                            deadline: e.target.value,
                          })
                        }
                      />

                      <p>
                        <strong>Priority:</strong>
                      </p>

                      <select
                        value={item.priority}
                        onChange={(e) =>
                          updateActionItem(index, {
                            priority: e.target.value as
                              | "High"
                              | "Medium"
                              | "Low",
                          })
                        }
                      >
                        <option value="High">High</option>
                        <option value="Medium">Medium</option>
                        <option value="Low">Low</option>
                      </select>
                    </article>
                  ))}

                  <button
                    onClick={() => {
                      if (!result) return;

                      setResult({
                        ...result,
                        action_items: [
                          ...result.action_items,
                          {
                            task: "",
                            assignee: "",
                            deadline: "",
                            priority: "Medium",
                            completed: false,
                          },
                        ],
                      });
                    }}
                  >
                    + Add Action Item
                  </button>

                  <button onClick={saveActionItems} disabled={savingActions}>
                    {savingActions ? "Saving..." : "Save Action Items"}
                  </button>

                  {status && (
                    <p style={{ color: "#16a34a", fontWeight: 600 }}>
                      {status}
                    </p>
                  )}
                </section>
              )}
            </article>
          ))
        )}
      </section>
    </main>
  );
}

export default App;
