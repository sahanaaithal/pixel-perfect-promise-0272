import { LayoutGroup, motion, useReducedMotion, type PanInfo } from "motion/react";
import { useEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent } from "react";

import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  CATEGORY_NAMES,
  EXAMPLES,
  STATUS_NAMES,
  readbackScript,
  t,
  type StringKey,
} from "@/lib/i18n";
import {
  LANGUAGE_TAG,
  MAX_UPDATE_PHOTOS,
  analyzeTranscript,
  applyOverrides,
  getPhotoCapacity,
  materialLabel,
  overrideKey,
  unitLabel,
  formatQuantity,
  type ItemOverride,
  type ItemStatus,
  type UpdateCategory,
  type UpdateLanguage,
} from "@/lib/kaarya";
import { preparePhotos, type PreparedPhoto } from "@/lib/photos";
import { readAloud, readbackAvailable } from "@/lib/readback";
import { useSpeechCapture, type SpeechError } from "@/lib/speech";
import { isPending, useSiteLog, useSync } from "@/lib/sync";

import { CategoryMark, Stamp } from "./ink";
import { ink, VoiceTrace, type InkColor } from "./ink-layer";
import { Press, Tilt } from "./physics";
import { LanguageStamps } from "./shell";
import { Thumbprint } from "./thumb";

const ERROR_KEYS: Record<SpeechError, StringKey> = {
  blocked: "micBlocked",
  missing: "micMissing",
  busy: "micBusy",
  insecure: "micInsecure",
  network: "speechNetwork",
  stopped: "speechStopped",
};

type Destination = UpdateCategory | null | "discard";

interface Slip {
  index: number;
  text: string;
  category: UpdateCategory | null;
  urgent: boolean;
  quantity?: string;
}

