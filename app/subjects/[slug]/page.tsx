import SubjectDetail from "./_client";
import { subjects } from "@/lib/data/subjects";

export function generateStaticParams() {
  return subjects.map((subject) => ({
    slug: subject.id,
  }));
}

export default function Page() {
  return <SubjectDetail />;
}

