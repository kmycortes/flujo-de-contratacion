/**
 * Generador nativo de archivos PDF 1.4 binarios en TypeScript puro (sin dependencias externas).
 * Produce archivos .pdf reales válidos para Adobe Reader, Chrome, Edge, Outlook y visores móviles.
 * Utiliza fuentes estándar Helvetica / Helvetica-Bold con codificación WinAnsiEncoding (soporte español completo).
 */

import {
  RequerimientoRecord,
  Budget,
  ComiteActaSemanaState
} from '../types';
import { extractLicitacionData } from './licitacionExport';
import { fmtMoney, fmtQty, parseNum } from './excelParser';
import type { SemanaJuevesOption, FilaResumenComite } from './comiteUtils';

// Mapeo de caracteres Unicode comunes al código de byte Windows-1252 (WinAnsiEncoding)
const WINANSI_EXTRA: Record<number, number> = {
  0x20ac: 0x80, // €
  0x2018: 0x91, // ‘
  0x2019: 0x92, // ’
  0x201c: 0x93, // “
  0x201d: 0x94, // ”
  0x2022: 0x95, // •
  0x2013: 0x96, // –
  0x2014: 0x97, // —
  0x2122: 0x99, // ™
  0x2713: 0x2a, // ✓ -> *
  0x2714: 0x2a, // ✔ -> *
  0x2715: 0x78, // ✕ -> x
  0x2605: 0x2a  // ★ -> *
};

function encodeWinAnsiPdfLiteral(text: string): Uint8Array {
  const bytes: number[] = [0x28]; // '('
  const str = String(text ?? '');
  for (let i = 0; i < str.length; i++) {
    const code = str.charCodeAt(i);
    let b = 0x3f; // '?'
    if (code >= 0x20 && code <= 0x7e) {
      b = code;
    } else if (code >= 0xa0 && code <= 0xff) {
      b = code;
    } else if (WINANSI_EXTRA[code] !== undefined) {
      b = WINANSI_EXTRA[code];
    } else if (code === 0x0a || code === 0x0d || code === 0x09) {
      b = 0x20;
    }
    // Escapar (, ), \ dentro de literales PDF
    if (b === 0x28 || b === 0x29 || b === 0x5c) {
      bytes.push(0x5c, b);
    } else {
      bytes.push(b);
    }
  }
  bytes.push(0x29); // ')'
  return new Uint8Array(bytes);
}

function asciiBytes(str: string): Uint8Array {
  const out = new Uint8Array(str.length);
  for (let i = 0; i < str.length; i++) {
    out[i] = str.charCodeAt(i) & 0xff;
  }
  return out;
}

function concatBytes(chunks: Uint8Array[]): Uint8Array {
  let total = 0;
  for (const c of chunks) total += c.length;
  const out = new Uint8Array(total);
  let offset = 0;
  for (const c of chunks) {
    out.set(c, offset);
    offset += c.length;
  }
  return out;
}

type RGB = [number, number, number]; // 0..1

function hexToRgb(hex: string): RGB {
  const h = hex.replace('#', '');
  const r = parseInt(h.slice(0, 2), 16) / 255;
  const g = parseInt(h.slice(2, 4), 16) / 255;
  const b = parseInt(h.slice(4, 6), 16) / 255;
  return [
    Number.isFinite(r) ? r : 0,
    Number.isFinite(g) ? g : 0,
    Number.isFinite(b) ? b : 0
  ];
}

// Estimación conservadora del ancho de caracteres en Helvetica (fracción del fontSize)
function estimateTextWidth(text: string, fontSize: number, bold = false): number {
  let w = 0;
  const factor = bold ? 1.05 : 1.0;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if ('ilIj1.,:;|! '.includes(ch)) w += 0.28;
    else if ('ftjr()[]-'.includes(ch)) w += 0.35;
    else if ('mwMW@%'.includes(ch)) w += 0.82;
    else if (ch >= 'A' && ch <= 'Z') w += 0.66;
    else w += 0.53;
  }
  return w * fontSize * factor;
}

function wrapTextToWidth(text: string, maxWidth: number, fontSize: number, bold = false, maxLines = 4): string[] {
  const clean = String(text ?? '').replace(/\s+/g, ' ').trim();
  if (!clean) return [''];
  if (estimateTextWidth(clean, fontSize, bold) <= maxWidth) return [clean];

  const words = clean.split(' ');
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (estimateTextWidth(candidate, fontSize, bold) <= maxWidth) {
      current = candidate;
    } else {
      if (current) {
        lines.push(current);
        if (lines.length >= maxLines) break;
      }
      // Si una sola palabra supera el ancho, truncar con "..."
      if (estimateTextWidth(word, fontSize, bold) > maxWidth) {
        let cut = word;
        while (cut.length > 2 && estimateTextWidth(cut + '...', fontSize, bold) > maxWidth) {
          cut = cut.slice(0, -1);
        }
        current = cut + '...';
      } else {
        current = word;
      }
    }
  }
  if (current && lines.length < maxLines) {
    lines.push(current);
  }
  if (lines.length === maxLines && words.length > 1) {
    const last = lines[maxLines - 1];
    if (estimateTextWidth(last, fontSize, bold) > maxWidth) {
      let cut = last;
      while (cut.length > 3 && estimateTextWidth(cut + '...', fontSize, bold) > maxWidth) {
        cut = cut.slice(0, -1);
      }
      lines[maxLines - 1] = cut + '...';
    }
  }
  return lines.length > 0 ? lines : [''];
}

class PdfPageBuilder {
  private chunks: Uint8Array[] = [];
  readonly width: number;
  readonly height: number;

  constructor(width = 792, height = 612) {
    this.width = width;
    this.height = height;
  }

  private pushAscii(s: string) {
    this.chunks.push(asciiBytes(s));
  }

