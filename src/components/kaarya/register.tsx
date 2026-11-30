import { Link } from "@tanstack/react-router";
import { motion } from "motion/react";
import { useEffect, useMemo, useRef, useState } from "react";

import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  CATEGORY_LABELS,
  LANGUAGE_TAG,
  UPDATE_CATEGORIES,
  activityByDay,
  aggregateMaterials,
  buildReportText,
  formatLongDate,
  formatQuantity,
  getLanguageLabel,
  isClosed,
  localDateKey,
  materialLabel,
  openIssues,
  pendingTasks,
  unitLabel,
  updatesOn,
  type MaterialGroup,
  type SiteUpdate,
  type UpdateCategory,
  type UpdateItem,
} from "@/lib/kaarya";
import { isPending, useLogActions, useSiteLog, useSync, type PendingUpdate } from "@/lib/sync";
import { glossItem } from "@/lib/gloss";
import { isString, useStoredState } from "@/lib/use-stored-state";

import { CategoryMark, IssueMark, Stamp, Tally } from "./ink";
import { ink } from "./ink-layer";
import { Press, Swing } from "./physics";
import { Thumbprint } from "./thumb";

const STATUS_STAMP: Record<string, { label: string; tone: "violet" | "green" | "red" | "carbon" }> =
  {
    ordered: { label: "Ordered", tone: "violet" },
    delivered: { label: "Received", tone: "green" },
    done: { label: "Done", tone: "green" },
    resolved: { label: "Resolved", tone: "red" },
  };

