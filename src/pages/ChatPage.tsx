import { useEffect, useRef, useState, type FormEvent } from 'react';
import {
  BookOpen,
  CalendarDays,
  Check,
  Code2,
  FileText,
  GraduationCap,
  Pencil,
  Plus,
  ScanText,
  X,
} from 'lucide-react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { BrandMark } from '../components/BrandMark';
import { ChatComposer } from '../components/chat/ChatComposer';
import { MessageBubble } from '../components/chat/MessageBubble';
import { ErrorState, LoadingState } from '../components/ui/StateViews';
import { useConversations } from '../context/ConversationsContext';
import { useSession } from '../context/SessionContext';

const STARTER_PROMPTS = [
  {
    icon: GraduationCap,
    title: 'Explain a concept clearly',
    prompt: 'Explain B-Tree indexing in databases with a step-by-step example.',
  },
  {
    icon: Code2,
    title: 'Debug or learn code',
    prompt: 'Write a clean binary search function in TypeScript and explain its time complexity.',
  },
  {
    icon: CalendarDays,
    title: 'Draft a study strategy',
    prompt: 'How should I divide revision time across 4 core subjects before finals?',
  },
  {
    icon: FileText,
    title: 'Summarize notes cleanly',
    prompt: 'Help me structure a concise 5-point revision checklist for Operating Systems.',
  },
];

