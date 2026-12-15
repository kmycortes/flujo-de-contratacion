import { RequerimientoRecord, ObraSeleccionada, Budget, TipoContratacionLicitacion } from '../types';
import { extractLicitacionData, LicitacionCapitulo } from './licitacionExport';
import {
  TEMPLATE_CONTENT_TYPES,
  TEMPLATE_RELS,
  TEMPLATE_WORKBOOK_XML,
  TEMPLATE_WORKBOOK_RELS,
  TEMPLATE_THEME_XML,
  TEMPLATE_TC_STYLES_XML,
  TEMPLATE_SI_STYLES_XML,
  TEMPLATE_DRAWING_XML,
  TEMPLATE_DRAWING_RELS,
  TEMPLATE_SHEET_RELS,
  TEMPLATE_LOGO_B64
} from './excelTemplateData';
import { resolveProjectLogo, resolveObraMetaFromReq, ProjectLogoAsset } from './projectLogosData';
import { buildZip } from './zipWriter';

function escapeXml(str: string | number | undefined | null): string {
  if (str === null || str === undefined) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function base64ToBytes(b64: string): Uint8Array {
  const bin = atob(b64);
  const len = bin.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = bin.charCodeAt(i);
  }
  return bytes;
}

const INFO_CONTRATISTA_ROWS: Array<{
  r: number;
  label: string;
  sB: number;
  sC: number;
  sMid: number;
  sEnd: number;
  ht: string;
}> = [
  { r: 9, label: 'Razón Social', sB: 85, sC: 86, sMid: 87, sEnd: 88, ht: '23.1' },
  { r: 10, label: 'NIT.', sB: 89, sC: 90, sMid: 91, sEnd: 92, ht: '23.1' },
  { r: 11, label: 'Representante Legal', sB: 85, sC: 86, sMid: 87, sEnd: 88, ht: '23.1' },
  { r: 12, label: 'Cedula de ciudadanía', sB: 89, sC: 90, sMid: 91, sEnd: 92, ht: '23.1' },
  { r: 13, label: 'Correo firma electrónica para enviar contrato', sB: 93, sC: 94, sMid: 87, sEnd: 88, ht: '23.1' },
  { r: 14, label: 'Dirección Representante Legal (Obligatorio)', sB: 89, sC: 90, sMid: 91, sEnd: 92, ht: '23.1' },
  { r: 15, label: 'Teléfono de Representante Legal', sB: 85, sC: 86, sMid: 95, sEnd: 96, ht: '23.1' },
  { r: 16, label: 'Nombre Contacto', sB: 89, sC: 90, sMid: 91, sEnd: 92, ht: '23.1' },
  { r: 17, label: 'Teléfono Contacto', sB: 85, sC: 86, sMid: 95, sEnd: 96, ht: '23.1' },
  { r: 18, label: 'Correo Contacto', sB: 89, sC: 90, sMid: 91, sEnd: 92, ht: '23.1' },
  { r: 19, label: 'Ciudad', sB: 97, sC: 98, sMid: 99, sEnd: 100, ht: '23.8' }
];

const CONDICIONES_COMERCIALES_LABELS: string[] = [
  'VIGENCIA OFERTA:',
  'TIEMPO DE ENTREGA:',
  'MANTENIMIENTO',
  'GARANTIA',
  'DESCARGUE DEL MATERIAL',
  'FORMA DE PAGO:',
  '¿TIENE CANJE EN CURSO?',
  '¿SE COMPROMETE A VINCULAR EL NEGOCIO CON UN CANJE?',
  'OBSERVACIONES DE LA OFERTA'
];

export function resolveTipoContratacion(req: RequerimientoRecord): TipoContratacionLicitacion {
  if (req.tipoContratacion === 'MANO DE OBRA' || req.tipoContratacion === 'SUM+INST' || req.tipoContratacion === 'TODO COSTO') {
    return req.tipoContratacion;
  }
  return 'TODO COSTO';
}

/**
 * Genera el XML de la hoja para:
 * - PLANTILLA_LICITACION - MANO DE OBRA.xlsx
 * - PLANTILLA_LICITACION - TODO COSTO.xlsx
 */
