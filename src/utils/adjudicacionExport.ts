import { RequerimientoRecord, ObraSeleccionada, ProponenteData, FirmaItem, Budget } from '../types';
import { fmtMoney, fmtQty, getXLSX } from './excelParser';
import { LicitacionCapitulo } from './licitacionExport';
import { createZipBlob, downloadZipFile, ZipInputFile } from './zipWriter';

// Default sequential signers configuration
export const DEFAULT_FIRMAS: FirmaItem[] = [
  {
    orden: 1,
    cargo: 'Gerente de Compras y Contratación',
    nombre: 'Didier Moreno',
    firmado: false
  },
  {
    orden: 2,
    cargo: 'Director de Control de Proyectos',
    nombre: 'Ana Denise de la Ossa',
    firmado: false
  },
  {
    orden: 3,
    cargo: 'Director General de Obras',
    nombre: 'Julio Ribon',
    opcionesNombres: ['Julio Ribon', 'Emiro Sanchez'],
    firmado: false
  },
  {
    orden: 4,
    cargo: 'Gerente de Construcción',
    nombre: 'Alberto Bastidas',
    firmado: false
  }
];

export interface AdjudicacionExportData {
  requerimiento: RequerimientoRecord;
  obra: ObraSeleccionada | null;
  adjudicadoProp: ProponenteData;
  proponentes: ProponenteData[];
  capitulos: LicitacionCapitulo[];
  calculations: {
    propResults: Array<{
      propId: string;
      totalDirecto: number;
      totalOferta: number;
      valorA: number;
      valorI: number;
      valorU: number;
      valorIvaUtil: number;
      insumoPrices: Record<string, { unit: number; unitConAiu: number; total: number }>;
    }>;
    bestPropId: string | null;
  };
  firmas: FirmaItem[];
}

/**
 * Generate formatted HTML for Acta de Adjudicación Oficial with Comparative Matrix and Signatures
 */
