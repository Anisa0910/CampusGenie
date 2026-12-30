import type {
  AdminAccountRecord,
  AdminAuthStatus,
  AdminKnowledgeDocument,
  AdminRequestRecord,
  AdminRequestStatus,
  ChatMessage,
  ChatStreamEvent,
  ConversationSummary,
  DocumentAccessScope,
  PublicKnowledgeDocument,
  RetrievalMethod,
  SessionUser,
  StorageMode,
} from '../types/chat';
import type {
  AdminCampusEvent,
  EventMutationPayload,
  PublicCampusEvent,
} from '../types/events';
import type { SupportedLanguage, SystemHealthResponse } from '../types/navigation';
import type {
  StoredStudyPlan,
  StudyPlanSchedule,
  StudyPlannerInput,
} from '../types/planner';
import type { NoticeScanResult } from '../types/scanner';

export class ApiClientError extends Error {
  status: number;
  code: string;

  constructor(message: string, status = 500, code = 'REQUEST_FAILED') {
    super(message);
    this.name = 'ApiClientError';
    this.status = status;
    this.code = code;
  }
}

export async function fetchJson<T>(input: RequestInfo | URL, init?: RequestInit): Promise<T> {
  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), 45000);

  try {
    const response = await fetch(input, {
      ...init,
      credentials: 'include',
      signal: init?.signal ?? controller.signal,
      headers: {
        Accept: 'application/json',
        'X-Requested-With': 'CampusGenie',
        ...(init?.headers ?? {}),
      },
    });

    const contentType = response.headers.get('content-type') ?? '';
    const isJson = contentType.includes('application/json');
    const payload = isJson ? await response.json() : null;

    if (!response.ok) {
      const serverMessage =
        payload && typeof payload === 'object' && 'error' in payload
          ? String((payload as { error?: { message?: string } }).error?.message || 'Request failed')
          : `Request failed with status ${response.status}`;
      const serverCode =
        payload && typeof payload === 'object' && 'error' in payload
          ? String((payload as { error?: { code?: string } }).error?.code || 'REQUEST_FAILED')
          : 'REQUEST_FAILED';

      throw new ApiClientError(serverMessage, response.status, serverCode);
    }

    return payload as T;
  } catch (error) {
    if (error instanceof ApiClientError) {
      throw error;
    }
    if (error instanceof DOMException && error.name === 'AbortError') {
      throw new ApiClientError('The server took too long to respond. Please try again.', 408, 'TIMEOUT');
    }
    throw new ApiClientError('Unable to reach the CampusGenie backend server.', 503, 'NETWORK_ERROR');
  } finally {
    window.clearTimeout(timeoutId);
  }
}

export function fetchSystemHealth(): Promise<SystemHealthResponse> {
  return fetchJson<SystemHealthResponse>('/api/health');
}

export function fetchSession(): Promise<{
  authenticated: boolean;
  user: SessionUser | null;
}> {
  return fetchJson('/api/auth/me');
}

export function fetchCurrentAuthUser(): Promise<{
  authenticated: boolean;
  user: SessionUser | null;
}> {
  return fetchJson('/api/auth/me');
}

export function signupStudent(payload: {
  fullName: string;
  email: string;
  studentId: string;
  password: string;
  confirmPassword: string;
  course: 'BCA' | 'BBA' | 'MCA';
  semester: 1 | 2 | 3 | 4 | 5 | 6;
}): Promise<{
  authenticated: boolean;
  user: SessionUser;
  storageMode: StorageMode;
}> {
  return fetchJson('/api/auth/signup', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
}

export function loginStudent(payload: {
  email: string;
  password: string;
  rememberMe: boolean;
}): Promise<{
  authenticated: boolean;
  user: SessionUser;
}> {
  return fetchJson('/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
}

export interface DemoAccountOption {
  id: string;
  fullName: string;
  course: 'BCA' | 'BBA' | 'MCA';
  semester: 1 | 2 | 3 | 4 | 5 | 6;
  isDemo: true;
}

export function fetchDemoAccounts(): Promise<{
  enabled: boolean;
  accounts: DemoAccountOption[];
}> {
  return fetchJson('/api/auth/demo-accounts');
}

export function loginWithDemoAccount(profileId: string): Promise<{
  authenticated: boolean;
  user: SessionUser;
}> {
  return fetchJson('/api/auth/demo-login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ profileId }),
  });
}

export function logoutStudent(): Promise<{
  authenticated: boolean;
  loggedOut: boolean;
}> {
  return fetchJson('/api/auth/logout', {
    method: 'POST',
  });
}

export function requestPasswordReset(email: string): Promise<{
  ok: boolean;
  message: string;
  emailDeliveryConfigured?: boolean;
  previewVerificationCode?: string;
  previewNotice?: string;
}> {
  return fetchJson('/api/auth/forgot-password', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email }),
  });
}

