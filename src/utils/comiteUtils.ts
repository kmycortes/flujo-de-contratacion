import {
  RequerimientoRecord,
  ObraSeleccionada,
  Budget,
  ComiteFirmaParticipante,
  ComiteActaSemanaState
} from '../types';
import { fmtMoney, fmtQty, parseNum } from './excelParser';
import { extractLicitacionData } from './licitacionExport';
import { printHtmlContent } from './adjudicacionExport';
import {
  generateCuadroComparativoPdfBytes,
  generateActaResumenComitePdfBytes
} from './pdfGenerator';
import {
  EmlAttachment,
  dataUrlToAttachment,
  base64ToAttachment,
  downloadEmlWithAttachments
} from './emlGenerator';
import { detectarTerminoReferenciaPorEspecialidad } from './semanasYTerminosUtils';

export interface SemanaJuevesOption {
  semanaKey: string;        // e.g. '2026-W47'
  anio: number;
  semanaNumero: number;     // 1..53
  fechaJueves: string;      // 'YYYY-MM-DD'
  fechaJuevesCorto: string; // '19/11/2026'
  fechaJuevesTexto: string; // 'Jueves 19 de noviembre de 2026'
  labelCompleto: string;    // 'Semana 47 · Jueves 19 de noviembre de 2026'
}

export const PARTICIPANTES_COMITE_OFICIALES: ComiteFirmaParticipante[] = [
  {
    orden: 1,
    cargo: 'Coordinador de Compras',
    nombre: 'Mayra Marmolejo',
    email: 'mmarmolejo@aed.com.co',
    firmado: false
  },
  {
    orden: 2,
    cargo: 'Gerente de Compras y Contratación',
    nombre: 'Didier Moreno',
    email: 'dmoreno@aed.com.co',
    firmado: false
  },
  {
    orden: 3,
    cargo: 'Coordinador de Control / Costos',
    nombre: 'Álvaro Verjel Ortiz',
    email: 'averjel@aed.com.co',
    firmado: false
  },
  {
    orden: 4,
    cargo: 'Director de Control',
    nombre: 'Ana Denise de la Ossa',
    email: 'adelaossa@aed.com.co',
    firmado: false
  },
  {
    orden: 5,
    cargo: 'Director General de Obras',
    nombre: 'Julio Ribon',
    email: 'jribon@aed.com.co',
    opciones: [
      { nombre: 'Julio Ribon', email: 'jribon@aed.com.co' },
      { nombre: 'Emiro Sanchez', email: 'esanchez@aed.com.co' }
    ],
    firmado: false
  },
  {
    orden: 6,
    cargo: 'Gerente de Construcción',
    nombre: 'Alberto Bastidas',
    email: 'abastidas@aed.com.co',
    firmado: false
  }
];

export const DESTINATARIOS_NOTIFICACION_PRE_COMITE = [
  {
    cargo: 'Director de Control',
    nombre: 'Ana Denise de la Ossa',
    email: 'adelaossa@aed.com.co'
  },
  {
    cargo: 'Coordinador de Control / Costos',
    nombre: 'Álvaro Verjel Ortiz',
    email: 'averjel@aed.com.co'
  },
  {
    cargo: 'Director General de Obras',
    nombre: 'Julio Ribon',
    email: 'jribon@aed.com.co'
  },
  {
    cargo: 'Director General de Obras',
    nombre: 'Emiro Sanchez',
    email: 'esanchez@aed.com.co'
  },
  {
    cargo: 'Gerente de Construcción',
    nombre: 'Alberto Bastidas',
    email: 'abastidas@aed.com.co'
  }
];

export const COPIA_COMPRAS_COMITE = [
  {
    cargo: 'Coordinador de Compras',
    nombre: 'Mayra Marmolejo',
    email: 'mmarmolejo@aed.com.co'
  },
  {
    cargo: 'Gerente de Compras y Contratación',
    nombre: 'Didier Moreno',
    email: 'dmoreno@aed.com.co'
  }
];

const MESES_ES = [
  'enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio',
  'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'
];

/**
 * Genera todas las semanas del año basadas en los jueves de cada semana (Comité de todos los jueves).
 */
export function getJuevesSemanasDelAnio(anio: number = 2026): SemanaJuevesOption[] {
  const result: SemanaJuevesOption[] = [];
  // Empezar desde el 1 de enero del año y encontrar el primer jueves
  const d = new Date(anio, 0, 1, 12, 0, 0);
  while (d.getDay() !== 4) {
    d.setDate(d.getDate() + 1);
  }

  let weekNum = 1;
  while (d.getFullYear() === anio) {
    const yyyy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    const fechaJueves = `${yyyy}-${mm}-${dd}`;
    const fechaJuevesCorto = `${dd}/${mm}/${yyyy}`;
    const mesNombre = MESES_ES[d.getMonth()];
    const fechaJuevesTexto = `Jueves ${d.getDate()} de ${mesNombre} de ${yyyy}`;
    const semanaKey = `${yyyy}-W${String(weekNum).padStart(2, '0')}`;

    result.push({
      semanaKey,
      anio: yyyy,
      semanaNumero: weekNum,
      fechaJueves,
      fechaJuevesCorto,
      fechaJuevesTexto,
      labelCompleto: `Semana ${weekNum} (${fechaJuevesCorto}) · ${fechaJuevesTexto}`
    });

    d.setDate(d.getDate() + 7);
    weekNum++;
  }

  return result;
}

/**
 * Obtiene la semana del jueves actual o inmediatamente siguiente a la fecha de hoy.
 */
export function getCurrentOrNextJuevesSemana(anio: number = new Date().getFullYear()): SemanaJuevesOption {
  const semanas = getJuevesSemanasDelAnio(anio);
  const today = new Date();
  const todayIso = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
  const upcoming = semanas.find(s => s.fechaJueves >= todayIso);
  return upcoming || semanas[semanas.length - 1];
}

/**
 * Calcula los totales de cada proponente y el presupuesto base de un requerimiento para el Comité.
 */
