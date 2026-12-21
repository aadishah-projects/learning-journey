"use client";

import { useCallback, useEffect, useState } from "react";
import { getUserSemester, getUserSubjects, KEYS, setUserSubjects } from "./storage";
import {
  DEFAULT_SUBJECT_TRACKS,
  getSubjectTrack,
  type SubjectTrack,
} from "./types";

export function withSelectedSubjectOption(
  subjects: readonly SubjectTrack[],
  currentSubjectId?: string | null
): SubjectTrack[] {
  if (!currentSubjectId || currentSubjectId === "all") {
    return [...subjects];
  }
  if (subjects.some((track) => track.id === currentSubjectId)) {
    return [...subjects];
  }
  const resolved = getSubjectTrack(currentSubjectId, subjects);
  return [resolved, ...subjects];
}

export function useUserSubjects() {
  const [subjects, setSubjects] = useState<SubjectTrack[]>([
    ...DEFAULT_SUBJECT_TRACKS,
  ]);

  const refresh = useCallback(() => {
    setSubjects(getUserSubjects());
  }, []);

  useEffect(() => {
    refresh();

    const handleHydrated = () => refresh();
    const handleDataUpdated = (event: Event) => {
      const key = (event as CustomEvent<{ key?: string }>).detail?.key;
      if (!key || key === KEYS.USER_SUBJECTS) {
        refresh();
      }
    };

    window.addEventListener("learning-storage-hydrated", handleHydrated);
    window.addEventListener("learning-data-updated", handleDataUpdated);

    return () => {
      window.removeEventListener("learning-storage-hydrated", handleHydrated);
      window.removeEventListener("learning-data-updated", handleDataUpdated);
    };
  }, [refresh]);

  const saveSubjects = useCallback((nextSubjects: SubjectTrack[]) => {
    setUserSubjects(nextSubjects);
    setSubjects(getUserSubjects());
  }, []);

  const getTrack = useCallback(
    (subjectId: string) => getSubjectTrack(subjectId, subjects),
    [subjects]
  );

  return {
    subjects,
    saveSubjects,
    getTrack,
    refresh,
  };
}

export function useUserSemester() {
  const [semester, setSemester] = useState("");
  useEffect(() => {
    const refresh = () => setSemester(getUserSemester());
    const update = (event: Event) => {
      const key = (event as CustomEvent<{ key?: string }>).detail?.key;
      if (!key || key === KEYS.USER_SEMESTER) refresh();
    };
    refresh();
    window.addEventListener("learning-storage-hydrated", refresh);
    window.addEventListener("learning-data-updated", update);
    return () => {
      window.removeEventListener("learning-storage-hydrated", refresh);
      window.removeEventListener("learning-data-updated", update);
    };
  }, []);
  return semester;
}
