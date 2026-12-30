export type StorageMode = 'mongodb' | 'server_memory';
export type AnswerMode =
  | 'academic'
  | 'restricted'
  | 'general'
  | 'college_rag'
  | 'abstained'
  | 'campus_events'
  | 'attachment';

export interface ChatAttachmentMeta {
  id: string;
  name: string;
  extension: '.pdf' | '.docx' | '.txt' | '.md' | '.png' | '.jpg' | '.jpeg' | '.webp';
  mimeType: string;
  sizeBytes: number;
  kind: 'document' | 'image';
  pageCount?: number;
  charCount?: number;
  truncated?: boolean;
}

export type StudentCourse = 'BCA' | 'BBA' | 'MCA';
export type StudentSemester = 1 | 2 | 3 | 4 | 5 | 6;

export interface SessionUser {
  id: string;
  fullName: string;
  label: string;
  email: string;
  studentId?: string;
  course: StudentCourse;
  semester: StudentSemester;
  role: 'student';
  isDemoAccount: boolean;
  createdAt?: string;
}

export interface ChatCitation {
  id?: string;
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

export interface ChatMessage {
  id: string;
  conversationId?: string;
  role: 'user' | 'assistant';
  content: string;
  answerMode?: AnswerMode;
  createdAt: string;
  isStreaming?: boolean;
  citations?: ChatCitation[];
  sources?: ChatCitation[];
  attachments?: ChatAttachmentMeta[];
}

export interface Conversation {
  id: string;
  userId?: string;
  title: string;
  updatedAt: string;
  createdAt?: string;
  messages: ChatMessage[];
}

export interface ConversationSummary {
  id: string;
  userId?: string;
  title: string;
  updatedAt: string;
  createdAt?: string;
}

export type ChatStreamEvent =
  | {
      type: 'meta';
      conversation: ConversationSummary;
      userMessage: ChatMessage;
    }
  | {
      type: 'delta';
      text: string;
    }
  | {
      type: 'done';
      conversation: ConversationSummary;
      assistantMessage: ChatMessage;
    }
  | {
      type: 'error';
      code: string;
      message: string;
    };

export type DocumentCategory =
  | 'Syllabus'
  | 'Handbook'
  | 'Circular'
  | 'Policy'
  | 'Academic Calendar';

export type DocumentAccessScope = 'approved_campus' | 'admin_only';
export type DocumentProcessingStatus = 'processing' | 'indexed' | 'failed';
export type RetrievalMethod =
  | 'pinecone_integrated'
  | 'atlas_vector_search'
  | 'vector_cosine_and_keyword_fallback';

export interface PublicKnowledgeDocument {
  id: string;
  title: string;
  fileName?: string;
  category: DocumentCategory;
  courseCode?: string;
  semesterNumber?: number;
  subjectCode?: string;
  chunkCount: number;
  version: number;
  createdAt: string;
  updatedAt: string;
}

export interface AdminKnowledgeDocument {
  id: string;
  title: string;
  fileName: string;
  mimeType: string;
  fileSizeBytes: number;
  category: DocumentCategory;
  accessScope: DocumentAccessScope;
  courseCode?: string;
  semesterNumber?: number;
  subjectCode?: string;
  isActive: boolean;
  uploadedBy: string;
  status: DocumentProcessingStatus;
  processingError?: string;
  chunkCount: number;
  version: number;
  createdAt: string;
  updatedAt: string;
}

export interface AdminAuthStatus {
  authenticated: boolean;
  adminId: string | null;
  isSuperAdmin?: boolean;
  email?: string | null;
  fullName?: string | null;
  envConfigured: boolean;
  needsSetup: boolean;
}

export type AdminRequestStatus = 'pending' | 'approved' | 'rejected';

export interface AdminRequestRecord {
  id: string;
  fullName: string;
  email: string;
  department: string;
  reason: string;
  status: AdminRequestStatus;
  reviewedBy?: string;
  reviewedAt?: string;
  rejectionReason?: string;
  createdAt: string;
  updatedAt: string;
}

export interface AdminAccountRecord {
  id: string;
  fullName: string;
  email: string;
  department: string;
  role: 'admin';
  isSuperAdmin: boolean;
  status: 'active' | 'disabled';
  approvedBy: string;
  createdAt: string;
  lastLoginAt?: string;
}
