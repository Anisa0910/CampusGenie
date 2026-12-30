export type EventCategory = 'Academic' | 'Technical' | 'Cultural' | 'Sports';
export type EventStatus = 'active' | 'cancelled' | 'archived';

export interface PublicCampusEvent {
  id: string;
  title: string;
  description: string;
  category: EventCategory;
  startAtUtc: string;
  endAtUtc?: string;
  startAtFormatted: string;
  endAtFormatted?: string;
  timezone: string;
  venue: string;
  status: 'active';
}

export interface AdminCampusEvent {
  id: string;
  title: string;
  description: string;
  category: EventCategory;
  startAtUtc: string;
  endAtUtc?: string;
  startAtFormatted: string;
  endAtFormatted?: string;
  timezone: string;
  venue: string;
  status: EventStatus;
  isPublic: boolean;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface EventMutationPayload {
  title: string;
  description: string;
  category: EventCategory;
  startAt: string;
  endAt?: string | null;
  venue: string;
  status: EventStatus;
  isPublic: boolean;
}
