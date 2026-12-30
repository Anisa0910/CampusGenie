import type { SupportedLanguage } from './navigation';

export interface NoticeDateItem {
  label: string;
  value: string;
  clarity: 'clear' | 'unclear';
}

export interface NoticeDetailItem {
  value: string;
  clarity: 'clear' | 'unclear';
}

export interface NoticeScanResult {
  isReadableNotice: boolean;
  language: SupportedLanguage;
  headline: string;
  summary: string;
  extractedText: string;
  datesAndDeadlines: NoticeDateItem[];
  venues: NoticeDetailItem[];
  organizers: NoticeDetailItem[];
  requiredActions: string[];
  unclearDetails: string[];
  disclaimer: string;
}
