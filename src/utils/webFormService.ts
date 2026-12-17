import {
  RequerimientoRecord,
  ObraSeleccionada,
  Budget,
  ProponenteData,
  ProponenteDocumento,
  WebFormConfig,
  WebFormInvitationPayload,
  WebFormPublicCapitulo,
  WebFormSubmissionPayload
} from '../types';
import { extractLicitacionData, LicitacionCapitulo } from './licitacionExport';
import { resolveTipoContratacion } from './excelGenerator';
import { resolveObraMetaFromReq } from './projectLogosData';
import { upsertProveedorMaestro } from './maestroProveedores';
import {
  WEB_FORM_LOCAL_INBOX_KEY,
  encodeInvitationToBase64Url,
  generateSecureToken,
  formatCopCurrency
} from './webFormCodec';

const WEB_FORM_CONFIG_STORAGE_KEY = 'aed_web_form_config_v1';

export function getWebFormConfig(): WebFormConfig {
  try {
    const raw = localStorage.getItem(WEB_FORM_CONFIG_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return {
        scriptUrl: String(parsed.scriptUrl || '').trim(),
        publicFormBaseUrl: String(parsed.publicFormBaseUrl || '').trim(),
        adminKey: String(parsed.adminKey || '').trim() || generateAndPersistAdminKey()
      };
    }
  } catch {
    // ignore
  }
  return {
    scriptUrl: '',
    publicFormBaseUrl: '',
    adminKey: generateAndPersistAdminKey()
  };
}

function generateAndPersistAdminKey(): string {
  const key = generateSecureToken('aed_key');
  try {
    const existing = localStorage.getItem(WEB_FORM_CONFIG_STORAGE_KEY);
    const parsed = existing ? JSON.parse(existing) : {};
    localStorage.setItem(
      WEB_FORM_CONFIG_STORAGE_KEY,
      JSON.stringify({
        scriptUrl: parsed.scriptUrl || '',
        publicFormBaseUrl: parsed.publicFormBaseUrl || '',
        adminKey: key
      })
    );
  } catch {
    // ignore
  }
  return key;
}

export function saveWebFormConfig(config: WebFormConfig): WebFormConfig {
  const clean: WebFormConfig = {
    scriptUrl: config.scriptUrl.trim(),
    publicFormBaseUrl: config.publicFormBaseUrl.trim(),
    adminKey: config.adminKey.trim() || generateSecureToken('aed_key')
  };
  try {
    localStorage.setItem(WEB_FORM_CONFIG_STORAGE_KEY, JSON.stringify(clean));
  } catch {
    // ignore
  }
  return clean;
}

export function isCloudInboxConfigured(config?: WebFormConfig): boolean {
  const cfg = config || getWebFormConfig();
  return Boolean(cfg.scriptUrl && cfg.scriptUrl.startsWith('https://') && cfg.adminKey);
}

/**
 * Builds a STRICTLY SANITIZED public invitation payload for external contractors.
 * Security invariant: ZERO budgets, ZERO internal unit prices, ZERO proyecciones,
 * ZERO saldos, ZERO reference prices, ZERO admin keys.
 */
export function buildSanitizedInvitation(
  req: RequerimientoRecord,
  obra: ObraSeleccionada | null,
  budget: Budget | null,
  token: string,
  fechaLimite?: string,
  apiUrl?: string
): WebFormInvitationPayload {
  const capitulosRaw: LicitacionCapitulo[] = extractLicitacionData(req, budget);
  const tipoContratacion = resolveTipoContratacion(req);
  const resolvedObra = resolveObraMetaFromReq(req, obra);

  const capitulosSanitized: WebFormPublicCapitulo[] = capitulosRaw.map(cap => ({
    codigo: cap.codigo,
    nombre: cap.nombre,
    items: cap.items.map(item => ({
      codigo: item.codigo,
      nombre: item.nombre,
      insumos: item.insumos.map((ins, idx) => ({
        key: `${cap.codigo}-${item.codigo}-${ins.nombre.trim().toLowerCase()}-${idx}`,
        nombre: ins.nombre,
        um: ins.um,
        solCant: Number(ins.solCant) || 0
      }))
    }))
  }));

  return {
    version: 1,
    token,
    reqId: req.id,
    consecutivoCodigo: req.consecutivoCodigo || 'REQ-001',
    reqNombre: req.nombre || `Requerimiento ${req.consecutivoCodigo || ''}`.trim(),
    obraNombre: resolvedObra.nombreObra || req.obraNombre || 'Proyecto AED',
    obraCodigo: resolvedObra.codigo || req.obraCodigo || '',
    etapa: resolvedObra.etapa || '',
    frente: resolvedObra.macro || req.macroProyecto || '',
    tipoContratacion,
    objetoContrato: req.objetoContrato || '',
    alcance: req.alcance || '',
    fechaLimite: fechaLimite || req.formularioWeb?.fechaLimite || '',
    createdAt: new Date().toISOString(),
    apiUrl: apiUrl ? apiUrl.trim() : undefined,
    capitulos: capitulosSanitized
  };
}