function buildSingleOfferSheetXml(
  capitulos: LicitacionCapitulo[],
  obraNombre: string,
  etapa: string,
  frente: string,
  todayStr: string,
  tipoContrato: 'MANO DE OBRA' | 'TODO COSTO'
): string {
  // Count dynamic rows starting at row 24
  let dataRowCount = 23;
  capitulos.forEach(cap => {
    dataRowCount++; // Chapter
    cap.items.forEach(item => {
      dataRowCount++; // Item
      dataRowCount += item.insumos.length; // Insumos
    });
  });

  const directRow = dataRowCount + 1;
  const row_A = directRow + 1;
  const row_I = directRow + 2;
  const row_U = directRow + 3;
  const row_IVA_U = directRow + 4;
  const row_IVA_P = directRow + 5;
  const row_PARCIAL = directRow + 6;
  const row_TOTAL = directRow + 7;
  const row_COND_HEADER = row_TOTAL + 2;

  const merges: string[] = [
    'B1:C6', 'D1:F6',
    'G1:J1',
    'G2:H2', 'I2:J2',
    'G3:H3', 'I3:J3',
    'G4:H4', 'I4:J4',
    'G5:H5', 'I5:J5',
    'G6:H6', 'I6:J6',
    'B8:J8',
    'B9:C9', 'D9:J9',
    'B10:C10', 'D10:J10',
    'B11:C11', 'D11:J11',
    'B12:C12', 'D12:J12',
    'B13:C13', 'D13:J13',
    'B14:C14', 'D14:J14',
    'B15:C15', 'D15:J15',
    'B16:C16', 'D16:J16',
    'B17:C17', 'D17:J17',
    'B18:C18', 'D18:J18',
    'B19:C19', 'D19:J19',
    'B22:G22', 'H22:J22',
    'C23:E23'
  ];

  let rowsXml = '';

  // Rows 1..6: Corporate header + Logo area (B1:F6) + Project metadata (G1:J6)
  rowsXml +=
    `<row r="1" ht="34" customHeight="1">` +
    `<c r="A1" s="1"/>` +
    `<c r="B1" s="46"/><c r="C1" s="46"/><c r="D1" s="46"/><c r="E1" s="46"/><c r="F1" s="46"/>` +
    `<c r="G1" s="78" t="inlineStr"><is><t>CUADRO COMPARATIVO DE SELECCIÓN DE OFERTAS\n</t></is></c>` +
    `<c r="H1" s="79"/><c r="I1" s="79"/><c r="J1" s="80"/>` +
    `</row>`;

  rowsXml +=
    `<row r="2" ht="34" customHeight="1">` +
    `<c r="A2" s="1"/>` +
    `<c r="B2" s="46"/><c r="C2" s="46"/><c r="D2" s="46"/><c r="E2" s="46"/><c r="F2" s="46"/>` +
    `<c r="G2" s="81" t="inlineStr"><is><t>PROYECTO: </t></is></c><c r="H2" s="81"/>` +
    `<c r="I2" s="81" t="inlineStr"><is><t>${escapeXml(obraNombre)}</t></is></c><c r="J2" s="81"/>` +
    `</row>`;

  rowsXml +=
    `<row r="3" ht="34" customHeight="1">` +
    `<c r="B3" s="46"/><c r="C3" s="46"/><c r="D3" s="46"/><c r="E3" s="46"/><c r="F3" s="46"/>` +
    `<c r="G3" s="81" t="inlineStr"><is><t>ETAPA:</t></is></c><c r="H3" s="81"/>` +
    `<c r="I3" s="81" t="inlineStr"><is><t>${escapeXml(etapa)}</t></is></c><c r="J3" s="81"/>` +
    `</row>`;

  rowsXml +=
    `<row r="4" ht="34" customHeight="1">` +
    `<c r="A4" s="2"/>` +
    `<c r="B4" s="46"/><c r="C4" s="46"/><c r="D4" s="46"/><c r="E4" s="46"/><c r="F4" s="46"/>` +
    `<c r="G4" s="81" t="inlineStr"><is><t>FRENTE:</t></is></c><c r="H4" s="81"/>` +
    `<c r="I4" s="81" t="inlineStr"><is><t>${escapeXml(frente)}</t></is></c><c r="J4" s="81"/>` +
    `</row>`;

  rowsXml +=
    `<row r="5" ht="34" customHeight="1">` +
    `<c r="A5" s="2"/>` +
    `<c r="B5" s="46"/><c r="C5" s="46"/><c r="D5" s="46"/><c r="E5" s="46"/><c r="F5" s="46"/>` +
    `<c r="G5" s="81" t="inlineStr"><is><t>FECHA:</t></is></c><c r="H5" s="81"/>` +
    `<c r="I5" s="82" t="inlineStr"><is><t>${escapeXml(todayStr)}</t></is></c><c r="J5" s="82"/>` +
    `</row>`;

  rowsXml +=
    `<row r="6" ht="34" customHeight="1">` +
    `<c r="B6" s="46"/><c r="C6" s="46"/><c r="D6" s="46"/><c r="E6" s="46"/><c r="F6" s="46"/>` +
    `<c r="G6" s="81" t="inlineStr"><is><t>TIPO DE CONTRATO:</t></is></c><c r="H6" s="81"/>` +
    `<c r="I6" s="45" t="inlineStr"><is><t>${escapeXml(tipoContrato)}</t></is></c><c r="J6" s="45"/>` +
    `</row>`;

  // Row 7: Spacer
  rowsXml +=
    `<row r="7" ht="14.95" customHeight="1">` +
    `<c r="B7" s="41"/><c r="C7" s="41"/><c r="D7" s="41"/><c r="E7" s="41"/><c r="F7" s="41"/>` +
    `<c r="G7" s="41"/><c r="H7" s="41"/><c r="I7" s="41"/><c r="J7" s="41"/>` +
    `</row>`;

  // Row 8: INFORMACIÓN CONTRATISTA banner
  rowsXml +=
    `<row r="8" ht="28.55" customHeight="1">` +
    `<c r="A8" s="1"/>` +
    `<c r="B8" s="83" t="inlineStr"><is><t> INFORMACIÓN CONTRATISTA</t></is></c>` +
    `<c r="C8" s="84"/><c r="D8" s="84"/><c r="E8" s="84"/><c r="F8" s="84"/>` +
    `<c r="G8" s="84"/><c r="H8" s="84"/><c r="I8" s="84"/><c r="J8" s="84"/><c r="K8" s="1"/>` +
    `</row>`;

  // Rows 9..19: Contractor info form (ready for supplier to fill)
  INFO_CONTRATISTA_ROWS.forEach(info => {
    rowsXml +=
      `<row r="${info.r}" ht="${info.ht}" customHeight="1">` +
      `<c r="A${info.r}" s="1"/>` +
      `<c r="B${info.r}" s="${info.sB}" t="inlineStr"><is><t>${escapeXml(info.label)}</t></is></c>` +
      `<c r="C${info.r}" s="${info.sC}"/>` +
      `<c r="D${info.r}" s="${info.sMid}"/><c r="E${info.r}" s="${info.sMid}"/><c r="F${info.r}" s="${info.sMid}"/>` +
      `<c r="G${info.r}" s="${info.sMid}"/><c r="H${info.r}" s="${info.sMid}"/><c r="I${info.r}" s="${info.sMid}"/>` +
      `<c r="J${info.r}" s="${info.sEnd}"/><c r="K${info.r}" s="1"/>` +
      `</row>`;
  });

  // Rows 20..21: Spacers
  [20, 21].forEach(r => {
    rowsXml +=
      `<row r="${r}" ht="23.8" customHeight="1">` +
      `<c r="A${r}" s="1"/><c r="B${r}" s="42"/><c r="C${r}" s="42"/>` +
      `<c r="D${r}" s="43"/><c r="E${r}" s="43"/><c r="F${r}" s="43"/><c r="G${r}" s="43"/>` +
      `<c r="H${r}" s="44"/><c r="I${r}" s="44"/><c r="J${r}" s="44"/><c r="K${r}" s="1"/>` +
      `</row>`;
  });

  // Row 22: Table group header
  rowsXml +=
    `<row r="22" ht="20.05" customHeight="1">` +
    `<c r="A22" s="3"/>` +
    `<c r="B22" s="51" t="inlineStr"><is><t>ÍTEMS POR CONTRATAR</t></is></c>` +
    `<c r="C22" s="52"/><c r="D22" s="52"/><c r="E22" s="52"/><c r="F22" s="52"/><c r="G22" s="53"/>` +
    `<c r="H22" s="54" t="inlineStr"><is><t>OFERENTE</t></is></c>` +
    `<c r="I22" s="54"/><c r="J22" s="55"/>` +
    `</row>`;

  // Row 23: Column headers
  rowsXml +=
    `<row r="23" ht="47.55" customHeight="1">` +
    `<c r="A23" s="3"/>` +
    `<c r="B23" s="4" t="inlineStr"><is><t>ÍTEM /SUB CAPITULO</t></is></c>` +
    `<c r="C23" s="56" t="inlineStr"><is><t>DESCRIPCIÓN</t></is></c>` +
    `<c r="D23" s="57"/><c r="E23" s="58"/>` +
    `<c r="F23" s="5" t="inlineStr"><is><t>UNIDAD</t></is></c>` +
    `<c r="G23" s="6" t="inlineStr"><is><t>CANT.</t></is></c>` +
    `<c r="H23" s="7" t="inlineStr"><is><t>VR. UNITARIO</t></is></c>` +
    `<c r="I23" s="7" t="inlineStr"><is><t>VR. UNITARIO CON AIU</t></is></c>` +
    `<c r="J23" s="8" t="inlineStr"><is><t>VR. TOTAL SIN IVA</t></is></c>` +
    `</row>`;

  let currRow = 24;
  const capRowNumbers: number[] = [];

  capitulos.forEach(cap => {
    const capRow = currRow;
    capRowNumbers.push(capRow);
    currRow++;

    const itemRowNumbers: number[] = [];
    const itemRowsXml: string[] = [];

    cap.items.forEach(item => {
      const itemRow = currRow;
      itemRowNumbers.push(itemRow);
      currRow++;

      const insumoStartRow = currRow;
      const insumoRowsXml: string[] = [];

      item.insumos.forEach(ins => {
        const insRow = currRow;
        currRow++;
        merges.push(`C${insRow}:E${insRow}`);

        insumoRowsXml.push(
          `<row r="${insRow}" ht="20.05" customHeight="1">` +
          `<c r="A${insRow}" s="9"/>` +
          `<c r="B${insRow}" s="22"/>` +
          `<c r="C${insRow}" s="63" t="inlineStr"><is><t>${escapeXml(ins.nombre)}</t></is></c>` +
          `<c r="D${insRow}" s="64"/><c r="E${insRow}" s="65"/>` +
          `<c r="F${insRow}" s="23" t="inlineStr"><is><t>${escapeXml(ins.um || 'UND')}</t></is></c>` +
          `<c r="G${insRow}" s="24"><v>${ins.solCant || 0}</v></c>` +
          `<c r="H${insRow}" s="25"/>` +
          `<c r="I${insRow}" s="26"><f>((H${insRow}*H$${row_A})+(H${insRow}*H$${row_I})+(H${insRow}*H$${row_U})+(H${insRow}*H$${row_U}*H$${row_IVA_U}))+H${insRow}</f><v>0</v></c>` +
          `<c r="J${insRow}" s="27"><f>+H${insRow}*$G${insRow}</f><v>0</v></c>` +
          `</row>`
        );
      });

      const insumoEndRow = currRow - 1;
      const itemFormula = item.insumos.length > 0 ? `+SUM(J${insumoStartRow}:J${insumoEndRow})` : '0';
      merges.push(`C${itemRow}:E${itemRow}`);

      const itemLabel = item.nombre.startsWith(item.codigo) ? item.nombre : `${item.codigo}-${item.nombre}`;
      itemRowsXml.push(
        `<row r="${itemRow}" ht="22.1" customHeight="1">` +
        `<c r="A${itemRow}" s="15"/>` +
        `<c r="B${itemRow}" s="16" t="inlineStr"><is><t>${escapeXml(item.codigo)}</t></is></c>` +
        `<c r="C${itemRow}" s="66" t="inlineStr"><is><t>${escapeXml(itemLabel)}</t></is></c>` +
        `<c r="D${itemRow}" s="67"/><c r="E${itemRow}" s="68"/>` +
        `<c r="F${itemRow}" s="17"/><c r="G${itemRow}" s="18"/><c r="H${itemRow}" s="19"/><c r="I${itemRow}" s="20"/>` +
        `<c r="J${itemRow}" s="21"><f>${itemFormula}</f><v>0</v></c>` +
        `</row>`
      );

      insumoRowsXml.forEach(rx => itemRowsXml.push(rx));
    });

    const capFormula = itemRowNumbers.length > 0 ? '+' + itemRowNumbers.map(r => `J${r}`).join('+') : '0';
    merges.push(`C${capRow}:E${capRow}`);

    const capLabel = cap.nombre.startsWith(cap.codigo) ? cap.nombre : `${cap.codigo}-${cap.nombre}`;
    rowsXml +=
      `<row r="${capRow}" ht="23.95" customHeight="1">` +
      `<c r="A${capRow}" s="9"/>` +
      `<c r="B${capRow}" s="10" t="inlineStr"><is><t>${escapeXml(cap.codigo)}</t></is></c>` +
      `<c r="C${capRow}" s="47" t="inlineStr"><is><t>${escapeXml(capLabel)}</t></is></c>` +
      `<c r="D${capRow}" s="48"/><c r="E${capRow}" s="48"/>` +
      `<c r="F${capRow}" s="11"/><c r="G${capRow}" s="12"/><c r="H${capRow}" s="13"/><c r="I${capRow}" s="13"/>` +
      `<c r="J${capRow}" s="14"><f>${capFormula}</f><v>0</v></c>` +
      `</row>`;

    itemRowsXml.forEach(rx => { rowsXml += rx; });
  });

  // Totals & AIU section
  const directFormula = capRowNumbers.length > 0 ? '+' + capRowNumbers.map(r => `J${r}`).join('+') : '0';

  merges.push(`B${directRow}:F${directRow}`);
  rowsXml +=
    `<row r="${directRow}" ht="22.1" customHeight="1">` +
    `<c r="A${directRow}" s="3"/>` +
    `<c r="B${directRow}" s="49" t="inlineStr"><is><t>TOTAL - COSTOS DIRECTO</t></is></c>` +
    `<c r="C${directRow}" s="50"/><c r="D${directRow}" s="50"/><c r="E${directRow}" s="50"/><c r="F${directRow}" s="50"/>` +
    `<c r="G${directRow}" s="28"/><c r="H${directRow}" s="30"/><c r="I${directRow}" s="31"/>` +
    `<c r="J${directRow}" s="29"><f>${directFormula}</f><v>0</v></c>` +
    `</row>`;

  // A
  merges.push(`B${row_A}:F${row_A}`);
  rowsXml +=
    `<row r="${row_A}" ht="20.05" customHeight="1">` +
    `<c r="A${row_A}" s="3"/>` +
    `<c r="B${row_A}" s="59" t="inlineStr"><is><t>A</t></is></c>` +
    `<c r="C${row_A}" s="60"/><c r="D${row_A}" s="60"/><c r="E${row_A}" s="60"/><c r="F${row_A}" s="60"/>` +
    `<c r="G${row_A}" s="32"/><c r="H${row_A}" s="33"><v>0</v></c><c r="I${row_A}" s="34"/>` +
    `<c r="J${row_A}" s="35"><f>+H${row_A}*$J$${directRow}</f><v>0</v></c>` +
    `</row>`;

  // I
  merges.push(`B${row_I}:F${row_I}`);
  rowsXml +=
    `<row r="${row_I}" ht="20.05" customHeight="1">` +
    `<c r="A${row_I}" s="3"/>` +
    `<c r="B${row_I}" s="59" t="inlineStr"><is><t>I</t></is></c>` +
    `<c r="C${row_I}" s="60"/><c r="D${row_I}" s="60"/><c r="E${row_I}" s="60"/><c r="F${row_I}" s="60"/>` +
    `<c r="G${row_I}" s="36"/><c r="H${row_I}" s="33"><v>0</v></c><c r="I${row_I}" s="34"/>` +
    `<c r="J${row_I}" s="35"><f>+H${row_I}*$J$${directRow}</f><v>0</v></c>` +
    `</row>`;

  // U
  merges.push(`B${row_U}:F${row_U}`);
  rowsXml +=
    `<row r="${row_U}" ht="20.05" customHeight="1">` +
    `<c r="A${row_U}" s="3"/>` +
    `<c r="B${row_U}" s="59" t="inlineStr"><is><t>U</t></is></c>` +
    `<c r="C${row_U}" s="60"/><c r="D${row_U}" s="60"/><c r="E${row_U}" s="60"/><c r="F${row_U}" s="60"/>` +
    `<c r="G${row_U}" s="36"/><c r="H${row_U}" s="33"><v>0</v></c><c r="I${row_U}" s="34"/>` +
    `<c r="J${row_U}" s="35"><f>+H${row_U}*$J$${directRow}</f><v>0</v></c>` +
    `</row>`;

  // IVA/UTILIDAD
  merges.push(`B${row_IVA_U}:F${row_IVA_U}`);
  rowsXml +=
    `<row r="${row_IVA_U}" ht="20.05" customHeight="1">` +
    `<c r="A${row_IVA_U}" s="3"/>` +
    `<c r="B${row_IVA_U}" s="59" t="inlineStr"><is><t>IVA/UTILIDAD</t></is></c>` +
    `<c r="C${row_IVA_U}" s="60"/><c r="D${row_IVA_U}" s="60"/><c r="E${row_IVA_U}" s="60"/><c r="F${row_IVA_U}" s="60"/>` +
    `<c r="G${row_IVA_U}" s="36"/><c r="H${row_IVA_U}" s="33"><v>0.19</v></c><c r="I${row_IVA_U}" s="34"/>` +
    `<c r="J${row_IVA_U}" s="35"><f>((H${row_IVA_U}*H${row_U})*J${directRow})</f><v>0</v></c>` +
    `</row>`;

  // IVA PLENO
  merges.push(`B${row_IVA_P}:F${row_IVA_P}`);
  rowsXml +=
    `<row r="${row_IVA_P}" ht="20.05" customHeight="1">` +
    `<c r="A${row_IVA_P}" s="3"/>` +
    `<c r="B${row_IVA_P}" s="61" t="inlineStr"><is><t>IVA PLENO</t></is></c>` +
    `<c r="C${row_IVA_P}" s="62"/><c r="D${row_IVA_P}" s="62"/><c r="E${row_IVA_P}" s="62"/><c r="F${row_IVA_P}" s="62"/>` +
    `<c r="G${row_IVA_P}" s="36"/><c r="H${row_IVA_P}" s="33"><v>0</v></c><c r="I${row_IVA_P}" s="34"/>` +
    `<c r="J${row_IVA_P}" s="35"><f>(H${row_IVA_P}*J${directRow})</f><v>0</v></c>` +
    `</row>`;

  // TOTAL PARCIAL
  merges.push(`B${row_PARCIAL}:G${row_PARCIAL}`);
  rowsXml +=
    `<row r="${row_PARCIAL}" ht="22.1" customHeight="1">` +
    `<c r="A${row_PARCIAL}" s="37"/>` +
    `<c r="B${row_PARCIAL}" s="69" t="inlineStr"><is><t>TOTAL  PARCIAL</t></is></c>` +
    `<c r="C${row_PARCIAL}" s="70"/><c r="D${row_PARCIAL}" s="70"/><c r="E${row_PARCIAL}" s="70"/><c r="F${row_PARCIAL}" s="70"/><c r="G${row_PARCIAL}" s="71"/>` +
    `<c r="H${row_PARCIAL}" s="38"/><c r="I${row_PARCIAL}" s="38"/>` +
    `<c r="J${row_PARCIAL}" s="39"><f>SUM(J${directRow}:J${row_IVA_P})</f><v>0</v></c>` +
    `</row>`;

  // TOTAL OFERTA S+I
  merges.push(`B${row_TOTAL}:G${row_TOTAL}`);
  merges.push(`H${row_TOTAL}:J${row_TOTAL}`);
  rowsXml +=
    `<row r="${row_TOTAL}" ht="23.95" customHeight="1">` +
    `<c r="A${row_TOTAL}" s="40"/>` +
    `<c r="B${row_TOTAL}" s="72" t="inlineStr"><is><t>TOTAL OFERTA S+I</t></is></c>` +
    `<c r="C${row_TOTAL}" s="73"/><c r="D${row_TOTAL}" s="73"/><c r="E${row_TOTAL}" s="73"/><c r="F${row_TOTAL}" s="73"/><c r="G${row_TOTAL}" s="74"/>` +
    `<c r="H${row_TOTAL}" s="75"><f>+J${row_PARCIAL}</f><v>0</v></c><c r="I${row_TOTAL}" s="76"/><c r="J${row_TOTAL}" s="77"/>` +
    `</row>`;

  // Blank spacer row
  rowsXml += `<row r="${row_TOTAL + 1}" ht="18" customHeight="1"/>`;

  // CONDICIONES COMERCIALES header
  merges.push(`B${row_COND_HEADER}:F${row_COND_HEADER}`);
  merges.push(`G${row_COND_HEADER}:J${row_COND_HEADER}`);
  rowsXml +=
    `<row r="${row_COND_HEADER}" ht="23.8" customHeight="1">` +
    `<c r="B${row_COND_HEADER}" s="101" t="inlineStr"><is><t>CONDICIONES COMERCIALES</t></is></c>` +
    `<c r="C${row_COND_HEADER}" s="102"/><c r="D${row_COND_HEADER}" s="102"/><c r="E${row_COND_HEADER}" s="102"/><c r="F${row_COND_HEADER}" s="102"/>` +
    `<c r="G${row_COND_HEADER}" s="104" t="inlineStr"><is><t>OFERENTE 1</t></is></c>` +
    `<c r="H${row_COND_HEADER}" s="104"/><c r="I${row_COND_HEADER}" s="104"/><c r="J${row_COND_HEADER}" s="104"/>` +
    `</row>`;

  CONDICIONES_COMERCIALES_LABELS.forEach((lbl, idx) => {
    const r = row_COND_HEADER + 1 + idx;
    merges.push(`B${r}:F${r}`);
    merges.push(`G${r}:J${r}`);
    rowsXml +=
      `<row r="${r}" ht="23.8" customHeight="1">` +
      `<c r="B${r}" s="103" t="inlineStr"><is><t>${escapeXml(lbl)}</t></is></c>` +
      `<c r="C${r}" s="103"/><c r="D${r}" s="103"/><c r="E${r}" s="103"/><c r="F${r}" s="103"/>` +
      `<c r="G${r}" s="105"/><c r="H${r}" s="106"/><c r="I${r}" s="106"/><c r="J${r}" s="107"/>` +
      `</row>`;
  });

  const lastRow = row_COND_HEADER + CONDICIONES_COMERCIALES_LABELS.length;
  const mergeCellsXml = `<mergeCells count="${merges.length}">` + merges.map(m => `<mergeCell ref="${m}"/>`).join('') + `</mergeCells>`;

  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:mc="http://schemas.openxmlformats.org/markup-compatibility/2006" mc:Ignorable="x14ac xr xr2 xr3" xmlns:x14ac="http://schemas.microsoft.com/office/spreadsheetml/2009/9/ac" xmlns:xr="http://schemas.microsoft.com/office/spreadsheetml/2014/revision" xmlns:xr2="http://schemas.microsoft.com/office/spreadsheetml/2015/revision2" xmlns:xr3="http://schemas.microsoft.com/office/spreadsheetml/2016/revision3" xr:uid="{00000000-0001-0000-0000-000000000000}">
<dimension ref="A1:K${lastRow}"/>
<sheetViews><sheetView tabSelected="1" zoomScale="70" zoomScaleNormal="70" workbookViewId="0"><selection activeCell="D9" sqref="D9"/></sheetView></sheetViews>
<sheetFormatPr baseColWidth="10" defaultColWidth="9" defaultRowHeight="14.3" x14ac:dyDescent="0.25"/>
<cols>
  <col min="1" max="1" width="3.75" customWidth="1"/>
  <col min="2" max="2" width="26" customWidth="1"/>
  <col min="3" max="5" width="32.75" customWidth="1"/>
  <col min="6" max="6" width="18.375" customWidth="1"/>
  <col min="7" max="7" width="20.25" customWidth="1"/>
  <col min="8" max="8" width="21" customWidth="1"/>
  <col min="9" max="9" width="28.625" customWidth="1"/>
  <col min="10" max="10" width="32.875" customWidth="1"/>
</cols>
<sheetData>${rowsXml}</sheetData>
${mergeCellsXml}
<dataValidations count="1"><dataValidation type="list" allowBlank="1" showInputMessage="1" showErrorMessage="1" sqref="I6"><formula1>"MANO DE OBRA,SUM+INST,TODO COSTO"</formula1></dataValidation></dataValidations>
<pageMargins left="0.7" right="0.7" top="0.75" bottom="0.75" header="0.3" footer="0.3"/>
<pageSetup orientation="landscape"/>
<drawing r:id="rId1"/>
</worksheet>`;
}

/**
 * Genera el XML de la hoja para:
 * - PLANTILLA_LICITACION - SUM+INST.xlsx (Suministro cols H:J + Instalación cols K:M)
 */
function buildSumInstSheetXml(
  capitulos: LicitacionCapitulo[],
  obraNombre: string,
  etapa: string,
  frente: string,
  todayStr: string
): string {
  let dataRowCount = 23;
  capitulos.forEach(cap => {
    dataRowCount++;
    cap.items.forEach(item => {
      dataRowCount++;
      dataRowCount += item.insumos.length;
    });
  });

  const directRow = dataRowCount + 1;
  const row_A = directRow + 1;
  const row_I = directRow + 2;
  const row_U = directRow + 3;
  const row_IVA_U = directRow + 4;
  const row_PARCIAL = directRow + 5;
  const row_TOTAL = directRow + 6;
  const row_COND_HEADER = row_TOTAL + 2;

  const merges: string[] = [
    'B1:C6', 'D1:F6',
    'G1:M1',
    'G2:K2', 'L2:M2',
    'G3:K3', 'L3:M3',
    'G4:K4', 'L4:M4',
    'G5:K5', 'L5:M5',
    'G6:K6', 'L6:M6',
    'B8:M8',
    'B9:C9', 'D9:M9',
    'B10:C10', 'D10:M10',
    'B11:C11', 'D11:M11',
    'B12:C12', 'D12:M12',
    'B13:C13', 'D13:M13',
    'B14:C14', 'D14:M14',
    'B15:C15', 'D15:M15',
    'B16:C16', 'D16:M16',
    'B17:C17', 'D17:M17',
    'B18:C18', 'D18:M18',
    'B19:C19', 'D19:M19',
    'H21:M21',
    'B22:G22', 'H22:J22', 'K22:M22',
    'C23:E23'
  ];

  let rowsXml = '';

  // Rows 1..6: Corporate Header + Logo + Project Metadata
  rowsXml +=
    `<row r="1" ht="34" customHeight="1">` +
    `<c r="A1" s="1"/>` +
    `<c r="B1" s="48"/><c r="C1" s="48"/><c r="D1" s="48"/><c r="E1" s="48"/><c r="F1" s="48"/>` +
    `<c r="G1" s="78" t="inlineStr"><is><t>CUADRO COMPARATIVO DE SELECCIÓN DE OFERTAS\n</t></is></c>` +
    `<c r="H1" s="79"/><c r="I1" s="79"/><c r="J1" s="79"/><c r="K1" s="79"/><c r="L1" s="79"/><c r="M1" s="80"/>` +
    `</row>`;

  rowsXml +=
    `<row r="2" ht="34" customHeight="1">` +
    `<c r="A2" s="1"/>` +
    `<c r="B2" s="48"/><c r="C2" s="48"/><c r="D2" s="48"/><c r="E2" s="48"/><c r="F2" s="48"/>` +
    `<c r="G2" s="81" t="inlineStr"><is><t>PROYECTO: </t></is></c>` +
    `<c r="H2" s="81"/><c r="I2" s="81"/><c r="J2" s="81"/><c r="K2" s="81"/>` +
    `<c r="L2" s="81" t="inlineStr"><is><t>${escapeXml(obraNombre)}</t></is></c><c r="M2" s="81"/>` +
    `</row>`;

  rowsXml +=
    `<row r="3" ht="34" customHeight="1">` +
    `<c r="B3" s="48"/><c r="C3" s="48"/><c r="D3" s="48"/><c r="E3" s="48"/><c r="F3" s="48"/>` +
    `<c r="G3" s="81" t="inlineStr"><is><t>ETAPA:</t></is></c>` +
    `<c r="H3" s="81"/><c r="I3" s="81"/><c r="J3" s="81"/><c r="K3" s="81"/>` +
    `<c r="L3" s="81" t="inlineStr"><is><t>${escapeXml(etapa)}</t></is></c><c r="M3" s="81"/>` +
    `</row>`;

  rowsXml +=
    `<row r="4" ht="34" customHeight="1">` +
    `<c r="A4" s="2"/>` +
    `<c r="B4" s="48"/><c r="C4" s="48"/><c r="D4" s="48"/><c r="E4" s="48"/><c r="F4" s="48"/>` +
    `<c r="G4" s="81" t="inlineStr"><is><t>FRENTE:</t></is></c>` +
    `<c r="H4" s="81"/><c r="I4" s="81"/><c r="J4" s="81"/><c r="K4" s="81"/>` +
    `<c r="L4" s="81" t="inlineStr"><is><t>${escapeXml(frente)}</t></is></c><c r="M4" s="81"/>` +
    `</row>`;

  rowsXml +=
    `<row r="5" ht="34" customHeight="1">` +
    `<c r="A5" s="2"/>` +
    `<c r="B5" s="48"/><c r="C5" s="48"/><c r="D5" s="48"/><c r="E5" s="48"/><c r="F5" s="48"/>` +
    `<c r="G5" s="81" t="inlineStr"><is><t>FECHA:</t></is></c>` +
    `<c r="H5" s="81"/><c r="I5" s="81"/><c r="J5" s="81"/><c r="K5" s="81"/>` +
    `<c r="L5" s="82" t="inlineStr"><is><t>${escapeXml(todayStr)}</t></is></c><c r="M5" s="82"/>` +
    `</row>`;

  rowsXml +=
    `<row r="6" ht="34" customHeight="1">` +
    `<c r="B6" s="48"/><c r="C6" s="48"/><c r="D6" s="48"/><c r="E6" s="48"/><c r="F6" s="48"/>` +
    `<c r="G6" s="81" t="inlineStr"><is><t>TIPO DE CONTRATO:</t></is></c>` +
    `<c r="H6" s="81"/><c r="I6" s="81"/><c r="J6" s="81"/><c r="K6" s="81"/>` +
    `<c r="L6" s="47" t="inlineStr"><is><t>SUM+INST</t></is></c><c r="M6" s="47"/>` +
    `</row>`;

  // Row 7: Spacer
  rowsXml += `<row r="7" ht="14.95" customHeight="1"/>`;

  // Row 8: INFORMACIÓN CONTRATISTA banner
  rowsXml +=
    `<row r="8" ht="28.55" customHeight="1">` +
    `<c r="A8" s="1"/>` +
    `<c r="B8" s="83" t="inlineStr"><is><t> INFORMACIÓN CONTRATISTA</t></is></c>` +
    `<c r="C8" s="84"/><c r="D8" s="84"/><c r="E8" s="84"/><c r="F8" s="84"/>` +
    `<c r="G8" s="84"/><c r="H8" s="84"/><c r="I8" s="84"/><c r="J8" s="84"/>` +
    `<c r="K8" s="84"/><c r="L8" s="84"/><c r="M8" s="84"/><c r="N8" s="1"/>` +
    `</row>`;

  // Rows 9..19: Contractor info form
  INFO_CONTRATISTA_ROWS.forEach(info => {
    rowsXml +=
      `<row r="${info.r}" ht="${info.ht}" customHeight="1">` +
      `<c r="A${info.r}" s="1"/>` +
      `<c r="B${info.r}" s="${info.sB}" t="inlineStr"><is><t>${escapeXml(info.label)}</t></is></c>` +
      `<c r="C${info.r}" s="${info.sC}"/>` +
      `<c r="D${info.r}" s="${info.sMid}"/><c r="E${info.r}" s="${info.sMid}"/><c r="F${info.r}" s="${info.sMid}"/>` +
      `<c r="G${info.r}" s="${info.sMid}"/><c r="H${info.r}" s="${info.sMid}"/><c r="I${info.r}" s="${info.sMid}"/>` +
      `<c r="J${info.r}" s="${info.sMid}"/><c r="K${info.r}" s="${info.sMid}"/><c r="L${info.r}" s="${info.sMid}"/>` +
      `<c r="M${info.r}" s="${info.sEnd}"/><c r="N${info.r}" s="1"/>` +
      `</row>`;
  });

  // Row 20: Spacer
  rowsXml +=
    `<row r="20" ht="23.8" customHeight="1">` +
    `<c r="A20" s="1"/><c r="B20" s="44"/><c r="C20" s="44"/>` +
    `<c r="D20" s="45"/><c r="E20" s="45"/><c r="F20" s="45"/><c r="G20" s="45"/>` +
    `<c r="H20" s="46"/><c r="I20" s="46"/><c r="J20" s="46"/><c r="K20" s="46"/><c r="L20" s="46"/><c r="M20" s="46"/><c r="N20" s="1"/>` +
    `</row>`;

  // Row 21: OFERENTE super-header
  rowsXml +=
    `<row r="21" ht="22.1" customHeight="1">` +
    `<c r="A21" s="3"/><c r="B21" s="4"/><c r="C21" s="4"/><c r="D21" s="4"/><c r="E21" s="4"/><c r="F21" s="4"/><c r="G21" s="43"/>` +
    `<c r="H21" s="101" t="inlineStr"><is><t>OFERENTE</t></is></c>` +
    `<c r="I21" s="102"/><c r="J21" s="102"/><c r="K21" s="102"/><c r="L21" s="102"/><c r="M21" s="102"/>` +
    `</row>`;

  // Row 22: ÍTEMS POR CONTRATAR | SUMINISTRO | INSTALACION
  rowsXml +=
    `<row r="22" ht="20.05" customHeight="1">` +
    `<c r="A22" s="3"/>` +
    `<c r="B22" s="53" t="inlineStr"><is><t>ÍTEMS POR CONTRATAR</t></is></c>` +
    `<c r="C22" s="54"/><c r="D22" s="54"/><c r="E22" s="54"/><c r="F22" s="54"/><c r="G22" s="55"/>` +
    `<c r="H22" s="56" t="inlineStr"><is><t>SUMINISTRO</t></is></c><c r="I22" s="56"/><c r="J22" s="57"/>` +
    `<c r="K22" s="56" t="inlineStr"><is><t>INSTALACION</t></is></c><c r="L22" s="56"/><c r="M22" s="57"/>` +
    `</row>`;

  // Row 23: Column headers
  rowsXml +=
    `<row r="23" ht="47.55" customHeight="1">` +
    `<c r="A23" s="3"/>` +
    `<c r="B23" s="5" t="inlineStr"><is><t>ÍTEM /SUB CAPITULO</t></is></c>` +
    `<c r="C23" s="58" t="inlineStr"><is><t>DESCRIPCIÓN</t></is></c>` +
    `<c r="D23" s="59"/><c r="E23" s="60"/>` +
    `<c r="F23" s="6" t="inlineStr"><is><t>UNIDAD</t></is></c>` +
    `<c r="G23" s="7" t="inlineStr"><is><t>CANT.</t></is></c>` +
    `<c r="H23" s="8" t="inlineStr"><is><t>VR. UNITARIO</t></is></c>` +
    `<c r="I23" s="8" t="inlineStr"><is><t>VR. UNITARIO CON AIU</t></is></c>` +
    `<c r="J23" s="9" t="inlineStr"><is><t>VR. TOTAL SIN IVA</t></is></c>` +
    `<c r="K23" s="8" t="inlineStr"><is><t>VR. UNITARIO</t></is></c>` +
    `<c r="L23" s="8" t="inlineStr"><is><t>VR. UNITARIO CON AIU</t></is></c>` +
    `<c r="M23" s="9" t="inlineStr"><is><t>VR. TOTAL SIN IVA</t></is></c>` +
    `</row>`;

  let currRow = 24;
  const capRowNumbers: number[] = [];

  capitulos.forEach(cap => {
    const capRow = currRow;
    capRowNumbers.push(capRow);
    currRow++;

    const itemRowNumbers: number[] = [];
    const itemRowsXml: string[] = [];

    cap.items.forEach(item => {
      const itemRow = currRow;
      itemRowNumbers.push(itemRow);
      currRow++;

      const insumoStartRow = currRow;
      const insumoRowsXml: string[] = [];

      item.insumos.forEach(ins => {
        const insRow = currRow;
        currRow++;
        merges.push(`C${insRow}:E${insRow}`);

        insumoRowsXml.push(
          `<row r="${insRow}" ht="20.05" customHeight="1">` +
          `<c r="A${insRow}" s="10"/>` +
          `<c r="B${insRow}" s="23"/>` +
          `<c r="C${insRow}" s="63" t="inlineStr"><is><t>${escapeXml(ins.nombre)}</t></is></c>` +
          `<c r="D${insRow}" s="64"/><c r="E${insRow}" s="65"/>` +
          `<c r="F${insRow}" s="24" t="inlineStr"><is><t>${escapeXml(ins.um || 'UND')}</t></is></c>` +
          `<c r="G${insRow}" s="25"><v>${ins.solCant || 0}</v></c>` +
          `<c r="H${insRow}" s="26"/>` +
          `<c r="I${insRow}" s="27"><f>((H${insRow}*H$${row_A})+(H${insRow}*H$${row_I})+(H${insRow}*H$${row_U})+(H${insRow}*H$${row_U}*H$${row_IVA_U}))+H${insRow}</f><v>0</v></c>` +
          `<c r="J${insRow}" s="28"><f>+H${insRow}*$G${insRow}</f><v>0</v></c>` +
          `<c r="K${insRow}" s="26"/>` +
          `<c r="L${insRow}" s="27"><f>((K${insRow}*K$${row_A})+(K${insRow}*K$${row_I})+(K${insRow}*K$${row_U})+(K${insRow}*K$${row_U}*K$${row_IVA_U}))+K${insRow}</f><v>0</v></c>` +
          `<c r="M${insRow}" s="28"><f>+K${insRow}*$G${insRow}</f><v>0</v></c>` +
          `</row>`
        );
      });

      const insumoEndRow = currRow - 1;
      const itemFormulaJ = item.insumos.length > 0 ? `+SUM(J${insumoStartRow}:J${insumoEndRow})` : '0';
      const itemFormulaM = item.insumos.length > 0 ? `+SUM(M${insumoStartRow}:M${insumoEndRow})` : '0';
      merges.push(`C${itemRow}:E${itemRow}`);

      const itemLabel = item.nombre.startsWith(item.codigo) ? item.nombre : `${item.codigo}-${item.nombre}`;
      itemRowsXml.push(
        `<row r="${itemRow}" ht="22.1" customHeight="1">` +
        `<c r="A${itemRow}" s="16"/>` +
        `<c r="B${itemRow}" s="17" t="inlineStr"><is><t>${escapeXml(item.codigo)}</t></is></c>` +
        `<c r="C${itemRow}" s="66" t="inlineStr"><is><t>${escapeXml(itemLabel)}</t></is></c>` +
        `<c r="D${itemRow}" s="67"/><c r="E${itemRow}" s="68"/>` +
        `<c r="F${itemRow}" s="18"/><c r="G${itemRow}" s="19"/><c r="H${itemRow}" s="20"/><c r="I${itemRow}" s="21"/>` +
        `<c r="J${itemRow}" s="22"><f>${itemFormulaJ}</f><v>0</v></c>` +
        `<c r="K${itemRow}" s="20"/><c r="L${itemRow}" s="21"/>` +
        `<c r="M${itemRow}" s="22"><f>${itemFormulaM}</f><v>0</v></c>` +
        `</row>`
      );

      insumoRowsXml.forEach(rx => itemRowsXml.push(rx));
    });

    const capFormulaJ = itemRowNumbers.length > 0 ? '+' + itemRowNumbers.map(r => `J${r}`).join('+') : '0';
    const capFormulaM = itemRowNumbers.length > 0 ? '+' + itemRowNumbers.map(r => `M${r}`).join('+') : '0';
    merges.push(`C${capRow}:E${capRow}`);

    const capLabel = cap.nombre.startsWith(cap.codigo) ? cap.nombre : `${cap.codigo}-${cap.nombre}`;
    rowsXml +=
      `<row r="${capRow}" ht="23.95" customHeight="1">` +
      `<c r="A${capRow}" s="10"/>` +
      `<c r="B${capRow}" s="11" t="inlineStr"><is><t>${escapeXml(cap.codigo)}</t></is></c>` +
      `<c r="C${capRow}" s="49" t="inlineStr"><is><t>${escapeXml(capLabel)}</t></is></c>` +
      `<c r="D${capRow}" s="50"/><c r="E${capRow}" s="50"/>` +
      `<c r="F${capRow}" s="12"/><c r="G${capRow}" s="13"/><c r="H${capRow}" s="14"/><c r="I${capRow}" s="14"/>` +
      `<c r="J${capRow}" s="15"><f>${capFormulaJ}</f><v>0</v></c>` +
      `<c r="K${capRow}" s="14"/><c r="L${capRow}" s="14"/>` +
      `<c r="M${capRow}" s="15"><f>${capFormulaM}</f><v>0</v></c>` +
      `</row>`;

    itemRowsXml.forEach(rx => { rowsXml += rx; });
  });

  // Totals & AIU section
  const directFormulaJ = capRowNumbers.length > 0 ? '+' + capRowNumbers.map(r => `J${r}`).join('+') : '0';
  const directFormulaM = capRowNumbers.length > 0 ? '+' + capRowNumbers.map(r => `M${r}`).join('+') : '0';

  merges.push(`B${directRow}:F${directRow}`);
  rowsXml +=
    `<row r="${directRow}" ht="22.1" customHeight="1">` +
    `<c r="A${directRow}" s="3"/>` +
    `<c r="B${directRow}" s="51" t="inlineStr"><is><t>TOTAL - COSTOS DIRECTO</t></is></c>` +
    `<c r="C${directRow}" s="52"/><c r="D${directRow}" s="52"/><c r="E${directRow}" s="52"/><c r="F${directRow}" s="52"/>` +
    `<c r="G${directRow}" s="29"/><c r="H${directRow}" s="31"/><c r="I${directRow}" s="32"/>` +
    `<c r="J${directRow}" s="30"><f>${directFormulaJ}</f><v>0</v></c>` +
    `<c r="K${directRow}" s="31"/><c r="L${directRow}" s="32"/>` +
    `<c r="M${directRow}" s="30"><f>${directFormulaM}</f><v>0</v></c>` +
    `</row>`;

  // A
  merges.push(`B${row_A}:F${row_A}`);
  rowsXml +=
    `<row r="${row_A}" ht="20.05" customHeight="1">` +
    `<c r="A${row_A}" s="3"/>` +
    `<c r="B${row_A}" s="61" t="inlineStr"><is><t>A</t></is></c>` +
    `<c r="C${row_A}" s="62"/><c r="D${row_A}" s="62"/><c r="E${row_A}" s="62"/><c r="F${row_A}" s="62"/>` +
    `<c r="G${row_A}" s="33"/><c r="H${row_A}" s="34"/><c r="I${row_A}" s="35"/><c r="J${row_A}" s="36"/>` +
    `<c r="K${row_A}" s="34"><v>0</v></c><c r="L${row_A}" s="35"/>` +
    `<c r="M${row_A}" s="36"><f>+K${row_A}*$M$${directRow}</f><v>0</v></c>` +
    `</row>`;

  // I
  merges.push(`B${row_I}:F${row_I}`);
  rowsXml +=
    `<row r="${row_I}" ht="20.05" customHeight="1">` +
    `<c r="A${row_I}" s="3"/>` +
    `<c r="B${row_I}" s="61" t="inlineStr"><is><t>I</t></is></c>` +
    `<c r="C${row_I}" s="62"/><c r="D${row_I}" s="62"/><c r="E${row_I}" s="62"/><c r="F${row_I}" s="62"/>` +
    `<c r="G${row_I}" s="37"/><c r="H${row_I}" s="34"/><c r="I${row_I}" s="35"/><c r="J${row_I}" s="36"/>` +
    `<c r="K${row_I}" s="34"><v>0</v></c><c r="L${row_I}" s="35"/>` +
    `<c r="M${row_I}" s="36"><f>+K${row_I}*$M$${directRow}</f><v>0</v></c>` +
    `</row>`;

  // U
  merges.push(`B${row_U}:F${row_U}`);
  rowsXml +=
    `<row r="${row_U}" ht="20.05" customHeight="1">` +
    `<c r="A${row_U}" s="3"/>` +
    `<c r="B${row_U}" s="61" t="inlineStr"><is><t>U</t></is></c>` +
    `<c r="C${row_U}" s="62"/><c r="D${row_U}" s="62"/><c r="E${row_U}" s="62"/><c r="F${row_U}" s="62"/>` +
    `<c r="G${row_U}" s="37"/><c r="H${row_U}" s="34"/><c r="I${row_U}" s="35"/><c r="J${row_U}" s="36"/>` +
    `<c r="K${row_U}" s="34"><v>0</v></c><c r="L${row_U}" s="35"/>` +
    `<c r="M${row_U}" s="36"><f>+K${row_U}*$M$${directRow}</f><v>0</v></c>` +
    `</row>`;

  // IVA/UTILIDAD (19% IVA sobre Suministro en J, y 19% IVA/Utilidad en Instalación en M)
  merges.push(`B${row_IVA_U}:F${row_IVA_U}`);
  rowsXml +=
    `<row r="${row_IVA_U}" ht="20.05" customHeight="1">` +
    `<c r="A${row_IVA_U}" s="3"/>` +
    `<c r="B${row_IVA_U}" s="61" t="inlineStr"><is><t>IVA/UTILIDAD</t></is></c>` +
    `<c r="C${row_IVA_U}" s="62"/><c r="D${row_IVA_U}" s="62"/><c r="E${row_IVA_U}" s="62"/><c r="F${row_IVA_U}" s="62"/>` +
    `<c r="G${row_IVA_U}" s="37"/>` +
    `<c r="H${row_IVA_U}" s="34"><v>0.19</v></c><c r="I${row_IVA_U}" s="35"/>` +
    `<c r="J${row_IVA_U}" s="36"><f>(H${row_IVA_U}*J${directRow})</f><v>0</v></c>` +
    `<c r="K${row_IVA_U}" s="34"><v>0.19</v></c><c r="L${row_IVA_U}" s="35"/>` +
    `<c r="M${row_IVA_U}" s="36"><f>((K${row_IVA_U}*K${row_U})*M${directRow})</f><v>0</v></c>` +
    `</row>`;

  // TOTAL PARCIAL
  merges.push(`B${row_PARCIAL}:G${row_PARCIAL}`);
  rowsXml +=
    `<row r="${row_PARCIAL}" ht="22.1" customHeight="1">` +
    `<c r="A${row_PARCIAL}" s="38"/>` +
    `<c r="B${row_PARCIAL}" s="69" t="inlineStr"><is><t>TOTAL  PARCIAL</t></is></c>` +
    `<c r="C${row_PARCIAL}" s="70"/><c r="D${row_PARCIAL}" s="70"/><c r="E${row_PARCIAL}" s="70"/><c r="F${row_PARCIAL}" s="70"/><c r="G${row_PARCIAL}" s="71"/>` +
    `<c r="H${row_PARCIAL}" s="39"/><c r="I${row_PARCIAL}" s="39"/>` +
    `<c r="J${row_PARCIAL}" s="40"><f>SUM(J${directRow}:J${row_IVA_U})</f><v>0</v></c>` +
    `<c r="K${row_PARCIAL}" s="39"/><c r="L${row_PARCIAL}" s="39"/>` +
    `<c r="M${row_PARCIAL}" s="40"><f>SUM(M${directRow}:M${row_IVA_U})</f><v>0</v></c>` +
    `</row>`;

  // TOTAL OFERTA S+I
  merges.push(`B${row_TOTAL}:G${row_TOTAL}`);
  merges.push(`H${row_TOTAL}:J${row_TOTAL}`);
  merges.push(`K${row_TOTAL}:M${row_TOTAL}`);
  rowsXml +=
    `<row r="${row_TOTAL}" ht="23.95" customHeight="1">` +
    `<c r="A${row_TOTAL}" s="41"/>` +
    `<c r="B${row_TOTAL}" s="72" t="inlineStr"><is><t>TOTAL OFERTA S+I</t></is></c>` +
    `<c r="C${row_TOTAL}" s="73"/><c r="D${row_TOTAL}" s="73"/><c r="E${row_TOTAL}" s="73"/><c r="F${row_TOTAL}" s="73"/><c r="G${row_TOTAL}" s="74"/>` +
    `<c r="H${row_TOTAL}" s="75"><f>+J${row_PARCIAL}</f><v>0</v></c><c r="I${row_TOTAL}" s="76"/><c r="J${row_TOTAL}" s="77"/>` +
    `<c r="K${row_TOTAL}" s="75"><f>+M${row_PARCIAL}</f><v>0</v></c><c r="L${row_TOTAL}" s="76"/><c r="M${row_TOTAL}" s="77"/>` +
    `</row>`;

  // Spacer row
  rowsXml += `<row r="${row_TOTAL + 1}" ht="31.25" customHeight="1"/>`;

  // CONDICIONES COMERCIALES (C:G labels, H:M answers)
  merges.push(`C${row_COND_HEADER}:G${row_COND_HEADER}`);
  merges.push(`H${row_COND_HEADER}:M${row_COND_HEADER}`);
  rowsXml +=
    `<row r="${row_COND_HEADER}" ht="23.8" customHeight="1">` +
    `<c r="C${row_COND_HEADER}" s="105" t="inlineStr"><is><t>CONDICIONES COMERCIALES</t></is></c>` +
    `<c r="D${row_COND_HEADER}" s="104"/><c r="E${row_COND_HEADER}" s="104"/><c r="F${row_COND_HEADER}" s="104"/><c r="G${row_COND_HEADER}" s="104"/>` +
    `<c r="H${row_COND_HEADER}" s="104" t="inlineStr"><is><t>OFERENTE 1</t></is></c>` +
    `<c r="I${row_COND_HEADER}" s="104"/><c r="J${row_COND_HEADER}" s="104"/><c r="K${row_COND_HEADER}" s="104"/><c r="L${row_COND_HEADER}" s="104"/><c r="M${row_COND_HEADER}" s="104"/>` +
    `</row>`;

  CONDICIONES_COMERCIALES_LABELS.forEach((lbl, idx) => {
    const r = row_COND_HEADER + 1 + idx;
    merges.push(`C${r}:G${r}`);
    merges.push(`H${r}:M${r}`);
    rowsXml +=
      `<row r="${r}" ht="23.8" customHeight="1">` +
      `<c r="C${r}" s="103" t="inlineStr"><is><t>${escapeXml(lbl)}</t></is></c>` +
      `<c r="D${r}" s="103"/><c r="E${r}" s="103"/><c r="F${r}" s="103"/><c r="G${r}" s="103"/>` +
      `<c r="H${r}" s="103"/><c r="I${r}" s="103"/><c r="J${r}" s="103"/><c r="K${r}" s="103"/><c r="L${r}" s="103"/><c r="M${r}" s="103"/>` +
      `</row>`;
  });

  const lastRow = row_COND_HEADER + CONDICIONES_COMERCIALES_LABELS.length;
  const mergeCellsXml = `<mergeCells count="${merges.length}">` + merges.map(m => `<mergeCell ref="${m}"/>`).join('') + `</mergeCells>`;

  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:mc="http://schemas.openxmlformats.org/markup-compatibility/2006" mc:Ignorable="x14ac xr xr2 xr3" xmlns:x14ac="http://schemas.microsoft.com/office/spreadsheetml/2009/9/ac" xmlns:xr="http://schemas.microsoft.com/office/spreadsheetml/2014/revision" xmlns:xr2="http://schemas.microsoft.com/office/spreadsheetml/2015/revision2" xmlns:xr3="http://schemas.microsoft.com/office/spreadsheetml/2016/revision3" xr:uid="{00000000-0001-0000-0000-000000000000}">
<dimension ref="A1:N${lastRow}"/>
<sheetViews><sheetView tabSelected="1" zoomScale="55" zoomScaleNormal="55" workbookViewId="0"><selection activeCell="D9" sqref="D9"/></sheetView></sheetViews>
<sheetFormatPr baseColWidth="10" defaultColWidth="9" defaultRowHeight="14.3" x14ac:dyDescent="0.25"/>
<cols>
  <col min="1" max="1" width="3.75" customWidth="1"/>
  <col min="2" max="2" width="26" customWidth="1"/>
  <col min="3" max="5" width="32.75" customWidth="1"/>
  <col min="6" max="6" width="18.375" customWidth="1"/>
  <col min="7" max="7" width="20.25" customWidth="1"/>
  <col min="8" max="8" width="21" customWidth="1"/>
  <col min="9" max="9" width="28.625" customWidth="1"/>
  <col min="10" max="10" width="32.875" customWidth="1"/>
  <col min="11" max="11" width="21" customWidth="1"/>
  <col min="12" max="12" width="28.625" customWidth="1"/>
  <col min="13" max="13" width="32.875" customWidth="1"/>
</cols>
<sheetData>${rowsXml}</sheetData>
${mergeCellsXml}
<dataValidations count="1"><dataValidation type="list" allowBlank="1" showInputMessage="1" showErrorMessage="1" sqref="L6:M6"><formula1>"MANO DE OBRA,SUM+INST,TODO COSTO"</formula1></dataValidation></dataValidations>
<pageMargins left="0.7" right="0.7" top="0.75" bottom="0.75" header="0.3" footer="0.3"/>
<pageSetup orientation="landscape"/>
<drawing r:id="rId1"/>
</worksheet>`;
}