export function generateActaAdjudicacionHtml(data: AdjudicacionExportData): string {
  const { requerimiento, obra, adjudicadoProp, proponentes, capitulos, calculations, firmas } = data;
  const obraNombre = obra?.nombreObra || requerimiento.obraNombre;
  const now = new Date().toLocaleDateString('es-CO', { year: 'numeric', month: 'long', day: 'numeric' });
  const time = new Date().toLocaleTimeString('es-CO', { hour: '2-digit', minute: '2-digit' });

  const adjRes = calculations.propResults.find(r => r.propId === adjudicadoProp.id);
  const totalAdj = adjRes?.totalOferta || 0;
  const directoAdj = adjRes?.totalDirecto || 0;

  const allSigned = firmas.length === 4 && firmas.every(f => f.firmado);

  return `<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="UTF-8">
  <title>ACTA DE ADJUDICACIÓN - ${requerimiento.consecutivoCodigo}</title>
  <style>
    @page { size: letter portrait; margin: 12mm 15mm; }
    * { box-sizing: border-box; }
    body { font-family: 'Segoe UI', -apple-system, BlinkMacSystemFont, Roboto, Helvetica, Arial, sans-serif; font-size: 11px; line-height: 1.4; color: #1e293b; margin: 0; padding: 20px; background: #fff; }
    .header-table { width: 100%; border-collapse: collapse; margin-bottom: 15px; border-bottom: 2px solid #002060; padding-bottom: 10px; }
    .logo-text { font-size: 20px; font-weight: 900; color: #002060; letter-spacing: -0.5px; }
    .logo-sub { font-size: 9px; font-weight: 700; color: #64748b; text-transform: uppercase; letter-spacing: 1.5px; }
    .badge { display: inline-block; padding: 3px 8px; border-radius: 4px; font-size: 10px; font-weight: 800; text-transform: uppercase; }
    .badge-blue { background: #e0e7ff; color: #1e1b4b; border: 1px solid #c7d2fe; }
    .badge-green { background: #dcfce7; color: #14532d; border: 1px solid #86efac; }
    h1 { font-size: 16px; font-weight: 900; color: #002060; margin: 4px 0 2px 0; text-transform: uppercase; }
    h2 { font-size: 12px; font-weight: 800; color: #0f172a; margin: 12px 0 6px 0; border-bottom: 1.5px solid #cbd5e1; padding-bottom: 3px; text-transform: uppercase; }
    .meta-grid { display: grid; grid-template-columns: repeat(2, 1fr); gap: 8px; margin-bottom: 12px; font-size: 10.5px; }
    .meta-card { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 6px; padding: 8px 10px; }
    .meta-label { font-size: 9px; font-weight: 800; color: #64748b; text-transform: uppercase; margin-bottom: 2px; }
    .meta-val { font-weight: 700; color: #0f172a; }
    .highlight-card { background: #f0fdf4; border: 2px solid #22c55e; border-radius: 8px; padding: 12px; margin: 12px 0; }
    .table-custom { width: 100%; border-collapse: collapse; font-size: 9.5px; margin: 10px 0; }
    .table-custom th, .table-custom td { border: 1px solid #cbd5e1; padding: 5px 6px; }
    .table-custom th { background: #1e293b; color: #fff; font-weight: 800; text-align: center; }
    .table-custom .prop-col-adj { background: #ecfdf5; border-left: 2px solid #10b981; border-right: 2px solid #10b981; font-weight: 700; }
    .firmas-grid { display: grid; grid-template-columns: repeat(2, 1fr); gap: 12px; margin-top: 20px; page-break-inside: avoid; }
    .firma-box { border: 1.5px dashed #94a3b8; border-radius: 8px; padding: 12px; background: #fafafa; min-height: 110px; position: relative; }
    .firma-box.signed { border: 1.5px solid #10b981; background: #f0fdf4; }
    .stamp { position: absolute; right: 12px; top: 12px; border: 2px solid #059669; color: #059669; border-radius: 6px; padding: 2px 6px; font-size: 8.5px; font-weight: 900; text-transform: uppercase; transform: rotate(-6deg); }
    .footer-note { font-size: 8.5px; color: #64748b; border-top: 1px solid #e2e8f0; padding-top: 8px; margin-top: 20px; text-align: justify; }
    @media print {
      body { padding: 0; }
      .no-print { display: none !important; }
    }
  </style>
</head>
<body>

  <!-- Header -->
  <table class="header-table">
    <tr>
      <td style="width: 60%;">
        <div class="logo-text">AED CONSTRUCTORES S.A.S.</div>
        <div class="logo-sub">DEPARTAMENTO DE COMPRAS Y CONTRATACIÓN</div>
        <h1>ACTA DE ADJUDICACIÓN DE CONTRATO</h1>
        <div style="font-size: 10px; color: #475569; margin-top: 2px;">
          PROCESO DE SELECCIÓN Y CUADRO COMPARATIVO DE OFERTAS
        </div>
      </td>
      <td style="width: 40%; text-align: right; vertical-align: top;">
        <div class="badge badge-blue font-mono" style="font-size: 12px;">${requerimiento.consecutivoCodigo}</div>
        <div style="font-size: 10px; color: #64748b; margin-top: 4px;">Fecha: <strong>${now}</strong></div>
        <div style="font-size: 10px; color: #64748b;">Hora: <strong>${time}</strong></div>
        <div style="margin-top: 6px;">
          ${allSigned 
            ? '<span class="badge badge-green">✓ COMPLETAMENTE FIRMADO</span>' 
            : '<span class="badge badge-blue">EN PROCESO DE FIRMAS (' + firmas.filter(f => f.firmado).length + '/4)</span>'}
        </div>
      </td>
    </tr>
  </table>

  <!-- Contract Context Metadata -->
  <div class="meta-grid">
    <div class="meta-card">
      <div class="meta-label">Proyecto / Obra</div>
      <div class="meta-val">${obraNombre} (${requerimiento.obraCodigo})</div>
    </div>
    <div class="meta-card">
      <div class="meta-label">Solicitante del Requerimiento</div>
      <div class="meta-val">${requerimiento.solicitante}</div>
    </div>
    <div class="meta-card" style="grid-column: span 2;">
      <div class="meta-label">Objeto del Contrato</div>
      <div class="meta-val">${requerimiento.objetoContrato || requerimiento.nombre}</div>
    </div>
    <div class="meta-card" style="grid-column: span 2;">
      <div class="meta-label">Alcance Contractual</div>
      <div class="meta-val">${requerimiento.alcance || 'Según planos, especificaciones técnicas y términos de referencia contractuales vigentes.'}</div>
    </div>
  </div>

  <!-- Adjudication Resolution Box -->
  <div class="highlight-card">
    <div style="display: flex; justify-content: space-between; align-items: center; border-bottom: 1.5px solid #86efac; padding-bottom: 6px; margin-bottom: 8px;">
      <div>
        <span style="font-size: 10px; font-weight: 800; color: #15803d; text-transform: uppercase; letter-spacing: 0.5px;">OFERTA SELECCIONADA Y ADJUDICADA</span>
        <div style="font-size: 15px; font-weight: 900; color: #064e3b; margin-top: 1px;">
          ${adjudicadoProp.nombre}
        </div>
      </div>
      <div style="text-align: right;">
        <span style="font-size: 9px; font-weight: 800; color: #15803d; text-transform: uppercase;">VALOR TOTAL ADJUDICADO (S+I)</span>
        <div style="font-size: 17px; font-weight: 900; color: #047857; font-family: monospace;">
          ${fmtMoney(totalAdj)}
        </div>
      </div>
    </div>

    <div style="display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; font-size: 10px;">
      <div>
        <span style="color: #475569; font-weight: 700;">NIT:</span>
        <strong style="color: #0f172a;">${adjudicadoProp.nit || 'No registrado'}</strong>
      </div>
      <div>
        <span style="color: #475569; font-weight: 700;">Contacto:</span>
        <strong style="color: #0f172a;">${adjudicadoProp.contactoNombre || 'N/A'}</strong>
      </div>
      <div>
        <span style="color: #475569; font-weight: 700;">Correo Notificación:</span>
        <strong style="color: #0f172a;">${adjudicadoProp.emailNotificacion || 'N/A'}</strong>
      </div>
      <div>
        <span style="color: #475569; font-weight: 700;">Modalidad:</span>
        <strong style="color: #0f172a;">${adjudicadoProp.tipoContrato}</strong>
      </div>
      <div>
        <span style="color: #475569; font-weight: 700;">Costo Directo:</span>
        <strong style="color: #0f172a; font-family: monospace;">${fmtMoney(directoAdj)}</strong>
      </div>
      <div>
        <span style="color: #475569; font-weight: 700;">AIU Total:</span>
        <strong style="color: #0f172a;">A: ${(adjudicadoProp.aPct*100).toFixed(0)}% · I: ${(adjudicadoProp.iPct*100).toFixed(0)}% · U: ${(adjudicadoProp.uPct*100).toFixed(0)}%</strong>
      </div>
      <div style="grid-column: span 3; background: #fff; padding: 6px 8px; border-radius: 4px; border: 1px solid #bbf7d0; margin-top: 4px;">
        <span style="color: #15803d; font-weight: 800; text-transform: uppercase; font-size: 9px; display: block;">Forma de Pago Acordada:</span>
        <div style="color: #1e293b; font-weight: 600;">${adjudicadoProp.formaPago || 'Anticipo 30% contra póliza y saldo mediante actas mensuales de avance de obra aprobadas.'}</div>
      </div>
      <div style="grid-column: span 3; background: #fff; padding: 6px 8px; border-radius: 4px; border: 1px solid #bbf7d0;">
        <span style="color: #15803d; font-weight: 800; text-transform: uppercase; font-size: 9px; display: block;">Condiciones Especiales de la Oferta:</span>
        <div style="color: #1e293b; font-weight: 600;">${adjudicadoProp.condicionesEspeciales || 'Precios firmes durante la vigencia del contrato. Cumplimiento estricto de especificaciones técnicas y cronograma de obra.'}</div>
      </div>
    </div>
  </div>

  <!-- Comparative Summary Table -->
  <h2>Resumen Comparativo de Ofertas Recibidas (${proponentes.length} Proponentes)</h2>
  <table class="table-custom">
    <thead>
      <tr>
        <th style="width: 25%; text-align: left;">Criterio / Factor</th>
        ${proponentes.map(p => `
          <th style="${p.id === adjudicadoProp.id ? 'background: #065f46; border: 2px solid #34d399;' : ''}">
            ${p.nombre}
            ${p.id === adjudicadoProp.id ? '<br><span style="color: #a7f3d0; font-size: 8.5px;">★ ADJUDICADO ★</span>' : ''}
          </th>
        `).join('')}
      </tr>
    </thead>
    <tbody>
      <tr>
        <td><strong>NIT</strong></td>
        ${proponentes.map(p => `
          <td style="text-align: center; font-family: monospace; ${p.id === adjudicadoProp.id ? 'background: #ecfdf5; font-weight: bold;' : ''}">
            ${p.nit || 'S/N'}
          </td>
        `).join('')}
      </tr>
      <tr>
        <td><strong>Tipo de Contrato</strong></td>
        ${proponentes.map(p => `
          <td style="text-align: center; ${p.id === adjudicadoProp.id ? 'background: #ecfdf5; font-weight: bold;' : ''}">
            ${p.tipoContrato}
          </td>
        `).join('')}
      </tr>
      <tr>
        <td><strong>Costo Directo Cotizado</strong></td>
        ${proponentes.map(p => {
          const res = calculations.propResults.find(r => r.propId === p.id);
          return `
            <td style="text-align: right; font-family: monospace; ${p.id === adjudicadoProp.id ? 'background: #ecfdf5; font-weight: bold;' : ''}">
              ${fmtMoney(res?.totalDirecto || 0)}
            </td>
          `;
        }).join('')}
      </tr>
      <tr>
        <td><strong>Factor AIU (A + I + U + IVA)</strong></td>
        ${proponentes.map(p => `
          <td style="text-align: center; ${p.id === adjudicadoProp.id ? 'background: #ecfdf5; font-weight: bold;' : ''}">
            ${((p.aPct + p.iPct + p.uPct + (p.uPct * p.ivaUtilPct)) * 100).toFixed(2)}%
          </td>
        `).join('')}
      </tr>
      <tr style="background: #f8fafc; font-size: 10.5px;">
        <td><strong style="color: #002060;">VALOR TOTAL OFERTA (S+I)</strong></td>
        ${proponentes.map(p => {
          const res = calculations.propResults.find(r => r.propId === p.id);
          const isAdj = p.id === adjudicadoProp.id;
          return `
            <td style="text-align: right; font-family: monospace; font-weight: 900; ${isAdj ? 'background: #d1fae5; color: #065f46; font-size: 11px;' : 'color: #1e293b;'}">
              ${fmtMoney(res?.totalOferta || 0)}
            </td>
          `;
        }).join('')}
      </tr>
      <tr>
        <td><strong>Forma de Pago Propuesta</strong></td>
        ${proponentes.map(p => `
          <td style="font-size: 8.5px; ${p.id === adjudicadoProp.id ? 'background: #ecfdf5; font-weight: 600;' : ''}">
            ${p.formaPago || 'Sin especificar'}
          </td>
        `).join('')}
      </tr>
      <tr>
        <td><strong>Condiciones Especiales</strong></td>
        ${proponentes.map(p => `
          <td style="font-size: 8.5px; ${p.id === adjudicadoProp.id ? 'background: #ecfdf5; font-weight: 600;' : ''}">
            ${p.condicionesEspeciales || 'Sin condiciones adicionales'}
          </td>
        `).join('')}
      </tr>
      <tr>
        <td><strong>Propuesta Económica Oficial</strong></td>
        ${proponentes.map(p => `
          <td style="text-align: center; ${p.id === adjudicadoProp.id ? 'background: #ecfdf5;' : ''}">
            ${p.propuestaEconomica ? '✓ Cargada (' + p.propuestaEconomica.nombre + ')' : '<span style="color: #dc2626;">Falta doc</span>'}
          </td>
        `).join('')}
      </tr>
    </tbody>
  </table>

  <!-- Signatures Section -->
  <h2>Flujo de Firmas y Aprobaciones Consecutivas</h2>
  <div class="firmas-grid">
    ${firmas.map((f, i) => `
      <div class="firma-box ${f.firmado ? 'signed' : ''}">
        ${f.firmado ? '<div class="stamp">✓ AUTORIZADO</div>' : ''}
        <div style="font-size: 9px; font-weight: 800; color: #64748b; text-transform: uppercase;">
          Firma ${i + 1} de 4 · ${f.cargo}
        </div>
        <div style="font-size: 12px; font-weight: 900; color: #0f172a; margin-top: 3px;">
          ${f.nombre}
        </div>

        ${f.firmado ? `
          <div style="margin-top: 10px; font-size: 9px; color: #166534; font-family: monospace;">
            <div>Firma Digital Certificada: <strong>${f.tokenFirma || 'AED-SIGN-OK'}</strong></div>
            <div>Fecha: ${f.fechaFirma || now}</div>
          </div>
        ` : `
          <div style="margin-top: 25px; border-top: 1px dashed #cbd5e1; padding-top: 4px; font-size: 9px; color: #94a3b8; font-style: italic;">
            Firma electrónica pendiente de autorización
          </div>
        `}
      </div>
    `).join('')}
  </div>

  <!-- Legal Footer Note -->
  <div class="footer-note">
    <strong>Certificación Institucional:</strong> La presente Acta de Adjudicación formaliza la decisión del Comité de Contratación de AED Constructores S.A.S. Con la culminación consecutiva de las 4 firmas reglamentarias, este documento cobra plena validez jurídica vinculante y se notifica formalmente al Departamento de Contratos (Jacqueline Angelone) con el paquete comprimido de respaldo para la expedición de la minuta contractual respectiva.
  </div>

</body>
</html>`;
}

