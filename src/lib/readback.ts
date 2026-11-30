import { LANGUAGE_TAG } from "./kaarya";
import type { UpdateLanguage } from "./types";

export function readbackAvailable() {
  return typeof window !== "undefined" && "speechSynthesis" in window;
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
  if (!readbackAvailable()) return null;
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