function clock(iso: string) {
  return new Intl.DateTimeFormat("en-IN", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(new Date(iso));
}

export function WorkerDesk({
  name,
  onNameChange,
  language,
  onLanguageChange,
}: {
  name: string;
  onNameChange: (name: string) => void;
  language: UpdateLanguage;
  onLanguageChange: (language: UpdateLanguage) => void;
}) {
  const lang = LANGUAGE_TAG[language];
  const { queueUpdate, photoUrl } = useSync();
  const log = useSiteLog();

  const [text, setText] = useState("");
  const [overrides, setOverrides] = useState<ItemOverride[]>([]);
  const [photos, setPhotos] = useState<Array<PreparedPhoto & { url: string }>>([]);
  const [photoNote, setPhotoNote] = useState("");
  const [busyPhotos, setBusyPhotos] = useState(false);
  const [sendState, setSendState] = useState<"idle" | "sending" | "sent" | "queued" | "failed">(
    "idle",
  );
  const [sentAt, setSentAt] = useState("");
  const [speaking, setSpeaking] = useState(false);
  const [voiceNote, setVoiceNote] = useState("");
  const [seconds, setSeconds] = useState(0);
  const [editingName, setEditingName] = useState(false);
  const stopSpeaking = useRef<(() => void) | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);

  const speech = useSpeechCapture(language, (next) => {
    setText(next);
    setSendState("idle");
  });
  const listening = speech.status === "listening";

  useEffect(() => {
    if (!listening) {
      setSeconds(0);
      return;
    }
    const timer = window.setInterval(() => setSeconds((value) => value + 1), 1000);
    return () => window.clearInterval(timer);
  }, [listening]);

  useEffect(
    () => () => {
      stopSpeaking.current?.();
    },
    [],
  );

  const slips = useMemo<Slip[]>(
    () =>
      applyOverrides(analyzeTranscript(text, language), overrides).map(({ segment }, index) => {
        const material = segment.category === "materials" ? segment.material : undefined;
        const label = material ? materialLabel(material.key, language) : null;
        return {
          index,
          text: segment.text,
          category: segment.category,
          urgent: segment.urgent,
          ...(material?.qty !== undefined && label
            ? {
                quantity: `${label} × ${formatQuantity(material.qty)} ${unitLabel(material.unit, language)}`,
              }
            : {}),
        };
      }),
    [text, language, overrides],
  );

  // Each newly understood phrase sends a few ink motes from the words into its box.
  const seenSlips = useRef(new Map<number, UpdateCategory | null>());
  useEffect(() => {
    const seen = seenSlips.current;
    const fresh = slips.filter((slip) => seen.get(slip.index) !== slip.category);
    seen.clear();
    for (const slip of slips) seen.set(slip.index, slip.category);
    if (fresh.length === 0 || fresh.length > 6) return;
    const frame = requestAnimationFrame(() => {
      const source = document.getElementById("said");
      for (const slip of fresh) {
        const target = document.querySelector(`[data-slip="${slip.index}"]`);
        if (source && target) ink.carry(source, target, SLIP_INK[slip.category ?? "none"]);
      }
    });
    return () => cancelAnimationFrame(frame);
  }, [slips]);

  useEffect(() => {
    if (sendState !== "sent" && sendState !== "queued") return;
    const timer = window.setTimeout(
      () => ink.splashOn(document.querySelector(".sent-sheet .stamp"), "violet", 18),
      180,
    );
    return () => window.clearTimeout(timer);
  }, [sendState]);

  function fileAs(slipText: string, destination: Destination) {
    setOverrides((current) => [
      ...current.filter((override) => overrideKey(override.text) !== overrideKey(slipText)),
      { text: slipText, category: destination },
    ]);
  }

  function toggleListening() {
    if (listening) {
      speech.stop();
      return;
    }
    if (speech.status !== "idle") return;
    setSendState("idle");
    void speech.start(text);
  }

  async function addPhotos(event: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(event.currentTarget.files ?? []);
    event.currentTarget.value = "";
    if (files.length === 0) return;
    const capacity = getPhotoCapacity(photos.length, files.length);
    if (capacity.allowedCount === 0) {
      setPhotoNote(t("photoLimit", language, { n: MAX_UPDATE_PHOTOS }));
      return;
    }
    setBusyPhotos(true);
    const { photos: ready, failed } = await preparePhotos(files.slice(0, capacity.allowedCount));
    setBusyPhotos(false);
    setPhotos((current) => [
      ...current,
      ...ready.map((photo) => ({ ...photo, url: URL.createObjectURL(photo.blob) })),
    ]);
    const notes = [];
    if (capacity.rejectedCount > 0) notes.push(t("photoLimit", language, { n: MAX_UPDATE_PHOTOS }));
    if (failed > 0) notes.push(t("photoFailed", language, { n: failed }));
    setPhotoNote(notes.join(" "));
    setSendState("idle");
  }

  function removePhoto(id: string) {
    setPhotos((current) => {
      const gone = current.find((photo) => photo.id === id);
      if (gone) URL.revokeObjectURL(gone.url);
      return current.filter((photo) => photo.id !== id);
    });
    setPhotoNote("");
  }

  async function hear() {
    setVoiceNote("");
    if (speaking) {
      stopSpeaking.current?.();
      return;
    }
    setSpeaking(true);
    const stop = await readAloud(readbackScript(slips, language), language, () => {
      setSpeaking(false);
      stopSpeaking.current = null;
    });
    if (!stop) {
      setSpeaking(false);
      setVoiceNote(t("noVoice", language));
      return;
    }
    stopSpeaking.current = stop;
  }

  async function send() {
    const finalText = speech.status === "idle" ? text : speech.finish();
    if (!finalText.trim() || sendState === "sending") return;
    stopSpeaking.current?.();
    postSlips();
    setSendState("sending");
    const result = await queueUpdate({
      transcript: finalText,
      language,
      worker: name,
      overrides,
      photos: photos.map(({ url: _url, ...photo }) => photo),
    });
    if (result === "failed") {
      setSendState("failed");
      return;
    }
    for (const photo of photos) URL.revokeObjectURL(photo.url);
    setText("");
    setOverrides([]);
    setPhotos([]);
    setPhotoNote("");
    setSentAt(new Date().toISOString());
    setSendState(result);
  }

  const mine = useMemo(
    () =>
      log.updates
        .filter((update) => update.worker.trim().toLowerCase() === name.trim().toLowerCase())
        .slice(0, 6),
    [log.updates, name],
  );

  if (!name || editingName) {
    return (
      <NameForm
        language={language}
        onLanguageChange={onLanguageChange}
        initial={name}
        onSave={(value) => {
          onNameChange(value);
          setEditingName(false);
        }}
      />
    );
  }

  const thumbHint =
    speech.status === "requesting"
      ? t("waitingPermission", language)
      : listening
        ? t("pressToStop", language)
        : t("pressThumb", language);
  const error =
    speech.supported === false
      ? t("noSpeech", language)
      : speech.error
        ? t(ERROR_KEYS[speech.error], language)
        : "";

  return (
    <div className="desk" lang={lang}>
      <div className="desk-voice">
        <div className="idcard kraft">
          <Thumbprint name={name} size={46} title={`${name} thumbprint`} />
          <div>
            <div className="idcard-greet">
              {t("greeting", language, { name: "" }).replace(/,\s*$/u, "")}
            </div>
            <div className="idcard-name" lang="en">
              {name}
            </div>
          </div>
          <button type="button" className="text-button" onClick={() => setEditingName(true)}>
            {t("changeName", language)}
          </button>
        </div>

        <LanguageStamps
          value={language}
          onChange={onLanguageChange}
          disabled={speech.status !== "idle"}
          legend={t("speakIn", language)}
        />

        <h1 className="chalk-heading desk-question">{t("question", language)}</h1>

        <div className="thumbpad kraft">
          <Tilt max={3} lift={1.01}>
            <motion.button
              type="button"
              className="thumb-button"
              data-state={listening ? "listening" : speech.status}
              aria-pressed={listening}
              aria-label={thumbHint}
              disabled={speech.supported === false || speech.status === "requesting"}
              onClick={toggleListening}
              whileTap={{ scale: 0.93 }}
              transition={{ type: "spring", stiffness: 500, damping: 18 }}
            >
              <span className="thumb-ring" aria-hidden="true" />
              <span className="thumb-ring" aria-hidden="true" />
              <Thumbprint
                name={name}
                size={150}
                ink={listening ? "var(--violet)" : "#6c5a8e"}
                {...(listening ? { subscribeLevel: speech.subscribeLevel } : {})}
              />
            </motion.button>
          </Tilt>
          <VoiceTrace subscribeLevel={speech.subscribeLevel} active={listening} />
          <div className="thumb-label">{thumbHint}</div>
          <div className="thumb-status" role="status" aria-live="polite">
            {listening ? (
              <>
                <span className="thumb-timer">
                  {String(Math.floor(seconds / 60)).padStart(2, "0")}:
                  {String(seconds % 60).padStart(2, "0")}
                </span>
                <span>{t("listening", language)}</span>
              </>
            ) : null}
          </div>
          {error ? <p className="red-note">{error}</p> : null}
        </div>

        <div className="slipbox ruled">
          <div className="slipbox-head">
            <label htmlFor="said">{t("yourWords", language)}</label>
            <div className="slipbox-tools">
              {!listening && !text ? (
                <button
                  type="button"
                  className="text-button"
                  onClick={() => setText(EXAMPLES[language])}
                >
                  {t("example", language)}
                </button>
              ) : null}
              {!listening && text ? (
                <button
                  type="button"
                  className="text-button"
                  onClick={() => {
                    setText("");
                    setOverrides([]);
                  }}
                >
                  {t("clear", language)}
                </button>
              ) : null}
            </div>
          </div>
          {listening ? (
            <div className="said-live" id="said" aria-live="polite">
              <LiveWords text={text} />
              {speech.interim ? <span className="said-pencil"> {speech.interim}</span> : null}
              <span className="caret" aria-hidden="true" />
            </div>
          ) : (
            <textarea
              id="said"
              className="said-area"
              value={text}
              placeholder={t("placeholder", language)}
              onChange={(event) => {
                setText(event.target.value);
                setSendState("idle");
              }}
              rows={5}
            />
          )}
        </div>
      </div>

      <div className="desk-rack">
        <SortingRack
          slips={slips}
          interim={listening ? speech.interim : ""}
          language={language}
          onFile={fileAs}
        />

        <div>
          <div className="prints">
            {photos.map((photo, index) => (
              <motion.figure
                key={photo.id}
                className="print"
                style={{ rotate: index % 2 ? 2.5 : -2 }}
                initial={{ y: -20, opacity: 0 }}
                animate={{ y: 0, opacity: 1 }}
                whileHover={{ rotate: 0, y: -4, scale: 1.04 }}
              >
                <span className="tape" />
                <img src={photo.url} alt={photo.name} />
                <button
                  type="button"
                  className="print-remove"
                  onClick={() => removePhoto(photo.id)}
                  aria-label={t("removePhoto", language)}
                >
                  ×
                </button>
              </motion.figure>
            ))}
            {photos.length < MAX_UPDATE_PHOTOS ? (
              <button
                type="button"
                className="print-add"
                onClick={() => fileInput.current?.click()}
                disabled={busyPhotos}
              >
                <svg width="30" height="26" viewBox="0 0 30 26" aria-hidden="true">
                  <path
                    d="M3 7h6l2.5-4h7L21 7h6v16H3z"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinejoin="round"
                  />
                  <circle
                    cx="15"
                    cy="15"
                    r="4.5"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                  />
                </svg>
                {busyPhotos ? "…" : t("addPhoto", language)}
                <span lang="en">
                  {photos.length}/{MAX_UPDATE_PHOTOS}
                </span>
              </button>
            ) : null}
            <input
              ref={fileInput}
              type="file"
              accept="image/*"
              multiple
              hidden
              onChange={addPhotos}
            />
          </div>
          {photoNote ? <p className="chalk-note">{photoNote}</p> : null}
        </div>

        <div className="actions">
          {readbackAvailable() ? (
            <Press
              type="button"
              className="hear-button"
              onClick={hear}
              disabled={slips.length === 0}
              aria-pressed={speaking}
            >
              <svg width="22" height="22" viewBox="0 0 22 22" aria-hidden="true">
                <path d="M3 8.5h3.5L11 4.5v13l-4.5-4H3z" fill="currentColor" />
                <path
                  d="M14 8a4 4 0 0 1 0 6M16.5 5.5a7.5 7.5 0 0 1 0 11"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  fill="none"
                  strokeLinecap="round"
                />
              </svg>
              {speaking ? t("stopHearing", language) : t("hearIt", language)}
            </Press>
          ) : null}
          <Press
            type="button"
            className="send-stamp"
            onClick={send}
            disabled={!text.trim() || sendState === "sending" || busyPhotos}
          >
            <span className="send-stamp-handle" aria-hidden="true" />
            <span className="send-stamp-neck" aria-hidden="true" />
            <span className="send-stamp-base">
              {sendState === "sending" ? t("sending", language) : t("send", language)}
            </span>
          </Press>
        </div>
        {voiceNote ? <p className="chalk-note">{voiceNote}</p> : null}

        {sendState === "sent" || sendState === "queued" ? (
          <div className="sent-sheet paper" role="status">
            <Stamp tone={sendState === "sent" ? "violet" : "carbon"} fresh detail={clock(sentAt)}>
              {t("sentStamp", language)}
            </Stamp>
            <p>{sendState === "sent" ? t("sentNote", language) : t("queuedNote", language)}</p>
          </div>
        ) : null}
        {sendState === "failed" ? (
          <p className="red-note paper">{t("speechStopped", language)}</p>
        ) : null}

        <section className="history ruled" aria-labelledby="history-title">
          <h2 id="history-title">{t("earlier", language)}</h2>
          {mine.length === 0 ? <p className="empty-leaf">{t("noneYet", language)}</p> : null}
          {mine.map((update) => {
            const status = mostAdvanced(update.items.map((item) => item.status));
            return (
              <div className="history-line" key={update.id}>
                <time dateTime={update.createdAt}>{clock(update.createdAt)}</time>
                <p lang={LANGUAGE_TAG[update.language]}>{update.transcript}</p>
                {isPending(update) ? (
                  <span className="entry-pending">
                    {t("waiting", language, { n: 1 }).replace(/^1\s*/u, "")}
                  </span>
                ) : status ? (
                  <Stamp tone={status === "ordered" ? "violet" : "green"}>
                    {STATUS_NAMES[status][language]}
                  </Stamp>
                ) : null}
              </div>
            );
          })}
        </section>
      </div>
    </div>
  );
}

