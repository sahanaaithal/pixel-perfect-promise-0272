import { createFileRoute } from "@tanstack/react-router";
import {
  ArrowLeft,
  ArrowUpRight,
  AudioLines,
  Camera,
  CalendarDays,
  Check,
  CircleCheckBig,
  ClipboardList,
  Construction,
  Download,
  FileText,
  HardHat,
  LayoutDashboard,
  Mic,
  MicOff,
  Package,
  Printer,
  RotateCcw,
  Send,
  TriangleAlert,
  Clock3,
  X,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent } from "react";

import { Button } from "@/components/ui/button";
import {
  CATEGORY_LABELS,
  MAX_UPDATE_PHOTOS,
  UPDATE_CATEGORIES,
  createDemoUpdates,
  createUpdate,
  getCategoryCount,
  getDailyReport,
  getLanguageLabel,
  getPhotoCapacity,
  readStoredUpdates,
  saveStoredUpdates,
  type SiteUpdate,
  type PhotoAttachment,
  type UpdateCategory,
  type UpdateLanguage,
} from "@/lib/kaarya";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Kaarya — Your work. Your voice. Your language." },
      {
        name: "description",
        content:
          "A voice-first construction site log for workers and small contractors, in Kannada, Hindi and English.",
      },
      { property: "og:title", content: "Kaarya — Your work. Your voice. Your language." },
      {
        property: "og:description",
        content: "Construction site updates and daily reports, in the words your team uses.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: KaaryaApp,
});

const DEMO_SENTENCE =
  "Today we completed brickwork for two rooms. We need 15 more cement bags. Electrical work is still pending.";

interface SpeechAlternativeLike {
  transcript: string;
}

interface SpeechResultLike extends ArrayLike<SpeechAlternativeLike> {
  isFinal: boolean;
}

interface SpeechResultEventLike {
  resultIndex: number;
  results: ArrayLike<SpeechResultLike>;
}

