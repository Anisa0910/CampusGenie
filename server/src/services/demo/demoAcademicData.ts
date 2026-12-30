import type {
  AnnouncementDocument,
  CourseDocument,
  SemesterDocument,
  StudentCourse,
  StudentSemester,
  SubjectDocument,
  TimetableDocument,
  TimetableSlot,
} from '../../models/types.ts';
import { BBA_SUBJECT_BLUEPRINTS } from './bbaSubjects.ts';
import { BCA_SUBJECT_BLUEPRINTS, type SubjectBlueprint } from './bcaSubjects.ts';
import { MCA_SUBJECT_BLUEPRINTS } from './mcaSubjects.ts';

export const DEMO_DATA_LABEL = 'DEMO DATA' as const;
export const DEMO_DATA_DISCLAIMER =
  'DEMO DATA — Sample record generated for hackathon demonstration. Not official university information.';

export interface DemoStudentProfileSpec {
  fullName: string;
  email: string;
  course: StudentCourse;
  semester: StudentSemester;
}

export interface DemoLoginProfileSpec extends DemoStudentProfileSpec {
  id: string;
}

// Passwords are NEVER hardcoded in source code.
// Supply DEMO_STUDENT_PASSWORD via server env var, CLI seed script, or authenticated Admin setup.
export const DEMO_STUDENT_PROFILES: DemoStudentProfileSpec[] = [
  { fullName: 'Aarav Sharma', email: 'aarav.bca1@campusgenie.demo', course: 'BCA', semester: 1 },
  { fullName: 'Kabir Deshmukh', email: 'kabir.bca2@campusgenie.demo', course: 'BCA', semester: 2 },
  { fullName: 'Meera Patil', email: 'meera.bca3@campusgenie.demo', course: 'BCA', semester: 3 },
  { fullName: 'Diya Kulkarni', email: 'diya.bca6@campusgenie.demo', course: 'BCA', semester: 6 },
  { fullName: 'Riya Shah', email: 'riya.bba2@campusgenie.demo', course: 'BBA', semester: 2 },
  { fullName: 'Rahul Verma', email: 'rahul.bba5@campusgenie.demo', course: 'BBA', semester: 5 },
  { fullName: 'Neha Singh', email: 'neha.mca1@campusgenie.demo', course: 'MCA', semester: 1 },
  { fullName: 'Vikram Joshi', email: 'vikram.mca3@campusgenie.demo', course: 'MCA', semester: 3 },
  { fullName: 'Arjun Rao', email: 'arjun.mca4@campusgenie.demo', course: 'MCA', semester: 4 },
];

// Featured hackathon demo login accounts exposed via GET /api/auth/demo-accounts (no passwords/emails sent to client)
export const DEMO_LOGIN_PROFILES: readonly DemoLoginProfileSpec[] = [
  { id: 'demo_aarav_bca1', fullName: 'Aarav Sharma', email: 'aarav.bca1@campusgenie.demo', course: 'BCA', semester: 1 },
  { id: 'demo_meera_bca3', fullName: 'Meera Patil', email: 'meera.bca3@campusgenie.demo', course: 'BCA', semester: 3 },
  { id: 'demo_riya_bba2', fullName: 'Riya Shah', email: 'riya.bba2@campusgenie.demo', course: 'BBA', semester: 2 },
  { id: 'demo_rahul_bba5', fullName: 'Rahul Verma', email: 'rahul.bba5@campusgenie.demo', course: 'BBA', semester: 5 },
  { id: 'demo_neha_mca1', fullName: 'Neha Singh', email: 'neha.mca1@campusgenie.demo', course: 'MCA', semester: 1 },
  { id: 'demo_arjun_mca4', fullName: 'Arjun Rao', email: 'arjun.mca4@campusgenie.demo', course: 'MCA', semester: 4 },
] as const;

