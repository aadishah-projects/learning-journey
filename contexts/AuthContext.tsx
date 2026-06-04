"use client";

import {
  onAuthStateChanged,
  signInWithPopup,
  signOut as firebaseSignOut,
  type User,
} from "firebase/auth";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import { auth, googleProvider, hasFirebaseConfig } from "@/lib/firebase";
import {
  hydrateUserCache,
  migrateLocalProgressToFirestore,
  setStorageUser,
} from "@/lib/storage";

interface AuthContextValue {
  user: User | null;
  guestMode: boolean;
  loading: boolean;
  authReady: boolean;
  migrationPromptOpen: boolean;
  continueAsGuest: () => void;
  signIn: () => Promise<void>;
  signOut: () => Promise<void>;
  migrateLocalProgress: () => Promise<void>;
  dismissMigrationPrompt: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);
const GUEST_MODE_KEY = "learning_journey_guest_mode";

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [guestMode, setGuestMode] = useState(false);
  const [loading, setLoading] = useState(true);
  const [migrationPromptOpen, setMigrationPromptOpen] = useState(false);

  useEffect(() => {
    if (!auth || !hasFirebaseConfig) {
      setGuestMode(getStoredGuestMode());
      setLoading(false);
      return;
    }

    const unsubscribe = onAuthStateChanged(auth, (nextUser) => {
      setLoading(true);
      setUser(nextUser);

      if (!nextUser) {
        setStorageUser(null);
        setGuestMode(getStoredGuestMode());
        setMigrationPromptOpen(false);
        setLoading(false);
        return;
      }

      clearStoredGuestMode();
      setGuestMode(false);
      hydrateUserCache(nextUser.uid)
        .then(({ hasRemoteData, hasLocalData }) => {
          setMigrationPromptOpen(!hasRemoteData && hasLocalData);
        })
        .finally(() => setLoading(false));
    });

    return () => unsubscribe();
  }, []);

  const continueAsGuest = useCallback(() => {
    storeGuestMode();
    setStorageUser(null);
    setUser(null);
    setGuestMode(true);
    setMigrationPromptOpen(false);
    window.showToast?.("Continuing locally", "OK");
  }, []);

  const signIn = useCallback(async () => {
    if (!auth || !hasFirebaseConfig) {
      const message = "Firebase env vars are missing on this deployment";
      window.showToast?.(message, "CFG");
      throw new Error(message);
    }

    try {
      await signInWithPopup(auth, googleProvider);
    } catch (error) {
      const message = getAuthErrorMessage(error);
      window.showToast?.(message, "ERR");
      throw new Error(message);
    }
  }, []);

  const signOut = useCallback(async () => {
    if (auth && user) {
      await firebaseSignOut(auth);
    }
    clearStoredGuestMode();
    setGuestMode(false);
    setStorageUser(null);
    setUser(null);
  }, [user]);

  const migrateLocalProgress = useCallback(async () => {
    if (!user) return;
    try {
      await migrateLocalProgressToFirestore(user.uid);
      setMigrationPromptOpen(false);
      window.showToast?.("Local progress migrated", "OK");
    } catch (error) {
      window.showToast?.(getCloudSyncErrorMessage(error), "ERR");
    }
  }, [user]);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      guestMode,
      loading,
      authReady: hasFirebaseConfig,
      migrationPromptOpen,
      continueAsGuest,
      signIn,
      signOut,
      migrateLocalProgress,
      dismissMigrationPrompt: () => {
        setMigrationPromptOpen(false);
        window.showToast?.("Signed-in profile starts fresh", "OK");
      },
    }),
    [
      continueAsGuest,
      guestMode,
      loading,
      migrateLocalProgress,
      migrationPromptOpen,
      signIn,
      signOut,
      user,
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const value = useContext(AuthContext);
  if (!value) {
    throw new Error("useAuth must be used inside AuthProvider");
  }
  return value;
}

function getStoredGuestMode(): boolean {
  if (typeof window === "undefined") return false;
  return localStorage.getItem(GUEST_MODE_KEY) === "true";
}

function storeGuestMode(): void {
  if (typeof window === "undefined") return;
  localStorage.setItem(GUEST_MODE_KEY, "true");
}

function clearStoredGuestMode(): void {
  if (typeof window === "undefined") return;
  localStorage.removeItem(GUEST_MODE_KEY);
}

function getAuthErrorMessage(error: unknown): string {
  const code =
    typeof error === "object" && error && "code" in error
      ? String((error as { code?: unknown }).code)
      : "";

  if (code === "auth/unauthorized-domain") {
    return "This Vercel domain is not allowed in Firebase Auth";
  }

  if (code === "auth/popup-closed-by-user") {
    return "Google sign-in was closed before it finished";
  }

  if (code === "auth/cancelled-popup-request") {
    return "A Google sign-in popup is already open";
  }

  if (code === "auth/popup-blocked") {
    return "The browser blocked the Google sign-in popup";
  }

  return "Google sign-in failed. Continue locally or try again.";
}

function getCloudSyncErrorMessage(error: unknown): string {
  const code =
    typeof error === "object" && error && "code" in error
      ? String((error as { code?: unknown }).code)
      : "";

  if (code === "permission-denied") {
    return "Cloud sync is blocked by Firestore rules";
  }

  if (code === "unavailable" || code === "deadline-exceeded") {
    return "Cloud sync is offline. Try again with internet";
  }

  if (code === "resource-exhausted" || code === "invalid-argument") {
    return "Cloud sync data was too large. Try again after this update";
  }

  if (error instanceof Error && error.message) {
    return error.message;
  }

  return "Cloud sync failed. Check Firebase setup";
}
