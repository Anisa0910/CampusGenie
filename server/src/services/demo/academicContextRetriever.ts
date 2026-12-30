import type {
  AnnouncementDocument,
  CitationMetadata,
  StudentCourse,
  StudentSemester,
  SubjectDocument,
  TimetableDocument,
} from '../../models/types.ts';
import {
  getDemoTimetable,
  listDemoCourses,
  listDemoNotices,
  listDemoSemesters,
  listDemoSubjects,
} from './academicDemoStore.ts';
import { DEMO_DATA_DISCLAIMER } from './demoAcademicData.ts';

export interface StudentAcademicProfile {
  fullName: string;
  course: StudentCourse;
  semester: StudentSemester;
}

export interface RetrievedDemoContext {
  hasMatches: boolean;
  targetCourse: StudentCourse;
  targetSemester: StudentSemester;
  contextXml: string;
  citations: CitationMetadata[];
  matchSummary: string;
}

const STOP_WORDS = new Set([
  'the', 'is', 'are', 'a', 'an', 'of', 'for', 'to', 'in', 'on', 'at', 'by', 'with',
  'and', 'or', 'my', 'me', 'our', 'your', 'this', 'that', 'these', 'those', 'what',
  'which', 'who', 'where', 'when', 'how', 'why', 'can', 'could', 'please', 'tell',
  'give', 'show', 'explain', 'list', 'need', 'want', 'about', 'from', 'help', 'have',
  'has', 'do', 'does', 'did', 'be', 'been', 'will', 'would', 'should', 'some', 'any',
  'all', 'short', 'long', 'detail', 'detailed', 'brief', 'one', 'two', 'three', 'four',
  'five', 'sentence', 'sentences', 'answer', 'question', 'questions',
]);

const ACRONYM_EXPANSIONS: Record<string, string[]> = {
  dbms: ['database', 'management', 'systems', 'sql'],
  os: ['operating', 'systems'],
  cn: ['computer', 'networks'],
  dsa: ['data', 'structures', 'algorithms'],
  ds: ['data', 'structures'],
  oop: ['object', 'oriented', 'java'],
  oops: ['object', 'oriented', 'java'],
  se: ['software', 'engineering'],
  coa: ['computer', 'organization', 'architecture'],
  ai: ['artificial', 'intelligence'],
  ml: ['machine', 'learning'],
  nlp: ['natural', 'language', 'deep', 'learning'],
  rag: ['generative', 'llm', 'rag'],
  hrm: ['human', 'resource', 'management'],
  hr: ['human', 'resource'],
  ob: ['organizational', 'behavior'],
  mis: ['management', 'information', 'systems'],
  seo: ['digital', 'marketing'],
  csr: ['corporate', 'governance', 'esg'],
  iot: ['edge', 'computing', 'iot'],
};

function tokenize(text: string): string[] {
  const rawTokens = text
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, ' ')
    .split(/\s+/)
    .filter((token) => token.length >= 2 && !STOP_WORDS.has(token));

  const expanded = new Set<string>(rawTokens);
  for (const token of rawTokens) {
    const extra = ACRONYM_EXPANSIONS[token];
    if (extra) {
      for (const word of extra) {
        expanded.add(word);
      }
    }
  }
  return [...expanded];
}

function detectExplicitTarget(
  question: string,
  fallbackCourse: StudentCourse,
  fallbackSemester: StudentSemester,
): { course: StudentCourse; semester: StudentSemester; explicitCrossCourse: boolean } {
  const upper = question.toUpperCase();
  let course: StudentCourse = fallbackCourse;
  let explicitCrossCourse = false;

  if (/\bMCA\b/.test(upper)) {
    course = 'MCA';
    explicitCrossCourse = course !== fallbackCourse;
  } else if (/\bBBA\b/.test(upper)) {
    course = 'BBA';
    explicitCrossCourse = course !== fallbackCourse;
  } else if (/\bBCA\b/.test(upper)) {
    course = 'BCA';
    explicitCrossCourse = course !== fallbackCourse;
  }

  let semester: StudentSemester = fallbackSemester;
  const semMatch = question.match(/\b(?:sem(?:ester)?)\s*([1-6])\b/i);
  if (semMatch) {
    const parsed = Number(semMatch[1]);
    if (parsed >= 1 && parsed <= 6) {
      semester = parsed as StudentSemester;
      if (semester !== fallbackSemester) {
        explicitCrossCourse = true;
      }
    }
  }

  return { course, semester, explicitCrossCourse };
}