/**
 * Generate formatted HTML for Solicitud de Contratación with Objeto and Alcance
 */
export function generateSolicitudContratacionHtml(requerimiento: RequerimientoRecord, obra: ObraSeleccionada | null): string {
  const obraNombre = obra?.nombreObra || requerimiento.obraNombre;
  const now = new Date().toLocaleDateString('es-CO', { year: 'numeric', month: 'long', day: 'numeric' });

  return `<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="UTF-8">
  <title>SOLICITUD DE CONTRATACIÓN - ${requerimiento.consecutivoCodigo}</title>
  <style>
    body { font-family: 'Segoe UI', Arial, sans-serif; font-size: 11px; line-height: 1.5; color: #1e293b; padding: 25px; }
    h1 { font-size: 18px; color: #002060; margin: 0 0 10px 0; text-transform: uppercase; font-weight: 900; }
    .box { background: #f8fafc; border: 1px solid #cbd5e1; border-radius: 6px; padding: 12px; margin-bottom: 12px; }
    .label { font-size: 9px; font-weight: bold; color: #64748b; text-transform: uppercase; }
    .val { font-size: 12px; font-weight: 700; color: #0f172a; margin-top: 2px; }
  </style>
</head>
<body>
  <div style="border-bottom: 2px solid #002060; padding-bottom: 8px; margin-bottom: 15px;">
    <h1>SOLICITUD OFICIAL DE CONTRATACIÓN</h1>
    <div>AED CONSTRUCTORES S.A.S. · PROCESO: <strong>${requerimiento.consecutivoCodigo}</strong> · Fecha: ${now}</div>
  </div>

  <div class="box">
    <div class="label">Proyecto / Obra</div>
    <div class="val">${obraNombre} (${requerimiento.obraCodigo}) - Macro: ${requerimiento.macroProyecto}</div>
  </div>

  <div class="box">
    <div class="label">Ingeniero Solicitante</div>
    <div class="val">${requerimiento.solicitante}</div>
  </div>

  <div class="box" style="background: #eff6ff; border-color: #93c5fd;">
    <div class="label" style="color: #1e40af;">1. Objeto del Contrato (Formal y Obligatorio)</div>
    <div class="val" style="color: #1e3a8a; font-size: 13px;">${requerimiento.objetoContrato || requerimiento.nombre}</div>
  </div>

  <div class="box" style="background: #faf5ff; border-color: #d8b4fe;">
    <div class="label" style="color: #6b21a8;">2. Alcance Contractual y Límites Técnicos (Obligatorio)</div>
    <div class="val" style="color: #581c87; font-size: 12px;">${requerimiento.alcance || 'Suministro e instalación según especificaciones y planos contractuales.'}</div>
  </div>

  <div class="box">
    <div class="label">Observaciones y Justificación</div>
    <div>${requerimiento.descripcion || 'Sin observaciones adicionales registradas.'}</div>
  </div>

  <div style="margin-top: 20px; font-size: 10px; color: #64748b; border-top: 1px solid #cbd5e1; padding-top: 8px;">
    Documento oficial emitido y radicado en el Sistema de Gestión de Contratación AED Constructores S.A.S.
  </div>
</body>
</html>`;
}