/** The worker's words written onto the paper as they arrive, one word at a time. */
function LiveWords({ text }: { text: string }) {
  const words = text.split(/\s+/u).filter(Boolean);
  return (
    <>
      {words.map((word, index) => (
        <span key={index} className="live-word">
          {word}{" "}
        </span>
      ))}
    </>
  );
}

/**
 * Sending posts the slips: copies of each sorted slip lift out of the rack and fly in an
 * arc to the register tab, which takes them with a small ink splash.
 */
function postSlips() {
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const target =
    document.querySelector('.view-tab[href*="register"]') ?? document.querySelector(".brand");
  const slips = Array.from(
    document.querySelectorAll<HTMLElement>(".rack .slip:not(.slip--pencil)"),
  );
  if (!target || slips.length === 0) return;
  const goal = target.getBoundingClientRect();
  let last = 0;
  slips.slice(0, 10).forEach((slip, index) => {
    const from = slip.getBoundingClientRect();
    const clone = slip.cloneNode(true) as HTMLElement;
    clone.removeAttribute("id");
    clone.setAttribute("aria-hidden", "true");
    Object.assign(clone.style, {
      position: "fixed",
      left: `${from.left}px`,
      top: `${from.top}px`,
      width: `${from.width}px`,
      margin: "0",
      zIndex: "70",
      pointerEvents: "none",
      transform: "none",
    });
    document.body.append(clone);
    const dx = goal.left + goal.width / 2 - (from.left + from.width / 2);
    const dy = goal.top + goal.height / 2 - (from.top + from.height / 2);
    const turn = index % 2 ? 1 : -1;
    const duration = 950 + index * 40;
    const delay = index * 85;
    last = Math.max(last, duration + delay);
    clone
      .animate(
        [
          { transform: "translate(0, 0) rotate(0deg) scale(1)", opacity: 1 },
          {
            transform: `translate(${dx * 0.35}px, ${dy * 0.35 - 70}px) rotate(${turn * 8}deg) scale(0.85)`,
            opacity: 1,
            offset: 0.45,
          },
          {
            transform: `translate(${dx}px, ${dy}px) rotate(${turn * 22}deg) scale(0.12)`,
            opacity: 0,
          },
        ],
        { duration, delay, easing: "cubic-bezier(0.45, 0, 0.25, 1)", fill: "forwards" },
      )
      .finished.then(
        () => clone.remove(),
        () => clone.remove(),
      );
  });
  window.setTimeout(() => {
    ink.splashOn(target, "violet", 12);
    target.animate(
      [
        { transform: "scale(1)" },
        { transform: "scale(1.1) rotate(-2deg)" },
        { transform: "scale(1)" },
      ],
      { duration: 420, easing: "cubic-bezier(0.3, 1.6, 0.5, 1)" },
    );
  }, last - 120);
}