export function ChatPage() {
  const { user } = useSession();
  const {
    activeConversation,
    loadingConversation,
    isGenerating,
    processingStatus,
    chatError,
    lastFailedPrompt,
    sendMessage,
    retryLastFailed,
    retryAssistantMessage,
    renameConversation,
    stopGenerating,
    startNewChat,
  } = useConversations();

  const location = useLocation();
  const navigate = useNavigate();
  const [draft, setDraft] = useState('');
  const [renaming, setRenaming] = useState(false);
  const [titleDraft, setTitleDraft] = useState('');
  const threadEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const state = location.state as { prefillDraft?: unknown } | null;
    if (typeof state?.prefillDraft === 'string' && state.prefillDraft.trim()) {
      startNewChat();
      setDraft(state.prefillDraft);
      navigate(location.pathname, { replace: true, state: null });
    }
  }, [location.pathname, location.state, navigate, startNewChat]);

  useEffect(() => {
    setRenaming(false);
  }, [activeConversation?.id]);

  useEffect(() => {
    threadEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [activeConversation?.messages.length, isGenerating]);

  const handleStartRename = () => {
    if (!activeConversation) {
      return;
    }
    setTitleDraft(activeConversation.title);
    setRenaming(true);
  };

  const handleSaveRename = async (event: FormEvent) => {
    event.preventDefault();
    if (!activeConversation) {
      return;
    }
    const clean = titleDraft.trim();
    if (clean) {
      await renameConversation(activeConversation.id, clean);
    }
    setRenaming(false);
  };

  const firstName = user?.fullName.split(/\s+/)[0] || '';

  return (
    <div className="flex min-h-[calc(100vh-7.5rem)] flex-col justify-between gap-6">
      {loadingConversation ? (
        <div className="mx-auto w-full max-w-3xl py-6">
          <LoadingState label="Loading conversation history..." />
        </div>
      ) : !activeConversation ? (
        <div className="mx-auto flex w-full max-w-3xl flex-1 flex-col justify-center py-6">
          <div className="text-center">
            <div className="mx-auto flex justify-center">
              <BrandMark compact size="lg" />
            </div>
            <h1 className="mt-5 font-display text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl dark:text-[#F8FAFC] text-balance">
              {firstName ? `Ready to study, ${firstName}?` : 'CampusGenie Student Assistant'}
            </h1>
            <p className="mx-auto mt-2.5 max-w-xl text-sm leading-relaxed text-slate-600 dark:text-[#A1AABD]">
              Ask academic questions, prepare for exams, analyze uploaded study files, or check verified campus information in any language.
            </p>
            {user ? (
              <p className="mt-3 flex flex-wrap items-center justify-center gap-1.5 text-xs text-slate-500 dark:text-[#A1AABD]">
                <span className="font-medium text-slate-800 dark:text-[#F8FAFC]">
                  {user.fullName}
                </span>
                <span aria-hidden="true">·</span>
                <span>
                  {user.course} Semester {user.semester}
                </span>
                {user.isDemoAccount ? (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="font-semibold tracking-wide text-violet-700 dark:text-[#A78BFA]">
                      DEMO
                    </span>
                  </>
                ) : null}
              </p>
            ) : null}
          </div>

          <div className="mt-8 grid gap-3 sm:grid-cols-2">
            {STARTER_PROMPTS.map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.title}
                  type="button"
                  onClick={() => setDraft(item.prompt)}
                  className="group rounded-2xl border border-slate-200 bg-white p-4 text-left transition-all duration-150 hover:border-violet-300 hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#8B5CF6] dark:border-white/[0.08] dark:bg-[#151E33] dark:hover:border-[#8B5CF6]/55 dark:hover:bg-[#1B2640]"
                >
                  <div className="flex items-center gap-2.5">
                    <span
                      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-violet-50 text-violet-600 dark:bg-[#1B2640] dark:text-[#A78BFA] dark:group-hover:bg-[#8B5CF6]/20"
                      aria-hidden="true"
                    >
                      <Icon className="h-4 w-4" />
                    </span>
                    <p className="font-display text-sm font-semibold text-slate-900 dark:text-[#F8FAFC]">
                      {item.title}
                    </p>
                  </div>
                  <p className="mt-2.5 text-xs leading-relaxed text-slate-600 dark:text-[#A1AABD]">
                    {item.prompt}
                  </p>
                </button>
              );
            })}
          </div>

          {chatError ? (
            <div className="mt-6">
              <ErrorState
                title="Unable to send message"
                message={chatError}
                onRetry={lastFailedPrompt ? () => void retryLastFailed() : undefined}
              />
            </div>
          ) : null}

          <div className="mt-7 flex flex-wrap items-center justify-center gap-4 text-xs text-slate-600 dark:text-[#A1AABD]">
            <Link
              to="/knowledge"
              className="inline-flex items-center gap-1.5 underline-offset-4 transition-colors hover:text-slate-900 hover:underline dark:hover:text-[#F8FAFC]"
            >
              <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Knowledge Hub</span>
            </Link>
            <span aria-hidden="true">·</span>
            <Link
              to="/planner"
              className="inline-flex items-center gap-1.5 underline-offset-4 transition-colors hover:text-slate-900 hover:underline dark:hover:text-[#F8FAFC]"
            >
              <CalendarDays className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Study Planner</span>
            </Link>
            <span aria-hidden="true">·</span>
            <Link
              to="/scanner"
              className="inline-flex items-center gap-1.5 underline-offset-4 transition-colors hover:text-slate-900 hover:underline dark:hover:text-[#F8FAFC]"
            >
              <ScanText className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Notice Scanner</span>
            </Link>
          </div>
        </div>
      ) : (
        <div className="mx-auto w-full max-w-3xl flex-1 space-y-5 py-2">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3 dark:border-white/[0.08]">
            <div className="min-w-0 flex-1">
              {renaming ? (
                <form onSubmit={(e) => void handleSaveRename(e)} className="flex items-center gap-1.5">
                  <input
                    type="text"
                    value={titleDraft}
                    onChange={(e) => setTitleDraft(e.target.value)}
                    maxLength={80}
                    autoFocus
                    aria-label="Conversation title"
                    className="min-h-[36px] w-full max-w-sm rounded-lg border border-[#8B5CF6] bg-white px-2.5 text-sm text-slate-900 focus:outline-none dark:bg-[#10172A] dark:text-[#F8FAFC]"
                  />
                  <button
                    type="submit"
                    aria-label="Save conversation title"
                    className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-violet-600 hover:bg-slate-100 dark:text-[#A78BFA] dark:hover:bg-[#1B2640]"
                  >
                    <Check className="h-4 w-4" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setRenaming(false)}
                    aria-label="Cancel rename"
                    className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 dark:text-[#A1AABD] dark:hover:bg-[#1B2640]"
                  >
                    <X className="h-4 w-4" aria-hidden="true" />
                  </button>
                </form>
              ) : (
                <div className="flex items-center gap-2">
                  <h1 className="truncate font-display text-base font-semibold text-slate-900 dark:text-[#F8FAFC]">
                    {activeConversation.title}
                  </h1>
                  {activeConversation.id !== 'pending' ? (
                    <button
                      type="button"
                      onClick={handleStartRename}
                      aria-label="Rename conversation"
                      className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-[#8B5CF6] dark:text-[#64748B] dark:hover:bg-[#1B2640] dark:hover:text-[#F8FAFC]"
                    >
                      <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  ) : null}
                </div>
              )}
              <p className="mt-0.5 text-xs text-slate-500 dark:text-[#A1AABD]">
                {user ? `${user.fullName} · ${user.course} Sem ${user.semester} · ` : ''}Academic &amp; Campus Assistant
              </p>
            </div>
            <button
              type="button"
              onClick={startNewChat}
              className="cg-btn-secondary min-h-[36px] px-3 py-1.5 text-xs"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>New Chat</span>
            </button>
          </div>

          <div className="space-y-5">
            {activeConversation.messages.map((message) => (
              <MessageBubble
                key={message.id}
                message={message}
                disableActions={isGenerating}
                processingStatus={message.isStreaming ? processingStatus : null}
                onRetry={
                  message.role === 'assistant'
                    ? (messageId) => void retryAssistantMessage(messageId)
                    : undefined
                }
              />
            ))}
          </div>

          {chatError ? (
            <ErrorState
              title="Response error"
              message={chatError}
              onRetry={lastFailedPrompt ? () => void retryLastFailed() : undefined}
            />
          ) : null}

          <div ref={threadEndRef} />
        </div>
      )}

      <div className="sticky bottom-0 bg-slate-50/95 pb-2 pt-2 backdrop-blur-md dark:bg-[#090D1A]/90">
        <ChatComposer
          draft={draft}
          onDraftChange={setDraft}
          onSend={sendMessage}
          isGenerating={isGenerating}
          processingStatus={processingStatus}
          onStop={stopGenerating}
        />
      </div>
    </div>
  );
}
