import { WebFormInvitationPayload, WebFormSubmissionPayload } from '../types';

export const WEB_FORM_LOCAL_INBOX_KEY = 'aed_web_form_submissions_v1';
export const WEB_FORM_BROADCAST_CHANNEL = 'aed_cotizaciones_web_v1';

/**
 * Generates an unguessable public invitation token.
 */
export function generateSecureToken(prefix: string = 'inv'): string {
  const bytes = new Uint8Array(12);
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i++) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  const hex = Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('');
  return `${prefix}_${hex}`;
}

/**
 * UTF-8 safe Base64URL encoding for URL hash payloads (strictly sanitized public data only).
 */
export function encodeInvitationToBase64Url(payload: WebFormInvitationPayload): string {
  const json = JSON.stringify(payload);
  const bytes = new TextEncoder().encode(json);
  let bin = '';
  for (let i = 0; i < bytes.length; i++) {
    bin += String.fromCharCode(bytes[i]);
  }
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

/**
 * UTF-8 safe Base64URL decoding for URL hash payloads.
 */
export function decodeInvitationFromBase64Url(encoded: string): WebFormInvitationPayload | null {
  try {
    const clean = encoded.trim().replace(/-/g, '+').replace(/_/g, '/');
    const pad = clean.length % 4 === 0 ? '' : '='.repeat(4 - (clean.length % 4));
    const bin = atob(clean + pad);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) {
      bytes[i] = bin.charCodeAt(i);
    }
    const json = new TextDecoder().decode(bytes);
    const parsed = JSON.parse(json);
    if (!parsed || parsed.version !== 1 || !Array.isArray(parsed.capitulos)) {
      return null;
    }
    return parsed as WebFormInvitationPayload;
  } catch {
    return null;
  }
}

/**
 * Saves a web form submission to the local browser inbox and broadcasts to open tabs
 * (enables immediate live preview & testing without exposing any internal app data).
 */
export function pushSubmissionToLocalInbox(submission: WebFormSubmissionPayload): void {
  try {
    const raw = localStorage.getItem(WEB_FORM_LOCAL_INBOX_KEY);
    const list: WebFormSubmissionPayload[] = raw ? JSON.parse(raw) : [];
    const exists = list.some(item => item.submissionId === submission.submissionId);
    if (!exists) {
      list.push(submission);
      localStorage.setItem(WEB_FORM_LOCAL_INBOX_KEY, JSON.stringify(list));
    }
  } catch {
    // Ignore storage quota or restricted context
  }

  try {
    if (typeof BroadcastChannel !== 'undefined') {
      const ch = new BroadcastChannel(WEB_FORM_BROADCAST_CHANNEL);
      ch.postMessage({ type: 'NEW_WEB_SUBMISSION', submission });
      ch.close();
    }
  } catch {
    // Ignore BroadcastChannel errors
  }
}

/**
 * Formats COP currency without decimals for clean contractor display.
 */
export function formatCopCurrency(val: number): string {
  if (!Number.isFinite(val)) return '$0';
  return new Intl.NumberFormat('es-CO', {
    style: 'currency',
    currency: 'COP',
    maximumFractionDigits: 0
  }).format(Math.round(val));
}

export function formatQtyDisplay(val: number): string {
  if (!Number.isFinite(val)) return '0';
  return new Intl.NumberFormat('es-CO', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2
  }).format(val);
}
