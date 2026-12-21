"use client";

import { useEffect, useState } from "react";
import type { ChangeEvent } from "react";
import { X, Download, LogIn, LogOut, Upload } from "lucide-react";
import {
  getUserName,
  setUserName,
  getUserTagline,
  setUserTagline,
  exportProgress,
  importProgress,
  resetAllProgress,
} from "@/lib/storage";
import { useAuth } from "@/contexts/AuthContext";

interface SettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export default function SettingsModal({ isOpen, onClose }: SettingsModalProps) {
  const { authReady, signIn, signOut, user } = useAuth();
  const [name, setName] = useState("");
  const [tagline, setTagline] = useState("");
  const [signingIn, setSigningIn] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setName(getUserName());
      setTagline(getUserTagline());
    }
  }, [isOpen]);

  const handleSaveSettings = () => {
    setUserName(name);
    setUserTagline(tagline);
    onClose();
  };

  const handleExport = () => {
    const data = exportProgress();
    const blob = new Blob([data], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "learning-progress-backup.json";
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImport = () => {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = ".json";
    input.onchange = (event: Event) => {
      const target = event.target as HTMLInputElement;
      const file = target.files?.[0];
      if (!file) return;

      const reader = new FileReader();
      reader.onload = (readerEvent: ProgressEvent<FileReader>) => {
        try {
          const content = readerEvent.target?.result;
          if (typeof content === "string" && importProgress(content)) {
            window.location.reload();
          } else {
            alert("Invalid file format");
          }
        } catch {
          alert("Error importing file");
        }
      };
      reader.readAsText(file);
    };
    input.click();
  };

  const handleReset = () => {
    if (confirm("Are you sure? This will delete all your progress!")) {
      resetAllProgress();
      window.location.reload();
    }
  };

  const handleSignOut = async () => {
    await signOut();
    onClose();
  };

  const handleSignIn = async () => {
    setSigningIn(true);
    try {
      await signIn();
      onClose();
    } catch {
      // The auth context already maps this into an actionable toast.
    } finally {
      setSigningIn(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
      <div className="bg-[var(--lj-surface)] rounded-lg border border-[var(--lj-border)] max-w-md w-full p-6">
        {/* Header */}
        <div className="flex justify-between items-center mb-6">
          <h2 className="text-xl font-semibold text-[var(--lj-text)]">Settings</h2>
          <button
            onClick={onClose}
            className="text-[var(--lj-text-muted)] hover:text-[var(--lj-text)] transition-colors"
          >
            <X size={24} />
          </button>
        </div>

        {/* Content */}
        <div className="space-y-6">
          {/* Name */}
          <div>
            <label className="text-sm text-[var(--lj-text-muted)] block mb-2">
              Your Name
            </label>
            <input
              type="text"
              value={name}
              onChange={(event: ChangeEvent<HTMLInputElement>) =>
                setName(event.target.value)
              }
              className="w-full bg-[var(--lj-surface)] border border-[var(--lj-border)] rounded px-3 py-2 text-[var(--lj-text)] focus:outline-none focus:border-purple-600"
            />
          </div>

          {/* Tagline */}
          <div>
            <label className="text-sm text-[var(--lj-text-muted)] block mb-2">
              Tagline
            </label>
            <textarea
              value={tagline}
              onChange={(event: ChangeEvent<HTMLTextAreaElement>) =>
                setTagline(event.target.value)
              }
              className="w-full bg-[var(--lj-surface)] border border-[var(--lj-border)] rounded px-3 py-2 text-[var(--lj-text)] focus:outline-none focus:border-purple-600 resize-none"
              rows={3}
            />
          </div>

          {/* Export/Import */}
          <div className="space-y-2 border-t border-[var(--lj-border)] pt-4">
            <button
              onClick={handleExport}
              className="w-full flex items-center justify-center gap-2 bg-[var(--lj-surface)] hover:bg-purple-600/10 border border-[var(--lj-border)] hover:border-purple-600 rounded py-2 px-3 text-[var(--lj-text)] transition-colors"
            >
              <Download size={18} />
              Export Progress
            </button>
            <button
              onClick={handleImport}
              className="w-full flex items-center justify-center gap-2 bg-[var(--lj-surface)] hover:bg-purple-600/10 border border-[var(--lj-border)] hover:border-purple-600 rounded py-2 px-3 text-[var(--lj-text)] transition-colors"
            >
              <Upload size={18} />
              Import Progress
            </button>
          </div>

          {/* Danger Zone */}
          <div className="border-t border-[var(--lj-border)] pt-4">
            <button
              onClick={handleReset}
              className="w-full bg-red-600/10 hover:bg-red-600/20 border border-red-600/30 hover:border-red-600 rounded py-2 px-3 text-red-400 transition-colors text-sm font-medium"
            >
              Reset All Progress
            </button>
          </div>

          {user ? (
            <div className="border-t border-[var(--lj-border)] pt-4">
              <button
                onClick={handleSignOut}
                className="w-full flex items-center justify-center gap-2 rounded border border-red-500/25 bg-red-500/10 px-3 py-2 text-sm font-medium text-red-300 transition-colors hover:border-red-500/50 hover:bg-red-500/15"
              >
                <LogOut size={18} />
                Sign Out
              </button>
            </div>
          ) : (
            <div className="border-t border-[var(--lj-border)] pt-4">
              <button
                onClick={handleSignIn}
                disabled={!authReady || signingIn}
                className="w-full flex items-center justify-center gap-2 rounded border border-[#7C6FFF]/35 bg-[#7C6FFF]/10 px-3 py-2 text-sm font-medium text-[var(--lj-primary-text)] transition-colors hover:border-[#7C6FFF]/60 hover:bg-[#7C6FFF]/15 disabled:cursor-not-allowed disabled:opacity-60"
              >
                <LogIn size={18} />
                {signingIn ? "Opening Google..." : "Sign in for sync"}
              </button>
              {!authReady && (
                <p className="mt-2 text-xs leading-5 text-[var(--lj-text-muted)]">
                  Firebase env vars are missing on this deployment.
                </p>
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex gap-3 mt-6">
          <button
            onClick={onClose}
            className="flex-1 bg-[var(--lj-surface)] border border-[var(--lj-border)] hover:border-[#3A3A3A] rounded py-2 text-[var(--lj-text)] transition-colors"
          >
            Cancel
          </button>
          <button
            onClick={handleSaveSettings}
            className="flex-1 bg-purple-600 hover:bg-purple-700 rounded py-2 text-[var(--lj-text)] font-medium transition-colors"
          >
            Save
          </button>
        </div>
      </div>
    </div>
  );
}