export function calculateComparativoResumenForComite(
  req: RequerimientoRecord,
  budget: Budget | null
): {
  presupuestoTotal: number;
  proponentesResumen: Array<{
    id: string;
    nombre: string;
    nit: string;
    tipoContrato: string;
    totalDirecto: number;
    totalDirectoSum: number;
    totalDirectoInst: number;
    valorIvaSum: number;
    totalParcialSum: number;
    totalParcialInst: number;
    valorA: number;
    valorI: number;
    valorU: number;
    valorIvaUtil: number;
    totalOferta: number;
    cotizadosCount: number;
    tienePropuestaAdjunta: boolean;
  }>;
  mejorProponenteId: string | null;
} {
  const capitulos = extractLicitacionData(req, budget);
  let presupuestoTotal = req.totalSolicitado || req.totalProyeccionFinal || 0;
  let sumInsumosPres = 0;
  const allInsumos: Array<{ key: string; cantidad: number; presVal: number }> = [];

  capitulos.forEach(cap => {
    cap.items.forEach(it => {
      it.insumos.forEach((ins, idx) => {
        const cant = parseNum(ins.solCant) || 0;
        const pVal = parseNum(ins.presVal) || 0;
        sumInsumosPres += pVal;
        const key = `${cap.codigo}-${it.codigo}-${(ins.nombre || '').trim().toLowerCase()}-${idx}`;
        allInsumos.push({
          key,
          cantidad: cant,
          presVal: pVal
        });
      });
    });
  });

  if (sumInsumosPres > 0) {
    presupuestoTotal = sumInsumosPres;
  }

  const proponentes = req.cuadroComparativo?.proponentes || [];
  let minOferta = Infinity;
  let mejorProponenteId: string | null = null;

  const toDecimalFactor = (val: number | undefined, fallback: number = 0): number => {
    const n = parseNum(val);
    if (!n) return fallback;
    return n > 1 ? n / 100 : n;
  };

  const isReqSumInst = req.tipoContratacion === 'SUM+INST';

  const proponentesResumen = proponentes.map(prop => {
    const isSumInstProp =
      isReqSumInst ||
      prop.tipoContrato === 'SUM+INST' ||
      Object.keys(prop.cotizacionesInstalacion || {}).length > 0;

    let totalDirectoSum = 0;
    let totalDirectoInst = 0;
    let cotizadosCount = 0;

    allInsumos.forEach(ins => {
      const unitSum = parseNum(prop.cotizaciones?.[ins.key]) || 0;
      const unitInst = isSumInstProp ? (parseNum(prop.cotizacionesInstalacion?.[ins.key]) || 0) : 0;
      if (unitSum > 0 || unitInst > 0) cotizadosCount++;
      totalDirectoSum += unitSum * ins.cantidad;
      totalDirectoInst += unitInst * ins.cantidad;
    });

    const totalDirecto = totalDirectoSum + totalDirectoInst;
    const aFactor = toDecimalFactor(prop.aPct, 0);
    const iFactor = toDecimalFactor(prop.iPct, 0);
    const uFactor = toDecimalFactor(prop.uPct, 0);
    const ivaUtilFactor = toDecimalFactor(prop.ivaUtilPct, 0.19);
    const ivaSumFactor = toDecimalFactor(prop.ivaSumPct, 0.19);
    const ivaPlenoFactor = toDecimalFactor(prop.ivaPlenoPct, 0);

    const baseAiu = isSumInstProp ? totalDirectoInst : totalDirectoSum;
    const valorA = baseAiu * aFactor;
    const valorI = baseAiu * iFactor;
    const valorU = baseAiu * uFactor;
    const valorIvaUtil = valorU * ivaUtilFactor;
    const valorIvaSum = isSumInstProp ? totalDirectoSum * ivaSumFactor : 0;
    const valorIvaPleno = isSumInstProp ? 0 : totalDirectoSum * ivaPlenoFactor;

    const totalParcialSum = isSumInstProp ? totalDirectoSum + valorIvaSum : 0;
    const totalParcialInst = isSumInstProp ? totalDirectoInst + valorA + valorI + valorU + valorIvaUtil : 0;
    const totalOferta = isSumInstProp
      ? totalParcialSum + totalParcialInst
      : totalDirectoSum + valorA + valorI + valorU + valorIvaUtil + valorIvaPleno;

    if (totalOferta > 0 && totalOferta < minOferta) {
      minOferta = totalOferta;
      mejorProponenteId = prop.id;
    }

    return {
      id: prop.id,
      nombre: prop.nombre || 'Sin Nombre',
      nit: prop.nit || 'N/A',
      tipoContrato: prop.tipoContrato || (isSumInstProp ? 'SUM+INST' : 'TODO COSTO'),
      totalDirecto,
      totalDirectoSum,
      totalDirectoInst,
      valorIvaSum,
      totalParcialSum,
      totalParcialInst,
      valorA,
      valorI,
      valorU,
      valorIvaUtil,
      totalOferta,
      cotizadosCount,
      tienePropuestaAdjunta: Boolean(prop.propuestaEconomica)
    };
  });

  return {
    presupuestoTotal,
    proponentesResumen,
    mejorProponenteId
  };
}

/**
 * Genera el PDF / Vista Imprimible del Cuadro Comparativo asignado a Comité (en Stand By)
 * para adjuntar en la notificación a Director de Control, Coordinador de Costos, Director General de Obras y Gerente de Construcción.
 */
