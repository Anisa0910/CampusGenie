import { AppError } from '../../middleware/errorHandler.ts';
import type { AnswerMode } from '../../models/types.ts';
import type { ChatLanguage } from '../../validators/chatValidator.ts';
import { validateEventLookupArgs } from '../../validators/eventValidator.ts';
import { buildAutoLanguageInstruction } from '../chat/languageDetection.ts';
import { mapGeminiError } from '../gemini/chatService.ts';
import { CAMPUSGENIE_CHAT_MODEL, getGeminiClient } from '../gemini/geminiClient.ts';
import { queryPublicEvents, type PublicCampusEvent } from './eventStore.ts';

const EVENT_CHAT_PATTERNS: RegExp[] = [
  /\b(event|events|workshop|workshops|seminar|seminars|hackathon|hackathons|fest|symposium|webinar|meetup|talk|conclave)\b/i,
  /\b(upcoming|this\s+week|this\s+month|today'?s|tomorrow'?s)\s+(?:campus\s+)?(?:events?|activities|workshops?|seminars?|fests?)\b/i,
  /\b(sports\s+meet|cultural\s+night|tech\s+fest|guest\s+lecture)\b/i,
  /(?:कार्यक्रम|इवेंट|वर्कशॉप|सेमिनार|हैकाथॉन|ಕಾರ್ಯಕ್ರಮ|ಕಾರ್ಯಾಗಾರ|ಹ್ಯಾಕಥಾನ್)/u,
];

const DOCUMENT_OVERRIDE_PATTERNS: RegExp[] = [
  /\b(syllabus|handbook|circular|policy|exam\s+rule|attendance|library\s+fine|grading|passing\s+marks)\b/i,
];

export function isCampusEventQuery(message: string): boolean {
  if (DOCUMENT_OVERRIDE_PATTERNS.some((p) => p.test(message))) {
    return false;
  }
  return EVENT_CHAT_PATTERNS.some((p) => p.test(message));
}

const EVENT_TOOL_DECLARATIONS = [
  {
    type: 'function' as const,
    name: 'getUpcomingEvents',
    description:
      'Retrieve active, public campus events from the CampusGenie database. Use Asia/Kolkata (UTC+05:30) date boundaries when filtering by dates. Do not invent events if none are returned.',
    parameters: {
      type: 'object',
      properties: {
        fromDate: {
          type: 'string',
          description:
            'Optional inclusive start date/datetime (YYYY-MM-DD or ISO-8601). Defaults to the current date/time when omitted.',
        },
        toDate: {
          type: 'string',
          description: 'Optional inclusive end date/datetime (YYYY-MM-DD or ISO-8601).',
        },
        category: {
          type: 'string',
          enum: ['Academic', 'Technical', 'Cultural', 'Sports'],
          description: 'Optional campus event category filter.',
        },
        searchText: {
          type: 'string',
          description: 'Optional plain-text keyword to match event titles, descriptions, or venues.',
        },
        limit: {
          type: 'integer',
          description: 'Maximum number of events to return (1 to 20).',
        },
        timeline: {
          type: 'string',
          enum: ['upcoming', 'past', 'all'],
          description:
            'Set to "upcoming" by default, "past" only if the student explicitly asks about past/previous events, or "all" when a custom date range spans both.',
        },
      },
    },
  },
];

const EVENT_TIMEOUT_MS = 45000;

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new AppError('Campus events lookup timed out. Please try again.', 504, 'AI_TIMEOUT'));
    }, ms);

    promise
      .then((value) => {
        clearTimeout(timer);
        resolve(value);
      })
      .catch((err) => {
        clearTimeout(timer);
        reject(err);
      });
  });
}

export async function executeAllowlistedEventTool(
  toolName: string,
  rawArguments: unknown,
): Promise<{
  ok: boolean;
  events: PublicCampusEvent[];
  timezone: string;
  error?: string;
}> {
  if (toolName !== 'getUpcomingEvents') {
    return {
      ok: false,
      events: [],
      timezone: 'Asia/Kolkata',
      error: `Function "${toolName}" is not allowlisted.`,
    };
  }

  try {
    const validatedArgs = validateEventLookupArgs(rawArguments);
    const result = await queryPublicEvents(validatedArgs);
    return {
      ok: true,
      events: result.events,
      timezone: result.timezone,
    };
  } catch (err) {
    if (err instanceof AppError && err.code === 'DATABASE_UNAVAILABLE') {
      throw err;
    }
    return {
      ok: false,
      events: [],
      timezone: 'Asia/Kolkata',
      error: err instanceof Error ? err.message : 'Invalid event lookup arguments.',
    };
  }
}

export interface EventChatAnswerResult {
  answer: string;
  answerMode: AnswerMode;
  matchedEvents: PublicCampusEvent[];
  toolCalled: boolean;
}

