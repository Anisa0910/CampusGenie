import type { NextFunction, Response } from 'express';
import { isDemoMode } from '../config/env.ts';
import { AppError } from '../middleware/errorHandler.ts';
import type { AuthenticatedRequest } from '../middleware/session.ts';
import {
  getConversationAttachments,
  saveConversationAttachments,
  type CachedAttachment,
} from '../services/chat/attachmentContextStore.ts';
import {
  processAttachmentFile,
  type ProcessedAttachment,
} from '../services/chat/attachmentExtractor.ts';
import {
  appendConversationMessage,
  createUserConversation,
  deleteUserConversation,
  deriveConversationTitle,
  getOwnedConversation,
  listUserConversations,
  renameUserConversation,
  type StoredConversation,
  type StoredMessage,
} from '../services/chat/conversationStore.ts';
import {
  classifyUserTopic,
  getNonAcademicRefusalMessage,
} from '../services/chat/topicGuardService.ts';
import {
  retrieveAcademicDemoContext,
  type StudentAcademicProfile,
} from '../services/demo/academicContextRetriever.ts';
import {
  generateGeminiReply,
  mapGeminiError,
  streamGeminiReply,
} from '../services/gemini/chatService.ts';
import { getGeminiClient } from '../services/gemini/geminiClient.ts';
import {
  answerCampusEventQuestion,
  isCampusEventQuery,
} from '../services/events/eventAssistantService.ts';
import {
  classifyChatRoute,
  generateGroundedCollegeAnswer,
} from '../services/rag/ragRetrievalService.ts';
import {
  validateAttachmentFiles,
  type ChatAttachmentMeta,
} from '../validators/attachmentValidator.ts';
import {
  validateChatRequest,
  validateConversationId,
  validateRenameRequest,
} from '../validators/chatValidator.ts';

function writeSseEvent(res: Response, payload: Record<string, unknown>): void {
  res.write(`data: ${JSON.stringify(payload)}\n\n`);
}

export async function listConversations(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const userId = req.sessionUser?.id;
    if (!userId) {
      throw new AppError('Authentication required.', 401, 'UNAUTHORIZED');
    }
    const rawQuery = typeof req.query.q === 'string' ? req.query.q.slice(0, 120) : undefined;
    const result = await listUserConversations(userId, rawQuery);
    res.status(200).json(result);
  } catch (error) {
    next(error);
  }
}

export async function getConversation(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const userId = req.sessionUser?.id;
    if (!userId) {
      throw new AppError('Authentication required.', 401, 'UNAUTHORIZED');
    }
    const conversationId = validateConversationId(req.params.id);
    const result = await getOwnedConversation(conversationId, userId);
    res.status(200).json(result);
  } catch (error) {
    next(error);
  }
}

export async function renameConversation(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const userId = req.sessionUser?.id;
    if (!userId) {
      throw new AppError('Authentication required.', 401, 'UNAUTHORIZED');
    }
    const conversationId = validateConversationId(req.params.id);
    const { title } = validateRenameRequest(req.body);
    const conversation = await renameUserConversation(conversationId, userId, title);
    res.status(200).json({ conversation });
  } catch (error) {
    next(error);
  }
}

export async function removeConversation(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const userId = req.sessionUser?.id;
    if (!userId) {
      throw new AppError('Authentication required.', 401, 'UNAUTHORIZED');
    }
    const conversationId = validateConversationId(req.params.id);
    await deleteUserConversation(conversationId, userId);
    res.status(200).json({ deleted: true, conversationId });
  } catch (error) {
    next(error);
  }
}