/**
 * Construye drawing1.xml manteniendo el logo AED en B1:C6 (rId1) y reemplazando
 * el cuadro de texto "LOGO DEL PROYECTO" en D1:F6 por la imagen oficial del proyecto (rId2),
 * centrada y con relación de aspecto exacta (sin distorsión).
 */
function buildDrawingWithProjectLogo(projectLogo: ProjectLogoAsset): {
  drawingXml: string;
  drawingRelsXml: string;
  contentTypesXml: string;
  mediaPath: string;
} {
  // Dimensiones exactas del recuadro D1:F6 en EMUs:
  // Cols D (32.75 -> 2,228,850), E (32.75 -> 2,228,850), F (18.375 -> 1,266,825) => Total 5,724,525 EMU
  // Rows 1..6 (6 * 34pt * 12700 EMU/pt) => Total 2,590,800 EMU
  const colWidthsEmu = [2228850, 2228850, 1266825]; // D (col 3), E (col 4), F (col 5)
  const boxW = colWidthsEmu[0] + colWidthsEmu[1] + colWidthsEmu[2]; // 5,724,525
  const rowH = 34 * 12700; // 431,800 EMU por fila
  const boxH = 6 * rowH;   // 2,590,800 EMU

  // Área máxima interna con margen estético
  const maxW = 3600000;
  const maxH = 2050000;
  const scale = Math.min(maxW / Math.max(projectLogo.width, 1), maxH / Math.max(projectLogo.height, 1));
  const cx = Math.round(projectLogo.width * scale);
  const cy = Math.round(projectLogo.height * scale);

  // Convertir posición X (en EMUs desde el inicio de la columna D) a (col, colOff)
  const emuXToCol = (x: number): { col: number; off: number } => {
    let rem = Math.max(0, x);
    for (let i = 0; i < colWidthsEmu.length; i++) {
      if (rem < colWidthsEmu[i] || i === colWidthsEmu.length - 1) {
        return { col: 3 + i, off: Math.min(rem, colWidthsEmu[i]) };
      }
      rem -= colWidthsEmu[i];
    }
    return { col: 5, off: colWidthsEmu[2] };
  };

  // Convertir posición Y (en EMUs desde el inicio de la fila 1) a (row, rowOff)
  const emuYToRow = (y: number): { row: number; off: number } => {
    const clamped = Math.max(0, Math.min(y, boxH));
    const r = Math.min(5, Math.floor(clamped / rowH));
    return { row: r, off: clamped - r * rowH };
  };

  const startX = Math.max(0, Math.round((boxW - cx) / 2));
  const endX = startX + cx;
  const startY = Math.max(0, Math.round((boxH - cy) / 2));
  const endY = startY + cy;

  const fromColPos = emuXToCol(startX);
  const toColPos = emuXToCol(endX);
  const fromRowPos = emuYToRow(startY);
  const toRowPos = emuYToRow(endY);

  // Extraer únicamente el primer anchor (Logo AED en B1:C6) del drawing original
  const aedAnchorMatch = TEMPLATE_DRAWING_XML.match(/<xdr:twoCellAnchor>[\s\S]*?<\/xdr:twoCellAnchor>/);
  const aedAnchorXml = aedAnchorMatch ? aedAnchorMatch[0] : '';

  const projectPicAnchorXml =
    `<xdr:twoCellAnchor>` +
    `<xdr:from><xdr:col>${fromColPos.col}</xdr:col><xdr:colOff>${fromColPos.off}</xdr:colOff><xdr:row>${fromRowPos.row}</xdr:row><xdr:rowOff>${fromRowPos.off}</xdr:rowOff></xdr:from>` +
    `<xdr:to><xdr:col>${toColPos.col}</xdr:col><xdr:colOff>${toColPos.off}</xdr:colOff><xdr:row>${toRowPos.row}</xdr:row><xdr:rowOff>${toRowPos.off}</xdr:rowOff></xdr:to>` +
    `<xdr:pic>` +
    `<xdr:nvPicPr><xdr:cNvPr id="3" name="${escapeXml('Logo ' + projectLogo.nombre)}"/><xdr:cNvPicPr><a:picLocks noChangeAspect="1" noChangeArrowheads="1"/></xdr:cNvPicPr></xdr:nvPicPr>` +
    `<xdr:blipFill><a:blip xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" r:embed="rId2"/><a:stretch><a:fillRect/></a:stretch></xdr:blipFill>` +
    `<xdr:spPr bwMode="auto"><a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></xdr:spPr>` +
    `</xdr:pic>` +
    `<xdr:clientData/>` +
    `</xdr:twoCellAnchor>`;

  const drawingXml =
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
    `<xdr:wsDr xmlns:xdr="http://schemas.openxmlformats.org/drawingml/2006/spreadsheetDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main">` +
    aedAnchorXml +
    projectPicAnchorXml +
    `</xdr:wsDr>`;

  const mediaFileName = `image2.${projectLogo.ext}`;
  const drawingRelsXml =
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>` +
    `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">` +
    `<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="../media/image1.png"/>` +
    `<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="../media/${mediaFileName}"/>` +
    `</Relationships>`;

  let contentTypesXml = TEMPLATE_CONTENT_TYPES;
  if (projectLogo.ext === 'jpeg' && !contentTypesXml.includes('Extension="jpeg"')) {
    contentTypesXml = contentTypesXml.replace(
      '<Default Extension="png" ContentType="image/png"/>',
      '<Default Extension="png" ContentType="image/png"/><Default Extension="jpeg" ContentType="image/jpeg"/>'
    );
  }

  return {
    drawingXml,
    drawingRelsXml,
    contentTypesXml,
    mediaPath: `xl/media/${mediaFileName}`
  };
}

