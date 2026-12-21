"use client";

import { useCallback, useEffect, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  Check,
  Cloud,
  CloudOff,
  Edit3,
  LogIn,
  LogOut,
  Plus,
  Trash2,
  X,
} from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import {
  getStoredUserName,
  getUserName,
  getUserSemester,
  getUserTagline,
  KEYS,
  setUserName,
  setUserSemester,
  setUserTagline,
} from "@/lib/storage";
import {
  createSubjectId,
  GENERAL_SUBJECT_TRACK,
  SUBJECT_ACCENT_PALETTE,
  type SubjectTrack,
} from "@/lib/types";
import { useUserSemester, useUserSubjects } from "@/lib/useUserSubjects";
import { availableSemesters, sameSemester, SEMESTERS, semesterNumber, subjectInSemester } from "@/lib/semesters";
import { getIoEComputerEngineeringCourses } from "@/lib/data/ioeComputerEngineering";

export default function ProfilePage() {
  const { authReady, signIn, signOut, user } = useAuth();
  const { subjects, saveSubjects } = useUserSubjects();
  const activeSemester = useUserSemester();
  const [subjectView, setSubjectView] = useState<{ active: string; value: string } | null>(null);
  const viewedSemester = subjectView?.active === activeSemester ? subjectView.value : activeSemester || "__unassigned__";

  const [mounted, setMounted] = useState(false);
  const [name, setName] = useState("");
  const [semester, setSemester] = useState("");
  const [semesterChoice, setSemesterChoice] = useState("");
  const [tagline, setTagline] = useState("");
  const [authBusy, setAuthBusy] = useState(false);

  const [newSubjectName, setNewSubjectName] = useState("");
  const [newSubjectColor, setNewSubjectColor] = useState<string>(
    SUBJECT_ACCENT_PALETTE[0]
  );
  const [newSubjectKind, setNewSubjectKind] = useState<"semester" | "elective">("semester");
  const [newSubjectSemester, setNewSubjectSemester] = useState("");

  const [editingSubjectId, setEditingSubjectId] = useState<string | null>(null);
  const [editingName, setEditingName] = useState("");
  const [editingColor, setEditingColor] = useState<string>(
    SUBJECT_ACCENT_PALETTE[0]
  );
  const [editingKind, setEditingKind] = useState<"semester" | "elective">("semester");
  const [editingSemester, setEditingSemester] = useState("");

  const loadProfileFields = useCallback(() => {
    const storedName = getStoredUserName();
    setName(storedName || user?.displayName || getUserName());
    const currentSemester = getUserSemester();
    setSemester(currentSemester);
    setSemesterChoice(SEMESTERS.find((option) => option === currentSemester.toLowerCase()) || (currentSemester ? "other" : ""));
    setNewSubjectSemester(currentSemester);
    setTagline(getUserTagline());
  }, [user?.displayName]);

  useEffect(() => {
    setMounted(true);
    loadProfileFields();

    const handleHydrated = () => loadProfileFields();
    const handleDataUpdated = (event: Event) => {
      const key = (event as CustomEvent<{ key?: string }>).detail?.key;
      if (
        !key ||
        key === KEYS.USER_NAME ||
        key === KEYS.USER_SEMESTER ||
        key === KEYS.USER_TAGLINE
      ) {
        loadProfileFields();
      }
    };

    window.addEventListener("learning-storage-hydrated", handleHydrated);
    window.addEventListener("learning-data-updated", handleDataUpdated);

    return () => {
      window.removeEventListener("learning-storage-hydrated", handleHydrated);
      window.removeEventListener("learning-data-updated", handleDataUpdated);
    };
  }, [loadProfileFields]);

  const customSubjects = subjects.filter(
    (track) => track.id !== GENERAL_SUBJECT_TRACK.id
  );
  const visibleSubjects = customSubjects.filter((track) => subjectInSemester(track, viewedSemester));
  const semesterOptions = availableSemesters(customSubjects, activeSemester);

  const displayName =
    (mounted ? name.trim() : "") || user?.displayName || "Learner";
  const initials = displayName
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0])
    .join("")
    .toUpperCase();

  const handleSaveProfile = (event: React.FormEvent) => {
    event.preventDefault();
    const trimmedName = name.trim() || user?.displayName || "Learner";
    const selectedSemester = semester.trim();
    setUserName(trimmedName);
    setUserSemester(selectedSemester);
    setUserTagline(tagline.trim());
    setName(trimmedName);
    setSemester(selectedSemester);
    setSemesterChoice(SEMESTERS.includes(selectedSemester.toLowerCase() as typeof SEMESTERS[number]) ? selectedSemester.toLowerCase() : selectedSemester ? "other" : "");
    setNewSubjectSemester(selectedSemester);
    const semesterIndex = semesterNumber(selectedSemester);
    const hasSemester = customSubjects.some((subject) => sameSemester(subject.semester, selectedSemester));
    const courseTracks = semesterIndex && !hasSemester && semesterChoice !== "other" ? getIoEComputerEngineeringCourses(semesterIndex) : [];
    const existingIds = new Set(subjects.map((subject) => subject.id));
    const newCourses = courseTracks.filter((course) => !existingIds.has(course.id));
    if (newCourses.length) {
      const generalSubject = subjects.find((subject) => subject.id === "general");
      saveSubjects([
        ...subjects.filter((subject) => subject.id !== "general"),
        ...newCourses,
        ...(generalSubject ? [generalSubject] : []),
      ]);
    }
    window.showToast?.(newCourses.length
      ? `Profile updated · added ${newCourses.length} IOE Computer Engineering subjects for ${selectedSemester}`
      : "Profile updated", "OK");
  };

  const handleSignIn = async () => {
    setAuthBusy(true);
    try {
      await signIn();
    } catch {
      // AuthContext displays an actionable toast.
    } finally {
      setAuthBusy(false);
    }
  };

  const handleSignOut = async () => {
    setAuthBusy(true);
    try {
      await signOut();
      window.showToast?.("Signed out", "OK");
    } finally {
      setAuthBusy(false);
    }
  };

  const handleAddSubject = (event: React.FormEvent) => {
    event.preventDefault();
    const trimmed = newSubjectName.trim();
    if (!trimmed) return;

    const duplicate = customSubjects.some(
      (item) => item.name.toLowerCase() === trimmed.toLowerCase() &&
        (sameSemester(item.semester, newSubjectSemester) || (!item.semester && !newSubjectSemester.trim()))
    );
    if (duplicate) {
      window.showToast?.("That subject already exists", "INFO");
      return;
    }

    const nextId = createSubjectId(
      trimmed,
      subjects.map((item) => item.id)
    );
    const nextTrack: SubjectTrack = {
      id: nextId,
      name: trimmed.slice(0, 60),
      accentColor: newSubjectColor,
      kind: newSubjectKind,
      ...(newSubjectSemester.trim()
        ? { semester: newSubjectSemester.trim().slice(0, 40) }
        : {}),
    };

    saveSubjects([...customSubjects, nextTrack, GENERAL_SUBJECT_TRACK]);
    setNewSubjectName("");
    setNewSubjectKind("semester");
    const nextPaletteIdx =
      (SUBJECT_ACCENT_PALETTE.indexOf(newSubjectColor) + 1) %
      SUBJECT_ACCENT_PALETTE.length;
    setNewSubjectColor(SUBJECT_ACCENT_PALETTE[nextPaletteIdx]);
    window.showToast?.(`Added "${nextTrack.name}"`, "OK");
  };

  const startEditSubject = (track: SubjectTrack) => {
    setEditingSubjectId(track.id);
    setEditingName(track.name);
    setEditingColor(track.accentColor);
    setEditingKind(track.kind || "semester");
    setEditingSemester(track.semester || semester);
  };

  const cancelEditSubject = () => {
    setEditingSubjectId(null);
    setEditingName("");
  };

  const commitEditSubject = (trackId: string) => {
    const trimmed = editingName.trim();
    if (!trimmed) return;

    const next = customSubjects.map((track) =>
      track.id === trackId
        ? {
            ...track,
            name: trimmed.slice(0, 60),
            accentColor: editingColor,
            kind: editingKind,
            ...(editingSemester.trim() ? { semester: editingSemester.trim().slice(0, 40) } : { semester: undefined }),
          }
        : track
    );
    saveSubjects([...next, GENERAL_SUBJECT_TRACK]);
    setEditingSubjectId(null);
    window.showToast?.("Subject updated", "OK");
  };

  const handleMoveSubject = (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= visibleSubjects.length) return;
    const next = [...customSubjects];
    const fromIndex = next.findIndex((subject) => subject.id === visibleSubjects[index].id);
    const toIndex = next.findIndex((subject) => subject.id === visibleSubjects[target].id);
    [next[fromIndex], next[toIndex]] = [next[toIndex], next[fromIndex]];
    saveSubjects([...next, GENERAL_SUBJECT_TRACK]);
  };

  const handleRemoveSubject = (track: SubjectTrack) => {
    const next = customSubjects.filter((item) => item.id !== track.id);
    saveSubjects([...next, GENERAL_SUBJECT_TRACK]);
    if (editingSubjectId === track.id) {
      cancelEditSubject();
    }
    window.showToast?.(`Removed "${track.name}"`, "OK");
  };

  return (
    <div className="mx-auto max-w-4xl space-y-8">
      {/* Header & Account */}
      <section className="surface-card rounded-2xl p-6 sm:p-7">
        <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex min-w-0 items-center gap-4">
            {user?.photoURL ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={user.photoURL}
                alt={displayName}
                className="h-16 w-16 shrink-0 rounded-full border border-[#7C6FFF]/40 object-cover"
              />
            ) : (
              <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full border border-[#7C6FFF]/30 bg-[#7C6FFF]/15 text-xl font-semibold text-[#5B4AD8]">
                {initials || "LJ"}
              </div>
            )}

            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="truncate text-2xl font-bold tracking-tight sm:text-3xl">
                  {displayName}
                </h1>
                <span
                  className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium ${
                    user ? "tone-emerald" : "tone-neutral"
                  }`}
                >
                  {user ? <Cloud size={12} /> : <CloudOff size={12} />}
                  {user ? "Cloud synced" : "Local profile"}
                </span>
              </div>
              <p className="mt-1 truncate text-sm text-[var(--lj-text-secondary)]">
                {[semester.trim(), user?.email].filter(Boolean).join(" · ") ||
                  "Signed out — saved in this browser"}
              </p>
            </div>
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-2.5">
            {user ? (
              <button
                type="button"
                disabled={authBusy}
                onClick={handleSignOut}
                className="tone-rose inline-flex items-center gap-2 rounded-xl border px-4 py-2.5 text-sm font-semibold transition hover:opacity-90 disabled:opacity-50"
              >
                <LogOut size={16} />
                {authBusy ? "Signing out..." : "Log out"}
              </button>
            ) : (
              <button
                type="button"
                disabled={!authReady || authBusy}
                onClick={handleSignIn}
                className="inline-flex items-center gap-2 rounded-xl bg-[var(--lj-primary-deep)] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#4939C3] disabled:cursor-not-allowed disabled:opacity-55"
              >
                <LogIn size={16} />
                {authBusy ? "Opening Google..." : "Log in with Google"}
              </button>
            )}
          </div>
        </div>

        {!user && (
          <p className="mt-4 border-t border-[var(--lj-border)] pt-4 text-xs leading-5 text-[var(--lj-text-secondary)]">
            {authReady
              ? "Log in with Google to keep your own private profile, subjects, notes, planner, and flashcards synced across devices, or log out anytime to switch accounts."
              : "Firebase authentication is not configured in this environment, so your profile and subjects are saved locally in this browser."}
          </p>
        )}
      </section>

      {/* Custom Subjects */}
      <section className="surface-card rounded-2xl p-6 sm:p-7">
        <div className="border-b border-[var(--lj-border)] pb-4">
          <h2 className="text-xl font-bold">My Subjects</h2>
          <p className="mt-1 text-sm text-[var(--lj-text-secondary)]">
            View one semester at a time. Notes, flashcards, chapters and materials stay attached to each subject when you switch semesters.
          </p>
        </div>

        <form onSubmit={handleAddSubject} className="mt-5 space-y-3">
          <div className="flex flex-col gap-3 sm:flex-row">
            <input
              type="text"
              value={newSubjectName}
              onChange={(event) => setNewSubjectName(event.target.value)}
              placeholder="Add a subject (e.g., Distributed Systems, Compiler Design)"
              aria-label="New subject name"
              maxLength={60}
              className="surface-inset min-w-0 flex-1 rounded-xl px-3.5 py-2.5 text-sm outline-none transition placeholder:text-[var(--lj-text-muted)] focus:border-[#7C6FFF]"
            />
            <button
              type="submit"
              disabled={!newSubjectName.trim()}
              className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-[var(--lj-primary-deep)] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#4939C3] disabled:cursor-not-allowed disabled:opacity-45"
            >
              <Plus size={16} />
              Add subject
            </button>
          </div>

          <div className="grid gap-3 sm:grid-cols-[180px_minmax(0,1fr)]">
            <select
              aria-label="Subject type"
              value={newSubjectKind}
              onChange={(event) => setNewSubjectKind(event.target.value as "semester" | "elective")}
              className="surface-inset rounded-xl px-3.5 py-2.5 text-sm outline-none focus:border-[#7C6FFF]"
            >
              <option value="semester">Semester subject</option>
              <option value="elective">Elective subject</option>
            </select>
            <input
              value={newSubjectSemester}
              onChange={(event) => setNewSubjectSemester(event.target.value)}
              placeholder={newSubjectKind === "elective" ? "Semester (optional)" : "Semester (e.g. 6th semester)"}
              aria-label="Subject semester"
              maxLength={40}
              className="surface-inset rounded-xl px-3.5 py-2.5 text-sm outline-none placeholder:text-[var(--lj-text-muted)] focus:border-[#7C6FFF]"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-medium text-[var(--lj-text-secondary)]">Color:</span>
            {SUBJECT_ACCENT_PALETTE.map((color) => {
              const selected = newSubjectColor === color;
              return (
                <button
                  key={color}
                  type="button"
                  aria-label={`Select color ${color}`}
                  aria-pressed={selected}
                  onClick={() => setNewSubjectColor(color)}
                  className={`flex h-6 w-6 items-center justify-center rounded-full border transition ${
                    selected
                      ? "scale-110 border-white ring-2 ring-[#7C6FFF]"
                      : "border-black/15 opacity-80 hover:opacity-100"
                  }`}
                  style={{ backgroundColor: color }}
                >
                  {selected && <Check size={12} className="text-black" />}
                </button>
              );
            })}
          </div>
        </form>

        <label className="mt-5 flex flex-wrap items-center gap-3 text-sm font-semibold">
          View semester
          <select value={viewedSemester} onChange={(event) => {
            setSubjectView({ active: activeSemester, value: event.target.value });
            setNewSubjectSemester(event.target.value === "__unassigned__" ? "" : event.target.value);
            setEditingSubjectId(null);
          }} className="surface-inset rounded-xl px-3 py-2 font-normal">
            {semesterOptions.map((option) => <option key={option} value={option}>{option}{sameSemester(option, activeSemester) ? " · Current" : ""}</option>)}
            <option value="__unassigned__">Unassigned subjects</option>
          </select>
        </label>
        <div className="mt-5 space-y-2">
          {visibleSubjects.length === 0 && (
            <div className="surface-inset rounded-xl border-dashed p-5 text-center text-sm text-[var(--lj-text-secondary)]">
              No subjects in this semester yet. Add courses above.
            </div>
          )}

          {visibleSubjects.map((track, index) => {
            const isEditing = editingSubjectId === track.id;

            return (
              <div
                key={track.id}
                className="surface-inset flex flex-col gap-3 rounded-xl px-3.5 py-3 sm:flex-row sm:items-center sm:justify-between"
              >
                {isEditing ? (
                  <div className="flex flex-1 flex-col gap-2.5">
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        value={editingName}
                        onChange={(event) => setEditingName(event.target.value)}
                        onKeyDown={(event) => {
                          if (event.key === "Enter") {
                            event.preventDefault();
                            commitEditSubject(track.id);
                          } else if (event.key === "Escape") {
                            cancelEditSubject();
                          }
                        }}
                        aria-label="Edit subject name"
                        maxLength={60}
                        autoFocus
                        className="surface-card min-w-0 flex-1 rounded-lg px-3 py-1.5 text-sm outline-none focus:border-[#7C6FFF]"
                      />
                      <button
                        type="button"
                        onClick={() => commitEditSubject(track.id)}
                        className="rounded-lg bg-[var(--lj-primary-deep)] px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-[#4939C3]"
                      >
                        Save
                      </button>
                      <button
                        type="button"
                        onClick={cancelEditSubject}
                        aria-label="Cancel edit"
                        className="surface-card flex h-8 w-8 items-center justify-center rounded-lg text-[var(--lj-text-secondary)]"
                      >
                        <X size={14} />
                      </button>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <select
                        aria-label={`Type for ${track.name}`}
                        value={editingKind}
                        onChange={(event) => setEditingKind(event.target.value as "semester" | "elective")}
                        className="surface-card rounded-lg px-2.5 py-1.5 text-xs outline-none focus:border-[#7C6FFF]"
                      >
                        <option value="semester">Semester subject</option>
                        <option value="elective">Elective subject</option>
                      </select>
                      <input
                        aria-label={`Semester for ${track.name}`}
                        value={editingSemester}
                        onChange={(event) => setEditingSemester(event.target.value)}
                        placeholder="Semester"
                        maxLength={40}
                        className="surface-card w-40 rounded-lg px-2.5 py-1.5 text-xs outline-none placeholder:text-[var(--lj-text-muted)] focus:border-[#7C6FFF]"
                      />
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      {SUBJECT_ACCENT_PALETTE.map((color) => {
                        const selected = editingColor === color;
                        return (
                          <button
                            key={color}
                            type="button"
                            aria-label={`Choose color ${color}`}
                            onClick={() => setEditingColor(color)}
                            className={`flex h-5 w-5 items-center justify-center rounded-full border transition ${
                              selected
                                ? "scale-110 border-white ring-2 ring-[#7C6FFF]"
                                : "border-black/15 opacity-80 hover:opacity-100"
                            }`}
                            style={{ backgroundColor: color }}
                          >
                            {selected && (
                              <Check size={10} className="text-black" />
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ) : (
                  <>
                    <div className="flex min-w-0 items-center gap-3">
                      <span
                        className="h-3 w-3 shrink-0 rounded-full"
                        style={{ backgroundColor: track.accentColor }}
                      />
                      <span className="truncate text-sm font-medium">
                        {track.name}
                      </span>
                      <span className="tone-neutral rounded-full border px-2 py-0.5 text-[10px] font-medium">
                        {track.kind === "elective" ? `Elective · ${track.semester || "Unassigned"}` : track.semester || "Unassigned"}
                      </span>
                    </div>

                    <div className="flex shrink-0 items-center gap-1.5 self-end sm:self-center">
                      <button
                        type="button"
                        disabled={index === 0}
                        onClick={() => handleMoveSubject(index, -1)}
                        aria-label={`Move ${track.name} up`}
                        className="surface-card flex h-8 w-8 items-center justify-center rounded-lg text-[var(--lj-text-secondary)] transition hover:border-[#7C6FFF]/50 disabled:opacity-35"
                      >
                        <ArrowUp size={14} />
                      </button>
                      <button
                        type="button"
                        disabled={index === visibleSubjects.length - 1}
                        onClick={() => handleMoveSubject(index, 1)}
                        aria-label={`Move ${track.name} down`}
                        className="surface-card flex h-8 w-8 items-center justify-center rounded-lg text-[var(--lj-text-secondary)] transition hover:border-[#7C6FFF]/50 disabled:opacity-35"
                      >
                        <ArrowDown size={14} />
                      </button>
                      <button
                        type="button"
                        onClick={() => startEditSubject(track)}
                        aria-label={`Edit ${track.name}`}
                        className="surface-card flex h-8 w-8 items-center justify-center rounded-lg text-[var(--lj-text-secondary)] transition hover:border-[#7C6FFF]/50"
                      >
                        <Edit3 size={14} />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleRemoveSubject(track)}
                        aria-label={`Remove ${track.name}`}
                        className="surface-card flex h-8 w-8 items-center justify-center rounded-lg text-[var(--lj-text-secondary)] transition hover:border-[#FF7C7C]/60"
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </>
                )}
              </div>
            );
          })}

          <div className="surface-inset flex items-center justify-between rounded-xl px-3.5 py-2.5 opacity-80">
            <div className="flex items-center gap-3">
              <span
                className="h-3 w-3 shrink-0 rounded-full"
                style={{ backgroundColor: GENERAL_SUBJECT_TRACK.accentColor }}
              />
              <span className="text-sm font-medium">
                {GENERAL_SUBJECT_TRACK.name}
              </span>
            </div>
            <span className="tone-neutral rounded-full border px-2.5 py-0.5 text-[11px] font-medium">
              Default
            </span>
          </div>
        </div>
      </section>

      {/* Profile Details */}
      <section className="surface-card rounded-2xl p-6 sm:p-7">
        <div className="border-b border-[var(--lj-border)] pb-4">
          <h2 className="text-xl font-bold">Profile Details</h2>
          <p className="mt-1 text-sm text-[var(--lj-text-secondary)]">
            Personalize your name, semester, and study note shown on the
            dashboard.
          </p>
        </div>

        <form onSubmit={handleSaveProfile} className="mt-5 space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="profile-name"
                className="mb-1.5 block text-xs font-medium text-[var(--lj-text-secondary)]"
              >
                Display name
              </label>
              <input
                id="profile-name"
                type="text"
                value={name}
                onChange={(event) => setName(event.target.value)}
                placeholder="Your name"
                className="surface-inset w-full rounded-xl px-3.5 py-2.5 text-sm outline-none transition placeholder:text-[var(--lj-text-muted)] focus:border-[#7C6FFF]"
              />
            </div>

            <div>
              <label
                htmlFor="profile-semester"
                className="mb-1.5 block text-xs font-medium text-[var(--lj-text-secondary)]"
              >
                Semester / Track
              </label>
              <select
                id="profile-semester"
                value={semesterChoice}
                onChange={(event) => {
                  const value = event.target.value;
                  setSemesterChoice(value);
                  setSemester(value === "other" ? "" : value);
                }}
                className="surface-inset w-full rounded-xl px-3.5 py-2.5 text-sm outline-none transition placeholder:text-[var(--lj-text-muted)] focus:border-[#7C6FFF]"
              >
                <option value="">Choose semester</option>
                {SEMESTERS.map((option) => <option key={option} value={option}>{option.replace(/^./, (letter) => letter.toUpperCase())}</option>)}
                <option value="other">Other / custom track</option>
              </select>
              <p className="mt-2 text-xs leading-5 text-[var(--lj-text-muted)]">Saving a semester adds its official IOE Computer Engineering subjects with the syllabus PDF in each portal.</p>
              {semesterChoice === "other" && <input
                type="text"
                value={semester}
                onChange={(event) => setSemester(event.target.value)}
                placeholder="Enter your track"
                aria-label="Custom semester or track"
                className="surface-inset mt-2 w-full rounded-xl px-3.5 py-2.5 text-sm outline-none transition placeholder:text-[var(--lj-text-muted)] focus:border-[#7C6FFF]"
              />}
            </div>
          </div>

          <div>
            <label
              htmlFor="profile-tagline"
              className="mb-1.5 block text-xs font-medium text-[var(--lj-text-secondary)]"
            >
              Tagline
            </label>
            <textarea
              id="profile-tagline"
              rows={2}
              value={tagline}
              onChange={(event) => setTagline(event.target.value)}
              placeholder="A short note shown under your dashboard greeting..."
              className="surface-inset w-full resize-none rounded-xl px-3.5 py-2.5 text-sm outline-none transition placeholder:text-[var(--lj-text-muted)] focus:border-[#7C6FFF]"
            />
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              className="rounded-xl bg-[var(--lj-primary-deep)] px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-[#4939C3]"
            >
              Save profile
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}
