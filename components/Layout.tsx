"use client";

import { useEffect, useState } from "react";
import CommandPalette from "./CommandPalette";
import Sidebar from "./Sidebar";
import Toast from "./Toast";
import PomodoroTimer from "./planner/PomodoroTimer";
import OnboardingGuide from "./OnboardingGuide";
import LoginScreen from "./MinimalAcademicLogin";
import { AchievementTracker } from "./StudyAchievements";
import { useAuth } from "@/contexts/AuthContext";

export default function ClientLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const auth = useAuth();
  const [storageVersion, setStorageVersion] = useState(0);

  useEffect(() => {
    const remountAccountData = () => setStorageVersion((version) => version + 1);
    window.addEventListener("learning-storage-hydrated", remountAccountData);

    return () => {
      window.removeEventListener("learning-storage-hydrated", remountAccountData);
    };
  }, []);

  if (auth.loading) {
    return <FullScreenSpinner />;
  }

  if (!auth.user && !auth.guestMode) {
    return (
      <>
        <LoginScreen />
        <Toast />
      </>
    );
  }

  if (auth.migrationPromptOpen) {
    return (
      <div className="min-h-screen bg-transparent text-[var(--lj-text)]">
        <MigrationPrompt />
        <Toast />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-transparent text-[var(--lj-text)]">
      <OfflineBanner />
      <Sidebar />
      <div className="app-main">
        <main
          key={storageVersion}
          className="app-content flex-1 px-4 pb-28 pt-20 sm:px-6 lg:px-8 lg:pb-10 lg:pt-8"
        >
          {children}
        </main>
      </div>
      <CommandPalette />
      <Toast />
      <PomodoroTimer />
      <OnboardingGuide />
      <AchievementTracker />
    </div>
  );
}

function FullScreenSpinner() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-[var(--lj-bg)] text-[var(--lj-text)]">
      <div className="h-12 w-12 animate-spin rounded-full border-2 border-[var(--lj-border)] border-t-[#7C6FFF]" />
    </div>
  );
}

function OfflineBanner() {
  const [status, setStatus] = useState<"offline" | "sync-paused" | null>(null);

  useEffect(() => {
    let syncTimer: number | undefined;

    const showOffline = () => setStatus("offline");
    const showSyncPaused = () => {
      if (typeof navigator !== "undefined" && !navigator.onLine) {
        setStatus("offline");
        return;
      }

      setStatus("sync-paused");
      if (syncTimer) window.clearTimeout(syncTimer);
      syncTimer = window.setTimeout(() => {
        setStatus((current) => (current === "sync-paused" ? null : current));
      }, 5000);
    };
    const hideOffline = () => {
      setStatus((current) => (current === "offline" ? null : current));
    };

    if (typeof navigator !== "undefined" && !navigator.onLine) {
      showOffline();
    }

    window.addEventListener("learning-storage-offline", showSyncPaused);
    window.addEventListener("offline", showOffline);
    window.addEventListener("online", hideOffline);

    return () => {
      if (syncTimer) window.clearTimeout(syncTimer);
      window.removeEventListener("learning-storage-offline", showSyncPaused);
      window.removeEventListener("offline", showOffline);
      window.removeEventListener("online", hideOffline);
    };
  }, []);

  if (!status) return null;

  const message =
    status === "offline"
      ? "Offline. Progress is saved locally."
      : "Sync paused. Progress is saved locally.";

  return (
    <div className="fixed left-0 right-0 top-0 z-40 border-b border-[#F5C775]/25 bg-[var(--lj-surface)] px-4 py-2 text-center text-sm text-[#8C621B] shadow-xl shadow-black/30">
      {message}
    </div>
  );
}

function MigrationPrompt() {
  const { migrationPromptOpen, migrateLocalProgress, dismissMigrationPrompt } =
    useAuth();
  const [migrating, setMigrating] = useState(false);

  if (!migrationPromptOpen) return null;

  const handleMigrate = async () => {
    setMigrating(true);
    try {
      await migrateLocalProgress();
    } finally {
      setMigrating(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
      <div className="w-full max-w-md rounded-2xl border border-[var(--lj-border)] bg-[var(--lj-surface)] p-6 shadow-2xl shadow-black/40">
        <h2 className="text-xl font-semibold text-[var(--lj-text)]">
          We found local progress
        </h2>
        <p className="mt-3 text-sm leading-6 text-[var(--lj-text-secondary)]">
          Migrate it to your Google account so videos, playlists, and
          settings can sync through your private cloud profile.
        </p>
        <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:justify-end">
          <button
            type="button"
            onClick={dismissMigrationPrompt}
            className="rounded-lg border border-[var(--lj-border)] bg-[var(--lj-surface)] px-4 py-2 text-sm font-semibold text-[var(--lj-text)] transition hover:border-black/15"
          >
            Start fresh
          </button>
          <button
            type="button"
            onClick={handleMigrate}
            disabled={migrating}
            className="rounded-lg bg-[var(--lj-primary-deep)] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#4939C3] disabled:opacity-60"
          >
            {migrating ? "Migrating..." : "Yes, migrate"}
          </button>
        </div>
      </div>
    </div>
  );
}
