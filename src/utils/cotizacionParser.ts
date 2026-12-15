import { getXLSX, parseNum } from './excelParser';
import { LicitacionCapitulo } from './licitacionExport';
import { ProponenteData } from '../types';
import { upsertProveedorMaestro } from './maestroProveedores';

export interface ParsedCotizacionResult {
  nombre: string;
  nit: string;
  tipoContrato: string;
  contactoNombre?: string;
  telefonoContacto?: string;
  emailNotificacion?: string;
  representanteLegalNombre?: string;
  representanteLegalCedula?: string;
  direccionRepresentanteLegal?: string;
  telefonoRepresentanteLegal?: string;
  ciudad?: string;
  aPct: number;
  iPct: number;
  uPct: number;
  ivaUtilPct: number;
  ivaPlenoPct: number;
  ivaSumPct: number;
  cotizaciones: Record<string, number>;
  cotizacionesInstalacion: Record<string, number>;
  vigenciaOferta?: string;
  tiempoEntrega?: string;
  mantenimiento?: string;
  garantia?: string;
  descargueMaterial?: string;
  formaPago?: string;
  tieneCanjeEnCurso?: string;
  comprometeVincularCanje?: string;
  observacionesOferta?: string;
  insumosLoadedCount: number;
  warnings: string[];
}

