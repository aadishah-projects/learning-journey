"use client";

import { useState } from "react";
import { BookOpen, CalendarDays, NotebookPen, Layers3, Timer, Cloud, ArrowRight, ArrowLeft } from "lucide-react";

const features = [
  { label: "Courses & subjects", icon: BookOpen, title: "Track lessons and class topics", description: "Follow the CampusX deep-learning course or import a YouTube playlist. Organize subject topics and their PDFs, slides, and video links.", steps: [
    ["Organize a subject", "Group topics by chapter and attach the materials you use in class."],
    ["Mark a lesson complete", "Check off watched lessons to keep your course progress up to date."]
  ], graphic: "course" },
  { label: "Assignments", icon: CalendarDays, title: "Manage deadlines and tasks", description: "Add assignments with due dates and see which tasks need attention in your planner.", steps: [
    ["Add an assignment", "Enter a task and its due date in the planner."],
    ["Review your deadlines", "Use the planner to see upcoming work and mark tasks complete."]
  ], graphic: "plan" },
  { label: "Notes vault", icon: NotebookPen, title: "Write and connect notes", description: "Write Markdown notes for your subjects, link related notes, and find them again by tag.", steps: [
    ["Write a note", "Capture a concept in Markdown in your notes vault."],
    ["Link related ideas", "Connect notes with wiki links and organize them with tags."]
  ], graphic: "note" },
  { label: "Flashcards", icon: Layers3, title: "Review with spaced repetition", description: "Create flashcards from your notes and rate each answer to schedule future reviews.", steps: [
    ["Create a card", "Turn a concept from your notes into a question and answer."],
    ["Rate your recall", "Your rating helps determine when the card comes back for review."]
  ], graphic: "cards" },
  { label: "Pomodoro & reports", icon: Timer, title: "Time your focus sessions", description: "Link a Pomodoro session to a task and review your focus time, session history, and study consistency.", steps: [
    ["Start a focus session", "Choose a task and run the Pomodoro timer."],
    ["Review your activity", "See recorded focus sessions and consistency reports."]
  ], graphic: "focus" },
  { label: "Backup & sync", icon: Cloud, title: "Choose how progress is saved", description: "Keep progress in your browser, export and restore a backup, or sign in with Google to sync.", steps: [
    ["Save locally", "Your study data is stored in your browser."],
    ["Back up or sync", "Export a backup to restore later, or use Google sign-in for sync."]
  ], graphic: "backup" }
];



function PreviewGraphic({ kind, step }: { kind: string; step: number }) {
  if (kind === "course") return <div className="visual-progress"><span>Lesson progress</span><b>{step ? "12 / 84" : "11 / 84"}</b><i><em style={{width: step ? "14.3%" : "13.1%"}}/></i></div>;
  if (kind === "plan") return <div className="visual-week">{["M","T","W","T","F","S","S"].map((d,i)=><div key={i}><span>{d}</span><i className={i === (step ? 3 : 2) ? "highlight" : ""}/></div>)}</div>;
  if (kind === "note") return <div className="visual-lines"><i/><i/><i/><i/></div>;
  if (kind === "cards") return <div className="visual-stack"><Layers3 size={25}/><span>{step ? "Answer side" : "Question side"}</span></div>;
  if (kind === "focus") return <div className="visual-timer"><svg viewBox="0 0 44 44"><circle cx="22" cy="22" r="18" fill="none" stroke="#3c3b4d" strokeWidth="3"/><circle cx="22" cy="22" r="18" fill="none" stroke="#a795ff" strokeWidth="3" strokeDasharray={step ? "113 113" : "82 113"} strokeLinecap="round" transform="rotate(-90 22 22)"/></svg><span>{step ? "Session recorded" : "Focus session"}</span></div>;
  return <div className="visual-sync"><Cloud size={25}/><span>{step ? "Backup and sync options" : "Saved in browser"}</span></div>;
}

