import {
  RequerimientoRecord,
  ObraSeleccionada,
  ProponenteData,
  MinutaContractState,
  TipoMinuta,
  MinutaPolizaConfig,
  MinutaChecklistDocument
} from '../types';
import { LicitacionCapitulo } from './licitacionExport';
import { fmtMoney, fmtQty } from './excelParser';
import { MINUTAS_ORIGINALES_BODY } from '../data/minutasOriginalesData';

/**
 * Convierte un número entero en letras en español (formato moneda colombiana PESOS M/CTE)
 */
export function numeroALetrasCOP(valor: number): string {
  const entero = Math.round(Math.abs(valor || 0));
  if (entero === 0) return 'CERO';

  const unidades = [
    '', 'UN', 'DOS', 'TRES', 'CUATRO', 'CINCO', 'SEIS', 'SIETE', 'OCHO', 'NUEVE',
    'DIEZ', 'ONCE', 'DOCE', 'TRECE', 'CATORCE', 'QUINCE', 'DIECISEIS', 'DIECISIETE', 'DIECIOCHO', 'DIECINUEVE',
    'VEINTE', 'VEINTIUN', 'VEINTIDOS', 'VEINTITRES', 'VEINTICUATRO', 'VEINTICINCO', 'VEINTISEIS', 'VEINTISIETE', 'VEINTIOCHO', 'VEINTINUEVE'
  ];
  const decenas = [
    '', 'DIEZ', 'VEINTE', 'TREINTA', 'CUARENTA', 'CINCUENTA', 'SESENTA', 'SETENTA', 'OCHENTA', 'NOVENTA'
  ];
  const centenas = [
    '', 'CIENTO', 'DOSCIENTOS', 'TRESCIENTOS', 'CUATROCIENTOS', 'QUINIENTOS', 'SEISCIENTOS', 'SETECIENTOS', 'OCHOCIENTOS', 'NOVECIENTOS'
  ];

  function convertirMenorMil(n: number): string {
    if (n === 0) return '';
    if (n === 100) return 'CIEN';
    const c = Math.floor(n / 100);
    const resto = n % 100;
    let texto = centenas[c];
    if (resto > 0) {
      if (texto) texto += ' ';
      if (resto < 30) {
        texto += unidades[resto];
      } else {
        const d = Math.floor(resto / 10);
        const u = resto % 10;
        texto += decenas[d];
        if (u > 0) {
          texto += ' Y ' + unidades[u];
        }
      }
    }
    return texto;
  }

  function convertirSeccion(n: number): string {
    if (n === 0) return '';
    if (n < 1000) return convertirMenorMil(n);
    const miles = Math.floor(n / 1000);
    const resto = n % 1000;
    let textoMiles = '';
    if (miles === 1) {
      textoMiles = 'MIL';
    } else {
      textoMiles = convertirMenorMil(miles) + ' MIL';
    }
    if (resto > 0) {
      return textoMiles + ' ' + convertirMenorMil(resto);
    }
    return textoMiles;
  }

  const milesMillones = Math.floor(entero / 1_000_000_000);
  const millones = Math.floor((entero % 1_000_000_000) / 1_000_000);
  const milesYResto = entero % 1_000_000;

  const partes: string[] = [];

  if (milesMillones > 0) {
    if (milesMillones === 1) {
      partes.push('MIL');
    } else {
      partes.push(convertirMenorMil(milesMillones) + ' MIL');
    }
  }

  if (millones > 0) {
    if (millones === 1 && milesMillones === 0) {
      partes.push('UN MILLÓN');
    } else {
      partes.push(convertirSeccion(millones) + ' MILLONES');
    }
  } else if (milesMillones > 0) {
    partes.push('MILLONES');
  }

  if (milesYResto > 0) {
    partes.push(convertirSeccion(milesYResto));
  }

  return partes.join(' ').trim();
}

export function porcentajeALetras(pctEntero: number): string {
  const n = Math.round(pctEntero);
  const letras = numeroALetrasCOP(n);
  const pad = n < 10 ? `0${n}` : `${n}`;
  return `${letras} POR CIENTO (${pad}%)`;
}

export const MINUTA_TEMPLATE_LABELS: Record<TipoMinuta, {
  nombreArchivo: string;
  tituloContrato: string;
  descripcionCorta: string;
}> = {
  INSTALACION: {
    nombreArchivo: 'BVTO CONTRATO  DE INSTALACION - .docx',
    tituloContrato: 'CONTRATO DE INSTALACION, ENTRE PROMOTORA BARLOVENTO DEL MAR SAS Y',
    descripcionCorta: '1. Contrato de Instalación (Mano de Obra / AIU)'
  },
  OBRA_CIVIL: {
    nombreArchivo: 'BVTO CONTRATO DE OBRA CIVIL A TODO COSTO - .docx',
    tituloContrato: 'CONTRATO DE OBRA CIVIL A TODO COSTO ENTRE PROMOTORA BARLOVENTO DEL MAR S.A.S. Y',
    descripcionCorta: '2. Contrato de Obra Civil a Todo Costo (AIU)'
  },
  SUMINISTRO: {
    nombreArchivo: 'BVTO CONTRATO DE SUMINISTRO - .docx',
    tituloContrato: 'CONTRATO DE SUMINISTRO ENTRE PROMOTORA BARLOVENTO DEL MAR S.A.S. Y',
    descripcionCorta: '3. Contrato de Suministro (IVA Incluido)'
  },
  SUMINISTRO_INSTALACION: {
    nombreArchivo: 'BVTO CONTRATO DE SUMINISTRO E INSTALACION - .docx',
    tituloContrato: 'CONTRATO DE SUMINISTRO E INSTALACION ENTRE PROMOTORA BARLOVENTO DEL MAR S.A.S. Y',
    descripcionCorta: '4. Contrato de Suministro e Instalación (AIU)'
  }
};