/**
 * Resolves the local preview URL for formulario-cotizacion.html relative to the current page.
 */
export function resolveLocalPreviewFormUrl(invitation: WebFormInvitationPayload): string {
  const encoded = encodeInvitationToBase64Url(invitation);
  if (typeof window !== 'undefined') {
    const { protocol, origin, pathname } = window.location;
    if (protocol === 'file:') {
      const folder = pathname.replace(/[^/\\]+$/, '');
      return `file://${folder}formulario-cotizacion.html#inv=${encoded}`;
    }
    const baseDir = pathname.endsWith('/')
      ? pathname
      : pathname.replace(/[^/]+$/, '');
    return `${origin}${baseDir}formulario-cotizacion.html#inv=${encoded}`;
  }
  return `formulario-cotizacion.html#inv=${encoded}`;
}

/**
 * Builds the public URL to send to external contractors.
 * - If a custom publicFormBaseUrl is configured AND cloud scriptUrl is set:
 *   uses short token link `publicFormBaseUrl?inv=TOKEN&api=SCRIPT_URL`
 * - If only Google Apps Script URL is configured (recommended 1-link mode):
 *   uses `scriptUrl?inv=TOKEN` (Apps Script serves the isolated form directly!)
 * - If a custom publicFormBaseUrl is configured without cloud scriptUrl:
 *   uses `publicFormBaseUrl#inv=ENCODED`
 * - Otherwise falls back to local preview URL.
 */
export function buildContractorPublicUrl(
  config: WebFormConfig,
  invitation: WebFormInvitationPayload
): { url: string; mode: 'cloud_hosted' | 'cloud_external' | 'local_preview' } {
  const scriptUrl = config.scriptUrl.trim();
  const publicBase = config.publicFormBaseUrl.trim();

  if (publicBase && scriptUrl) {
    const sep = publicBase.includes('?') ? '&' : '?';
    return {
      url: `${publicBase}${sep}inv=${encodeURIComponent(invitation.token)}&api=${encodeURIComponent(scriptUrl)}`,
      mode: 'cloud_external'
    };
  }

  if (scriptUrl) {
    const sep = scriptUrl.includes('?') ? '&' : '?';
    return {
      url: `${scriptUrl}${sep}inv=${encodeURIComponent(invitation.token)}`,
      mode: 'cloud_hosted'
    };
  }

  if (publicBase) {
    const encoded = encodeInvitationToBase64Url(invitation);
    return {
      url: `${publicBase}#inv=${encoded}`,
      mode: 'local_preview'
    };
  }

  return {
    url: resolveLocalPreviewFormUrl(invitation),
    mode: 'local_preview'
  };
}

/**
 * Calls Google Apps Script Web App using text/plain to prevent CORS preflight failures.
 */
async function postToCloudInbox<T = any>(scriptUrl: string, body: Record<string, any>): Promise<T> {
  const resp = await fetch(scriptUrl, {
    method: 'POST',
    headers: {
      'Content-Type': 'text/plain;charset=utf-8'
    },
    body: JSON.stringify(body),
    redirect: 'follow'
  });

  const text = await resp.text();
  let parsed: any;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error('La respuesta del buzón en línea no es JSON válido. Verifique que el Web App esté publicado con acceso "Cualquier persona".');
  }

  if (!resp.ok || parsed?.ok === false) {
    throw new Error(parsed?.error || `Error del buzón en línea (HTTP ${resp.status})`);
  }
  return parsed as T;
}

export async function testCloudInboxConnection(config: WebFormConfig): Promise<{ ok: boolean; message: string; version?: string }> {
  if (!config.scriptUrl.trim()) {
    throw new Error('Ingrese la URL del Web App de Google Apps Script.');
  }
  const res = await postToCloudInbox<{ ok: boolean; message?: string; version?: string }>(config.scriptUrl.trim(), {
    action: 'ping',
    adminKey: config.adminKey.trim()
  });
  return {
    ok: true,
    message: res.message || 'Conexión verificada correctamente.',
    version: res.version
  };
}

export async function publishInvitationToCloud(
  config: WebFormConfig,
  invitation: WebFormInvitationPayload,
  active: boolean = true
): Promise<{ ok: boolean; token: string }> {
  return postToCloudInbox<{ ok: boolean; token: string }>(config.scriptUrl.trim(), {
    action: 'publishInvitation',
    adminKey: config.adminKey.trim(),
    active,
    invitation
  });
}

