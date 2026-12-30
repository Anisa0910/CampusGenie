import { useEffect, useState, type ChangeEvent, type DragEvent } from 'react';
import {
  AlertTriangle,
  ChevronDown,
  ChevronUp,
  ImagePlus,
  MessageSquare,
  ScanText,
  Trash2,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { PageHeader } from '../components/ui/PageHeader';
import { SectionCard } from '../components/ui/SectionCard';
import { ErrorState, LoadingState } from '../components/ui/StateViews';
import { ApiClientError, analyzeNoticeImage } from '../services/apiClient';
import type { NoticeScanResult } from '../types/scanner';

const ALLOWED_IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/webp'];
const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

export function NoticeScannerPage() {
  const navigate = useNavigate();

  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const [analyzing, setAnalyzing] = useState(false);
  const [analysisError, setAnalysisError] = useState<string | null>(null);
  const [analysis, setAnalysis] = useState<NoticeScanResult | null>(null);
  const [showTranscript, setShowTranscript] = useState(false);
  const [isDragging, setIsDragging] = useState(false);

  useEffect(() => {
    return () => {
      if (previewUrl) {
        URL.revokeObjectURL(previewUrl);
      }
    };
  }, [previewUrl]);

  const selectImageFile = (file: File | undefined) => {
    setFileError(null);
    setAnalysisError(null);
    setAnalysis(null);
    setShowTranscript(false);

    if (!file) {
      return;
    }

    if (!ALLOWED_IMAGE_TYPES.includes(file.type)) {
      setFileError('Unsupported file type. Please choose a PNG, JPG, or WebP notice image.');
      return;
    }

    if (file.size <= 0) {
      setFileError('The selected image file is empty.');
      return;
    }

    if (file.size > MAX_IMAGE_BYTES) {
      setFileError('Image exceeds the 5 MB upload limit. Choose a smaller image file.');
      return;
    }

    if (previewUrl) {
      URL.revokeObjectURL(previewUrl);
    }
    setSelectedFile(file);
    setPreviewUrl(URL.createObjectURL(file));
  };

  const handleFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    selectImageFile(file);
    event.target.value = '';
  };

  const handleDrop = (event: DragEvent<HTMLLabelElement>) => {
    event.preventDefault();
    setIsDragging(false);
    const file = event.dataTransfer.files?.[0];
    selectImageFile(file);
  };

  const clearSelection = () => {
    if (previewUrl) {
      URL.revokeObjectURL(previewUrl);
    }
    setSelectedFile(null);
    setPreviewUrl(null);
    setFileError(null);
    setAnalysisError(null);
    setAnalysis(null);
    setShowTranscript(false);
  };

  const handleAnalyze = async () => {
    if (!selectedFile || analyzing) {
      return;
    }
    setAnalyzing(true);
    setAnalysisError(null);
    try {
      const response = await analyzeNoticeImage(selectedFile, 'auto');
      setAnalysis(response.analysis);
    } catch (err) {
      setAnalysisError(
        err instanceof ApiClientError
          ? err.message
          : 'Unable to analyze the uploaded notice image right now.',
      );
    } finally {
      setAnalyzing(false);
    }
  };

  const handleAskInChat = () => {
    if (!analysis) {
      return;
    }
    const prefill = `Help me understand this scanned campus notice ("${analysis.headline}"):\n\nSummary: ${analysis.summary}`;
    navigate('/chat', { state: { prefillDraft: prefill } });
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Notice Image Scanner"
        description="Upload a photo of a college notice board or circular to extract visible dates, deadlines, venues, organizers, and required actions."
      />

      {fileError ? (
        <ErrorState
          title="Invalid notice image"
          message={fileError}
          onRetry={() => setFileError(null)}
        />
      ) : null}

      {analysisError ? (
        <ErrorState
          title="Notice analysis failed"
          message={analysisError}
          onRetry={() => void handleAnalyze()}
        />
      ) : null}

      <div className="grid gap-6 lg:grid-cols-12 lg:items-start">
        <SectionCard className="lg:col-span-5">
          <h2 className="font-display text-base font-semibold text-slate-900 dark:text-[#F8FAFC]">
            Upload Notice Image
          </h2>
          <p className="mt-1 text-xs leading-relaxed text-slate-500 dark:text-[#A1AABD]">
            Supported formats: PNG, JPG, WebP up to 5 MB. Images are processed transiently in server memory and never stored publicly.
          </p>

          <div className="mt-4">
            {!previewUrl ? (
              <label
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDragging(true);
                }}
                onDragLeave={() => setIsDragging(false)}
                onDrop={handleDrop}
                className={`flex min-h-[240px] cursor-pointer flex-col items-center justify-center rounded-2xl border border-dashed p-6 text-center transition-colors focus-within:outline-2 focus-within:outline-[#8B5CF6] ${
                  isDragging
                    ? 'border-[#8B5CF6] bg-violet-50/60 dark:border-[#8B5CF6] dark:bg-[#8B5CF6]/10'
                    : 'border-slate-300 bg-slate-50 hover:border-[#8B5CF6] hover:bg-slate-100/70 dark:border-white/[0.14] dark:bg-[#10172A] dark:hover:border-[#8B5CF6]/70 dark:hover:bg-[#1B2640]/50'
                }`}
              >
                <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-white text-violet-600 shadow-sm dark:bg-[#1B2640] dark:text-[#A78BFA]">
                  <ImagePlus className="h-6 w-6" aria-hidden="true" />
                </span>
                <span className="mt-3 text-sm font-medium text-slate-800 dark:text-[#F8FAFC]">
                  Choose or drop a notice image
                </span>
                <span className="mt-1 text-xs text-slate-500 dark:text-[#A1AABD]">
                  Clear photos give better extraction; unreadable text is marked unclear
                </span>
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={handleFileChange}
                  className="sr-only"
                />
              </label>
            ) : (
              <div className="space-y-3">
                <div className="overflow-hidden rounded-xl border border-slate-200 bg-slate-100 dark:border-white/[0.08] dark:bg-[#090D1A]">
                  <img
                    src={previewUrl}
                    alt={selectedFile ? `Preview of ${selectedFile.name}` : 'Selected notice preview'}
                    className="max-h-80 w-full object-contain"
                  />
                </div>
                <div className="flex items-center justify-between gap-2 text-xs text-slate-600 dark:text-[#A1AABD]">
                  <span className="truncate font-mono text-[11px]">{selectedFile?.name}</span>
                  <button
                    type="button"
                    onClick={clearSelection}
                    disabled={analyzing}
                    className="inline-flex min-h-[34px] shrink-0 items-center gap-1 rounded-lg px-2.5 py-1 font-medium text-red-600 hover:bg-red-50 disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-[#8B5CF6] dark:text-red-400 dark:hover:bg-red-950/40"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Remove</span>
                  </button>
                </div>
              </div>
            )}
          </div>

          <button
            type="button"
            disabled={!selectedFile || analyzing}
            onClick={() => void handleAnalyze()}
            className="cg-primary-gradient mt-4 flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold text-white transition-all duration-150 disabled:cursor-not-allowed disabled:bg-none disabled:bg-slate-200 disabled:text-slate-400 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#8B5CF6] dark:disabled:bg-[#1B2640] dark:disabled:text-[#64748B]"
          >
            <ScanText className="h-4 w-4" aria-hidden="true" />
            <span>{analyzing ? 'Scanning Notice...' : 'Analyze Notice'}</span>
          </button>
        </SectionCard>

        <SectionCard className="lg:col-span-7">
          {analyzing ? (
            <LoadingState label="Extracting visible notice details with Gemini Vision..." />
          ) : !analysis ? (
            <div>
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-[#F8FAFC]">
                Extracted Notice Summary
              </h2>
              <p className="mt-1 text-xs text-slate-500 dark:text-[#A1AABD]">
                Only information visibly printed in the image appears here. Blurry or missing details are marked unclear instead of guessed.
              </p>

              <dl className="mt-5 divide-y divide-slate-200 text-sm dark:divide-white/[0.07]">
                <div className="py-3 first:pt-0">
                  <dt className="text-xs font-medium text-slate-500 dark:text-[#A1AABD]">
                    Headline / Subject
                  </dt>
                  <dd className="mt-1 text-slate-500 dark:text-[#64748B]">
                    Upload a notice image and click Analyze Notice
                  </dd>
                </div>
                <div className="py-3">
                  <dt className="text-xs font-medium text-slate-500 dark:text-[#A1AABD]">
                    Dates &amp; Deadlines
                  </dt>
                  <dd className="mt-1 text-slate-500 dark:text-[#64748B]">Waiting for image scan</dd>
                </div>
                <div className="py-3">
                  <dt className="text-xs font-medium text-slate-500 dark:text-[#A1AABD]">
                    Venue &amp; Organizer
                  </dt>
                  <dd className="mt-1 text-slate-500 dark:text-[#64748B]">Waiting for image scan</dd>
                </div>
                <div className="py-3 last:pb-0">
                  <dt className="text-xs font-medium text-slate-500 dark:text-[#A1AABD]">
                    Required Student Actions
                  </dt>
                  <dd className="mt-1 text-slate-500 dark:text-[#64748B]">Waiting for image scan</dd>
                </div>
              </dl>
            </div>
          ) : (
            <div className="space-y-5">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200 pb-4 dark:border-white/[0.08]">
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-medium text-blue-700 dark:text-[#60A5FA]">
                    Extracted Notice Summary · {analysis.language.toUpperCase()}
                  </p>
                  <h2 className="mt-1 font-display text-lg font-bold text-slate-900 dark:text-[#F8FAFC]">
                    {analysis.headline}
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={handleAskInChat}
                  className="cg-btn-secondary min-h-[36px] px-3 py-1.5 text-xs"
                >
                  <MessageSquare className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Ask in Chat</span>
                </button>
              </div>

              {!analysis.isReadableNotice || analysis.unclearDetails.length > 0 ? (
                <div
                  role="status"
                  className="rounded-xl border border-amber-200 bg-amber-50/70 p-3.5 text-xs text-amber-950 dark:border-amber-500/30 dark:bg-amber-950/30 dark:text-amber-200"
                >
                  <div className="flex items-start gap-2">
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" aria-hidden="true" />
                    <div className="space-y-1">
                      <p className="font-semibold">
                        {!analysis.isReadableNotice
                          ? 'Notice image could not be read clearly'
                          : 'Some details in this image were unclear'}
                      </p>
                      {analysis.unclearDetails.length > 0 ? (
                        <ul className="list-disc space-y-0.5 pl-4">
                          {analysis.unclearDetails.map((item, idx) => (
                            <li key={idx}>{item}</li>
                          ))}
                        </ul>
                      ) : null}
                    </div>
                  </div>
                </div>
              ) : null}

              <div>
                <h3 className="text-xs font-semibold text-slate-500 dark:text-[#A1AABD]">
                  Summary
                </h3>
                <p className="mt-1.5 text-sm leading-relaxed text-slate-800 dark:text-[#E2E8F0]">
                  {analysis.summary}
                </p>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-4 dark:border-white/[0.08] dark:bg-[#10172A]">
                  <h3 className="text-xs font-semibold text-slate-700 dark:text-[#F8FAFC]">
                    Dates &amp; Deadlines
                  </h3>
                  {analysis.datesAndDeadlines.length === 0 ? (
                    <p className="mt-1.5 text-xs text-slate-500 dark:text-[#A1AABD]">
                      Not specified in visible notice text
                    </p>
                  ) : (
                    <dl className="mt-2 space-y-2 text-xs">
                      {analysis.datesAndDeadlines.map((d, idx) => (
                        <div key={idx}>
                          <dt className="font-medium text-slate-600 dark:text-[#A1AABD]">
                            {d.label}
                          </dt>
                          <dd className="mt-0.5 font-mono text-slate-900 dark:text-[#F8FAFC]">
                            {d.value}
                            {d.clarity === 'unclear' ? ' (Unclear)' : ''}
                          </dd>
                        </div>
                      ))}
                    </dl>
                  )}
                </div>

                <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/60 p-4 dark:border-white/[0.08] dark:bg-[#10172A]">
                  <div>
                    <h3 className="text-xs font-semibold text-slate-700 dark:text-[#F8FAFC]">
                      Venue
                    </h3>
                    {analysis.venues.length === 0 ? (
                      <p className="mt-1 text-xs text-slate-500 dark:text-[#A1AABD]">
                        Not specified in visible notice text
                      </p>
                    ) : (
                      <ul className="mt-1 space-y-1 text-xs text-slate-800 dark:text-[#CBD5E1]">
                        {analysis.venues.map((v, idx) => (
                          <li key={idx}>
                            {v.value}
                            {v.clarity === 'unclear' ? ' (Unclear)' : ''}
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>

                  <div className="border-t border-slate-200 pt-2.5 dark:border-white/[0.08]">
                    <h3 className="text-xs font-semibold text-slate-700 dark:text-[#F8FAFC]">
                      Organizer / Issuing Office
                    </h3>
                    {analysis.organizers.length === 0 ? (
                      <p className="mt-1 text-xs text-slate-500 dark:text-[#A1AABD]">
                        Not specified in visible notice text
                      </p>
                    ) : (
                      <ul className="mt-1 space-y-1 text-xs text-slate-800 dark:text-[#CBD5E1]">
                        {analysis.organizers.map((o, idx) => (
                          <li key={idx}>
                            {o.value}
                            {o.clarity === 'unclear' ? ' (Unclear)' : ''}
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </div>
              </div>

              <div>
                <h3 className="text-xs font-semibold text-slate-500 dark:text-[#A1AABD]">
                  Required Student Actions
                </h3>
                {analysis.requiredActions.length === 0 ? (
                  <p className="mt-1.5 text-xs text-slate-500 dark:text-[#A1AABD]">
                    No explicit student action items were identified in the visible notice text.
                  </p>
                ) : (
                  <ul className="mt-2 list-disc space-y-1.5 pl-5 text-sm text-slate-800 dark:text-[#E2E8F0]">
                    {analysis.requiredActions.map((action, idx) => (
                      <li key={idx}>{action}</li>
                    ))}
                  </ul>
                )}
              </div>

              {analysis.extractedText ? (
                <div className="border-t border-slate-200 pt-3 dark:border-white/[0.08]">
                  <button
                    type="button"
                    onClick={() => setShowTranscript((prev) => !prev)}
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 dark:text-[#A1AABD] dark:hover:text-[#F8FAFC]"
                  >
                    {showTranscript ? (
                      <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
                    ) : (
                      <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
                    )}
                    <span>{showTranscript ? 'Hide Visible Text Transcript' : 'Show Visible Text Transcript'}</span>
                  </button>
                  {showTranscript ? (
                    <pre className="mt-2 max-h-56 overflow-auto whitespace-pre-wrap rounded-xl border border-slate-200 bg-slate-50 p-3 font-mono text-xs leading-relaxed text-slate-700 dark:border-white/[0.08] dark:bg-[#090D1A] dark:text-[#CBD5E1]">
                      {analysis.extractedText}
                    </pre>
                  ) : null}
                </div>
              ) : null}

              <p className="border-t border-slate-100 pt-3 text-[11px] leading-relaxed text-slate-500 dark:border-white/[0.07] dark:text-[#A1AABD]">
                {analysis.disclaimer}
              </p>
            </div>
          )}
        </SectionCard>
      </div>
    </div>
  );
}
