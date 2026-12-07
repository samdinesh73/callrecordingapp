import type { LeadStatus } from '../types/crm';

export const STATUS_META: Record<
  LeadStatus,
  { label: string; bg: string; text: string; border: string }
> = {
  NEW: {
    label: 'New',
    bg: '#f0f9ff',
    text: '#0369a1',
    border: '#bae6fd',
  },
  FOLLOW_UP: {
    label: 'Follow-up',
    bg: '#fffbeb',
    text: '#b45309',
    border: '#fde68a',
  },
  INTERESTED: {
    label: 'Interested',
    bg: '#eef2ff',
    text: '#4338ca',
    border: '#c7d2fe',
  },
  SITE_VISIT: {
    label: 'Site Visit',
    bg: '#faf5ff',
    text: '#7e22ce',
    border: '#e9d5ff',
  },
  CLOSED: {
    label: 'Closed',
    bg: '#ecfdf5',
    text: '#047857',
    border: '#a7f3d0',
  },
  NOT_INTERESTED: {
    label: 'Not Interested',
    bg: '#f1f5f9',
    text: '#475569',
    border: '#cbd5e1',
  },
};

export function normalizePhoneTail(phone: string | null | undefined): string {
  const digits = String(phone || '').replace(/\D/g, '');
  return digits.length > 10 ? digits.slice(-10) : digits;
}

export function formatDurationSeconds(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const m = String(Math.floor(safe / 60)).padStart(2, '0');
  const s = String(safe % 60).padStart(2, '0');
  return `${m}:${s}`;
}

export function formatShortDateTime(isoStr: string | null | undefined): string {
  if (!isoStr) return '';
  const d = new Date(isoStr);
  if (Number.isNaN(d.getTime())) return String(isoStr);
  return d.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });
}

export function isTodayIso(isoStr: string | null | undefined): boolean {
  if (!isoStr) return false;
  const d = new Date(isoStr);
  if (Number.isNaN(d.getTime())) return false;
  const now = new Date();
  return (
    d.getFullYear() === now.getFullYear() &&
    d.getMonth() === now.getMonth() &&
    d.getDate() === now.getDate()
  );
}
