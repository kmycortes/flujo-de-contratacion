import { InsumoMaestro, Budget } from '../types';
import { parseNum } from '../utils/excelParser';
import { SAMPLE_BUDGET } from './sampleBudget';

/**
 * Catálogo base vacío: ya no contiene datos simulados ni ficticios.
 * Todo el listado se alimenta directamente de los insumos del tablero principal / presupuesto activo.
 */
export const INSUMOS_BASE_CATALOGO: InsumoMaestro[] = [];

/**
 * Extrae y consolida todos los insumos únicos del presupuesto activo (tablero principal)
 */
export function extractInsumosFromBudget(budget?: Budget | null): InsumoMaestro[] {
  const activeBudget = budget || SAMPLE_BUDGET;
  if (!activeBudget || !activeBudget.capitulos) return [];

  const map = new Map<string, InsumoMaestro>();

  activeBudget.capitulos.forEach((cap, cIdx) => {
    const capNombre = cap.nombre || `Capítulo ${cIdx + 1}`;
    (cap.items || []).forEach((item) => {
      (item.insumos || []).forEach((ins, insIdx) => {
        const nombre = (ins.nombre || '').trim();
        if (!nombre) return;

        // Clave única basada en código o nombre para no repetir
        const key = ins.codigo && ins.codigo.trim() ? ins.codigo.trim().toLowerCase() : nombre.toLowerCase();

        if (!map.has(key)) {
          // Normalizar tipo de insumo
          let tipo = (ins.tipo || 'MATERIALES').toUpperCase().trim();
          if (tipo.includes('MANO') || tipo.includes('LABOR') || tipo === 'MO') {
            tipo = 'MANO DE OBRA';
          } else if (tipo.includes('EQUIPO') || tipo.includes('MAQ')) {
            tipo = 'EQUIPOS';
          } else if (tipo.includes('SUBC') || tipo.includes('CONT')) {
            tipo = 'SUBCONTRATOS';
          } else {
            tipo = 'MATERIALES';
          }

          map.set(key, {
            id: `tablero-${ins.codigo || cIdx}-${insIdx}-${Math.random().toString(36).slice(2, 6)}`,
            codigo: ins.codigo || `INS-${map.size + 1}`,
            nombre: ins.nombre,
            tipo,
            um: (ins.um || 'UN').toUpperCase().trim(),
            precioRef: ins.unitario || 0,
            categoria: capNombre,
            especificacion: item.nombre
          });
        }
      });
    });
  });

  return Array.from(map.values());
}

const STORAGE_KEY_INSUMOS_CUSTOM = 'aed_catalogo_insumos_custom';

export function getCustomInsumos(): InsumoMaestro[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(STORAGE_KEY_INSUMOS_CUSTOM);
    if (raw) return JSON.parse(raw);
  } catch (e) {
    console.warn('Error reading custom insumos from storage:', e);
  }
  return [];
}

export function saveCustomInsumos(items: InsumoMaestro[]): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(STORAGE_KEY_INSUMOS_CUSTOM, JSON.stringify(items));
  } catch (e) {
    console.error('Error saving custom insumos:', e);
  }
}

export function getAllInsumosMaestro(budget?: Budget | null): InsumoMaestro[] {
  const budgetInsumos = extractInsumosFromBudget(budget);
  const custom = getCustomInsumos();
  const map = new Map<string, InsumoMaestro>();
  
  // Agregar insumos reales del tablero principal
  budgetInsumos.forEach(i => map.set(i.codigo ? i.codigo.toLowerCase() : i.nombre.toLowerCase(), i));
  
  // Sobrescribir o añadir custom subidos por el usuario mediante Excel
  custom.forEach(i => map.set(i.codigo ? i.codigo.toLowerCase() : i.nombre.toLowerCase(), i));

  return Array.from(map.values());
}

/**
 * Parsea un archivo Excel de Informe de Insumos cargado por el usuario
 */