function clock(iso: string) {
  return new Intl.DateTimeFormat("en-IN", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(new Date(iso));
}

function shortDate(iso: string) {
  return new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short" }).format(new Date(iso));
}

function openFor(iso: string, now: number) {
  const minutes = Math.max(0, Math.round((now - Date.parse(iso)) / 60_000));
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} h ${minutes % 60} min`;
  return `${Math.floor(hours / 24)} days`;
}

function chitNumber(id: string) {
  let sum = 7;
  for (const char of id) sum = (sum * 33 + (char.codePointAt(0) ?? 0)) % 9973;
  return String(sum).padStart(4, "0");
}

export function SiteRegister({ date }: { date: string | undefined }) {
  const log = useSiteLog();
  const { photoUrl } = useSync();
  const [actor, setActor] = useStoredState("kaarya.contractor", "Site office", isString);
  const [english, setEnglish] = useStoredState("kaarya.register.english", true, isBoolean);
  const actions = useLogActions(actor.trim() || "Site office");
  const [today, setToday] = useState("");
  const [now, setNow] = useState(() => Date.now());
  const [photo, setPhoto] = useState<{ url: string; name: string } | null>(null);
  const [freshIds, setFreshIds] = useState<Set<string>>(new Set());
  const [siteDraft, setSiteDraft] = useState<string | null>(null);
  const knownIds = useRef<Set<string> | null>(null);
  const [freshEntries, setFreshEntries] = useState<Set<string>>(new Set());

  // Dates come from the viewer's clock; computed after hydration so server and browser agree.
  useEffect(() => {
    setToday(localDateKey(new Date()));
    const timer = window.setInterval(() => setNow(Date.now()), 60_000);
    return () => window.clearInterval(timer);
  }, []);

  const selected = date ?? today;

  // Updates that arrive while the register is open are written in, not just shown.
  useEffect(() => {
    if (log.status !== "ready") return;
    const ids = log.updates.map((update) => update.id);
    if (knownIds.current === null) {
      knownIds.current = new Set(ids);
      return;
    }
    const known = knownIds.current;
    const arrived = ids.filter((id) => !known.has(id));
    for (const id of ids) known.add(id);
    if (arrived.length === 0) return;
    setFreshEntries((current) => new Set([...current, ...arrived]));
    const frame = requestAnimationFrame(() => {
      for (const id of arrived) {
        ink.splashOn(document.querySelector(`[id="entry-${id}"] .thumbprint`), "violet", 12);
      }
    });
    return () => cancelAnimationFrame(frame);
  }, [log.status, log.updates]);
  const updates = log.updates;
  const siteName = log.settings.siteName;

  const days = useMemo(() => (today ? activityByDay(updates, today, 14) : []), [updates, today]);
  const dayUpdates = useMemo(
    () =>
      selected
        ? updatesOn(updates, selected).sort((a, b) => a.createdAt.localeCompare(b.createdAt))
        : [],
    [updates, selected],
  );
  const tallies = useMemo(
    () =>
      UPDATE_CATEGORIES.map((category) => ({
        category,
        count: dayUpdates.reduce(
          (sum, update) => sum + update.items.filter((item) => item.category === category).length,
          0,
        ),
      })),
    [dayUpdates],
  );
  const serverUpdates = useMemo(() => updates.filter((update) => !isPending(update)), [updates]);
  const materials = useMemo(
    () =>
      aggregateMaterials(serverUpdates).filter(
        (group) =>
          group.status !== "delivered" ||
          now - Date.parse(group.statusAt ?? group.latestAt) < 2 * 86_400_000,
      ),
    [serverUpdates, now],
  );
  const issues = useMemo(() => openIssues(serverUpdates), [serverUpdates]);
  const todo = useMemo(() => pendingTasks(serverUpdates), [serverUpdates]);

  function markFresh(id: string) {
    setFreshIds((current) => new Set(current).add(id));
  }

  function setGroupStatus(group: MaterialGroup, status: "ordered" | "delivered") {
    const [key, unit] = group.id.split("|");
    markFresh(`${key}|${unit}|${status}`);
    actions.setStatus.mutate({ itemIds: group.requests.map((request) => request.id), status });
  }

  async function share() {
    const text = buildReportText(serverUpdates, selected, siteName);
    const touch = /Android|iPhone|iPad/iu.test(navigator.userAgent);
    if (touch && navigator.share) {
      try {
        await navigator.share({ text });
        return;
      } catch {
        // Cancelled or unsupported: fall back to WhatsApp's link.
      }
    }
    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, "_blank", "noopener,noreferrer");
  }

  function download() {
    const text = buildReportText(serverUpdates, selected, siteName).replace(/\*/gu, "");
    const url = URL.createObjectURL(new Blob([text], { type: "text/plain;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = `kaarya-${selected}.txt`;
    document.body.append(link);
    link.click();
    link.remove();
    // Revoking at once cancels the download in some browsers.
    window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
  }

  function saveSiteName() {
    const next = siteDraft?.trim();
    setSiteDraft(null);
    if (next && next !== siteName) actions.rename.mutate(next);
  }

  const hours = useMemo(() => {
    const times = dayUpdates.map((update) => {
      const at = new Date(update.createdAt);
      return at.getHours() + at.getMinutes() / 60;
    });
    const start = Math.min(7, ...times.map(Math.floor));
    const end = Math.max(19, ...times.map((value) => Math.ceil(value + 0.01)));
    return { start, end };
  }, [dayUpdates]);
  const nowHour = new Date(now).getHours() + new Date(now).getMinutes() / 60;

  return (
    <div className="register">
      <div className="reg-head">
        <div>
          <div className="site-name">
            <label className="visually-hidden" htmlFor="site-name">
              Site name
            </label>
            <input
              id="site-name"
              className="site-name-input"
              value={siteDraft ?? siteName}
              onChange={(event) => setSiteDraft(event.target.value)}
              onBlur={saveSiteName}
              onKeyDown={(event) => {
                if (event.key === "Enter") event.currentTarget.blur();
              }}
              maxLength={80}
            />
          </div>
          <p className="reg-date">{selected ? formatLongDate(selected) : "…"}</p>
        </div>
        <div className="reg-actions">
          <Press
            type="button"
            className="tag-button tag-button--english"
            aria-pressed={english}
            onClick={() => setEnglish(!english)}
            title="Show an English line for Kannada and Hindi items"
          >
            {english ? "Reading in English" : "Read in English"}
          </Press>
          <Press
            type="button"
            className="tag-button tag-button--whatsapp"
            onClick={share}
            disabled={!selected}
          >
            Send report on WhatsApp
          </Press>
          <Press type="button" className="tag-button" onClick={() => window.print()}>
            Print
          </Press>
          <Press type="button" className="tag-button" onClick={download} disabled={!selected}>
            Download
          </Press>
        </div>
      </div>

      <nav className="days" aria-label="Pick a day">
        {days.map((day) => {
          const at = new Date(`${day.dateKey}T12:00:00`);
          return (
            <Link
              key={day.dateKey}
              to="/"
              search={
                day.dateKey === today
                  ? { view: "register" }
                  : { view: "register", date: day.dateKey }
              }
              className="day"
              aria-current={day.dateKey === selected ? "date" : undefined}
              aria-label={`${formatLongDate(day.dateKey)}, ${day.count} updates`}
              activeProps={{}}
            >
              <span className="day-week">
                {new Intl.DateTimeFormat("en-IN", { weekday: "short" }).format(at)}
              </span>
              <span className="day-num">{at.getDate()}</span>
              <span className="day-ink" aria-hidden="true">
                {Array.from({ length: Math.min(day.count, 5) }, (_, index) => (
                  <span key={index} />
                ))}
              </span>
            </Link>
          );
        })}
      </nav>

      <TapeMeasure
        updates={dayUpdates}
        start={hours.start}
        end={hours.end}
        nowHour={today && selected === today ? nowHour : null}
      />

      {log.status === "loading" ? <p className="chalk-note">Opening the register…</p> : null}
      {log.status === "error" ? (
        <p className="red-note paper">
          The register could not be loaded. It will retry on its own.
        </p>
      ) : null}

      <div className="book-spread">
        <section className="leaf leaf--entries" aria-labelledby="entries-title">
          <h2 id="entries-title">Entries · {selected ? formatLongDate(selected) : ""}</h2>
          {dayUpdates.length === 0 && log.status === "ready" ? (
            <p className="empty-leaf">No entries on this day.</p>
          ) : null}
          {dayUpdates.map((update) => (
            <Entry
              key={update.id}
              update={update}
              english={english}
              fresh={
                freshEntries.has(update.id) ||
                (knownIds.current !== null && !knownIds.current.has(update.id))
              }
              photoUrl={photoUrl}
              onPhoto={(url, name) => setPhoto({ url, name })}
              onRefile={(item, category) => actions.move.mutate({ itemId: item.id, category })}
            />
          ))}
        </section>

        <section className="leaf leaf--actions" aria-label="To act on">
          <div className="leaf-section">
            <h2>Tally for the day</h2>
            <div className="tally-rows">
              {tallies.map(({ category, count }) => (
                <div className="tally-row" key={category}>
                  <CategoryMark category={category} />
                  <span>{CATEGORY_LABELS[category]}</span>
                  <Tally count={count} label={CATEGORY_LABELS[category]} />
                  <b>{count}</b>
                </div>
              ))}
            </div>
          </div>

          <div className="leaf-section">
            <h2>Open problems ({issues.length})</h2>
            {issues.length === 0 ? <p className="empty-leaf">Nothing open.</p> : null}
            <div className="issues">
              {issues.map((issue) => (
                <motion.article
                  key={issue.id}
                  layout
                  className={`issue${issue.urgent ? " issue--urgent" : ""}`}
                  exit={{ opacity: 0 }}
                >
                  <IssueMark size={26} />
                  {issue.urgent ? <span className="issue-urgent">Urgent!</span> : null}
                  <Line
                    item={issue}
                    language={issue.language}
                    english={english}
                    className="issue-said"
                  />
                  <p className="issue-meta">
                    {issue.worker}, {shortDate(issue.createdAt)} {clock(issue.createdAt)} · open{" "}
                    {openFor(issue.createdAt, now)}
                  </p>
                  <button
                    type="button"
                    className="ink-button"
                    onClick={(event) => {
                      ink.splashOn(event.currentTarget, "red");
                      actions.setStatus.mutate({ itemIds: [issue.id], status: "resolved" });
                    }}
                  >
                    Mark resolved
                  </button>
                </motion.article>
              ))}
            </div>
          </div>

          <div className="leaf-section">
            <h2>
              Materials to order ({materials.filter((group) => group.status === "open").length})
            </h2>
            {materials.length === 0 ? <p className="empty-leaf">No material requests.</p> : null}
            <div className="chits">
              {materials.map((group) => (
                <Chit
                  key={group.id}
                  group={group}
                  fresh={freshIds.has(group.id)}
                  onAdvance={(status) => setGroupStatus(group, status)}
                />
              ))}
            </div>
          </div>

          <div className="leaf-section">
            <h2>Still to do ({todo.length})</h2>
            {todo.length === 0 ? <p className="empty-leaf">Nothing pending.</p> : null}
            <div className="todo">
              {todo.map((task) => (
                <label key={task.id}>
                  <input
                    type="checkbox"
                    onChange={(event) => {
                      ink.splashOn(event.currentTarget, "green", 10);
                      actions.setStatus.mutate({ itemIds: [task.id], status: "done" });
                    }}
                  />
                  <span>
                    <Line
                      item={task}
                      language={task.language}
                      english={english}
                      className="todo-text"
                    />
                    <span className="todo-meta">
                      {task.worker}, {shortDate(task.createdAt)}
                    </span>
                  </span>
                </label>
              ))}
            </div>
          </div>
        </section>
      </div>

      <div className="reg-foot no-print">
        <label>
          Signing as
          <input value={actor} onChange={(event) => setActor(event.target.value.slice(0, 60))} />
        </label>
        <button
          type="button"
          className="chalk-button"
          onClick={() => actions.demo.mutate("remove")}
        >
          Remove demo entries
        </button>
        <button
          type="button"
          className="chalk-button"
          onClick={() => actions.demo.mutate("restore")}
        >
          Restore demo entries
        </button>
      </div>

      <Dialog open={photo !== null} onOpenChange={(open) => !open && setPhoto(null)}>
        <DialogContent className="lightbox">
          <DialogTitle className="visually-hidden">{photo?.name ?? "Site photo"}</DialogTitle>
          {photo ? <img src={photo.url} alt={photo.name} /> : null}
        </DialogContent>
      </Dialog>
    </div>
  );
}

function TapeMeasure({
  updates,
  start,
  end,
  nowHour,
}: {
  updates: Array<SiteUpdate | PendingUpdate>;
  start: number;
  end: number;
  nowHour: number | null;
}) {
  const span = end - start;
  const at = (hour: number) => `${((hour - start) / span) * 100}%`;
  const [hover, setHover] = useState<string | null>(null);
  const colour: Record<UpdateCategory | "none", string> = {
    completed: "var(--green-ink)",
    materials: "var(--carbon)",
    pending: "var(--highlight)",
    issues: "var(--red-pen)",
    none: "var(--graphite)",
  };
  return (
    <div className="tape-measure" aria-label="When updates came in">
      {updates.map((update) => {
        const time = new Date(update.createdAt);
        const hour = time.getHours() + time.getMinutes() / 60;
        const lead =
          update.items.find((item) => item.category === "issues")?.category ??
          update.items.find((item) => item.category)?.category ??
          "none";
        const first = update.items[0];
        return (
          <motion.a
            key={update.id}
            href={`#entry-${update.id}`}
            className="pin"
            style={{ left: at(hour) }}
            onPointerEnter={() => setHover(update.id)}
            onPointerLeave={() => setHover(null)}
            onFocus={() => setHover(update.id)}
            onBlur={() => setHover(null)}
            whileHover={{ y: -5 }}
            transition={{ type: "spring", stiffness: 500, damping: 14 }}
            aria-label={`${clock(update.createdAt)} ${update.worker}`}
          >
            <span className="pin-head" style={{ background: colour[lead] }} />
            <span className="pin-needle" />
            {hover === update.id ? (
              <span className="pin-card paper">
                <time>{clock(update.createdAt)}</time> {update.worker}
                {first ? (
                  <>
                    <br />
                    <span lang={LANGUAGE_TAG[update.language]}>{first.summary ?? first.text}</span>
                  </>
                ) : null}
              </span>
            ) : null}
          </motion.a>
        );
      })}
      <div className="tape-strip" style={{ ["--hour" as string]: `${100 / span}%` }}>
        {Array.from({ length: span + 1 }, (_, index) => start + index)
          .filter((hour) => hour > start && hour < end)
          .map((hour) => (
            <span key={hour} className="tape-hour" style={{ left: at(hour) }}>
              {hour}
            </span>
          ))}
        {nowHour !== null && nowHour > start && nowHour < end ? (
          <span className="tape-now" style={{ left: at(nowHour) }} title="Now" />
        ) : null}
      </div>
    </div>
  );
}

