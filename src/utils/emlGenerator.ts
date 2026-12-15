/**
 * Generador nativo de borradores de correo MIME (.eml con X-Unsent: 1) con adjuntos reales.
 * Al abrir el archivo .eml en Outlook (o Thunderbird / Apple Mail), se despliega directamente
 * como correo listo para enviar con Para, CC, Asunto, Cuerpo HTML y TODOS los PDFs y anexos ya adjuntos.
 * Incluye también exportación auxiliar de adjuntos en paquete .ZIP para clientes webmail.
 */

import { buildZip, ZipInputFile } from './zipWriter';

export interface EmlAttachment {
  filename: string;
  mimeType: string;
  bytes: Uint8Array;
}

export interface EmlBuildOptions {
  to: string[];
  cc?: string[];
  subject: string;
  textBody: string;
  htmlBody?: string;
  attachments: EmlAttachment[];
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, Math.min(i + chunkSize, bytes.length));
    binary += String.fromCharCode.apply(null, Array.from(slice));
  }
  if (typeof btoa === 'function') {
    return btoa(binary);
  }
  return Buffer.from(bytes).toString('base64');
}

function base64ToBytes(base64: string): Uint8Array {
  const clean = base64.replace(/\s+/g, '');
  if (typeof atob === 'function') {
    const bin = atob(clean);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }
  return new Uint8Array(Buffer.from(clean, 'base64'));
}

function wrapBase64(b64: string, lineLen = 76): string {
  const lines: string[] = [];
  for (let i = 0; i < b64.length; i += lineLen) {
    lines.push(b64.slice(i, i + lineLen));
  }
  return lines.join('\r\n');
}

function encodeRfc2047Utf8(str: string): string {
  const encoder = new TextEncoder();
  const bytes = encoder.encode(str);
  return `=?UTF-8?B?${bytesToBase64(bytes)}?=`;
}

