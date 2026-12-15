import { Budget, Capitulo, Item, Insumo, EdtRow } from '../types';

// Lazy loader for XLSX to keep the standalone bundle clean and prevent raw code injection issues
export async function getXLSX(): Promise<any> {
  if (typeof window !== 'undefined' && (window as any).XLSX) {
    return (window as any).XLSX;
  }
  try {
    const mod = await import('xlsx');
    return mod.default || mod;
  } catch (e) {
    if (typeof document !== 'undefined') {
      await new Promise<void>((resolve, reject) => {
        const script = document.createElement('script');
        script.src = 'https://cdn.sheetjs.com/xlsx-0.20.1/package/dist/xlsx.full.min.js';
        script.onload = () => resolve();
        script.onerror = () => reject(new Error('No se pudo cargar la librería XLSX'));
        document.head.appendChild(script);
      });
      return (window as any).XLSX;
    }
    throw e;
  }
}

export function parseNum(v: unknown): number {
  if (v === null || v === undefined || v === '') return 0;
  if (typeof v === 'number') return isNaN(v) ? 0 : v;
  let s = String(v).trim().replace(/[^0-9,.\-]/g, '');
  if (s.indexOf(',') !== -1 && s.indexOf('.') !== -1) {
    s = s.replace(/\./g, '').replace(',', '.');
  } else if (s.indexOf(',') !== -1) {
    s = s.replace(',', '.');
  }
  const n = parseFloat(s);
  return isNaN(n) ? 0 : n;
}

export function fmtMoney(n: number | undefined | null): string {
  const num = Math.round((Number(n) || 0) * 100) / 100;
  return '$' + num.toLocaleString('es-CO', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  });
}

export function fmtQty(n: number | undefined | null): string {
  const num = Math.round((Number(n) || 0) * 100) / 100;
  return num.toLocaleString('es-CO', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  });
}

/**
 * Calcula el unitario del mayor valor entre el presupuesto y el proyectado inicial (valor/cantidad).
 */
export function getUnitarioMayor(row: {
  presCant?: number;
  presVal?: number;
  proyCant?: number;
  proyVal?: number;
  unitario?: number;
}): number {
  const pCant = Number(row.presCant) || 0;
  const pVal = Number(row.presVal) || 0;
  const prCant = Number(row.proyCant) || 0;
  const prVal = Number(row.proyVal) || 0;
  const uPres = pCant > 0 ? pVal / pCant : (Number(row.unitario) || 0);
  const uProy = prCant > 0 ? prVal / prCant : (Number(row.unitario) || 0);
  const mayor = Math.max(uPres, uProy);
  return mayor > 0 ? mayor : (Number(row.unitario) || 0);
}

export function isHeaderDesc(txt: unknown): boolean {
  const t = String(txt || '').trim().toLowerCase();
  return t === 'descripción' || t === 'descripcion' || t === 'insumo' || t === 'concepto';
}

export function extractStructCode(desc: string): { code: string; text: string } {
  const m = String(desc || '').match(/^([0-9]+(?:\.[0-9]+)*)\s*[-–.]\s*(.*)$/);
  if (m) {
    return { code: m[1], text: m[2].trim() };
  }
  return { code: '', text: String(desc || '').trim() };
}

export function normalizeKey(s: string): string {
  return String(s || '')
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\s+/g, ' ');
}

export function isCapituloDesc(desc: string): boolean {
  const d = String(desc || '').trim();
  if (!d) return false;
  // Sub-levels with dots (e.g., "1.1", "2.2.1.3") are items/sub-items, NOT chapters
  if (/^\d+\.\d+/.test(d)) return false;

  // Matches chapters 1 through 33 or any single-level chapter header:
  // e.g. "1-PRELIMINARES", "02 - MOVIMIENTO DE TIERRAS", "33-ADMINISTRACION", "33. ADMINISTRACION", "CAPITULO 33"
  if (/^(?:cap[ií]tulo\s*)?0*([1-9]\d?)\s*[-–.:\s]\s*[a-zA-Z]/i.test(d)) {
    return true;
  }
  if (/^\s*0*([1-9]\d?)\s*[-–.]/.test(d)) {
    return true;
  }
  return /^\d+\s*[-–]/.test(d) && !/^\d+\.\d+/.test(d);
}