  rect(x: number, yTop: number, w: number, h: number, fillHex?: string, strokeHex?: string, lineWidth = 0.5) {
    const yPdf = this.height - yTop - h;
    this.pushAscii('q\n');
    if (fillHex) {
      const [r, g, b] = hexToRgb(fillHex);
      this.pushAscii(`${r.toFixed(3)} ${g.toFixed(3)} ${b.toFixed(3)} rg\n`);
    }
    if (strokeHex) {
      const [r, g, b] = hexToRgb(strokeHex);
      this.pushAscii(`${lineWidth.toFixed(2)} w ${r.toFixed(3)} ${g.toFixed(3)} ${b.toFixed(3)} RG\n`);
    }
    const op = fillHex && strokeHex ? 'B' : fillHex ? 'f' : 'S';
    this.pushAscii(`${x.toFixed(2)} ${yPdf.toFixed(2)} ${w.toFixed(2)} ${h.toFixed(2)} re ${op}\nQ\n`);
  }

  line(x1: number, yTop1: number, x2: number, yTop2: number, strokeHex = '#cbd5e1', lineWidth = 0.6) {
    const [r, g, b] = hexToRgb(strokeHex);
    const y1 = this.height - yTop1;
    const y2 = this.height - yTop2;
    this.pushAscii(
      `q ${lineWidth.toFixed(2)} w ${r.toFixed(3)} ${g.toFixed(3)} ${b.toFixed(3)} RG ` +
        `${x1.toFixed(2)} ${y1.toFixed(2)} m ${x2.toFixed(2)} ${y2.toFixed(2)} l S Q\n`
    );
  }

  text(
    str: string,
    x: number,
    yTop: number,
    opts?: {
      size?: number;
      bold?: boolean;
      color?: string;
      align?: 'left' | 'right' | 'center';
      maxWidth?: number;
    }
  ) {
    const size = opts?.size ?? 8;
    const bold = opts?.bold ?? false;
    const color = opts?.color ?? '#0f172a';
    const align = opts?.align ?? 'left';
    const maxWidth = opts?.maxWidth;

    let display = String(str ?? '').replace(/\s+/g, ' ').trim();
    if (maxWidth && estimateTextWidth(display, size, bold) > maxWidth) {
      while (display.length > 2 && estimateTextWidth(display + '...', size, bold) > maxWidth) {
        display = display.slice(0, -1);
      }
      display = display + '...';
    }

    let drawX = x;
    const estW = estimateTextWidth(display, size, bold);
    if (align === 'right' && maxWidth) {
      drawX = x + Math.max(0, maxWidth - estW);
    } else if (align === 'center' && maxWidth) {
      drawX = x + Math.max(0, (maxWidth - estW) / 2);
    } else if (align === 'right') {
      drawX = x - estW;
    } else if (align === 'center') {
      drawX = x - estW / 2;
    }

    const yPdf = this.height - yTop - size * 0.82;
    const [r, g, b] = hexToRgb(color);
    const fontKey = bold ? '/F2' : '/F1';

    this.pushAscii(`BT ${fontKey} ${size.toFixed(2)} Tf ${r.toFixed(3)} ${g.toFixed(3)} ${b.toFixed(3)} rg `);
    this.pushAscii(`1 0 0 1 ${drawX.toFixed(2)} ${yPdf.toFixed(2)} Tm `);
    this.chunks.push(encodeWinAnsiPdfLiteral(display));
    this.pushAscii(' Tj ET\n');
  }

  getBytes(): Uint8Array {
    return concatBytes(this.chunks);
  }
}

class SimplePdfDocument {
  readonly pageWidth: number;
  readonly pageHeight: number;
  readonly pages: PdfPageBuilder[] = [];

  constructor(pageWidth = 792, pageHeight = 612) {
    this.pageWidth = pageWidth;
    this.pageHeight = pageHeight;
  }

  addPage(): PdfPageBuilder {
    const p = new PdfPageBuilder(this.pageWidth, this.pageHeight);
    this.pages.push(p);
    return p;
  }