const SEMESTER_OVERVIEWS: Record<StudentCourse, Record<StudentSemester, string>> = {
  BCA: {
    1: 'Builds foundational programming logic, digital hardware concepts, discrete mathematics, and lab fluency.',
    2: 'Introduces core data structures, object-oriented Java programming, computer architecture, and structured lab implementation.',
    3: 'Focuses on database management systems, operating systems, computer networks, and applied SQL modeling.',
    4: 'Covers modern web technologies, software engineering methodologies, Python programming, and integrated mini-projects.',
    5: 'Advances into cloud computing, DevOps, AI fundamentals, cyber security, and capstone design.',
    6: 'Completes undergraduate training with mobile development, analytics, NoSQL databases, and final major project defense.',
  },
  BBA: {
    1: 'Establishes core management, financial accounting, microeconomics, and professional communication fundamentals.',
    2: 'Expands into marketing strategy, organizational behavior, business statistics, and cost accounting.',
    3: 'Strengthens human resource management, corporate finance, business law, and management information systems.',
    4: 'Addresses operations and supply chains, research methods, digital marketing, and venture planning.',
    5: 'Integrates strategic management, portfolio analysis, international business, and taxation compliance.',
    6: 'Culminates in business analytics modeling, change leadership, corporate governance, and consulting capstone.',
  },
  MCA: {
    1: 'Builds postgraduate depth in advanced algorithms, enterprise Java design patterns, and database engine internals.',
    2: 'Focuses on full-stack web engineering, distributed operating systems, machine learning, and production labs.',
    3: 'Explores generative AI and RAG systems, Kubernetes cloud-native design, application security, and data pipelines.',
    4: 'Covers deep learning/NLP, software architecture, research methodology, and postgraduate dissertation defense.',
    5: 'Extended industry-track demo covering LLMOps evaluation, distributed big data, product management, and zero-trust security.',
    6: 'Extended capstone demo integrating industry internships, edge/IoT systems, responsible AI governance, and portfolio seminar.',
  },
};

const ALL_BLUEPRINTS: SubjectBlueprint[] = [
  ...BCA_SUBJECT_BLUEPRINTS,
  ...BBA_SUBJECT_BLUEPRINTS,
  ...MCA_SUBJECT_BLUEPRINTS,
];

const ROOM_PREFIX: Record<StudentCourse, string> = {
  BCA: 'CS',
  BBA: 'MG',
  MCA: 'PG',
};

const WEEKDAYS: TimetableSlot['day'][] = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'];
const TIME_WINDOWS: Array<[string, string]> = [
  ['09:00', '10:00'],
  ['10:15', '11:15'],
  ['11:30', '12:30'],
  ['13:30', '14:30'],
];

export interface DemoAcademicDataset {
  courses: CourseDocument[];
  semesters: SemesterDocument[];
  subjects: SubjectDocument[];
  timetables: TimetableDocument[];
  notices: AnnouncementDocument[];
}

function buildSubjectDocument(bp: SubjectBlueprint, now: Date): SubjectDocument {
  const courseId = `course_${bp.courseCode}`;
  const semesterId = `sem_${bp.courseCode}_${bp.semesterNumber}`;
  const id = `subj_${bp.courseCode}_${bp.semesterNumber}_${bp.code}`;

  return {
    _id: id,
    courseId,
    courseCode: bp.courseCode,
    semesterId,
    semesterNumber: bp.semesterNumber,
    code: bp.code,
    name: bp.name,
    credits: bp.credits,
    subjectType: bp.subjectType,
    description: bp.description,
    units: bp.unitTitles.map((title, idx) => ({
      unitNumber: idx + 1,
      title,
      topics: bp.unitTopics[idx],
      hours: idx === 3 ? 10 : 12,
    })),
    studyMaterials: [
      {
        title: `${bp.name} — Core Reference Handbook (DEMO DATA)`,
        type: 'Textbook',
        description: `Sample textbook outline covering units 1–4 for ${bp.courseCode} Semester ${bp.semesterNumber}.`,
      },
      {
        title: `${bp.code} Slide Deck & Lecture Summary (DEMO DATA)`,
        type: 'Lecture Notes',
        description: `Concise revision notes highlighting definitions, examples, and exam focus areas.`,
      },
      {
        title: `${bp.code} ${bp.subjectType === 'Lab' ? 'Practical Worksheet' : 'Practice Workbook'} (DEMO DATA)`,
        type: bp.subjectType === 'Lab' ? 'Lab Manual' : 'Reference',
        description: `Sample exercises, solved walkthroughs, and self-check MCQs.`,
      },
    ],
    sampleNotes: [
      {
        unitNumber: 1,
        heading: `${bp.unitTitles[0]} — Quick Revision`,
        summary: bp.noteSummary,
        keyPoints: bp.notePoints,
      },
      {
        unitNumber: 2,
        heading: `${bp.unitTitles[1]} — Key Takeaways`,
        summary: `Focus on ${bp.unitTopics[1].join(', ')} when preparing short-answer and conceptual questions.`,
        keyPoints: [
          `Connect ${bp.unitTopics[1][0]} to practical ${bp.courseCode} use cases.`,
          `Review sample diagrams or worked examples before internal assessments.`,
        ],
      },
    ],
    importantQuestions: [...bp.importantQuestions],
    practiceMcqs: [...bp.mcq],
    isDemoData: true,
    demoLabel: DEMO_DATA_LABEL,
    disclaimer: DEMO_DATA_DISCLAIMER,
    createdAt: now,
    updatedAt: now,
  };
}

