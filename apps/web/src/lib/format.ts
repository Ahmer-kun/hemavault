import type {
  BloodGroup,
  DonationState,
  RequestStatus,
  RequestUrgency,
  TransferStatus,
  UnitState,
} from './api/types';

export const BLOOD_GROUPS: BloodGroup[] = [
  'O_NEG',
  'O_POS',
  'A_NEG',
  'A_POS',
  'B_NEG',
  'B_POS',
  'AB_NEG',
  'AB_POS',
];

export function bloodGroupLabel(group: BloodGroup | string | null | undefined): string {
  if (!group) return 'Not recorded';
  if (group === 'UNKNOWN') return 'Unknown';
  return group.replace('_POS', '+').replace('_NEG', '\u2212');
}

export function humanize(value: string | null | undefined): string {
  if (!value) return 'Unknown';
  return value
    .toLowerCase()
    .split('_')
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}

export function formatDate(value: string | null | undefined): string {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return new Intl.DateTimeFormat(undefined, {
    year: 'numeric',
    month: 'short',
    day: '2-digit',
  }).format(date);
}

export function formatDateTime(value: string | null | undefined): string {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return new Intl.DateTimeFormat(undefined, {
    year: 'numeric',
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

export function formatRelative(value: string | null | undefined): string {
  if (!value) return '—';
  const date = new Date(value);
  const diff = date.getTime() - Date.now();
  if (Number.isNaN(diff)) return '—';
  const minutes = Math.round(diff / 60_000);
  const formatter = new Intl.RelativeTimeFormat(undefined, { numeric: 'auto' });
  if (Math.abs(minutes) < 60) return formatter.format(minutes, 'minute');
  const hours = Math.round(minutes / 60);
  if (Math.abs(hours) < 24) return formatter.format(hours, 'hour');
  return formatter.format(Math.round(hours / 24), 'day');
}

export function formatNumber(
  value: number | null | undefined,
  options?: Intl.NumberFormatOptions,
): string {
  if (value === null || value === undefined || Number.isNaN(value)) return '—';
  return new Intl.NumberFormat(undefined, options).format(value);
}

export function formatPercent(value: number | null | undefined): string {
  if (value === null || value === undefined || Number.isNaN(value)) return '—';
  return new Intl.NumberFormat(undefined, { style: 'percent', maximumFractionDigits: 1 }).format(
    value,
  );
}

export function toDateInputValue(value: string | null | undefined): string {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return date.toISOString().slice(0, 10);
}

export function toDateTimeInputValue(value: string | null | undefined): string {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60_000);
  return local.toISOString().slice(0, 16);
}

export function daysUntil(value: string | null | undefined): number | null {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return Math.ceil((date.getTime() - Date.now()) / 86_400_000);
}

const REQUEST_STATUS_TONES: Record<
  RequestStatus,
  'neutral' | 'info' | 'success' | 'warning' | 'danger'
> = {
  DRAFT: 'neutral',
  SUBMITTED: 'info',
  UNDER_REVIEW: 'info',
  APPROVED: 'success',
  RESERVED: 'info',
  PARTIALLY_FULFILLED: 'warning',
  FULFILLED: 'success',
  REJECTED: 'danger',
  CANCELLED: 'neutral',
  EXPIRED: 'warning',
};

export function requestStatusTone(
  status: RequestStatus,
): 'neutral' | 'info' | 'success' | 'warning' | 'danger' {
  return REQUEST_STATUS_TONES[status] ?? 'neutral';
}

export function requestUrgencyTone(
  urgency: RequestUrgency,
): 'neutral' | 'info' | 'warning' | 'danger' {
  switch (urgency) {
    case 'EMERGENCY':
      return 'danger';
    case 'CRITICAL':
      return 'danger';
    case 'URGENT':
      return 'warning';
    default:
      return 'neutral';
  }
}

const UNIT_STATE_TONES: Record<UnitState, 'neutral' | 'info' | 'success' | 'warning' | 'danger'> = {
  COLLECTED: 'neutral',
  QUARANTINED: 'warning',
  AVAILABLE: 'success',
  RESERVED: 'info',
  TRANSFER_PENDING: 'info',
  IN_TRANSIT: 'info',
  RECEIVED: 'info',
  RECEIVED_BY_DESTINATION: 'info',
  ISSUED: 'neutral',
  EXPIRED: 'danger',
  DISCARDED: 'neutral',
  RECALLED: 'danger',
  CLOSED: 'neutral',
  USED: 'neutral',
};

export function unitStateTone(
  state: UnitState,
): 'neutral' | 'info' | 'success' | 'warning' | 'danger' {
  return UNIT_STATE_TONES[state] ?? 'neutral';
}

const DONATION_STATE_TONES: Record<
  DonationState,
  'neutral' | 'info' | 'success' | 'warning' | 'danger'
> = {
  SCHEDULED: 'info',
  CHECKED_IN: 'info',
  COLLECTED: 'neutral',
  SCREENING: 'warning',
  QUARANTINED: 'warning',
  RELEASED: 'success',
  REJECTED: 'danger',
  CANCELLED: 'neutral',
  COMPLETED: 'success',
};

export function donationStateTone(
  state: DonationState,
): 'neutral' | 'info' | 'success' | 'warning' | 'danger' {
  return DONATION_STATE_TONES[state] ?? 'neutral';
}

const TRANSFER_STATUS_TONES: Record<
  TransferStatus,
  'neutral' | 'info' | 'success' | 'warning' | 'danger'
> = {
  REQUESTED: 'info',
  APPROVED: 'info',
  PACKED: 'info',
  DISPATCHED: 'warning',
  IN_TRANSIT: 'warning',
  RECEIVED: 'success',
  REJECTED: 'danger',
  CANCELLED: 'neutral',
};

export function transferStatusTone(
  status: TransferStatus,
): 'neutral' | 'info' | 'success' | 'warning' | 'danger' {
  return TRANSFER_STATUS_TONES[status] ?? 'neutral';
}

const CAMPAIGN_STATUS_TONES: Record<string, 'neutral' | 'info' | 'success' | 'warning' | 'danger'> =
  {
    DRAFT: 'neutral',
    PUBLISHED: 'success',
    CANCELLED: 'neutral',
    COMPLETED: 'info',
    CONFIRMED: 'success',
    CHECKED_IN: 'info',
  };

export function campaignStatusToneValue(
  status: string,
): 'neutral' | 'info' | 'success' | 'warning' | 'danger' {
  return CAMPAIGN_STATUS_TONES[status] ?? 'neutral';
}

export function titleCase(value: string): string {
  return value
    .split(/[_\s-]+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1).toLowerCase())
    .join(' ');
}