export function generateCuadroComparativoPreComiteHtml(
  req: RequerimientoRecord,
  budget: Budget | null
): string {
  const asig = req.cuadroComparativo?.comiteAsignacion;
  const calc = calculateComparativoResumenForComite(req, budget);
  const capitulos = extractLicitacionData(req, budget);
  const proponentes = req.cuadroComparativo?.proponentes || [];

  const isSumInst =
    req.tipoContratacion === 'SUM+INST' ||
    proponentes.some(
      p => p.tipoContrato === 'SUM+INST' || Object.keys(p.cotizacionesInstalacion || {}).length > 0
    );
  const colsPerProp = isSumInst ? 4 : 2;

  const propHeaders = proponentes
    .map(
      (p, i) => `
      <th colspan="${colsPerProp}" style="background:#0f2340;color:#fff;padding:8px;border:1px solid #334155;text-align:center;">
        <div style="font-size:11px;font-weight:900;color:#fbbf24;">PROPONENTE #${i + 1}</div>
        <div style="font-size:12px;font-weight:800;">${p.nombre || 'Sin nombre'}</div>
        <div style="font-size:10px;color:#cbd5e1;">NIT: ${p.nit || 'N/A'} · ${p.tipoContrato}</div>
      </th>`
    )
    .join('');

  const propSubHeaders = proponentes
    .map(() =>
      isSumInst
        ? `
      <th style="background:#451a03;color:#fde68a;padding:6px;border:1px solid #334155;text-align:right;font-size:10px;">Vr. Unit. Sum</th>
      <th style="background:#451a03;color:#fde68a;padding:6px;border:1px solid #334155;text-align:right;font-size:10px;">Vr. Total Sum</th>
      <th style="background:#134e4a;color:#99f6e4;padding:6px;border:1px solid #334155;text-align:right;font-size:10px;">Vr. Unit. Inst</th>
      <th style="background:#134e4a;color:#99f6e4;padding:6px;border:1px solid #334155;text-align:right;font-size:10px;">Vr. Total Inst</th>`
        : `
      <th style="background:#1e293b;color:#e2e8f0;padding:6px;border:1px solid #334155;text-align:right;font-size:10px;">Vr. Unitario</th>
      <th style="background:#1e293b;color:#e2e8f0;padding:6px;border:1px solid #334155;text-align:right;font-size:10px;">Vr. Total</th>`
    )
    .join('');

  let totalPresHtml = 0;
  let totalProyHtml = 0;
  let rowsHtml = '';
  capitulos.forEach(cap => {
    rowsHtml += `
      <tr>
        <td colspan="${5 + proponentes.length * colsPerProp}" style="background:#e2e8f0;font-weight:900;padding:6px 10px;border:1px solid #cbd5e1;color:#0f172a;">
          CAPÍTULO: ${cap.nombre}
        </td>
      </tr>`;
    cap.items.forEach(it => {
      rowsHtml += `
        <tr>
          <td colspan="${5 + proponentes.length * colsPerProp}" style="background:#f8fafc;font-weight:800;padding:5px 14px;border:1px solid #cbd5e1;color:#1e3a8a;">
            ÍTEM: ${it.nombre}
          </td>
        </tr>`;
      it.insumos.forEach((ins, idx) => {
        const key = `${cap.codigo}-${it.codigo}-${(ins.nombre || '').trim().toLowerCase()}-${idx}`;
        const cant = parseNum(ins.solCant) || 0;
        const presVal = parseNum(ins.presVal) || 0;
        const proyVal = parseNum(ins.proyVal) || 0;
        totalPresHtml += presVal;
        totalProyHtml += proyVal;
        const propCols = proponentes
          .map(p => {
            const unit = parseNum(p.cotizaciones?.[key]) || 0;
            const tot = unit * cant;
            if (isSumInst) {
              const unitInst = parseNum(p.cotizacionesInstalacion?.[key]) || 0;
              const totInst = unitInst * cant;
              return `
                <td style="padding:5px 8px;border:1px solid #cbd5e1;text-align:right;font-family:monospace;background:#fffbeb;">${fmtMoney(unit)}</td>
                <td style="padding:5px 8px;border:1px solid #cbd5e1;text-align:right;font-family:monospace;font-weight:700;background:#fffbeb;">${fmtMoney(tot)}</td>
                <td style="padding:5px 8px;border:1px solid #cbd5e1;text-align:right;font-family:monospace;background:#f0fdfa;">${fmtMoney(unitInst)}</td>
                <td style="padding:5px 8px;border:1px solid #cbd5e1;text-align:right;font-family:monospace;font-weight:700;background:#f0fdfa;">${fmtMoney(totInst)}</td>`;
            }
            return `
              <td style="padding:5px 8px;border:1px solid #cbd5e1;text-align:right;font-family:monospace;">${fmtMoney(unit)}</td>
              <td style="padding:5px 8px;border:1px solid #cbd5e1;text-align:right;font-family:monospace;font-weight:700;">${fmtMoney(tot)}</td>`;
          })
          .join('');

        rowsHtml += `
          <tr>
            <td style="padding:5px 8px;border:1px solid #cbd5e1;">${ins.nombre}</td>
            <td style="padding:5px 8px;border:1px solid #cbd5e1;text-align:center;">${ins.um}</td>
            <td style="padding:5px 8px;border:1px solid #cbd5e1;text-align:right;font-family:monospace;">${fmtQty(cant)}</td>
            <td style="padding:5px 8px;border:1px solid #cbd5e1;text-align:right;font-family:monospace;background:#eef2ff;">${fmtMoney(presVal)}</td>
            <td style="padding:5px 8px;border:1px solid #cbd5e1;text-align:right;font-family:monospace;background:#f0f9ff;">${fmtMoney(proyVal)}</td>
            ${propCols}
          </tr>`;
      });
    });
  });

  const totalsDirectoCols = calc.proponentesResumen
    .map(pr =>
      isSumInst
        ? `
      <td colspan="2" style="padding:7px 8px;border:1px solid #334155;text-align:right;font-family:monospace;font-weight:800;background:#fef3c7;">
        Sum: ${fmtMoney(pr.totalDirectoSum)}
      </td>
      <td colspan="2" style="padding:7px 8px;border:1px solid #334155;text-align:right;font-family:monospace;font-weight:800;background:#ccfbf1;">
        Inst: ${fmtMoney(pr.totalDirectoInst)}
      </td>`
        : `
      <td colspan="2" style="padding:7px 8px;border:1px solid #334155;text-align:right;font-family:monospace;font-weight:800;background:#f1f5f9;">
        ${fmtMoney(pr.totalDirecto)}
      </td>`
    )
    .join('');

  const totalsOfertaCols = calc.proponentesResumen
    .map(
      pr => `
      <td colspan="${colsPerProp}" style="padding:8px;border:1px solid #1e293b;text-align:right;font-family:monospace;font-weight:900;font-size:12px;background:#0f2340;color:#fbbf24;">
        ${fmtMoney(pr.totalOferta)}
        ${isSumInst ? `<div style="font-size:9px;font-weight:400;color:#cbd5e1;">Sum c/IVA: ${fmtMoney(pr.totalParcialSum)} + Inst c/AIU: ${fmtMoney(pr.totalParcialInst)}</div>` : ''}
      </td>`
    )
    .join('');

  const fmtSignedMoneyPdf = (val: number): string => {
    const abs = fmtMoney(Math.abs(val));
    if (val > 0.005) return `+${abs}`;
    if (val < -0.005) return `-${abs}`;
    return abs;
  };

  const fmtSignedPctPdf = (val: number): string => {
    const abs = Math.abs(val).toLocaleString('es-CO', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2
    });
    if (val > 0.0001) return `+${abs}%`;
    if (val < -0.0001) return `-${abs}%`;
    return '0,00%';
  };

  const proyDiffPres = totalProyHtml - totalPresHtml;
  const proyPctPres = totalPresHtml > 0 ? (proyDiffPres / totalPresHtml) * 100 : null;

  const diffValorPresCols = calc.proponentesResumen
    .map(pr => {
      if (pr.totalOferta <= 0) {
        return `<td colspan="${colsPerProp}" style="padding:7px 8px;border:1px solid #cbd5e1;text-align:right;font-family:monospace;color:#94a3b8;background:#f8fafc;">Sin cotizar</td>`;
      }
      const diff = pr.totalOferta - totalPresHtml;
      const isOver = diff > 0.01;
      const bg = isOver ? '#fef2f2' : '#ecfdf5';
      const color = isOver ? '#b91c1c' : '#047857';
      const tag = isOver ? 'SOBRECOSTO' : 'AHORRO';
      return `
        <td colspan="${colsPerProp}" style="padding:7px 8px;border:1px solid #cbd5e1;text-align:right;font-family:monospace;font-weight:900;background:${bg};color:${color};">
          ${fmtSignedMoneyPdf(diff)}
          <div style="font-size:8.5px;font-family:'Segoe UI',Arial,sans-serif;font-weight:800;letter-spacing:0.4px;">${tag}</div>
        </td>`;
    })
    .join('');

  const diffPctPresCols = calc.proponentesResumen
    .map(pr => {
      if (pr.totalOferta <= 0 || totalPresHtml <= 0) {
        return `<td colspan="${colsPerProp}" style="padding:7px 8px;border:1px solid #cbd5e1;text-align:right;font-family:monospace;color:#94a3b8;background:#f8fafc;">—</td>`;
      }
      const diff = pr.totalOferta - totalPresHtml;
      const pct = (diff / totalPresHtml) * 100;
      const isOver = diff > 0.01;
      const bg = isOver ? '#fee2e2' : '#d1fae5';
      const color = isOver ? '#991b1b' : '#065f46';
      const tag = isOver ? 'POR ENCIMA DEL PPTO' : 'POR DEBAJO DEL PPTO';
      return `
        <td colspan="${colsPerProp}" style="padding:7px 8px;border:1px solid #cbd5e1;text-align:right;font-family:monospace;font-weight:900;font-size:12px;background:${bg};color:${color};">
          ${fmtSignedPctPdf(pct)}
          <div style="font-size:8.5px;font-family:'Segoe UI',Arial,sans-serif;font-weight:800;letter-spacing:0.3px;">${tag}</div>
        </td>`;
    })
    .join('');

  const diffProyCols = calc.proponentesResumen
    .map(pr => {
      if (pr.totalOferta <= 0 || totalProyHtml <= 0) {
        return `<td colspan="${colsPerProp}" style="padding:6px 8px;border:1px solid #cbd5e1;text-align:right;font-family:monospace;color:#94a3b8;background:#f8fafc;">—</td>`;
      }
      const diff = pr.totalOferta - totalProyHtml;
      const pct = (diff / totalProyHtml) * 100;
      const isOver = diff > 0.01;
      const bg = isOver ? '#fff1f2' : '#f0fdf4';
      const color = isOver ? '#be123c' : '#15803d';
      return `
        <td colspan="${colsPerProp}" style="padding:6px 8px;border:1px solid #cbd5e1;text-align:right;font-family:monospace;font-weight:800;background:${bg};color:${color};">
          ${fmtSignedMoneyPdf(diff)} <span style="font-size:10px;">(${fmtSignedPctPdf(pct)})</span>
        </td>`;
    })
    .join('');

  return `<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="UTF-8" />
  <title>CUADRO COMPARATIVO PARA COMITÉ - ${req.consecutivoCodigo}</title>
  <style>
    @page { size: letter landscape; margin: 10mm; }
    body { font-family: 'Segoe UI', Arial, sans-serif; font-size: 11px; color: #0f172a; margin: 0; padding: 16px; }
    table { width: 100%; border-collapse: collapse; margin-top: 12px; }
  </style>
</head>
<body>
  <div style="display:flex;justify-content:space-between;align-items:flex-start;border-bottom:3px solid #0f2340;padding-bottom:10px;">
    <div>
      <div style="font-size:10px;font-weight:900;color:#1d4ed8;text-transform:uppercase;letter-spacing:1px;">
        AED CONSTRUCTORES · COMITÉ DE CONTRATACIÓN (JUEVES)
      </div>
      <h1 style="margin:4px 0;font-size:18px;color:#0f2340;">
        CUADRO COMPARATIVO EN STAND BY PARA EVALUACIÓN DE COMITÉ
      </h1>
      <div style="font-size:12px;font-weight:700;color:#334155;">
        Frente de Trabajo / Obra: ${req.obraNombre} (${req.obraCodigo}) · Requerimiento: ${req.consecutivoCodigo}
      </div>
    </div>
    <div style="text-align:right;background:#fef3c7;border:1px solid #f59e0b;padding:8px 12px;border-radius:8px;">
      <div style="font-size:10px;font-weight:900;color:#92400e;">ESTADO: EN STAND BY (BLOQUEADO PARA EDICIÓN)</div>
      <div style="font-size:12px;font-weight:900;color:#78350f;">
        Semana ${asig?.semanaNumero || ''} · ${asig?.fechaJuevesTexto || ''}
      </div>
      <div style="font-size:10px;color:#92400e;">Asignado por: ${asig?.asignadoPor || 'Coordinador de Compras'}</div>
    </div>
  </div>

  <div style="margin-top:10px;padding:10px;background:#f8fafc;border:1px solid #cbd5e1;border-radius:8px;">
    <div><strong>Objeto del Contrato:</strong> ${req.objetoContrato || req.nombre}</div>
    ${req.alcance ? `<div style="margin-top:4px;"><strong>Alcance:</strong> ${req.alcance}</div>` : ''}
    <div style="margin-top:4px;"><strong>Presupuesto Oficial del Requerimiento:</strong> <span style="font-family:monospace;font-weight:900;">${fmtMoney(totalPresHtml > 0 ? totalPresHtml : calc.presupuestoTotal)}</span></div>
  </div>

  <table>
    <thead>
      <tr>
        <th rowspan="2" style="background:#0f2340;color:#fff;padding:8px;border:1px solid #334155;text-align:left;">Descripción del Insumo / Actividad</th>
        <th rowspan="2" style="background:#0f2340;color:#fff;padding:8px;border:1px solid #334155;text-align:center;width:45px;">UM</th>
        <th rowspan="2" style="background:#0f2340;color:#fff;padding:8px;border:1px solid #334155;text-align:right;width:75px;">Cant.</th>
        <th rowspan="2" style="background:#1e3a8a;color:#fff;padding:8px;border:1px solid #334155;text-align:right;width:110px;">Presupuesto</th>
        <th rowspan="2" style="background:#0c4a6e;color:#fff;padding:8px;border:1px solid #334155;text-align:right;width:110px;">Proyectado</th>
        ${propHeaders}
      </tr>
      <tr>
        ${propSubHeaders}
      </tr>
    </thead>
    <tbody>
      ${rowsHtml}
      <tr>
        <td colspan="3" style="padding:7px 8px;border:1px solid #334155;text-align:right;font-weight:900;background:#f1f5f9;">SUBTOTAL COSTO DIRECTO</td>
        <td style="padding:7px 8px;border:1px solid #334155;text-align:right;font-family:monospace;font-weight:900;background:#eef2ff;">${fmtMoney(totalPresHtml)}</td>
        <td style="padding:7px 8px;border:1px solid #334155;text-align:right;font-family:monospace;font-weight:900;background:#f0f9ff;">${fmtMoney(totalProyHtml)}</td>
        ${totalsDirectoCols}
      </tr>
      <tr>
        <td colspan="3" style="padding:8px;border:1px solid #1e293b;text-align:right;font-weight:900;background:#0f2340;color:#fff;">VALOR TOTAL OFERTA (INCLUYE AIU / IVA)</td>
        <td style="padding:8px;border:1px solid #1e293b;text-align:right;font-family:monospace;font-weight:900;background:#1e3a8a;color:#fff;">${fmtMoney(totalPresHtml)}</td>
        <td style="padding:8px;border:1px solid #1e293b;text-align:right;font-family:monospace;font-weight:900;background:#0c4a6e;color:#fff;">${fmtMoney(totalProyHtml)}</td>
        ${totalsOfertaCols}
      </tr>
      <tr>
        <td colspan="3" style="padding:7px 8px;border:1px solid #94a3b8;text-align:right;font-weight:900;background:#eef2ff;color:#1e3a8a;">ANÁLISIS DE VALOR VS. PRESUPUESTO (Oferta − Presupuesto)</td>
        <td style="padding:7px 8px;border:1px solid #94a3b8;text-align:center;font-family:monospace;font-weight:800;background:#e0e7ff;color:#1e3a8a;">Base ($0)</td>
        <td style="padding:7px 8px;border:1px solid #94a3b8;text-align:right;font-family:monospace;font-weight:800;background:#f0f9ff;color:${proyDiffPres > 0.01 ? '#b91c1c' : '#047857'};">${fmtSignedMoneyPdf(proyDiffPres)}</td>
        ${diffValorPresCols}
      </tr>
      <tr>
        <td colspan="3" style="padding:7px 8px;border:1px solid #94a3b8;text-align:right;font-weight:900;background:#e0e7ff;color:#1e1b4b;">% DE DESVIACIÓN FRENTE AL PRESUPUESTO</td>
        <td style="padding:7px 8px;border:1px solid #94a3b8;text-align:center;font-family:monospace;font-weight:900;background:#c7d2fe;color:#1e1b4b;">0,00%</td>
        <td style="padding:7px 8px;border:1px solid #94a3b8;text-align:right;font-family:monospace;font-weight:900;background:#e0f2fe;color:${proyDiffPres > 0.01 ? '#991b1b' : '#065f46'};">${proyPctPres !== null ? fmtSignedPctPdf(proyPctPres) : '—'}</td>
        ${diffPctPresCols}
      </tr>
      <tr>
        <td colspan="3" style="padding:6px 8px;border:1px solid #cbd5e1;text-align:right;font-weight:800;background:#f0f9ff;color:#0c4a6e;">DESVIACIÓN VS. PROYECTADO (Valor y %)</td>
        <td style="padding:6px 8px;border:1px solid #cbd5e1;text-align:center;color:#94a3b8;background:#f8fafc;">—</td>
        <td style="padding:6px 8px;border:1px solid #cbd5e1;text-align:center;font-family:monospace;font-weight:800;background:#e0f2fe;color:#0c4a6e;">Base (0,00%)</td>
        ${diffProyCols}
      </tr>
    </tbody>
  </table>

  <div style="margin-top:14px;padding:10px;background:#eff6ff;border:1px solid #bfdbfe;border-radius:8px;font-size:10.5px;">
    <strong>Notificados para revisión previa al Comité:</strong>
    Director de Control (Ana Denise de la Ossa - adelaossa@aed.com.co) ·
    Coordinador de Control / Costos (Álvaro Verjel Ortiz - averjel@aed.com.co) ·
    Director General de Obras (Julio Ribon - jribon@aed.com.co / Emiro Sanchez - esanchez@aed.com.co) ·
    Gerente de Construcción (Alberto Bastidas - abastidas@aed.com.co)
  </div>
</body>
</html>`;
}