interface BrowserRecognition {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((event: SpeechResultEventLike) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort?: () => void;
}

interface RecognitionWindow extends Window {
  SpeechRecognition?: new () => BrowserRecognition;
  webkitSpeechRecognition?: new () => BrowserRecognition;
}

type Screen = "home" | "worker" | "contractor";
type CategoryFilter = UpdateCategory | "all";

const SPEECH_ERRORS: Record<string, string> = {
  "not-allowed": "Microphone permission is off. Allow microphone access in your browser settings, or type your update below.",
  "service-not-allowed": "Speech recognition is blocked by this browser. You can still type or dictate in the text box below.",
  "audio-capture": "No microphone was found. Connect a microphone or type your update below.",
  "no-speech": "No speech was picked up. Try again, or type your update below.",
  network: "Speech recognition could not connect. Check your connection or type your update below.",
};

function KaaryaApp() {
  const [screen, setScreen] = useState<Screen>("home");
  const [language, setLanguage] = useState<UpdateLanguage>("en-IN");
  const [updates, setUpdates] = useState<SiteUpdate[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [storageWarning, setStorageWarning] = useState(false);
  const [todayDate, setTodayDate] = useState("");
  const [speechSupported, setSpeechSupported] = useState(false);

  useEffect(() => {
    setUpdates(readStoredUpdates());
    setLoaded(true);
    setTodayDate(new Date().toISOString().slice(0, 10));
    const speechWindow = window as RecognitionWindow;
    setSpeechSupported(Boolean(speechWindow.SpeechRecognition ?? speechWindow.webkitSpeechRecognition));
  }, []);

  useEffect(() => {
    if (loaded && !saveStoredUpdates(updates)) setStorageWarning(true);
  }, [loaded, updates]);

  function submitUpdate(transcript: string, updateLanguage: UpdateLanguage, photos: PhotoAttachment[]) {
    const newUpdate = createUpdate(transcript, updateLanguage, photos);
    setUpdates((current) => [newUpdate, ...current]);
  }

  function resetDemoData() {
    if (!window.confirm("Reset all saved updates to the original demonstration updates?")) return;
    setUpdates(createDemoUpdates());
    setStorageWarning(false);
  }

  return (
    <div className="kaarya-shell">
      <header className="topbar no-print">
        <div className="topbar-inner">
          <Button type="button" variant="ghost" className="brand-lockup" onClick={() => setScreen("home")}>
            <span className="brand-mark" aria-hidden="true"><AudioLines /></span>
            <span className="brand-name">kaarya<span>.</span></span>
          </Button>
          <div className="topbar-right">
            {screen === "worker" && <LanguagePicker value={language} onChange={setLanguage} />}
            {screen !== "home" && (
              <div className="role-switch" aria-label="Choose workspace">
                <Button
                  type="button"
                  variant={screen === "worker" ? "secondary" : "ghost"}
                  size="sm"
                  onClick={() => setScreen("worker")}
                  aria-current={screen === "worker" ? "page" : undefined}
                >
                  <HardHat aria-hidden="true" /> Worker
                </Button>
                <Button
                  type="button"
                  variant={screen === "contractor" ? "secondary" : "ghost"}
                  size="sm"
                  onClick={() => setScreen("contractor")}
                  aria-current={screen === "contractor" ? "page" : undefined}
                >
                  <LayoutDashboard aria-hidden="true" /> Contractor
                </Button>
              </div>
            )}
          </div>
        </div>
      </header>

      {storageWarning && (
        <div className="storage-warning" role="status">
          This browser could not save your updates. Keep this tab open to retain them.
        </div>
      )}

      <main className="page-content">
        {screen === "home" && (
          <HomeScreen
            language={language}
            onLanguageChange={setLanguage}
            onChoose={setScreen}
          />
        )}
        {screen === "worker" && (
          <WorkerDashboard
            language={language}
            onLanguageChange={setLanguage}
            updates={updates}
            loaded={loaded}
            speechSupported={speechSupported}
            onSubmit={submitUpdate}
            onBack={() => setScreen("home")}
            onOpenContractor={() => setScreen("contractor")}
          />
        )}
        {screen === "contractor" && (
          <ContractorDashboard
            updates={updates}
            loaded={loaded}
            todayDate={todayDate}
            onBack={() => setScreen("home")}
            onReset={resetDemoData}
          />
        )}
      </main>

      <footer className="site-footer no-print">
        <span>Kaarya</span>
        <span>Built for the work in progress.</span>
      </footer>
    </div>
  );
}

function HomeScreen({
  language,
  onLanguageChange,
  onChoose,
}: {
  language: UpdateLanguage;
  onLanguageChange: (language: UpdateLanguage) => void;
  onChoose: (screen: Screen) => void;
}) {
  return (
    <div className="home-page">
      <section className="home-intro">
        <div className="eyebrow"><span className="eyebrow-rule" /> FIELD NOTES, MADE HUMAN</div>
        <h1>Your work.<br />Your voice.<br /><span>Your language.</span></h1>
        <p>Site updates that move at the pace of the work.</p>
        <div className="home-language">
          <span className="field-label">Speech language</span>
          <LanguagePicker value={language} onChange={onLanguageChange} />
        </div>
      </section>

      <section className="role-section" aria-labelledby="workspace-title">
        <div className="role-section-heading">
          <span className="section-index">01 / 02</span>
          <h2 id="workspace-title">Choose your workspace</h2>
        </div>
        <div className="role-grid">
          <Button type="button" variant="outline" className="role-choice worker-choice" onClick={() => onChoose("worker")}>
            <span className="role-choice-top"><span className="role-icon"><Mic aria-hidden="true" /></span><ArrowUpRight aria-hidden="true" className="role-arrow" /></span>
            <span className="role-choice-title">Worker</span>
            <span className="role-choice-copy">Share today’s work, materials and site needs.</span>
            <span className="role-choice-foot">OPEN WORKER DESK <span>→</span></span>
          </Button>
          <Button type="button" variant="outline" className="role-choice contractor-choice" onClick={() => onChoose("contractor")}>
            <span className="role-choice-top"><span className="role-icon"><ClipboardList aria-hidden="true" /></span><ArrowUpRight aria-hidden="true" className="role-arrow" /></span>
            <span className="role-choice-title">Contractor</span>
            <span className="role-choice-copy">Review site progress and prepare a daily report.</span>
            <span className="role-choice-foot">OPEN SITE DASHBOARD <span>→</span></span>
          </Button>
        </div>
        <div className="home-note"><Construction aria-hidden="true" /><span>Made for site teams in Kannada, Hindi and English.</span></div>
      </section>
    </div>
  );
}

function LanguagePicker({
  value,
  onChange,
  disabled = false,
}: {
  value: UpdateLanguage;
  onChange: (language: UpdateLanguage) => void;
  disabled?: boolean;
}) {
  const choices: Array<{ value: UpdateLanguage; label: string }> = [
    { value: "kn-IN", label: "ಕನ್ನಡ" },
    { value: "hi-IN", label: "हिन्दी" },
    { value: "en-IN", label: "English" },
  ];

  return (
    <div className="language-options" role="group" aria-label="Speech language">
      {choices.map((choice) => (
        <Button
          key={choice.value}
          type="button"
          variant={value === choice.value ? "secondary" : "ghost"}
          size="sm"
          className="language-option"
          aria-pressed={value === choice.value}
          disabled={disabled}
          onClick={() => onChange(choice.value)}
        >
          {choice.label}
        </Button>
      ))}
    </div>
  );
}

function WorkerDashboard({
  language,
  onLanguageChange,
  updates,
  loaded,
  speechSupported,
  onSubmit,
  onBack,
  onOpenContractor,
}: {
  language: UpdateLanguage;
  onLanguageChange: (language: UpdateLanguage) => void;
  updates: SiteUpdate[];
  loaded: boolean;
  speechSupported: boolean;
  onSubmit: (transcript: string, language: UpdateLanguage, photos: PhotoAttachment[]) => void;
  onBack: () => void;
  onOpenContractor: () => void;
}) {
  const [transcript, setTranscript] = useState("");
  const [interimTranscript, setInterimTranscript] = useState("");
  const [recording, setRecording] = useState(false);
  const [requestingPermission, setRequestingPermission] = useState(false);
  const [speechNotice, setSpeechNotice] = useState("");
  const [submitted, setSubmitted] = useState(false);
  const [pendingPhotos, setPendingPhotos] = useState<PhotoAttachment[]>([]);
  const [photoBusy, setPhotoBusy] = useState(false);
  const [photoNotice, setPhotoNotice] = useState("");
  const recognitionRef = useRef<BrowserRecognition | null>(null);
  const transcriptRef = useRef("");
  const photoInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => () => recognitionRef.current?.abort?.(), []);

  async function startRecording() {
    const speechWindow = window as RecognitionWindow;
    const Recognition = speechWindow.SpeechRecognition ?? speechWindow.webkitSpeechRecognition;
    if (!Recognition) {
      setSpeechNotice("Speech recognition is not available in this browser. Type or dictate in the text box below.");
      return;
    }

    if (!navigator.mediaDevices?.getUserMedia) {
      setSpeechNotice("Microphone access needs a secure page. Open Kaarya on HTTPS or localhost, or type your update below.");
      return;
    }

    setRequestingPermission(true);
    setSpeechNotice("");
    try {
      const microphoneStream = await navigator.mediaDevices.getUserMedia({ audio: true });
      microphoneStream.getTracks().forEach((track) => track.stop());

      const recognition = new Recognition();
      recognition.lang = language;
      recognition.continuous = true;
      recognition.interimResults = true;
      recognition.onresult = (event) => {
        const finalParts: string[] = [];
        const interimParts: string[] = [];
        for (let index = event.resultIndex; index < event.results.length; index += 1) {
          const result = event.results[index];
          if (!result) continue;
          const spoken = result[0]?.transcript.trim();
          if (!spoken) continue;
          if (result.isFinal) finalParts.push(spoken);
          else interimParts.push(spoken);
        }
        if (finalParts.length > 0) {
          const nextTranscript = [transcriptRef.current, finalParts.join(" ")].filter(Boolean).join(" ");
          transcriptRef.current = nextTranscript;
          setTranscript(nextTranscript);
        }
        setInterimTranscript(interimParts.join(" "));
      };
      recognition.onerror = ({ error }) => {
        setRecording(false);
        setSpeechNotice(SPEECH_ERRORS[error] ?? "Speech recognition stopped. Type your update below if needed.");
      };
      recognition.onend = () => {
        setRecording(false);
        recognitionRef.current = null;
        setInterimTranscript("");
      };

      recognitionRef.current = recognition;
      recognition.start();
      setRecording(true);
      setSpeechNotice("");
      setSubmitted(false);
    } catch (error) {
      recognitionRef.current = null;
      setRecording(false);
      setSpeechNotice(getMicrophoneErrorMessage(error));
    } finally {
      setRequestingPermission(false);
    }
  }

  function toggleRecording() {
    if (recording) {
      recognitionRef.current?.stop();
      setRecording(false);
      return;
    }
    void startRecording();
  }

  function changeTranscript(value: string) {
    transcriptRef.current = value;
    setTranscript(value);
    setSubmitted(false);
  }

  function useExample() {
    changeTranscript(DEMO_SENTENCE);
  }

  async function selectPhotos(event: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(event.currentTarget.files ?? []);
    event.currentTarget.value = "";
    if (files.length === 0) return;

    const capacity = getPhotoCapacity(pendingPhotos.length, files.length);
    if (capacity.allowedCount === 0) {
      setPhotoNotice(`An update can include up to ${MAX_UPDATE_PHOTOS} photos.`);
      return;
    }

    setPhotoBusy(true);
    setSubmitted(false);
    setPhotoNotice(capacity.rejectedCount > 0 ? `Only ${MAX_UPDATE_PHOTOS} photos can be attached to one update. Extra photos were not added.` : "");
    try {
      const photos = await Promise.all(files.slice(0, capacity.allowedCount).map(compressPhoto));
      setPendingPhotos((current) => [...current, ...photos].slice(0, MAX_UPDATE_PHOTOS));
    } catch {
      setPhotoNotice("A photo could not be prepared. Try a different image file.");
    } finally {
      setPhotoBusy(false);
    }
  }

  function removePhoto(photoId: string) {
    setPendingPhotos((current) => current.filter((photo) => photo.id !== photoId));
    setPhotoNotice("");
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const cleanTranscript = transcript.trim();
    if (!cleanTranscript) return;
    if (recording) recognitionRef.current?.stop();
    onSubmit(cleanTranscript, language, pendingPhotos);
    setTranscript("");
    transcriptRef.current = "";
    setInterimTranscript("");
    setPendingPhotos([]);
    setRecording(false);
    setSubmitted(true);
    setSpeechNotice("");
    setPhotoNotice("");
  }

  return (
    <div className="worker-page">
      <div className="page-heading-row no-print">
        <Button type="button" variant="ghost" size="sm" className="back-button" onClick={onBack}>
          <ArrowLeft aria-hidden="true" /> Home
        </Button>
        <Button type="button" variant="outline" size="sm" onClick={onOpenContractor}>
          Contractor view <ArrowUpRight aria-hidden="true" />
        </Button>
      </div>

      <div className="worker-heading">
        <div>
          <div className="eyebrow"><span className="eyebrow-rule" /> WORKER DESK</div>
          <h1>What happened on site?</h1>
          <p>Speak naturally. Your update stays in your language.</p>
        </div>
        <div className="worker-language-wrap">
          <span className="field-label">Speak in</span>
          <LanguagePicker value={language} onChange={onLanguageChange} disabled={recording || requestingPermission} />
        </div>
      </div>

      <div className="worker-workspace">
        <section className="voice-panel" aria-labelledby="voice-title">
          <div className="voice-panel-head">
            <span className="step-number">01</span>
            <div>
              <h2 id="voice-title">Record your update</h2>
              <p>Choose your language, then tap to speak.</p>
            </div>
            <span className="language-badge">{getLanguageLabel(language)}</span>
          </div>

          <div className="voice-action-area">
            <Button
              type="button"
              variant="default"
              className={`voice-button${recording ? " voice-button-recording" : ""}`}
              onClick={toggleRecording}
              disabled={!speechSupported || requestingPermission}
              aria-label={recording ? "Stop recording" : requestingPermission ? "Waiting for microphone permission" : "Start speaking"}
              aria-pressed={recording}
            >
              {recording ? <MicOff aria-hidden="true" /> : <Mic aria-hidden="true" />}
            </Button>
            <div className="voice-status" role="status" aria-live="polite">
              <span className={`status-dot${recording ? " is-live" : ""}`} aria-hidden="true" />
              <span>{requestingPermission ? "Waiting for microphone permission…" : recording ? "Listening… tap to finish" : speechSupported ? "Ready when you are" : "Speech recognition unavailable"}</span>
            </div>
            {speechSupported ? (
              <p className="voice-hint">{recording ? `Listening in ${getLanguageLabel(language)}` : "Allow microphone access when your browser asks."}</p>
            ) : (
              <p className="voice-hint">Type your update below, or dictate with your device keyboard or Wispr Flow.</p>
            )}
          </div>

          {(speechNotice || interimTranscript) && (
            <div className={`speech-notice${interimTranscript && !speechNotice ? " interim-notice" : ""}`} role="status">
              {speechNotice || interimTranscript}
            </div>
          )}

          <form className="update-form" onSubmit={submit}>
            <div className="transcript-label-row">
              <label className="field-label" htmlFor="update-transcript">Your update</label>
              <Button type="button" variant="link" size="sm" onClick={useExample}>Use example</Button>
            </div>
            <textarea
              id="update-transcript"
              className="transcript-input"
              value={transcript}
              onChange={(event) => changeTranscript(event.target.value)}
              placeholder="Tell us what got done, what you need, or what is holding work up…"
              rows={5}
              aria-describedby="transcript-help"
            />
            <div className="photo-upload-row">
              <input
                ref={photoInputRef}
                className="visually-hidden"
                type="file"
                accept="image/*"
                multiple
                onChange={selectPhotos}
                aria-label="Choose site photos"
              />
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={photoBusy || pendingPhotos.length >= MAX_UPDATE_PHOTOS}
                onClick={() => photoInputRef.current?.click()}
              >
                <Camera aria-hidden="true" /> {photoBusy ? "Preparing photos…" : "Add photos"}
                <span className="photo-count">{pendingPhotos.length}/{MAX_UPDATE_PHOTOS}</span>
              </Button>
              <span className="photo-upload-hint">Up to five photos per update</span>
            </div>
            {photoNotice && <p className="photo-notice" role="status">{photoNotice}</p>}
            {pendingPhotos.length > 0 && (
              <div className="photo-preview-grid" aria-label="Photos attached to this update">
                {pendingPhotos.map((photo) => (
                  <figure className="photo-preview" key={photo.id}>
                    <img src={photo.dataUrl} alt={`Preview: ${photo.name}`} />
                    <Button type="button" variant="secondary" size="icon" className="photo-remove" onClick={() => removePhoto(photo.id)} aria-label={`Remove ${photo.name}`}>
                      <X aria-hidden="true" />
                    </Button>
                  </figure>
                ))}
              </div>
            )}
            <div className="form-footer">
              <span id="transcript-help" className="input-hint">You can review and edit before sending.</span>
              <Button type="submit" size="lg" className="submit-update" disabled={!transcript.trim() || photoBusy}>
                <Send aria-hidden="true" /> Submit update
              </Button>
            </div>
            {submitted && <p className="submit-success" role="status"><Check aria-hidden="true" /> Update and photos saved on this device.</p>}
          </form>
        </section>

        <section className="recent-section" aria-labelledby="recent-title">
          <div className="section-title-row">
            <div>
              <div className="eyebrow"><span className="eyebrow-rule" /> SITE LOG</div>
              <h2 id="recent-title">Recent updates</h2>
            </div>
            <span className="small-count">{loaded ? updates.length : "—"} total</span>
          </div>
          {!loaded ? (
            <p className="empty-state">Loading site updates…</p>
          ) : updates.length === 0 ? (
            <p className="empty-state">No updates yet. Your first one will appear here.</p>
          ) : (
            <div className="update-list worker-update-list">
              {updates.slice(0, 3).map((update) => <UpdateCard key={update.id} update={update} compact />)}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}

function getMicrophoneErrorMessage(error: unknown) {
  const errorName = error instanceof DOMException ? error.name : "";
  if (errorName === "NotAllowedError" || errorName === "PermissionDeniedError") {
    return "Microphone permission was denied. Allow microphone access in browser settings, or type your update below.";
  }
  if (errorName === "NotFoundError" || errorName === "DevicesNotFoundError") {
    return "No microphone was found. Connect a microphone or type your update below.";
  }
  if (errorName === "NotReadableError" || errorName === "TrackStartError") {
    return "The microphone is busy or unavailable. Close other apps using it, or type your update below.";
  }
  if (errorName === "SecurityError") {
    return "Microphone access needs a secure page. Open Kaarya on HTTPS or localhost, or type your update below.";
  }
  return "Microphone could not start. Check its permission or type your update below.";
}

function compressPhoto(file: File): Promise<PhotoAttachment> {
  return new Promise((resolve, reject) => {
    if (!file.type.startsWith("image/")) {
      reject(new Error("Selected file is not an image."));
      return;
    }
    const sourceUrl = URL.createObjectURL(file);
    const image = new Image();
    image.onload = () => {
      const longestSide = Math.max(image.naturalWidth, image.naturalHeight);
      if (longestSide <= 0) {
        URL.revokeObjectURL(sourceUrl);
        reject(new Error("Image has no dimensions."));
        return;
      }
      const scale = Math.min(1, 1280 / longestSide);
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
      canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
      const context = canvas.getContext("2d");
      if (!context) {
        URL.revokeObjectURL(sourceUrl);
        reject(new Error("Canvas is unavailable."));
        return;
      }
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      canvas.toBlob((blob) => {
        URL.revokeObjectURL(sourceUrl);
        if (!blob) {
          reject(new Error("Image compression failed."));
          return;
        }
        const reader = new FileReader();
        reader.onload = () => {
          if (typeof reader.result !== "string") {
            reject(new Error("Image could not be read."));
            return;
          }
          resolve({
            id: `photo-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
            name: file.name,
            dataUrl: reader.result,
          });
        };
        reader.onerror = () => reject(new Error("Image could not be read."));
        reader.readAsDataURL(blob);
      }, "image/jpeg", 0.78);
    };
    image.onerror = () => {
      URL.revokeObjectURL(sourceUrl);
      reject(new Error("Image could not be opened."));
    };
    image.src = sourceUrl;
  });
}

function ContractorDashboard({
  updates,
  loaded,
  todayDate,
  onBack,
  onReset,
}: {
  updates: SiteUpdate[];
  loaded: boolean;
  todayDate: string;
  onBack: () => void;
  onReset: () => void;
}) {
  const [selectedDate, setSelectedDate] = useState("");
  const [categoryFilter, setCategoryFilter] = useState<CategoryFilter>("all");
  const reportDate = selectedDate || todayDate;
  const report = useMemo(() => reportDate ? getDailyReport(updates, reportDate) : [], [updates, reportDate]);
  const filteredUpdates = useMemo(() => updates.filter((update) => {
    const matchesDate = !selectedDate || update.createdAt.slice(0, 10) === selectedDate;
    const matchesCategory = categoryFilter === "all" || update.categories[categoryFilter].length > 0;
    return matchesDate && matchesCategory;
  }), [categoryFilter, selectedDate, updates]);

  function downloadReport() {
    const dateForReport = reportDate || new Date().toISOString().slice(0, 10);
    const dailyUpdates = updates.filter((update) => update.createdAt.slice(0, 10) === dateForReport);
    const sections = getDailyReport(updates, dateForReport);
    const lines = [
      "KAARYA — DAILY SITE REPORT",
      `Date: ${dateForReport}`,
      `Updates received: ${dailyUpdates.length}`,
      ...sections.flatMap((section) => ["", `${section.label} (${section.items.length})`, ...(section.items.length ? section.items.map((item) => `- ${item}`) : ["- None reported"]) ]),
      "",
      "WORKER UPDATES",
      ...dailyUpdates.map((update) => `- ${update.worker} (${getLanguageLabel(update.language)}): ${update.transcript}`),
    ];
    const blob = new Blob([lines.join("\n")], { type: "text/plain;charset=utf-8" });
    const url = window.URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `kaarya-daily-report-${dateForReport}.txt`;
    link.click();
    window.URL.revokeObjectURL(url);
  }

  function printReport() {
    window.print();
  }

  function clearDate() {
    setSelectedDate("");
  }

  return (
    <div className="contractor-page">
      <div className="page-heading-row no-print">
        <Button type="button" variant="ghost" size="sm" className="back-button" onClick={onBack}>
          <ArrowLeft aria-hidden="true" /> Home
        </Button>
        <div className="report-actions">
          <Button type="button" variant="outline" size="sm" onClick={printReport}>
            <Printer aria-hidden="true" /> Print
          </Button>
          <Button type="button" variant="default" size="sm" onClick={downloadReport} disabled={!reportDate}>
            <Download aria-hidden="true" /> Download report
          </Button>
        </div>
      </div>

      <div className="contractor-heading">
        <div>
          <div className="eyebrow"><span className="eyebrow-rule" /> CONTRACTOR VIEW</div>
          <h1>Site overview</h1>
          <p>Today’s work, requests and issues in one clear view.</p>
        </div>
        <div className="heading-date"><CalendarDays aria-hidden="true" /><span>{todayDate ? formatLongDate(todayDate) : "Site log"}</span></div>
      </div>

      <section className="metrics-grid" aria-label="Site update totals">
        <MetricTile label="Updates received" value={loaded ? updates.length : "—"} icon="updates" />
        <MetricTile label="Completed work" value={loaded ? getCategoryCount(updates, "completed") : "—"} icon="completed" />
        <MetricTile label="Pending tasks" value={loaded ? getCategoryCount(updates, "pending") : "—"} icon="pending" />
        <MetricTile label="Material requests" value={loaded ? getCategoryCount(updates, "materials") : "—"} icon="materials" />
        <MetricTile label="Site issues" value={loaded ? getCategoryCount(updates, "issues") : "—"} icon="issues" />
      </section>

      <section className="report-section" aria-labelledby="report-title">
        <div className="report-section-heading">
          <div>
            <div className="eyebrow"><span className="eyebrow-rule" /> DAILY SUMMARY</div>
            <h2 id="report-title">Daily report</h2>
          </div>
          <span className="report-date-label">{reportDate ? formatLongDate(reportDate) : "Loading report date…"}</span>
        </div>
        {!loaded ? (
          <p className="empty-state">Preparing the daily report…</p>
        ) : (
          <div className="report-categories">
            {UPDATE_CATEGORIES.map((category) => {
              const section = report.find((item) => item.category === category);
              return (
                <div className={`report-category report-${category}`} key={category}>
                  <span className="report-category-icon"><CategoryIcon category={category} /></span>
                  <div className="report-category-body">
                    <div className="report-category-heading"><h3>{CATEGORY_LABELS[category]}</h3><span>{section?.items.length ?? 0}</span></div>
                    {section?.items.length ? (
                      <ul>{section.items.map((item, index) => <li key={`${category}-${index}`}>{item}</li>)}</ul>
                    ) : (
                      <p className="report-empty">Nothing reported</p>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      <section className="work-log-section" aria-labelledby="work-log-title">
        <div className="work-log-heading">
          <div>
            <div className="eyebrow"><span className="eyebrow-rule" /> CHRONOLOGICAL LOG</div>
            <h2 id="work-log-title">Worker updates</h2>
          </div>
          <Button type="button" variant="outline" size="sm" className="reset-button no-print" onClick={onReset}>
            <RotateCcw aria-hidden="true" /> Reset demo data
          </Button>
        </div>

        <div className="filter-row no-print">
          <label className="filter-control">
            <span><CalendarDays aria-hidden="true" /> Date</span>
            <input type="date" value={selectedDate} onChange={(event) => setSelectedDate(event.target.value)} aria-label="Filter updates by date" />
          </label>
          {selectedDate && <Button type="button" variant="ghost" size="sm" onClick={clearDate}>All dates</Button>}
          <label className="filter-control">
            <span><ClipboardList aria-hidden="true" /> Category</span>
            <select
              value={categoryFilter}
              onChange={(event) => {
                const next = UPDATE_CATEGORIES.find((category) => category === event.target.value);
                setCategoryFilter(next ?? "all");
              }}
              aria-label="Filter updates by category"
            >
              <option value="all">All categories</option>
              {UPDATE_CATEGORIES.map((category) => <option value={category} key={category}>{CATEGORY_LABELS[category]}</option>)}
            </select>
          </label>
          <span className="filter-result-count">{loaded ? filteredUpdates.length : "—"} updates</span>
        </div>

        {!loaded ? (
          <p className="empty-state">Loading worker updates…</p>
        ) : filteredUpdates.length === 0 ? (
          <div className="empty-state empty-state-rich"><FileText aria-hidden="true" /><p>No updates match these filters.</p></div>
        ) : (
          <div className="update-list">
            {filteredUpdates.map((update) => <UpdateCard key={update.id} update={update} />)}
          </div>
        )}
      </section>
    </div>
  );
}

function MetricTile({
  label,
  value,
  icon,
}: {
  label: string;
  value: number | string;
  icon: "updates" | UpdateCategory;
}) {
  return (
    <div className={`metric-tile metric-${icon}`}>
      <span className="metric-icon"><MetricIcon icon={icon} /></span>
      <span className="metric-value">{value}</span>
      <span className="metric-label">{label}</span>
    </div>
  );
}

function MetricIcon({ icon }: { icon: "updates" | UpdateCategory }) {
  if (icon === "updates") return <ClipboardList aria-hidden="true" />;
  return <CategoryIcon category={icon} />;
}

function CategoryIcon({ category }: { category: UpdateCategory }) {
  if (category === "completed") return <CircleCheckBig aria-hidden="true" />;
  if (category === "materials") return <Package aria-hidden="true" />;
  if (category === "pending") return <Clock3 aria-hidden="true" />;
  return <TriangleAlert aria-hidden="true" />;
}

function UpdateCard({ update, compact = false }: { update: SiteUpdate; compact?: boolean }) {
  return (
    <article className={`update-card${compact ? " update-card-compact" : ""}`}>
      <div className="update-card-top">
        <div className="update-author">
          <span className="worker-avatar" aria-hidden="true">{update.worker.trim().charAt(0).toLocaleUpperCase()}</span>
          <div><h3>{update.worker}</h3><span>{getLanguageLabel(update.language)}</span></div>
        </div>
        <div className="update-meta">
          {update.isDemo && <span className="demo-tag">DEMO</span>}
          <time dateTime={update.createdAt}>{formatTime(update.createdAt)}</time>
        </div>
      </div>
      <p className="original-transcript">“{update.transcript}”</p>
      {update.photos.length > 0 && (
        <div className="update-photo-gallery" aria-label={`${update.photos.length} site photos`}>
          {update.photos.map((photo) => (
            <a href={photo.dataUrl} target="_blank" rel="noreferrer" key={photo.id} aria-label={`Open photo: ${photo.name}`}>
              <img src={photo.dataUrl} alt={photo.name} loading="lazy" />
            </a>
          ))}
        </div>
      )}
      <div className="update-categories">
        {UPDATE_CATEGORIES.map((category) => update.categories[category].length > 0 && (
          <div className={`update-category update-category-${category}`} key={category}>
            <span className="category-label"><CategoryIcon category={category} />{CATEGORY_LABELS[category]}</span>
            <ul>{update.categories[category].map((item, index) => <li key={`${update.id}-${category}-${index}`}>{item}</li>)}</ul>
          </div>
        ))}
      </div>
    </article>
  );
}

function formatTime(value: string) {
  return new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "short" }).format(new Date(value));
}

function formatLongDate(value: string) {
  const [year, month, day] = value.split("-").map(Number);
  if (!year || !month || !day) return value;
  return new Intl.DateTimeFormat("en-IN", { dateStyle: "long", timeZone: "UTC" }).format(new Date(Date.UTC(year, month - 1, day)));
}