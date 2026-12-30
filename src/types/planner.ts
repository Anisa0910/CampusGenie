import type { StorageMode } from './chat';
import type { SupportedLanguage } from './navigation';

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
  language?: SupportedLanguage;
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

export interface StoredStudyPlan {
  id: string;
  userId: string;
  inputs: StudyPlannerInput;
  schedule: StudyPlanSchedule;
  createdAt: string;
  updatedAt: string;
  storageMode?: StorageMode;
}