function Illustration({ kind, step }: { kind: string; step: number }) {
  const examples: Record<string, { heading: string; rows: [string, string][] }> = {
    course: { heading: step ? "Course progress" : "Subject workspace", rows: step
      ? [["Deep Learning", "CampusX · 12 of 84 lessons"], ["Lesson marked complete", "Course progress updated"]]
      : [["Algorithms", "Subject"], ["Graph traversal", "Chapter topic"], ["Lecture slides", "Attached material"]] },
    plan: { heading: step ? "Upcoming deadlines" : "Assignment planner", rows: step
      ? [["Algorithms assignment", "Due tomorrow"], ["Lab report", "Due later this week"]]
      : [["Algorithms assignment", "Task name"], ["Tomorrow", "Due date"], ["Add to planner", "Assignment"]] },
    note: { heading: step ? "Linked notes" : "Markdown notes", rows: step
      ? [["Graph traversal", "Current note"], ["[[Graph algorithms]]", "Related note"], ["# algorithms", "Tag"]]
      : [["Graph traversal", "Note title"], ["Breadth-first search visits neighboring nodes first.", "Note content"]] },
    cards: { heading: step ? "Review a flashcard" : "Create a flashcard", rows: step
      ? [["What is a graph?", "Question"], ["Vertices and edges", "Answer"], ["Rate your recall", "Schedule the next review"]]
      : [["What is a graph?", "Front"], ["Vertices and edges", "Back"]] },
    focus: { heading: step ? "Focus reports" : "Pomodoro timer", rows: step
      ? [["Completed session", "Focus history"], ["Study consistency", "Activity report"]]
      : [["25:00", "Focus session"], ["Algorithms assignment", "Linked task"]] },
    backup: { heading: step ? "Backup & sync" : "Local storage", rows: step
      ? [["Export backup", "Save a file"], ["Restore backup", "Load a saved file"], ["Google sign-in", "Sync progress"]]
      : [["Browser storage", "Study progress saved locally"]] }
  };
  const example = examples[kind];
  return <div className="large-preview" aria-hidden="true">
    <div className="preview-bar"><span><i/><i/><i/></span> EXAMPLE PREVIEW</div>
    <div className="preview-body" key={example.heading}>
      <h3>{example.heading}</h3>
      <PreviewGraphic kind={kind} step={step}/>
      {example.rows.map(([name, note], i)=><div className="preview-row" key={name}><span className="preview-index">0{i+1}</span><div><b>{name}</b><small>{note}</small></div></div>)}
    </div>
  </div>;
}

export function FeatureCards() {
  const [active, setActive] = useState(0);
  const [step, setStep] = useState(0);
  const feature = features[active];
  const Icon = feature.icon;
  function select(index: number) {
    setActive(index);
    setStep(0);
  }
  return <section className="feature-showcase" id="features" aria-label="Feature showcase">
    <div className="showcase-inner">
      <div className="showcase-top"><span className="kicker">WHAT YOU CAN DO</span><span className="showcase-count">0{active + 1} / 0{features.length}</span></div>
      <div className="showcase-slide" key={feature.label}>
        <div className="showcase-copy">
          <div className="showcase-label"><span><Icon size={23}/></span>{feature.label}</div>
          <h2>{feature.title}</h2>
          <p>{feature.description}</p>
          <div className="showcase-steps" aria-label="Explore this feature">
            {feature.steps.map(([title], i)=><button key={title} aria-pressed={step === i} onClick={()=>setStep(i)}>{title}</button>)}
          </div>
          <div className="showcase-explanation" aria-live="polite">{feature.steps[step][1]}</div>
        </div>
        <Illustration kind={feature.graphic} step={step}/>
      </div>
      <div className="showcase-nav">
        <div className="showcase-dots" aria-label="Choose a feature">
          {features.map((item,i)=><button key={item.label} aria-label={item.label} aria-pressed={i === active} onClick={()=>select(i)}>{String(i+1).padStart(2,"0")}</button>)}
        </div>
        <div className="showcase-arrows">
          <button disabled={active === 0} onClick={()=>select(active-1)} aria-label="Previous feature"><ArrowLeft size={20}/></button>
          <button disabled={active === features.length-1} onClick={()=>select(active+1)} aria-label="Next feature"><span>Next feature</span><ArrowRight size={20}/></button>
        </div>
      </div>
    </div>
  </section>;
}