export interface FourModuleItemMatch {
  code: string;       // e.g. "3.1.1.1"
  capNum: number;     // e.g. 3 (first number indicates chapter)
  desc: string;       // Clean text
}

export function parseFourModuleItem(desc: string, codeVal?: string): FourModuleItemMatch | null {
  const d = String(desc || '').trim();
  const c = String(codeVal || '').trim();

  // 1. Check if the code column has exactly 4 modules: e.g. "3.1.1.1", "03.01.01.01", "2.2.1.3"
  const mCode = c.match(/^0*([1-9]\d*)\.(\d+)\.(\d+)\.(\d+)$/);
  if (mCode) {
    const capNum = parseInt(mCode[1], 10);
    const code = `${capNum}.${parseInt(mCode[2], 10)}.${parseInt(mCode[3], 10)}.${parseInt(mCode[4], 10)}`;
    return {
      code,
      capNum,
      desc: d || c
    };
  }

  // 2. Check if description starts with 4 modules: e.g. "3.1.1.1-...", "3.1.1.1. ...", "3.1.1.1 ...", "ITEM 3.1.1.1..."
  const mDescStart = d.match(/^(?:[ií]tem\s*)?0*([1-9]\d*)\.(\d+)\.(\d+)\.(\d+)(?:[-–.:\s]|$)(.*)$/i);
  if (mDescStart) {
    const capNum = parseInt(mDescStart[1], 10);
    const code = `${capNum}.${parseInt(mDescStart[2], 10)}.${parseInt(mDescStart[3], 10)}.${parseInt(mDescStart[4], 10)}`;
    const cleanText = mDescStart[5]?.trim() || '';
    return {
      code,
      capNum,
      desc: cleanText ? `${code}-${cleanText}` : d
    };
  }

  // 3. Check anywhere in description for a 4-module token: e.g. "[3.1.1.1]", "3.1.1.1"
  const mAny = d.match(/\b0*([1-9]\d*)\.(\d+)\.(\d+)\.(\d+)\b/);
  if (mAny) {
    const capNum = parseInt(mAny[1], 10);
    const code = `${capNum}.${parseInt(mAny[2], 10)}.${parseInt(mAny[3], 10)}.${parseInt(mAny[4], 10)}`;
    return {
      code,
      capNum,
      desc: d
    };
  }

  return null;
}

export function isItemDesc(desc: string, codeVal?: string): boolean {
  return parseFourModuleItem(desc, codeVal) !== null;
}