function mostAdvanced(statuses: ItemStatus[]): Exclude<ItemStatus, "open"> | null {
  for (const status of ["resolved", "delivered", "done", "ordered"] as const) {
    if (statuses.includes(status)) return status;
  }
  return null;
}

function NameForm({
  language,
  onLanguageChange,
  initial,
  onSave,
}: {
  language: UpdateLanguage;
  onLanguageChange: (language: UpdateLanguage) => void;
  initial: string;
  onSave: (name: string) => void;
}) {
  const [value, setValue] = useState(initial);
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (value.trim()) onSave(value.trim().slice(0, 60));
  }
  return (
    <div className="desk" lang={LANGUAGE_TAG[language]}>
      <div className="desk-voice">
        <LanguageStamps
          value={language}
          onChange={onLanguageChange}
          legend={t("speakIn", language)}
        />
        <form className="name-form kraft" onSubmit={submit}>
          <h2>{t("askName", language)}</h2>
          <p>{t("askNameHint", language)}</p>
          <label className="visually-hidden" htmlFor="worker-name">
            {t("namePlaceholder", language)}
          </label>
          <input
            id="worker-name"
            value={value}
            onChange={(event) => setValue(event.target.value)}
            placeholder={t("namePlaceholder", language)}
            autoComplete="name"
            autoFocus
          />
          <button className="solid-button" type="submit" disabled={!value.trim()}>
            {t("saveName", language)}
          </button>
        </form>
      </div>
      <div className="desk-rack">
        <div className="thumbpad kraft">
          <Thumbprint name={value || "Kaarya"} size={150} title="Your thumbprint" />
        </div>
      </div>
    </div>
  );
}