/**
 * Imprime/descarga en PDF el Cuadro Comparativo asignado al Comité.
 */
export function printCuadroComparativoPreComitePdf(
  req: RequerimientoRecord,
  budget: Budget | null
): void {
  const html = generateCuadroComparativoPreComiteHtml(req, budget);
  printHtmlContent(html);
}

/**
 * Genera y descarga el borrador de correo (.eml con X-Unsent: 1) para notificación pre-comité
 * con el Cuadro Comparativo real en PDF (incluyendo análisis de desviaciones vs presupuesto/proyectado)
 * y los adjuntos reales disponibles (propuestas y TDR) ya incrustados para abrir en Outlook y enviar.
 */
export function triggerPreComiteEmail(
  req: RequerimientoRecord,
  semana: SemanaJuevesOption,
  budget: Budget | null
): {
  emlFilename: string;
  attachmentsCount: number;
  attachmentNames: string[];
  attachments: EmlAttachment[];
} {
  const calc = calculateComparativoResumenForComite(req, budget);
  const toEmails = DESTINATARIOS_NOTIFICACION_PRE_COMITE.map(d => d.email);
  const ccEmails = COPIA_COMPRAS_COMITE.map(d => d.email);

  const propLines = calc.proponentesResumen
    .map((p, idx) => {
      const diff = p.totalOferta - calc.presupuestoTotal;
      const pct = calc.presupuestoTotal > 0 ? (diff / calc.presupuestoTotal) * 100 : 0;
      const sign = diff > 0 ? '+' : '';
      return `  ${idx + 1}. ${p.nombre} (NIT: ${p.nit}) - Total Oferta: ${fmtMoney(p.totalOferta)} | Desviación vs Ppto: ${sign}${fmtMoney(diff)} (${sign}${pct.toFixed(2)}%)`;
    })
    .join('\n');

  // 1. Generar PDF binario real del Cuadro Comparativo Pre-Comité
  const attachments: EmlAttachment[] = [];
  const pdfBytes = generateCuadroComparativoPdfBytes(req, budget);
  const safeCode = (req.consecutivoCodigo || 'Comparativo').replace(/[^a-zA-Z0-9_-]/g, '_');
  attachments.push({
    filename: `Cuadro_Comparativo_PreComite_${safeCode}_Sem${semana.semanaNumero}.pdf`,
    mimeType: 'application/pdf',
    bytes: pdfBytes
  });

  // 2. Adjuntar propuestas económicas reales guardadas en el comparativo
  (req.cuadroComparativo?.proponentes || []).forEach((prop, idx) => {
    const doc = prop.propuestaEconomica;
    if (doc?.dataUrl && doc.nombre) {
      const att = dataUrlToAttachment(
        `Propuesta_${idx + 1}_${(prop.nombre || 'Proponente').replace(/[^a-zA-Z0-9_-]/g, '_')}_${doc.nombre}`,
        doc.dataUrl
      );
      if (att) attachments.push(att);
    }
  });

  // 3. Adjuntar Términos de Referencia oficial (.xlsx) si aplica por especialidad
  const trFile = detectarTerminoReferenciaPorEspecialidad(req);
  if (trFile?.base64) {
    const trAtt = base64ToAttachment(
      trFile.fileName,
      trFile.base64,
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    );
    if (trAtt) attachments.push(trAtt);
  }

  const subject = `[Comité de Contratación - Semana ${semana.semanaNumero}] Cuadro Comparativo ${req.consecutivoCodigo} (${req.obraNombre}) en Stand By para Evaluación`;
  const body = `Estimados integrantes del Comité de Contratación:
- Director de Control: Ana Denise de la Ossa (adelaossa@aed.com.co)
- Coordinador de Control / Costos: Álvaro Verjel Ortiz (averjel@aed.com.co)
- Director General de Obras: Julio Ribon (jribon@aed.com.co) / Emiro Sanchez (esanchez@aed.com.co)
- Gerente de Construcción: Alberto Bastidas (abastidas@aed.com.co)

Se informa que la Coordinación de Compras (Mayra Marmolejo - mmarmolejo@aed.com.co) ha completado y asignado el siguiente Cuadro Comparativo para evaluación en el Comité de Contratación del ${semana.fechaJuevesTexto} (Semana ${semana.semanaNumero}):

• Frente de Trabajo / Obra: ${req.obraNombre} (${req.obraCodigo})
• Código Requerimiento: ${req.consecutivoCodigo}
• Nombre / Objeto del Contrato: ${req.objetoContrato || req.nombre}
• Presupuesto Oficial: ${fmtMoney(calc.presupuestoTotal)}
• Estado actual: EN STAND BY (Bloqueado para edición hasta sesión del Comité)

Proponentes Evaluados y Desviación frente al Presupuesto:
${propLines}

Se adjunta el Cuadro Comparativo oficial en PDF y los soportes correspondientes para su revisión previa y registro de observaciones antes de la sesión del comité del jueves.

Cordialmente,
Mayra Marmolejo
Coordinador de Compras (mmarmolejo@aed.com.co)
Didier Moreno
Gerente de Compras y Contratación (dmoreno@aed.com.co)`;

  const result = downloadEmlWithAttachments(
    `Notificacion_PreComite_${safeCode}_Sem${semana.semanaNumero}.eml`,
    {
      to: toEmails,
      cc: ccEmails,
      subject,
      textBody: body,
      attachments
    }
  );

  return { ...result, attachments };
}