export function confirmPasswordReset(payload: {
  email: string;
  token: string;
  newPassword: string;
  confirmPassword: string;
}): Promise<{
  ok: boolean;
  message: string;
}> {
  return fetchJson('/api/auth/reset-password', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
}

export function fetchConversations(query?: string): Promise<{
  conversations: ConversationSummary[];
  storageMode: StorageMode;
}> {
  const qs = query?.trim() ? `?q=${encodeURIComponent(query.trim())}` : '';
  return fetchJson(`/api/conversations${qs}`);
}

export function fetchConversationById(id: string): Promise<{
  conversation: ConversationSummary;
  messages: ChatMessage[];
  storageMode: StorageMode;
}> {
  return fetchJson(`/api/conversations/${encodeURIComponent(id)}`);
}

export function renameConversationById(
  id: string,
  title: string,
): Promise<{ conversation: ConversationSummary }> {
  return fetchJson(`/api/conversations/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ title }),
  });
}

export function deleteConversationById(id: string): Promise<{
  deleted: boolean;
  conversationId: string;
}> {
  return fetchJson(`/api/conversations/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
}

export function fetchKnowledgeDocuments(params?: {
  category?: string;
  query?: string;
}): Promise<{
  documents: PublicKnowledgeDocument[];
  retrievalMethod: RetrievalMethod;
}> {
  const search = new URLSearchParams();
  if (params?.category && params.category !== 'All') {
    search.set('category', params.category);
  }
  if (params?.query?.trim()) {
    search.set('q', params.query.trim());
  }
  const qs = search.toString();
  return fetchJson(`/api/knowledge/documents${qs ? `?${qs}` : ''}`);
}

export function fetchAdminAuthStatus(): Promise<AdminAuthStatus> {
  return fetchJson('/api/admin/auth/status');
}

export function setupAdminPassword(passcode: string): Promise<{
  authenticated: boolean;
  adminId: string;
  needsSetup: boolean;
}> {
  return fetchJson('/api/admin/auth/setup', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ passcode }),
  });
}

export function loginAdminPassword(passcode: string): Promise<{
  authenticated: boolean;
  adminId: string;
  needsSetup: boolean;
}> {
  return fetchJson('/api/admin/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ passcode }),
  });
}

export function loginAdminDemo(): Promise<{
  authenticated: boolean;
  adminId: string;
  isSuperAdmin?: boolean;
  fullName?: string;
  needsSetup: boolean;
}> {
  return fetchJson('/api/admin/auth/demo-login', {
    method: 'POST',
  });
}

export function loginAdminAccount(payload: {
  email: string;
  password: string;
}): Promise<{
  authenticated: boolean;
  adminId: string;
  isSuperAdmin: boolean;
  email?: string;
  fullName?: string;
  needsSetup: boolean;
}> {
  return fetchJson('/api/admin/auth/login-account', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
}

export function requestAdminAccount(payload: {
  fullName: string;
  email: string;
  department: string;
  reason: string;
  password: string;
  confirmPassword: string;
}): Promise<{
  submitted: boolean;
  message: string;
  request: AdminRequestRecord;
  storageMode: StorageMode;
}> {
  return fetchJson('/api/admin/auth/request', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
}

export function fetchAdminRequests(status?: AdminRequestStatus): Promise<{
  requests: AdminRequestRecord[];
  storageMode: StorageMode;
}> {
  const qs = status ? `?status=${encodeURIComponent(status)}` : '';
  return fetchJson(`/api/admin/requests${qs}`);
}

export function fetchAdminAccounts(): Promise<{
  accounts: AdminAccountRecord[];
  storageMode: StorageMode;
}> {
  return fetchJson('/api/admin/accounts');
}

export function approveAdminRequest(id: string): Promise<{
  approved: boolean;
  request: AdminRequestRecord;
  account: AdminAccountRecord;
}> {
  return fetchJson(`/api/admin/requests/${encodeURIComponent(id)}/approve`, {
    method: 'POST',
  });
}

export function rejectAdminRequest(
  id: string,
  reason?: string,
): Promise<{
  rejected: boolean;
  request: AdminRequestRecord;
}> {
  return fetchJson(`/api/admin/requests/${encodeURIComponent(id)}/reject`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ reason }),
  });
}