  toBytes(): Uint8Array {
    const objects: Uint8Array[] = [];
    const addObj = (body: Uint8Array | string): number => {
      const b = typeof body === 'string' ? asciiBytes(body) : body;
      objects.push(b);
      return objects.length; // 1-indexed
    };

    // 1: Catalog (placeholder)
    addObj('');
    // 2: Pages (placeholder)
    addObj('');
    // 3: Font Helvetica
    const fontRegularId = addObj(
      '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>'
    );
    // 4: Font Helvetica-Bold
    const fontBoldId = addObj(
      '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>'
    );

    const pageObjIds: number[] = [];
    const totalPages = this.pages.length;

    for (let i = 0; i < totalPages; i++) {
      const page = this.pages[i];
      // Pie de página con número de página
      page.line(24, this.pageHeight - 24, this.pageWidth - 24, this.pageHeight - 24, '#cbd5e1', 0.5);
      page.text(
        'AED Constructores · Flujo de Contratación de Obra',
        26,
        this.pageHeight - 20,
        { size: 6.5, color: '#64748b' }
      );
      page.text(
        `Página ${i + 1} de ${totalPages}`,
        this.pageWidth - 110,
        this.pageHeight - 20,
        { size: 6.5, color: '#475569', align: 'right', maxWidth: 84 }
      );

      const streamBytes = page.getBytes();
      const contentObj = concatBytes([
        asciiBytes(`<< /Length ${streamBytes.length} >>\nstream\n`),
        streamBytes,
        asciiBytes('\nendstream')
      ]);
      const contentId = addObj(contentObj);

      const pageDict =
        `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${this.pageWidth} ${this.pageHeight}] ` +
        `/Resources << /Font << /F1 ${fontRegularId} 0 R /F2 ${fontBoldId} 0 R >> >> ` +
        `/Contents ${contentId} 0 R >>`;
      const pageId = addObj(pageDict);
      pageObjIds.push(pageId);
    }

    objects[0] = asciiBytes('<< /Type /Catalog /Pages 2 0 R >>');
    objects[1] = asciiBytes(
      `<< /Type /Pages /Kids [${pageObjIds.map(id => `${id} 0 R`).join(' ')}] /Count ${pageObjIds.length} >>`
    );

    // Ensamblar PDF con tabla xref exacta en bytes
    const parts: Uint8Array[] = [];
    const header = new Uint8Array([
      0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x34, 0x0a,
      0x25, 0xe2, 0xe3, 0xcf, 0xd3, 0x0a
    ]);
    parts.push(header);
    let offset = header.length;

    const offsets: number[] = [0];
    for (let i = 0; i < objects.length; i++) {
      offsets.push(offset);
      const prefix = asciiBytes(`${i + 1} 0 obj\n`);
      const suffix = asciiBytes('\nendobj\n');
      parts.push(prefix, objects[i], suffix);
      offset += prefix.length + objects[i].length + suffix.length;
    }

    const xrefOffset = offset;
    let xref = `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
    for (let i = 1; i <= objects.length; i++) {
      xref += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
    }
    xref +=
      `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\n` +
      `startxref\n${xrefOffset}\n%%EOF\n`;
    parts.push(asciiBytes(xref));

    return concatBytes(parts);
  }
}

/**
 * Genera el PDF binario real (.pdf) del Cuadro Comparativo para notificación a Comité y Junta Directiva.
 * Incluye columnas Presupuesto, Proyectado, Proponentes (soporta SUM+INST dual) y las líneas
 * de ANÁLISIS DE VALOR VS. PRESUPUESTO, % DE DESVIACIÓN FRENTE AL PRESUPUESTO y DESVIACIÓN VS. PROYECTADO.
 */
export function generateCuadroComparativoPdfBytes(
  req: RequerimientoRecord,
  budget: Budget | null
): Uint8Array {
  const doc = new SimplePdfDocument(792, 612); // Carta horizontal
  const marginX = 24;
  const usableW = doc.pageWidth - marginX * 2; // 744 pt
  const bottomLimit = doc.pageHeight - 36;

  const asig = req.cuadroComparativo?.comiteAsignacion;
  const adj = req.cuadroComparativo?.adjudicacion;
  const capitulos = extractLicitacionData(req, budget);
  const proponentes = (req.cuadroComparativo?.proponentes || []).slice(0, 4);

  const isSumInst =
    req.tipoContratacion === 'SUM+INST' ||
    proponentes.some(
      p => p.tipoContrato === 'SUM+INST' || Object.keys(p.cotizacionesInstalacion || {}).length > 0
    );

  // Calcular totales por proponente y presupuesto/proyectado
  let totalPresupuesto = 0;
  let totalProyectado = 0;

  interface FlatInsumo {
    capNombre: string;
    itemNombre: string;
    key: string;
    nombre: string;
    um: string;
    cant: number;
    presVal: number;
    proyVal: number;
  }
  const flatRows: FlatInsumo[] = [];

  capitulos.forEach(cap => {
    cap.items.forEach(it => {
      it.insumos.forEach((ins, idx) => {
        const cant = parseNum(ins.solCant) || 0;
        const pVal = parseNum(ins.presVal) || 0;
        const prVal = parseNum(ins.proyVal) || 0;
        totalPresupuesto += pVal;
        totalProyectado += prVal;
        flatRows.push({
          capNombre: cap.nombre,
          itemNombre: it.nombre,
          key: `${cap.codigo}-${it.codigo}-${(ins.nombre || '').trim().toLowerCase()}-${idx}`,
          nombre: ins.nombre,
          um: ins.um || 'UND',
          cant,
          presVal: pVal,
          proyVal: prVal
        });
      });
    });
  });

  const toFactor = (v: number | undefined, fb = 0) => {
    const n = parseNum(v);
    if (!n) return fb;
    return n > 1 ? n / 100 : n;
  };

  const propCalcs = proponentes.map(p => {
    let dirSum = 0;
    let dirInst = 0;
    flatRows.forEach(r => {
      dirSum += (parseNum(p.cotizaciones?.[r.key]) || 0) * r.cant;
      if (isSumInst) {
        dirInst += (parseNum(p.cotizacionesInstalacion?.[r.key]) || 0) * r.cant;
      }
    });
    const aF = toFactor(p.aPct, 0);
    const iF = toFactor(p.iPct, 0);
    const uF = toFactor(p.uPct, 0);
    const ivaUtilF = toFactor(p.ivaUtilPct, 0.19);
    const ivaSumF = toFactor(p.ivaSumPct, 0.19);
    const ivaPlenoF = toFactor(p.ivaPlenoPct, 0);

    const baseAiu = isSumInst ? dirInst : dirSum;
    const valA = baseAiu * aF;
    const valI = baseAiu * iF;
    const valU = baseAiu * uF;
    const valIvaUtil = valU * ivaUtilF;
    const valIvaSum = isSumInst ? dirSum * ivaSumF : 0;
    const valIvaPleno = isSumInst ? 0 : dirSum * ivaPlenoF;

    const totalSum = isSumInst ? dirSum + valIvaSum : 0;
    const totalInst = isSumInst ? dirInst + valA + valI + valU + valIvaUtil : 0;
    const totalOferta = isSumInst
      ? totalSum + totalInst
      : dirSum + valA + valI + valU + valIvaUtil + valIvaPleno;

    const diffPres = totalOferta - totalPresupuesto;
    const pctPres = totalPresupuesto > 0 ? (diffPres / totalPresupuesto) * 100 : 0;
    const diffProy = totalOferta - totalProyectado;
    const pctProy = totalProyectado > 0 ? (diffProy / totalProyectado) * 100 : 0;

    return {
      prop: p,
      dirSum,
      dirInst,
      totalDirecto: dirSum + dirInst,
      totalSum,
      totalInst,
      totalOferta,
      diffPres,
      pctPres,
      diffProy,
      pctProy
    };
  });

  // Definir columnas dinámicas según número de proponentes y SUM+INST
  const propCount = Math.max(1, proponentes.length);
  const fixedDescW = propCount >= 3 ? 132 : 170;
  const fixedUmW = 26;
  const fixedCantW = 42;
  const fixedPresW = 72;
  const fixedProyW = 72;
  const fixedTotalW = fixedDescW + fixedUmW + fixedCantW + fixedPresW + fixedProyW;
  const propBlockW = (usableW - fixedTotalW) / propCount;

  let page = doc.addPage();
  let y = 20;

  const drawPageHeader = (p: PdfPageBuilder, isFirst: boolean): number => {
    p.rect(marginX, 18, usableW, 34, '#0f2340');
    p.text('AED CONSTRUCTORES · COMITÉ DE CONTRATACIÓN', marginX + 10, 23, {
      size: 7.5,
      bold: true,
      color: '#fcd34d'
    });
    p.text(
      `CUADRO COMPARATIVO DE OFERTAS — ${req.consecutivoCodigo} (${req.obraNombre})`,
      marginX + 10,
      34,
      { size: 11, bold: true, color: '#ffffff', maxWidth: usableW - 190 }
    );
    const statusText = adj?.proponenteId
      ? 'ADJUDICADO'
      : asig?.bloqueadoStandBy
      ? `STAND BY · SEM ${asig.semanaNumero}`
      : 'EN EVALUACIÓN';
    p.rect(marginX + usableW - 165, 24, 155, 22, '#fef3c7', '#f59e0b', 0.8);
    p.text(statusText, marginX + usableW - 165, 31, {
      size: 7.5,
      bold: true,
      color: '#92400e',
      align: 'center',
      maxWidth: 155
    });

    let curY = 58;
    if (isFirst) {
      p.rect(marginX, curY, usableW, 44, '#f8fafc', '#cbd5e1', 0.6);
      p.text(`Objeto: ${req.objetoContrato || req.nombre || 'N/A'}`, marginX + 8, curY + 5, {
        size: 7.5,
        bold: true,
        color: '#0f172a',
        maxWidth: usableW - 16
      });
      p.text(`Alcance: ${req.alcance || 'N/A'}`, marginX + 8, curY + 17, {
        size: 7,
        color: '#334155',
        maxWidth: usableW - 16
      });
      const semInfo = asig ? `Comité: Semana ${asig.semanaNumero} (${asig.fechaJuevesTexto})` : 'Comité: Pendiente de programación';
      p.text(
        `Presupuesto Oficial: ${fmtMoney(totalPresupuesto)}  |  Proyectado: ${fmtMoney(totalProyectado)}  |  Modalidad: ${req.tipoContratacion || 'TODO COSTO'}  |  ${semInfo}`,
        marginX + 8,
        curY + 30,
        { size: 7, bold: true, color: '#1a3560', maxWidth: usableW - 16 }
      );
      curY += 50;
    }
    return curY;
  };

  const drawTableHeader = (p: PdfPageBuilder, topY: number): number => {
    const h1 = 22;
    const h2 = 14;
    const totalH = h1 + h2;
    let x = marginX;

    p.rect(x, topY, fixedDescW, totalH, '#1a3560', '#334155', 0.4);
    p.text('Descripción Insumo / Actividad', x + 4, topY + 13, { size: 7, bold: true, color: '#ffffff', maxWidth: fixedDescW - 8 });
    x += fixedDescW;

    p.rect(x, topY, fixedUmW, totalH, '#1a3560', '#334155', 0.4);
    p.text('UM', x, topY + 13, { size: 6.8, bold: true, color: '#ffffff', align: 'center', maxWidth: fixedUmW });
    x += fixedUmW;

    p.rect(x, topY, fixedCantW, totalH, '#1a3560', '#334155', 0.4);
    p.text('Cant.', x, topY + 13, { size: 6.8, bold: true, color: '#ffffff', align: 'center', maxWidth: fixedCantW });
    x += fixedCantW;

    p.rect(x, topY, fixedPresW, totalH, '#1e3a8a', '#334155', 0.4);
    p.text('Presupuesto', x, topY + 13, { size: 6.8, bold: true, color: '#ffffff', align: 'center', maxWidth: fixedPresW });
    x += fixedPresW;

    p.rect(x, topY, fixedProyW, totalH, '#155e75', '#334155', 0.4);
    p.text('Proyectado', x, topY + 13, { size: 6.8, bold: true, color: '#ffffff', align: 'center', maxWidth: fixedProyW });
    x += fixedProyW;

    proponentes.forEach((pr, idx) => {
      const isWinner = adj?.proponenteId === pr.id;
      p.rect(x, topY, propBlockW, h1, isWinner ? '#065f46' : '#0f2340', '#334155', 0.4);
      p.text(`#${idx + 1} ${pr.nombre}${isWinner ? ' (GANADOR)' : ''}`, x + 3, topY + 3, {
        size: 6.6,
        bold: true,
        color: '#ffffff',
        align: 'center',
        maxWidth: propBlockW - 6
      });
      p.text(`NIT: ${pr.nit || 'S/N'}`, x + 3, topY + 12, {
        size: 5.8,
        color: '#cbd5e1',
        align: 'center',
        maxWidth: propBlockW - 6
      });

      if (isSumInst) {
        const subW = propBlockW / 4;
        const labels = ['Vr.U Sum', 'Total Sum', 'Vr.U Inst', 'Total Inst'];
        const bgs = ['#78350f', '#78350f', '#115e59', '#115e59'];
        labels.forEach((lb, li) => {
          p.rect(x + li * subW, topY + h1, subW, h2, bgs[li], '#334155', 0.3);
          p.text(lb, x + li * subW + 1, topY + h1 + 3.5, {
            size: 5.5,
            bold: true,
            color: '#ffffff',
            align: 'center',
            maxWidth: subW - 2
          });
        });
      } else {
        const subW = propBlockW / 2;
        p.rect(x, topY + h1, subW, h2, '#1e293b', '#334155', 0.3);
        p.text('Vr. Unitario', x + 2, topY + h1 + 3.5, { size: 6, bold: true, color: '#ffffff', align: 'center', maxWidth: subW - 4 });
        p.rect(x + subW, topY + h1, subW, h2, '#1e293b', '#334155', 0.3);
        p.text('Vr. Total', x + subW + 2, topY + h1 + 3.5, { size: 6, bold: true, color: '#ffffff', align: 'center', maxWidth: subW - 4 });
      }
      x += propBlockW;
    });

    return topY + totalH;
  };

  y = drawPageHeader(page, true);
  y = drawTableHeader(page, y);

  const ensureSpace = (neededH: number) => {
    if (y + neededH > bottomLimit) {
      page = doc.addPage();
      y = drawPageHeader(page, false);
      y = drawTableHeader(page, y);
    }
  };

  let lastCap = '';
  let lastItem = '';
  for (let i = 0; i < flatRows.length; i++) {
    const r = flatRows[i];
    if (r.capNombre !== lastCap) {
      ensureSpace(14);
      page.rect(marginX, y, usableW, 13, '#e2e8f0', '#cbd5e1', 0.3);
      page.text(`CAPÍTULO: ${r.capNombre}`, marginX + 4, y + 3, {
        size: 6.8,
        bold: true,
        color: '#0f172a',
        maxWidth: usableW - 8
      });
      y += 13;
      lastCap = r.capNombre;
      lastItem = '';
    }
    if (r.itemNombre !== lastItem) {
      ensureSpace(13);
      page.rect(marginX, y, usableW, 12, '#f1f5f9', '#e2e8f0', 0.3);
      page.text(`ÍTEM: ${r.itemNombre}`, marginX + 8, y + 2.5, {
        size: 6.5,
        bold: true,
        color: '#334155',
        maxWidth: usableW - 12
      });
      y += 12;
      lastItem = r.itemNombre;
    }

    const descLines = wrapTextToWidth(r.nombre, fixedDescW - 6, 6.2, false, 3);
    const rowH = Math.max(13, descLines.length * 8 + 4);
    ensureSpace(rowH);

    const rowBg = i % 2 === 0 ? '#ffffff' : '#f8fafc';
    let x = marginX;

    page.rect(x, y, fixedDescW, rowH, rowBg, '#e2e8f0', 0.3);
    descLines.forEach((ln, li) => {
      page.text(ln, x + 3, y + 2.5 + li * 8, { size: 6.2, color: '#0f172a', maxWidth: fixedDescW - 6 });
    });
    x += fixedDescW;

    page.rect(x, y, fixedUmW, rowH, rowBg, '#e2e8f0', 0.3);
    page.text(r.um, x + 1, y + 3.5, { size: 6, color: '#475569', align: 'center', maxWidth: fixedUmW - 2 });
    x += fixedUmW;

    page.rect(x, y, fixedCantW, rowH, rowBg, '#e2e8f0', 0.3);
    page.text(fmtQty(r.cant), x + 2, y + 3.5, { size: 6, color: '#0f172a', align: 'right', maxWidth: fixedCantW - 4 });
    x += fixedCantW;

    page.rect(x, y, fixedPresW, rowH, '#eff6ff', '#e2e8f0', 0.3);
    page.text(fmtMoney(r.presVal), x + 2, y + 3.5, { size: 6, bold: true, color: '#1e3a8a', align: 'right', maxWidth: fixedPresW - 4 });
    x += fixedPresW;

    page.rect(x, y, fixedProyW, rowH, '#ecfeff', '#e2e8f0', 0.3);
    page.text(fmtMoney(r.proyVal), x + 2, y + 3.5, { size: 6, bold: true, color: '#155e75', align: 'right', maxWidth: fixedProyW - 4 });
    x += fixedProyW;

    proponentes.forEach(p => {
      const uSum = parseNum(p.cotizaciones?.[r.key]) || 0;
      const uInst = isSumInst ? (parseNum(p.cotizacionesInstalacion?.[r.key]) || 0) : 0;
      if (isSumInst) {
        const subW = propBlockW / 4;
        const vals = [fmtMoney(uSum), fmtMoney(uSum * r.cant), fmtMoney(uInst), fmtMoney(uInst * r.cant)];
        const bgs = ['#fffbeb', '#fef3c7', '#f0fdfa', '#ccfbf1'];
        vals.forEach((v, vi) => {
          page.rect(x + vi * subW, y, subW, rowH, bgs[vi], '#e2e8f0', 0.3);
          page.text(v, x + vi * subW + 1.5, y + 3.5, {
            size: 5.4,
            bold: vi === 1 || vi === 3,
            color: '#0f172a',
            align: 'right',
            maxWidth: subW - 3
          });
        });
      } else {
        const subW = propBlockW / 2;
        page.rect(x, y, subW, rowH, rowBg, '#e2e8f0', 0.3);
        page.text(fmtMoney(uSum), x + 2, y + 3.5, { size: 6, color: '#334155', align: 'right', maxWidth: subW - 4 });
        page.rect(x + subW, y, subW, rowH, rowBg, '#e2e8f0', 0.3);
        page.text(fmtMoney(uSum * r.cant), x + subW + 2, y + 3.5, { size: 6, bold: true, color: '#0f172a', align: 'right', maxWidth: subW - 4 });
      }
      x += propBlockW;
    });

    y += rowH;
  }

  // Bloque de Totales + Análisis de Valor y % de Desviación frente al Presupuesto y Proyectado
  const drawSummaryRow = (
    label: string,
    presText: string,
    proyText: string,
    bgHex: string,
    textHex: string,
    propRenderer: (pc: (typeof propCalcs)[number], xStart: number, w: number, topY: number, h: number) => void,
    rowH = 16
  ) => {
    ensureSpace(rowH);
    const leftW = fixedDescW + fixedUmW + fixedCantW;
    let x = marginX;
    page.rect(x, y, leftW, rowH, bgHex, '#475569', 0.4);
    page.text(label, x + 4, y + 4.5, { size: 6.5, bold: true, color: textHex, align: 'right', maxWidth: leftW - 8 });
    x += leftW;

    page.rect(x, y, fixedPresW, rowH, bgHex, '#475569', 0.4);
    page.text(presText, x + 2, y + 4.5, { size: 6.5, bold: true, color: textHex, align: 'right', maxWidth: fixedPresW - 4 });
    x += fixedPresW;

    page.rect(x, y, fixedProyW, rowH, bgHex, '#475569', 0.4);
    page.text(proyText, x + 2, y + 4.5, { size: 6.5, bold: true, color: textHex, align: 'right', maxWidth: fixedProyW - 4 });
    x += fixedProyW;

    propCalcs.forEach(pc => {
      propRenderer(pc, x, propBlockW, y, rowH);
      x += propBlockW;
    });
    y += rowH;
  };

  // 1. Subtotal Costo Directo
  drawSummaryRow(
    'SUBTOTAL COSTO DIRECTO',
    fmtMoney(totalPresupuesto),
    fmtMoney(totalProyectado),
    '#f1f5f9',
    '#0f172a',
    (pc, px, pw, py, ph) => {
      page.rect(px, py, pw, ph, '#f8fafc', '#94a3b8', 0.4);
      const txt = isSumInst
        ? `Sum: ${fmtMoney(pc.dirSum)} | Inst: ${fmtMoney(pc.dirInst)}`
        : fmtMoney(pc.totalDirecto);
      page.text(txt, px + 3, py + 4.5, { size: 5.8, bold: true, color: '#0f172a', align: 'right', maxWidth: pw - 6 });
    }
  );

  // 2. Valor Total Oferta (Incluye AIU / IVA)
  drawSummaryRow(
    'VALOR TOTAL OFERTA (INCLUYE AIU / IVA)',
    fmtMoney(totalPresupuesto),
    fmtMoney(totalProyectado),
    '#0f2340',
    '#ffffff',
    (pc, px, pw, py, ph) => {
      page.rect(px, py, pw, ph, '#0f2340', '#334155', 0.4);
      page.text(fmtMoney(pc.totalOferta), px + 3, py + 4, {
        size: 7.2,
        bold: true,
        color: '#fde047',
        align: 'right',
        maxWidth: pw - 6
      });
    },
    18
  );

  // 3. Análisis de Valor vs Presupuesto
  drawSummaryRow(
    'ANÁLISIS DE VALOR VS. PRESUPUESTO',
    'BASE (0%)',
    fmtMoney(totalProyectado - totalPresupuesto),
    '#f8fafc',
    '#1e3a8a',
    (pc, px, pw, py, ph) => {
      const over = pc.diffPres > 0;
      const bg = over ? '#fef2f2' : '#ecfdf5';
      const fg = over ? '#b91c1c' : '#047857';
      const sign = over ? '+' : '';
      const tag = over ? 'SOBRECOSTO' : 'AHORRO';
      page.rect(px, py, pw, ph, bg, '#cbd5e1', 0.4);
      page.text(`${sign}${fmtMoney(pc.diffPres)} (${tag})`, px + 3, py + 4.5, {
        size: 6,
        bold: true,
        color: fg,
        align: 'right',
        maxWidth: pw - 6
      });
    }
  );

  // 4. % de Desviación frente al Presupuesto
  drawSummaryRow(
    '% DE DESVIACIÓN FRENTE AL PRESUPUESTO',
    '0.00%',
    totalPresupuesto > 0 ? `${(((totalProyectado - totalPresupuesto) / totalPresupuesto) * 100).toFixed(2)}%` : 'N/A',
    '#eff6ff',
    '#1e3a8a',
    (pc, px, pw, py, ph) => {
      const over = pc.pctPres > 0;
      const bg = over ? '#fee2e2' : '#d1fae5';
      const fg = over ? '#991b1b' : '#065f46';
      const sign = over ? '+' : '';
      page.rect(px, py, pw, ph, bg, '#94a3b8', 0.4);
      page.text(`${sign}${pc.pctPres.toFixed(2)}%`, px + 3, py + 4.5, {
        size: 6.8,
        bold: true,
        color: fg,
        align: 'right',
        maxWidth: pw - 6
      });
    }
  );

  // 5. Desviación vs Proyectado
  drawSummaryRow(
    'DESVIACIÓN VS. PROYECTADO',
    '—',
    'BASE (0%)',
    '#ecfeff',
    '#155e75',
    (pc, px, pw, py, ph) => {
      const over = pc.diffProy > 0;
      const bg = over ? '#fff7ed' : '#f0fdfa';
      const fg = over ? '#c2410c' : '#0f766e';
      const sign = over ? '+' : '';
      page.rect(px, py, pw, ph, bg, '#cbd5e1', 0.4);
      page.text(`${sign}${fmtMoney(pc.diffProy)} (${sign}${pc.pctProy.toFixed(2)}%)`, px + 3, py + 4.5, {
        size: 5.8,
        bold: true,
        color: fg,
        align: 'right',
        maxWidth: pw - 6
      });
    }
  );

  // Bloque de Firmas de Aprobación (si existen) o Notificados Pre-Comité
  y += 10;
  const firmas = adj?.firmas || [];
  if (firmas.length > 0) {
    ensureSpace(72);
    page.text('FIRMAS DE APROBACIÓN DEL CUADRO COMPARATIVO', marginX, y, {
      size: 7.5,
      bold: true,
      color: '#1a3560'
    });
    y += 12;
    const fW = usableW / Math.min(4, firmas.length);
    firmas.slice(0, 4).forEach((f, idx) => {
      const fx = marginX + idx * fW;
      page.rect(fx, y, fW - 4, 52, f.firmado ? '#ecfdf5' : '#f8fafc', f.firmado ? '#10b981' : '#cbd5e1', 0.6);
      page.text(f.cargo, fx + 5, y + 5, { size: 6.2, bold: true, color: '#1a3560', maxWidth: fW - 14 });
      page.text(f.nombre, fx + 5, y + 15, { size: 6.5, bold: true, color: '#0f172a', maxWidth: fW - 14 });
      page.text(
        f.firmado ? `FIRMADO (${f.fechaFirma || ''})` : 'PENDIENTE DE FIRMA',
        fx + 5,
        y + 30,
        { size: 6.2, bold: true, color: f.firmado ? '#047857' : '#b45309', maxWidth: fW - 14 }
      );
      if (f.tokenFirma) {
        page.text(`Token: ${f.tokenFirma}`, fx + 5, y + 40, { size: 5.5, color: '#475569', maxWidth: fW - 14 });
      }
    });
    y += 58;
  } else {
    ensureSpace(34);
    page.rect(marginX, y, usableW, 28, '#f8fafc', '#cbd5e1', 0.5);
    page.text(
      'Evaluadores Notificados Pre-Comité: Director de Control (Ana Denise de la Ossa - adelaossa@aed.com.co) · Coordinador de Control / Costos (Álvaro Verjel Ortiz - averjel@aed.com.co)',
      marginX + 6,
      y + 5,
      { size: 6.2, color: '#334155', maxWidth: usableW - 12 }
    );
    page.text(
      'Director General de Obras (Julio Ribon - jribon@aed.com.co / Emiro Sanchez - esanchez@aed.com.co) · Gerente de Construcción (Alberto Bastidas - abastidas@aed.com.co)',
      marginX + 6,
      y + 15,
      { size: 6.2, color: '#334155', maxWidth: usableW - 12 }
    );
    y += 32;
  }

  return doc.toBytes();
}

