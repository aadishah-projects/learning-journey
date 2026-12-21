"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { ArrowLeft, ArrowRight, BookOpen, Check, GraduationCap, ListVideo, X } from "lucide-react";
import { SEMESTERS, semesterNumber } from "@/lib/semesters";
import { getIoEComputerEngineeringCourses } from "@/lib/data/ioeComputerEngineering";
import { GENERAL_SUBJECT_TRACK, SUBJECT_ACCENT_PALETTE, type SubjectTrack } from "@/lib/types";
import { TUTORIAL_PLAYLIST_SCOPE } from "@/lib/playlistScopes";
import {
  getImportedPlaylists, getOnboardingStatus, getUserSemester, getUserSubjects,
  setImportedPlaylists, setOnboardingStatus, setUserSemester, setUserSubjects,
  type ImportedPlaylist,
} from "@/lib/storage";

type Step = "welcome" | "semester" | "playlist" | "done";

export default function OnboardingGuide() {
  const [open, setOpen] = useState(false);
  const [tour, setTour] = useState(false);
  const [step, setStep] = useState<Step>("welcome");
  const [destination, setDestination] = useState("/subjects");
  const dialog = useRef<HTMLDialogElement>(null);
  const router = useRouter();

  useEffect(() => {
    const hasExistingSetup = Boolean(getUserSemester() || getImportedPlaylists(TUTORIAL_PLAYLIST_SCOPE).length ||
      getUserSubjects().some((subject) => subject.id !== "general" && subject.id !== "deep-learning"));
    if (!getOnboardingStatus() && !hasExistingSetup) setOpen(true);
    const reopen = () => { setTour(false); setStep("welcome"); setOpen(true); };
    window.addEventListener("learning-open-onboarding", reopen);
    return () => window.removeEventListener("learning-open-onboarding", reopen);
  }, []);

  useEffect(() => {
    if (open && !dialog.current?.open) dialog.current?.showModal();
  }, [open]);

  const close = (status: "completed" | "dismissed") => {
    setOnboardingStatus(status);
    dialog.current?.close();
    setOpen(false);
  };
  const finishAction = (path: string) => {
    setDestination(path);
    setStep("done");
  };
  const go = () => { close("completed"); router.push(destination); };

  if (tour) return <ProductTour onExit={(completed) => {
    setTour(false);
    setOnboardingStatus(completed ? "completed" : "dismissed");
  }} onSetup={() => { setTour(false); setStep("welcome"); setOpen(true); }} />;

  return open ? (
    <dialog ref={dialog} onCancel={(event) => { event.preventDefault(); close("dismissed"); }}
      aria-labelledby="guide-title"
      className="guide-dialog w-[min(92vw,34rem)] max-h-[90dvh] overflow-y-auto rounded-3xl border border-white/10 bg-[#20231f] p-0 text-[#f0efe8] shadow-2xl">
      <div className="p-6 sm:p-8">
        <div className="mb-6 flex items-center justify-between gap-3">
          <span className="text-xs font-semibold uppercase tracking-widest text-[#b6aaff]">Setup guide</span>
          <button type="button" aria-label="Close setup guide" onClick={() => close("dismissed")} className="rounded-full p-2 text-[#b5b8ae] hover:bg-white/10"><X size={20} /></button>
        </div>
        {step === "welcome" && <>
          <h2 id="guide-title" className="text-3xl font-semibold tracking-tight">Make this your study space</h2>
          <p className="mt-3 text-sm leading-6 text-[#b5b8ae]">Start with one task. You can add more subjects and playlists whenever you need them.</p>
          <div className="mt-6 space-y-3">
            <GuideChoice icon={<GraduationCap size={22} />} title="Set up a semester" description="Add your courses and their study portals." onClick={() => setStep("semester")} />
            <GuideChoice icon={<ListVideo size={22} />} title="Import a YouTube playlist" description="Save a course playlist to your tutorial library." onClick={() => setStep("playlist")} />
          </div>
          <button type="button" onClick={() => { dialog.current?.close(); setOpen(false); router.push("/"); setTour(true); }} className="mt-5 inline-flex items-center gap-2 text-sm font-semibold text-[#bcb1ff]">Show me around <ArrowRight size={16} /></button>
          <span aria-hidden="true" className="mx-3 text-[#777b71]">·</span>
          <button type="button" onClick={() => close("dismissed")} className="mt-5 text-sm text-[#b5b8ae] underline underline-offset-4">Skip for now</button>
        </>}
        {step === "semester" && <SemesterSetup onBack={() => setStep("welcome")} onDone={() => finishAction("/subjects")} />}
        {step === "playlist" && <PlaylistSetup onBack={() => setStep("welcome")} onDone={() => finishAction("/tutorial-playlists")} />}
        {step === "done" && <>
          <span className="mb-4 inline-flex rounded-full bg-[#3ee0a0]/15 p-3 text-[#3ee0a0]"><Check size={24} /></span>
          <h2 id="guide-title" className="text-3xl font-semibold">You’re ready to study</h2>
          <p className="mt-3 text-sm leading-6 text-[#b5b8ae]">Your setup is saved. Open your library to explore what you added.</p>
          <button type="button" onClick={go} className="mt-6 inline-flex items-center gap-2 rounded-xl bg-[#6655df] px-4 py-3 font-semibold text-white">Open {destination === "/subjects" ? "subjects" : "playlists"} <ArrowRight size={17} /></button>
          <button type="button" onClick={() => setStep("welcome")} className="mt-4 block text-sm text-[#bcb1ff]">Set up something else</button>
        </>}
      </div>
    </dialog>
  ) : null;
}

