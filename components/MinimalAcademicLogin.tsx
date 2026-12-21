"use client";

import { useState } from "react";
import { CloudOff } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { BrandLogo } from "./BrandAssets";

export default function MinimalAcademicLogin() {
  const { authReady, continueAsGuest, signIn } = useAuth();
  const [signingIn, setSigningIn] = useState(false);
  const [error, setError] = useState("");

  const handleSignIn = async () => {
    setSigningIn(true);
    setError("");
    try {
      await signIn();
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Google sign-in failed. Try again or continue locally.");
    } finally {
      setSigningIn(false);
    }
  };

  return <main className="minimal-login">
    <svg className="minimal-login-path" viewBox="0 0 1200 680" preserveAspectRatio="xMidYMid slice" fill="none" aria-hidden="true">
      <path d="M120 0V450C120 516 174 570 240 570H440C506 570 560 516 560 450V220C560 154 614 100 680 100H1200" stroke="var(--lj-primary)" strokeWidth="2" />
      <circle cx="680" cy="100" r="8" fill="var(--lj-accent-mint)" />
      <path d="M0 340H1200M600 0V680" stroke="var(--lj-border)" strokeWidth="1" />
    </svg>
    <section className="minimal-login-card" aria-label="Sign in to Learning Journey">
      <div className="minimal-login-heading">
        <BrandLogo />
        <h1>Track your semester — one video, one chapter at a time.</h1>
        <p>A calm workspace for university subjects, syllabuses, PDFs, slides, YouTube playlists, notes, and flashcards.</p>
      </div>
      <div className="minimal-login-actions">
        <button type="button" onClick={handleSignIn} disabled={!authReady || signingIn} className="minimal-google-button">
          {signingIn ? <span className="minimal-spinner" aria-hidden="true" /> : <GoogleGlyph />}
          {signingIn ? "Connecting to Google…" : "Continue with Google"}
        </button>
        <button type="button" onClick={continueAsGuest} disabled={signingIn} className="minimal-local-button">
          <CloudOff size={18} /> Continue locally
        </button>
      </div>
      {!authReady && <div role="status" className="minimal-login-error">Google sign-in is unavailable on this deployment. You can continue locally.</div>}
      {error && <div role="alert" className="minimal-login-error">{error}</div>}
      <div className="minimal-login-sync">
        <div>
          <h2><span className="minimal-sync-dot" /> Cloud sync with Google</h2>
          <p>Sync subjects, syllabuses, playlists, notes, and progress across devices.</p>
        </div>
        <div>
          <h2><span className="minimal-sync-dot mint" /> Private local storage</h2>
          <p>Start on this browser without an account. Link Google later from your profile.</p>
        </div>
      </div>
    </section>
  </main>;
}

function GoogleGlyph() {
  return <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
    <path fill="#4285F4" d="M23.49 12.27c0-.79-.07-1.56-.2-2.27H12v4.51h6.47a5.53 5.53 0 0 1-2.4 3.63v3.01h3.88c2.27-2.09 3.54-5.17 3.54-8.88z" />
    <path fill="#34A853" d="M12 24c3.24 0 5.95-1.07 7.94-2.91l-3.88-3.01c-1.07.72-2.44 1.16-4.06 1.16-3.12 0-5.76-2.11-6.71-4.95H1.28v3.09A12 12 0 0 0 12 24z" />
    <path fill="#FBBC05" d="M5.29 14.29a7.2 7.2 0 0 1 0-4.58V6.62H1.28a12 12 0 0 0 0 10.76l4.01-3.09z" />
    <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.43-3.44C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.28 6.62l4.01 3.09C6.23 6.86 8.87 4.75 12 4.75z" />
  </svg>;
}
