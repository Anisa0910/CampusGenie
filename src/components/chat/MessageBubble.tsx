import { useState } from 'react';
import { Check, Copy, FileText, Image as ImageIcon, RotateCw } from 'lucide-react';
import { BrandMark } from '../BrandMark';
import { CitationList } from './CitationList';
import { MarkdownContent } from './MarkdownContent';
import type { AnswerMode, ChatMessage } from '../../types/chat';

interface MessageBubbleProps {
  message: ChatMessage;
  onRetry?: (messageId: string) => void;
  disableActions?: boolean;
  processingStatus?: string | null;
}

function formatMessageTime(isoOrText: string): string {
  const parsed = Date.parse(isoOrText);
  if (Number.isNaN(parsed)) {
    return isoOrText;
  }
  return new Date(parsed).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

function formatFileSize(bytes: number): string {
  if (bytes < 1024) {
    return `${bytes} B`;
  }
  if (bytes < 1024 * 1024) {
    return `${(bytes / 1024).toFixed(bytes < 10240 ? 1 : 0)} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function formatAnswerModeLabel(mode?: AnswerMode): string | null {
  switch (mode) {
    case 'academic':
    case 'general':
      return 'Academic Assistant';
    case 'restricted':
      return 'Academic & Campus Only';
    case 'attachment':
      return 'From Attached File(s)';
    case 'college_rag':
      return 'College-Verified';
    case 'abstained':
      return 'Not Found in College Docs';
    case 'campus_events':
      return 'Campus Events DB';
    default:
      return null;
  }
}

export function MessageBubble({
  message,
  onRetry,
  disableActions = false,
  processingStatus = null,
}: MessageBubbleProps) {
  const [copied, setCopied] = useState(false);
  const timeLabel = formatMessageTime(message.createdAt);
  const citations = message.citations ?? message.sources ?? [];
  const modeLabel = formatAnswerModeLabel(message.answerMode);

  const handleCopy = async () => {
    if (!message.content) {
      return;
    }
    try {
      await navigator.clipboard.writeText(message.content);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  if (message.role === 'user') {
    const attachments = message.attachments ?? [];
    return (
      <div className="flex justify-end">
        <div className="max-w-[88%] rounded-2xl rounded-br-sm border border-violet-500/20 bg-gradient-to-br from-[#7C3AED] to-[#2563EB] px-4 py-3 text-sm leading-relaxed text-[#F8FAFC] shadow-[0_6px_18px_rgba(37,99,235,0.18)] sm:max-w-[75%]">
          {attachments.length > 0 ? (
            <div className="mb-2.5 flex flex-wrap gap-1.5">
              {attachments.map((att) => (
                <div
                  key={att.id}
                  className="flex max-w-full items-center gap-2 rounded-lg bg-black/20 px-2.5 py-1.5 text-xs text-white"
                >
                  {att.kind === 'image' ? (
                    <ImageIcon className="h-3.5 w-3.5 shrink-0 text-white/85" aria-hidden="true" />
                  ) : (
                    <FileText className="h-3.5 w-3.5 shrink-0 text-white/85" aria-hidden="true" />
                  )}
                  <span className="max-w-[160px] truncate font-medium sm:max-w-[200px]" title={att.name}>
                    {att.name}
                  </span>
                  <span className="shrink-0 font-mono text-[10px] uppercase text-white/80">
                    {att.extension.replace('.', '')} · {formatFileSize(att.sizeBytes)}
                  </span>
                </div>
              ))}
            </div>
          ) : null}
          <p className="whitespace-pre-wrap break-words">{message.content}</p>
          <div className="mt-1.5 text-right font-mono text-[11px] tabular-nums text-white/75">
            {timeLabel}
          </div>
        </div>
      </div>
    );
  }

  return (
    <article className="flex items-start gap-3">
      <div className="mt-0.5 shrink-0">
        <BrandMark compact />
      </div>
      <div className="min-w-0 flex-1 rounded-2xl rounded-tl-sm border border-slate-200 bg-white px-4 py-3.5 sm:px-5 sm:py-4 dark:border-white/[0.08] dark:bg-[#151E33]">
        <div className="mb-2.5 flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-[#A1AABD]">
          <span className="font-semibold text-slate-900 dark:text-[#F8FAFC]">CampusGenie</span>
          {modeLabel ? (
            <>
              <span aria-hidden="true">·</span>
              <span
                className={
                  message.answerMode === 'college_rag' ||
                  message.answerMode === 'campus_events' ||
                  message.answerMode === 'attachment'
                    ? 'font-medium text-blue-700 dark:text-[#60A5FA]'
                    : message.answerMode === 'abstained' || message.answerMode === 'restricted'
                      ? 'font-medium text-amber-700 dark:text-amber-300'
                      : 'text-slate-500 dark:text-[#A1AABD]'
                }
              >
                {modeLabel}
              </span>
            </>
          ) : null}
          <span aria-hidden="true">·</span>
          <span className="font-mono tabular-nums">
            {message.isStreaming ? processingStatus || 'Generating...' : timeLabel}
          </span>
        </div>

        {message.isStreaming && !message.content ? (
          <div className="space-y-2 py-1" role="status" aria-live="polite">
            {processingStatus ? (
              <p className="text-xs font-medium text-violet-700 dark:text-[#A78BFA]">
                {processingStatus}
              </p>
            ) : null}
            <div className="h-3.5 w-4/5 animate-pulse rounded bg-slate-100 dark:bg-white/[0.06]" />
            <div className="h-3.5 w-3/5 animate-pulse rounded bg-slate-100 dark:bg-white/[0.06]" />
          </div>
        ) : (
          <MarkdownContent content={message.content} />
        )}

        {citations.length > 0 ? <CitationList citations={citations} /> : null}

        {!message.isStreaming && message.content ? (
          <div className="mt-3.5 flex flex-wrap items-center gap-1.5 border-t border-slate-100 pt-2.5 dark:border-white/[0.07]">
            <button
              type="button"
              onClick={() => void handleCopy()}
              className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-medium text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-[#8B5CF6] dark:text-[#A1AABD] dark:hover:bg-[#1B2640] dark:hover:text-[#F8FAFC]"
            >
              {copied ? (
                <>
                  <Check className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                  <span>Copied</span>
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Copy</span>
                </>
              )}
            </button>

            {onRetry ? (
              <button
                type="button"
                disabled={disableActions}
                onClick={() => onRetry(message.id)}
                className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-medium text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-[#8B5CF6] dark:text-[#A1AABD] dark:hover:bg-[#1B2640] dark:hover:text-[#F8FAFC]"
              >
                <RotateCw className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Retry</span>
              </button>
            ) : null}
          </div>
        ) : null}
      </div>
    </article>
  );
}