function wantsOverviewOrSubjects(q: string): boolean {
  return /\b(subjects?|courses?|curriculum|syllabus|units?|credits?|semester|overview|what do i study|my studies|what am i studying|study materials?)\b/i.test(q);
}

function wantsTimetable(q: string): boolean {
  return /\b(timetable|time\s+table|schedule|class\s+timing|classes\s+today|monday|tuesday|wednesday|thursday|friday|weekly\s+plan|routine|room|period)\b/i.test(q);
}

function wantsNotices(q: string): boolean {
  return /\b(notice|notices|announcement|announcements|circular|circulars|reminder|submission|assessment\s+window|orientation|updates?)\b/i.test(q);
}

function wantsNotesOrQuestions(q: string): boolean {
  return /\b(notes?|mcq|mcqs|quiz|practice|important\s+questions?|revision|exam\s+prep|key\s+points?|summary|sample)\b/i.test(q);
}

function wantsOfficialInstitutionalFactNotInDemo(q: string): boolean {
  return /\b(principal|dean|hod|phone\s+number|contact\s+number|hostel\s+fee|mess\s+fee|tuition\s+fee|bus\s+route|transport\s+fee|wifi\s+password|scholarship\s+amount|admission\s+cutoff|exact\s+exam\s+fee|revaluation\s+fee|placement\s+package|salary\s+package|dress\s+code|ragging\s+committee)\b/i.test(q);
}

function scoreSubject(subject: SubjectDocument, tokens: string[], rawLower: string): number {
  let score = 0;
  const codeLower = subject.code.toLowerCase();
  const nameLower = subject.name.toLowerCase();

  if (rawLower.includes(codeLower)) {
    score += 12;
  }
  if (rawLower.includes(nameLower)) {
    score += 10;
  }

  const haystack = [
    subject.code,
    subject.name,
    subject.description,
    ...subject.units.map((u) => `${u.title} ${u.topics.join(' ')}`),
    ...subject.sampleNotes.map((n) => `${n.heading} ${n.summary} ${n.keyPoints.join(' ')}`),
    ...subject.importantQuestions,
    ...subject.practiceMcqs.map((m) => m.question),
  ]
    .join(' ')
    .toLowerCase();

  for (const token of tokens) {
    if (nameLower.includes(token)) {
      score += 4;
    } else if (codeLower.includes(token)) {
      score += 4;
    } else if (haystack.includes(token)) {
      score += 1.5;
    }
  }

  return score;
}

function formatSubjectXml(subject: SubjectDocument, includeFullDetail: boolean): string {
  const unitsText = subject.units
    .map((u) => `  Unit ${u.unitNumber}: ${u.title} (${u.hours}h) — ${u.topics.join('; ')}`)
    .join('\n');

  const lines = [
    `<subject code="${subject.code}" name="${subject.name}" course="${subject.courseCode}" semester="${subject.semesterNumber}" credits="${subject.credits}" type="${subject.subjectType}" label="DEMO DATA">`,
    `Description: ${subject.description}`,
    'Unit-wise Syllabus:',
    unitsText,
  ];

  if (includeFullDetail) {
    lines.push(
      'Study Materials:',
      ...subject.studyMaterials.map((m) => `  - [${m.type}] ${m.title}: ${m.description}`),
      'Sample Notes:',
      ...subject.sampleNotes.map(
        (n) => `  - Unit ${n.unitNumber} (${n.heading}): ${n.summary} Key points: ${n.keyPoints.join(' | ')}`,
      ),
      'Important Questions:',
      ...subject.importantQuestions.map((q, i) => `  ${i + 1}. ${q}`),
      'Practice MCQs:',
      ...subject.practiceMcqs.map(
        (mcq, i) =>
          `  ${i + 1}. ${mcq.question} Options: ${mcq.options.join(', ')} | Answer: ${mcq.correctAnswer} (${mcq.explanation})`,
      ),
    );
  }

  lines.push('</subject>');
  return lines.join('\n');
}