const TOUR_STEPS = [
  { target: "dashboard", title: "Your dashboard", text: "See your study activity and return here whenever you want an overview." },
  { target: "subjects", title: "Subject portals", text: "Open Subjects to find your syllabus, materials, notes and flashcards together." },
  { target: "tutorials", title: "Tutorial playlists", text: "Import a YouTube playlist in Tutorials and keep track of its lessons." },
  { target: "setup", title: "Return to setup", text: "Use Setup guide in the sidebar to configure a semester or import a playlist anytime." },
];

function ProductTour({ onExit, onSetup }: { onExit: (completed: boolean) => void; onSetup: () => void }) {
  const pathname = usePathname();
  const [index, setIndex] = useState(0);
  const [rect, setRect] = useState<DOMRect | null>(null);
  const nextButton = useRef<HTMLButtonElement>(null);
  const step = TOUR_STEPS[index];

  useEffect(() => {
    const firstTarget = Array.from(document.querySelectorAll<HTMLElement>(`[data-guide-target="${step.target}"]`))
      .find((element) => element.getBoundingClientRect().width > 0);
    firstTarget?.scrollIntoView({ block: "nearest" });
    const locate = () => {
      const targets = Array.from(document.querySelectorAll<HTMLElement>(`[data-guide-target="${step.target}"]`));
      const target = targets.find((element) => {
        const bounds = element.getBoundingClientRect();
        return bounds.width > 0 && bounds.height > 0 && bounds.bottom > 0 && bounds.top < window.innerHeight;
      });
      setRect(target?.getBoundingClientRect() || null);
    };
    locate();
    nextButton.current?.focus();
    window.addEventListener("resize", locate);
    window.addEventListener("scroll", locate, true);
    return () => {
      window.removeEventListener("resize", locate);
      window.removeEventListener("scroll", locate, true);
    };
  }, [step.target, pathname]);

  useEffect(() => {
    const escape = (event: KeyboardEvent) => { if (event.key === "Escape") onExit(false); };
    window.addEventListener("keydown", escape);
    return () => window.removeEventListener("keydown", escape);
  }, [onExit]);

  return <>
    <div className="pointer-events-none fixed inset-0 z-[70] bg-black/35" aria-hidden="true" />
    {rect && <div aria-hidden="true" className="pointer-events-none fixed z-[71] rounded-xl border-2 border-[#b6aaff] shadow-[0_0_18px_#7c6fff]" style={{ left: rect.left - 3, top: rect.top - 3, width: rect.width + 6, height: rect.height + 6 }} />}
    <section role="dialog" aria-labelledby="tour-title" className="fixed z-[72] max-h-[85dvh] w-[min(90vw,22rem)] overflow-auto rounded-2xl border border-white/15 bg-[#252822] p-5 text-[#f0efe8] shadow-2xl"
      style={rect && rect.right + 370 < window.innerWidth
        ? { left: rect.right + 14, top: Math.max(12, Math.min(rect.top, window.innerHeight - 260)) }
        : { right: 16, bottom: "max(16px, env(safe-area-inset-bottom))" }}>
      <div className="mb-2 flex items-center justify-between text-xs text-[#b6aaff]">
        <span>Quick tour · {index + 1} of {TOUR_STEPS.length}</span>
        <button type="button" aria-label="Exit tour" onClick={() => onExit(false)} className="p-1"><X size={17} /></button>
      </div>
      <h2 id="tour-title" className="text-xl font-semibold">{step.title}</h2>
      <p className="mt-2 text-sm leading-6 text-[#b5b8ae]">{step.text}</p>
      <div className="mt-4 flex flex-wrap items-center gap-3">
        {index > 0 && <button type="button" onClick={() => setIndex(index - 1)} className="text-sm text-[#bcb1ff]">Back</button>}
        <button ref={nextButton} type="button" onClick={() => index === TOUR_STEPS.length - 1 ? onSetup() : setIndex(index + 1)} className="ml-auto rounded-lg bg-[#6655df] px-4 py-2 text-sm font-semibold text-white">{index === TOUR_STEPS.length - 1 ? "Open setup" : "Next"}</button>
      </div>
      {index === TOUR_STEPS.length - 1 && <button type="button" onClick={() => onExit(true)} className="mt-3 text-sm text-[#bcb1ff]">Finish tour</button>}
    </section>
  </>;
}

