import { ArrowRight, BookOpen, CalendarDays, Layers3, Timer } from "lucide-react";
import { LearningLoop } from "./learning-loop";
import { FeatureCards } from "./feature-cards";
import { Logo } from "./logo";
import { appUrl, creator } from "./site-content";

export default function Home() {
  return <>
    <header className="wrap"><nav className="nav" aria-label="Main navigation">
      <a className="brand" href="#top"><Logo /></a>
      <div className="nav-links"><a href="#features">Features</a><a href="#how">How it works</a><a href="#about">About</a></div>
      <a className="nav-cta" href={appUrl}>Log in <ArrowRight size={15}/></a>
    </nav></header>
    <main id="top">
      <section className="hero wrap">
        <div className="hero-copy"><span className="eyebrow"><i className="live-dot"/> STUDENT STUDY WORKSPACE</span>
          <h1>Your studies, <em>organized.</em></h1>
          <p className="hero-lede">Track video lessons and class topics, plan assignments, connect your notes, and review with flashcards in one workspace.</p>
          <div className="hero-actions"><a className="button button-primary" href={appUrl}>Log in to Learning Journey <ArrowRight size={17}/></a><a className="button button-quiet" href="#features">Explore features ↓</a></div>
        </div>
        <div className="hero-visual"><LearningLoop/></div>
      </section>
      <div className="proof"><div className="wrap proof-inner"><p>YOUR STUDY TOOLS</p><div><span><BookOpen/> Courses</span><b>·</b><span><CalendarDays/> Planning</span><b>·</b><span><Layers3/> Review</span><b>·</b><span><Timer/> Focus</span></div></div></div>
      <FeatureCards/>
      <section className="flow-section" id="how"><div className="wrap flow-wrap">
        <div className="flow-copy"><span className="kicker">HOW IT WORKS</span><h2>From planning to <em>review.</em></h2><p>Set up your subjects, plan your work, and revisit what you learn.</p><a className="text-link" href={appUrl}>Open Learning Journey <ArrowRight size={16}/></a></div>
        <div className="steps">{[["Set up a subject","Organize syllabus topics and attach learning materials."],["Plan your work","Add deadlines and time a task with the focus timer."],["Review your notes","Create flashcards and revisit them through spaced repetition."]].map(([title,copy],i)=><article className="step" key={title}><span className="step-num">0{i+1}</span><div><h3>{title}</h3><p>{copy}</p></div></article>)}</div>
      </div></section>
      <section className="wrap privacy-section" id="about"><div className="creator-card"><div className="creator-photo"><img src="/creator-portrait.webp" alt="Aditya Kumar Shah" width="900" height="675" /></div><div><span className="kicker">ABOUT THE CREATOR</span><h2>{creator.name}</h2><p className="creator-role">{creator.role}</p><p>{creator.bio}</p><a className="text-link" href={creator.portfolioUrl}>Visit my portfolio <ArrowRight size={15}/></a></div></div></section>
      <section className="closing wrap"><span className="kicker">LEARNING JOURNEY</span><h2>Ready to <em>study?</em></h2><a className="button button-primary" href={appUrl}>Log in to Learning Journey <ArrowRight size={17}/></a></section>
    </main>
    <footer className="footer wrap"><a className="brand" href="#top"><Logo /></a><div><a href="#features">Features</a><a href="#about">About</a><a href="#top">Back to top ↑</a></div></footer>
  </>;
}
