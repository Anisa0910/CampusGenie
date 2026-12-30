import { useEffect, useState } from 'react';
import {
  BookOpen,
  Check,
  Copy,
  ExternalLink,
  FileText,
  GraduationCap,
  Layers,
  ShieldCheck,
  X,
} from 'lucide-react';
import type { ChatCitation } from '../../types/chat';

interface SourceViewerModalProps {
  citation: ChatCitation | null;
  onClose: () => void;
}

export function SourceViewerModal({ citation, onClose }: SourceViewerModalProps) {
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    if (citation) {
      document.addEventListener('keydown', handleKeyDown);
      document.body.style.overflow = 'hidden';
    }
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      document.body.style.overflow = '';
    };
  }, [citation, onClose]);

  if (!citation) {
    return null;
  }

  const handleCopy = async () => {
    if (!citation.excerpt) {
      return;
    }
    try {
      await navigator.clipboard.writeText(citation.excerpt);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  const uploadDate = citation.uploadedAt ? citation.uploadedAt.slice(0, 10) : undefined;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="source-viewer-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6"
    >
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-[#090D1A]/80 backdrop-blur-sm transition-opacity"
        onClick={onClose}
        aria-hidden="true"
      />

      {/* Modal Dialog Card */}
      <div className="relative w-full max-w-2xl overflow-hidden rounded-2xl border border-white/10 bg-[#151E33] shadow-2xl shadow-black/60 transition-all">
        {/* Header Bar */}
        <div className="flex items-start justify-between border-b border-white/[0.08] bg-[#10172A] p-5">
          <div className="flex items-start gap-3.5 min-w-0 pr-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-violet-600/30 to-blue-600/30 border border-violet-500/30 text-violet-400">
              <ShieldCheck className="h-5 w-5 text-violet-400" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1 rounded-md bg-emerald-500/10 px-2 py-0.5 text-[11px] font-medium text-emerald-400 border border-emerald-500/20">
                  <ShieldCheck className="h-3 w-3" />
                  Verified College Document
                </span>
                {citation.category ? (
                  <span className="rounded-md bg-blue-500/10 px-2 py-0.5 text-[11px] font-medium text-blue-400 border border-blue-500/20">
                    {citation.category}
                  </span>
                ) : null}
                {citation.courseCode ? (
                  <span className="rounded-md bg-purple-500/10 px-2 py-0.5 text-[11px] font-medium text-purple-300 border border-purple-500/20">
                    {citation.courseCode}
                    {citation.semesterNumber ? ` · Sem ${citation.semesterNumber}` : ''}
                  </span>
                ) : null}
              </div>
              <h2
                id="source-viewer-title"
                className="mt-1.5 truncate text-base font-semibold text-[#F8FAFC]"
                title={citation.title}
              >
                {citation.title}
              </h2>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-[#A1AABD] hover:bg-white/[0.08] hover:text-[#F8FAFC] transition-colors focus-visible:outline-2 focus-visible:outline-[#8B5CF6]"
            aria-label="Close source view"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Metadata Strip */}
        <div className="grid grid-cols-2 gap-3 border-b border-white/[0.06] bg-[#11182B] px-5 py-3 text-xs sm:grid-cols-4">
          <div>
            <span className="block text-[11px] text-[#A1AABD]">Page / Location</span>
            <span className="font-medium text-[#F8FAFC]">
              {typeof citation.pageNumber === 'number'
                ? `Page ${citation.pageNumber}`
                : 'Text Reference'}
            </span>
          </div>

          <div>
            <span className="block text-[11px] text-[#A1AABD]">Section / Unit</span>
            <span className="truncate block font-medium text-[#F8FAFC]" title={citation.sectionTitle || 'General'}>
              {citation.sectionTitle || 'General Section'}
            </span>
          </div>

          <div>
            <span className="block text-[11px] text-[#A1AABD]">Subject / Code</span>
            <span className="truncate block font-medium text-[#F8FAFC]" title={citation.subjectCode || 'College-wide'}>
              {citation.subjectCode || 'Institutional'}
            </span>
          </div>

          <div>
            <span className="block text-[11px] text-[#A1AABD]">Approved On</span>
            <span className="font-medium text-[#F8FAFC]">{uploadDate || 'Active Version'}</span>
          </div>
        </div>

        {/* Excerpt Body */}
        <div className="max-h-[50vh] overflow-y-auto p-5 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[#A1AABD]">
              <FileText className="h-3.5 w-3.5 text-blue-400" />
              Verbatim Document Passage
            </div>
            {citation.excerpt ? (
              <button
                type="button"
                onClick={handleCopy}
                className="flex items-center gap-1.5 rounded-lg border border-white/10 bg-[#1B2640] px-2.5 py-1 text-xs font-medium text-[#A1AABD] hover:border-violet-500/40 hover:text-[#F8FAFC] transition-colors"
              >
                {copied ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-emerald-400" />
                    <span className="text-emerald-400">Copied!</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" />
                    <span>Copy Text</span>
                  </>
                )}
              </button>
            ) : null}
          </div>

          <div className="rounded-xl border border-white/[0.08] bg-[#0B1020] p-4 text-sm leading-relaxed text-[#CBD5E1] shadow-inner font-sans selection:bg-violet-600/30 selection:text-white">
            {citation.excerpt ? (
              <p className="whitespace-pre-wrap">{citation.excerpt}</p>
            ) : (
              <p className="italic text-[#A1AABD]">No excerpt preview available for this document.</p>
            )}
          </div>

          <div className="rounded-lg border border-violet-500/20 bg-violet-500/5 p-3 text-xs text-[#A1AABD]">
            <p className="flex items-center gap-1.5 text-violet-300 font-medium">
              <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-violet-400" />
              Retrieval-Augmented Generation (RAG) Guarantee
            </p>
            <p className="mt-1 leading-normal text-[11px] text-[#A1AABD]">
              This citation was retrieved from approved college documents in the CampusGenie Knowledge Hub. Page numbers, units, and passages are extracted verbatim from official institution files.
            </p>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="flex items-center justify-end gap-2 border-t border-white/[0.08] bg-[#10172A] px-5 py-3.5">
          {citation.excerpt ? (
            <button
              type="button"
              onClick={handleCopy}
              className="flex items-center gap-1.5 rounded-xl border border-white/10 bg-[#1B2640] px-3.5 py-2 text-xs font-medium text-[#F8FAFC] hover:bg-[#223052] transition-colors"
            >
              {copied ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
              {copied ? 'Copied to Clipboard' : 'Copy Excerpt'}
            </button>
          ) : null}
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl bg-gradient-to-r from-violet-600 to-blue-600 px-4 py-2 text-xs font-medium text-white shadow-md hover:from-violet-500 hover:to-blue-500 transition-all"
          >
            Close Viewer
          </button>
        </div>
      </div>
    </div>
  );
}