function GuideChoice({ icon, title, description, onClick }: {
  icon: React.ReactNode; title: string; description: string; onClick: () => void;
}) {
  return <button type="button" onClick={onClick} className="flex w-full items-center gap-4 rounded-2xl border border-white/10 bg-white/[.035] p-4 text-left transition hover:border-[#a598ff] hover:bg-white/[.07]">
    <span className="rounded-xl bg-[#7c6fff]/20 p-3 text-[#bcb1ff]">{icon}</span>
    <span className="flex-1"><span className="block font-semibold">{title}</span><span className="mt-1 block text-sm text-[#b5b8ae]">{description}</span></span>
    <ArrowRight size={18} className="text-[#b5b8ae]" />
  </button>;
}

function BackButton({ onClick }: { onClick: () => void }) {
  return <button type="button" onClick={onClick} className="mb-4 inline-flex items-center gap-2 text-sm text-[#bcb1ff]"><ArrowLeft size={16} /> Back</button>;
}

function SemesterSetup({ onBack, onDone }: { onBack: () => void; onDone: () => void }) {
  const [program, setProgram] = useState<"ioe" | "custom">("ioe");
  const [semester, setSemester] = useState("");
  const [customSemester, setCustomSemester] = useState("");
  const [courses, setCourses] = useState("");
  const [error, setError] = useState("");
  const save = (event: React.FormEvent) => {
    event.preventDefault();
    const label = program === "ioe" ? semester : customSemester.trim();
    const number = semesterNumber(label);
    const additions: SubjectTrack[] = program === "ioe" && number
      ? getIoEComputerEngineeringCourses(number)
      : [...new Set(courses.split("\n").map((name) => name.trim()).filter(Boolean))].map((name, index) => ({
          id: `custom-${Date.now()}-${index}`, name: name.slice(0, 60), semester: label.slice(0, 40),
          kind: "semester", accentColor: SUBJECT_ACCENT_PALETTE[index % SUBJECT_ACCENT_PALETTE.length],
        }));
    if (!label || !additions.length) { setError("Choose a semester and add at least one course."); return; }
    const existing = getUserSubjects().filter((subject) => subject.id !== "general");
    const unique = additions.filter((subject) => !existing.some((item) => item.id === subject.id ||
      (item.name.toLowerCase() === subject.name.toLowerCase() && item.semester === subject.semester)));
    setUserSubjects([...existing, ...unique, GENERAL_SUBJECT_TRACK]);
    setUserSemester(label);
    onDone();
  };
  return <form onSubmit={save}>
    <BackButton onClick={onBack} />
    <h2 id="guide-title" className="text-2xl font-semibold">Set up your semester</h2>
    <p className="mt-2 text-sm leading-6 text-[#b5b8ae]">Choose your program, then add the courses you study.</p>
    <label className="guide-label">Program
      <select value={program} onChange={(event) => { setProgram(event.target.value as "ioe" | "custom"); setError(""); }} className="guide-input">
        <option value="ioe">IOE Computer Engineering</option><option value="custom">Other program</option>
      </select>
    </label>
    {program === "ioe" ? <label className="guide-label">Semester
      <select required value={semester} onChange={(event) => setSemester(event.target.value)} className="guide-input">
        <option value="">Choose semester</option>{SEMESTERS.map((item) => <option key={item} value={item}>{item}</option>)}
      </select>
    </label> : <>
      <label className="guide-label">Semester or term<input required value={customSemester} onChange={(event) => setCustomSemester(event.target.value)} maxLength={40} placeholder="e.g. 7th semester" className="guide-input" /></label>
      <label className="guide-label">Courses, one per line<textarea required value={courses} onChange={(event) => setCourses(event.target.value)} maxLength={2000} placeholder={"Deep Learning\nDatabase Systems"} className="guide-input min-h-24" /></label>
    </>}
    {program === "ioe" && semester && <p className="mt-3 text-sm text-[#b5b8ae]">{getIoEComputerEngineeringCourses(semesterNumber(semester) || 0).length} courses will be added with their syllabuses. You can customize them later.</p>}
    {error && <p role="alert" className="mt-3 text-sm text-[#ff9b9b]">{error}</p>}
    <button type="submit" className="guide-primary">Save semester <ArrowRight size={17} /></button>
  </form>;
}