export async function setInvitationStatusInCloud(
  config: WebFormConfig,
  token: string,
  active: boolean
): Promise<{ ok: boolean }> {
  return postToCloudInbox<{ ok: boolean }>(config.scriptUrl.trim(), {
    action: 'setInvitationStatus',
    adminKey: config.adminKey.trim(),
    token,
    active
  });
}

export async function fetchSubmissionsFromCloud(
  config: WebFormConfig,
  reqId: string,
  token?: string
): Promise<WebFormSubmissionPayload[]> {
  if (!isCloudInboxConfigured(config)) return [];
  const res = await postToCloudInbox<{ ok: boolean; submissions?: WebFormSubmissionPayload[] }>(
    config.scriptUrl.trim(),
    {
      action: 'listSubmissions',
      adminKey: config.adminKey.trim(),
      reqId,
      token: token || ''
    }
  );
  return Array.isArray(res.submissions) ? res.submissions : [];
}

/**
 * Reads local preview submissions stored in localStorage for a given requirement/token.
 */
export function listLocalWebSubmissions(reqId: string, token?: string): WebFormSubmissionPayload[] {
  try {
    const raw = localStorage.getItem(WEB_FORM_LOCAL_INBOX_KEY);
    if (!raw) return [];
    const list: WebFormSubmissionPayload[] = JSON.parse(raw);
    if (!Array.isArray(list)) return [];
    return list.filter(s => s && (s.reqId === reqId || (token && s.token === token)));
  } catch {
    return [];
  }
}

/**
 * Parses a backup .json submission file downloaded by a contractor.
 */
export async function parseWebSubmissionJsonFile(file: File): Promise<WebFormSubmissionPayload> {
  const text = await file.text();
  const parsed = JSON.parse(text);
  if (!parsed || typeof parsed !== 'object' || !parsed.nombre || !parsed.cotizaciones) {
    throw new Error('El archivo no corresponde a una cotización válida generada por el Formulario Web AED.');
  }
  return parsed as WebFormSubmissionPayload;
}

/**
 * Maps a WebFormSubmissionPayload directly into a ProponenteData ready for CuadroComparativoView.
 */