function formatTimetableXml(tt: TimetableDocument): string {
  const byDay = new Map<string, string[]>();
  for (const slot of tt.slots) {
    const line = `${slot.startTime}-${slot.endTime} ${slot.subjectCode} (${slot.subjectName}, ${slot.sessionType}, Room ${slot.room})`;
    const list = byDay.get(slot.day) ?? [];
    list.push(line);
    byDay.set(slot.day, list);
  }
  const body = [...byDay.entries()]
    .map(([day, entries]) => `  ${day}: ${entries.join(' | ')}`)
    .join('\n');
  return [
    `<timetable course="${tt.courseCode}" semester="${tt.semesterNumber}" title="${tt.title}" label="DEMO DATA">`,
    body,
    '</timetable>',
  ].join('\n');
}

function formatNoticesXml(notices: AnnouncementDocument[]): string {
  const body = notices
    .slice(0, 6)
    .map(
      (n) =>
        `  - [${n.courseCode ?? 'ALL'}${n.semesterNumber ? ` Sem ${n.semesterNumber}` : ''} | ${n.category ?? 'General'}] ${n.title}: ${n.body}`,
    )
    .join('\n');
  return `<notices label="DEMO DATA">\n${body}\n</notices>`;
}

export async function retrieveAcademicDemoContext(params: {
  question: string;
  student: StudentAcademicProfile;
  mode: 'college_rag' | 'academic';
}): Promise<RetrievedDemoContext> {
  const { question, student } = params;
  const rawLower = question.toLowerCase();
  const { course: targetCourse, semester: targetSemester } = detectExplicitTarget(
    question,
    student.course,
    student.semester,
  );

  // Never let demo data fabricate official institutional policies/fees/contacts
  if (params.mode === 'college_rag' && wantsOfficialInstitutionalFactNotInDemo(question)) {
    return {
      hasMatches: false,
      targetCourse,
      targetSemester,
      contextXml: '',
      citations: [],
      matchSummary: 'Excluded official-fact query not covered by demo records.',
    };
  }

  const [courses, semesters, targetSubjects, allSubjects, timetable, notices] = await Promise.all([
    listDemoCourses(),
    listDemoSemesters(targetCourse),
    listDemoSubjects({ courseCode: targetCourse, semesterNumber: targetSemester }),
    listDemoSubjects({}),
    getDemoTimetable(targetCourse, targetSemester),
    listDemoNotices({ courseCode: targetCourse, semesterNumber: targetSemester }),
  ]);

  const tokens = tokenize(question);
  const askOverview = wantsOverviewOrSubjects(question);
  const askTimetable = wantsTimetable(question);
  const askNotices = wantsNotices(question);
  const askNotesOrMcq = wantsNotesOrQuestions(question);

  // Rank target course/semester subjects first
  const scoredTarget = targetSubjects
    .map((subject) => ({ subject, score: scoreSubject(subject, tokens, rawLower) }))
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score);

  // Also check explicit mentions across other courses/semesters (e.g. querying "BCA301")
  const explicitCodeMatch = allSubjects.filter((s) =>
    rawLower.includes(s.code.toLowerCase()),
  );

  const selectedSubjects: SubjectDocument[] = [];
  const seenSubjectIds = new Set<string>();

  for (const subj of explicitCodeMatch) {
    if (!seenSubjectIds.has(subj._id)) {
      selectedSubjects.push(subj);
      seenSubjectIds.add(subj._id);
    }
  }
  for (const entry of scoredTarget) {
    if (!seenSubjectIds.has(entry.subject._id) && entry.score >= 2.5) {
      selectedSubjects.push(entry.subject);
      seenSubjectIds.add(entry.subject._id);
    }
  }

  // If asking for overview/subjects/syllabus/notes/MCQs of their semester, include all 4 subjects
  if (selectedSubjects.length === 0 && (askOverview || askNotesOrMcq)) {
    for (const subj of targetSubjects) {
      if (!seenSubjectIds.has(subj._id)) {
        selectedSubjects.push(subj);
        seenSubjectIds.add(subj._id);
      }
    }
  }

  // In academic mode, include lightweight cross-semester match only if student's own semester had zero matches
  if (params.mode === 'academic' && selectedSubjects.length === 0 && tokens.length > 0) {
    const scoredOthers = allSubjects
      .filter((s) => s.courseCode === targetCourse)
      .map((subject) => ({ subject, score: scoreSubject(subject, tokens, rawLower) }))
      .filter((entry) => entry.score >= 5)
      .sort((a, b) => b.score - a.score)
      .slice(0, 2);

    for (const entry of scoredOthers) {
      if (!seenSubjectIds.has(entry.subject._id)) {
        selectedSubjects.push(entry.subject);
        seenSubjectIds.add(entry.subject._id);
      }
    }
  }

  const includeTimetable = askTimetable && Boolean(timetable);
  const includeNotices = askNotices && notices.length > 0;
  const includeSubjects = selectedSubjects.length > 0;

  if (!includeSubjects && !includeTimetable && !includeNotices) {
    return {
      hasMatches: false,
      targetCourse,
      targetSemester,
      contextXml: '',
      citations: [],
      matchSummary: 'No matching demo academic records found.',
    };
  }

  const courseInfo = courses.find((c) => c.code === targetCourse);
  const semInfo = semesters.find((s) => s.semesterNumber === targetSemester);

  const sections: string[] = [
    `<demo_academic_data label="DEMO DATA" official="false" student_course="${student.course}" student_semester="${student.semester}" queried_course="${targetCourse}" queried_semester="${targetSemester}">`,
    `Disclaimer: ${DEMO_DATA_DISCLAIMER}`,
  ];

  if (courseInfo && semInfo) {
    sections.push(
      `Program: ${courseInfo.code} — ${courseInfo.name} | Semester ${semInfo.semesterNumber} (${semInfo.creditsTotal} sample credits) | ${semInfo.overview}`,
    );
  }

  const citations: CitationMetadata[] = [];

  if (includeSubjects) {
    const capped = selectedSubjects.slice(0, 4);
    // Include full notes/MCQs/questions whenever focused on <=2 subjects or explicitly requested
    const includeFullDetail = capped.length <= 2 || askNotesOrMcq;
    for (const subj of capped) {
      sections.push(formatSubjectXml(subj, includeFullDetail));
      citations.push({
        documentId: `demo-${subj._id}`,
        title: `${subj.code} ${subj.name} (DEMO DATA)`,
        category: 'Syllabus',
        sectionTitle: `${subj.courseCode} Semester ${subj.semesterNumber} — DEMO DATA`,
        excerpt: subj.description,
      });
    }
  }

  if (includeTimetable && timetable) {
    sections.push(formatTimetableXml(timetable));
    citations.push({
      documentId: `demo-${timetable._id}`,
      title: timetable.title,
      category: 'Academic Calendar',
      sectionTitle: 'Weekly Sample Timetable — DEMO DATA',
      excerpt: DEMO_DATA_DISCLAIMER,
    });
  }

  if (includeNotices) {
    const relevantNotices = notices.filter(
      (n) =>
        n.isDemoData &&
        (n.courseCode === 'ALL' ||
          (n.courseCode === targetCourse &&
            (!n.semesterNumber || n.semesterNumber === targetSemester))),
    );
    if (relevantNotices.length > 0) {
      sections.push(formatNoticesXml(relevantNotices));
      for (const n of relevantNotices.slice(0, 3)) {
        citations.push({
          documentId: `demo-${n._id ?? 'notice'}`,
          title: n.title,
          category: 'Circular',
          sectionTitle: 'Sample Notice — DEMO DATA',
          excerpt: n.body.slice(0, 220),
        });
      }
    }
  }

  sections.push('</demo_academic_data>');

  return {
    hasMatches: true,
    targetCourse,
    targetSemester,
    contextXml: sections.join('\n\n'),
    citations,
    matchSummary: `Matched ${selectedSubjects.length} subject(s), timetable=${includeTimetable}, notices=${includeNotices} for ${targetCourse} Sem ${targetSemester}.`,
  };
}
