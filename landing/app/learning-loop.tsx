"use client";

import { useEffect, useState } from "react";
import {
  ArrowRight,
  BookOpen,
  CalendarDays,
  Flame,
  Layers3,
  Pause,
  Play,
  Timer,
} from "lucide-react";

const moments = [
  { name: "Plan a session", icon: CalendarDays, eyebrow: "YOUR WEEK", title: "A small plan you can keep", note: "2 tasks · about 40 minutes", accent: "violet" },
  { name: "Learn a lesson", icon: BookOpen, eyebrow: "DEEP LEARNING · DAY 08", title: "Neural Networks: The Basics", note: "Next up · 18 minutes", accent: "blue" },
  { name: "Review an idea", icon: Layers3, eyebrow: "ACTIVE RECALL", title: "Bring the key idea back", note: "A card from your notes", accent: "mint" },
  { name: "See your progress", icon: Flame, eyebrow: "YOUR MOMENTUM", title: "Another day showing up", note: "Your streak keeps growing", accent: "gold" },
];

export function LearningLoop() {
  const [active, setActive] = useState(0);
  const [playing, setPlaying] = useState(true);

  useEffect(() => {
    const preference = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setPlaying(!preference.matches);
    update();
    preference.addEventListener("change", update);
    return () => preference.removeEventListener("change", update);
  }, []);

  useEffect(() => {
    if (!playing) return;
    const timer = window.setInterval(() => setActive((current) => (current + 1) % moments.length), 2800);
    return () => window.clearInterval(timer);
  }, [playing]);

  const item = moments[active];
  const ActiveIcon = item.icon;

  return (
    <div
      className={`journey-scene tone-${item.accent}`}
      role="group"
      aria-label="Interactive example of the Learning Journey study loop"
    >
      <svg className="journey-path" viewBox="0 0 620 410" aria-hidden="true">
        <defs><linearGradient id="path-shift" x1="0" x2="1"><stop stopColor="#8f7afa" /><stop offset=".55" stopColor="#80e2bd" /><stop offset="1" stopColor="#f1c777" /></linearGradient></defs>
        <path className="path-base" d="M95 205 C95 100 190 52 310 52 C430 52 525 105 525 205 C525 310 425 358 310 358 C190 358 95 308 95 205Z" />
        <path className="path-flow" d="M95 205 C95 100 190 52 310 52 C430 52 525 105 525 205 C525 310 425 358 310 358 C190 358 95 308 95 205Z" />
      </svg>
      {moments.map(({ icon: Icon }, index) => <span key={index} aria-hidden="true" className={`journey-node node-${["plan", "learn", "review", "progress"][index]} ${active === index ? "is-current" : ""}`}><Icon /></span>)}
      <div className="journey-center" aria-live="off">
        <div className="journey-window-bar"><span><i /><i /><i /></span><b>EXAMPLE PREVIEW</b><span className="journey-avatar">A</span></div>
        <div className="journey-window-body">
          <span className="journey-current-label"><ActiveIcon size={13} /> {item.eyebrow}</span>
          <div className="journey-copy" key={item.title}>
            <h2>{item.title}</h2>
            <p>{item.note}</p>
          </div>
          <div className="journey-meter"><i style={{ width: `${(active + 1) * 25}%` }} /></div>
          <div className="journey-window-footer"><span><Timer size={13} /> A little at a time</span><span>{active + 1} / 4 <ArrowRight size={13} /></span></div>
        </div>
      </div>
      <div className="journey-controls" aria-label="Choose a preview step">
        <span>Preview:</span>
        {moments.map(({ name }, index) => <button key={name} aria-pressed={active === index} onClick={() => { setActive(index); setPlaying(false); }}>{["Plan", "Learn", "Review", "Progress"][index]}</button>)}
        <button className="preview-play" aria-label={playing ? "Pause preview" : "Play preview"} onClick={() => setPlaying(!playing)}>{playing ? <Pause size={13} /> : <Play size={13} />}</button>
      </div>
    </div>
  );
}
