export const SEMESTERS = [
  "1st semester",
  "2nd semester",
  "3rd semester",
  "4th semester",
  "5th semester",
  "6th semester",
  "7th semester",
  "8th semester",
] as const;

export function semesterNumber(value: string | undefined): number | null {
  const match = value?.match(/(?:^|\D)([1-8])(?:st|nd|rd|th)?(?:\D|$)/i);
  return match ? Number(match[1]) : null;
}

export function sameSemester(left: string | undefined, right: string | undefined): boolean {
  const leftNumber = semesterNumber(left);
  const rightNumber = semesterNumber(right);
  if (leftNumber !== null && rightNumber !== null) return leftNumber === rightNumber;
  return Boolean(left?.trim() && right?.trim() && left.trim().toLowerCase() === right.trim().toLowerCase());
}

export function subjectInSemester(subject: { semester?: string }, semester: string): boolean {
  return semester === "__unassigned__" || !semester
    ? !subject.semester?.trim()
    : sameSemester(subject.semester, semester);
}

export function availableSemesters(subjects: readonly { semester?: string }[], active: string): string[] {
  const result: string[] = [];
  for (const label of [active, ...subjects.map((subject) => subject.semester || "")]) {
    if (label.trim() && !result.some((item) => sameSemester(item, label))) result.push(label.trim());
  }
  return result;
}