function PlaylistSetup({ onBack, onDone }: { onBack: () => void; onDone: () => void }) {
  const [url, setUrl] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/youtube-playlist", {
        method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ playlistUrl: url.trim() }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Playlist import failed.");
      const playlist: ImportedPlaylist = { playlistId: data.playlistId, playlistTitle: data.playlistTitle, videos: data.videos, addedAt: Date.now() };
      setImportedPlaylists(TUTORIAL_PLAYLIST_SCOPE, [
        ...getImportedPlaylists(TUTORIAL_PLAYLIST_SCOPE).filter((item) => item.playlistId !== playlist.playlistId), playlist,
      ]);
      onDone();
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Playlist import failed. Try again.");
    } finally { setBusy(false); }
  };
  return <form onSubmit={save}>
    <BackButton onClick={onBack} />
    <h2 id="guide-title" className="text-2xl font-semibold">Import your first playlist</h2>
    <p className="mt-2 text-sm leading-6 text-[#b5b8ae]">Paste a YouTube playlist link, such as a Deep Learning course. Your videos will appear in Tutorials.</p>
    <label className="guide-label">YouTube playlist URL<input required type="url" value={url} onChange={(event) => setUrl(event.target.value)} placeholder="https://youtube.com/playlist?list=…" className="guide-input" /></label>
    {error && <p role="alert" className="mt-3 text-sm text-[#ff9b9b]">{error}</p>}
    <button type="submit" disabled={busy} className="guide-primary"><BookOpen size={17} /> {busy ? "Importing…" : "Import playlist"}</button>
  </form>;
}
