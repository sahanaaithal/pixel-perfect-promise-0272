import { spawn } from "node:child_process";

import type { UpdateLanguage } from "@/lib/types";

/**
 * Read-back voice for devices that have no voice installed for the worker's language
 * (desktop Chrome has no Kannada voice, for example). Uses eSpeak NG, an open-source
 * offline synthesiser installed in the Docker image: no API key, no network call.
 */

const VOICES: Record<UpdateLanguage, string> = { "kn-IN": "kn", "hi-IN": "hi", "en-IN": "en-us" };
export const MAX_SPEECH_CHARS = 1500;

let available: Promise<boolean> | undefined;

export function speechSynthesisAvailable() {
  available ??= new Promise((resolve) => {
    try {
      const probe = spawn("espeak-ng", ["--version"], { stdio: "ignore" });
      probe.on("error", () => resolve(false));
      probe.on("close", (code) => resolve(code === 0));
    } catch {
      resolve(false);
    }
  });
  return available;
}

/** WAV audio of `text` in the given language. The text goes in on stdin, never as an argument. */
export function synthesize(text: string, language: UpdateLanguage): Promise<Uint8Array> {
  return new Promise((resolve, reject) => {
    const child = spawn(
      "espeak-ng",
      ["-b", "1", "-v", VOICES[language], "-s", "140", "-p", "45", "--stdout"],
      {
        stdio: ["pipe", "pipe", "ignore"],
      },
    );
    const chunks: Buffer[] = [];
    const timer = setTimeout(() => {
      child.kill("SIGKILL");
      reject(new Error("speech-timeout"));
    }, 15_000);
    child.stdout.on("data", (chunk: Buffer) => chunks.push(chunk));
    child.on("error", (error) => {
      clearTimeout(timer);
      reject(error);
    });
    child.on("close", (code) => {
      clearTimeout(timer);
      if (code === 0 && chunks.length > 0) resolve(new Uint8Array(Buffer.concat(chunks)));
      else reject(new Error(`espeak-ng exited with ${code}`));
    });
    child.stdin.end(text.slice(0, MAX_SPEECH_CHARS), "utf8");
  });
}
