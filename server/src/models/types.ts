import type { ChatAttachmentMeta } from '../validators/attachmentValidator.ts';

export const COLLECTIONS = {
  users: 'users',
  passwordResetTokens: 'passwordResetTokens',
  conversations: 'conversations',
  messages: 'messages',
  documents: 'documents',
  documentChunks: 'documentChunks',
  events: 'events',
  announcements: 'announcements',
  studyPlans: 'studyPlans',
  adminConfig: 'adminConfig',
  adminAccounts: 'adminAccounts',
  adminRequests: 'adminRequests',
  courses: 'courses',
  semesters: 'semesters',
  subjects: 'subjects',
  timetables: 'timetables',
} as const;

export type UserRole = 'student' | 'admin';
export type StudentCourse = 'BCA' | 'BBA' | 'MCA';
export type StudentSemester = 1 | 2 | 3 | 4 | 5 | 6;

export interface UserDocument {
  _id: string;
  fullName: string;
  email: string;
  studentId?: string;
  passwordHash: string;
  passwordSalt: string;
  course: StudentCourse;
  semester: StudentSemester;
  role: 'student';
  isDemoAccount: boolean;
  tokenVersion: number;
  createdAt: Date;
  updatedAt: Date;
  lastLoginAt?: Date;
}

export type AdminRequestStatus = 'pending' | 'approved' | 'rejected';