function buildTimetableForSemester(
  courseCode: StudentCourse,
  semesterNumber: StudentSemester,
  subjects: SubjectDocument[],
  now: Date,
): TimetableDocument {
  const slots: TimetableSlot[] = [];
  const roomPrefix = ROOM_PREFIX[courseCode];

  WEEKDAYS.forEach((day, dayIdx) => {
    for (let slotIdx = 0; slotIdx < TIME_WINDOWS.length; slotIdx += 1) {
      const subj = subjects[(dayIdx + slotIdx) % subjects.length];
      const [startTime, endTime] = TIME_WINDOWS[slotIdx];
      const isLab = subj.subjectType === 'Lab' || subj.subjectType === 'Project';
      slots.push({
        day,
        startTime,
        endTime,
        subjectCode: subj.code,
        subjectName: subj.name,
        sessionType: isLab ? 'Lab' : slotIdx === 3 ? 'Tutorial' : 'Lecture',
        room: isLab ? `${roomPrefix}-LAB-${semesterNumber}` : `${roomPrefix}-${semesterNumber}0${(slotIdx % 3) + 1}`,
      });
    }
  });

  return {
    _id: `tt_${courseCode}_${semesterNumber}`,
    courseId: `course_${courseCode}`,
    courseCode,
    semesterId: `sem_${courseCode}_${semesterNumber}`,
    semesterNumber,
    title: `${courseCode} Semester ${semesterNumber} Sample Weekly Timetable (DEMO DATA)`,
    effectiveLabel: 'Sample Academic Term 2026–27 (DEMO DATA)',
    slots,
    isDemoData: true,
    demoLabel: DEMO_DATA_LABEL,
    disclaimer: DEMO_DATA_DISCLAIMER,
    createdAt: now,
    updatedAt: now,
  };
}

function buildDemoNotices(now: Date): AnnouncementDocument[] {
  const dayMs = 24 * 60 * 60 * 1000;
  const notices: AnnouncementDocument[] = [
    {
      _id: 'notice_demo_all_1',
      title: '[DEMO DATA] Sample Internal Assessment Schedule Window',
      body: 'DEMO DATA (Not official university information): Sample internal assessment revision window is scheduled in Week 8 of the demo academic term. Check your course-specific sample subjects and important questions to practice.',
      publishAt: new Date(now.getTime() - 2 * dayMs),
      expiresAt: new Date(now.getTime() + 90 * dayMs),
      status: 'active',
      createdBy: 'demo_seed',
      courseCode: 'ALL',
      category: 'Exam',
      isDemoData: true,
      demoLabel: DEMO_DATA_LABEL,
      disclaimer: DEMO_DATA_DISCLAIMER,
    },
    {
      _id: 'notice_demo_all_2',
      title: '[DEMO DATA] Sample Digital Library Orientation Session',
      body: 'DEMO DATA (Not official university information): An illustrative orientation session demonstrates how students can browse e-books, past question banks, and study guides.',
      publishAt: new Date(now.getTime() - 4 * dayMs),
      expiresAt: new Date(now.getTime() + 90 * dayMs),
      status: 'active',
      createdBy: 'demo_seed',
      courseCode: 'ALL',
      category: 'Academic',
      isDemoData: true,
      demoLabel: DEMO_DATA_LABEL,
      disclaimer: DEMO_DATA_DISCLAIMER,
    },
    {
      _id: 'notice_demo_all_3',
      title: '[DEMO DATA] Sample Hackathon & Innovation Showcase',
      body: 'DEMO DATA (Not official university information): Cross-department student teams from BCA, BBA, and MCA may submit sample project synopses during the demo innovation week.',
      publishAt: new Date(now.getTime() - 1 * dayMs),
      expiresAt: new Date(now.getTime() + 60 * dayMs),
      status: 'active',
      createdBy: 'demo_seed',
      courseCode: 'ALL',
      category: 'Event',
      isDemoData: true,
      demoLabel: DEMO_DATA_LABEL,
      disclaimer: DEMO_DATA_DISCLAIMER,
    },
  ];

  const courseConfigs: Array<{ code: StudentCourse; label: string; semesters: StudentSemester[] }> = [
    { code: 'BCA', label: 'BCA', semesters: [1, 2, 3, 4, 5, 6] },
    { code: 'BBA', label: 'BBA', semesters: [1, 2, 3, 4, 5, 6] },
    { code: 'MCA', label: 'MCA', semesters: [1, 2, 3, 4, 5, 6] },
  ];

  for (const cfg of courseConfigs) {
    for (const sem of cfg.semesters) {
      notices.push({
        _id: `notice_demo_${cfg.code}_sem${sem}`,
        title: `[DEMO DATA] ${cfg.label} Semester ${sem} Study Check-in & Submission Notice`,
        body:
          cfg.code === 'BBA'
            ? `DEMO DATA (Not official university information): Sample ${cfg.label} Semester ${sem} case-study review and internal assignment submission reminder. Review your Semester ${sem} syllabus units and sample MCQs in CampusGenie.`
            : `DEMO DATA (Not official university information): Sample ${cfg.label} Semester ${sem} lab record review and unit test preparation notice. Refer to your Semester ${sem} subjects, notes, and practice MCQs in CampusGenie.`,
        publishAt: new Date(now.getTime() - sem * dayMs),
        expiresAt: new Date(now.getTime() + 120 * dayMs),
        status: 'active',
        createdBy: 'demo_seed',
        courseCode: cfg.code,
        semesterNumber: sem,
        category: sem % 2 === 0 ? 'Lab' : 'Academic',
        isDemoData: true,
        demoLabel: DEMO_DATA_LABEL,
        disclaimer: DEMO_DATA_DISCLAIMER,
      });
    }
  }

  return notices;
}

