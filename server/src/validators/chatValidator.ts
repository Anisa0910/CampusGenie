import { AppError } from '../middleware/errorHandler.ts';

export type ChatLanguage = 'auto' | 'en' | 'hi' | 'kn' | 'ur';
export type ChatScope = 'auto' | 'general' | 'college' | 'events';

export interface ValidatedChatRequest {
  conversationId?: string;
  message: string;
  language: ChatLanguage;
  scope: ChatScope;
  stream: boolean;
}

const SAFE_ID_REGEX = /^[a-zA-Z0-9_-]{4,64}$/;
const MAX_MESSAGE_LENGTH = 4000;
const MAX_TITLE_LENGTH = 80;

export function validateConversationId(rawId: unknown): string {
  if (typeof rawId !== 'string' || !SAFE_ID_REGEX.test(rawId.trim())) {
    throw new AppError('Invalid conversation ID format.', 400, 'INVALID_CONVERSATION_ID');
  }
  return rawId.trim();
}

export function validateChatRequest(
  body: unknown,
  options?: { hasAttachments?: boolean },
): ValidatedChatRequest {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw new AppError('Invalid request payload.', 400, 'INVALID_REQUEST');
  }

  const record = body as Record<string, unknown>;
  const hasAttachments = Boolean(options?.hasAttachments);

  let trimmedMessage = '';
  if (record.message === undefined || record.message === null) {
    if (!hasAttachments) {
      throw new AppError('Message must be a non-empty string.', 400, 'INVALID_MESSAGE');
    }
  } else if (typeof record.message !== 'string') {
    throw new AppError('Message must be a non-empty string.', 400, 'INVALID_MESSAGE');
  } else {
    trimmedMessage = record.message.trim();
  }

  if (!trimmedMessage) {
    if (hasAttachments) {
      trimmedMessage = 'Please analyze and summarize the attached file(s).';
    } else {
      throw new AppError('Please enter a message before sending.', 400, 'EMPTY_MESSAGE');
    }
  }

  if (trimmedMessage.length > MAX_MESSAGE_LENGTH) {
    throw new AppError(
      `Message exceeds the maximum length of ${MAX_MESSAGE_LENGTH} characters.`,
      400,
      'MESSAGE_TOO_LONG',
    );
  }

  let conversationId: string | undefined;
  if (
    record.conversationId !== undefined &&
    record.conversationId !== null &&
    record.conversationId !== ''
  ) {
    conversationId = validateConversationId(record.conversationId);
  }

  let language: ChatLanguage = 'auto';
  if (record.language !== undefined && record.language !== '') {
    if (
      record.language === 'auto' ||
      record.language === 'en' ||
      record.language === 'hi' ||
      record.language === 'kn' ||
      record.language === 'ur'
    ) {
      language = record.language;
    } else {
      throw new AppError('Unsupported response language.', 400, 'INVALID_LANGUAGE');
    }
  }

  let scope: ChatScope = 'auto';
  if (record.scope !== undefined && record.scope !== '') {
    if (
      record.scope === 'auto' ||
      record.scope === 'general' ||
      record.scope === 'college' ||
      record.scope === 'events'
    ) {
      scope = record.scope;
    } else {
      throw new AppError('Invalid chat scope.', 400, 'INVALID_SCOPE');
    }
  }

  const stream = record.stream !== false && record.stream !== 'false';

  return {
    conversationId,
    message: trimmedMessage,
    language,
    scope,
    stream,
  };
}

export function validateRenameRequest(body: unknown): { title: string } {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw new AppError('Invalid request payload.', 400, 'INVALID_REQUEST');
  }
  const rawTitle = (body as Record<string, unknown>).title;
  if (typeof rawTitle !== 'string') {
    throw new AppError('Conversation title must be a string.', 400, 'INVALID_TITLE');
  }
  const trimmed = rawTitle.trim().replace(/\s+/g, ' ');
  if (!trimmed) {
    throw new AppError('Conversation title cannot be empty.', 400, 'EMPTY_TITLE');
  }
  if (trimmed.length > MAX_TITLE_LENGTH) {
    throw new AppError(
      `Conversation title cannot exceed ${MAX_TITLE_LENGTH} characters.`,
      400,
      'TITLE_TOO_LONG',
    );
  }
  return { title: trimmed };
}
