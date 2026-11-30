import { useCallback, useEffect, useRef, useState } from "react";

import type { UpdateLanguage } from "./types";

interface Alternative {
  transcript: string;
}
interface Result extends ArrayLike<Alternative> {
  isFinal: boolean;
}
interface ResultEvent {
  results: ArrayLike<Result>;
}
interface Recognition {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((event: ResultEvent) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  onsoundstart: (() => void) | null;
  onspeechstart: (() => void) | null;
  onspeechend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}
type RecognitionCtor = new () => Recognition;

export type SpeechError = "blocked" | "missing" | "busy" | "insecure" | "network" | "stopped";
export type SpeechStatus = "idle" | "requesting" | "listening";
type LevelListener = (level: number) => void;

export function speechRecognitionCtor(): RecognitionCtor | undefined {
  if (typeof window === "undefined") return undefined;
  const w = window as unknown as {
    SpeechRecognition?: RecognitionCtor;
    webkitSpeechRecognition?: RecognitionCtor;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition;
}

/**
 * Phones route SpeechRecognition and getUserMedia to the same microphone; holding both
 * open can make recognition fail with "audio-capture". On phones the level is driven by
 * speech events instead of a live analyser.
 */
function isPhone() {
  const data = (navigator as Navigator & { userAgentData?: { mobile?: boolean } }).userAgentData;
  return data?.mobile ?? /Android|iPhone|iPad|iPod/iu.test(navigator.userAgent);
}

const TERMINATOR: Record<UpdateLanguage, string> = { "kn-IN": ".", "hi-IN": "।", "en-IN": "." };

/** Appends a spoken phrase as its own sentence, so the sorter sees where it ended. */
function appendSentence(text: string, phrase: string, language: UpdateLanguage) {
  const clean = phrase.trim();
  if (!clean) return text;
  const head = text.trim();
  const closedHead = head && !/[.!?।॥,;:]$/u.test(head) ? `${head}${TERMINATOR[language]}` : head;
  const sentence = /[.!?।॥]$/u.test(clean) ? clean : `${clean}${TERMINATOR[language]}`;
  return closedHead ? `${closedHead} ${sentence}` : sentence;
}

function mediaError(error: unknown): SpeechError {
  const name = error instanceof DOMException ? error.name : "";
  if (name === "SecurityError") return "insecure";
  if (name === "NotAllowedError" || name === "PermissionDeniedError") return "blocked";
  if (
    name === "NotFoundError" ||
    name === "DevicesNotFoundError" ||
    name === "OverconstrainedError"
  )
    return "missing";
  if (name === "NotReadableError" || name === "TrackStartError" || name === "AbortError")
    return "busy";
  return "stopped";
}

export function useSpeechCapture(language: UpdateLanguage, onTranscript: (text: string) => void) {
  const [supported, setSupported] = useState<boolean | null>(null);
  const [status, setStatus] = useState<SpeechStatus>("idle");
  const [error, setError] = useState<SpeechError | null>(null);
  const [interim, setInterim] = useState("");

  const wantRef = useRef(false);
  const sessionRef = useRef(0);
  const recognitionRef = useRef<Recognition | null>(null);
  const baseRef = useRef("");
  const finalsRef = useRef<string[]>([]);
  const interimRef = useRef("");
  const restartsRef = useRef<number[]>([]);
  const onTranscriptRef = useRef(onTranscript);
  onTranscriptRef.current = onTranscript;

  const levelRef = useRef(0);
  const targetRef = useRef(0);
  const listenersRef = useRef(new Set<LevelListener>());
  const meterRef = useRef<{
    raf: number;
    stream?: MediaStream;
    context?: AudioContext;
    analyser?: AnalyserNode;
  } | null>(null);

  useEffect(() => {
    setSupported(Boolean(speechRecognitionCtor()));
  }, []);

  const text = useCallback(() => {
    let combined = baseRef.current;
    for (const phrase of finalsRef.current) combined = appendSentence(combined, phrase, language);
    return combined;
  }, [language]);

  const emitLevel = (level: number) => {
    levelRef.current = level;
    for (const listener of listenersRef.current) listener(level);
  };

  const stopMeter = useCallback(() => {
    const meter = meterRef.current;
    meterRef.current = null;
    if (!meter) return;
    cancelAnimationFrame(meter.raf);
    meter.stream?.getTracks().forEach((track) => track.stop());
    void meter.context?.close().catch(() => {});
    targetRef.current = 0;
    emitLevel(0);
  }, []);

  const startMeter = useCallback((stream?: MediaStream) => {
    const meter: NonNullable<typeof meterRef.current> = { raf: 0 };
    if (stream) {
      const AudioCtx =
        window.AudioContext ??
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        const context = new AudioCtx();
        const analyser = context.createAnalyser();
        analyser.fftSize = 512;
        context.createMediaStreamSource(stream).connect(analyser);
        Object.assign(meter, { stream, context, analyser });
      } else {
        stream.getTracks().forEach((track) => track.stop());
      }
    }
    const samples = new Uint8Array(512);
    const tick = () => {
      let measured: number;
      if (meter.analyser) {
        meter.analyser.getByteTimeDomainData(samples);
        let sum = 0;
        for (const sample of samples) sum += ((sample - 128) / 128) ** 2;
        measured = Math.min(1, Math.sqrt(sum / samples.length) * 5);
      } else {
        targetRef.current *= 0.94;
        measured = targetRef.current;
      }
      emitLevel(levelRef.current * 0.65 + measured * 0.35);
      meter.raf = requestAnimationFrame(tick);
    };
    meter.raf = requestAnimationFrame(tick);
    meterRef.current = meter;
  }, []);

  const begin = useCallback(() => {
    const Ctor = speechRecognitionCtor();
    if (!Ctor) return;
    const mine = ++sessionRef.current;
    const recognition = new Ctor();
    recognition.lang = language;
    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.maxAlternatives = 1;
    finalsRef.current = [];

    recognition.onresult = (event) => {
      if (sessionRef.current !== mine) return;
      const finals: string[] = [];
      const pending: string[] = [];
      for (let index = 0; index < event.results.length; index += 1) {
        const result = event.results[index];
        const said = result?.[0]?.transcript.trim();
        if (!result || !said) continue;
        if (!result.isFinal) {
          pending.push(said);
          continue;
        }
        // Android Chrome re-sends the phrase so far as each new final result.
        const previous = finals[finals.length - 1]?.toLowerCase();
        const current = said.toLowerCase();
        if (previous && current.startsWith(previous)) finals[finals.length - 1] = said;
        else if (previous?.startsWith(current)) continue;
        else finals.push(said);
      }
      finalsRef.current = finals;
      interimRef.current = pending.join(" ");
      setInterim(interimRef.current);
      targetRef.current = 1;
      onTranscriptRef.current(text());
    };

    recognition.onerror = ({ error: code }) => {
      if (sessionRef.current !== mine) return;
      if (code === "no-speech" || code === "aborted") return; // onend restarts or settles
      wantRef.current = false;
      setError(
        code === "not-allowed" || code === "service-not-allowed"
          ? "blocked"
          : code === "audio-capture"
            ? "missing"
            : code === "network"
              ? "network"
              : "stopped",
      );
    };

    recognition.onsoundstart = () => {
      if (sessionRef.current === mine) targetRef.current = Math.max(targetRef.current, 0.5);
    };
    recognition.onspeechstart = recognition.onsoundstart;

    recognition.onend = () => {
      if (sessionRef.current !== mine) return;
      baseRef.current = text();
      finalsRef.current = [];
      interimRef.current = "";
      setInterim("");
      recognitionRef.current = null;
      if (wantRef.current) {
        // Chrome ends continuous recognition after a pause; carry on unless it keeps failing.
        const now = Date.now();
        restartsRef.current = [...restartsRef.current.filter((at) => now - at < 10_000), now];
        if (restartsRef.current.length <= 4) {
          try {
            begin();
            return;
          } catch {
            // fall through to stopping
          }
        }
        setError("stopped");
      }
      wantRef.current = false;
      stopMeter();
      setStatus("idle");
    };

    recognitionRef.current = recognition;
    recognition.start();
  }, [language, stopMeter, text]);

  const start = useCallback(
    async (currentText: string) => {
      if (status !== "idle") return;
      if (!speechRecognitionCtor()) {
        setSupported(false);
        return;
      }
      setError(null);
      if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) {
        setError("insecure");
        return;
      }
      setStatus("requesting");
      let stream: MediaStream | undefined;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          audio: { echoCancellation: true, noiseSuppression: true },
        });
      } catch (cause) {
        setStatus("idle");
        setError(mediaError(cause));
        return;
      }
      if (isPhone()) {
        stream.getTracks().forEach((track) => track.stop());
        stream = undefined;
      }
      baseRef.current = currentText.trim();
      finalsRef.current = [];
      restartsRef.current = [];
      wantRef.current = true;
      try {
        startMeter(stream);
        begin();
        setStatus("listening");
      } catch {
        wantRef.current = false;
        stopMeter();
        setStatus("idle");
        setError("stopped");
      }
    },
    [begin, startMeter, status, stopMeter],
  );

  /** Stop listening; words still being finalised arrive and are kept. */
  const stop = useCallback(() => {
    wantRef.current = false;
    if (recognitionRef.current) recognitionRef.current.stop();
    else {
      stopMeter();
      setStatus("idle");
    }
  }, [stopMeter]);

  /** Stop at once and return everything heard, unfinished words included. Used on send. */
  const finish = useCallback(() => {
    wantRef.current = false;
    let combined = text();
    if (interimRef.current) combined = appendSentence(combined, interimRef.current, language);
    sessionRef.current += 1; // late events from the old session are ignored
    recognitionRef.current?.abort();
    recognitionRef.current = null;
    baseRef.current = combined;
    finalsRef.current = [];
    interimRef.current = "";
    setInterim("");
    stopMeter();
    setStatus("idle");
    return combined;
  }, [language, stopMeter, text]);

  const subscribeLevel = useCallback((listener: LevelListener) => {
    listenersRef.current.add(listener);
    return () => {
      listenersRef.current.delete(listener);
    };
  }, []);

  useEffect(
    () => () => {
      sessionRef.current += 1;
      wantRef.current = false;
      recognitionRef.current?.abort();
      stopMeter();
    },
    [stopMeter],
  );

  return {
    supported,
    status,
    error,
    interim,
    start,
    stop,
    finish,
    subscribeLevel,
    clearError: () => setError(null),
  };
}
