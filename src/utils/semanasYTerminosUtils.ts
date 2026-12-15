import { RequerimientoRecord, EdtRow } from '../types';
import {
  ACTIVIDADES_NEGOCIACION,
  TERMINOS_REFERENCIA_FILES,
  ActividadNegociacionItem,
  TerminoReferenciaEspecialidadFile
} from '../data/semanasYTerminosData';

function normalizeText(str: string): string {
  return String(str || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Normaliza la fecha de diligenciamiento del requerimiento a formato YYYY-MM-DD (zona local).
 */
export function getFechaDiligenciamientoIso(req?: RequerimientoRecord | null): string {
  const raw = req?.fechaCreacion;
  if (raw) {
    const isoMatch = String(raw).match(/^(\d{4}-\d{2}-\d{2})/);
    if (isoMatch) return isoMatch[1];
    const parsed = new Date(raw);
    if (!isNaN(parsed.getTime())) {
      const y = parsed.getFullYear();
      const m = String(parsed.getMonth() + 1).padStart(2, '0');
      const d = String(parsed.getDate()).padStart(2, '0');
      return `${y}-${m}-${d}`;
    }
  }
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Suma 3 semanas (21 días calendario) a la fecha de diligenciamiento del requerimiento.
 * Las 3 semanas siguientes quedan bloqueadas en el calendario de Fecha de Inicio.
 */
export function getMinFechaInicioIso(req?: RequerimientoRecord | null): string {
  const baseIso = getFechaDiligenciamientoIso(req);
  const [y, m, d] = baseIso.split('-').map(Number);
  const dateObj = new Date(y, (m || 1) - 1, d || 1, 12, 0, 0);
  dateObj.setDate(dateObj.getDate() + 21);
  const ry = dateObj.getFullYear();
  const rm = String(dateObj.getMonth() + 1).padStart(2, '0');
  const rd = String(dateObj.getDate()).padStart(2, '0');
  return `${ry}-${rm}-${rd}`;
}

export function formatIsoDateEs(isoDate: string): string {
  if (!isoDate) return '';
  const parts = isoDate.split('-');
  if (parts.length !== 3) return isoDate;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

/**
 * Construye el texto combinado de un requerimiento para evaluar su especialidad o actividad.
 */
function buildRequirementSearchCorpus(req?: RequerimientoRecord | null, edtRows?: EdtRow[]): string {
  if (!req) return '';
  const pieces: string[] = [
    req.nombre || '',
    req.objetoContrato || '',
    req.alcance || '',
    req.descripcion || '',
    ...(req.capitulosNombres || []),
    ...((edtRows && edtRows.length > 0 ? edtRows : req.edtRows || []).flatMap(r => [
      r.capitulo || '',
      r.itemNombre || '',
      r.nombre || '',
      r.edtDetalle?.categoria || '',
      r.edtDetalle?.descripcion || ''
    ]))
  ];
  return normalizeText(pieces.join(' '));
}

/**
 * Detecta automáticamente cuál de los 7 archivos oficiales de Términos de Referencia (.xlsx)
 * aplica según la especialidad de la solicitud de contratación.
 * Si no corresponde a ninguna de las 7 especialidades, retorna null (bastará con los documentos
 * y adjuntos extraídos desde el aplicativo del departamento de Costos).
 */
export function detectarTerminoReferenciaPorEspecialidad(
  req?: RequerimientoRecord | null,
  edtRows?: EdtRow[]
): TerminoReferenciaEspecialidadFile | null {
  if (!req) return null;

  // Si el usuario asignó explícitamente "none" (ninguno), respetar esa decisión
  if (req.terminoReferenciaEspecialidadId === 'none') {
    return null;
  }

  // Si ya tiene uno asignado explícitamente por ID
  if (req.terminoReferenciaEspecialidadId) {
    const manual = TERMINOS_REFERENCIA_FILES.find(t => t.id === req.terminoReferenciaEspecialidadId);
    if (manual) return manual;
  }

  const corpus = buildRequirementSearchCorpus(req, edtRows);
  if (!corpus) return null;

  let bestMatch: TerminoReferenciaEspecialidadFile | null = null;
  let bestScore = 0;

  for (const tr of TERMINOS_REFERENCIA_FILES) {
    let score = 0;
    for (const kw of tr.keywords) {
      const nkw = normalizeText(kw);
      if (!nkw) continue;
      if (corpus.includes(nkw)) {
        // Palabras compuestas (más específicas) reciben mayor puntaje
        score += nkw.includes(' ') ? 5 : 2;
      }
    }
    if (score > bestScore) {
      bestScore = score;
      bestMatch = tr;
    }
  }

  return bestScore > 0 ? bestMatch : null;
}

/**
 * Descarga el archivo oficial de Términos de Referencia (.xlsx) incrustado en Base64.
 */
export function downloadTerminoReferenciaExcel(trFile: TerminoReferenciaEspecialidadFile): void {
  const binaryStr = atob(trFile.base64);
  const len = binaryStr.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binaryStr.charCodeAt(i);
  }
  const blob = new Blob([bytes], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = trFile.fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

/**
 * Convierte el Base64 de un Término de Referencia a Uint8Array para incrustarlo en un ZIP si se requiere.
 */
export function getTerminoReferenciaBytes(trFile: TerminoReferenciaEspecialidadFile): Uint8Array {
  const binaryStr = atob(trFile.base64);
  const bytes = new Uint8Array(binaryStr.length);
  for (let i = 0; i < binaryStr.length; i++) {
    bytes[i] = binaryStr.charCodeAt(i);
  }
  return bytes;
}

/**
 * Palabras clave complementarias para asociar requerimientos reales a las 21 actividades marcadas con AJ
 * en el archivo "Semanas de negociación, fabricacion e importación.xlsx".
 */
const AJ_KEYWORDS_BY_ROW_ID: Record<string, string[]> = {
  'sem-12': ['estructura', 'escalera', 'contrapiso', 'bordillo', 'antepecho', 'cimentacion'],
  'sem-17': ['mamposteria', 'panete', 'dintel', 'revoque', 'bloque'],
  'sem-22': ['hidrosanitaria', 'hidrosanitarias', 'hidraulica', 'sanitaria', 'acueducto', 'alcantarillado'],
  'sem-23': ['instalaciones electricas', 'red electrica', 'redes electricas', 'electricas'],
  'sem-25': ['aire acondicionado', 'instalaciones a a', 'climatizacion', 'hvac'],
  'sem-30': ['yeso proyectado', 'yeso'],
  'sem-31': ['ventaneria', 'ventana', 'fachada vidrio', 'aluminio'],
  'sem-33': ['drywall', 'laminado drywall', 'cielo raso drywall'],
  'sem-42': ['carpinteria de madera', 'carpinteria en madera', 'muebles de cocina', 'closets'],
  'sem-49': ['stonflex', 'stonflex para exteriores'],
  'sem-59': ['planta electrica', 'grupo electrogeno'],
  'sem-60': ['subestacion electrica', 'subestacion', 'transformador'],
  'sem-61': ['equipos de presion', 'rci', 'red contra incendio', 'contraincendio', 'bombas presion'],
  'sem-67': ['polilock', 'solmax'],
  'sem-68': ['liner', 'solmax', 'geomembrana'],
  'sem-69': ['poliurea', 'vip coutings', 'vip coatings'],
  'sem-70': ['sistema de tratamiento modular', 'tratamiento modular', 'mts'],
  'sem-71': ['carro de limpieza', 'mangueras conectores'],
  'sem-72': ['instalacion polilock', 'instalacion liner'],
  'sem-73': ['mano de obra recubrimiento en poliurea', 'poliurea vip'],
  'sem-75': ['aire comprimido', 'sistema de aire comprimido']
};

/**
 * Verifica si un requerimiento corresponde a una actividad del archivo
 * "Semanas de negociación, fabricacion e importación.xlsx" y si tiene marca AJ (Aprobación de Junta).
 */
export function detectarActividadNegociacion(req?: RequerimientoRecord | null): {
  actividad: ActividadNegociacionItem | null;
  requiereAprobacionJunta: boolean;
} {
  if (!req) {
    return { actividad: null, requiereAprobacionJunta: false };
  }

  // 1. Si el usuario seleccionó explícitamente una actividad del archivo Semanas de Negociación
  if (req.actividadNegociacionId === 'none') {
    return { actividad: null, requiereAprobacionJunta: false };
  }
  if (req.actividadNegociacionId) {
    const manual = ACTIVIDADES_NEGOCIACION.find(a => a.id === req.actividadNegociacionId) || null;
    if (manual) {
      return {
        actividad: manual,
        requiereAprobacionJunta: manual.codigoAnticipoJunta === 'AJ' || manual.requiereJunta
      };
    }
  }

  const corpus = buildRequirementSearchCorpus(req);
  if (!corpus) {
    return { actividad: null, requiereAprobacionJunta: Boolean(req.requiereAprobacionJunta) };
  }

  let bestAct: ActividadNegociacionItem | null = null;
  let bestScore = 0;

  for (const act of ACTIVIDADES_NEGOCIACION) {
    let score = 0;
    const normAct = normalizeText(act.actividad);

    // Coincidencia directa con el nombre completo de la actividad
    if (normAct.length >= 4 && corpus.includes(normAct)) {
      score += 10;
    }

    // Coincidencia por keywords específicas para ítems AJ
    const extraKws = AJ_KEYWORDS_BY_ROW_ID[act.id] || [];
    for (const kw of extraKws) {
      const nkw = normalizeText(kw);
      if (nkw && corpus.includes(nkw)) {
        score += nkw.includes(' ') ? 6 : 3;
      }
    }

    // Coincidencia por tokens significativos del nombre de actividad (>= 5 letras)
    const tokens = normAct.split(' ').filter(t => t.length >= 5 && !['contrato', 'instalacion', 'instalaciones', 'sistema', 'equipos', 'material'].includes(t));
    if (tokens.length > 0) {
      const matched = tokens.filter(t => corpus.includes(t)).length;
      if (matched === tokens.length) {
        score += 4;
      } else if (matched >= 2) {
        score += matched * 1.5;
      }
    }

    if (score > bestScore) {
      bestScore = score;
      bestAct = act;
    }
  }

  if (bestAct && bestScore >= 3) {
    const isAJ = bestAct.codigoAnticipoJunta === 'AJ' || bestAct.requiereJunta;
    return {
      actividad: bestAct,
      requiereAprobacionJunta: req.requiereAprobacionJunta !== undefined ? req.requiereAprobacionJunta : isAJ
    };
  }

  return {
    actividad: null,
    requiereAprobacionJunta: Boolean(req.requiereAprobacionJunta)
  };
}