function sanitizeFilename(name: string): string {
  return String(name || 'adjunto.bin')
    .replace(/[\\/:*?"<>|]+/g, '_')
    .replace(/\s+/g, '_')
    .trim();
}

export function inferMimeTypeFromFilename(filename: string): string {
  const lower = filename.toLowerCase();
  if (lower.endsWith('.pdf')) return 'application/pdf';
  if (lower.endsWith('.xlsx')) return 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
  if (lower.endsWith('.xls')) return 'application/vnd.ms-excel';
  if (lower.endsWith('.docx')) return 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
  if (lower.endsWith('.doc')) return 'application/msword';
  if (lower.endsWith('.png')) return 'image/png';
  if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) return 'image/jpeg';
  if (lower.endsWith('.zip')) return 'application/zip';
  if (lower.endsWith('.csv')) return 'text/csv';
  return 'application/octet-stream';
}

export function base64ToAttachment(
  filename: string,
  base64: string,
  mimeType?: string
): EmlAttachment | null {
  try {
    const bytes = base64ToBytes(base64);
    if (bytes.length === 0) return null;
    return {
      filename: sanitizeFilename(filename),
      mimeType: mimeType || inferMimeTypeFromFilename(filename),
      bytes
    };
  } catch {
    return null;
  }
}

export function dataUrlToAttachment(
  filename: string,
  dataUrl: string,
  fallbackMime?: string
): EmlAttachment | null {
  try {
    const commaIdx = dataUrl.indexOf(',');
    if (commaIdx < 0) return null;
    const header = dataUrl.slice(0, commaIdx);
    const mimeMatch = header.match(/^data:([^;]+);base64/i);
    const mime = mimeMatch ? mimeMatch[1] : fallbackMime || inferMimeTypeFromFilename(filename);
    const b64 = dataUrl.slice(commaIdx + 1);
    return base64ToAttachment(filename, b64, mime);
  } catch {
    return null;
  }
}

export async function fileToAttachment(file: File): Promise<EmlAttachment> {
  const ab = await file.arrayBuffer();
  return {
    filename: sanitizeFilename(file.name),
    mimeType: file.type || inferMimeTypeFromFilename(file.name),
    bytes: new Uint8Array(ab)
  };
}

function escapeHtml(text: string): string {
  return String(text || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function textToSimpleHtml(text: string, attachmentNames: string[]): string {
  const paragraphs = escapeHtml(text).replace(/\n/g, '<br/>');
  const attHtml =
    attachmentNames.length > 0
      ? `<div style="margin-top:16px;padding:12px 14px;background:#f0fdf4;border:1px solid #86efac;border-radius:8px;font-family:Calibri,Arial,sans-serif;font-size:10.5pt;">
          <strong style="color:#166534;">Archivos adjuntos incluidos en este correo (${attachmentNames.length}):</strong>
          <ul style="margin:6px 0 0 18px;padding:0;color:#14532d;">
            ${attachmentNames.map(n => `<li>${escapeHtml(n)}</li>`).join('')}
          </ul>
        </div>`
      : '';

  return `<!DOCTYPE html>
<html lang="es">
<head><meta charset="UTF-8" /></head>
<body style="font-family:Calibri,Arial,sans-serif;font-size:10.5pt;color:#0f172a;line-height:1.5;">
  <div style="border-left:4px solid #1a3560;padding-left:14px;">
    ${paragraphs}
  </div>
  ${attHtml}
</body>
</html>`;
}

/**
 * Construye el archivo MIME RFC-5322 (.eml) con X-Unsent: 1 y todos los adjuntos binarios en Base64.
 */
export function buildEmlBytes(options: EmlBuildOptions): Uint8Array {
  const boundaryMixed = `----=_AED_Mixed_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const boundaryAlt = `----=_AED_Alt_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const encoder = new TextEncoder();

  const cleanTo = Array.from(new Set(options.to.map(s => s.trim()).filter(Boolean)));
  const cleanCc = Array.from(new Set((options.cc || []).map(s => s.trim()).filter(Boolean)));
  const attNames = options.attachments.map(a => a.filename);
  const htmlBody = options.htmlBody || textToSimpleHtml(options.textBody, attNames);

  const lines: string[] = [];
  lines.push(`X-Unsent: 1`);
  lines.push(`Date: ${new Date().toUTCString()}`);
  lines.push(`To: ${cleanTo.join(', ')}`);
  if (cleanCc.length > 0) {
    lines.push(`Cc: ${cleanCc.join(', ')}`);
  }
  lines.push(`Subject: ${encodeRfc2047Utf8(options.subject)}`);
  lines.push(`MIME-Version: 1.0`);
  lines.push(`Content-Type: multipart/mixed; boundary="${boundaryMixed}"`);
  lines.push('');
  lines.push('This is a multi-part message in MIME format.');
  lines.push('');

  // Parte 1: Cuerpo multipart/alternative (texto plano + HTML)
  lines.push(`--${boundaryMixed}`);
  lines.push(`Content-Type: multipart/alternative; boundary="${boundaryAlt}"`);
  lines.push('');

  // 1a: Texto plano UTF-8 Base64
  lines.push(`--${boundaryAlt}`);
  lines.push('Content-Type: text/plain; charset="UTF-8"');
  lines.push('Content-Transfer-Encoding: base64');
  lines.push('');
  lines.push(wrapBase64(bytesToBase64(encoder.encode(options.textBody))));
  lines.push('');

  // 1b: HTML UTF-8 Base64
  lines.push(`--${boundaryAlt}`);
  lines.push('Content-Type: text/html; charset="UTF-8"');
  lines.push('Content-Transfer-Encoding: base64');
  lines.push('');
  lines.push(wrapBase64(bytesToBase64(encoder.encode(htmlBody))));
  lines.push('');
  lines.push(`--${boundaryAlt}--`);
  lines.push('');

  // Partes 2..N: Adjuntos binarios reales
  for (const att of options.attachments) {
    const safeName = sanitizeFilename(att.filename);
    const encodedName = encodeRfc2047Utf8(safeName);
    lines.push(`--${boundaryMixed}`);
    lines.push(`Content-Type: ${att.mimeType}; name="${encodedName}"`);
    lines.push(`Content-Disposition: attachment; filename="${encodedName}"`);
    lines.push('Content-Transfer-Encoding: base64');
    lines.push('');
    lines.push(wrapBase64(bytesToBase64(att.bytes)));
    lines.push('');
  }

  lines.push(`--${boundaryMixed}--`);
  lines.push('');

  return encoder.encode(lines.join('\r\n'));
}

export function triggerBlobDownload(bytes: Uint8Array, filename: string, mimeType: string): void {
  const blob = new Blob([bytes as BlobPart], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => {
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }, 500);
}

export function downloadEmlWithAttachments(
  emlFilename: string,
  options: EmlBuildOptions
): { emlFilename: string; attachmentsCount: number; attachmentNames: string[] } {
  const safeEmlName = sanitizeFilename(emlFilename.endsWith('.eml') ? emlFilename : `${emlFilename}.eml`);
  const emlBytes = buildEmlBytes(options);
  triggerBlobDownload(emlBytes, safeEmlName, 'message/rfc822');
  return {
    emlFilename: safeEmlName,
    attachmentsCount: options.attachments.length,
    attachmentNames: options.attachments.map(a => a.filename)
  };
}

export function downloadAttachmentsZip(
  zipFilename: string,
  attachments: EmlAttachment[]
): void {
  const safeZipName = sanitizeFilename(zipFilename.endsWith('.zip') ? zipFilename : `${zipFilename}.zip`);
  const files: ZipInputFile[] = attachments.map(a => ({
    name: a.filename,
    data: a.bytes
  }));
  const zipBytes = buildZip(files);
  triggerBlobDownload(zipBytes, safeZipName, 'application/zip');
}