/**
 * Genera el PDF binario real (.pdf) del Acta Resumen del Comité de Contratación de los Jueves (12:00 m.)
 * agrupada por Frente de Trabajo con presupuesto, valor adjudicado, sobrecosto, observaciones y bloque de firmas.
 */
export function generateActaResumenComitePdfBytes(
  semana: SemanaJuevesOption,
  filas: FilaResumenComite[],
  actaState: ComiteActaSemanaState
): Uint8Array {
  const doc = new SimplePdfDocument(792, 612);
  const marginX = 24;
  const usableW = doc.pageWidth - marginX * 2;
  const bottomLimit = doc.pageHeight - 36;

  const adjudicados = filas.filter(f => f.decision === 'adjudicado');
  const noAdjudicados = filas.filter(f => f.decision === 'no_adjudicado');
  const totalAdjudicadoVal = adjudicados.reduce((acc, f) => acc + (f.valorAdjudicado || 0), 0);

  let page = doc.addPage();
  let y = 20;

  const drawHeader = (p: PdfPageBuilder, isFirst: boolean): number => {
    p.rect(marginX, 18, usableW, 34, '#0f2340');
    p.text('AED CONSTRUCTORES · ACTA OFICIAL DE COMITÉ DE CONTRATACIÓN (JUEVES 12:00 M.)', marginX + 10, 23, {
      size: 7.5,
      bold: true,
      color: '#fcd34d'
    });
    p.text(
      `ACTA RESUMEN — SEMANA ${semana.semanaNumero} (${semana.fechaJuevesTexto.toUpperCase()})`,
      marginX + 10,
      34,
      { size: 11, bold: true, color: '#ffffff', maxWidth: usableW - 20 }
    );

    let curY = 58;
    if (isFirst) {
      const kpiW = usableW / 4;
      const kpis = [
        { lbl: 'CUADROS EVALUADOS', val: String(filas.length), color: '#1a3560' },
        { lbl: 'ADJUDICADOS', val: String(adjudicados.length), color: '#047857' },
        { lbl: 'NO ADJUDICADOS (LIBERADOS)', val: String(noAdjudicados.length), color: '#b45309' },
        { lbl: 'VALOR TOTAL ADJUDICADO', val: fmtMoney(totalAdjudicadoVal), color: '#0f2340' }
      ];
      kpis.forEach((k, i) => {
        const kx = marginX + i * kpiW;
        p.rect(kx, curY, kpiW - 4, 30, '#f8fafc', '#cbd5e1', 0.6);
        p.text(k.lbl, kx + 6, curY + 4, { size: 6, bold: true, color: '#64748b', maxWidth: kpiW - 14 });
        p.text(k.val, kx + 6, curY + 14, { size: 9.5, bold: true, color: k.color, maxWidth: kpiW - 14 });
      });
      curY += 38;
    }
    return curY;
  };

  const cols = [
    { lbl: 'Código', w: 66 },
    { lbl: 'Nombre / Objeto del Contrato', w: 148 },
    { lbl: 'Presupuesto', w: 78 },
    { lbl: 'Decisión / Proponente', w: 118 },
    { lbl: 'Valor Adjudicado', w: 80 },
    { lbl: '¿Sobrecosto?', w: 84 },
    { lbl: 'Observaciones / Justificación', w: 170 }
  ];

  const drawColsHeader = (p: PdfPageBuilder, topY: number): number => {
    let x = marginX;
    cols.forEach(c => {
      p.rect(x, topY, c.w, 16, '#1a3560', '#334155', 0.4);
      p.text(c.lbl, x + 3, topY + 4.5, { size: 6.5, bold: true, color: '#ffffff', maxWidth: c.w - 6 });
      x += c.w;
    });
    return topY + 16;
  };

  y = drawHeader(page, true);

  const ensureSpace = (neededH: number, withCols = true) => {
    if (y + neededH > bottomLimit) {
      page = doc.addPage();
      y = drawHeader(page, false);
      if (withCols) {
        y = drawColsHeader(page, y);
      }
    }
  };

  // Agrupar filas por Frente de Trabajo
  const grupos = new Map<string, FilaResumenComite[]>();
  filas.forEach(f => {
    const key = f.frenteTrabajoNombre || 'Frente de Trabajo';
    if (!grupos.has(key)) grupos.set(key, []);
    grupos.get(key)!.push(f);
  });

  if (grupos.size === 0) {
    page.rect(marginX, y, usableW, 28, '#f8fafc', '#cbd5e1', 0.5);
    page.text('No hay cuadros comparativos registrados para esta semana de comité.', marginX + 10, y + 10, {
      size: 8,
      color: '#64748b'
    });
    y += 34;
  } else {
    grupos.forEach((items, frente) => {
      ensureSpace(44, false);
      page.rect(marginX, y, usableW, 16, '#dbeafe', '#93c5fd', 0.5);
      page.text(`FRENTE DE TRABAJO: ${frente} (${items.length} cuadro(s))`, marginX + 6, y + 4, {
        size: 7.5,
        bold: true,
        color: '#1e3a8a',
        maxWidth: usableW - 12
      });
      y += 16;
      y = drawColsHeader(page, y);

      items.forEach((it, idx) => {
        const objLines = wrapTextToWidth(it.objetoContrato, cols[1].w - 6, 6.2, false, 4);
        const decText =
          it.decision === 'adjudicado'
            ? `ADJUDICADO: ${it.proponenteAdjudicadoNombre}`
            : it.decision === 'no_adjudicado'
            ? 'NO ADJUDICADO (Editable)'
            : 'PENDIENTE';
        const decLines = wrapTextToWidth(decText, cols[3].w - 6, 6.2, true, 3);
        const obsLines = wrapTextToWidth(it.observaciones || 'Sin observaciones registradas.', cols[6].w - 6, 6.2, false, 4);
        const maxLn = Math.max(objLines.length, decLines.length, obsLines.length, 1);
        const rowH = Math.max(18, maxLn * 8.5 + 6);

        ensureSpace(rowH, true);
        const rowBg = idx % 2 === 0 ? '#ffffff' : '#f8fafc';
        let x = marginX;

        // 0: Código
        page.rect(x, y, cols[0].w, rowH, rowBg, '#cbd5e1', 0.3);
        page.text(it.consecutivoCodigo, x + 3, y + 4, { size: 6.3, bold: true, color: '#1a3560', maxWidth: cols[0].w - 6 });
        x += cols[0].w;

        // 1: Objeto
        page.rect(x, y, cols[1].w, rowH, rowBg, '#cbd5e1', 0.3);
        objLines.forEach((ln, li) => page.text(ln, x + 3, y + 3 + li * 8.5, { size: 6.2, color: '#0f172a', maxWidth: cols[1].w - 6 }));
        x += cols[1].w;

        // 2: Presupuesto
        page.rect(x, y, cols[2].w, rowH, rowBg, '#cbd5e1', 0.3);
        page.text(fmtMoney(it.presupuesto), x + 3, y + 4, { size: 6.2, bold: true, color: '#0f172a', align: 'right', maxWidth: cols[2].w - 6 });
        x += cols[2].w;

        // 3: Decisión
        const decBg = it.decision === 'adjudicado' ? '#ecfdf5' : it.decision === 'no_adjudicado' ? '#fffbeb' : rowBg;
        const decFg = it.decision === 'adjudicado' ? '#065f46' : it.decision === 'no_adjudicado' ? '#92400e' : '#475569';
        page.rect(x, y, cols[3].w, rowH, decBg, '#cbd5e1', 0.3);
        decLines.forEach((ln, li) => page.text(ln, x + 3, y + 3 + li * 8.5, { size: 6.2, bold: true, color: decFg, maxWidth: cols[3].w - 6 }));
        x += cols[3].w;

        // 4: Valor Adjudicado
        page.rect(x, y, cols[4].w, rowH, rowBg, '#cbd5e1', 0.3);
        page.text(it.decision === 'adjudicado' ? fmtMoney(it.valorAdjudicado) : '—', x + 3, y + 4, {
          size: 6.3,
          bold: true,
          color: it.decision === 'adjudicado' ? '#047857' : '#94a3b8',
          align: 'right',
          maxWidth: cols[4].w - 6
        });
        x += cols[4].w;

        // 5: Sobrecosto
        const sobText =
          it.decision !== 'adjudicado'
            ? 'N/A'
            : it.tieneSobrecosto
            ? `SÍ (+${fmtMoney(it.diferenciaValor)})`
            : `NO (${fmtMoney(Math.abs(it.diferenciaValor))} ahorro)`;
        const sobBg = it.decision === 'adjudicado' ? (it.tieneSobrecosto ? '#fef2f2' : '#ecfdf5') : rowBg;
        const sobFg = it.decision === 'adjudicado' ? (it.tieneSobrecosto ? '#b91c1c' : '#047857') : '#64748b';
        page.rect(x, y, cols[5].w, rowH, sobBg, '#cbd5e1', 0.3);
        const sobLines = wrapTextToWidth(sobText, cols[5].w - 6, 6, true, 2);
        sobLines.forEach((ln, li) => page.text(ln, x + 3, y + 3 + li * 8.5, { size: 6, bold: true, color: sobFg, maxWidth: cols[5].w - 6 }));
        x += cols[5].w;

        // 6: Observaciones
        page.rect(x, y, cols[6].w, rowH, rowBg, '#cbd5e1', 0.3);
        obsLines.forEach((ln, li) => page.text(ln, x + 3, y + 3 + li * 8.5, { size: 6.1, color: '#334155', maxWidth: cols[6].w - 6 }));

        y += rowH;
      });
      y += 8;
    });
  }

  // Bloque de Firmas de TODOS los Participantes del Comité
  const firmas = actaState.firmas || [];
  const rowsFirmas = Math.ceil(firmas.length / 3);
  const firmasNeededH = 22 + rowsFirmas * 56;
  ensureSpace(firmasNeededH, false);

  page.text('FIRMAS DE LOS INTEGRANTES DEL COMITÉ DE CONTRATACIÓN', marginX, y, {
    size: 8,
    bold: true,
    color: '#1a3560'
  });
  y += 14;

  const boxW = (usableW - 12) / 3;
  firmas.forEach((f, idx) => {
    const col = idx % 3;
    const row = Math.floor(idx / 3);
    const bx = marginX + col * (boxW + 6);
    const by = y + row * 54;
    page.rect(bx, by, boxW, 48, f.firmado ? '#ecfdf5' : '#f8fafc', f.firmado ? '#10b981' : '#cbd5e1', 0.6);
    page.text(f.cargo, bx + 6, by + 5, { size: 6.2, bold: true, color: '#1a3560', maxWidth: boxW - 12 });
    page.text(f.nombre, bx + 6, by + 14, { size: 6.8, bold: true, color: '#0f172a', maxWidth: boxW - 12 });
    page.text(f.email, bx + 6, by + 23, { size: 5.8, color: '#475569', maxWidth: boxW - 12 });
    page.text(
      f.firmado ? `FIRMADO DIGITALMENTE (${f.fechaFirma || ''})` : '_________________________  Firma',
      bx + 6,
      by + 35,
      { size: 6, bold: f.firmado, color: f.firmado ? '#047857' : '#64748b', maxWidth: boxW - 12 }
    );
  });

  return doc.toBytes();
}