export async function answerCampusEventQuestion(params: {
  question: string;
  language: ChatLanguage;
}): Promise<EventChatAnswerResult> {
  const ai = getGeminiClient();
  if (!ai) {
    throw new AppError(
      'Gemini API key is not configured on the server.',
      503,
      'AI_NOT_CONFIGURED',
    );
  }

  const nowIst = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());

  const systemInstruction = [
    'You are CampusGenie Campus Events Assistant.',
    `Today's date in Asia/Kolkata (IST) is ${nowIst}.`,
    'ALWAYS call the getUpcomingEvents tool before answering questions about campus events, workshops, seminars, hackathons, or dates.',
    'STRICT TRUTHFULNESS RULE: Only report events returned by getUpcomingEvents. Never invent or guess event names, dates, times, or venues.',
    'If getUpcomingEvents returns 0 matching events, clearly and honestly tell the student that no matching active campus events were found in the database.',
    'Display dates and times in Asia/Kolkata (IST) clearly alongside venue and category.',
    buildAutoLanguageInstruction({
      requestedLanguage: params.language,
      latestMessage: params.question,
    }),
  ].join('\n');

  try {
    const interaction1 = await withTimeout(
      ai.interactions.create({
        model: CAMPUSGENIE_CHAT_MODEL,
        input: params.question,
        system_instruction: systemInstruction,
        tools: EVENT_TOOL_DECLARATIONS,
        store: false,
      }),
      EVENT_TIMEOUT_MS,
    );

    const functionCalls = (interaction1.steps ?? []).filter(
      (step): step is Extract<typeof step, { type: 'function_call' }> =>
        step.type === 'function_call',
    );

    if (functionCalls.length === 0) {
      // Fallback: execute a safe server-side lookup so we never answer event questions ungrounded
      const fallback = await executeAllowlistedEventTool('getUpcomingEvents', {
        timeline: 'upcoming',
        limit: 10,
      });
      if (fallback.events.length === 0) {
        return {
          answer:
            'No matching active campus events are currently scheduled in the CampusGenie database.',
          answerMode: 'campus_events',
          matchedEvents: [],
          toolCalled: false,
        };
      }

      const groundedSynthesis = await withTimeout(
        ai.interactions.create({
          model: CAMPUSGENIE_CHAT_MODEL,
          system_instruction: systemInstruction,
          store: false,
          input: [
            {
              type: 'user_input',
              content: [
                {
                  type: 'text',
                  text: [
                    `Student question: ${params.question}`,
                    `Database lookup result (Asia/Kolkata): ${JSON.stringify(fallback.events)}`,
                    'Answer strictly using only the matching events above. If none match the question, state clearly that no matching active campus events were found.',
                  ].join('\n\n'),
                },
              ],
            },
          ],
        }),
        EVENT_TIMEOUT_MS,
      );

      const deterministicList = fallback.events
        .map((e) => `- ${e.title} (${e.category}) — ${e.startAtFormatted} (${e.timezone}) at ${e.venue}`)
        .join('\n');

      return {
        answer: groundedSynthesis.output_text?.trim() || deterministicList,
        answerMode: 'campus_events',
        matchedEvents: fallback.events,
        toolCalled: false,
      };
    }

    const collectedEvents = new Map<string, PublicCampusEvent>();
    const resultSteps = await Promise.all(
      functionCalls.map(async (call) => {
        const toolResult = await executeAllowlistedEventTool(call.name, call.arguments);
        for (const evt of toolResult.events) {
          collectedEvents.set(evt.id, evt);
        }
        return {
          type: 'function_result' as const,
          call_id: call.id,
          name: call.name,
          result: JSON.stringify(
            toolResult.ok
              ? {
                  timezone: toolResult.timezone,
                  count: toolResult.events.length,
                  events: toolResult.events,
                }
              : {
                  error: toolResult.error,
                  count: 0,
                  events: [],
                },
          ),
        };
      }),
    );

    const interaction2 = await withTimeout(
      ai.interactions.create({
        model: CAMPUSGENIE_CHAT_MODEL,
        system_instruction: systemInstruction,
        tools: EVENT_TOOL_DECLARATIONS,
        store: false,
        input: [
          {
            type: 'user_input',
            content: [{ type: 'text', text: params.question }],
          },
          ...(interaction1.steps ?? []),
          ...resultSteps,
        ],
      }),
      EVENT_TIMEOUT_MS,
    );

    const answer =
      interaction2.output_text?.trim() ||
      (collectedEvents.size === 0
        ? 'No matching active campus events were found in the CampusGenie database.'
        : 'Found matching campus events in the database.');

    return {
      answer,
      answerMode: 'campus_events',
      matchedEvents: Array.from(collectedEvents.values()),
      toolCalled: true,
    };
  } catch (error) {
    if (error instanceof AppError) {
      throw error;
    }
    throw mapGeminiError(error);
  }
}
