import { useState } from 'react';
import { BookOpen, ChevronDown, ChevronUp, ExternalLink, Eye, ShieldCheck } from 'lucide-react';
import type { ChatCitation } from '../../types/chat';
import { SourceViewerModal } from './SourceViewerModal';

export function CitationList({ citations }: { citations: ChatCitation[] }) {
  const [expandedIndex, setExpandedIndex] = useState<number | null>(null);
  const [selectedCitation, setSelectedCitation] = useState<ChatCitation | null>(null);

  if (!citations.length) {
    return null;
  }

  return (
    <>
      <div
        aria-label="Verified college sources"
        className="mt-4 border-t border-slate-200 pt-3 dark:border-white/[0.08]"
      >
        <div className="flex items-center justify-between">
          <p className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-[#CBD5E1]">
            <ShieldCheck className="h-3.5 w-3.5 text-emerald-500" />
            Verified Knowledge Hub Sources ({citations.length})
          </p>
          <span className="text-[11px] text-slate-400 dark:text-[#A1AABD]">
            Click to view verbatim passages
          </span>
        </div>

        <ul className="mt-2 space-y-2">
          {citations.map((citation, idx) => {
            const key = citation.id ?? `${citation.documentId}-${idx}`;
            const isExpanded = expandedIndex === idx;
            const uploadedLabel = citation.uploadedAt
              ? citation.uploadedAt.slice(0, 10)
              : undefined;

            return (
              <li
                key={key}
                className="overflow-hidden rounded-xl border border-slate-200 bg-slate-50/70 transition-all hover:border-violet-500/30 dark:border-white/[0.07] dark:bg-[#10172A]"
              >
                <div className="flex items-center justify-between gap-2 px-3 py-2 text-xs">
                  <button
                    type="button"
                    onClick={() => setExpandedIndex(isExpanded ? null : idx)}
                    aria-expanded={isExpanded}
                    className="flex min-w-0 flex-1 items-center gap-2 text-left transition-colors focus-visible:outline-2 focus-visible:outline-[#8B5CF6]"
                  >
                    <BookOpen
                      className="h-3.5 w-3.5 shrink-0 text-violet-600 dark:text-[#8B5CF6]"
                      aria-hidden="true"
                    />
                    <span className="truncate font-medium text-slate-900 dark:text-[#F8FAFC]">
                      {citation.title}
                    </span>
                    {citation.sectionTitle ? (
                      <span className="hidden truncate text-slate-500 sm:inline dark:text-[#A1AABD]">
                        · {citation.sectionTitle}
                      </span>
                    ) : null}
                    {typeof citation.pageNumber === 'number' ? (
                      <span className="shrink-0 font-mono tabular-nums text-slate-500 dark:text-[#A1AABD]">
                        · p. {citation.pageNumber}
                      </span>
                    ) : null}
                  </button>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => setSelectedCitation(citation)}
                      className="flex items-center gap-1 rounded-lg border border-violet-500/30 bg-violet-500/10 px-2 py-1 text-[11px] font-medium text-violet-700 transition-colors hover:bg-violet-500/20 dark:text-[#A78BFA] dark:hover:bg-violet-500/20"
                      title="Open complete verified source modal"
                    >
                      <Eye className="h-3 w-3" />
                      <span>View Source</span>
                    </button>

                    {citation.excerpt ? (
                      <button
                        type="button"
                        onClick={() => setExpandedIndex(isExpanded ? null : idx)}
                        aria-label={isExpanded ? 'Collapse excerpt' : 'Expand excerpt'}
                        className="rounded p-1 text-slate-400 hover:text-slate-600 dark:text-[#A1AABD] dark:hover:text-[#F8FAFC]"
                      >
                        {isExpanded ? (
                          <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
                        ) : (
                          <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
                        )}
                      </button>
                    ) : null}
                  </div>
                </div>

                {isExpanded ? (
                  <div className="border-t border-slate-200 bg-white/50 px-3 py-2.5 text-xs text-slate-600 dark:border-white/[0.07] dark:bg-[#151E33]/70 dark:text-[#CBD5E1]">
                    <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500 dark:text-[#A1AABD]">
                      {citation.category ? (
                        <span className="rounded bg-slate-200/60 px-1.5 py-0.5 text-slate-700 dark:bg-white/[0.08] dark:text-[#CBD5E1]">
                          {citation.category}
                        </span>
                      ) : null}
                      {citation.fileName ? (
                        <span className="font-mono text-[10px]">File: {citation.fileName} ·</span>
                      ) : null}
                      {citation.sectionTitle ? (
                        <span>Section: {citation.sectionTitle} ·</span>
                      ) : null}
                      <span>
                        {typeof citation.pageNumber === 'number'
                          ? `Page ${citation.pageNumber}`
                          : 'Text document'}
                      </span>
                      {uploadedLabel ? <span>· Uploaded {uploadedLabel}</span> : null}
                    </div>
                    {citation.excerpt ? (
                      <p className="mt-2 whitespace-pre-wrap leading-relaxed text-slate-800 dark:text-[#E2E8F0] font-sans">
                        {citation.excerpt}
                      </p>
                    ) : null}
                    <div className="mt-2.5 flex justify-end">
                      <button
                        type="button"
                        onClick={() => setSelectedCitation(citation)}
                        className="inline-flex items-center gap-1 text-[11px] font-medium text-violet-600 hover:text-violet-700 dark:text-[#A78BFA] dark:hover:text-[#C4B5FD]"
                      >
                        <ExternalLink className="h-3 w-3" />
                        Open in Full Source Viewer
                      </button>
                    </div>
                  </div>
                ) : null}
              </li>
            );
          })}
        </ul>
      </div>

      <SourceViewerModal
        citation={selectedCitation}
        onClose={() => setSelectedCitation(null)}
      />
    </>
  );
}