export interface AdminRequestDocument {
  _id: string;
  fullName: string;
  email: string;
  department: string;
  reason: string;
  passwordHash: string;
  passwordSalt: string;
  status: AdminRequestStatus;
  reviewedBy?: string;
  reviewedAt?: Date;
  rejectionReason?: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface AdminAccountDocument {
  _id: string;
  fullName: string;
  email: string;
  department: string;
  passwordHash: string;
  passwordSalt: string;
  role: 'admin';
  isSuperAdmin: boolean;
  status: 'active' | 'disabled';
  approvedBy: string;
  createdAt: Date;
  updatedAt: Date;
  lastLoginAt?: Date;
}

export interface PasswordResetTokenDocument {
  _id: string;
  userId: string;
  email: string;
  tokenHash: string;
  expiresAt: Date;
  used: boolean;
  createdAt: Date;
}

export interface CitationMetadata {
  documentId: string;
  title: string;
  fileName?: string;
  category?: string;
  courseCode?: string;
  semesterNumber?: number;
  subjectCode?: string;
  pageNumber?: number;
  sectionTitle?: string;
  uploadedAt?: string;
  excerpt?: string;
}

export type AnswerMode =
  | 'academic'
  | 'restricted'
  | 'general'
  | 'college_rag'
  | 'abstained'
  | 'campus_events'
  | 'attachment';

export interface ConversationDocument {
  _id?: string;
  userId: string;
  title: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface MessageDocument {
  _id?: string;
  conversationId: string;
  role: 'user' | 'assistant';
  content: string;
  answerMode?: AnswerMode;
  sources?: CitationMetadata[];
  attachments?: ChatAttachmentMeta[];
  createdAt: Date;
}

export type DocumentCategory =
  | 'Syllabus'
  | 'Handbook'
  | 'Circular'
  | 'Policy'
  | 'Academic Calendar';

export type DocumentAccessScope = 'approved_campus' | 'admin_only';
export type DocumentProcessingStatus = 'processing' | 'indexed' | 'failed';

export interface KnowledgeDocument {
  _id?: string;
  title: string;
  fileName: string;
  mimeType: string;
  fileSizeBytes: number;
  storageKey: string;
  category: DocumentCategory;
  accessScope: DocumentAccessScope;
  courseCode?: StudentCourse | 'ALL';
  semesterNumber?: StudentSemester;
  subjectCode?: string;
  isActive: boolean;
  uploadedBy: string;
  status: DocumentProcessingStatus;
  processingError?: string;
  chunkCount: number;
  version: number;
  createdAt: Date;
  updatedAt: Date;
}

export interface DocumentChunk {
  _id?: string;
  documentId: string;
  chunkText: string;
  embedding: number[];
  embeddingModel?: string;
  pageNumber?: number;
  sectionTitle?: string;
  chunkIndex: number;
}

export type EventCategory = 'Academic' | 'Technical' | 'Cultural' | 'Sports';
export type EventStatus = 'active' | 'cancelled' | 'archived';

export interface CampusEventDocument {
  _id?: string;
  title: string;
  description: string;
  category: EventCategory;
  startAt: Date;
  endAt?: Date;
  venue: string;
  status: EventStatus;
  isPublic: boolean;
  createdBy: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface AnnouncementDocument {
  _id?: string;
  title: string;
  body: string;
  publishAt: Date;
  expiresAt?: Date;
  status: 'active' | 'archived';
  createdBy: string;
  courseCode?: StudentCourse | 'ALL';
  semesterNumber?: StudentSemester;
  category?: 'Academic' | 'Exam' | 'Event' | 'Administrative' | 'Lab';
  isDemoData?: boolean;
  demoLabel?: 'DEMO DATA';
  disclaimer?: string;
}

export type PlannerWeekday =
  | 'Monday'
  | 'Tuesday'
  | 'Wednesday'
  | 'Thursday'
  | 'Friday'
  | 'Saturday'
  | 'Sunday';

export type SubjectPriority = 'High' | 'Medium' | 'Low';

export interface PlannerSubjectInput {
  subject: string;
  topics: string;
  priority: SubjectPriority;
  examDate?: string;
}

export interface PlannerAvailabilitySlot {
  days: PlannerWeekday[];
  startTime: string;
  endTime: string;
}

export interface StudyPlannerInput {
  course?: string;
  semester?: number;
  subjects: PlannerSubjectInput[];
  availableDays: PlannerWeekday[];
  availableSlots: PlannerAvailabilitySlot[];
  sessionDurationMinutes: number;
  breakDurationMinutes: number;
  weekStarting: string;
  timezone: string;
  language?: 'en' | 'hi' | 'kn';
}

export interface StudySessionItem {
  id: string;
  startTime: string;
  endTime: string;
  subject: string;
  topic: string;
  activity: string;
  revisionTask?: string;
  breakAfterMinutes: number;
}

export interface StudyDaySchedule {
  day: PlannerWeekday;
  sessions: StudySessionItem[];
}

export interface StudyPlanSchedule {
  planTitle: string;
  weekStarting: string;
  timezone: string;
  assumptions: string[];
  days: StudyDaySchedule[];
}

export interface StudyPlanDocument {
  _id?: string;
  userId: string;
  inputs: StudyPlannerInput;
  schedule: StudyPlanSchedule;
  createdAt: Date;
  updatedAt: Date;
}

export interface CourseDocument {
  _id: string;
  code: StudentCourse;
  name: string;
  degreeType: 'Undergraduate' | 'Postgraduate';
  durationYears: number;
  totalSemesters: number;
  description: string;
  isDemoData: true;
  demoLabel: 'DEMO DATA';
  disclaimer: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface SemesterDocument {
  _id: string;
  courseId: string;
  courseCode: StudentCourse;
  semesterNumber: StudentSemester;
  title: string;
  academicTermLabel: string;
  creditsTotal: number;
  overview: string;
  subjectIds: string[];
  isDemoData: true;
  demoLabel: 'DEMO DATA';
  disclaimer: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface SubjectUnit {
  unitNumber: number;
  title: string;
  topics: string[];
  hours: number;
}

export interface StudyMaterialItem {
  title: string;
  type: 'Textbook' | 'Lecture Notes' | 'Lab Manual' | 'Reference' | 'Video Guide';
  description: string;
}

export interface SampleNoteItem {
  unitNumber: number;
  heading: string;
  summary: string;
  keyPoints: string[];
}

export interface PracticeMcqItem {
  question: string;
  options: [string, string, string, string];
  correctAnswer: string;
  explanation: string;
}

export interface SubjectDocument {
  _id: string;
  courseId: string;
  courseCode: StudentCourse;
  semesterId: string;
  semesterNumber: StudentSemester;
  code: string;
  name: string;
  credits: number;
  subjectType: 'Core' | 'Lab' | 'Elective' | 'Project';
  description: string;
  units: SubjectUnit[];
  studyMaterials: StudyMaterialItem[];
  sampleNotes: SampleNoteItem[];
  importantQuestions: string[];
  practiceMcqs: PracticeMcqItem[];
  isDemoData: true;
  demoLabel: 'DEMO DATA';
  disclaimer: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface TimetableSlot {
  day: 'Monday' | 'Tuesday' | 'Wednesday' | 'Thursday' | 'Friday';
  startTime: string;
  endTime: string;
  subjectCode: string;
  subjectName: string;
  sessionType: 'Lecture' | 'Lab' | 'Tutorial' | 'Seminar';
  room: string;
}

export interface TimetableDocument {
  _id: string;
  courseId: string;
  courseCode: StudentCourse;
  semesterId: string;
  semesterNumber: StudentSemester;
  title: string;
  effectiveLabel: string;
  slots: TimetableSlot[];
  isDemoData: true;
  demoLabel: 'DEMO DATA';
  disclaimer: string;
  createdAt: Date;
  updatedAt: Date;
}