export function getDefaultPolizasForTipo(tipo: TipoMinuta): MinutaPolizaConfig[] {
  if (tipo === 'INSTALACION') {
    return [
      {
        id: 'pol-1',
        nombre: '1). DE CUMPLIMIENTO',
        porcentajeTexto: 'TREINTA POR CIENTO (30%)',
        porcentajeNum: 30,
        vigenciaTexto: 'vigente por el término de este y TRES (03) MESES más.',
        activa: true
      },
      {
        id: 'pol-2',
        nombre: '2). DE SALARIOS Y PRESTACIONES SOCIALES',
        porcentajeTexto: 'DIEZ POR CIENTO (10%)',
        porcentajeNum: 10,
        vigenciaTexto: 'con una vigencia igual a la del contrato y TRES (3) AÑOS más.',
        activa: true
      },
      {
        id: 'pol-3',
        nombre: '3). DE CALIDAD DEL SERVICIO',
        porcentajeTexto: 'TREINTA POR CIENTO (30%)',
        porcentajeNum: 30,
        vigenciaTexto: 'vigente desde la fecha de suscripción del Acta de recibo a satisfacción por parte de EL CONTRATANTE y UN (1) AÑO más.',
        activa: true
      },
      {
        id: 'pol-4',
        nombre: '4). DE RESPONSABILIDAD CIVIL EXTRACONTRACTUAL',
        porcentajeTexto: 'TREINTA POR CIENTO (30%)',
        porcentajeNum: 30,
        vigenciaTexto: 'con una vigencia igual a la del contrato y TRES (3) MESES más.',
        activa: true
      },
      {
        id: 'pol-5',
        nombre: '5). EL BUEN MANEJO DEL ANTICIPO',
        porcentajeTexto: 'CIEN POR CIENTO (100%) del valor del anticipo',
        porcentajeNum: 100,
        vigenciaTexto: 'por el término de duración del contrato y hasta por un DOS (02) MESES más.',
        activa: true
      }
    ];
  }

  if (tipo === 'OBRA_CIVIL') {
    return [
      {
        id: 'pol-1',
        nombre: '1). DE CUMPLIMIENTO',
        porcentajeTexto: 'TREINTA POR CIENTO (30%)',
        porcentajeNum: 30,
        vigenciaTexto: 'vigente por el término de este y TRES (03) MESES más.',
        activa: true
      },
      {
        id: 'pol-2',
        nombre: '2). DE SALARIOS Y PRESTACIONES SOCIALES',
        porcentajeTexto: 'DIEZ POR CIENTO (10%)',
        porcentajeNum: 10,
        vigenciaTexto: 'con una vigencia igual a la del contrato y TRES (3) AÑOS más.',
        activa: true
      },
      {
        id: 'pol-3',
        nombre: '3). DE CALIDAD DEL SERVICIO',
        porcentajeTexto: 'TREINTA POR CIENTO (30%)',
        porcentajeNum: 30,
        vigenciaTexto: 'vigente desde la fecha de suscripción del Acta de recibo a satisfacción por parte de EL CONTRATANTE y UN (1) AÑO más.',
        activa: true
      },
      {
        id: 'pol-4',
        nombre: '4). DE RESPONSABILIDAD CIVIL EXTRACONTRACTUAL',
        porcentajeTexto: 'TREINTA POR CIENTO (30%)',
        porcentajeNum: 30,
        vigenciaTexto: 'con una vigencia igual a la del contrato y TRES (3) MESES más.',
        activa: true
      },
      {
        id: 'pol-5',
        nombre: '5). DE ESTABILIDAD DE LA OBRA',
        porcentajeTexto: 'TREINTA POR CIENTO (30%)',
        porcentajeNum: 30,
        vigenciaTexto: 'vigente desde la fecha de suscripción del Acta de recibo a satisfacción por parte de EL CONTRATANTE y TRES (3) AÑOS más.',
        activa: true
      },
      {
        id: 'pol-6',
        nombre: '6). EL BUEN MANEJO DEL ANTICIPO',
        porcentajeTexto: 'CIEN POR CIENTO (100%) del valor del anticipo',
        porcentajeNum: 100,
        vigenciaTexto: 'por el término de duración del contrato y hasta por un DOS (02) MESES más.',
        activa: true
      }
    ];
  }

  if (tipo === 'SUMINISTRO') {
    return [
      {
        id: 'pol-1',
        nombre: '1). DE CUMPLIMIENTO',
        porcentajeTexto: 'TREINTA POR CIENTO (30%)',
        porcentajeNum: 30,
        vigenciaTexto: 'vigente por el término de este y TRES (03) MESES más.',
        activa: true
      },
      {
        id: 'pol-2',
        nombre: '2). DE CALIDAD DE LOS BIENES',
        porcentajeTexto: 'TREINTA POR CIENTO (30%)',
        porcentajeNum: 30,
        vigenciaTexto: 'vigente desde la fecha de suscripción del Acta de recibo a satisfacción por parte de EL CONTRATANTE y UN (01) AÑO más.',
        activa: true
      },
      {
        id: 'pol-3',
        nombre: '3). EL BUEN MANEJO DEL ANTICIPO',
        porcentajeTexto: 'CIEN POR CIENTO (100%) del valor del anticipo',
        porcentajeNum: 100,
        vigenciaTexto: 'por el término de duración del contrato y hasta por DOS (2) MESES más.',
        activa: true
      }
    ];
  }

  // SUMINISTRO_INSTALACION
  return [
    {
      id: 'pol-1',
      nombre: '1). DE CUMPLIMIENTO',
      porcentajeTexto: 'TREINTA POR CIENTO (30%)',
      porcentajeNum: 30,
      vigenciaTexto: 'vigente por el término de este y TRES (03) MESES más.',
      activa: true
    },
    {
      id: 'pol-2',
      nombre: '2). DE SALARIOS Y PRESTACIONES SOCIALES',
      porcentajeTexto: 'DIEZ POR CIENTO (10%)',
      porcentajeNum: 10,
      vigenciaTexto: 'con una vigencia igual a la del contrato y TRES (3) AÑOS más.',
      activa: true
    },
    {
      id: 'pol-3',
      nombre: '3). DE CALIDAD DEL SERVICIO',
      porcentajeTexto: 'TREINTA POR CIENTO (30%)',
      porcentajeNum: 30,
      vigenciaTexto: 'vigente desde la fecha de suscripción del Acta de recibo a satisfacción por parte de EL CONTRATANTE y UN (1) AÑO más.',
      activa: true
    },
    {
      id: 'pol-4',
      nombre: '4). DE CALIDAD DE LOS BIENES',
      porcentajeTexto: 'TREINTA POR CIENTO (30%)',
      porcentajeNum: 30,
      vigenciaTexto: 'vigente desde la fecha de suscripción del Acta de recibo a satisfacción por parte de EL CONTRATANTE y UN (1) AÑO más.',
      activa: true
    },
    {
      id: 'pol-5',
      nombre: '5). DE RESPONSABILIDAD CIVIL EXTRACONTRACTUAL',
      porcentajeTexto: 'TREINTA POR CIENTO (30%)',
      porcentajeNum: 30,
      vigenciaTexto: 'con una vigencia igual a la del contrato y TRES (3) MESES más.',
      activa: true
    },
    {
      id: 'pol-6',
      nombre: '6). EL BUEN MANEJO DEL ANTICIPO',
      porcentajeTexto: 'CIEN POR CIENTO (100%) del valor del anticipo',
      porcentajeNum: 100,
      vigenciaTexto: 'por el término de duración del contrato y hasta por un DOS (02) MESES más.',
      activa: true
    }
  ];
}