export interface FilaResumenComite {
  reqId: string;
  consecutivoCodigo: string;
  frenteTrabajoCodigo: string;
  frenteTrabajoNombre: string;
  objetoContrato: string;
  presupuesto: number;
  decision: 'pendiente' | 'adjudicado' | 'no_adjudicado';
  proponenteAdjudicadoNombre: string;
  valorAdjudicado: number;
  tieneSobrecosto: boolean;
  diferenciaValor: number; // positivo = sobrecosto, negativo = ahorro
  observaciones: string;
  esHistorialDesbloqueado?: boolean;
}

/**
 * Construye el listado consolidado de filas del Comité para una semana dada,
 * incluyendo tanto los requerimientos actualmente asignados a esa semana como los que fueron
 * evaluados como "No Adjudicados" en esa semana y luego desbloqueados/reprogramados.
 */
export function buildFilasResumenComiteSemana(
  requerimientos: RequerimientoRecord[],
  semanaKey: string,
  budget: Budget | null
): FilaResumenComite[] {
  const filas: FilaResumenComite[] = [];
  const addedReqIds = new Set<string>();

  requerimientos.forEach(req => {
    const asig = req.cuadroComparativo?.comiteAsignacion;
    if (asig && asig.semanaKey === semanaKey) {
      const calc = calculateComparativoResumenForComite(req, budget);
      const pres = asig.presupuestoBase ?? calc.presupuestoTotal;
      const decision = asig.decisionComite || (asig.estado === 'adjudicado' ? 'adjudicado' : asig.estado === 'no_adjudicado' ? 'no_adjudicado' : 'pendiente');
      const valAdj = decision === 'adjudicado' ? (asig.valorAdjudicado || 0) : 0;
      const diff = decision === 'adjudicado' ? valAdj - pres : 0;
      const sobrecosto = decision === 'adjudicado' && diff > 0.01;

      filas.push({
        reqId: req.id,
        consecutivoCodigo: req.consecutivoCodigo,
        frenteTrabajoCodigo: req.obraCodigo,
        frenteTrabajoNombre: `${req.macroProyecto ? req.macroProyecto + ' - ' : ''}${req.obraNombre} (${req.obraCodigo})`,
        objetoContrato: req.objetoContrato || req.nombre,
        presupuesto: pres,
        decision,
        proponenteAdjudicadoNombre: decision === 'adjudicado' ? (asig.proponenteAdjudicadoNombre || 'Adjudicado') : decision === 'no_adjudicado' ? 'NO ADJUDICADO' : 'Pendiente decisión',
        valorAdjudicado: valAdj,
        tieneSobrecosto: sobrecosto,
        diferenciaValor: diff,
        observaciones: asig.observacionDecision || ''
      });
      addedReqIds.add(req.id);
    }

    // Revisar también historial si fue evaluado en esta semana y luego reprogramado a otra
    const histList = req.cuadroComparativo?.comiteHistorial || [];
    histList.forEach(h => {
      if (h.semanaKey === semanaKey && !addedReqIds.has(req.id)) {
        filas.push({
          reqId: req.id,
          consecutivoCodigo: req.consecutivoCodigo,
          frenteTrabajoCodigo: req.obraCodigo,
          frenteTrabajoNombre: `${req.macroProyecto ? req.macroProyecto + ' - ' : ''}${req.obraNombre} (${req.obraCodigo})`,
          objetoContrato: req.objetoContrato || req.nombre,
          presupuesto: h.presupuestoBase,
          decision: h.decision,
          proponenteAdjudicadoNombre: h.decision === 'adjudicado' ? (h.proponenteAdjudicadoNombre || 'Adjudicado') : 'NO ADJUDICADO (Desbloqueado para ajustes)',
          valorAdjudicado: h.decision === 'adjudicado' ? h.valorAdjudicado : 0,
          tieneSobrecosto: h.tieneSobrecosto,
          diferenciaValor: h.diferenciaValor,
          observaciones: h.observacionDecision,
          esHistorialDesbloqueado: true
        });
      }
    });
  });

  return filas;
}