export async function parseInsumosExcelFile(file: File, xlsxLib: any): Promise<InsumoMaestro[]> {
  const buffer = await file.arrayBuffer();
  const workbook = xlsxLib.read(buffer, { type: 'array' });
  const firstSheetName = workbook.SheetNames[0];
  const sheet = workbook.Sheets[firstSheetName];
  const rawRows: any[][] = xlsxLib.utils.sheet_to_json(sheet, { header: 1 });

  if (rawRows.length === 0) return [];

  // Buscar fila de encabezado
  let headerRowIndex = 0;
  let colCodigo = -1;
  let colNombre = -1;
  let colTipo = -1;
  let colUM = -1;
  let colPrecio = -1;
  let colCategoria = -1;

  for (let r = 0; r < Math.min(15, rawRows.length); r++) {
    const row = rawRows[r] || [];
    row.forEach((cell: any, cIdx: number) => {
      const text = String(cell || '').trim().toLowerCase();
      if (text.includes('código') || text.includes('codigo') || text === 'cod') colCodigo = cIdx;
      if (text.includes('insumo') || text.includes('descrip') || text.includes('nombre') || text.includes('material')) colNombre = cIdx;
      if (text.includes('tipo') || text.includes('clase') || text.includes('familia')) colTipo = cIdx;
      if (text.includes('unidad') || text === 'um' || text === 'und') colUM = cIdx;
      if (text.includes('precio') || text.includes('valor') || text.includes('unitario') || text.includes('costo')) colPrecio = cIdx;
      if (text.includes('categor') || text.includes('capitulo') || text.includes('grupo')) colCategoria = cIdx;
    });

    if (colNombre !== -1 && (colCodigo !== -1 || colUM !== -1 || colPrecio !== -1)) {
      headerRowIndex = r;
      break;
    }
  }

  // Si no se detectaron nombres de columna claros, inferir por posición típica
  if (colNombre === -1) colNombre = 1;
  if (colCodigo === -1) colCodigo = 0;
  if (colUM === -1) colUM = 2;
  if (colPrecio === -1) colPrecio = 3;

  const parsedItems: InsumoMaestro[] = [];

  for (let r = headerRowIndex + 1; r < rawRows.length; r++) {
    const row = rawRows[r];
    if (!row || row.length === 0) continue;

    const nombre = String(row[colNombre] || '').trim();
    if (!nombre || nombre.length < 2) continue;

    const codigo = colCodigo !== -1 && row[colCodigo] ? String(row[colCodigo]).trim() : `INS-${r}`;
    const um = colUM !== -1 && row[colUM] ? String(row[colUM]).trim().toUpperCase() : 'UN';
    const tipoRaw = colTipo !== -1 && row[colTipo] ? String(row[colTipo]).trim().toUpperCase() : 'MATERIALES';
    const precio = colPrecio !== -1 ? parseNum(row[colPrecio]) : 0;
    const categoria = colCategoria !== -1 && row[colCategoria] ? String(row[colCategoria]).trim() : 'General';

    let tipo = 'MATERIALES';
    if (tipoRaw.includes('MANO') || tipoRaw.includes('LABOR') || tipoRaw.includes('MO')) tipo = 'MANO DE OBRA';
    else if (tipoRaw.includes('EQUIPO') || tipoRaw.includes('MAQ')) tipo = 'EQUIPOS';
    else if (tipoRaw.includes('SUBC') || tipoRaw.includes('CONT')) tipo = 'SUBCONTRATOS';

    parsedItems.push({
      id: `custom-ins-${Date.now()}-${r}`,
      codigo,
      nombre,
      tipo,
      um,
      precioRef: precio,
      categoria
    });
  }

  // Guardar en almacenamiento local
  if (parsedItems.length > 0) {
    const existing = getCustomInsumos();
    const merged = [...existing, ...parsedItems];
    saveCustomInsumos(merged);
  }

  return parsedItems;
}

