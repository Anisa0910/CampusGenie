import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
  type KeyboardEvent,
} from 'react';
import {
  ArrowUp,
  FileText,
  Image as ImageIcon,
  Loader2,
  Mic,
  MicOff,
  Plus,
  ScanText,
  Square,
  X,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useSpeechRecognition } from '../../hooks/useSpeechRecognition';

interface ChatComposerProps {
  draft: string;
  onDraftChange: (value: string) => void;
  onSend: (message: string, files?: File[]) => void | Promise<void>;
  isGenerating: boolean;
  processingStatus?: string | null;
  onStop: () => void;
}

const MAX_MESSAGE_CHARS = 4000;
const MAX_FILES_PER_MESSAGE = 3;
const MAX_FILE_BYTES = 5 * 1024 * 1024;
const MAX_TOTAL_BYTES = 12 * 1024 * 1024;

const ALLOWED_EXTENSIONS = new Set([
  '.pdf',
  '.docx',
  '.txt',
  '.md',
  '.png',
  '.jpg',
  '.jpeg',
  '.webp',
]);

const IMAGE_EXTENSIONS = new Set(['.png', '.jpg', '.jpeg', '.webp']);

const ACCEPT_ATTR = [
  '.pdf',
  '.docx',
  '.txt',
  '.md',
  '.png',
  '.jpg',
  '.jpeg',
  '.webp',
  'application/pdf',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'text/plain',
  'text/markdown',
  'image/png',
  'image/jpeg',
  'image/webp',
].join(',');

