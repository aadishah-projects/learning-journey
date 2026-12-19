import SubjectWorkspace from "@/components/subjects/SubjectWorkspace";

export default async function SubjectPage({
  params,
}: {
  params: Promise<{ subjectId: string }>;
}) {
  const { subjectId } = await params;
  return <SubjectWorkspace subjectId={subjectId} />;
}