export function generateLicitacionExcelBlob(
  req: RequerimientoRecord,
  obra: ObraSeleccionada | null,
  budget: Budget | null
): Blob {
  const capitulos: LicitacionCapitulo[] = extractLicitacionData(req, budget);
  if (capitulos.length === 0) {
    throw new Error('El requerimiento no contiene capítulos o insumos para generar la plantilla.');
  }

  const tipoContrato = resolveTipoContratacion(req);
  const resolvedObra = resolveObraMetaFromReq(req, obra);
  const obraNombre = resolvedObra.nombreObra;
  const etapa = resolvedObra.etapa;
  const frente = resolvedObra.macro;
  const todayStr = new Date().toLocaleDateString('es-CO', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric'
  });

  const isSumInst = tipoContrato === 'SUM+INST';
  const sheet1Xml = isSumInst
    ? buildSumInstSheetXml(capitulos, obraNombre, etapa, frente, todayStr)
    : buildSingleOfferSheetXml(capitulos, obraNombre, etapa, frente, todayStr, tipoContrato);

  const stylesXml = isSumInst ? TEMPLATE_SI_STYLES_XML : TEMPLATE_TC_STYLES_XML;
  const projectLogo = resolveProjectLogo(req, obra);

  const zipFiles: Array<{ name: string; data: string | Uint8Array }> = [
    { name: '_rels/.rels', data: TEMPLATE_RELS },
    { name: 'xl/workbook.xml', data: TEMPLATE_WORKBOOK_XML },
    { name: 'xl/_rels/workbook.xml.rels', data: TEMPLATE_WORKBOOK_RELS },
    { name: 'xl/theme/theme1.xml', data: TEMPLATE_THEME_XML },
    { name: 'xl/styles.xml', data: stylesXml },
    { name: 'xl/worksheets/sheet1.xml', data: sheet1Xml },
    { name: 'xl/worksheets/_rels/sheet1.xml.rels', data: TEMPLATE_SHEET_RELS },
    { name: 'xl/media/image1.png', data: base64ToBytes(TEMPLATE_LOGO_B64) }
  ];

  if (projectLogo) {
    const builtDrawing = buildDrawingWithProjectLogo(projectLogo);
    zipFiles.unshift({ name: '[Content_Types].xml', data: builtDrawing.contentTypesXml });
    zipFiles.push(
      { name: 'xl/drawings/drawing1.xml', data: builtDrawing.drawingXml },
      { name: 'xl/drawings/_rels/drawing1.xml.rels', data: builtDrawing.drawingRelsXml },
      { name: builtDrawing.mediaPath, data: base64ToBytes(projectLogo.base64) }
    );
  } else {
    zipFiles.unshift({ name: '[Content_Types].xml', data: TEMPLATE_CONTENT_TYPES });
    zipFiles.push(
      { name: 'xl/drawings/drawing1.xml', data: TEMPLATE_DRAWING_XML },
      { name: 'xl/drawings/_rels/drawing1.xml.rels', data: TEMPLATE_DRAWING_RELS }
    );
  }

  const zipBytes = buildZip(zipFiles);

  return new Blob([zipBytes as any], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
  });
}