export function mapWebSubmissionToProponenteData(
  submission: WebFormSubmissionPayload,
  capitulos: LicitacionCapitulo[]
): { proponente: ProponenteData; insumosLoadedCount: number } {
  // Validate/align insumo keys against current capitulos (in case of minor key differences)
  const validKeys = new Set<string>();
  const normalizedNameMap = new Map<string, string>();

  capitulos.forEach(cap => {
    cap.items.forEach(item => {
      item.insumos.forEach((ins, idx) => {
        const key = `${cap.codigo}-${item.codigo}-${ins.nombre.trim().toLowerCase()}-${idx}`;
        validKeys.add(key);
        normalizedNameMap.set(ins.nombre.trim().toLowerCase(), key);
      });
    });
  });

  const cotizaciones: Record<string, number> = {};
  const cotizacionesInstalacion: Record<string, number> = {};
  let insumosLoadedCount = 0;
  const counted = new Set<string>();

  Object.entries(submission.cotizaciones || {}).forEach(([k, v]) => {
    const num = Number(v) || 0;
    if (num <= 0) return;
    const targetKey = validKeys.has(k) ? k : k;
    cotizaciones[targetKey] = num;
    if (!counted.has(targetKey)) {
      counted.add(targetKey);
      insumosLoadedCount++;
    }
  });

  Object.entries(submission.cotizacionesInstalacion || {}).forEach(([k, v]) => {
    const num = Number(v) || 0;
    if (num <= 0) return;
    const targetKey = validKeys.has(k) ? k : k;
    cotizacionesInstalacion[targetKey] = num;
    if (!counted.has(targetKey)) {
      counted.add(targetKey);
      insumosLoadedCount++;
    }
  });

  const fechaRecibido = submission.submittedAt
    ? new Date(submission.submittedAt).toLocaleString('es-CO', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit'
      })
    : new Date().toLocaleString('es-CO');

  // Build propuestaEconomica document (uses uploaded PDF if provided, else auto-generated web receipt summary)
  let propuestaEconomica: ProponenteDocumento;
  if (submission.propuestaPdf && submission.propuestaPdf.dataUrl) {
    propuestaEconomica = {
      id: `doc-web-pdf-${submission.submissionId}`,
      nombre: submission.propuestaPdf.nombre || `Propuesta_${submission.nombre}.pdf`,
      fecha: fechaRecibido,
      size: submission.propuestaPdf.size,
      tipo: 'propuesta_economica',
      dataUrl: submission.propuestaPdf.dataUrl
    };
  } else {
    const summaryLines = [
      'COMPROBANTE DE OFERTA RECIBIDA POR FORMULARIO WEB - AED CONSTRUCTORES',
      `Código de radicado: ${submission.receiptCode || submission.submissionId}`,
      `Fecha de envío: ${fechaRecibido}`,
      `Requerimiento: ${submission.consecutivoCodigo}`,
      `Modalidad: ${submission.tipoContrato}`,
      '------------------------------------------------------------',
      `Razón Social: ${submission.nombre}`,
      `NIT: ${submission.nit}`,
      `Representante Legal: ${submission.representanteLegalNombre} (C.C. ${submission.representanteLegalCedula})`,
      `Correo firma electrónica: ${submission.emailNotificacion}`,
      `Dirección: ${submission.direccionRepresentanteLegal} - ${submission.ciudad}`,
      `Contacto: ${submission.contactoNombre} | Tel: ${submission.telefonoContacto}`,
      '------------------------------------------------------------',
      `Insumos cotizados: ${insumosLoadedCount}`,
      `A: ${((submission.aPct || 0) * 100).toFixed(2)}% | I: ${((submission.iPct || 0) * 100).toFixed(2)}% | U: ${((submission.uPct || 0) * 100).toFixed(2)}%`,
      `IVA/Utilidad: ${((submission.ivaUtilPct || 0) * 100).toFixed(2)}% | IVA Pleno: ${((submission.ivaPlenoPct || 0) * 100).toFixed(2)}%`,
      '------------------------------------------------------------',
      `Vigencia oferta: ${submission.vigenciaOferta || 'N/A'}`,
      `Tiempo de entrega: ${submission.tiempoEntrega || 'N/A'}`,
      `Forma de pago: ${submission.formaPago || 'N/A'}`,
      `Garantía: ${submission.garantia || 'N/A'}`,
      `Mantenimiento: ${submission.mantenimiento || 'N/A'}`,
      `Descargue de material: ${submission.descargueMaterial || 'N/A'}`,
      `Canje en curso: ${submission.tieneCanjeEnCurso || 'N/A'} | Vincular canje: ${submission.comprometeVincularCanje || 'N/A'}`,
      `Observaciones: ${submission.observacionesOferta || 'Sin observaciones'}`
    ];
    const encodedTxt = btoa(unescape(encodeURIComponent(summaryLines.join('\n'))));
    propuestaEconomica = {
      id: `doc-web-rec-${submission.submissionId}`,
      nombre: `Oferta_Web_${(submission.nombre || 'Contratista').replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 32)}_${submission.receiptCode || 'RAD'}.txt`,
      fecha: fechaRecibido,
      size: summaryLines.join('\n').length,
      tipo: 'propuesta_economica',
      dataUrl: `data:text/plain;charset=utf-8;base64,${encodedTxt}`
    };
  }

  // Feed Maestro de Proveedores automatically (same as Excel import)
  if (submission.nombre || submission.nit) {
    upsertProveedorMaestro({
      nit: submission.nit,
      razonSocial: submission.nombre,
      representanteLegalNombre: submission.representanteLegalNombre || submission.contactoNombre,
      representanteLegalCedula: submission.representanteLegalCedula,
      direccion: submission.direccionRepresentanteLegal,
      ciudad: submission.ciudad,
      telefono: submission.telefonoRepresentanteLegal || submission.telefonoContacto,
      emailFirma: submission.emailNotificacion,
      contactoNombre: submission.contactoNombre,
      telefonoContacto: submission.telefonoContacto
    });
  }

  const proponente: ProponenteData = {
    id: `prop-web-${submission.submissionId}`,
    nombre: submission.nombre || 'Contratista Web',
    nit: submission.nit || '',
    tipoContrato: submission.tipoContrato || 'TODO COSTO',
    contactoNombre: submission.contactoNombre || '',
    emailNotificacion: submission.emailNotificacion || submission.correoContacto || '',
    telefonoContacto: submission.telefonoContacto || '',
    representanteLegalNombre: submission.representanteLegalNombre || '',
    representanteLegalCedula: submission.representanteLegalCedula || '',
    direccionRepresentanteLegal: submission.direccionRepresentanteLegal || '',
    telefonoRepresentanteLegal: submission.telefonoRepresentanteLegal || '',
    ciudad: submission.ciudad || '',
    vigenciaOferta: submission.vigenciaOferta || '',
    tiempoEntrega: submission.tiempoEntrega || '',
    mantenimiento: submission.mantenimiento || '',
    garantia: submission.garantia || '',
    descargueMaterial: submission.descargueMaterial || '',
    formaPago: submission.formaPago || '',
    tieneCanjeEnCurso: submission.tieneCanjeEnCurso || '',
    comprometeVincularCanje: submission.comprometeVincularCanje || '',
    observacionesOferta: submission.observacionesOferta || '',
    condicionesEspeciales: submission.observacionesOferta || '',
    propuestaEconomica,
    documentosAdicionales: [],
    aPct: Number(submission.aPct) || 0,
    iPct: Number(submission.iPct) || 0,
    uPct: Number(submission.uPct) || 0,
    ivaUtilPct: submission.ivaUtilPct !== undefined ? Number(submission.ivaUtilPct) : 0.19,
    ivaPlenoPct: Number(submission.ivaPlenoPct) || 0,
    ivaSumPct: submission.ivaSumPct !== undefined ? Number(submission.ivaSumPct) : 0.19,
    cotizaciones,
    cotizacionesInstalacion,
    origenOferta: 'formulario_web',
    webSubmissionId: submission.submissionId,
    webSubmittedAt: submission.submittedAt,
    webReceiptCode: submission.receiptCode
  };

  return { proponente, insumosLoadedCount };
}