export async function parseExcelBudget(file: File): Promise<Budget> {
  const XLSX = await getXLSX();
  const buffer = await file.arrayBuffer();
  const data = new Uint8Array(buffer);
  const wb = XLSX.read(data, { type: 'array' });
  const sheetName = wb.SheetNames.find(n => /insumo|seguimiento|presupuesto/i.test(n)) || wb.SheetNames[0];
  const ws = wb.Sheets[sheetName];
  const rows: unknown[][] = XLSX.utils.sheet_to_json(ws, { header: 1, raw: true, defval: '' });

  let headerIdx = -1;
  let headers: string[] = [];
  for (let i = 0; i < Math.min(rows.length, 30); i++) {
    const candidate = (rows[i] || []).map(x => normalizeKey(String(x || '')));
    if (candidate.some(x => x.includes('descrip') || x.includes('insumo') || x.includes('concepto'))) {
      headerIdx = i;
      headers = candidate;
      break;
    }
  }

  // Detect two-row merged header (e.g., Row 5 has "Presupuesto | '' | Proyectado | '' | ... | Asegurado | '' | ... | Consumido | ''"
  // and Row 6 has "Cantidad | Valor | Cantidad | Valor ...")
  let hasSubHeaderRow = false;
  if (headerIdx >= 0 && headerIdx + 1 < rows.length) {
    const subRow = (rows[headerIdx + 1] || []).map(x => normalizeKey(String(x || '')));
    if (subRow.some(x => x === 'cantidad' || x === 'valor' || x === 'cant' || x === 'val')) {
      hasSubHeaderRow = true;
      const combinedHeaders: string[] = [];
      let lastGroup = '';
      const maxCols = Math.max(headers.length, subRow.length);
      for (let c = 0; c < maxCols; c++) {
        const top = headers[c] || '';
        const sub = subRow[c] || '';
        if (top) {
          lastGroup = top;
        }
        if (!top && lastGroup && (sub === 'cantidad' || sub === 'valor' || sub === 'cant' || sub === 'val')) {
          combinedHeaders[c] = `${lastGroup} ${sub}`;
        } else if (top && (sub === 'cantidad' || sub === 'valor' || sub === 'cant' || sub === 'val')) {
          combinedHeaders[c] = `${top} ${sub}`;
        } else {
          combinedHeaders[c] = top || sub;
        }
      }
      headers = combinedHeaders;
    }
  }

  // Column matching by header names if found
  const findCol = (keys: string[]) => headers.findIndex(x => keys.some(k => x.includes(k)));
  const cDesc = findCol(['descrip', 'insumo', 'concepto', 'nombre', 'detalle']);
  const cTipo = findCol(['tipo', 'clase']);
  const cCod = findCol(['codigo', 'código', 'referencia', 'cod']);
  const cUm = findCol(['unidad', 'um', 'und']);
  const cTorre = findCol(['torre', 'sector', 'frente', 'etapa', 'bloque', 'ubicacion', 'ubicación']);
  const cPresC = findCol(['presupuesto cantidad', 'presup cant', 'presupuesto cant', 'cant presup', 'presupuesto']);
  const cPresV = findCol(['presupuesto valor', 'presup val', 'presupuesto val', 'valor presup']);
  const cProyC = findCol(['proyectado cantidad', 'proy cant', 'proyectado cant', 'cant proy', 'proyeccion cant', 'proyección cant', 'proyectado']);
  const cProyV = findCol(['proyectado valor', 'proy val', 'proyectado val', 'valor proy', 'proyeccion val', 'proyección val']);
  const cContC = findCol(['contratado cantidad', 'contrat cant', 'contratado cant', 'cant contrat']);
  const cContV = findCol(['contratado valor', 'contrat val', 'contratado val', 'valor contrat']);
  const cCompC = findCol(['comprado cantidad', 'compr cant', 'comprado cant', 'cant compr']);
  const cCompV = findCol(['comprado valor', 'compr val', 'comprado val', 'valor compr']);
  const cAsegC = findCol(['asegurado cantidad', 'aseg cant', 'asegurado cant', 'cant asegurad', 'asegurado']);
  const cAsegV = findCol(['asegurado valor', 'aseg val', 'asegurado val', 'valor asegurad']);
  const cInvC = findCol(['invertido cantidad', 'invert cant', 'invertido cant']);
  const cInvV = findCol(['invertido valor', 'invert val', 'invertido val']);
  const cConsC = findCol(['consumido cantidad', 'consum cant', 'consumido cant', 'consumido']);
  const cConsV = findCol(['consumido valor', 'consum val', 'consumido val']);
  const cPorConsC = findCol(['por consumir cantidad', 'por consumir cant', 'por consumir']);
  const cPorConsV = findCol(['por consumir valor', 'por consumir val']);

  const start = headerIdx >= 0 ? headerIdx + (hasSubHeaderRow ? 2 : 1) : 0;
  const capitulos: Capitulo[] = [];
  let currentCap: Capitulo | null = null;
  let currentItem: Item | null = null;

  for (let i = start; i < rows.length; i++) {
    const r = rows[i] || [];
    const descRaw = String((cDesc >= 0 ? r[cDesc] : r[0]) || '').trim();
    if (!descRaw) continue;

    const normDesc = normalizeKey(descRaw);
    // Stop when reaching transfer / footer sections at the bottom of the report
    if (
      normDesc === 'entradas por traslados' ||
      normDesc.startsWith('te-entradas por traslados') ||
      normDesc === 'salidas por traslados' ||
      normDesc.startsWith('ts-salidas por traslados') ||
      normDesc === 'totales' ||
      normDesc === 'saldo anticipos contratos' ||
      normDesc === 'total'
    ) {
      break;
    }

    // Skip if it's the header row repeated, subheader, or macro summary line ("COSTOS DIRECTOS")
    if (
      isHeaderDesc(descRaw) ||
      normDesc.startsWith('capitulo 0') ||
      normDesc === 'costos directos'
    ) {
      continue;
    }

    const tipo = String((cTipo >= 0 ? r[cTipo] : r[1]) || '').trim();
    const codigo = String((cCod >= 0 ? r[cCod] : r[2]) || '').trim();
    const um = String((cUm >= 0 ? r[cUm] : r[3]) || '').trim();

    const presCant = parseNum(cPresC >= 0 ? r[cPresC] : r[4]);
    const presVal = parseNum(cPresV >= 0 ? r[cPresV] : (cPresC >= 0 ? r[cPresC + 1] : r[5]));
    const proyCant = parseNum(cProyC >= 0 ? r[cProyC] : r[6]);
    const proyVal = parseNum(cProyV >= 0 ? r[cProyV] : (cProyC >= 0 ? r[cProyC + 1] : r[7]));

    const contratadoCant = parseNum(cContC >= 0 ? r[cContC] : 0);
    const contratadoVal = parseNum(cContV >= 0 ? r[cContV] : (cContC >= 0 ? r[cContC + 1] : 0));
    const compradoCant = parseNum(cCompC >= 0 ? r[cCompC] : 0);
    const compradoVal = parseNum(cCompV >= 0 ? r[cCompV] : (cCompC >= 0 ? r[cCompC + 1] : 0));

    // Asegurado from detected columns (or fallback to cAsegC + 1 when merged)
    const aseguradoCant = parseNum(cAsegC >= 0 ? r[cAsegC] : (r.length > 14 ? r[14] : 0));
    let aseguradoVal = parseNum(
      cAsegV >= 0
        ? r[cAsegV]
        : cAsegC >= 0
        ? r[cAsegC + 1]
        : r.length > 15
        ? r[15]
        : 0
    );

    const invertidoCant = parseNum(cInvC >= 0 ? r[cInvC] : 0);
    const invertidoVal = parseNum(cInvV >= 0 ? r[cInvV] : (cInvC >= 0 ? r[cInvC + 1] : 0));
    const consumidoCant = parseNum(cConsC >= 0 ? r[cConsC] : (r.length > 18 ? r[18] : 0));
    const consumidoVal = parseNum(
      cConsV >= 0
        ? r[cConsV]
        : cConsC >= 0
        ? r[cConsC + 1]
        : r.length > 19
        ? r[19]
        : 0
    );
    const porConsumirCant = parseNum(cPorConsC >= 0 ? r[cPorConsC] : (r.length > 20 ? r[20] : 0));
    const porConsumirVal = parseNum(
      cPorConsV >= 0
        ? r[cPorConsV]
        : cPorConsC >= 0
        ? r[cPorConsC + 1]
        : r.length > 21
        ? r[21]
        : 0
    );

    // Detection:
    // 1. Check if line has 4 numbering modules (e.g. 3.1.1.1) -> ITEM!
    const itemMatch = parseFourModuleItem(descRaw, codigo);
    const hasTech = tipo !== '' || codigo !== '' || um !== '';
    // 2. Check if line is a chapter (single number module)
    const isCap = !itemMatch && !hasTech && isCapituloDesc(descRaw);
    const isItm = itemMatch !== null;

    if (isCap) {
      const parsed = extractStructCode(descRaw);
      currentCap = {
        nombre: descRaw,
        structCode: parsed.code || descRaw.split(/[-–.]/)[0].trim(),
        structText: parsed.text || descRaw,
        presCant,
        presVal,
        proyCant,
        proyVal,
        aseguradoCant,
        aseguradoVal,
        consumidoCant,
        consumidoVal,
        porConsumirCant,
        porConsumirVal,
        items: []
      };
      capitulos.push(currentCap);
      currentItem = null;
    } else if (isItm && itemMatch) {
      // Find or create chapter indicated by the first number of the 4 modules (e.g. 3.1.1.1 -> Chapter 3)
      let targetCap = capitulos.find(c => {
        const cNum = parseInt(c.structCode, 10);
        return cNum === itemMatch.capNum;
      });

      if (!targetCap) {
        targetCap = capitulos.find(c => {
          const m = c.nombre.match(/^0*(\d+)/);
          return m && parseInt(m[1], 10) === itemMatch.capNum;
        });
      }

      if (!targetCap) {
        targetCap = {
          nombre: `${itemMatch.capNum}-CAPÍTULO ${itemMatch.capNum}`,
          structCode: String(itemMatch.capNum),
          structText: `CAPÍTULO ${itemMatch.capNum}`,
          presCant: 0,
          presVal: 0,
          proyCant: 0,
          proyVal: 0,
          aseguradoCant: 0,
          aseguradoVal: 0,
          consumidoCant: 0,
          consumidoVal: 0,
          porConsumirCant: 0,
          porConsumirVal: 0,
          items: []
        };
        capitulos.push(targetCap);
      }

      currentCap = targetCap;
      const torreVal = String(cTorre >= 0 ? r[cTorre] : '').trim();
      let fullItemDesc = itemMatch.desc;
      if (torreVal && !fullItemDesc.toLowerCase().includes(torreVal.toLowerCase())) {
        fullItemDesc = `${fullItemDesc} - ${torreVal}`;
      }

      const itemNombre = fullItemDesc.startsWith(itemMatch.code)
        ? fullItemDesc
        : `${itemMatch.code}-${fullItemDesc}`;

      const parsed = extractStructCode(itemNombre);
      currentItem = {
        nombre: itemNombre,
        structCode: itemMatch.code,
        structText: parsed.text || fullItemDesc.replace(/^[0-9.]+\s*[-–.]*\s*/, ''),
        presCant,
        presVal,
        proyCant,
        proyVal,
        aseguradoCant,
        aseguradoVal,
        consumidoCant,
        consumidoVal,
        porConsumirCant,
        porConsumirVal,
        insumos: []
      };
      // Append every single item row without deduplicating or filtering by code
      currentCap.items.push(currentItem);
    } else if (hasTech || currentItem) {
      // Insumo row
      if (!currentCap) {
        currentCap = {
          nombre: "1-PRELIMINARES",
          structCode: "1",
          structText: "PRELIMINARES",
          presCant: 0,
          presVal: 0,
          proyCant: 0,
          proyVal: 0,
          items: []
        };
        capitulos.push(currentCap);
      }
      if (!currentItem) {
        currentItem = {
          nombre: "1.1.1.1-GENERAL",
          structCode: "1.1.1.1",
          structText: "GENERAL",
          presCant: 0,
          presVal: 0,
          proyCant: 0,
          proyVal: 0,
          insumos: []
        };
        currentCap.items.push(currentItem);
      }

      const unitario = proyCant !== 0
        ? proyVal / proyCant
        : (presCant !== 0 ? presVal / presCant : (aseguradoCant !== 0 && aseguradoVal !== 0 ? aseguradoVal / aseguradoCant : 0));

      if (aseguradoCant > 0 && !aseguradoVal && unitario > 0) {
        aseguradoVal = aseguradoCant * unitario;
      }

      currentItem.insumos.push({
        nombre: descRaw,
        tipo: tipo || 'MATERIAL',
        codigo: codigo || `INS-${Math.floor(Math.random() * 90000 + 10000)}`,
        um: um || 'UND',
        presCant,
        presVal,
        proyCant,
        proyVal,
        unitario: isFinite(unitario) ? unitario : 0,
        aseguradoCant,
        aseguradoVal,
        contratadoCant,
        contratadoVal,
        compradoCant,
        compradoVal,
        invertidoCant,
        invertidoVal,
        consumidoCant,
        consumidoVal,
        porConsumirCant,
        porConsumirVal
      });
    }
  }

  // Calculate sums preserving chapter-level official values
  const validCaps = capitulos.filter(c => c.items.length > 0 || (c.presVal && c.presVal > 0));
  validCaps.forEach(c => {
    c.items.forEach(it => {
      if (it.insumos.length > 0) {
        const insPres = it.insumos.reduce((a, b) => a + (b.presVal || 0), 0);
        const insProy = it.insumos.reduce((a, b) => a + (b.proyVal || 0), 0);
        const insAsegV = it.insumos.reduce((a, b) => a + (b.aseguradoVal || 0), 0);
        const insAsegC = it.insumos.reduce((a, b) => a + (b.aseguradoCant || 0), 0);
        it.presVal = it.presVal > 0 ? it.presVal : insPres;
        it.proyVal = it.proyVal > 0 ? it.proyVal : insProy;
        it.aseguradoVal = it.aseguradoVal > 0 ? it.aseguradoVal : insAsegV;
        it.aseguradoCant = it.aseguradoCant > 0 ? it.aseguradoCant : insAsegC;
      }
    });

    // Requirement 2: The chapter budget value is either read directly from the chapter row
    // or computed from its items if the chapter row had 0.
    if (!c.presVal || c.presVal === 0) {
      c.presVal = c.items.reduce((a, b) => a + (b.presVal || 0), 0);
    }
    if (!c.proyVal || c.proyVal === 0) {
      c.proyVal = c.items.reduce((a, b) => a + (b.proyVal || 0), 0);
    }
    if (!c.aseguradoVal || c.aseguradoVal === 0) {
      c.aseguradoVal = c.items.reduce((a, b) => a + (b.aseguradoVal || 0), 0);
    }
    if (!c.aseguradoCant || c.aseguradoCant === 0) {
      c.aseguradoCant = c.items.reduce((a, b) => a + (b.aseguradoCant || 0), 0);
    }
  });

  if (validCaps.length === 0) {
    throw new Error('No se encontraron capítulos con ítems válidos en el archivo Excel.');
  }

  const itemCount = validCaps.reduce((a, c) => a + c.items.length, 0);
  const insumoCount = validCaps.reduce((a, c) => a + c.items.reduce((b, it) => b + it.insumos.length, 0), 0);
  // Requirement 2: Para calcular el valor del presupuesto solo se deben sumar los valores de los capítulos
  const totalCapPres = validCaps.reduce((a, c) => a + (c.presVal || 0), 0);

  return {
    capitulos: validCaps,
    meta: {
      fecha: new Date().toLocaleString('es-CO'),
      totalCapPres,
      itemCount,
      insumoCount,
      fileName: file.name
    }
  };
}

