import { Link } from "@tanstack/react-router";
import { useEffect, useState, type FormEvent, type ReactNode } from "react";

import { getLanguageLabel, UPDATE_LANGUAGES, type UpdateLanguage } from "@/lib/kaarya";
import { keepSpeechToThisPage } from "@/lib/readback";
import { unlock, useSync } from "@/lib/sync";

import { InkDefs } from "./ink";
import { InkLayer } from "./ink-layer";
import { Press } from "./physics";

export type View = "home" | "worker" | "register";

export function AppShell({ view, children }: { view: View; children: ReactNode }) {
  useEffect(() => keepSpeechToThisPage(), []);
  return (
    <div className="site">
      <InkDefs />
      <InkLayer />
      <header className="masthead">
        <Link to="/" search={{}} className="brand kraft" aria-label="Kaarya home">
          <span className="tape" />
          <span className="brand-kn" lang="kn">
            ಕಾರ್ಯ
          </span>
          <span className="brand-en">kaarya</span>
        </Link>
        <nav className="views" aria-label="Workspace">
          <Link
            to="/"
            search={{ view: "worker" }}
            className="view-tab"
            aria-current={view === "worker" ? "page" : undefined}
            activeProps={{}}
          >
            Worker desk
          </Link>
          <Link
            to="/"
            search={{ view: "register" }}
            className="view-tab"
            aria-current={view === "register" ? "page" : undefined}
            activeProps={{}}
          >
            Site register
          </Link>
        </nav>
        <SyncBadge />
      </header>
      <main className="page">{children}</main>
      <footer className="footnote">
        Speech recognition runs in the browser (Chrome or Edge). The site log is kept on this Kaarya
        server.
      </footer>
    </div>
  );
}

function SyncBadge() {
  const { connection, outbox } = useSync();
  const label =
    connection === "live"
      ? "live"
      : connection === "offline"
        ? "offline"
        : connection === "polling"
          ? "reconnecting"
          : "connecting";
  const waiting = outbox.filter((entry) => !entry.error).length;
  return (
    <p className={`sync sync--${connection}`} role="status">
      <span className="sync-dot" aria-hidden="true" />
      {label}
      {waiting > 0 ? ` · ${waiting} waiting to send` : ""}
    </p>
  );
}

export function LanguageStamps({
  value,
  onChange,
  disabled = false,
  legend,
}: {
  value: UpdateLanguage;
  onChange: (language: UpdateLanguage) => void;
  disabled?: boolean;
  legend: string;
}) {
  return (
    <div role="group" aria-label={legend}>
      <p className="lang-legend">{legend}</p>
      <div className="lang-stamps">
        {UPDATE_LANGUAGES.map((language) => (
          <Press
            key={language}
            type="button"
            className="lang-stamp"
            aria-pressed={value === language}
            disabled={disabled}
            onClick={() => onChange(language)}
            lang={language.slice(0, 2)}
          >
            <span className="lang-stamp-handle" aria-hidden="true" />
            <span className="lang-stamp-base">{getLanguageLabel(language)}</span>
          </Press>
        ))}
      </div>
    </div>
  );
}

export function SiteCodeGate({ onUnlocked }: { onUnlocked: () => void }) {
  const [code, setCode] = useState("");
  const [wrong, setWrong] = useState(false);
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    const ok = await unlock(code).catch(() => false);
    setBusy(false);
    if (ok) onUnlocked();
    else setWrong(true);
  }

  return (
    <form className="gate paper" onSubmit={submit}>
      <h1>Site code</h1>
      <p>This Kaarya site is private. Ask the site office for the code.</p>
      <label className="visually-hidden" htmlFor="site-code">
        Site code
      </label>
      <input
        id="site-code"
        value={code}
        onChange={(event) => {
          setCode(event.target.value);
          setWrong(false);
        }}
        autoComplete="off"
        inputMode="text"
      />
      {wrong ? <p className="red-note">That code didn't match.</p> : null}
      <button className="solid-button" type="submit" disabled={busy || !code.trim()}>
        Open the site
      </button>
    </form>
  );
}