export async function postChatMessage(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const sessionUser = req.sessionUser;
    const userId = sessionUser?.id;
    if (!userId || !sessionUser) {
      throw new AppError('Authentication required.', 401, 'UNAUTHORIZED');
    }
    const studentProfile: StudentAcademicProfile = {
      fullName: sessionUser.fullName,
      course: sessionUser.course,
      semester: sessionUser.semester,
    };

    const rawFiles = Array.isArray(req.files) ? (req.files as Express.Multer.File[]) : [];
    const validatedFiles = validateAttachmentFiles(rawFiles);
    const hasNewAttachments = validatedFiles.length > 0;

    const validated = validateChatRequest(req.body, { hasAttachments: hasNewAttachments });

    if (!getGeminiClient() && !isDemoMode()) {
      throw new AppError(
        'Gemini API key is not configured on the server.',
        503,
        'AI_NOT_CONFIGURED',
      );
    }

    // Validate ownership BEFORE processing/caching any attachment context
    let existingConversation: StoredConversation | null = null;
    let priorMessages: StoredMessage[] = [];

    if (validated.conversationId) {
      const existing = await getOwnedConversation(validated.conversationId, userId);
      existingConversation = existing.conversation;
      priorMessages = existing.messages;
    }

    // Extract text / prepare images strictly in memory before creating a new conversation
    // or opening the SSE stream so corrupted/unreadable files return a clean 400 JSON error.
    let processedNewAttachments: ProcessedAttachment[] = [];
    let newAttachmentMetas: ChatAttachmentMeta[] | undefined;

    if (hasNewAttachments) {
      processedNewAttachments = await Promise.all(
        validatedFiles.map((file) => processAttachmentFile(file)),
      );
      newAttachmentMetas = processedNewAttachments.map((item) => item.meta);
    }

    const isDefaultUploadPrompt =
      hasNewAttachments &&
      validated.message === 'Please analyze and summarize the attached file(s).';

    const existingActiveAttachments: CachedAttachment[] = existingConversation
      ? getConversationAttachments(existingConversation.id, userId)
      : [];

    // STAGE 1: Strict server-side topic classification (ACADEMIC | CAMPUS | UPLOADED_DOCUMENT | NON_ACADEMIC)
    const classification = await classifyUserTopic({
      message: validated.message,
      history: priorMessages,
      hasNewAttachments,
      isDefaultUploadPrompt,
      activeAttachments: existingActiveAttachments,
    });

    const titleSeed = isDefaultUploadPrompt
      ? `File: ${validatedFiles[0].safeName}`
      : validated.message;

    const conversation: StoredConversation =
      existingConversation ?? (await createUserConversation(userId, deriveConversationTitle(titleSeed)));

    // Never persist or cache uploaded files for a restricted NON_ACADEMIC request
    if (classification.category !== 'NON_ACADEMIC' && processedNewAttachments.length > 0) {
      saveConversationAttachments(conversation.id, userId, processedNewAttachments);
    }

    const activeAttachments: CachedAttachment[] =
      classification.category === 'NON_ACADEMIC'
        ? []
        : getConversationAttachments(conversation.id, userId);

    const hasPriorAttachmentMessages = priorMessages.some(
      (msg) => msg.attachments && msg.attachments.length > 0,
    );

    const userMessage = await appendConversationMessage({
      conversationId: conversation.id,
      userId,
      role: 'user',
      content: validated.message,
      attachments:
        classification.category === 'NON_ACADEMIC' ? undefined : newAttachmentMetas,
    });

    // STAGE 2: Enforce category-specific response generation
    let routeDecision: 'restricted' | 'attachment' | 'campus_events' | 'college_knowledge' | 'academic';
    if (classification.category === 'NON_ACADEMIC') {
      routeDecision = 'restricted';
    } else if (classification.category === 'UPLOADED_DOCUMENT') {
      routeDecision = 'attachment';
    } else if (classification.category === 'CAMPUS') {
      const isEventsRequest =
        validated.scope === 'events' ||
        (validated.scope !== 'college' && isCampusEventQuery(validated.message));
      routeDecision = isEventsRequest ? 'campus_events' : 'college_knowledge';
    } else {
      // ACADEMIC (respect explicit caller scope overrides if set)
      if (validated.scope === 'events') {
        routeDecision = 'campus_events';
      } else if (validated.scope === 'college') {
        routeDecision = 'college_knowledge';
      } else if (hasNewAttachments) {
        routeDecision = 'attachment';
      } else {
        // Double-check deterministic college patterns (e.g. timetable/syllabus/course code)
        const fallbackCollegeRoute = classifyChatRoute(validated.message, 'auto');
        routeDecision =
          fallbackCollegeRoute === 'college_knowledge' && activeAttachments.length === 0
            ? 'college_knowledge'
            : 'academic';
      }
    }

    const historyNote =
      routeDecision === 'academic' && hasPriorAttachmentMessages && activeAttachments.length === 0
        ? '\n\n[System note: Earlier uploaded files in this conversation expired from temporary server memory and were not persisted permanently. If the student asks about details from a previously attached file not visible in the prior assistant messages, politely ask them to re-attach the file.]'
        : '';

    const refusalText = getNonAcademicRefusalMessage(validated.language, validated.message);

    if (!validated.stream) {
      let assistantMessage: StoredMessage;
      if (routeDecision === 'restricted') {
        assistantMessage = await appendConversationMessage({
          conversationId: conversation.id,
          userId,
          role: 'assistant',
          content: refusalText,
          answerMode: 'restricted',
        });
      } else if (routeDecision === 'attachment') {
        const reply = await generateGeminiReply({
          prompt: validated.message,
          history: priorMessages,
          language: validated.language,
          attachments: activeAttachments,
        });
        assistantMessage = await appendConversationMessage({
          conversationId: conversation.id,
          userId,
          role: 'assistant',
          content: reply.text,
          answerMode: 'attachment',
        });
      } else if (routeDecision === 'campus_events') {
        const eventResult = await answerCampusEventQuestion({
          question: validated.message,
          language: validated.language,
        });
        assistantMessage = await appendConversationMessage({
          conversationId: conversation.id,
          userId,
          role: 'assistant',
          content: eventResult.answer,
          answerMode: eventResult.answerMode,
        });
      } else if (routeDecision === 'college_knowledge') {
        const ragResult = await generateGroundedCollegeAnswer({
          question: validated.message,
          language: validated.language,
          student: studentProfile,
        });
        assistantMessage = await appendConversationMessage({
          conversationId: conversation.id,
          userId,
          role: 'assistant',
          content: ragResult.answer,
          answerMode: ragResult.answerMode,
          sources: ragResult.citations,
        });
      } else {
        const useActiveDocs = activeAttachments.length > 0;
        let ragAcademicResult = null;
        if (!useActiveDocs) {
          try {
            const checkRag = await generateGroundedCollegeAnswer({
              question: validated.message,
              language: validated.language,
              student: studentProfile,
              isAcademicQuery: true,
            });
            if (checkRag.hasDocumentMatches && checkRag.citations.length > 0) {
              ragAcademicResult = checkRag;
            }
          } catch {
            ragAcademicResult = null;
          }
        }

        if (ragAcademicResult) {
          assistantMessage = await appendConversationMessage({
            conversationId: conversation.id,
            userId,
            role: 'assistant',
            content: ragAcademicResult.answer,
            answerMode: 'college_rag',
            sources: ragAcademicResult.citations,
          });
        } else {
          const demoCtx = useActiveDocs
            ? null
            : await retrieveAcademicDemoContext({
                question: validated.message,
                student: studentProfile,
                mode: 'academic',
              });
          const reply = await generateGeminiReply({
            prompt: `${validated.message}${historyNote}`,
            history: priorMessages,
            previousInteractionId:
              historyNote || useActiveDocs || demoCtx?.hasMatches
                ? undefined
                : conversation.lastInteractionId,
            language: validated.language,
            attachments: useActiveDocs ? activeAttachments : undefined,
            studentContext: studentProfile,
            demoContextXml: demoCtx?.hasMatches ? demoCtx.contextXml : undefined,
          });
          assistantMessage = await appendConversationMessage({
            conversationId: conversation.id,
            userId,
            role: 'assistant',
            content: reply.text,
            answerMode: 'academic',
            sources: demoCtx?.hasMatches ? demoCtx.citations : undefined,
            lastInteractionId: useActiveDocs || demoCtx?.hasMatches ? undefined : reply.interactionId,
          });
        }
      }

      res.status(200).json({
        conversation: {
          ...conversation,
          updatedAt: assistantMessage.createdAt,
        },
        userMessage,
        assistantMessage,
      });
      return;
    }

    res.status(200);
    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    if (typeof res.flushHeaders === 'function') {
      res.flushHeaders();
    }

    writeSseEvent(res, {
      type: 'meta',
      conversation,
      userMessage,
    });

    let clientDisconnected = false;
    req.on('close', () => {
      clientDisconnected = true;
    });

    try {
      let assistantMessage: StoredMessage;

      if (routeDecision === 'restricted') {
        if (!clientDisconnected) {
          writeSseEvent(res, { type: 'delta', text: refusalText });
        }
        assistantMessage = await appendConversationMessage({
          conversationId: conversation.id,
          userId,
          role: 'assistant',
          content: refusalText,
          answerMode: 'restricted',
        });
      } else if (routeDecision === 'attachment') {
        const reply = await streamGeminiReply({
          prompt: validated.message,
          history: priorMessages,
          language: validated.language,
          attachments: activeAttachments,
          onDelta: (text) => {
            if (!clientDisconnected) {
              writeSseEvent(res, { type: 'delta', text });
            }
          },
        });

        assistantMessage = await appendConversationMessage({
          conversationId: conversation.id,
          userId,
          role: 'assistant',
          content: reply.text,
          answerMode: 'attachment',
        });
      } else if (routeDecision === 'campus_events') {
        const eventResult = await answerCampusEventQuestion({
          question: validated.message,
          language: validated.language,
        });

        if (!clientDisconnected) {
          writeSseEvent(res, { type: 'delta', text: eventResult.answer });
        }

        assistantMessage = await appendConversationMessage({
          conversationId: conversation.id,
          userId,
          role: 'assistant',
          content: eventResult.answer,
          answerMode: eventResult.answerMode,
        });
      } else if (routeDecision === 'college_knowledge') {
        const ragResult = await generateGroundedCollegeAnswer({
          question: validated.message,
          language: validated.language,
          student: studentProfile,
        });

        if (!clientDisconnected) {
          writeSseEvent(res, { type: 'delta', text: ragResult.answer });
        }

        assistantMessage = await appendConversationMessage({
          conversationId: conversation.id,
          userId,
          role: 'assistant',
          content: ragResult.answer,
          answerMode: ragResult.answerMode,
          sources: ragResult.citations,
        });
      } else {
        const useActiveDocs = activeAttachments.length > 0;
        let ragAcademicResult = null;
        if (!useActiveDocs) {
          try {
            const checkRag = await generateGroundedCollegeAnswer({
              question: validated.message,
              language: validated.language,
              student: studentProfile,
              isAcademicQuery: true,
            });
            if (checkRag.hasDocumentMatches && checkRag.citations.length > 0) {
              ragAcademicResult = checkRag;
            }
          } catch {
            ragAcademicResult = null;
          }
        }

        if (ragAcademicResult) {
          if (!clientDisconnected) {
            writeSseEvent(res, { type: 'delta', text: ragAcademicResult.answer });
          }
          assistantMessage = await appendConversationMessage({
            conversationId: conversation.id,
            userId,
            role: 'assistant',
            content: ragAcademicResult.answer,
            answerMode: 'college_rag',
            sources: ragAcademicResult.citations,
          });
        } else {
          const demoCtx = useActiveDocs
            ? null
            : await retrieveAcademicDemoContext({
                question: validated.message,
                student: studentProfile,
                mode: 'academic',
              });
          const reply = await streamGeminiReply({
            prompt: `${validated.message}${historyNote}`,
            history: priorMessages,
            previousInteractionId:
              historyNote || useActiveDocs || demoCtx?.hasMatches
                ? undefined
                : conversation.lastInteractionId,
            language: validated.language,
            attachments: useActiveDocs ? activeAttachments : undefined,
            studentContext: studentProfile,
            demoContextXml: demoCtx?.hasMatches ? demoCtx.contextXml : undefined,
            onDelta: (text) => {
              if (!clientDisconnected) {
                writeSseEvent(res, { type: 'delta', text });
              }
            },
          });

          assistantMessage = await appendConversationMessage({
            conversationId: conversation.id,
            userId,
            role: 'assistant',
            content: reply.text,
            answerMode: 'academic',
            sources: demoCtx?.hasMatches ? demoCtx.citations : undefined,
            lastInteractionId: useActiveDocs || demoCtx?.hasMatches ? undefined : reply.interactionId,
          });
        }
      }

      if (!clientDisconnected) {
        writeSseEvent(res, {
          type: 'done',
          conversation: {
            ...conversation,
            updatedAt: assistantMessage.createdAt,
          },
          assistantMessage,
        });
      }
    } catch (streamErr) {
      const mapped = mapGeminiError(streamErr);
      if (!clientDisconnected) {
        writeSseEvent(res, {
          type: 'error',
          code: mapped.code,
          message: mapped.message,
        });
      }
    } finally {
      res.end();
    }
  } catch (error) {
    next(error);
  }
}
