import { LANGUAGE_TAG } from "./kaarya";
import type { UpdateLanguage } from "./types";

/** Read-back always has a route: the device's voice, or the server's voice as a fallback. */
export function readbackAvailable() {
  return typeof window !== "undefined";
}

function deviceSpeechAvailable() {
  return typeof window !== "undefined" && "speechSynthesis" in window;
}

let silenced = false;

/**
 * Chrome can keep speaking an utterance after its page reloads or is left. Every visit
 * starts silent, and speech stops whenever the page is hidden or left.
 */
export function keepSpeechToThisPage() {
  if (silenced || !deviceSpeechAvailable()) return;
  silenced = true;
  const stop = () => window.speechSynthesis.cancel();
  stop();
  window.addEventListener("pagehide", stop);
  window.addEventListener("beforeunload", stop);
}

/**
 * Speaks `text` in the worker's language. Uses an installed device voice when there is
 * one; otherwise asks the Kaarya server, which synthesises the audio with eSpeak NG.
 * Resolves to a stop function, or null when neither route can speak.
 */
export async function readAloud(text: string, language: UpdateLanguage, onEnd: () => void) {
  const voice = await findVoice(language);
  if (voice) return speak(text, voice, onEnd);
  return speakFromServer(text, language, onEnd);
}

async function speakFromServer(text: string, language: UpdateLanguage, onEnd: () => void) {
  try {
    const response = await fetch("/api/speak", {
      method: "POST",
      headers: { "content-type": "application/json", "x-kaarya": "1" },
      body: JSON.stringify({ lang: language, text }),
    });
    if (!response.ok) return null;
    const url = URL.createObjectURL(await response.blob());
    const audio = new Audio(url);
    let finished = false;
    const finish = () => {
      if (finished) return;
      finished = true;
      URL.revokeObjectURL(url);
      onEnd();
    };
    audio.onended = finish;
    audio.onerror = finish;
    await audio.play();
    return () => {
      audio.pause();
      finish();
    };
  } catch {
    return null;
  }
}

function loadVoices(): Promise<SpeechSynthesisVoice[]> {
  const synth = window.speechSynthesis;
  const ready = synth.getVoices();
  if (ready.length > 0) return Promise.resolve(ready);
  // Chrome fills the list asynchronously on first use.
  return new Promise((resolve) => {
    const timer = window.setTimeout(() => resolve(synth.getVoices()), 1500);
    synth.addEventListener(
      "voiceschanged",
      () => {
        window.clearTimeout(timer);
        resolve(synth.getVoices());
      },
      { once: true },
    );
  });
}

/** The best installed voice for the language, or null when the device has none. */
export async function findVoice(language: UpdateLanguage) {
  if (!deviceSpeechAvailable()) return null;
  const voices = await loadVoices();
  const normalized = (voice: SpeechSynthesisVoice) => voice.lang.replace("_", "-").toLowerCase();
  const exact = language.toLowerCase();
  const prefix = LANGUAGE_TAG[language];
  return (
    voices.find((voice) => normalized(voice) === exact) ??
    voices.find(
      (voice) => normalized(voice).startsWith(`${prefix}-`) || normalized(voice) === prefix,
    ) ??
    null
  );
}

export function speak(text: string, voice: SpeechSynthesisVoice, onEnd: () => void) {
  const synth = window.speechSynthesis;
  synth.cancel();
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.voice = voice;
  utterance.lang = voice.lang;
  utterance.rate = 0.95;
  utterance.onend = onEnd;
  utterance.onerror = onEnd;
  synth.speak(utterance);
  return () => {
    synth.cancel();
    onEnd();
  };
}