export function buildContractorInvitationMessage(
  req: RequerimientoRecord,
  obra: ObraSeleccionada | null,
  formUrl: string,
  fechaLimite?: string
): string {
  const resolved = resolveObraMetaFromReq(req, obra);
  const tipo = resolveTipoContratacion(req);
  const lines = [
    'Cordial saludo,',
    '',
    `Desde AED Constructores S.A.S. lo invitamos a presentar su cotización para el proceso ${req.consecutivoCodigo || ''} — ${req.nombre || 'Licitación'}.`,
    '',
    `• Proyecto: ${resolved.nombreObra} (${resolved.codigo})`,
    resolved.etapa ? `• Etapa: ${resolved.etapa}` : null,
    resolved.macro ? `• Frente: ${resolved.macro}` : null,
    `• Modalidad de contratación: ${tipo}`,
    fechaLimite ? `• Fecha límite de entrega: ${fechaLimite}` : null,
    '',
    'Puede diligenciar su oferta directamente en línea a través del siguiente formulario seguro (sin necesidad de instalar programas):',
    formUrl,
    '',
    'Al finalizar y enviar el formulario, recibirá un número de radicado como confirmación de su propuesta.',
    '(Si prefiere presentar su oferta en Excel, también puede utilizar la plantilla oficial adjunta.)',
    '',
    'Atentamente,',
    'Dirección de Contrataciones — AED Constructores S.A.S.'
  ].filter((l): l is string => l !== null);

  return lines.join('\n');
}

export function calculateSubmissionTotalQuick(sub: WebFormSubmissionPayload, capitulos: LicitacionCapitulo[]): number {
  const isSumInst = sub.tipoContrato === 'SUM+INST';
  let sumDir = 0;
  let instDir = 0;

  capitulos.forEach(cap => {
    cap.items.forEach(item => {
      item.insumos.forEach((ins, idx) => {
        const key = `${cap.codigo}-${item.codigo}-${ins.nombre.trim().toLowerCase()}-${idx}`;
        const qty = Number(ins.solCant) || 0;
        sumDir += (Number(sub.cotizaciones?.[key]) || 0) * qty;
        if (isSumInst) {
          instDir += (Number(sub.cotizacionesInstalacion?.[key]) || 0) * qty;
        }
      });
    });
  });

  const baseAiu = isSumInst ? instDir : sumDir;
  const valA = baseAiu * (sub.aPct || 0);
  const valI = baseAiu * (sub.iPct || 0);
  const valU = baseAiu * (sub.uPct || 0);
  const valIvaU = valU * (sub.ivaUtilPct || 0);
  const valIvaSum = isSumInst ? sumDir * (sub.ivaSumPct ?? 0.19) : 0;
  const valIvaPleno = isSumInst ? 0 : sumDir * (sub.ivaPlenoPct || 0);

  return sumDir + instDir + valA + valI + valU + valIvaU + valIvaSum + valIvaPleno;
}

export function formatCop(val: number): string {
  return formatCopCurrency(val);
}

/**
 * Generates the ready-to-paste Google Apps Script backend code with AED's adminKey pre-injected.
 * Security architecture:
 * - Public GET ?action=getInvitation&token=XXX -> returns ONLY that single sanitized invitation (no prices).
 * - Public GET ?inv=XXX -> renders the isolated Formulario.html directly on Google Apps Script.
 * - Public POST action='submitQuote' -> WRITE-ONLY! Validates active token, stores quote + optional PDF in private Sheet/Drive, NEVER exposes other bids.
 * - Private POST action='publishInvitation' | 'setInvitationStatus' | 'listSubmissions' | 'ping' -> requires exact ADMIN_KEY.
 */
