import type { Metadata } from "next";
import "./live-design.css";
import "./logo.css";

export const metadata: Metadata = {
  title: "Learning Journey — Student study workspace",
  description: "Track lessons, plan assignments, write notes, review flashcards, and time your study sessions.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en"><body>{children}</body></html>;
}