function getFileExtension(name: string): string {
  const idx = name.lastIndexOf('.');
  return idx >= 0 ? name.slice(idx).toLowerCase() : '';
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

function fileFingerprint(file: File): string {
  return `${file.name}::${file.size}::${file.lastModified}`;
}

export function ChatComposer({
  draft,
  onDraftChange,
  onSend,
  isGenerating,
  processingStatus = null,
  onStop,
}: ChatComposerProps) {
  const navigate = useNavigate();
  const draftRef = useRef(draft);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
  const [attachmentError, setAttachmentError] = useState<string | null>(null);

  useEffect(() => {
    draftRef.current = draft;
  }, [draft]);

  const appendTranscript = useCallback(
    (spoken: string) => {
      const current = draftRef.current;
      const next = (current.trim() ? `${current.trimEnd()} ${spoken}` : spoken).slice(
        0,
        MAX_MESSAGE_CHARS,
      );
      draftRef.current = next;
      onDraftChange(next);
      textareaRef.current?.focus();
    },
    [onDraftChange],
  );

  const {
    isSupported,
    isListening,
    interimTranscript,
    voiceError,
    clearVoiceError,
    startListening,
    stopListening,
  } = useSpeechRecognition({
    language: 'auto',
    onFinalTranscript: appendTranscript,
  });

  const trimmedLength = draft.trim().length;
  const isOverLimit = trimmedLength > MAX_MESSAGE_CHARS;
  const canSend = !isGenerating && !isOverLimit && (trimmedLength > 0 || selectedFiles.length > 0);

  const openFilePicker = () => {
    if (isGenerating) {
      return;
    }
    fileInputRef.current?.click();
  };

  const handleFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    const incoming = Array.from(event.target.files ?? []);
    event.target.value = '';

    if (incoming.length === 0) {
      return;
    }

    const errors: string[] = [];
    const existingKeys = new Set(selectedFiles.map(fileFingerprint));
    const nextFiles = [...selectedFiles];
    let runningBytes = nextFiles.reduce((sum, f) => sum + f.size, 0);

    for (const file of incoming) {
      const key = fileFingerprint(file);
      if (existingKeys.has(key)) {
        continue;
      }

      if (nextFiles.length >= MAX_FILES_PER_MESSAGE) {
        errors.push(`You can attach up to ${MAX_FILES_PER_MESSAGE} files per message.`);
        break;
      }

      const ext = getFileExtension(file.name);
      if (!ALLOWED_EXTENSIONS.has(ext)) {
        errors.push(
          `"${file.name}" is unsupported. Allowed: PDF, DOCX, TXT, MD, PNG, JPG/JPEG, WebP.`,
        );
        continue;
      }

      if (file.size <= 0) {
        errors.push(`"${file.name}" is empty.`);
        continue;
      }

      if (file.size > MAX_FILE_BYTES) {
        errors.push(`"${file.name}" exceeds the 5 MB per-file limit.`);
        continue;
      }

      if (runningBytes + file.size > MAX_TOTAL_BYTES) {
        errors.push('Total attached file size cannot exceed 12 MB per message.');
        break;
      }

      existingKeys.add(key);
      nextFiles.push(file);
      runningBytes += file.size;
    }

    setSelectedFiles(nextFiles);
    setAttachmentError(errors.length > 0 ? errors[0] : null);
    textareaRef.current?.focus();
  };

  const removeFileAt = (index: number) => {
    setSelectedFiles((prev) => prev.filter((_, idx) => idx !== index));
    setAttachmentError(null);
  };

  const submitDraft = () => {
    if (!canSend) {
      return;
    }
    if (isListening) {
      stopListening();
    }
    clearVoiceError();
    setAttachmentError(null);
    const filesToSend = selectedFiles;
    const messageToSend = draft.trim();
    setSelectedFiles([]);
    onDraftChange('');
    void onSend(messageToSend, filesToSend.length > 0 ? filesToSend : undefined);
  };

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    submitDraft();
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      submitDraft();
    }
  };

  return (
    <div className="mx-auto w-full max-w-3xl space-y-2">
      {attachmentError ? (
        <div
          role="alert"
          className="flex items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2 text-xs text-red-900 dark:border-red-500/30 dark:bg-red-950/30 dark:text-red-200"
        >
          <span>{attachmentError}</span>
          <button
            type="button"
            onClick={() => setAttachmentError(null)}
            aria-label="Dismiss attachment error"
            className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-red-700 hover:bg-red-100 focus-visible:outline-2 focus-visible:outline-[#8B5CF6] dark:text-red-300 dark:hover:bg-red-900/40"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      ) : null}

      {voiceError ? (
        <div
          role="alert"
          className="flex items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2 text-xs text-amber-950 dark:border-amber-500/30 dark:bg-amber-950/30 dark:text-amber-200"
        >
          <span>{voiceError}</span>
          <button
            type="button"
            onClick={clearVoiceError}
            aria-label="Dismiss voice input notice"
            className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-amber-700 hover:bg-amber-100 focus-visible:outline-2 focus-visible:outline-[#8B5CF6] dark:text-amber-300 dark:hover:bg-amber-900/40"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      ) : null}

      {processingStatus ? (
        <div
          role="status"
          aria-live="polite"
          className="flex items-center gap-2 rounded-xl border border-violet-200 bg-violet-50/70 px-3.5 py-2 text-xs font-medium text-violet-900 dark:border-[#8B5CF6]/30 dark:bg-[#8B5CF6]/10 dark:text-[#E9D5FF]"
        >
          <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-violet-700 dark:text-[#A78BFA]" aria-hidden="true" />
          <span>{processingStatus}</span>
        </div>
      ) : null}

      {isListening ? (
        <div
          role="status"
          className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-blue-200 bg-blue-50/70 px-3.5 py-2.5 text-xs text-blue-950 dark:border-[#3B82F6]/35 dark:bg-[#3B82F6]/10 dark:text-[#DBEAFE]"
        >
          <div className="min-w-0 flex-1">
            <span className="font-semibold">Listening...</span>
            <span className="ml-2 text-blue-800 dark:text-[#93C5FD]">
              {interimTranscript
                ? `"${interimTranscript}"`
                : 'Speak clearly — transcript will appear in the message box for review before sending.'}
            </span>
          </div>
          <button
            type="button"
            onClick={stopListening}
            className="inline-flex min-h-[30px] shrink-0 items-center gap-1 rounded-lg border border-blue-300 bg-white px-2.5 py-1 text-xs font-medium text-blue-800 hover:bg-blue-50 dark:border-[#3B82F6]/40 dark:bg-[#1B2640] dark:text-[#DBEAFE]"
          >
            <Square className="h-3 w-3 fill-current" aria-hidden="true" />
            <span>Stop</span>
          </button>
        </div>
      ) : null}

      <form
        onSubmit={handleSubmit}
        className="rounded-2xl border border-slate-200 bg-white p-2.5 shadow-sm transition-colors focus-within:border-[#8B5CF6] dark:border-white/[0.1] dark:bg-[#151E33] dark:shadow-[0_12px_32px_rgba(0,0,0,0.28)] dark:focus-within:border-[#8B5CF6]/80"
      >
        <input
          ref={fileInputRef}
          type="file"
          multiple
          accept={ACCEPT_ATTR}
          onChange={handleFileChange}
          aria-label="Upload file attachments"
          className="sr-only"
          tabIndex={-1}
        />

        {selectedFiles.length > 0 ? (
          <div className="mb-2 flex flex-wrap items-center gap-2 border-b border-slate-100 px-1 pb-2.5 dark:border-white/[0.08]">
            {selectedFiles.map((file, index) => {
              const ext = getFileExtension(file.name);
              const isImage = IMAGE_EXTENSIONS.has(ext);
              const typeBadge = ext ? ext.replace('.', '').toUpperCase() : 'FILE';
              return (
                <div
                  key={`${fileFingerprint(file)}-${index}`}
                  className="flex max-w-full items-center gap-2.5 rounded-xl border border-slate-200 bg-slate-50 py-1.5 pl-2.5 pr-1.5 text-xs dark:border-white/[0.08] dark:bg-[#1B2640]"
                >
                  {isImage ? (
                    <ImageIcon className="h-4 w-4 shrink-0 text-violet-600 dark:text-[#A78BFA]" aria-hidden="true" />
                  ) : (
                    <FileText className="h-4 w-4 shrink-0 text-violet-600 dark:text-[#A78BFA]" aria-hidden="true" />
                  )}
                  <div className="min-w-0">
                    <p
                      className="max-w-[140px] truncate font-medium text-slate-900 sm:max-w-[200px] dark:text-[#F8FAFC]"
                      title={file.name}
                    >
                      {file.name}
                    </p>
                    <p className="font-mono text-[10px] tabular-nums text-slate-500 dark:text-[#A1AABD]">
                      {typeBadge} · {formatFileSize(file.size)}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => removeFileAt(index)}
                    aria-label={`Remove ${file.name}`}
                    title={`Remove ${file.name}`}
                    className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-slate-500 transition-colors hover:bg-slate-200 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-[#8B5CF6] dark:text-[#A1AABD] dark:hover:bg-white/[0.1] dark:hover:text-[#F8FAFC]"
                  >
                    <X className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              );
            })}

            {selectedFiles.length < MAX_FILES_PER_MESSAGE ? (
              <button
                type="button"
                onClick={openFilePicker}
                disabled={isGenerating}
                className="inline-flex min-h-[38px] items-center gap-1 rounded-xl border border-dashed border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-600 transition-colors hover:border-[#8B5CF6] hover:text-violet-700 disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-[#8B5CF6] dark:border-white/[0.18] dark:text-[#A1AABD] dark:hover:border-[#8B5CF6] dark:hover:text-[#F8FAFC]"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Add</span>
              </button>
            ) : null}
          </div>
        ) : null}

        <label htmlFor="chat-prompt-input" className="sr-only">
          Ask CampusGenie a question
        </label>
        <textarea
          ref={textareaRef}
          id="chat-prompt-input"
          rows={2}
          value={draft}
          onChange={(e) => onDraftChange(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder={
            selectedFiles.length > 0
              ? 'Ask an academic question about your attached file(s), or press Send for a summary...'
              : 'Ask an academic question, study topic, exam prep question, or campus query...'
          }
          className="min-h-[52px] w-full resize-none bg-transparent px-2.5 py-1.5 text-sm leading-relaxed text-slate-900 placeholder:text-slate-400 focus:outline-none dark:text-[#F8FAFC] dark:placeholder:text-[#64748B]"
        />

        <div className="mt-1.5 flex items-center justify-between gap-2 border-t border-slate-100 pt-2 dark:border-white/[0.07]">
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={openFilePicker}
              disabled={isGenerating || selectedFiles.length >= MAX_FILES_PER_MESSAGE}
              aria-label={
                selectedFiles.length >= MAX_FILES_PER_MESSAGE
                  ? `Maximum of ${MAX_FILES_PER_MESSAGE} files attached`
                  : 'Attach files (PDF, DOCX, TXT, MD, or images)'
              }
              title={
                selectedFiles.length >= MAX_FILES_PER_MESSAGE
                  ? `Up to ${MAX_FILES_PER_MESSAGE} files per message`
                  : 'Attach files (PDF, DOCX, TXT, MD, PNG, JPG, WebP)'
              }
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-slate-700 transition-colors hover:border-[#8B5CF6]/50 hover:bg-violet-50 hover:text-violet-700 disabled:cursor-not-allowed disabled:opacity-45 focus-visible:outline-2 focus-visible:outline-[#8B5CF6] dark:border-white/[0.08] dark:bg-[#1B2640] dark:text-[#F8FAFC] dark:hover:border-[#8B5CF6]/60 dark:hover:text-[#C4B5FD]"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={() => navigate('/scanner')}
              aria-label="Open Notice Image Scanner"
              title="Scan a college notice"
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-xs font-medium text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-[#8B5CF6] dark:text-[#A1AABD] dark:hover:bg-[#1B2640] dark:hover:text-[#F8FAFC]"
            >
              <ScanText className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span className="hidden whitespace-nowrap sm:inline">Scan Notice</span>
            </button>

            <button
              type="button"
              onClick={isListening ? stopListening : startListening}
              aria-label={
                !isSupported
                  ? 'Voice input unavailable in this browser'
                  : isListening
                    ? 'Stop voice input'
                    : 'Start voice input'
              }
              title={
                !isSupported
                  ? 'Voice input is not supported in this browser'
                  : isListening
                    ? 'Stop voice input'
                    : 'Start voice input'
              }
              aria-pressed={isListening}
              className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-[#8B5CF6] ${
                isListening
                  ? 'bg-red-50 text-red-700 hover:bg-red-100 dark:bg-red-950/45 dark:text-red-300'
                  : !isSupported
                    ? 'text-slate-400 hover:bg-slate-100 dark:text-[#64748B] dark:hover:bg-[#1B2640]/50'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-[#A1AABD] dark:hover:bg-[#1B2640] dark:hover:text-[#F8FAFC]'
              }`}
            >
              {isSupported ? (
                <Mic className="h-4 w-4 shrink-0" aria-hidden="true" />
              ) : (
                <MicOff className="h-4 w-4 shrink-0" aria-hidden="true" />
              )}
              <span className="hidden whitespace-nowrap sm:inline">
                {isListening ? 'Stop Mic' : isSupported ? 'Voice' : 'Unavailable'}
              </span>
            </button>

            {trimmedLength > 3200 ? (
              <span
                className={`pl-2 font-mono text-xs tabular-nums ${
                  isOverLimit
                    ? 'text-red-600 dark:text-red-400'
                    : 'text-slate-500 dark:text-[#A1AABD]'
                }`}
              >
                {trimmedLength}/{MAX_MESSAGE_CHARS}
              </span>
            ) : null}
          </div>

          {isGenerating ? (
            <button
              type="button"
              onClick={onStop}
              aria-label="Stop generating response"
              className="inline-flex h-10 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl bg-slate-900 px-3.5 text-xs font-medium text-white transition-colors hover:bg-slate-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#8B5CF6] dark:bg-[#F8FAFC] dark:text-[#090D1A] dark:hover:bg-slate-200"
            >
              <Square className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
              <span>Stop</span>
            </button>
          ) : (
            <button
              type="submit"
              disabled={!canSend}
              aria-label="Send message"
              className="cg-primary-gradient inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-white transition-all duration-150 disabled:cursor-not-allowed disabled:bg-none disabled:bg-slate-200 disabled:text-slate-400 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#8B5CF6] dark:disabled:bg-[#1B2640] dark:disabled:text-[#64748B]"
            >
              <ArrowUp className="h-4 w-4" aria-hidden="true" />
            </button>
          )}
        </div>
      </form>

      <p className="text-center text-[11px] text-slate-500 dark:text-[#64748B]">
        Up to 3 files (PDF, DOCX, TXT, MD, PNG, JPG, WebP · 5 MB max each) · Automatic language detection enabled
      </p>
    </div>
  );
}
