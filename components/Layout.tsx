"use client";

import { useEffect, useState } from "react";
import { ArrowRight, CloudOff } from "lucide-react";
import CommandPalette from "./CommandPalette";
import Sidebar from "./Sidebar";
import Toast from "./Toast";
import PomodoroTimer from "./planner/PomodoroTimer";
import OnboardingGuide from "./OnboardingGuide";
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
      <div className="min-h-screen bg-transparent text-[#24261F]">
        <MigrationPrompt />
        <Toast />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-transparent text-[#24261F]">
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
    </div>
  );
}

function FullScreenSpinner() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-[#F6F4ED] text-[#24261F]">
      <div className="h-12 w-12 animate-spin rounded-full border-2 border-black/10 border-t-[#7C6FFF]" />
    </div>
  );
}

function LoginScreen() {
  const { authReady, continueAsGuest, signIn } = useAuth();
  const [signingIn, setSigningIn] = useState(false);
  const [authError, setAuthError] = useState("");

  const handleSignIn = async () => {
    setSigningIn(true);
    setAuthError("");
    try {
      await signIn();
    } catch (error) {
      setAuthError(
        error instanceof Error
          ? error.message
          : "Google sign-in failed. Continue locally or try again."
      );
    } finally {
      setSigningIn(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#F6F4ED] px-4 text-[#24261F]">
      <div className="w-full max-w-md rounded-2xl border border-black/10 bg-white p-8 text-center shadow-2xl shadow-black/30">
        <div className="mx-auto mb-6 flex h-14 w-14 items-center justify-center rounded-xl border border-[#7C6FFF]/40 bg-[#7C6FFF]/15 text-xl font-semibold text-[#5B4AD8]">
          LJ
        </div>
        <h1 className="text-3xl font-semibold tracking-tight text-[#24261F]">
          Learning Journey
        </h1>
        <p className="mt-3 text-sm leading-6 text-[#717269]">
          Sign in to sync your videos, notes, badges, and settings
          across devices.
        </p>

        {!authReady && (
          <div className="mt-6 rounded-xl border border-[#F5C775]/25 bg-[#F5C775]/10 p-3 text-left text-sm leading-6 text-[#8C621B]">
            Firebase env vars are not configured yet. Add the values from
            `.env.example` to `.env.local` before signing in.
          </div>
        )}

        {authError && (
          <div className="mt-6 rounded-xl border border-red-400/25 bg-red-500/10 p-3 text-left text-sm leading-6 text-red-100">
            {authError}
          </div>
        )}

        <button
          type="button"
          onClick={handleSignIn}
          disabled={!authReady || signingIn}
          className="mt-7 inline-flex w-full items-center justify-center gap-3 rounded-lg bg-[#5B4AD8] px-4 py-3 text-sm font-semibold text-white shadow-lg shadow-[#7C6FFF]/20 transition hover:bg-[#4939C3] disabled:cursor-not-allowed disabled:opacity-60"
        >
          <GoogleGlyph />
          {signingIn ? "Opening Google..." : "Continue with Google"}
        </button>

        <button
          type="button"
          onClick={continueAsGuest}
          className="mt-3 inline-flex w-full items-center justify-center gap-3 rounded-lg border border-black/10 bg-black/[0.03] px-4 py-3 text-sm font-semibold text-[#24261F] transition hover:border-[#3EE0A0]/50 hover:bg-[#3EE0A0]/10"
        >
          <CloudOff size={18} />
          Continue locally
          <ArrowRight size={17} />
        </button>

        <p className="mt-4 text-xs leading-5 text-[#85867D]">
          Local mode keeps progress in this browser. Google sign-in can be
          enabled later from settings.
        </p>
      </div>
    </div>
  );
}

function GoogleGlyph() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      className="h-5 w-5 fill-white"
    >
      <path d="M21.8 12.2c0-.7-.1-1.3-.2-1.9H12v3.6h5.5c-.2 1.2-.9 2.2-1.9 2.9v2.4h3.1c1.8-1.7 3.1-4.1 3.1-7z" />
      <path d="M12 22c2.6 0 4.8-.9 6.4-2.3l-3.1-2.4c-.9.6-2 .9-3.3.9-2.5 0-4.6-1.7-5.4-4H3.4v2.5C5 19.8 8.2 22 12 22z" />
      <path d="M6.6 14.2c-.2-.6-.3-1.2-.3-1.9s.1-1.3.3-1.9V7.9H3.4c-.7 1.3-1 2.7-1 4.3s.4 3 1 4.3l3.2-2.3z" />
      <path d="M12 6.1c1.4 0 2.7.5 3.7 1.4l2.8-2.8C16.8 3 14.6 2 12 2 8.2 2 5 4.2 3.4 7.9l3.2 2.5c.8-2.6 2.9-4.3 5.4-4.3z" />
    </svg>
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
    <div className="fixed left-0 right-0 top-0 z-40 border-b border-[#F5C775]/25 bg-[#F8F7F2] px-4 py-2 text-center text-sm text-[#8C621B] shadow-xl shadow-black/30">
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
      <div className="w-full max-w-md rounded-2xl border border-black/10 bg-white p-6 shadow-2xl shadow-black/40">
        <h2 className="text-xl font-semibold text-[#24261F]">
          We found local progress
        </h2>
        <p className="mt-3 text-sm leading-6 text-[#717269]">
          Migrate it to your Google account so videos, playlists, and
          settings can sync through your private cloud profile.
        </p>
        <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:justify-end">
          <button
            type="button"
            onClick={dismissMigrationPrompt}
            className="rounded-lg border border-black/10 bg-[#F8F7F2] px-4 py-2 text-sm font-semibold text-[#24261F] transition hover:border-black/15"
          >
            Start fresh
          </button>
          <button
            type="button"
            onClick={handleMigrate}
            disabled={migrating}
            className="rounded-lg bg-[#5B4AD8] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#4939C3] disabled:opacity-60"
          >
            {migrating ? "Migrating..." : "Yes, migrate"}
          </button>
        </div>
      </div>
    </div>
  );
}