export async function parseUpdatedExcelDatabase(
  file: File,
  existingRows: EdtRow[]
): Promise<{ rebuilt: EdtRow[]; message: string }> {
  const XLSX = await getXLSX();
  const buffer = await file.arrayBuffer();
  const wb = XLSX.read(new Uint8Array(buffer), { type: 'array' });
  const ws = wb.Sheets[wb.SheetNames[0]];
  const grid: unknown[][] = XLSX.utils.sheet_to_json(ws, { header: 1, raw: true, defval: '' });

  let h = -1;
  let heads: string[] = [];
  for (let i = 0; i < grid.length; i++) {
    const candidate = grid[i].map(x => normalizeKey(String(x || '')));
    if (candidate.some(x => x.includes('descrip') || x.includes('insumo'))) {
      h = i;
      heads = candidate;
      break;
    }
  }

  if (h < 0) {
    throw new Error('No se encontró una fila de encabezados con columna Descripción o Insumo.');
  }

  const findCol = (keys: string[]) => heads.findIndex(x => keys.some(k => x.includes(k)));
  const cDesc = findCol(['descrip', 'insumo', 'nombre']);
  const cTipo = findCol(['tipo']);
  const cCod = findCol(['codigo', 'código']);
  const cUm = findCol(['unidad', 'um']);
  const cPC = findCol(['presup cant', 'presupuesto cantidad', 'cant presup']);
  const cPV = findCol(['presup val', 'presupuesto valor', 'valor presup']);
  const cProyC = findCol(['proy cant', 'proyectado cantidad', 'cantidad proy', 'proyectado']);
  const cProyV = findCol(['proy val', 'proyectado valor', 'valor proy']);
  const cCant = findCol(['cantidad']);
  const cVal = findCol(['valor']);
  const cUnit = findCol(['unitario', 'costo unit']);

  const previous: Record<string, Partial<EdtRow>> = {};
  existingRows.forEach(r => {
    previous[normalizeKey(r.nombre)] = {
      solCant: r.solCant,
      solVal: r.solVal,
      edtCode: r.edtCode,
      edtDetalle: r.edtDetalle,
      fechaInicio: r.fechaInicio,
      fechaFin: r.fechaFin
    };
  });

  const rebuilt: EdtRow[] = [];
  for (let i = h + 1; i < grid.length; i++) {
    const r = grid[i] || [];
    const nombre = String(r[cDesc] ?? '').trim();
    if (!nombre) continue;

    const old = previous[normalizeKey(nombre)] || {};
    const proyCant = cProyC >= 0 ? parseNum(r[cProyC]) : (cCant >= 0 ? parseNum(r[cCant]) : 0);
    let proyVal = cProyV >= 0 ? parseNum(r[cProyV]) : (cVal >= 0 ? parseNum(r[cVal]) : 0);
    if (!proyVal && cUnit >= 0) {
      proyVal = proyCant * parseNum(r[cUnit]);
    }

    rebuilt.push({
      id: 'db-' + i,
      capitulo: 'Base actualizada',
      capCode: 'BASE',
      itemNombre: 'Insumos sincronizados',
      itemCode: '',
      nombre,
      tipo: cTipo >= 0 ? String(r[cTipo] || '') : '',
      codigo: cCod >= 0 ? String(r[cCod] || '') : '',
      um: cUm >= 0 ? String(r[cUm] || '') : '',
      presCant: cPC >= 0 ? parseNum(r[cPC]) : proyCant,
      presVal: cPV >= 0 ? parseNum(r[cPV]) : proyVal,
      proyCant,
      proyVal,
      solCant: old.solCant || 0,
      solVal: old.solVal || 0,
      edtCode: old.edtCode || '',
      edtDetalle: old.edtDetalle || null,
      fechaInicio: old.fechaInicio || '',
      fechaFin: old.fechaFin || ''
    });
  }

  if (rebuilt.length === 0) {
    throw new Error('La base no contiene insumos válidos después de los encabezados.');
  }

  return {
    rebuilt,
    message: `Base actualizada sincronizada con éxito: ${rebuilt.length} insumos procesados.`
  };
}