export function logoutAdmin(): Promise<{ authenticated: boolean }> {
  return fetchJson('/api/admin/auth/logout', {
    method: 'POST',
  });
}

export function fetchAdminDocuments(): Promise<{
  documents: AdminKnowledgeDocument[];
}> {
  return fetchJson('/api/admin/documents');
}

export function uploadAdminDocument(formData: FormData): Promise<{
  document: AdminKnowledgeDocument;
}> {
  return fetchJson('/api/admin/documents', {
    method: 'POST',
    body: formData,
  });
}

export function updateAdminDocument(
  id: string,
  updates: { isActive?: boolean; accessScope?: DocumentAccessScope },
): Promise<{ document: AdminKnowledgeDocument }> {
  return fetchJson(`/api/admin/documents/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(updates),
  });
}

export function retryAdminDocument(id: string): Promise<{
  document: AdminKnowledgeDocument;
}> {
  return fetchJson(`/api/admin/documents/${encodeURIComponent(id)}/retry`, {
    method: 'POST',
  });
}

export function deleteAdminDocument(id: string): Promise<{
  deleted: boolean;
  documentId: string;
}> {
  return fetchJson(`/api/admin/documents/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
}

export function generateStudyPlan(
  inputs: StudyPlannerInput,
  options?: { regenerate?: boolean; save?: boolean },
): Promise<{
  plan?: StoredStudyPlan;
  inputs: StudyPlannerInput;
  schedule: StudyPlanSchedule;
  disclaimer: string;
}> {
  return fetchJson('/api/planner/generate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      ...inputs,
      regenerate: options?.regenerate ?? false,
      save: options?.save ?? false,
    }),
  });
}

export function listSavedStudyPlans(): Promise<{
  plans: StoredStudyPlan[];
  storageMode: StorageMode;
}> {
  return fetchJson('/api/planner/plans');
}

export function getSavedStudyPlan(id: string): Promise<{
  plan: StoredStudyPlan;
  storageMode: StorageMode;
  disclaimer: string;
}> {
  return fetchJson(`/api/planner/plans/${encodeURIComponent(id)}`);
}