export function getInitialChecklist(): MinutaChecklistDocument[] {
  return [
    {
      id: 'chk-1',
      key: 'contrato_firmado',
      titulo: '1. Minuta o Contrato Firmado',
      descripcion: 'Documento definitivo del contrato u orden suscrito por las partes (Zoho Sign / Físico).',
      cargado: false
    },
    {
      id: 'chk-2',
      key: 'propuesta_proponente',
      titulo: '2. Propuesta Presentada por el Proponente',
      descripcion: 'Oferta comercial y económica final presentada por el contratista adjudicado (Anexo 1).',
      cargado: false
    },
    {
      id: 'chk-3',
      key: 'polizas_soporte_pago',
      titulo: '3. Pólizas con su Soporte de Pago',
      descripcion: 'Garantías contractuales expedidas (Cumplimiento, Anticipo, Salarios, Calidad, RCE, Estabilidad) con su respectivo recibo de pago.',
      cargado: false
    },
    {
      id: 'chk-4',
      key: 'comparativo_firmado',
      titulo: '4. Copia Firmada del Cuadro Comparativo Aprobado',
      descripcion: 'Cuadro comparativo y Acta de Adjudicación con las 4 firmas de aprobación.',
      cargado: false
    },
    {
      id: 'chk-5',
      key: 'terminos_anexos',
      titulo: '5. Términos de Referencia y Demás Anexos de la Solicitud',
      descripcion: 'Términos de referencia, especificaciones técnicas, planos y anexos adjuntados en la solicitud de requerimiento.',
      cargado: false
    }
  ];
}

export interface ItemContratadoRow {
  capituloCodigo: string;
  capituloNombre: string;
  itemCodigo: string;
  itemNombre: string;
  insumoCodigo: string;
  descripcion: string;
  unidad: string;
  cantidad: number;
  valorUnitario: number;
  valorUnitarioConAiu: number;
  valorTotal: number;
}

export function extractItemsContratadosFromComparativo(
  capitulos: LicitacionCapitulo[],
  proponente: ProponenteData | null
): ItemContratadoRow[] {
  if (!proponente) return [];
  const rows: ItemContratadoRow[] = [];
  const aiuFactor =
    1 +
    (proponente.aPct || 0) +
    (proponente.iPct || 0) +
    (proponente.uPct || 0) +
    (proponente.uPct || 0) * (proponente.ivaUtilPct || 0);

  const isSumInstProp =
    proponente.tipoContrato === 'SUM+INST' ||
    Object.keys(proponente.cotizacionesInstalacion || {}).length > 0;
  const ivaSumPct = proponente.ivaSumPct !== undefined ? proponente.ivaSumPct : 0.19;

  capitulos.forEach(cap => {
    cap.items.forEach(item => {
      item.insumos.forEach((ins, idx) => {
        const key = `${cap.codigo}-${item.codigo}-${ins.nombre.trim().toLowerCase()}-${idx}`;
        const unitSum = proponente.cotizaciones?.[key] || 0;
        const unitInst = isSumInstProp ? (proponente.cotizacionesInstalacion?.[key] || 0) : 0;
        const unit = unitSum + unitInst;
        const cant = ins.solCant || 0;
        const unitConAiu = isSumInstProp
          ? unitSum * (1 + ivaSumPct) + unitInst * aiuFactor
          : unitSum * aiuFactor;
        rows.push({
          capituloCodigo: cap.codigo,
          capituloNombre: cap.nombre,
          itemCodigo: item.codigo,
          itemNombre: item.nombre,
          insumoCodigo: ins.codigo || item.codigo,
          descripcion: ins.nombre,
          unidad: ins.um || 'UND',
          cantidad: cant,
          valorUnitario: unit,
          valorUnitarioConAiu: unitConAiu,
          valorTotal: unit * cant
        });
      });
    });
  });

  return rows;
}

/**
 * Construye el HTML completo de la Minuta (exactamente fiel a las 34 cláusulas de los 4 archivos .docx de public/).
 * Si isPreliminary === true, muestra resaltados en amarillo (#fef08a) todos los campos diligenciados y marca de agua "COPIA PRELIMINAR PARA REVISIÓN".
 * Si isPreliminary === false, genera el documento limpio listo para firma en Zoho Sign.
 */