// Clean and normalize strings for fuzzy matching
function norm(str: string | undefined | null): string {
  if (!str) return '';
  return str
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Parses an Excel file (.xlsx) filled by a contractor and extracts
 * proponent name, NIT, AIU percentages, and quoted unit prices.
 */
export async function parseCotizacionExcel(
  file: File | ArrayBuffer,
  capitulos: LicitacionCapitulo[]
): Promise<ParsedCotizacionResult> {
  const XLSX = await getXLSX();
  if (!XLSX) {
    throw new Error('No se pudo cargar la librería para leer archivos Excel.');
  }

  const arrayBuffer = file instanceof File ? await file.arrayBuffer() : file;
  const wb = XLSX.read(arrayBuffer, { type: 'array', cellFormula: false, cellHTML: false });

  if (!wb.SheetNames || wb.SheetNames.length === 0) {
    throw new Error('El archivo Excel no contiene hojas de cálculo válidas.');
  }

  // Find the comparative sheet or use the first sheet
  const sheetName = wb.SheetNames.find(s => norm(s).includes('comparativo') || norm(s).includes('licitacion')) || wb.SheetNames[0];
  const ws = wb.Sheets[sheetName];
  if (!ws) {
    throw new Error('No se pudo acceder a la hoja de cotización.');
  }

  // Convert to 2D array of raw values with headers
  const rawRows: any[][] = XLSX.utils.sheet_to_json(ws, { header: 1, defval: '' });

  const result: ParsedCotizacionResult = {
    nombre: '',
    nit: '',
    tipoContrato: 'TODO COSTO',
    contactoNombre: '',
    telefonoContacto: '',
    emailNotificacion: '',
    representanteLegalNombre: '',
    representanteLegalCedula: '',
    direccionRepresentanteLegal: '',
    telefonoRepresentanteLegal: '',
    ciudad: '',
    aPct: 0.10,
    iPct: 0.05,
    uPct: 0.05,
    ivaUtilPct: 0.19,
    ivaPlenoPct: 0,
    ivaSumPct: 0.19,
    cotizaciones: {},
    cotizacionesInstalacion: {},
    vigenciaOferta: '',
    tiempoEntrega: '',
    mantenimiento: '',
    garantia: '',
    descargueMaterial: '',
    formaPago: '',
    tieneCanjeEnCurso: '',
    comprometeVincularCanje: '',
    observacionesOferta: '',
    insumosLoadedCount: 0,
    warnings: []
  };

  // 1. Search for Proponent Name, NIT, Contact, Email, Tipo de Contrato (supports both new templates R1..R20 and legacy R1..R12)
  for (let r = 0; r < Math.min(25, rawRows.length); r++) {
    const row = rawRows[r] || [];
    for (let c = 0; c < row.length; c++) {
      const cellVal = String(row[c] || '').trim();
      const nVal = norm(cellVal);

      // New template "INFORMACIÓN CONTRATISTA" rows (B9..B19 -> value in col D, index 3)
      const valRight = String(row[c + 2] || row[c + 1] || row[3] || '').trim();

      if (nVal === 'razon social') {
        if (valRight) result.nombre = valRight;
      }

      if (nVal === 'proponente' || nVal.startsWith('proponente:')) {
        if (cellVal.includes(':') && cellVal.split(':')[1]?.trim()) {
          result.nombre = cellVal.split(':')[1].trim();
        } else if (row[c + 1] && String(row[c + 1]).trim() && norm(String(row[c + 1])) !== 'proponente') {
          result.nombre = String(row[c + 1]).trim();
        } else if (rawRows[r + 1] && rawRows[r + 1][c] && norm(String(rawRows[r + 1][c])) !== 'nit') {
          result.nombre = String(rawRows[r + 1][c]).trim();
        }
      }

      if (nVal === 'nit' || nVal.startsWith('nit ') || nVal.includes('nit:')) {
        if (cellVal.includes(':') && cellVal.split(':')[1]?.trim()) {
          result.nit = cellVal.split(':')[1].trim();
        } else if (row[3] && c === 1 && String(row[3]).trim()) {
          result.nit = String(row[3]).trim();
        } else if (row[c + 1] && String(row[c + 1]).trim()) {
          result.nit = String(row[c + 1]).trim();
        }
      }

      // Representante Legal (R11)
      if (nVal === 'representante legal' || (nVal.startsWith('representante') && !nVal.includes('direccion') && !nVal.includes('telefono'))) {
        const repVal = cellVal.includes(':') && cellVal.split(':')[1]?.trim()
          ? cellVal.split(':')[1].trim()
          : String(row[3] || row[c + 2] || row[c + 1] || '').trim();
        if (repVal) {
          result.representanteLegalNombre = repVal;
          if (!result.contactoNombre) result.contactoNombre = repVal;
        }
      }

      // Cédula de Ciudadanía del Representante Legal (R12)
      if (nVal.includes('cedula') || nVal.includes('ciudadania') || nVal === 'cc' || nVal === 'c c') {
        const cedVal = cellVal.includes(':') && cellVal.split(':')[1]?.trim()
          ? cellVal.split(':')[1].trim()
          : String(row[3] || row[c + 2] || row[c + 1] || '').trim();
        if (cedVal) {
          result.representanteLegalCedula = cedVal;
        }
      }

      // Dirección Representante Legal / Domicilio (R14)
      if (nVal.includes('direccion')) {
        const dirVal = cellVal.includes(':') && cellVal.split(':')[1]?.trim()
          ? cellVal.split(':')[1].trim()
          : String(row[3] || row[c + 2] || row[c + 1] || '').trim();
        if (dirVal) {
          result.direccionRepresentanteLegal = dirVal;
        }
      }

      // Ciudad (R19)
      if (nVal === 'ciudad') {
        const cityVal = cellVal.includes(':') && cellVal.split(':')[1]?.trim()
          ? cellVal.split(':')[1].trim()
          : String(row[3] || row[c + 2] || row[c + 1] || '').trim();
        if (cityVal) {
          result.ciudad = cityVal;
        }
      }

      // Contact detection (R16 Nombre Contacto)
      if (nVal === 'nombre contacto' || nVal.startsWith('contacto') || nVal.includes('atencion')) {
        if (cellVal.includes(':') && cellVal.split(':')[1]?.trim()) {
          result.contactoNombre = cellVal.split(':')[1].trim();
        } else if (row[3] && c === 1 && String(row[3]).trim()) {
          result.contactoNombre = String(row[3]).trim();
        } else if (row[c + 1] && String(row[c + 1]).trim()) {
          result.contactoNombre = String(row[c + 1]).trim();
        }
      }

      // Email / Notificación / Correo firma electrónica detection (R13 & R18)
      if (cellVal.includes('@') && !result.emailNotificacion) {
        const emailMatch = cellVal.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/);
        if (emailMatch) {
          result.emailNotificacion = emailMatch[0];
        }
      } else if (nVal.includes('correo') || nVal.includes('email') || nVal.includes('notificacion')) {
        const emailRight = cellVal.includes(':') && cellVal.split(':')[1]?.trim()
          ? cellVal.split(':')[1].trim()
          : String(row[3] || row[c + 2] || row[c + 1] || '').trim();
        if (emailRight && (!result.emailNotificacion || nVal.includes('firma'))) {
          result.emailNotificacion = emailRight;
        }
      }

      // Phone detection (Teléfono de Representante Legal R15 / Teléfono Contacto R17)
      if (nVal.includes('telefono')) {
        const phoneRight = String(row[3] || row[c + 2] || row[c + 1] || '').trim();
        if (phoneRight) {
          if (nVal.includes('representante')) {
            result.telefonoRepresentanteLegal = phoneRight;
          }
          if (!result.telefonoContacto || nVal.includes('contacto')) {
            result.telefonoContacto = phoneRight;
          }
        }
      }

      if (nVal.includes('tipo de contrato')) {
        const val = row.slice(c + 1).find(cell => String(cell || '').trim() !== '');
        if (val) {
          const tNorm = norm(String(val));
          if (tNorm.includes('mano')) result.tipoContrato = 'MANO DE OBRA';
          else if (tNorm.includes('sum') && tNorm.includes('inst')) result.tipoContrato = 'SUM+INST';
          else result.tipoContrato = 'TODO COSTO';
        }
      }
    }
  }

  // Detect whether this is a SUM+INST dual-column template (cols H:J Suministro + K:M Instalación)
  const isSumInstTemplate =
    result.tipoContrato === 'SUM+INST' ||
    rawRows.slice(0, 26).some(row =>
      (row || []).some(cell => {
        const n = norm(String(cell || ''));
        return n.includes('instalacion') || n.includes('suminitro') || n.includes('suministro');
      })
    );

  // Locate where the items header row ("DESCRIPCIÓN" / "VR. UNITARIO") is located
  let tableHeaderRowIdx = 11; // legacy row 12 (0-based 11)
  for (let r = 8; r < Math.min(30, rawRows.length); r++) {
    const row = rawRows[r] || [];
    const colC = norm(String(row[2] || ''));
    const colH = norm(String(row[7] || ''));
    if (colC.includes('descripcion') && colH.includes('unitario')) {
      tableHeaderRowIdx = r;
      break;
    }
  }

  // Direct cell coordinate checks based on template structure
  // Template: H9 = Proponent name (index r=8, c=7)
  const cellH9 = String(rawRows[8]?.[7] || '').trim();
  if (cellH9 && norm(cellH9) !== 'proponente' && !result.nombre) {
    result.nombre = cellH9;
  }
  // Template: H11 = NIT (index r=10, c=7)
  const cellH11 = String(rawRows[10]?.[7] || '').trim();
  if (cellH11 && !result.nit) {
    result.nit = cellH11.replace(/^nit:?\s*/i, '').trim();
  }

  // Fallback name if still empty
  if (!result.nombre) {
    result.nombre = file instanceof File
      ? file.name.replace(/\.[^/.]+$/, '').replace(/^plantilla_licitacion_?/i, '').replace(/_/g, ' ').trim()
      : 'Proponente Cotizado';
  }

  // 2. Search for AIU percentages (A, I, U, IVA/UTILIDAD, IVA PLENO)
  // Look from items table downwards (in SUM+INST, AIU is in col K index 10; in MO/TC, col H index 7)
  for (let r = tableHeaderRowIdx + 1; r < rawRows.length; r++) {
    const row = rawRows[r] || [];
    const colB = norm(String(row[1] || ''));
    const colHVal = parseNum(row[7]);
    const colKVal = parseNum(row[10]);
    const aiuVal = isSumInstTemplate && colKVal > 0 ? colKVal : colHVal;

    if (colB === 'a' || colB.startsWith('administrac')) {
      result.aPct = aiuVal > 1 ? aiuVal / 100 : aiuVal;
    } else if (colB === 'i' || colB.startsWith('imprevist')) {
      result.iPct = aiuVal > 1 ? aiuVal / 100 : aiuVal;
    } else if (colB === 'u' || colB.startsWith('utilidad')) {
      result.uPct = aiuVal > 1 ? aiuVal / 100 : aiuVal;
    } else if (colB.includes('iva/utilidad') || colB.includes('iva utilidad')) {
      if (isSumInstTemplate && colHVal > 0) {
        result.ivaSumPct = colHVal > 1 ? colHVal / 100 : colHVal;
      }
      if (aiuVal > 0) result.ivaUtilPct = aiuVal > 1 ? aiuVal / 100 : aiuVal;
    } else if (colB.includes('iva pleno')) {
      result.ivaPlenoPct = colHVal > 1 ? colHVal / 100 : colHVal;
    }
  }

  // 3. Extract Insumo Unit Prices
  // Flatten requirement insumos in expected order
  const flatRequirementInsumos: {
    capCode: string;
    itemCode: string;
    insumoNombre: string;
    insumoIndex: number;
    insumoKey: string;
  }[] = [];

  capitulos.forEach(cap => {
    cap.items.forEach(item => {
      item.insumos.forEach((ins, idx) => {
        flatRequirementInsumos.push({
          capCode: cap.codigo,
          itemCode: item.codigo,
          insumoNombre: ins.nombre,
          insumoIndex: idx,
          insumoKey: `${cap.codigo}-${item.codigo}-${ins.nombre.trim().toLowerCase()}-${idx}`
        });
      });
    });
  });

  // Collect candidate rows from Excel table (between row 13 and TOTAL DIRECTO)
  interface ExcelInsumoRow {
    rowIdx: number;
    itemCode: string;
    desc: string;
    unit: string;
    qty: number;
    unitPrice: number;
    unitPriceInst: number;
  }

  const excelInsumoRows: ExcelInsumoRow[] = [];
  let currentExcelItemCode = '';

  for (let r = tableHeaderRowIdx + 1; r < rawRows.length; r++) {
    const row = rawRows[r] || [];
    const colB = String(row[1] || '').trim();
    const colC = String(row[2] || '').trim();
    const colF = String(row[5] || '').trim();
    const colG = parseNum(row[6]);
    const colH = parseNum(row[7]); // VR. UNITARIO (o Suministro en SUM+INST)
    const colK = isSumInstTemplate ? parseNum(row[10]) : 0; // VR. UNITARIO Instalación en SUM+INST

    const normB = norm(colB);
    // Stop if reached Totals section
    if (normB.includes('total') || normB === 'a' || normB === 'i' || normB === 'u') {
      break;
    }

    // Check if it's an Item header row (has code in col B and name in col C, but no unit in col F)
    if (colB && colC && !colF && colG === 0) {
      currentExcelItemCode = colB;
      continue;
    }

    // Check if it's an Insumo row (col C has name, col F has unit or col G has quantity)
    if (colC && (colF || colG > 0 || colH > 0 || colK > 0)) {
      excelInsumoRows.push({
        rowIdx: r + 1,
        itemCode: currentExcelItemCode,
        desc: colC,
        unit: colF,
        qty: colG,
        unitPrice: colH,
        unitPriceInst: colK
      });
    }
  }

  // Match Excel rows to requirement insumos
  const matchedKeys = new Set<string>();

  // Pass 1: Match by exact or high similarity of normalized description
  excelInsumoRows.forEach(erow => {
    const eNorm = norm(erow.desc);
    if (!eNorm) return;

    const matchedReq = flatRequirementInsumos.find(req => {
      if (matchedKeys.has(req.insumoKey)) return false;
      const rNorm = norm(req.insumoNombre);
      return rNorm === eNorm || rNorm.includes(eNorm) || eNorm.includes(rNorm);
    });

    if (matchedReq && (erow.unitPrice > 0 || erow.unitPriceInst > 0)) {
      if (erow.unitPrice > 0) result.cotizaciones[matchedReq.insumoKey] = erow.unitPrice;
      if (isSumInstTemplate && erow.unitPriceInst > 0) {
        result.cotizacionesInstalacion[matchedReq.insumoKey] = erow.unitPriceInst;
      }
      matchedKeys.add(matchedReq.insumoKey);
      result.insumosLoadedCount++;
    }
  });

  // Pass 2: Positional sequence match for any remaining unmatched insumos
  flatRequirementInsumos.forEach((req, idx) => {
    if (matchedKeys.has(req.insumoKey)) return;
    const erow = excelInsumoRows[idx];
    if (erow && (erow.unitPrice > 0 || erow.unitPriceInst > 0)) {
      if (erow.unitPrice > 0) result.cotizaciones[req.insumoKey] = erow.unitPrice;
      if (isSumInstTemplate && erow.unitPriceInst > 0) {
        result.cotizacionesInstalacion[req.insumoKey] = erow.unitPriceInst;
      }
      matchedKeys.add(req.insumoKey);
      result.insumosLoadedCount++;
    }
  });

  if (result.insumosLoadedCount === 0) {
    result.warnings.push(
      'No se encontraron precios unitarios diligenciados en la columna "VR. UNITARIO" (Columna H) del archivo.'
    );
  }

  // 4. Extract CONDICIONES COMERCIALES from the bottom of the template
  // MO/TC: label in col B (idx 1), answer in col G..J (idx 6..9)
  // SUM+INST: label in col C (idx 2), answer in col H..M (idx 7..12)
  for (let r = tableHeaderRowIdx + 1; r < rawRows.length; r++) {
    const row = rawRows[r] || [];
    const labelStr = String(row[1] || row[2] || '').trim();
    const nLabel = norm(labelStr);
    if (!nLabel) continue;

    // Pick first non-empty answer cell in columns G..M (indices 6..12)
    let ans = '';
    for (let c = 6; c <= 12; c++) {
      const v = String(row[c] || '').trim();
      if (v) {
        ans = v;
        break;
      }
    }
    if (!ans) continue;

    if (nLabel.includes('vigencia oferta')) result.vigenciaOferta = ans;
    else if (nLabel.includes('tiempo de entrega')) result.tiempoEntrega = ans;
    else if (nLabel === 'mantenimiento' || nLabel.startsWith('mantenimiento')) result.mantenimiento = ans;
    else if (nLabel === 'garantia' || nLabel.startsWith('garantia')) result.garantia = ans;
    else if (nLabel.includes('descargue')) result.descargueMaterial = ans;
    else if (nLabel.includes('forma de pago')) result.formaPago = ans;
    else if (nLabel.includes('canje en curso')) result.tieneCanjeEnCurso = ans;
    else if (nLabel.includes('vincular el negocio') || nLabel.includes('compromete a vincular')) result.comprometeVincularCanje = ans;
    else if (nLabel.includes('observaciones de la oferta')) result.observacionesOferta = ans;
  }

  // Alimentar automáticamente el Maestro de Proveedores con los datos extraídos de la plantilla de licitación
  if (result.nombre || result.nit) {
    upsertProveedorMaestro({
      nit: result.nit,
      razonSocial: result.nombre,
      representanteLegalNombre: result.representanteLegalNombre || result.contactoNombre,
      representanteLegalCedula: result.representanteLegalCedula,
      direccion: result.direccionRepresentanteLegal,
      ciudad: result.ciudad,
      telefono: result.telefonoRepresentanteLegal || result.telefonoContacto,
      emailFirma: result.emailNotificacion,
      contactoNombre: result.contactoNombre,
      telefonoContacto: result.telefonoContacto
    });
  }

  return result;
}