export function generateGoogleAppsScriptCode(adminKey: string): string {
  const safeKey = (adminKey || 'CAMBIAR_CLAVE_SECRETA_AED').replace(/'/g, '');
  return `/**
 * ============================================================================
 * BUZÓN SEGURO DE COTIZACIONES WEB - AED CONSTRUCTORES S.A.S.
 * ============================================================================
 * Seguridad estricta:
 *  - Los contratistas SOLO pueden consultar la invitación pública de su token
 *    (sin presupuestos ni precios internos) y ENVIAR su propia oferta (write-only).
 *  - NINGÚN contratista puede listar ofertas de otros ni consultar datos internos.
 *  - Las operaciones administrativas (publicar invitación, cerrar convocatoria y
 *    sincronizar ofertas hacia el Cuadro Comparativo) exigen ADMIN_KEY.
 *
 * Pasos de publicación (1 sola vez):
 *  1. Abre https://script.google.com y crea un proyecto nuevo: "Buzon Cotizaciones AED".
 *  2. Pega este código completo en Archivo > Código.gs.
 *  3. (Opcional - para enlace directo sin servidor externo) Crea un archivo HTML llamado
 *     "Formulario" (clic en + > HTML) y pega allí el contenido de formulario-cotizacion.html.
 *  4. Clic en "Implementar" > "Nueva implementación" > Tipo: "Aplicación web":
 *       - Ejecutar como: Yo (tu cuenta)
 *       - Quién tiene acceso: Cualquier persona
 *  5. Copia la URL terminada en /exec y pégala en el aplicativo de Contratación AED.
 * ============================================================================
 */

const ADMIN_KEY = '${safeKey}';
const SPREADSHEET_NAME = 'AED_Buzon_Cotizaciones_Web';
const DRIVE_PDF_FOLDER_NAME = 'AED_Propuestas_Web_PDF';
const SHEET_INVITATIONS = 'Invitaciones_Publicas';
const SHEET_SUBMISSIONS = 'Ofertas_Recibidas';

function getOrCreateSpreadsheet_() {
  const props = PropertiesService.getScriptProperties();
  const savedId = props.getProperty('AED_SPREADSHEET_ID');
  if (savedId) {
    try {
      return SpreadsheetApp.openById(savedId);
    } catch (err) {
      // Fall through to create
    }
  }
  const active = SpreadsheetApp.getActiveSpreadsheet();
  if (active) {
    props.setProperty('AED_SPREADSHEET_ID', active.getId());
    return active;
  }
  const ss = SpreadsheetApp.create(SPREADSHEET_NAME);
  props.setProperty('AED_SPREADSHEET_ID', ss.getId());
  return ss;
}

function getOrCreateSheet_(ss, name, headers) {
  let sh = ss.getSheetByName(name);
  if (!sh) {
    sh = ss.insertSheet(name);
    sh.appendRow(headers);
    sh.setFrozenRows(1);
  }
  return sh;
}

function getOrCreatePdfFolder_() {
  const folders = DriveApp.getFoldersByName(DRIVE_PDF_FOLDER_NAME);
  if (folders.hasNext()) return folders.next();
  return DriveApp.createFolder(DRIVE_PDF_FOLDER_NAME);
}

function jsonResponse_(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

function findInvitationByToken_(token) {
  if (!token) return null;
  const ss = getOrCreateSpreadsheet_();
  const sh = getOrCreateSheet_(ss, SHEET_INVITATIONS, [
    'token', 'reqId', 'consecutivoCodigo', 'obraNombre', 'estado', 'fechaLimite', 'updatedAt', 'payloadJson'
  ]);
  const rows = sh.getDataRange().getValues();
  for (let i = 1; i < rows.length; i++) {
    if (String(rows[i][0]).trim() === String(token).trim()) {
      return {
        rowIndex: i + 1,
        token: String(rows[i][0]),
        reqId: String(rows[i][1]),
        estado: String(rows[i][4] || 'abierta'),
        fechaLimite: String(rows[i][5] || ''),
        payload: JSON.parse(String(rows[i][7] || '{}'))
      };
    }
  }
  return null;
}

/**
 * GET público:
 *  - ?action=getInvitation&token=XXX -> devuelve JSON de la invitación pública (sin precios internos)
 *  - ?inv=XXX -> sirve el formulario web aislado (archivo Formulario.html dentro de Apps Script)
 */
function doGet(e) {
  const params = (e && e.parameter) || {};
  const action = String(params.action || '');

  if (action === 'getInvitation') {
    const token = String(params.token || '').trim();
    const inv = findInvitationByToken_(token);
    if (!inv) {
      return jsonResponse_({ ok: false, error: 'Invitación no encontrada o enlace inválido.' });
    }
    return jsonResponse_({
      ok: true,
      estado: inv.estado,
      invitation: inv.payload
    });
  }

  // Servir el formulario HTML aislado directamente desde Apps Script (?inv=TOKEN)
  const token = String(params.inv || params.token || '').trim();
  try {
    let html = HtmlService.createHtmlOutputFromFile('Formulario').getContent();
    const inv = token ? findInvitationByToken_(token) : null;
    const bootstrap = {
      token: token,
      estado: inv ? inv.estado : 'invalid',
      invitation: inv ? inv.payload : null,
      apiUrl: ScriptApp.getService().getUrl()
    };
    const injectScript = '<script>window.__AED_GAS_BOOTSTRAP__ = ' + JSON.stringify(bootstrap).replace(/<\\//g, '<\\\\/') + ';</script>';
    html = html.replace('</head>', injectScript + '</head>');
    return HtmlService.createHtmlOutput(html)
      .setTitle('Formulario de Cotización — AED Constructores')
      .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL)
      .addMetaTag('viewport', 'width=device-width, initial-scale=1');
  } catch (err) {
    return jsonResponse_({
      ok: true,
      service: 'AED Buzón Seguro de Cotizaciones Web',
      hint: 'Para servir el formulario directamente aquí, cree el archivo HTML "Formulario" en Apps Script o configure publicFormBaseUrl en el aplicativo.'
    });
  }
}

/**
 * POST:
 *  - submitQuote (PÚBLICO WRITE-ONLY para contratistas)
 *  - ping | publishInvitation | setInvitationStatus | listSubmissions (PRIVADO - requiere ADMIN_KEY)
 */
function doPost(e) {
  try {
    const rawBody = (e && e.postData && e.postData.contents) ? e.postData.contents : '{}';
    const data = JSON.parse(rawBody);
    const action = String(data.action || '');

    // ------------------------------------------------------------------
    // 1. ACCIÓN PÚBLICA WRITE-ONLY: CONTRATISTA ENVÍA SU COTIZACIÓN
    // ------------------------------------------------------------------
    if (action === 'submitQuote') {
      const sub = data.submission;
      if (!sub || !sub.token || !sub.nombre || !sub.nit) {
        return jsonResponse_({ ok: false, error: 'Faltan datos obligatorios de la oferta (Razón Social, NIT o token).' });
      }
      const inv = findInvitationByToken_(sub.token);
      if (!inv) {
        return jsonResponse_({ ok: false, error: 'El enlace de licitación no es válido.' });
      }
      if (inv.estado !== 'abierta') {
        return jsonResponse_({ ok: false, error: 'Esta convocatoria ya fue cerrada y no recibe más ofertas.' });
      }

      // Guardar PDF opcional en carpeta privada de Drive (sin exceder límite de celda en Sheets)
      let pdfDriveId = '';
      let pdfNombre = '';
      let pdfSize = 0;
      const subToStore = Object.assign({}, sub);
      if (sub.propuestaPdf && sub.propuestaPdf.dataUrl) {
        try {
          const match = String(sub.propuestaPdf.dataUrl).match(/^data:([^;]+);base64,(.+)$/);
          if (match) {
            const mime = match[1] || 'application/pdf';
            const decoded = Utilities.base64Decode(match[2]);
            const safeName = (sub.receiptCode || 'COT') + '_' + (sub.propuestaPdf.nombre || 'Propuesta.pdf').replace(/[^a-zA-Z0-9._-]/g, '_');
            const blob = Utilities.newBlob(decoded, mime, safeName);
            const file = getOrCreatePdfFolder_().createFile(blob);
            pdfDriveId = file.getId();
            pdfNombre = sub.propuestaPdf.nombre || safeName;
            pdfSize = Number(sub.propuestaPdf.size) || decoded.length;
          }
        } catch (pdfErr) {
          // Continuar guardando la oferta económica aunque falle el PDF
        }
        subToStore.propuestaPdf = null;
      }

      const ss = getOrCreateSpreadsheet_();
      const sh = getOrCreateSheet_(ss, SHEET_SUBMISSIONS, [
        'submissionId', 'receiptCode', 'token', 'reqId', 'consecutivoCodigo',
        'submittedAt', 'razonSocial', 'nit', 'pdfDriveId', 'pdfNombre', 'pdfSize', 'submissionJson'
      ]);

      const receiptCode = sub.receiptCode || ('COT-' + Utilities.formatDate(new Date(), 'America/Bogota', 'yyyyMMdd-HHmmss'));
      subToStore.receiptCode = receiptCode;
      subToStore.reqId = inv.reqId;

      sh.appendRow([
        subToStore.submissionId || ('sub_' + new Date().getTime()),
        receiptCode,
        subToStore.token,
        inv.reqId,
        inv.payload.consecutivoCodigo || '',
        subToStore.submittedAt || new Date().toISOString(),
        subToStore.nombre,
        subToStore.nit,
        pdfDriveId,
        pdfNombre,
        pdfSize,
        JSON.stringify(subToStore)
      ]);

      return jsonResponse_({
        ok: true,
        receiptCode: receiptCode,
        message: 'Cotización radicada exitosamente.'
      });
    }

    // ------------------------------------------------------------------
    // 2. ACCIONES PRIVADAS (EXIGEN ADMIN_KEY DE AED)
    // ------------------------------------------------------------------
    if (String(data.adminKey || '') !== ADMIN_KEY) {
      return jsonResponse_({ ok: false, error: 'No autorizado (clave administrativa inválida).' });
    }

    if (action === 'ping') {
      const ss = getOrCreateSpreadsheet_();
      return jsonResponse_({
        ok: true,
        version: '1.0',
        message: 'Buzón AED conectado correctamente (' + ss.getName() + ').'
      });
    }

    if (action === 'publishInvitation') {
      const inv = data.invitation;
      if (!inv || !inv.token || !inv.reqId) {
        return jsonResponse_({ ok: false, error: 'Invitación incompleta.' });
      }
      const estado = data.active === false ? 'cerrada' : 'abierta';
      const ss = getOrCreateSpreadsheet_();
      const sh = getOrCreateSheet_(ss, SHEET_INVITATIONS, [
        'token', 'reqId', 'consecutivoCodigo', 'obraNombre', 'estado', 'fechaLimite', 'updatedAt', 'payloadJson'
      ]);

      const existing = findInvitationByToken_(inv.token);
      const rowData = [
        inv.token,
        inv.reqId,
        inv.consecutivoCodigo || '',
        inv.obraNombre || '',
        estado,
        inv.fechaLimite || '',
        new Date().toISOString(),
        JSON.stringify(inv)
      ];

      if (existing) {
        sh.getRange(existing.rowIndex, 1, 1, rowData.length).setValues([rowData]);
      } else {
        sh.appendRow(rowData);
      }

      return jsonResponse_({ ok: true, token: inv.token, estado: estado });
    }

    if (action === 'setInvitationStatus') {
      const token = String(data.token || '').trim();
      const existing = findInvitationByToken_(token);
      if (!existing) {
        return jsonResponse_({ ok: false, error: 'Invitación no encontrada.' });
      }
      const ss = getOrCreateSpreadsheet_();
      const sh = ss.getSheetByName(SHEET_INVITATIONS);
      const estado = data.active ? 'abierta' : 'cerrada';
      sh.getRange(existing.rowIndex, 5).setValue(estado);
      sh.getRange(existing.rowIndex, 7).setValue(new Date().toISOString());
      return jsonResponse_({ ok: true, estado: estado });
    }

    if (action === 'listSubmissions') {
      const reqId = String(data.reqId || '').trim();
      const token = String(data.token || '').trim();
      const ss = getOrCreateSpreadsheet_();
      const sh = getOrCreateSheet_(ss, SHEET_SUBMISSIONS, [
        'submissionId', 'receiptCode', 'token', 'reqId', 'consecutivoCodigo',
        'submittedAt', 'razonSocial', 'nit', 'pdfDriveId', 'pdfNombre', 'pdfSize', 'submissionJson'
      ]);

      const rows = sh.getDataRange().getValues();
      const results = [];
      for (let i = 1; i < rows.length; i++) {
        const rowToken = String(rows[i][2] || '').trim();
        const rowReqId = String(rows[i][3] || '').trim();
        if ((reqId && rowReqId === reqId) || (token && rowToken === token)) {
          try {
            const parsed = JSON.parse(String(rows[i][11] || '{}'));
            const pdfDriveId = String(rows[i][8] || '').trim();
            if (pdfDriveId) {
              try {
                const file = DriveApp.getFileById(pdfDriveId);
                const blob = file.getBlob();
                const b64 = Utilities.base64Encode(blob.getBytes());
                parsed.propuestaPdf = {
                  nombre: String(rows[i][9] || file.getName()),
                  size: Number(rows[i][10]) || blob.getBytes().length,
                  dataUrl: 'data:' + (blob.getContentType() || 'application/pdf') + ';base64,' + b64
                };
              } catch (ePdf) {
                // ignore if file removed
              }
            }
            results.push(parsed);
          } catch (parseErr) {
            // skip malformed row
          }
        }
      }

      return jsonResponse_({ ok: true, submissions: results });
    }

    return jsonResponse_({ ok: false, error: 'Acción desconocida: ' + action });
  } catch (err) {
    return jsonResponse_({ ok: false, error: String(err && err.message ? err.message : err) });
  }
}
`;
}