/**
 * Genera el HTML / PDF del Acta Resumen del Comité de Contratación (Jueves 12:00 m.),
 * separado por cada Frente de Trabajo, con las columnas:
 * - Nombre u Objeto del Contrato
 * - Presupuesto
 * - Valor Adjudicado
 * - Casilla de Sobrecosto (Sí / No)
 * - Observaciones (Justificación de contratación o razón de por qué no se adjudicó)
 * y el bloque de firmas de todos los participantes.
 */
export function generateActaResumenComiteHtml(
  semana: SemanaJuevesOption,
  filas: FilaResumenComite[],
  actaState: ComiteActaSemanaState
): string {
  // Agrupar por Frente de Trabajo
  const grupos = new Map<string, FilaResumenComite[]>();
  filas.forEach(f => {
    const key = f.frenteTrabajoNombre;
    if (!grupos.has(key)) grupos.set(key, []);
    grupos.get(key)!.push(f);
  });

  let frentesHtml = '';
  let granPresupuesto = 0;
  let granAdjudicado = 0;
  let totalAdjudicados = 0;
  let totalNoAdjudicados = 0;

  grupos.forEach((items, frenteNombre) => {
    let subPres = 0;
    let subAdj = 0;

    const rowsHtml = items
      .map(item => {
        subPres += item.presupuesto;
        granPresupuesto += item.presupuesto;
        if (item.decision === 'adjudicado') {
          subAdj += item.valorAdjudicado;
          granAdjudicado += item.valorAdjudicado;
          totalAdjudicados++;
        } else if (item.decision === 'no_adjudicado') {
          totalNoAdjudicados++;
        }

        const estadoBadge =
          item.decision === 'adjudicado'
            ? `<span style="display:inline-block;padding:2px 6px;border-radius:4px;background:#dcfce7;color:#166534;font-weight:800;font-size:10px;">ADJUDICADO · ${item.proponenteAdjudicadoNombre}</span>`
            : item.decision === 'no_adjudicado'
            ? `<span style="display:inline-block;padding:2px 6px;border-radius:4px;background:#fee2e2;color:#991b1b;font-weight:800;font-size:10px;">NO ADJUDICADO (Devuelto a edición)</span>`
            : `<span style="display:inline-block;padding:2px 6px;border-radius:4px;background:#fef3c7;color:#92400e;font-weight:800;font-size:10px;">EN EVALUACIÓN</span>`;

        const sobrecostoCell =
          item.decision !== 'adjudicado'
            ? `<span style="color:#64748b;font-weight:700;">N/A (No Adjudicado)</span>`
            : item.tieneSobrecosto
            ? `<div style="color:#dc2626;font-weight:900;">SÍ (+${fmtMoney(item.diferenciaValor)})</div>`
            : `<div style="color:#15803d;font-weight:900;">NO (${item.diferenciaValor < -0.01 ? 'Ahorro ' + fmtMoney(Math.abs(item.diferenciaValor)) : 'Dentro de Ppt'})</div>`;

        return `
          <tr>
            <td style="padding:8px;border:1px solid #cbd5e1;">
              <div style="font-weight:900;color:#0f2340;">${item.consecutivoCodigo} - ${item.objetoContrato}</div>
              <div style="margin-top:3px;">${estadoBadge}</div>
            </td>
            <td style="padding:8px;border:1px solid #cbd5e1;text-align:right;font-family:monospace;font-weight:700;">
              ${fmtMoney(item.presupuesto)}
            </td>
            <td style="padding:8px;border:1px solid #cbd5e1;text-align:right;font-family:monospace;font-weight:800;color:${item.decision === 'adjudicado' ? '#0f2340' : '#991b1b'};">
              ${item.decision === 'adjudicado' ? fmtMoney(item.valorAdjudicado) : 'NO ADJUDICADO ($0.00)'}
            </td>
            <td style="padding:8px;border:1px solid #cbd5e1;text-align:center;">
              ${sobrecostoCell}
            </td>
            <td style="padding:8px;border:1px solid #cbd5e1;font-size:10.5px;color:#1e293b;">
              ${item.observaciones || 'Sin observaciones registradas'}
            </td>
          </tr>`;
      })
      .join('');

    frentesHtml += `
      <div style="margin-top:16px;">
        <div style="background:#0f2340;color:#fff;padding:8px 12px;border-radius:6px 6px 0 0;font-weight:900;font-size:12px;display:flex;justify-content:space-between;">
          <span>FRENTE DE TRABAJO: ${frenteNombre}</span>
          <span>Cuadros vistos: ${items.length} · Subtotal Adjudicado: ${fmtMoney(subAdj)}</span>
        </div>
        <table style="width:100%;border-collapse:collapse;">
          <thead>
            <tr style="background:#f1f5f9;color:#1e293b;font-size:10.5px;">
              <th style="padding:7px 8px;border:1px solid #cbd5e1;text-align:left;width:28%;">Nombre u Objeto del Contrato</th>
              <th style="padding:7px 8px;border:1px solid #cbd5e1;text-align:right;width:14%;">Presupuesto</th>
              <th style="padding:7px 8px;border:1px solid #cbd5e1;text-align:right;width:15%;">Valor Adjudicado</th>
              <th style="padding:7px 8px;border:1px solid #cbd5e1;text-align:center;width:15%;">¿Hay Sobrecosto?</th>
              <th style="padding:7px 8px;border:1px solid #cbd5e1;text-align:left;width:28%;">Observaciones (Justificación / Razón de No Adjudicación)</th>
            </tr>
          </thead>
          <tbody>
            ${rowsHtml}
          </tbody>
          <tfoot>
            <tr style="background:#f8fafc;font-weight:900;">
              <td style="padding:7px 8px;border:1px solid #cbd5e1;text-align:right;">SUBTOTAL FRENTE DE TRABAJO:</td>
              <td style="padding:7px 8px;border:1px solid #cbd5e1;text-align:right;font-family:monospace;">${fmtMoney(subPres)}</td>
              <td style="padding:7px 8px;border:1px solid #cbd5e1;text-align:right;font-family:monospace;color:#0f2340;">${fmtMoney(subAdj)}</td>
              <td colspan="2" style="padding:7px 8px;border:1px solid #cbd5e1;"></td>
            </tr>
          </tfoot>
        </table>
      </div>`;
  });

  const firmasHtml = actaState.firmas
    .map(
      f => `
      <div style="border:1px solid ${f.firmado ? '#16a34a' : '#cbd5e1'};background:${f.firmado ? '#f0fdf4' : '#f8fafc'};border-radius:8px;padding:10px;">
        <div style="font-size:9.5px;font-weight:900;color:#475569;text-transform:uppercase;">${f.orden}. ${f.cargo}</div>
        <div style="font-size:12px;font-weight:900;color:#0f172a;margin-top:2px;">${f.nombre}</div>
        <div style="font-size:10px;color:#2563eb;font-family:monospace;">${f.email}</div>
        <div style="margin-top:8px;padding-top:6px;border-top:1px dashed #cbd5e1;font-size:10px;">
          ${
            f.firmado
              ? `<span style="color:#15803d;font-weight:900;">✓ FIRMADO DIGITALMENTE</span><br/><span style="font-size:9px;color:#475569;">Fecha: ${f.fechaFirma || ''} · Token: ${f.tokenFirma || ''}</span>`
              : `<span style="color:#b45309;font-weight:700;">⏳ Pendiente de firma</span>`
          }
        </div>
      </div>`
    )
    .join('');

  return `<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="UTF-8" />
  <title>ACTA RESUMEN COMITÉ DE CONTRATACIÓN - SEMANA ${semana.semanaNumero}</title>
  <style>
    @page { size: letter landscape; margin: 12mm; }
    body { font-family: 'Segoe UI', Arial, sans-serif; font-size: 11px; color: #0f172a; margin: 0; padding: 16px; }
  </style>
</head>
<body>
  <div style="display:flex;justify-content:space-between;align-items:flex-start;border-bottom:3px solid #0f2340;padding-bottom:10px;">
    <div>
      <div style="font-size:10px;font-weight:900;color:#1d4ed8;text-transform:uppercase;letter-spacing:1px;">
        AED CONSTRUCTORES · ACTA RESUMEN OFICIAL DE COMITÉ DE CONTRATACIÓN (JUEVES 12:00 M.)
      </div>
      <h1 style="margin:4px 0;font-size:18px;color:#0f2340;">
        ACTA RESUMEN DE COMITÉ DE CONTRATACIÓN — SEMANA ${semana.semanaNumero} (${semana.anio})
      </h1>
      <div style="font-size:12px;font-weight:700;color:#334155;">
        Fecha de Sesión del Comité: ${semana.fechaJuevesTexto} · Hora de Corte: 12:00 m.
      </div>
    </div>
    <div style="text-align:right;background:#f8fafc;border:1px solid #cbd5e1;padding:8px 12px;border-radius:8px;">
      <div style="font-size:10px;font-weight:800;color:#475569;">RESUMEN DE LA SESIÓN</div>
      <div style="font-size:11px;font-weight:900;color:#0f2340;">
        Total Evaluados: ${filas.length} · Adjudicados: ${totalAdjudicados} · No Adjudicados: ${totalNoAdjudicados}
      </div>
      <div style="font-size:11px;font-weight:900;color:#15803d;">
        Total Adjudicado en Comité: ${fmtMoney(granAdjudicado)}
      </div>
    </div>
  </div>

  ${frentesHtml}

  <div style="margin-top:22px;page-break-inside:avoid;">
    <h3 style="font-size:12px;font-weight:900;color:#0f2340;text-transform:uppercase;margin-bottom:8px;border-bottom:1px solid #cbd5e1;padding-bottom:4px;">
      FIRMAS DE LOS PARTICIPANTES DEL COMITÉ DE CONTRATACIÓN
    </h3>
    <div style="display:grid;grid-template-columns:repeat(3, 1fr);gap:10px;">
      ${firmasHtml}
    </div>
  </div>
</body>
</html>`;
}