/**
 * Generate formatted HTML for Términos de Referencia & Condiciones Técnicas
 */
export function generateTerminosReferenciaHtml(requerimiento: RequerimientoRecord, obra: ObraSeleccionada | null): string {
  const obraNombre = obra?.nombreObra || requerimiento.obraNombre;
  const now = new Date().toLocaleDateString('es-CO', { year: 'numeric', month: 'long', day: 'numeric' });

  return `<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="UTF-8">
  <title>TÉRMINOS DE REFERENCIA - ${requerimiento.consecutivoCodigo}</title>
  <style>
    body { font-family: 'Segoe UI', Arial, sans-serif; font-size: 11px; line-height: 1.5; color: #1e293b; padding: 25px; }
    h1 { font-size: 16px; color: #002060; margin: 0 0 10px 0; text-transform: uppercase; font-weight: 900; }
    h2 { font-size: 12px; color: #0f172a; margin: 15px 0 6px 0; border-bottom: 1px solid #cbd5e1; padding-bottom: 3px; text-transform: uppercase; }
    ul { padding-left: 20px; }
    li { margin-bottom: 6px; }
  </style>
</head>
<body>
  <div style="border-bottom: 2px solid #002060; padding-bottom: 8px; margin-bottom: 15px;">
    <h1>TÉRMINOS DE REFERENCIA Y ESPECIFICACIONES TÉCNICAS</h1>
    <div>AED CONSTRUCTORES S.A.S. · LICITACIÓN: <strong>${requerimiento.consecutivoCodigo}</strong> · Proyecto: ${obraNombre}</div>
  </div>

  <h2>1. Objeto y Alcance</h2>
  <p><strong>Objeto:</strong> ${requerimiento.objetoContrato || requerimiento.nombre}</p>
  <p><strong>Alcance:</strong> ${requerimiento.alcance || 'Suministro e instalación requeridos para la ejecución de la obra.'}</p>

  <h2>2. Condiciones Generales de Participación</h2>
  <ul>
    <li>Presentación obligatoria de la propuesta económica firmada por el representante legal.</li>
    <li>Diligenciamiento de la plantilla oficial de precios unitarios en formato Excel (.xlsx).</li>
    <li>Presentación de manuales de producto, fichas técnicas y certificados de calidad de materiales.</li>
    <li>Disponibilidad de personal idóneo, pólizas de cumplimiento, estabilidad de obra y salarios.</li>
  </ul>

  <h2>3. Criterios de Evaluación y Adjudicación</h2>
  <ul>
    <li>Cumplimiento técnico del alcance (Pasa / No Pasa).</li>
    <li>Propuesta económica y costo directo competitivo.</li>
    <li>Condiciones comerciales, forma de pago y garantías extendidas.</li>
  </ul>

  <div style="margin-top: 30px; font-size: 10px; color: #64748b; border-top: 1px solid #cbd5e1; padding-top: 8px;">
    Términos de Referencia Oficiales · AED Constructores S.A.S. · Fecha de Expedición: ${now}
  </div>
</body>
</html>`;
}

