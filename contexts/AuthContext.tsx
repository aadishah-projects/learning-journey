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
  loading: boolean;
  authReady: boolean;
  migrationPromptOpen: boolean;
  signIn: () => Promise<void>;
  signOut: () => Promise<void>;
  migrateLocalProgress: () => Promise<void>;
  dismissMigrationPrompt: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [migrationPromptOpen, setMigrationPromptOpen] = useState(false);

  useEffect(() => {
    if (!auth || !hasFirebaseConfig) {
      setLoading(false);
      return;
    }

    const unsubscribe = onAuthStateChanged(auth, (nextUser) => {
      setLoading(true);
      setUser(nextUser);

      if (!nextUser) {
        setStorageUser(null);
        setMigrationPromptOpen(false);
        setLoading(false);
        return;
      }

      hydrateUserCache(nextUser.uid)
        .then(({ hasRemoteData, hasLocalData }) => {
          setMigrationPromptOpen(!hasRemoteData && hasLocalData);
        })
        .finally(() => setLoading(false));
    });

    return () => unsubscribe();
  }, []);

  const signIn = useCallback(async () => {
    if (!auth || !hasFirebaseConfig) {
      window.showToast?.("Firebase env vars are missing", "CFG");
      return;
    }

    await signInWithPopup(auth, googleProvider);
  }, []);

  const signOut = useCallback(async () => {
    if (!auth) return;
    await firebaseSignOut(auth);
    setStorageUser(null);
    setUser(null);
  }, []);

  const migrateLocalProgress = useCallback(async () => {
    if (!user) return;
    try {
      await migrateLocalProgressToFirestore(user.uid);
      setMigrationPromptOpen(false);
      window.showToast?.("Local progress migrated", "OK");
    } catch {
      window.showToast?.("Migration failed. Try again online.", "ERR");
    }
  }, [user]);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      loading,
      authReady: hasFirebaseConfig,
      migrationPromptOpen,
      signIn,
      signOut,
      migrateLocalProgress,
      dismissMigrationPrompt: () => setMigrationPromptOpen(false),
    }),
    [loading, migrateLocalProgress, migrationPromptOpen, signIn, signOut, user]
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