export function generateMinutaHtmlDocument(
  minuta: MinutaContractState,
  itemsContratados: ItemContratadoRow[],
  isPreliminary: boolean
): string {
  const hl = (text: string) => {
    const val = text && text.trim() !== '' ? text : '___';
    if (isPreliminary) {
      return `<span style="background-color:#fef08a; padding:1px 4px; border-radius:2px; border-bottom:1px dashed #ca8a04; font-weight:700;">${val}</span>`;
    }
    return `<strong>${val}</strong>`;
  };

  const tipoInfo = MINUTA_TEMPLATE_LABELS[minuta.tipoMinuta];
  const isSuministro = minuta.tipoMinuta === 'SUMINISTRO';
  const isObraCivil = minuta.tipoMinuta === 'OBRA_CIVIL';
  const isSumInst = minuta.tipoMinuta === 'SUMINISTRO_INSTALACION';
  const isInstalacion = minuta.tipoMinuta === 'INSTALACION';

  // Tabla de desglose de valor en Cláusula Tercera (según formato exacto de cada minuta)
  let tablaValorHtml = '';
  const hasDualSumInst =
    isSumInst &&
    ((minuta.subtotalInstalacion || 0) > 0 || (minuta.ivaSuministroVal || 0) > 0);
  if (isSuministro) {
    tablaValorHtml = `
      <table class="tbl-resumen" style="width:75%; margin:12px auto;">
        <tr>
          <td style="font-weight:bold; width:50%;">Subtotal</td>
          <td style="width:18%; text-align:center;"></td>
          <td style="width:32%; text-align:right;">${hl(fmtMoney(minuta.subtotalSuministro))}</td>
        </tr>
        <tr>
          <td style="font-weight:bold;">IVA</td>
          <td style="text-align:center;">${hl(`${(minuta.ivaPlenoPct * 100).toFixed(0)}%`)}</td>
          <td style="text-align:right;">${hl(fmtMoney(minuta.ivaPlenoVal))}</td>
        </tr>
        <tr style="background:#f1f5f9; font-weight:bold;">
          <td>TOTAL</td>
          <td colspan="2" style="text-align:right;">${hl(fmtMoney(minuta.valorTotalNumero))}</td>
        </tr>
      </table>
    `;
  } else if (hasDualSumInst) {
    const subSum = minuta.subtotalSuministro || 0;
    const ivaSumPct = minuta.ivaSuministroPct !== undefined ? minuta.ivaSuministroPct : 0.19;
    const ivaSumVal = minuta.ivaSuministroVal !== undefined ? minuta.ivaSuministroVal : subSum * ivaSumPct;
    const totalSum = subSum + ivaSumVal;
    const subInst = minuta.subtotalInstalacion || 0;
    const totalInst =
      subInst +
      (minuta.administracionVal || 0) +
      (minuta.imprevistosVal || 0) +
      (minuta.utilidadVal || 0) +
      (minuta.ivaUtilidadVal || 0);
    tablaValorHtml = `
      <table class="tbl-resumen" style="width:82%; margin:12px auto;">
        <tr style="background:#f8fafc;">
          <td colspan="3" style="font-weight:bold; color:#0f2340;">COMPONENTE 1 — SUMINISTRO</td>
        </tr>
        <tr>
          <td style="font-weight:bold; width:52%;">Subtotal Suministro (Costos Directos)</td>
          <td style="width:18%; text-align:center;"></td>
          <td style="width:30%; text-align:right;">${hl(fmtMoney(subSum))}</td>
        </tr>
        <tr>
          <td style="font-weight:bold;">IVA sobre Suministro</td>
          <td style="text-align:center;">${hl(`${(ivaSumPct * 100).toFixed(0)}%`)}</td>
          <td style="text-align:right;">${hl(fmtMoney(ivaSumVal))}</td>
        </tr>
        <tr style="background:#f1f5f9;">
          <td style="font-weight:bold;">Total Parcial Suministro</td>
          <td colspan="2" style="text-align:right; font-weight:bold;">${hl(fmtMoney(totalSum))}</td>
        </tr>
        <tr style="background:#f8fafc;">
          <td colspan="3" style="font-weight:bold; color:#0f2340;">COMPONENTE 2 — INSTALACIÓN</td>
        </tr>
        <tr>
          <td style="font-weight:bold;">Subtotal Instalación (Costos Directos)</td>
          <td style="text-align:center;"></td>
          <td style="text-align:right;">${hl(fmtMoney(subInst))}</td>
        </tr>
        <tr>
          <td style="font-weight:bold;">Administración</td>
          <td style="text-align:center;">${hl(`${(minuta.administracionPct * 100).toFixed(1)}%`)}</td>
          <td style="text-align:right;">${hl(fmtMoney(minuta.administracionVal))}</td>
        </tr>
        <tr>
          <td style="font-weight:bold;">Imprevistos</td>
          <td style="text-align:center;">${hl(`${(minuta.imprevistosPct * 100).toFixed(1)}%`)}</td>
          <td style="text-align:right;">${hl(fmtMoney(minuta.imprevistosVal))}</td>
        </tr>
        <tr>
          <td style="font-weight:bold;">Utilidades</td>
          <td style="text-align:center;">${hl(`${(minuta.utilidadPct * 100).toFixed(1)}%`)}</td>
          <td style="text-align:right;">${hl(fmtMoney(minuta.utilidadVal))}</td>
        </tr>
        <tr>
          <td style="font-weight:bold;">IVA sobre la utilidad</td>
          <td style="text-align:center;">${hl(`${(minuta.ivaUtilidadPct * 100).toFixed(0)}%`)}</td>
          <td style="text-align:right;">${hl(fmtMoney(minuta.ivaUtilidadVal))}</td>
        </tr>
        <tr style="background:#f1f5f9;">
          <td style="font-weight:bold;">Total Parcial Instalación</td>
          <td colspan="2" style="text-align:right; font-weight:bold;">${hl(fmtMoney(totalInst))}</td>
        </tr>
        <tr style="background:#e2e8f0; font-weight:bold;">
          <td>TOTAL VALOR DEL CONTRATO (SUMINISTRO + INSTALACIÓN)</td>
          <td colspan="2" style="text-align:right;">${hl(fmtMoney(minuta.valorTotalNumero))}</td>
        </tr>
      </table>
    `;
  } else if (isSumInst && minuta.administracionVal === 0 && minuta.imprevistosVal === 0 && minuta.utilidadVal === 0) {
    tablaValorHtml = `
      <table class="tbl-resumen" style="width:75%; margin:12px auto;">
        <tr>
          <td style="font-weight:bold; width:50%;">Costos Directos</td>
          <td style="width:18%; text-align:center;"></td>
          <td style="width:32%; text-align:right;">${hl(fmtMoney(minuta.costoDirecto))}</td>
        </tr>
        <tr>
          <td style="font-weight:bold;">IVA sobre la utilidad</td>
          <td style="text-align:center;">${hl(`${(minuta.ivaUtilidadPct * 100).toFixed(0)}%`)}</td>
          <td style="text-align:right;">${hl(fmtMoney(minuta.ivaUtilidadVal))}</td>
        </tr>
        <tr style="background:#f1f5f9; font-weight:bold;">
          <td>TOTAL</td>
          <td colspan="2" style="text-align:right;">${hl(fmtMoney(minuta.valorTotalNumero))}</td>
        </tr>
      </table>
    `;
  } else {
    tablaValorHtml = `
      <table class="tbl-resumen" style="width:80%; margin:12px auto;">
        <tr>
          <td style="font-weight:bold; width:50%;">Costos Directos</td>
          <td style="width:18%; text-align:center;"></td>
          <td style="width:32%; text-align:right;">${hl(fmtMoney(minuta.costoDirecto))}</td>
        </tr>
        <tr>
          <td style="font-weight:bold;">Administración</td>
          <td style="text-align:center;">${hl(`${(minuta.administracionPct * 100).toFixed(1)}%`)}</td>
          <td style="text-align:right;">${hl(fmtMoney(minuta.administracionVal))}</td>
        </tr>
        <tr>
          <td style="font-weight:bold;">Imprevistos</td>
          <td style="text-align:center;">${hl(`${(minuta.imprevistosPct * 100).toFixed(1)}%`)}</td>
          <td style="text-align:right;">${hl(fmtMoney(minuta.imprevistosVal))}</td>
        </tr>
        <tr>
          <td style="font-weight:bold;">Utilidades</td>
          <td style="text-align:center;">${hl(`${(minuta.utilidadPct * 100).toFixed(1)}%`)}</td>
          <td style="text-align:right;">${hl(fmtMoney(minuta.utilidadVal))}</td>
        </tr>
        <tr>
          <td style="font-weight:bold;">IVA sobre la utilidad</td>
          <td style="text-align:center;">${hl(`${(minuta.ivaUtilidadPct * 100).toFixed(0)}%`)}</td>
          <td style="text-align:right;">${hl(fmtMoney(minuta.ivaUtilidadVal))}</td>
        </tr>
        <tr style="background:#f1f5f9; font-weight:bold;">
          <td>TOTAL</td>
          <td colspan="2" style="text-align:right;">${hl(fmtMoney(minuta.valorTotalNumero))}</td>
        </tr>
      </table>
    `;
  }

  // Lista de Anexos en Cuadro Resumen según el tipo de minuta
  const anexosListHtml = isInstalacion
    ? `
      <div>Anexo 1.- La propuesta presentada a EL CONTRATANTE por EL CONTRATISTA</div>
      <div>Anexo 2.- Cronograma de ejecución</div>
      <div>Anexo 3.- Términos de referencia</div>
      <div>Anexo 4.- Especificaciones y/o fichas técnicas de los suministros y/o equipo</div>
      <div>Anexo 5.- Pólizas</div>
      <div>Anexo 6.- Manual de sostenibilidad</div>
      <div>Anexo 7.- Manual HSE contratistas</div>
      <div>Anexo 9.- Comunicado pago pólizas</div>
      <div>Anexo 10.- Comunicado Contratistas PMRC</div>
      <div>Anexo 11.- Manual Facturación Proveedores y Contratistas</div>
    `
    : `
      <div>Anexo 1.- La propuesta presentada a EL CONTRATANTE por EL CONTRATISTA</div>
      <div>Anexo 2.- Cronograma de ejecución</div>
      <div>Anexo 3.- Términos de referencia</div>
      <div>Anexo 4.- Pólizas</div>
      <div>Anexo 5.- Manual de sostenibilidad</div>
      <div>Anexo 6.- Manual HSE contratistas</div>
      <div>Anexo 7.- Especificaciones y/o fichas técnicas de los suministros y/o equipo</div>
      <div>Anexo 8.- Comunicado pago pólizas</div>
      <div>Anexo 9.- Comunicado Contratistas PMRC</div>
      <div>Anexo 10.- Manual Facturación Proveedores y Contratistas</div>
    `;

  // Tabla de Pólizas en Cláusula Séptima
  const polizasRowsHtml = minuta.polizas
    .filter(p => p.activa)
    .map(
      p => `
      <tr>
        <td style="padding:8px 10px; text-align:justify;">
          <strong>${p.nombre}:</strong> Garantía por cuantía equivalente al ${hl(p.porcentajeTexto)} del valor del contrato, ${hl(p.vigenciaTexto)}
        </td>
      </tr>
    `
    )
    .join('');

  // Tabla de Anexo 1 (Cantidades y Precios Unitarios del Comparativo)
  const itemsRowsHtml =
    itemsContratados.length > 0
      ? itemsContratados
          .map(
            (it, idx) => `
          <tr>
            <td style="text-align:center;">${idx + 1}</td>
            <td>${it.capituloCodigo} - ${it.capituloNombre}</td>
            <td>${it.itemCodigo} - ${it.itemNombre}</td>
            <td><strong>${it.descripcion}</strong></td>
            <td style="text-align:center;">${it.unidad}</td>
            <td style="text-align:right;">${fmtQty(it.cantidad)}</td>
            <td style="text-align:right;">${hl(fmtMoney(it.valorUnitario))}</td>
            <td style="text-align:right; font-weight:bold;">${hl(fmtMoney(it.valorTotal))}</td>
          </tr>
        `
          )
          .join('')
      : `
        <tr>
          <td colspan="8" style="text-align:center; padding:12px; color:#64748b;">
            Sin ítems cotizados registrados en el cuadro comparativo.
          </td>
        </tr>
      `;

  const escapeHtml = (s: string) =>
    s
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');

  const tablaCuadroResumenHtml = `
  <table class="tbl-resumen">
    <tr>
      <td style="width:28%; font-weight:bold; background:#f8fafc;">NUMERO DE CONTRATO</td>
      <td style="width:72%;">BVTO – ${hl(minuta.numeroContrato.replace(/^BVTO\s*[-–]\s*/i, ''))}</td>
    </tr>
    <tr>
      <td style="font-weight:bold; background:#f8fafc;">CONTRATANTE</td>
      <td>
        <div><strong>JUAN PABLO GARCIA ABONDANO</strong></div>
        <div>Mayor de edad, vecino de Cartagena</div>
        <div>Identificado con la cédula de ciudadanía No. 9.104.836</div>
        <div>En su condición de Gerente y en representación legal de la Sociedad</div>
        <div><strong>PROMOTORA BARLOVENTO DEL MAR SAS</strong></div>
        <div>NIT No. 901.307.871-6</div>
        <div>Con domicilio principal en la ciudad de Cartagena</div>
        <div>Registrada en la Cámara de Comercio de esta ciudad</div>
      </td>
    </tr>
    <tr>
      <td style="font-weight:bold; background:#f8fafc;">CONTRATISTA</td>
      <td>
        <div>${hl(minuta.representanteLegalNombre)}</div>
        <div>Mayor de edad</div>
        <div>Identificado con la cédula de ciudadanía No. ${hl(minuta.representanteLegalCedula)}</div>
        <div>En su condición de Gerente y en representación legal de la Sociedad</div>
        <div>${hl(minuta.contratistaSociedad)},</div>
        <div>NIT No. ${hl(minuta.contratistaNit)}</div>
      </td>
    </tr>
    <tr>
      <td style="font-weight:bold; background:#f8fafc;">FECHA INICIO</td>
      <td>${hl(minuta.fechaInicio)}</td>
    </tr>
    <tr>
      <td style="font-weight:bold; background:#f8fafc;">FECHA FINAL</td>
      <td>
        ${hl(minuta.fechaFinal)}
        ${
          minuta.fechaFinEjecucionItems
            ? `<div style="font-size:8.5pt; color:#475569; margin-top:2px;">(Incluye 45 días calendario de liquidación contados desde la última fecha de ejecución de ítems: ${minuta.fechaFinEjecucionItems})</div>`
            : ''
        }
      </td>
    </tr>
    <tr>
      <td style="font-weight:bold; background:#f8fafc;">VALOR DEL CONTRATO</td>
      <td>${hl(fmtMoney(minuta.valorTotalNumero))}</td>
    </tr>
    <tr>
      <td style="font-weight:bold; background:#f8fafc;">ANEXOS</td>
      <td>${anexosListHtml}</td>
    </tr>
  </table>`;

  const tablaFormaPagoHtml = `
  <table class="tbl-resumen">
    <tr>
      <td style="width:28%; font-weight:bold; background:#f8fafc;">ANTICIPO</td>
      <td>${hl(minuta.anticipoPorcentajeLetras)}, del valor del contrato a la firma del acta de inicio y previa radicación de la cuenta de cobro y demás documentación necesaria para el efecto.</td>
    </tr>
    <tr>
      <td style="font-weight:bold; background:#f8fafc;">CORTES DE OBRA</td>
      <td>${hl(minuta.cortesPorcentajeLetras)} Actas parciales cada ${hl(String(minuta.diasCortesObra))} días de acuerdo con la ejecución de obra y según procedimiento establecido por EL CONTRATANTE. Estas actas deben tener la debida aprobación del ingeniero residente y/o director de obra y la interventoría y deben llegar con su respectiva cuenta de cobro y posterior factura más la copia de los pagos${isSuministro ? '' : ' del FIC y'} de seguridad social de sus empleados. Documento que no venga firmado por el representante de la obra, se entenderá no recibido de manera automática.</td>
    </tr>
    ${
      !isSuministro
        ? `
    <tr>
      <td style="font-weight:bold; background:#f8fafc;">CONDICION ESPECIAL DE PAGO</td>
      <td>Se descontará un porcentaje equivalente al ${hl(porcentajeALetras(minuta.retencionGarantiaPct))} del valor del contrato que será retenido como garantía, independientemente de las retenciones de la ley, para pagar las obras mal ejecutadas y/o defectuosas, averías y/o daños cuya responsabilidad sea imputable al contratista, la devolución de la retención acumulada se efectuará sesenta (60) días luego de la entrega de acta de finalización.</td>
    </tr>`
        : ''
    }
  </table>`;

  const tablaPolizasHtml = `
  <table class="tbl-resumen">
    ${polizasRowsHtml}
  </table>`;

  // Construir el cuerpo íntegro (100% fiel a TODOS los párrafos y las 34 cláusulas del archivo .docx oficial)
  const originalBlocks = MINUTAS_ORIGINALES_BODY[minuta.tipoMinuta] || [];
  const renderedBlocksHtml: string[] = [];

  for (const block of originalBlocks) {
    if (block.kind === 'table') {
      if (block.tableIndex === 1) renderedBlocksHtml.push(tablaCuadroResumenHtml);
      else if (block.tableIndex === 2) renderedBlocksHtml.push(tablaValorHtml);
      else if (block.tableIndex === 3) renderedBlocksHtml.push(tablaFormaPagoHtml);
      else if (block.tableIndex === 4) renderedBlocksHtml.push(tablaPolizasHtml);
      continue;
    }

    const raw = block.text.trim();
    if (!raw) continue;

    // Omitir bloque de firmas plano del .docx y títulos vacíos de anexos finales (se renderizan formateados abajo)
    if (
      /^CONTRATANTE\s+CONTRATISTA$/i.test(raw) ||
      /^JUAN PABLO GARCIA ABONDANO/i.test(raw) ||
      /^PROMOTORA BARLOVENTO DEL MAR/i.test(raw) ||
      /^NIT No\.\s*901\.307\.871/i.test(raw) ||
      /^ANEXO\s+[123]$/i.test(raw)
    ) {
      continue;
    }

    // Título principal del contrato
    if (/^CONTRATO DE /i.test(raw) && raw.includes('PROMOTORA BARLOVENTO')) {
      const htmlTitle = escapeHtml(raw).replace(/XXX/g, hl(minuta.contratistaSociedad));
      renderedBlocksHtml.push(`<div class="doc-title">${htmlTitle}</div>`);
      continue;
    }

    // Encabezados de sección (CUADRO RESUMEN / CLAUSULAS)
    if (/^(CUADRO RESUMEN|CLAUSULAS\.?)$/i.test(raw)) {
      renderedBlocksHtml.push(`<div class="section-header">${escapeHtml(raw)}</div>`);
      continue;
    }

    let htmlP = escapeHtml(raw);

    // 1. CLÁUSULA PRIMERA: OBJETO -> reemplazar “ “ por objetoContrato
    if (/^CLÁUSULA PRIMERA:/i.test(raw)) {
      htmlP = htmlP.replace(/[“"]\s*[“"]/g, `“${hl(minuta.objetoContrato)}”`);
    }

    // 2. PARAGRAFO QUINTO: ALCANCE -> reemplazar “ “ por alcanceContrato
    if (/^PAR[AÁ]GRAFO QUINTO:\s*ALCANCE/i.test(raw)) {
      htmlP = htmlP.replace(/[“"]\s*[“"]/g, `“${hl(minuta.alcanceContrato)}”`);
    }

    // 3. CLÁUSULA TERCERA: VALOR -> reemplazar XXXXXXXXX / ($ XXXXXXXX)
    if (/^CLÁUSULA TERCERA:/i.test(raw)) {
      htmlP = htmlP
        .replace(/X{5,}\s+PESOS\s+M\/CTE/i, `${hl(minuta.valorTotalLetras)} PESOS M/CTE`)
        .replace(/\(\s*\$\s*X{4,}\s*\)/i, `(${hl(fmtMoney(minuta.valorTotalNumero))})`);
    }

    // 4. CLÁUSULA TRIGESIMA TERCERA: DOMICILIO CONTRACTUAL -> reemplazar XXX por dirección + correo/teléfono
    if (/TRIGESIMA TERCERA/i.test(raw)) {
      const domicilioFull = [
        hl(minuta.contratistaDireccion),
        minuta.contratistaEmail ? ` | Correo electrónico: ${hl(minuta.contratistaEmail)}` : '',
        minuta.contratistaTelefono ? ` | Teléfono: ${hl(minuta.contratistaTelefono)}` : ''
      ].join('');
      htmlP = htmlP.replace(/XXX/g, domicilioFull);
    }

    // 5. Dado en Cartagena, el día XX de XX del 2026
    if (/^Dado en Cartagena/i.test(raw)) {
      htmlP = htmlP.replace(
        /el\s+d[ií]a\s+XX\s+de\s+XX\s+del\s+\d{4}/i,
        `el día ${hl(minuta.diaFirma)} de ${hl(minuta.mesFirma)} del ${hl(minuta.anioFirma)}`
      );
    }

    // Resaltar tipográficamente títulos de Cláusulas y Parágrafos
    htmlP = htmlP.replace(
      /^(CL[AÁ]USULA\s+[^:.\n]+[:.])/,
      '<span class="clause-title">$1</span>'
    );
    htmlP = htmlP.replace(
      /(PAR[AÁ]GRAFO\s+[A-ZÁÉÍÓÚÑ]+(?:\s+[A-ZÁÉÍÓÚÑ]+)?\s*[:-])/g,
      '<strong>$1</strong>'
    );

    const alignStyle = block.align === 'center' ? 'text-align:center;' : '';
    renderedBlocksHtml.push(`<p class="clause-p" style="${alignStyle}">${htmlP}</p>`);
  }

  const bodyFullContractHtml = renderedBlocksHtml.join('\n');

  return `<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="UTF-8" />
  <title>${isPreliminary ? '[COPIA PRELIMINAR] ' : '[DEFINITIVO PARA FIRMA] '}Minuta ${minuta.numeroContrato} - ${minuta.contratistaSociedad}</title>
  <style>
    @page {
      size: letter;
      margin: 22mm 20mm 24mm 20mm;
    }
    body {
      font-family: 'Calibri', 'Arial', sans-serif;
      font-size: 10.5pt;
      line-height: 1.48;
      color: #111827;
      margin: 0;
      padding: 24px 36px;
      background: #ffffff;
    }
    .top-banner {
      display: flex;
      align-items: center;
      justify-content: space-between;
      border-bottom: 2px solid #156082;
      padding-bottom: 10px;
      margin-bottom: 18px;
    }
    .badge-mode {
      display: inline-block;
      padding: 5px 12px;
      font-size: 9pt;
      font-weight: 800;
      border-radius: 4px;
      text-transform: uppercase;
      letter-spacing: 0.5px;
    }
    .badge-prelim {
      background: #fef08a;
      color: #854d0e;
      border: 1px solid #eab308;
    }
    .badge-final {
      background: #dcfce7;
      color: #166534;
      border: 1px solid #22c55e;
    }
    .doc-title {
      text-align: center;
      font-size: 12pt;
      font-weight: 800;
      text-transform: uppercase;
      margin: 14px 0 18px 0;
    }
    .section-header {
      text-align: center;
      font-weight: 800;
      font-size: 11pt;
      margin: 16px 0 8px 0;
      text-transform: uppercase;
    }
    table.tbl-resumen {
      width: 100%;
      border-collapse: collapse;
      margin-bottom: 16px;
      font-size: 10pt;
    }
    table.tbl-resumen th, table.tbl-resumen td {
      border: 1px solid #1e293b;
      padding: 7px 10px;
      vertical-align: top;
    }
    table.tbl-resumen th {
      background: #156082;
      color: #ffffff;
      font-weight: 700;
      text-transform: uppercase;
      font-size: 9.5pt;
    }
    .clause-p {
      text-align: justify;
      margin: 10px 0;
    }
    .clause-title {
      font-weight: 800;
      text-transform: uppercase;
    }
    .footer-bar {
      margin-top: 30px;
      background: #156082;
      color: #ffffff;
      padding: 6px 14px;
      font-size: 8.5pt;
      font-weight: 700;
      display: flex;
      justify-content: space-between;
    }
    .watermark {
      position: fixed;
      top: 42%;
      left: 10%;
      transform: rotate(-32deg);
      font-size: 46pt;
      font-weight: 900;
      color: rgba(234, 179, 8, 0.13);
      pointer-events: none;
      z-index: 9999;
      white-space: nowrap;
      user-select: none;
    }
    .no-print-bar {
      background: #0f172a;
      color: white;
      padding: 10px 18px;
      margin: -24px -36px 20px -36px;
      display: flex;
      align-items: center;
      justify-content: space-between;
    }
    .btn-print {
      background: #f59e0b;
      color: #0f172a;
      border: none;
      padding: 8px 16px;
      border-radius: 6px;
      font-weight: 800;
      cursor: pointer;
      font-size: 12px;
    }
    @media print {
      .no-print-bar { display: none !important; }
      body { padding: 0; }
    }
  </style>
</head>
<body>
  <div class="no-print-bar">
    <div>
      <strong>${isPreliminary ? 'VISTA PRELIMINAR COMPLETA DE MINUTA (CAMPOS RESALTADOS PARA REVISIÓN)' : 'DOCUMENTO DEFINITIVO COMPLETO ORGANIZADO PARA FIRMA'}</strong>
      <span style="margin-left:12px; font-size:12px; color:#cbd5e1;">Texto íntegro 34 cláusulas · Formato: ${tipoInfo.nombreArchivo}</span>
    </div>
    <button class="btn-print" onclick="window.print()">Imprimir / Guardar como PDF</button>
  </div>

  ${isPreliminary ? '<div class="watermark">COPIA PRELIMINAR - REVISIÓN</div>' : ''}

  <div class="top-banner">
    <div>
      <div style="font-weight:900; color:#156082; font-size:13pt;">PROMOTORA BARLOVENTO DEL MAR S.A.S.</div>
      <div style="font-size:9pt; color:#475569;">NIT 901.307.871-6 • Proyecto Baia Kristal - Cartagena de Indias</div>
    </div>
    <div>
      <span class="badge-mode ${isPreliminary ? 'badge-prelim' : 'badge-final'}">
        ${isPreliminary ? 'Copia Preliminar (Campos Resaltados)' : 'Documento Definitivo para Firma'}
      </span>
    </div>
  </div>

  ${bodyFullContractHtml}

  <table style="width:100%; margin-top:42px; border-collapse:collapse; page-break-inside:avoid;">
    <tr>
      <td style="width:50%; vertical-align:top; padding-right:20px;">
        <div style="font-weight:800; margin-bottom:36px;">CONTRATANTE</div>
        <div style="border-top:1px solid #1e293b; width:85%; padding-top:8px; font-weight:800;">JUAN PABLO GARCIA ABONDANO</div>
        <div style="font-weight:700;">PROMOTORA BARLOVENTO DEL MAR SAS.</div>
        <div>NIT No. 901.307.871-6</div>
      </td>
      <td style="width:50%; vertical-align:top; padding-left:20px;">
        <div style="font-weight:800; margin-bottom:36px;">CONTRATISTA</div>
        <div style="border-top:1px solid #1e293b; width:85%; padding-top:8px; font-weight:800;">${hl(minuta.representanteLegalNombre)}</div>
        <div style="font-weight:700;">${hl(minuta.contratistaSociedad)}</div>
        <div>NIT No. ${hl(minuta.contratistaNit)}</div>
      </td>
    </tr>
  </table>

  <div style="page-break-before: always;"></div>

  <div class="section-header" style="margin-top:10px;">
    ANEXO 1 — CUADRO DE CANTIDADES Y PRECIOS UNITARIOS PACTADOS (COMPARATIVO APROBADO)
  </div>
  <p style="font-size:9.5pt; color:#475569; text-align:center; margin-top:0;">
    Contrato No. <strong>BVTO – ${minuta.numeroContrato.replace(/^BVTO\s*[-–]\s*/i, '')}</strong> • Contratista: <strong>${minuta.contratistaSociedad}</strong> (NIT ${minuta.contratistaNit})
  </p>

  <table class="tbl-resumen" style="font-size:9pt;">
    <thead>
      <tr>
        <th style="width:5%;">#</th>
        <th style="width:16%;">CAPÍTULO</th>
        <th style="width:18%;">SUBCAPÍTULO / ÍTEM</th>
        <th style="width:27%;">DESCRIPCIÓN DEL INSUMO / ACTIVIDAD</th>
        <th style="width:7%;">UND.</th>
        <th style="width:9%;">CANT.</th>
        <th style="width:9%;">VR. UNITARIO</th>
        <th style="width:9%;">VR. TOTAL</th>
      </tr>
    </thead>
    <tbody>
      ${itemsRowsHtml}
    </tbody>
  </table>

  ${tablaValorHtml}

  <div class="section-header" style="margin-top:24px;">
    ANEXO 2 — CRONOGRAMA DE EJECUCIÓN Y LIQUIDACIÓN DEL CONTRATO
  </div>
  <table class="tbl-resumen" style="width:82%; margin:10px auto;">
    <tr>
      <td style="font-weight:bold; width:48%; background:#f8fafc;">Fecha de Inicio de Ejecución (Primer ítem del requerimiento)</td>
      <td style="text-align:right;">${hl(minuta.fechaInicio)}</td>
    </tr>
    ${
      minuta.fechaFinEjecucionItems
        ? `<tr>
      <td style="font-weight:bold; background:#f8fafc;">Última Fecha de Ejecución de Ítems (Requerimiento)</td>
      <td style="text-align:right;">${hl(minuta.fechaFinEjecucionItems)}</td>
    </tr>
    <tr>
      <td style="font-weight:bold; background:#f8fafc;">Plazo Adicional para Liquidación del Contrato</td>
      <td style="text-align:right;"><strong>+ 45 días calendario</strong></td>
    </tr>`
        : ''
    }
    <tr style="background:#f1f5f9;">
      <td style="font-weight:bold;">Fecha Final Contractual (Incluye Liquidación)</td>
      <td style="text-align:right; font-weight:bold;">${hl(minuta.fechaFinal)}</td>
    </tr>
  </table>

  <div class="footer-bar">
    <span>ANILLO VIAL KM 12-655 TORRE AED-ZONA NORTE</span>
    <span>CARTAGENA DE INDIAS</span>
  </div>
</body>
</html>`;
}

export function openMinutaPreviewWindow(htmlContent: string): void {
  const win = window.open('', '_blank');
  if (!win) {
    alert('Por favor habilita las ventanas emergentes (pop-ups) en tu navegador para visualizar e imprimir la minuta.');
    return;
  }
  win.document.open();
  win.document.write(htmlContent);
  win.document.close();
}

export function downloadMinutaWordDoc(
  minuta: MinutaContractState,
  itemsContratados: ItemContratadoRow[],
  isPreliminary: boolean
): void {
  const html = generateMinutaHtmlDocument(minuta, itemsContratados, isPreliminary);
  const blob = new Blob(['\ufeff', html], {
    type: 'application/msword;charset=utf-8'
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  const prefix = isPreliminary ? 'PRELIMINAR_MINUTA' : 'MINUTA_DEFINITIVA_FIRMA';
  const cleanNum = (minuta.numeroContrato || 'BVTO').replace(/[^a-zA-Z0-9_-]/g, '_');
  const cleanSoc = (minuta.contratistaSociedad || 'CONTRATISTA').replace(/[^a-zA-Z0-9_-]/g, '_');
  a.href = url;
  a.download = `${prefix}_${cleanNum}_${cleanSoc}.doc`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