/**
 * Generate Excel file buffer for the winning contractor with SheetJS
 */
export async function buildContratistaExcelBuffer(data: AdjudicacionExportData): Promise<Uint8Array> {
  const { requerimiento, obra, adjudicadoProp, capitulos, calculations } = data;
  const XLSX = await getXLSX();
  const wb = XLSX.utils.book_new();

  const ws_data: any[][] = [];
  const obraName = obra?.nombreObra || requerimiento.obraNombre;

  ws_data.push(['AED CONSTRUCTORES S.A.S. - PROPUESTA ECONÓMICA ADJUDICADA']);
  ws_data.push([`PROYECTO: ${obraName}`, '', `CONSECUTIVO: ${requerimiento.consecutivoCodigo}`]);
  ws_data.push([`CONTRATISTA ADJUDICADO: ${adjudicadoProp.nombre}`, '', `NIT: ${adjudicadoProp.nit || 'S/N'}`]);
  ws_data.push([`CONTACTO: ${adjudicadoProp.contactoNombre || 'N/A'}`, '', `CORREO: ${adjudicadoProp.emailNotificacion || 'N/A'}`]);
  ws_data.push([`MODALIDAD: ${adjudicadoProp.tipoContrato}`, '', `FECHA: ${new Date().toLocaleDateString('es-CO')}`]);
  ws_data.push([]);

  ws_data.push(['CAP / IT', 'CÓDIGO', 'DESCRIPCIÓN', 'UNIDAD', 'CANTIDAD', 'VR. UNITARIO', 'VR. TOTAL']);

  const adjRes = calculations.propResults.find(r => r.propId === adjudicadoProp.id);

  capitulos.forEach(cap => {
    ws_data.push([cap.codigo, '', cap.nombre.toUpperCase(), '', '', '', '']);
    cap.items.forEach(item => {
      ws_data.push(['', item.codigo, item.nombre, '', '', '', '']);
      item.insumos.forEach((ins, idx) => {
        const insKey = `${cap.codigo}-${item.codigo}-${ins.nombre.trim().toLowerCase()}-${idx}`;
        const priceInfo = adjRes?.insumoPrices[insKey] || { unit: 0, unitConAiu: 0, total: 0 };
        ws_data.push([
          '',
          ins.codigo || '',
          ins.nombre,
          ins.um,
          ins.solCant,
          priceInfo.unit,
          priceInfo.total
        ]);
      });
    });
  });

  ws_data.push([]);
  ws_data.push(['', '', 'TOTAL COSTO DIRECTO:', '', '', '', adjRes?.totalDirecto || 0]);
  ws_data.push(['', '', `ADMINISTRACIÓN (${((adjudicadoProp.aPct||0)*100).toFixed(0)}%):`, '', '', '', adjRes?.valorA || 0]);
  ws_data.push(['', '', `IMPREVISTOS (${((adjudicadoProp.iPct||0)*100).toFixed(0)}%):`, '', '', '', adjRes?.valorI || 0]);
  ws_data.push(['', '', `UTILIDAD (${((adjudicadoProp.uPct||0)*100).toFixed(0)}%):`, '', '', '', adjRes?.valorU || 0]);
  ws_data.push(['', '', 'IVA SOBRE UTILIDAD (19%):', '', '', '', adjRes?.valorIvaUtil || 0]);
  ws_data.push(['', '', 'VALOR TOTAL CONTRATADO (S+I):', '', '', '', adjRes?.totalOferta || 0]);
  ws_data.push([]);
  ws_data.push(['FORMA DE PAGO ACORDADA:', adjudicadoProp.formaPago || 'Anticipo 30%, saldo actas quincenales']);
  ws_data.push(['CONDICIONES ESPECIALES:', adjudicadoProp.condicionesEspeciales || 'Precios fijos durante vigencia contractual']);

  const ws = XLSX.utils.aoa_to_sheet(ws_data);
  XLSX.utils.book_append_sheet(wb, ws, 'PROPUESTA ADJUDICADA');

  const wbout = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
  return new Uint8Array(wbout);
}