function Chit({
  group,
  fresh,
  onAdvance,
}: {
  group: MaterialGroup;
  fresh: boolean;
  onAdvance: (status: "ordered" | "delivered") => void;
}) {
  const label = materialLabel(group.key) ?? group.requests[0]?.text ?? "Material";
  const workers = Array.from(new Set(group.requests.map((request) => request.worker)));
  const stamp = group.status === "open" ? null : STATUS_STAMP[group.status];
  return (
    <Swing className="chit-hang" strength={0.6}>
      <span className="chit-pin" aria-hidden="true" />
      <article className={`chit${group.status === "delivered" ? " chit--delivered" : ""}`}>
        <div className="chit-no">
          <span>REQ. No. {chitNumber(group.id)}</span>
          <span>{shortDate(group.latestAt)}</span>
        </div>
        <p className="chit-what">{label}</p>
        <p className="chit-qty">
          {group.totalQty > 0 ? (
            <>
              {formatQuantity(group.totalQty)} <small>{unitLabel(group.unit)}</small>
            </>
          ) : (
            <small>Quantity not said</small>
          )}
        </p>
        {group.unknownQty > 0 && group.totalQty > 0 ? (
          <p className="chit-who">+ {group.unknownQty} request without a number</p>
        ) : null}
        <p className="chit-who">
          {group.requests.length} request{group.requests.length === 1 ? "" : "s"} ·{" "}
          {workers.join(", ")}
        </p>
        {group.key === "other" ? (
          <p className="chit-said" lang={LANGUAGE_TAG[group.requests[0]?.language ?? "en-IN"]}>
            {group.requests[0]?.text}
          </p>
        ) : null}
        {stamp ? (
          <span className="chit-stamp">
            <Stamp
              tone={stamp.tone}
              fresh={fresh}
              detail={group.statusAt ? shortDate(group.statusAt) : undefined}
            >
              {stamp.label}
            </Stamp>
          </span>
        ) : null}
        {group.status === "open" ? (
          <button
            type="button"
            className="ink-button"
            onClick={(event) => {
              ink.splashOn(event.currentTarget, "violet");
              onAdvance("ordered");
            }}
          >
            Mark ordered
          </button>
        ) : group.status === "ordered" ? (
          <button
            type="button"
            className="ink-button"
            onClick={(event) => {
              ink.splashOn(event.currentTarget, "green");
              onAdvance("delivered");
            }}
          >
            Mark received
          </button>
        ) : null}
      </article>
    </Swing>
  );
}