export function buildDemoAcademicDataset(now = new Date()): DemoAcademicDataset {
  const courses: CourseDocument[] = [
    {
      _id: 'course_BCA',
      code: 'BCA',
      name: 'Bachelor of Computer Applications',
      degreeType: 'Undergraduate',
      durationYears: 3,
      totalSemesters: 6,
      description: 'Three-year undergraduate program covering programming, data structures, databases, web development, cloud, and software projects (DEMO DATA).',
      isDemoData: true,
      demoLabel: DEMO_DATA_LABEL,
      disclaimer: DEMO_DATA_DISCLAIMER,
      createdAt: now,
      updatedAt: now,
    },
    {
      _id: 'course_BBA',
      code: 'BBA',
      name: 'Bachelor of Business Administration',
      degreeType: 'Undergraduate',
      durationYears: 3,
      totalSemesters: 6,
      description: 'Three-year undergraduate program covering management, accounting, marketing, corporate finance, HR, operations, and strategy (DEMO DATA).',
      isDemoData: true,
      demoLabel: DEMO_DATA_LABEL,
      disclaimer: DEMO_DATA_DISCLAIMER,
      createdAt: now,
      updatedAt: now,
    },
    {
      _id: 'course_MCA',
      code: 'MCA',
      name: 'Master of Computer Applications',
      degreeType: 'Postgraduate',
      durationYears: 2,
      totalSemesters: 6,
      description: 'Postgraduate computing curriculum covering advanced algorithms, database internals, distributed systems, AI/RAG, cloud-native engineering, and extended demo industry tracks across Semesters 1–6 (DEMO DATA).',
      isDemoData: true,
      demoLabel: DEMO_DATA_LABEL,
      disclaimer: DEMO_DATA_DISCLAIMER,
      createdAt: now,
      updatedAt: now,
    },
  ];

  const subjects = ALL_BLUEPRINTS.map((bp) => buildSubjectDocument(bp, now));

  const semesters: SemesterDocument[] = [];
  const timetables: TimetableDocument[] = [];
  const semNumbers: StudentSemester[] = [1, 2, 3, 4, 5, 6];

  for (const course of courses) {
    for (const semNum of semNumbers) {
      const semSubjects = subjects.filter(
        (s) => s.courseCode === course.code && s.semesterNumber === semNum,
      );
      const creditsTotal = semSubjects.reduce((sum, s) => sum + s.credits, 0);
      semesters.push({
        _id: `sem_${course.code}_${semNum}`,
        courseId: course._id,
        courseCode: course.code,
        semesterNumber: semNum,
        title: `${course.code} Semester ${semNum}`,
        academicTermLabel: `${semNum % 2 === 1 ? 'Odd' : 'Even'} Semester (DEMO DATA)`,
        creditsTotal,
        overview: SEMESTER_OVERVIEWS[course.code][semNum],
        subjectIds: semSubjects.map((s) => s._id),
        isDemoData: true,
        demoLabel: DEMO_DATA_LABEL,
        disclaimer: DEMO_DATA_DISCLAIMER,
        createdAt: now,
        updatedAt: now,
      });

      timetables.push(buildTimetableForSemester(course.code, semNum, semSubjects, now));
    }
  }

  const notices = buildDemoNotices(now);

  return { courses, semesters, subjects, timetables, notices };
}