export function saveStudyPlan(payload: {
  inputs: StudyPlannerInput;
  schedule: StudyPlanSchedule;
}): Promise<{
  plan: StoredStudyPlan;
  storageMode: StorageMode;
  disclaimer: string;
}> {
  return fetchJson('/api/planner/plans', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
}

export function updateSavedStudyPlan(
  id: string,
  payload: {
    inputs?: StudyPlannerInput;
    schedule: StudyPlanSchedule;
  },
): Promise<{
  plan: StoredStudyPlan;
  storageMode: StorageMode;
  disclaimer: string;
}> {
  return fetchJson(`/api/planner/plans/${encodeURIComponent(id)}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
}

export function deleteSavedStudyPlan(id: string): Promise<{
  deleted: boolean;
  planId: string;
}> {
  return fetchJson(`/api/planner/plans/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
}

export function fetchPublicEvents(params?: {
  query?: string;
  category?: string;
  timeline?: 'upcoming' | 'past' | 'all';
  tz?: string;
  limit?: number;
}): Promise<{
  events: PublicCampusEvent[];
  storageMode: StorageMode;
  timezone: string;
}> {
  const search = new URLSearchParams();
  if (params?.query?.trim()) {
    search.set('q', params.query.trim());
  }
  if (params?.category && params.category !== 'All') {
    search.set('category', params.category);
  }
  if (params?.timeline) {
    search.set('timeline', params.timeline);
  }
  if (params?.tz) {
    search.set('tz', params.tz);
  }
  if (params?.limit) {
    search.set('limit', String(params.limit));
  }
  const qs = search.toString();
  return fetchJson(`/api/events${qs ? `?${qs}` : ''}`);
}

export function fetchPublicEventById(
  id: string,
  tz = 'Asia/Kolkata',
): Promise<{ event: PublicCampusEvent; timezone: string }> {
  return fetchJson(`/api/events/${encodeURIComponent(id)}?tz=${encodeURIComponent(tz)}`);
}

export function fetchAdminEvents(
  tz = 'Asia/Kolkata',
): Promise<{ events: AdminCampusEvent[]; storageMode: StorageMode }> {
  return fetchJson(`/api/admin/events?tz=${encodeURIComponent(tz)}`);
}

export function createAdminEvent(
  payload: EventMutationPayload,
): Promise<{ event: AdminCampusEvent; storageMode: StorageMode }> {
  return fetchJson('/api/admin/events', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
}

export function updateAdminEvent(
  id: string,
  payload: Partial<EventMutationPayload>,
): Promise<{ event: AdminCampusEvent; storageMode: StorageMode }> {
  return fetchJson(`/api/admin/events/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
}

export function deleteAdminEvent(id: string): Promise<{
  deleted: boolean;
  eventId: string;
}> {
  return fetchJson(`/api/admin/events/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
}

export function analyzeNoticeImage(
  file: File,
  language: SupportedLanguage,
): Promise<{ analysis: NoticeScanResult }> {
  const formData = new FormData();
  formData.append('image', file);
  formData.append('language', language);
  return fetchJson('/api/scanner/analyze', {
    method: 'POST',
    body: formData,
  });
}

export async function streamChatMessage(params: {
  conversationId?: string;
  message: string;
  language: SupportedLanguage;
  files?: File[];
  signal?: AbortSignal;
  onEvent: (event: ChatStreamEvent) => void;
}): Promise<void> {
  const hasFiles = Boolean(params.files && params.files.length > 0);
  let fetchInit: RequestInit;

  if (hasFiles) {
    const formData = new FormData();
    if (params.conversationId) {
      formData.append('conversationId', params.conversationId);
    }
    formData.append('message', params.message);
    formData.append('language', params.language);
    formData.append('stream', 'true');
    for (const file of params.files!) {
      formData.append('files', file, file.name);
    }
    fetchInit = {
      method: 'POST',
      credentials: 'include',
      signal: params.signal,
      headers: {
        Accept: 'text/event-stream, application/json',
        'X-Requested-With': 'CampusGenie',
      },
      body: formData,
    };
  } else {
    fetchInit = {
      method: 'POST',
      credentials: 'include',
      signal: params.signal,
      headers: {
        'Content-Type': 'application/json',
        Accept: 'text/event-stream, application/json',
        'X-Requested-With': 'CampusGenie',
      },
      body: JSON.stringify({
        conversationId: params.conversationId,
        message: params.message,
        language: params.language,
        stream: true,
      }),
    };
  }

  const response = await fetch('/api/chat', fetchInit);

  const contentType = response.headers.get('content-type') ?? '';

  if (!response.ok) {
    let message = `Request failed with status ${response.status}`;
    let code = 'REQUEST_FAILED';
    if (contentType.includes('application/json')) {
      const errBody = (await response.json()) as {
        error?: { message?: string; code?: string };
      };
      message = errBody.error?.message || message;
      code = errBody.error?.code || code;
    }
    throw new ApiClientError(message, response.status, code);
  }

  if (contentType.includes('application/json')) {
    const data = (await response.json()) as {
      conversation: ConversationSummary;
      userMessage: ChatMessage;
      assistantMessage: ChatMessage;
    };
    params.onEvent({
      type: 'meta',
      conversation: data.conversation,
      userMessage: data.userMessage,
    });
    params.onEvent({
      type: 'done',
      conversation: data.conversation,
      assistantMessage: data.assistantMessage,
    });
    return;
  }

  if (!response.body) {
    throw new ApiClientError('Empty response stream from server.', 502, 'EMPTY_STREAM');
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';

  while (true) {
    const { done, value } = await reader.read();
    if (done) {
      break;
    }
    buffer += decoder.decode(value, { stream: true });

    let separatorIndex = buffer.indexOf('\n\n');
    while (separatorIndex !== -1) {
      const rawBlock = buffer.slice(0, separatorIndex);
      buffer = buffer.slice(separatorIndex + 2);

      const dataLines = rawBlock
        .split('\n')
        .filter((line) => line.startsWith('data:'))
        .map((line) => line.slice(5).trim());

      if (dataLines.length > 0) {
        const jsonStr = dataLines.join('\n');
        try {
          const parsed = JSON.parse(jsonStr) as ChatStreamEvent;
          params.onEvent(parsed);
        } catch {
          // Ignore malformed keepalive fragments
        }
      }

      separatorIndex = buffer.indexOf('\n\n');
    }
  }
}
