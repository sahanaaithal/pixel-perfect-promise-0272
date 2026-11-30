import { Link } from "@tanstack/react-router";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useEffect, useState } from "react";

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
          <span className="visually-hidden">Say it on site.</span>
          <SayItCycle />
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

const SAY_IT = [
  { lang: "en", text: "Say it on site." },
  { lang: "kn", text: "ಸೈಟ್‌ನಲ್ಲಿ ಹೇಳಿ." },
  { lang: "hi", text: "साइट पर बोलिए।" },
];

/** The first line of the headline, said in each of the three languages in turn. */
function SayItCycle() {
  const [index, setIndex] = useState(0);
  const reduce = useReducedMotion();
  useEffect(() => {
    if (reduce) return;
    const timer = window.setInterval(() => setIndex((value) => (value + 1) % SAY_IT.length), 2600);
    return () => window.clearInterval(timer);
  }, [reduce]);
  const line = SAY_IT[index] ?? SAY_IT[0];
  return (
    <span className="home-say" aria-hidden="true">
      <AnimatePresence mode="popLayout" initial={false}>
        <motion.span
          key={line?.lang}
          lang={line?.lang}
          initial={{ opacity: 0, y: 18, filter: "blur(6px)" }}
          animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
          exit={{ opacity: 0, y: -18, filter: "blur(6px)" }}
          transition={{ duration: 0.55, ease: [0.2, 0.7, 0.2, 1] }}
        >
          {line?.text}
        </motion.span>
      </AnimatePresence>
    </span>
  );
}