export function printActaResumenComitePdf(
  semana: SemanaJuevesOption,
  filas: FilaResumenComite[],
  actaState: ComiteActaSemanaState
): void {
  const html = generateActaResumenComiteHtml(semana, filas, actaState);
  printHtmlContent(html);
}

/**
 * Genera y descarga el borrador de correo (.eml con X-Unsent: 1) del Acta Resumen del Comité (Jueves 12:00 m.)
 * con el PDF real del Acta Resumen y los PDFs de los cuadros comparativos evaluados ya adjuntos para firmas.
 */
export function triggerActaResumenComiteEmail(
  semana: SemanaJuevesOption,
  filas: FilaResumenComite[],
  actaState: ComiteActaSemanaState,
  requerimientosSemana?: RequerimientoRecord[],
  budget?: Budget | null
): {
  emlFilename: string;
  attachmentsCount: number;
  attachmentNames: string[];
  attachments: EmlAttachment[];
} {
  const allEmails = actaState.firmas.map(f => f.email);
  // Incluir también a ambos Directores Generales de Obra si aplica
  if (!allEmails.includes('jribon@aed.com.co')) allEmails.push('jribon@aed.com.co');
  if (!allEmails.includes('esanchez@aed.com.co')) allEmails.push('esanchez@aed.com.co');

  const toList = Array.from(new Set(allEmails));

  // Agrupar texto por frente de trabajo
  const grupos = new Map<string, FilaResumenComite[]>();
  filas.forEach(f => {
    if (!grupos.has(f.frenteTrabajoNombre)) grupos.set(f.frenteTrabajoNombre, []);
    grupos.get(f.frenteTrabajoNombre)!.push(f);
  });

  let detalleFrentes = '';
  grupos.forEach((items, frente) => {
    detalleFrentes += `\n=== FRENTE DE TRABAJO: ${frente} ===\n`;
    items.forEach((it, idx) => {
      const estadoStr =
        it.decision === 'adjudicado'
          ? `ADJUDICADO a ${it.proponenteAdjudicadoNombre} por ${fmtMoney(it.valorAdjudicado)}`
          : it.decision === 'no_adjudicado'
          ? `NO ADJUDICADO (Devuelto a edición para próximo comité)`
          : `PENDIENTE`;
      const sobrecostoStr =
        it.decision !== 'adjudicado'
          ? 'N/A'
          : it.tieneSobrecosto
          ? `SÍ (+${fmtMoney(it.diferenciaValor)})`
          : 'NO';
      detalleFrentes += `${idx + 1}. ${it.consecutivoCodigo} - ${it.objetoContrato}\n   • Presupuesto: ${fmtMoney(it.presupuesto)} | Resultado: ${estadoStr}\n   • ¿Sobrecosto?: ${sobrecostoStr}\n   • Observaciones: ${it.observaciones || 'N/A'}\n`;
    });
  });

  // 1. PDF binario real del Acta Resumen del Comité
  const attachments: EmlAttachment[] = [];
  const actaPdfBytes = generateActaResumenComitePdfBytes(semana, filas, actaState);
  attachments.push({
    filename: `Acta_Resumen_Comite_Semana_${semana.semanaNumero}_${semana.fechaJueves}.pdf`,
    mimeType: 'application/pdf',
    bytes: actaPdfBytes
  });

  // 2. PDF binario real de cada Cuadro Comparativo evaluado en la semana
  (requerimientosSemana || []).forEach(req => {
    const safeCode = (req.consecutivoCodigo || req.id).replace(/[^a-zA-Z0-9_-]/g, '_');
    const compPdf = generateCuadroComparativoPdfBytes(req, budget || null);
    attachments.push({
      filename: `Cuadro_Comparativo_${safeCode}_Sem${semana.semanaNumero}.pdf`,
      mimeType: 'application/pdf',
      bytes: compPdf
    });
  });

  const subject = `[Acta Resumen Comité de Contratación - Semana ${semana.semanaNumero}] Resultados y Solicitud de Firmas (${semana.fechaJuevesTexto} - 12:00 m.)`;
  const body = `Estimados participantes del Comité de Contratación:
- Coordinador de Compras: Mayra Marmolejo (mmarmolejo@aed.com.co)
- Gerente de Compras y Contratación: Didier Moreno (dmoreno@aed.com.co)
- Coordinador de Control / Costos: Álvaro Verjel Ortiz (averjel@aed.com.co)
- Director de Control: Ana Denise de la Ossa (adelaossa@aed.com.co)
- Director General de Obras: Julio Ribon (jribon@aed.com.co) / Emiro Sanchez (esanchez@aed.com.co)
- Gerente de Construcción: Alberto Bastidas (abastidas@aed.com.co)

Al cierre del Comité de Contratación del ${semana.fechaJuevesTexto} (12:00 m. - Semana ${semana.semanaNumero}), se remite el Acta Resumen con todos los cuadros comparativos evaluados (adjudicados y no adjudicados), separados por Frente de Trabajo, para su respectiva firma:
${detalleFrentes}

Nota: Los cuadros comparativos NO ADJUDICADOS han quedado automáticamente desbloqueados del estado Stand By para que la Coordinación de Compras realice los ajustes correspondientes y los reprograme en una próxima semana.

Se adjunta el Acta Resumen Oficial en PDF y los Cuadros Comparativos evaluados en PDF para firma de todos los participantes.

Cordialmente,
Comité de Contratación AED Constructores`;

  const result = downloadEmlWithAttachments(
    `Acta_Resumen_Comite_Semana_${semana.semanaNumero}_${semana.fechaJueves}.eml`,
    {
      to: toList,
      subject,
      textBody: body,
      attachments
    }
  );

  return { ...result, attachments };
}
