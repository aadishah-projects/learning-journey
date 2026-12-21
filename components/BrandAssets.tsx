import Image from "next/image";

export function BrandLogo({ variant = "horizontal", className = "" }: {
  variant?: "horizontal" | "symbol" | "stacked";
  className?: string;
}) {
  if (variant === "horizontal") return <span className={`brand-horizontal ${className}`}>
    <Image src="/brand/logos/horizontal.svg" alt="Learning Journey" width={320} height={64} unoptimized className="brand-on-dark" />
    <Image src="/brand/logos/dark.svg" alt="Learning Journey" width={320} height={64} unoptimized className="brand-on-light" />
  </span>;
  if (variant === "stacked") return <span className={`brand-horizontal brand-stacked ${className}`}>
    <Image src="/brand/logos/stacked.svg" alt="Learning Journey" width={240} height={128} unoptimized className="brand-on-dark" />
    <Image src="/brand/logos/stacked-light.svg" alt="Learning Journey" width={240} height={128} unoptimized className="brand-on-light" />
  </span>;
  const size = [64, 64];
  return <Image src={`/brand/logos/${variant}.svg`} alt={variant === "symbol" ? "Learning Journey" : "Learning Journey"}
    width={size[0]} height={size[1]} unoptimized className={`brand-logo-${variant} ${className}`} />;
}

export type BrandIllustration = "welcome" | "semester" | "subjects" | "materials" | "tutorials" |
  "notes" | "flashcards" | "progress" | "focus" | "celebration";

export function BrandArt({ name, className = "" }: { name: BrandIllustration; className?: string }) {
  return <Image src={`/brand/illustrations/${name}.svg`} alt="" aria-hidden="true"
    width={320} height={220} unoptimized className={`brand-art ${className}`} />;
}

export const achievementArtwork: Record<string, string> = {
  first: "first-completed-lesson",
  first_subject: "first-subject",
  first_note: "first-note",
  first_flashcard: "first-flashcard",
  first_playlist: "first-playlist",
  semester_completion: "semester-completion",
  streak_7: "study-streak-7",
  streak_30: "study-streak-30",
};

export function BadgeArt({ name, className = "" }: { name: string; className?: string }) {
  const artwork = achievementArtwork[name];
  if (!artwork) return null;
  return <Image src={`/brand/badges/${artwork}.svg`} alt="" aria-hidden="true"
    width={48} height={48} unoptimized className={`brand-badge ${className}`} />;
}