/**
 * Consolidates all 5 required files and downloads the complete ZIP package for Jacqueline Angelone
 */
export async function downloadExpedienteZip(
  data: AdjudicacionExportData,
  sessionFilesMap?: Map<string, File>
): Promise<void> {
  const { requerimiento, adjudicadoProp } = data;
  const consecutivo = requerimiento.consecutivoCodigo;
  const propNombreSafe = adjudicadoProp.nombre.replace(/[^a-zA-Z0-9_-]/g, '_');

  const filesToZip: ZipInputFile[] = [];

  // 1. Acta de Adjudicación Completamente Firmada (HTML / PDF printable)
  const actaHtml = generateActaAdjudicacionHtml(data);
  filesToZip.push({
    name: `01_Acta_Adjudicacion_Firmada_${consecutivo}_${propNombreSafe}.html`,
    data: actaHtml
  });

  // 2. Excel de la Propuesta del Contratista
  const excelBytes = await buildContratistaExcelBuffer(data);
  filesToZip.push({
    name: `02_Oferta_Economica_${propNombreSafe}_${consecutivo}.xlsx`,
    data: excelBytes
  });

  // 3. Propuesta comercial y demás anexos incluidos en la oferta
  if (adjudicadoProp.propuestaEconomica) {
    const cachedFile = sessionFilesMap?.get(adjudicadoProp.propuestaEconomica.id);
    if (cachedFile) {
      const arrayBuf = await cachedFile.arrayBuffer();
      filesToZip.push({
        name: `03_Propuesta_Comercial_${adjudicadoProp.propuestaEconomica.nombre}`,
        data: new Uint8Array(arrayBuf)
      });
    } else {
      filesToZip.push({
        name: `03_Propuesta_Comercial_${adjudicadoProp.propuestaEconomica.nombre}.txt`,
        data: `DOCUMENTO OFICIAL DE PROPUESTA ECONÓMICA\nContratista: ${adjudicadoProp.nombre}\nNIT: ${adjudicadoProp.nit}\nArchivo Registrado: ${adjudicadoProp.propuestaEconomica.nombre}\nFecha: ${adjudicadoProp.propuestaEconomica.fecha}\nValidado en Proceso de Adjudicación AED.`
      });
    }
  } else {
    filesToZip.push({
      name: `03_Propuesta_Comercial_${propNombreSafe}.txt`,
      data: `PROPUESTA COMERCIAL FORMAL\nContratista: ${adjudicadoProp.nombre}\nNIT: ${adjudicadoProp.nit}\nValor: ${fmtMoney(data.calculations.propResults.find(r => r.propId === adjudicadoProp.id)?.totalOferta || 0)}\nForma de Pago: ${adjudicadoProp.formaPago || 'Pactada en Acta'}`
    });
  }

  // Extra docs from contractor if present
  if (adjudicadoProp.documentosAdicionales && adjudicadoProp.documentosAdicionales.length > 0) {
    for (let i = 0; i < adjudicadoProp.documentosAdicionales.length; i++) {
      const doc = adjudicadoProp.documentosAdicionales[i];
      const cached = sessionFilesMap?.get(doc.id);
      if (cached) {
        const ab = await cached.arrayBuffer();
        filesToZip.push({
          name: `03_Anexo_Oferta_${i + 1}_${doc.nombre}`,
          data: new Uint8Array(ab)
        });
      } else {
        filesToZip.push({
          name: `03_Anexo_Oferta_${i + 1}_${doc.nombre}.txt`,
          data: `ANEXO TÉCNICO DE OFERTA: ${doc.nombre}\nRegistrado para ${adjudicadoProp.nombre}.`
        });
      }
    }
  }

  // 4. Anexos de condiciones técnicas y términos de referencia que se utilizaron para la licitación
  const terminosHtml = generateTerminosReferenciaHtml(data.requerimiento, data.obra);
  filesToZip.push({
    name: `04_Terminos_Referencia_y_Condiciones_Tecnicas_${consecutivo}.html`,
    data: terminosHtml
  });

  // 5. Archivo PDF con la solicitud de contratación en donde esté el objeto y el alcance del contrato
  const solicitudHtml = generateSolicitudContratacionHtml(data.requerimiento, data.obra);
  filesToZip.push({
    name: `05_Solicitud_Contratacion_Objeto_y_Alcance_${consecutivo}.html`,
    data: solicitudHtml
  });

  // Trigger download of the zip archive
  const zipFileName = `EXPEDIENTE_CONTRATACION_${consecutivo}_${propNombreSafe}.zip`;
  downloadZipFile(zipFileName, filesToZip);
}

/**
 * Helper to open printable window for PDF creation
 */
export function printHtmlContent(htmlContent: string): void {
  const printWindow = window.open('', '_blank');
  if (!printWindow) {
    alert('Por favor habilite las ventanas emergentes (popups) para previsualizar el documento.');
    return;
  }
  printWindow.document.open();
  printWindow.document.write(htmlContent);
  printWindow.document.close();
  setTimeout(() => {
    printWindow.focus();
    printWindow.print();
  }, 500);
}