const ENTRY_OPEN = "inset(-12px -4% -12px -120px)";

function Entry({
  update,
  english,
  fresh,
  photoUrl,
  onPhoto,
  onRefile,
}: {
  update: SiteUpdate | PendingUpdate;
  english: boolean;
  fresh: boolean;
  photoUrl: (id: string) => string;
  onPhoto: (url: string, name: string) => void;
  onRefile: (item: UpdateItem, category: UpdateCategory | null) => void;
}) {
  const pending = isPending(update);
  const lang = LANGUAGE_TAG[update.language];
  return (
    <motion.article
      id={`entry-${update.id}`}
      className={`entry${fresh ? " entry--fresh" : ""}`}
      // The reveal box reaches past the entry on the left so the margin (time, thumbprint) shows too.
      initial={
        fresh
          ? { clipPath: "inset(-12px 100% -12px -120px)", opacity: 1, x: 0 }
          : { clipPath: ENTRY_OPEN, opacity: 0, x: -12 }
      }
      animate={{ clipPath: ENTRY_OPEN, opacity: 1, x: 0 }}
      transition={
        fresh
          ? { duration: 1.1, ease: [0.45, 0, 0.2, 1] }
          : { type: "spring", stiffness: 260, damping: 26 }
      }
    >
      <div className="entry-margin">
        <time dateTime={update.createdAt}>{clock(update.createdAt)}</time>
        <Thumbprint name={update.worker} size={34} title={`${update.worker}'s thumbprint`} />
      </div>
      <div className="entry-who">
        <span className="entry-name">{update.worker}</span>
        <span className="entry-lang">{getLanguageLabel(update.language)}</span>
        {pending ? <span className="entry-pending">waiting to reach the server</span> : null}
        {update.isDemo ? <span className="entry-lang">(demo)</span> : null}
      </div>
      <p className="entry-said" lang={lang}>
        “{update.transcript}”
      </p>
      <ul className="entry-items">
        {update.items.map((item) => {
          const stamp = item.status === "open" ? null : STATUS_STAMP[item.status];
          const gloss = english ? glossItem(item, update.language) : null;
          const quantity =
            !gloss && item.material?.qty !== undefined
              ? ` — ${materialLabel(item.material.key) ?? ""} ${formatQuantity(item.material.qty)} ${unitLabel(item.material.unit)}`
              : "";
          return (
            <li
              key={item.id}
              className={`entry-item entry-item--${item.category ?? "none"}${isClosed(item) ? " entry-item--closed" : ""}`}
            >
              <CategoryMark category={item.category} size={20} />
              <span
                className="entry-item-text"
                lang={gloss || item.summary ? "en" : lang}
                title={gloss ? item.text : undefined}
              >
                {gloss ?? item.summary ?? item.text}
                {quantity}
                {item.urgent && !gloss ? " (urgent)" : ""}
              </span>
              {stamp ? <Stamp tone={stamp.tone}>{stamp.label}</Stamp> : null}
              {pending ? null : (
                <Popover>
                  <PopoverTrigger
                    className="refile"
                    aria-label="File this line under a different heading"
                  >
                    refile
                  </PopoverTrigger>
                  <PopoverContent className="move-menu" align="end">
                    <p>File under</p>
                    {UPDATE_CATEGORIES.map((category) => (
                      <button
                        key={category}
                        type="button"
                        className="move-option"
                        aria-current={item.category === category}
                        onClick={() => onRefile(item, category)}
                      >
                        <CategoryMark category={category} />
                        {CATEGORY_LABELS[category]}
                      </button>
                    ))}
                  </PopoverContent>
                </Popover>
              )}
            </li>
          );
        })}
      </ul>
      {update.photos.length > 0 ? (
        <div className="entry-prints">
          {update.photos.map((photo, index) => {
            const url = photoUrl(photo.id);
            return (
              <motion.button
                key={photo.id}
                type="button"
                style={{ ["--r" as string]: `${index % 2 ? 2 : -2.5}deg` }}
                whileHover={{ y: -4, rotate: 0, scale: 1.05 }}
                onClick={() => onPhoto(url, photo.name)}
                aria-label={`Open photo ${photo.name}`}
              >
                <span className="tape" />
                <img src={url} alt={photo.name} loading="lazy" />
              </motion.button>
            );
          })}
        </div>
      ) : null}
    </motion.article>
  );
}

const isBoolean = (value: unknown): value is boolean => typeof value === "boolean";

/**
 * One item's words: the English line when it is on and available, with the worker's
 * own sentence kept underneath; otherwise the sentence (or English summary) alone.
 */
function Line({
  item,
  language,
  english,
  className,
}: {
  item: UpdateItem;
  language: SiteUpdate["language"];
  english: boolean;
  className: string;
}) {
  const gloss = english ? glossItem(item, language) : null;
  if (!gloss) {
    return (
      <span className={className} lang={item.summary ? "en" : LANGUAGE_TAG[language]}>
        {item.summary ?? item.text}
      </span>
    );
  }
  return (
    <>
      <span className={className} lang="en">
        {gloss}
      </span>
      <span className="said-original" lang={LANGUAGE_TAG[language]}>
        {item.text}
      </span>
    </>
  );
}
