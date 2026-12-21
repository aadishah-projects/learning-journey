"use client";

import { useEffect, useState } from "react";
import { Download } from "lucide-react";

interface InstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
}

export default function PwaInstallButton() {
  const [installPrompt, setInstallPrompt] = useState<InstallPromptEvent | null>(null);
  const [installed, setInstalled] = useState(false);
  const [showHelp, setShowHelp] = useState(false);
  const [helpText, setHelpText] = useState("");

  useEffect(() => {
    const isStandalone =
      window.matchMedia("(display-mode: standalone)").matches ||
      Boolean((navigator as Navigator & { standalone?: boolean }).standalone);
    setInstalled(isStandalone);

    const handleBeforeInstall = (event: Event) => {
      event.preventDefault();
      setInstallPrompt(event as InstallPromptEvent);
      setShowHelp(false);
    };
    const handleInstalled = () => {
      setInstalled(true);
      setInstallPrompt(null);
      setShowHelp(false);
    };

    window.addEventListener("beforeinstallprompt", handleBeforeInstall);
    window.addEventListener("appinstalled", handleInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", handleBeforeInstall);
      window.removeEventListener("appinstalled", handleInstalled);
    };
  }, []);

  if (installed) return null;

  const install = async () => {
    if (!installPrompt) {
      const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent);
      setHelpText(
        isIOS
          ? "Tap Share, then Add to Home Screen."
          : "Open the browser menu and choose Install app or Add to Home Screen."
      );
      setShowHelp((visible) => !visible);
      return;
    }

    const prompt = installPrompt;
    setInstallPrompt(null);
    await prompt.prompt();
    const choice = await prompt.userChoice;
    if (choice.outcome === "accepted") setInstalled(true);
    else {
      setHelpText("You can install it later from the browser menu.");
      setShowHelp(true);
    }
  };

  return (
    <div>
      <button
        type="button"
        onClick={install}
        className="flex w-full items-center justify-center gap-2 rounded-lg border border-[var(--lj-border)] bg-black/[0.02] px-3 py-2.5 text-sm font-medium text-[var(--lj-text-secondary)] transition hover:border-[#7C6FFF]/60 hover:bg-[#7C6FFF]/10 hover:text-[var(--lj-text)]"
      >
        <Download size={16} />
        Install app
      </button>
      {showHelp && helpText && (
        <p className="px-2 pt-2 text-xs leading-5 text-[#92958C]">{helpText}</p>
      )}
    </div>
  );
}
