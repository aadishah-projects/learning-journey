import courseRows from "./ioeComputerEngineering.json";
import type { SubjectTrack } from "@/lib/types";
import { SEMESTERS } from "@/lib/semesters";

export interface IoEComputerEngineeringCourse extends SubjectTrack {
  semesterNumber: number;
}

const accents = ["#7C6FFF", "#3EE0A0", "#60BFFF", "#F5C775", "#FF7C7C", "#C084FC"];

export const IOE_COMPUTER_ENGINEERING_COURSES: IoEComputerEngineeringCourse[] = courseRows.map((course, index) => {
  const codeSlug = course.courseCode.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  const titleSlug = course.title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  const semesterNumber = course.semester;
  return {
    id: `ioe-ce-${semesterNumber}-${codeSlug}`,
    name: course.title,
    accentColor: accents[index % accents.length],
    semester: SEMESTERS[semesterNumber - 1],
    semesterNumber,
    kind: /^elective/i.test(course.title) ? "elective" : "semester",
    courseCode: course.courseCode,
    curriculumId: "ioe-computer-engineering",
    syllabusUrl: `/syllabi/computer-engineering/${course.syllabusFile}`,
  };
});

export function getIoEComputerEngineeringCourses(semesterNumber: number): IoEComputerEngineeringCourse[] {
  return IOE_COMPUTER_ENGINEERING_COURSES.filter((course) => course.semesterNumber === semesterNumber);
}
