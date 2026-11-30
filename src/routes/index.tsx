import { createFileRoute } from "@tanstack/react-router";
import { MotionConfig } from "motion/react";

import { HomeView } from "@/components/kaarya/home";
import { SiteRegister } from "@/components/kaarya/register";
import { AppShell, SiteCodeGate, type View } from "@/components/kaarya/shell";
import { WorkerDesk } from "@/components/kaarya/worker";
import { Toaster } from "@/components/ui/sonner";
import { isUpdateLanguage, type UpdateLanguage } from "@/lib/kaarya";
import { SyncProvider, useSiteLog } from "@/lib/sync";
import { isString, useStoredState } from "@/lib/use-stored-state";

interface KaaryaSearch {
  view?: "worker" | "register";
  date?: string;
}

export const Route = createFileRoute("/")({
  // The worker desk and the register both live on "/" (see AGENTS.md); the view is a search param.
  validateSearch: (search: Record<string, unknown>): KaaryaSearch => ({
    ...(search["view"] === "worker" || search["view"] === "register"
      ? { view: search["view"] }
      : {}),
    ...(typeof search["date"] === "string" && /^\d{4}-\d{2}-\d{2}$/u.test(search["date"])
      ? { date: search["date"] }
      : {}),
  }),
  head: () => ({
    meta: [
      { title: "Kaarya — say it on site, it goes in the register" },
      {
        name: "description",
        content:
          "Voice-first site updates for construction workers in Kannada, Hindi and English, sorted live into the contractor's register.",
      },
      { property: "og:title", content: "Kaarya — say it on site, it goes in the register" },
      {
        property: "og:description",
        content:
          "Workers press their thumb and speak. Kaarya sorts it into work done, materials, pending jobs and problems.",
      },
    ],
  }),
  component: KaaryaPage,
});

function KaaryaPage() {
  return (
    <SyncProvider>
      <MotionConfig reducedMotion="user">
        <Screens />
        <Toaster position="bottom-center" />
      </MotionConfig>
    </SyncProvider>
  );
}

function Screens() {
  const { view, date } = Route.useSearch();
  const log = useSiteLog();
  const [language, setLanguage] = useStoredState<UpdateLanguage>(
    "kaarya.language",
    "en-IN",
    isUpdateLanguage,
  );
  const [name, setName] = useStoredState("kaarya.worker", "", isString);
  const current: View = view ?? "home";

  return (
    <AppShell view={current}>
      {log.status === "locked" ? (
        <SiteCodeGate onUnlocked={() => void log.refetch()} />
      ) : current === "worker" ? (
        <WorkerDesk
          name={name}
          onNameChange={setName}
          language={language}
          onLanguageChange={setLanguage}
        />
      ) : current === "register" ? (
        <SiteRegister date={date} />
      ) : (
        <HomeView
          language={language}
          onLanguageChange={setLanguage}
          siteName={log.settings.siteName}
        />
      )}
    </AppShell>
  );
}
