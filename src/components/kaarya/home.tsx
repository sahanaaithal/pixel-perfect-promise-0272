import { Link } from "@tanstack/react-router";

import type { UpdateLanguage } from "@/lib/kaarya";

import { Swing, Tilt } from "./physics";
import { LanguageStamps } from "./shell";
import { Thumbprint } from "./thumb";

export function HomeView({
  language,
  onLanguageChange,
  siteName,
}: {
  language: UpdateLanguage;
  onLanguageChange: (language: UpdateLanguage) => void;
  siteName: string;
}) {
  return (
    <section className="home" aria-labelledby="home-title">
      <div>
        <h1 id="home-title" className="chalk-heading">
          Say it on site.
          <br />
          It goes in the register.
        </h1>
        <p className="home-lead">
          A worker presses their thumb and talks in Kannada, Hindi or English. Kaarya sorts every
          sentence into work done, materials to order, jobs still left and problems, and files it
          straight into the contractor's register. No typing, no forms, no app to learn.
        </p>
        <div className="home-langs">
          <LanguageStamps value={language} onChange={onLanguageChange} legend="I speak" />
        </div>
      </div>

      <div className="home-objects">
        <Swing className="tag-hang" strength={0.55}>
          <span className="tag-string" aria-hidden="true" />
          <Link to="/" search={{ view: "worker" }} className="worker-tag kraft">
            <Thumbprint name="Kaarya worker" size={112} />
            <span className="worker-tag-title">
              <span lang="kn">ಕೆಲಸಗಾರ</span> · <span lang="hi">मज़दूर</span> · Worker
            </span>
            <span>Press your thumb and speak your update.</span>
            <span className="worker-tag-cta">Open the worker desk →</span>
          </Link>
        </Swing>

        <Tilt max={6}>
          <Link to="/" search={{ view: "register" }} className="book">
            <span className="book-label paper">
              <strong>SITE REGISTER</strong>
              <span lang="kn">ಸೈಟ್ ರಿಜಿಸ್ಟರ್</span>
              <span lang="hi">साइट रजिस्टर</span>
              <em>{siteName}</em>
            </span>
            <span className="book-cta">Open the register →</span>
          </Link>
        </Tilt>
      </div>
    </section>
  );
}