const SLIP_INK: Record<UpdateCategory | "none", InkColor> = {
  completed: "green",
  materials: "carbon",
  pending: "graphite",
  issues: "red",
  none: "graphite",
};

const RACK_ORDER: UpdateCategory[] = ["completed", "materials", "pending", "issues"];

function SortingRack({
  slips,
  interim,
  language,
  onFile,
}: {
  slips: Slip[];
  interim: string;
  language: UpdateLanguage;
  onFile: (text: string, destination: Destination) => void;
}) {
  const [over, setOver] = useState<string | null>(null);
  const [openSlip, setOpenSlip] = useState<number | null>(null);
  const dragged = useRef(false);
  const reduce = useReducedMotion();

  const cubbyAt = (info: PanInfo) => {
    const x = info.point.x - window.scrollX;
    const y = info.point.y - window.scrollY;
    for (const node of document.elementsFromPoint(x, y)) {
      if (node instanceof HTMLElement && node.dataset["cubby"]) return node.dataset["cubby"];
    }
    return null;
  };

  const renderSlip = (slip: Slip, inTray = false) => (
    <Popover
      key={slip.index}
      open={openSlip === slip.index}
      onOpenChange={(open) => {
        if (open && dragged.current) {
          dragged.current = false;
          return;
        }
        setOpenSlip(open ? slip.index : null);
      }}
    >
      <PopoverTrigger asChild>
        <motion.button
          type="button"
          layoutId={`slip-${slip.index}`}
          data-slip={slip.index}
          className={`slip${inTray ? " slip--tray" : ""}`}
          initial={reduce ? false : { y: -46, opacity: 0, rotate: slip.index % 2 ? 5 : -5 }}
          animate={{ y: 0, opacity: 1, rotate: slip.index % 2 ? 0.8 : -0.9 }}
          transition={{ type: "spring", stiffness: 380, damping: 20 }}
          drag
          dragSnapToOrigin
          dragElastic={0.6}
          whileDrag={{ scale: 1.06, rotate: 3, zIndex: 20 }}
          onDragStart={() => {
            dragged.current = true;
            setOpenSlip(null);
          }}
          onDrag={(_event, info) => setOver(cubbyAt(info))}
          onDragEnd={(_event, info) => {
            const target = cubbyAt(info);
            setOver(null);
            window.setTimeout(() => {
              dragged.current = false;
            }, 50);
            if (!target) return;
            const destination = target === "unsorted" ? null : (target as UpdateCategory);
            if (destination !== slip.category) onFile(slip.text, destination);
          }}
        >
          {slip.text}
          {slip.quantity ? (
            <>
              <br />
              <span className="slip-qty">{slip.quantity}</span>
            </>
          ) : null}
          {slip.urgent ? <span className="slip-urgent">!!</span> : null}
        </motion.button>
      </PopoverTrigger>
      <PopoverContent className="move-menu" align="start">
        <p>{t("moveTo", language)}</p>
        {RACK_ORDER.map((category) => (
          <button
            key={category}
            type="button"
            className="move-option"
            aria-current={slip.category === category}
            onClick={() => {
              onFile(slip.text, category);
              setOpenSlip(null);
            }}
          >
            <CategoryMark category={category} />
            {CATEGORY_NAMES[category][language]}
          </button>
        ))}
        <button
          type="button"
          className="move-option"
          onClick={() => {
            onFile(slip.text, "discard");
            setOpenSlip(null);
          }}
        >
          <CategoryMark category={null} />
          {t("discard", language)}
        </button>
      </PopoverContent>
    </Popover>
  );

  const unsorted = slips.filter((slip) => slip.category === null);

  return (
    <section className="rack" aria-labelledby="rack-title">
      <div className="rack-head">
        <h2 id="rack-title">{t("rackTitle", language)}</h2>
        <p>{slips.length ? t("dragHint", language) : t("rackEmpty", language)}</p>
      </div>
      <LayoutGroup>
        <div className="cubbies">
          {RACK_ORDER.map((category) => {
            const inside = slips.filter((slip) => slip.category === category);
            return (
              <div
                key={category}
                className="cubby"
                data-cubby={category}
                data-over={over === category}
              >
                <span className="cubby-plate">
                  <CategoryMark category={category} size={18} />
                  {CATEGORY_NAMES[category][language]}
                  <span className="cubby-count">{inside.length}</span>
                </span>
                {inside.map((slip) => renderSlip(slip))}
                {inside.length === 0 ? (
                  <span className="cubby-empty" aria-hidden="true">
                    ·
                  </span>
                ) : null}
              </div>
            );
          })}
        </div>
        <div className="tray" data-cubby="unsorted" data-over={over === "unsorted"}>
          <span className="tray-label">
            <CategoryMark category={null} size={18} />
            {CATEGORY_NAMES.unsorted[language]}
          </span>
          {unsorted.map((slip) => renderSlip(slip, true))}
          {interim ? <span className="slip slip--pencil slip--tray">{interim}…</span> : null}
        </div>
      </LayoutGroup>
    </section>
  );
}
