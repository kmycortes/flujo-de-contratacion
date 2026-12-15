import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  RequerimientoRecord,
  ObraSeleccionada,
  Budget,
  ProponenteData,
  MinutaContractState,
  TipoMinuta,
  MinutaChecklistDocument,
  MinutaPolizaConfig,
  AppView
} from '../types';
import { extractLicitacionData, LicitacionCapitulo } from '../utils/licitacionExport';
import { fmtMoney, fmtQty } from '../utils/excelParser';
import { findProveedorMaestro, upsertProveedorMaestro } from '../utils/maestroProveedores';
import { parseCotizacionExcel } from '../utils/cotizacionParser';
import { detectarTerminoReferenciaPorEspecialidad } from '../utils/semanasYTerminosUtils';
import {
  numeroALetrasCOP,
  porcentajeALetras,
  MINUTA_TEMPLATE_LABELS,
  getDefaultPolizasForTipo,
  getInitialChecklist,
  extractItemsContratadosFromComparativo,
  generateMinutaHtmlDocument,
  openMinutaPreviewWindow,
  downloadMinutaWordDoc
} from '../utils/minutaGenerator';
import {
  FileSignature,
  CheckCircle2,
  AlertTriangle,
  Upload,
  FileText,
  Download,
  Printer,
  ShieldCheck,
  Building2,
  UserCheck,
  Calendar,
  DollarSign,
  Lock,
  Unlock,
  ArrowLeft,
  Eye,
  Trash2,
  Sparkles,
  CheckSquare,
  Scale,
  ClipboardCheck,
  Award,
  FileCheck2
} from 'lucide-react';

interface Props {
  activeRequerimiento: RequerimientoRecord | null;
  obra: ObraSeleccionada | null;
  budget: Budget | null;
  onNavigate: (view: AppView) => void;
  onUpdateRequerimiento: (updatedReq: RequerimientoRecord) => void;
}

function normalizeIsoDate(raw?: string | null): string {
  if (!raw) return '';
  const s = String(raw).trim();
  const iso = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (iso) return `${iso[1]}-${iso[2]}-${iso[3]}`;
  const dmy = s.match(/^(\d{2})\/(\d{2})\/(\d{4})/);
  if (dmy) return `${dmy[3]}-${dmy[2]}-${dmy[1]}`;
  return '';
}

function addCalendarDaysIso(isoDate: string, days: number): string {
  const norm = normalizeIsoDate(isoDate);
  if (!norm) return '';
  const [y, m, d] = norm.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  dt.setUTCDate(dt.getUTCDate() + days);
  const ry = dt.getUTCFullYear();
  const rm = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const rd = String(dt.getUTCDate()).padStart(2, '0');
  return `${ry}-${rm}-${rd}`;
}

/**
 * Extrae el cronograma del Requerimiento:
 * - fechaInicio: primera fecha de ejecución entre los ítems (fallback req.fechaInicioMin)
 * - fechaFinEjecucionItems: última fecha de ejecución entre los ítems (fallback req.fechaFinMax)
 * - fechaFinal: última fecha de ejecución + 45 días calendario para liquidación del contrato
 */
function extractCronogramaConLiquidacion(req: RequerimientoRecord | null): {
  fechaInicio: string;
  fechaFinEjecucionItems: string;
  fechaFinal: string;
} {
  if (!req) return { fechaInicio: '', fechaFinEjecucionItems: '', fechaFinal: '' };

  const inicios: string[] = [];
  const fines: string[] = [];

  (req.edtRows || []).forEach(r => {
    const ini = normalizeIsoDate(r.fechaInicio);
    const fin = normalizeIsoDate(r.fechaFin);
    if (ini) inicios.push(ini);
    if (fin) fines.push(fin);
  });

  if (inicios.length === 0) {
    const fallbackIni = normalizeIsoDate(req.fechaInicioMin);
    if (fallbackIni) inicios.push(fallbackIni);
  }
  if (fines.length === 0) {
    const fallbackFin = normalizeIsoDate(req.fechaFinMax);
    if (fallbackFin) fines.push(fallbackFin);
  }

  inicios.sort();
  fines.sort();

  const fechaInicio = inicios[0] || '';
  const fechaFinEjecucionItems = fines[fines.length - 1] || '';
  const fechaFinal = fechaFinEjecucionItems ? addCalendarDaysIso(fechaFinEjecucionItems, 45) : '';

  return { fechaInicio, fechaFinEjecucionItems, fechaFinal };
}

/**
 * Búsqueda en doble dirección para completar los datos del contratista:
 * 1. Maestro de Proveedores (localStorage)
 * 2. Plantilla de Licitación (datos extraídos en ProponenteData)
 */
function resolveContractorFromTwoSources(
  prop: ProponenteData | null,
  fallbackNit?: string,
  fallbackSociedad?: string
): {
  sociedad: string;
  nit: string;
  representanteLegalNombre: string;
  representanteLegalCedula: string;
  direccion: string;
  email: string;
  telefono: string;
  fuente: string;
} {
  const lookupNit = prop?.nit || fallbackNit || '';
  const lookupName = prop?.nombre || fallbackSociedad || '';
  const maestro = lookupNit || lookupName ? findProveedorMaestro(lookupNit, lookupName) : null;

  const pick = (...vals: (string | undefined)[]): string => {
    for (const v of vals) {
      if (v && v.trim()) return v.trim();
    }
    return '';
  };

  const dirRaw = pick(prop?.direccionRepresentanteLegal, maestro?.direccion);
  const ciudadRaw = pick(prop?.ciudad, maestro?.ciudad);
  let direccion = dirRaw;
  if (direccion && ciudadRaw && !direccion.toLowerCase().includes(ciudadRaw.toLowerCase())) {
    direccion = `${direccion} - ${ciudadRaw}`;
  } else if (!direccion && ciudadRaw) {
    direccion = ciudadRaw;
  }

  const tienePlantilla = Boolean(
    prop?.representanteLegalCedula || prop?.direccionRepresentanteLegal || prop?.representanteLegalNombre
  );
  const fuente =
    maestro && tienePlantilla
      ? 'Maestro de Proveedores + Plantilla de Licitación'
      : tienePlantilla
      ? 'Plantilla de Licitación'
      : maestro
      ? 'Maestro de Proveedores'
      : '';

  return {
    sociedad: pick(prop?.nombre, maestro?.razonSocial),
    nit: pick(prop?.nit, maestro?.nit),
    representanteLegalNombre: pick(
      prop?.representanteLegalNombre,
      maestro?.representanteLegalNombre,
      prop?.contactoNombre,
      maestro?.contactoNombre
    ),
    representanteLegalCedula: pick(prop?.representanteLegalCedula, maestro?.representanteLegalCedula),
    direccion,
    email: pick(prop?.emailNotificacion, maestro?.emailFirma),
    telefono: pick(
      prop?.telefonoRepresentanteLegal,
      prop?.telefonoContacto,
      maestro?.telefono,
      maestro?.telefonoContacto
    ),
    fuente
  };
}

function detectTipoMinutaFromContext(
  req: RequerimientoRecord | null,
  prop: ProponenteData | null
): TipoMinuta {
  const tc = prop?.tipoContrato || req?.tipoContratacion;
  if (tc === 'SUM+INST') return 'SUMINISTRO_INSTALACION';
  if (tc === 'MANO DE OBRA') return 'INSTALACION';
  return 'OBRA_CIVIL';
}

function dataUrlToArrayBuffer(dataUrl: string): ArrayBuffer | null {
  try {
    const commaIdx = dataUrl.indexOf(',');
    if (commaIdx < 0) return null;
    const base64 = dataUrl.slice(commaIdx + 1);
    const binary = window.atob(base64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return bytes.buffer;
  } catch {
    return null;
  }
}

/**
 * Auto-incluye en el Checklist los documentos ya cargados durante el proceso:
 * - Ítem 2: Propuesta económica del proponente desde el Cuadro Comparativo
 * - Ítem 4: Cuadro Comparativo aprobado si ya cuenta con las 4 firmas
 * - Ítem 5: Términos de Referencia, planos y anexos técnicos del Requerimiento y Comparativo
 */
function hydrateChecklistWithProcessDocs(
  baseChecklist: MinutaChecklistDocument[],
  req: RequerimientoRecord | null,
  prop: ProponenteData | null
): MinutaChecklistDocument[] {
  const list = baseChecklist && baseChecklist.length === 5 ? baseChecklist : getInitialChecklist();
  if (!req) return list;

  // Recopilar Términos de Referencia y anexos técnicos del Requerimiento
  const tdrDetectado = detectarTerminoReferenciaPorEspecialidad(req);
  const tdrNombre = req.terminoReferenciaNombreArchivo || tdrDetectado?.fileName || '';
  const docsTecnicos: string[] = [];
  if (tdrNombre) {
    docsTecnicos.push(`TDR: ${tdrNombre}`);
  }
  (req.planos || []).forEach(p => {
    if (p.name) {
      docsTecnicos.push(`Plano/Anexo: ${p.name}`);
    }
  });
  const edtSpecsSet = new Set<string>();
  (req.edtRows || []).forEach(r => {
    if (r.edtDetalle?.descripcion) {
      edtSpecsSet.add(`Especificación EDT (${r.edtDetalle.codigoEdt}): ${r.edtDetalle.descripcion}`);
    }
  });
  edtSpecsSet.forEach(s => docsTecnicos.push(s));

  (prop?.documentosAdicionales || []).forEach(d => {
    if (d.nombre) {
      docsTecnicos.push(`Anexo Proponente: ${d.nombre}`);
    }
  });

  const firmasComp = req.cuadroComparativo?.adjudicacion?.firmas || [];
  const compFirmadoCompleto = firmasComp.length >= 4 && firmasComp.every(f => f.firmado);

  return list.map(item => {
    // 2. Propuesta Presentada por el Proponente (desde Comparativo)
    if (item.key === 'propuesta_proponente') {
      const propDoc = prop?.propuestaEconomica;
      if (propDoc?.nombre && (!item.cargado || Boolean(item.origenAutomatico))) {
        return {
          ...item,
          cargado: true,
          fileName: propDoc.nombre,
          fileSize: propDoc.size,
          uploadedAt: propDoc.fecha || item.uploadedAt,
          dataUrl: propDoc.dataUrl || item.dataUrl,
          origenAutomatico: 'Incluido automáticamente desde el Cuadro Comparativo',
          documentosIncluidos: [propDoc.nombre]
        };
      }
    }

    // 4. Copia Firmada del Cuadro Comparativo Aprobado (si ya tiene 4/4 firmas)
    if (item.key === 'comparativo_firmado') {
      if (compFirmadoCompleto && (!item.cargado || Boolean(item.origenAutomatico))) {
        const codigo = req.consecutivoCodigo || 'Comparativo';
        return {
          ...item,
          cargado: true,
          fileName: `Cuadro_Comparativo_Aprobado_${codigo}_(4_Firmas).pdf`,
          uploadedAt: req.cuadroComparativo?.adjudicacion?.fechaAdjudicacion || req.fechaActualizacion || '',
          origenAutomatico: 'Aprobado con 4/4 firmas en el Cuadro Comparativo',
          documentosIncluidos: firmasComp.map(f => `${f.cargo}: ${f.nombre} (Firmado)`)
        };
      }
    }

    // 5. Términos de Referencia y Demás Anexos de la Solicitud (desde Requerimiento)
    if (item.key === 'terminos_anexos') {
      if (docsTecnicos.length > 0 && (!item.cargado || Boolean(item.origenAutomatico))) {
        return {
          ...item,
          cargado: true,
          fileName:
            docsTecnicos.length === 1
              ? docsTecnicos[0]
              : `${docsTecnicos.length} documentos técnicos y TDR incluidos del Requerimiento`,
          uploadedAt: req.fechaActualizacion || req.fechaCreacion || '',
          origenAutomatico: 'Incluido automáticamente desde el Requerimiento',
          documentosIncluidos: docsTecnicos
        };
      }
    }

    return item;
  });
}

export const MinutaContratacionView: React.FC<Props> = ({
  activeRequerimiento,
  obra,
  budget,
  onNavigate,
  onUpdateRequerimiento
}) => {
  // 1. Extraer capítulos e ítems del requerimiento activo
  const capitulos = useMemo<LicitacionCapitulo[]>(() => {
    if (!activeRequerimiento) return [];
    return extractLicitacionData(activeRequerimiento, budget);
  }, [activeRequerimiento, budget]);

  // 2. Identificar proponente adjudicado (o permitir seleccionarlo de los proponentes del comparativo)
  const proponentes = useMemo<ProponenteData[]>(() => {
    return activeRequerimiento?.cuadroComparativo?.proponentes || [];
  }, [activeRequerimiento]);

  const adjudicadoIdFromComp = activeRequerimiento?.cuadroComparativo?.adjudicacion?.proponenteId || null;

  const [selectedProponenteId, setSelectedProponenteId] = useState<string>(() => {
    if (adjudicadoIdFromComp) return adjudicadoIdFromComp;
    return proponentes[0]?.id || '';
  });

  useEffect(() => {
    if (adjudicadoIdFromComp) {
      setSelectedProponenteId(adjudicadoIdFromComp);
    } else if (proponentes.length > 0 && !proponentes.some(p => p.id === selectedProponenteId)) {
      setSelectedProponenteId(proponentes[0].id);
    }
  }, [adjudicadoIdFromComp, proponentes]);

  const selectedProponente = useMemo<ProponenteData | null>(() => {
    return proponentes.find(p => p.id === selectedProponenteId) || null;
  }, [proponentes, selectedProponenteId]);

  // 3. Calcular ítems contratados y valores económicos desde el Comparativo
  const itemsContratados = useMemo(() => {
    return extractItemsContratadosFromComparativo(capitulos, selectedProponente);
  }, [capitulos, selectedProponente]);

  const computeEconomicSummary = (prop: ProponenteData | null) => {
    if (!prop) {
      return {
        isSumInstProp: false,
        costoDirecto: 0,
        subtotalSuministro: 0,
        subtotalInstalacion: 0,
        ivaSuministroPct: 0.19,
        ivaSuministroVal: 0,
        aPct: 0,
        valorA: 0,
        iPct: 0,
        valorI: 0,
        uPct: 0,
        valorU: 0,
        ivaUtilPct: 0.19,
        valorIvaUtil: 0,
        valorAInst: 0,
        valorIInst: 0,
        valorUInst: 0,
        valorIvaUtilInst: 0,
        ivaPlenoPct: 0.19,
        valorIvaPleno: 0,
        totalOfertaAiu: 0,
        totalOfertaSuministro: 0,
        totalOfertaSumInst: 0
      };
    }

    const propItems = extractItemsContratadosFromComparativo(capitulos, prop);
    const costoDirecto = propItems.reduce((acc, r) => acc + (r.valorTotal || 0), 0);

    const isSumInstProp =
      prop.tipoContrato === 'SUM+INST' ||
      Object.keys(prop.cotizacionesInstalacion || {}).length > 0;

    let subtotalSuministro = 0;
    let subtotalInstalacion = 0;
    if (isSumInstProp) {
      capitulos.forEach(cap => {
        cap.items.forEach(item => {
          item.insumos.forEach((ins, idx) => {
            const key = `${cap.codigo}-${item.codigo}-${ins.nombre.trim().toLowerCase()}-${idx}`;
            const cant = ins.solCant || 0;
            subtotalSuministro += (prop.cotizaciones?.[key] || 0) * cant;
            subtotalInstalacion += (prop.cotizacionesInstalacion?.[key] || 0) * cant;
          });
        });
      });
    } else {
      subtotalSuministro = costoDirecto;
    }

    const aPct = prop.aPct || 0;
    const iPct = prop.iPct || 0;
    const uPct = prop.uPct || 0;
    const ivaUtilPct = prop.ivaUtilPct || 0.19;
    const ivaPlenoPct = prop.ivaPlenoPct > 0 ? prop.ivaPlenoPct : 0.19;
    const ivaSuministroPct = prop.ivaSumPct !== undefined ? prop.ivaSumPct : 0.19;

    const valorA = costoDirecto * aPct;
    const valorI = costoDirecto * iPct;
    const valorU = costoDirecto * uPct;
    const valorIvaUtil = valorU * ivaUtilPct;
    const totalOfertaAiu = costoDirecto + valorA + valorI + valorU + valorIvaUtil;

    const valorIvaPleno = costoDirecto * ivaPlenoPct;
    const totalOfertaSuministro = costoDirecto + valorIvaPleno;

    const ivaSuministroVal = subtotalSuministro * ivaSuministroPct;
    const valorAInst = subtotalInstalacion * aPct;
    const valorIInst = subtotalInstalacion * iPct;
    const valorUInst = subtotalInstalacion * uPct;
    const valorIvaUtilInst = valorUInst * ivaUtilPct;
    const totalOfertaSumInst = isSumInstProp
      ? subtotalSuministro + ivaSuministroVal + subtotalInstalacion + valorAInst + valorIInst + valorUInst + valorIvaUtilInst
      : totalOfertaAiu;

    return {
      isSumInstProp,
      costoDirecto,
      subtotalSuministro,
      subtotalInstalacion,
      ivaSuministroPct,
      ivaSuministroVal,
      aPct,
      valorA,
      iPct,
      valorI,
      uPct,
      valorU,
      ivaUtilPct,
      valorIvaUtil,
      valorAInst,
      valorIInst,
      valorUInst,
      valorIvaUtilInst,
      ivaPlenoPct,
      valorIvaPleno,
      totalOfertaAiu,
      totalOfertaSuministro,
      totalOfertaSumInst
    };
  };

  const economicSummary = useMemo(
    () => computeEconomicSummary(selectedProponente),
    [selectedProponente, capitulos]
  );

  const getEconomicsForTipo = (tipo: TipoMinuta, econ: ReturnType<typeof computeEconomicSummary>) => {
    if (tipo === 'SUMINISTRO') {
      return {
        totalNum: econ.totalOfertaSuministro,
        administracionVal: 0,
        imprevistosVal: 0,
        utilidadVal: 0,
        ivaUtilidadVal: 0,
        subtotalSuministro: econ.costoDirecto,
        subtotalInstalacion: 0,
        ivaSuministroPct: econ.ivaPlenoPct,
        ivaSuministroVal: econ.valorIvaPleno
      };
    }
    if (tipo === 'SUMINISTRO_INSTALACION' && econ.isSumInstProp) {
      return {
        totalNum: econ.totalOfertaSumInst,
        administracionVal: econ.valorAInst,
        imprevistosVal: econ.valorIInst,
        utilidadVal: econ.valorUInst,
        ivaUtilidadVal: econ.valorIvaUtilInst,
        subtotalSuministro: econ.subtotalSuministro,
        subtotalInstalacion: econ.subtotalInstalacion,
        ivaSuministroPct: econ.ivaSuministroPct,
        ivaSuministroVal: econ.ivaSuministroVal
      };
    }
    return {
      totalNum: econ.totalOfertaAiu,
      administracionVal: econ.valorA,
      imprevistosVal: econ.valorI,
      utilidadVal: econ.valorU,
      ivaUtilidadVal: econ.valorIvaUtil,
      subtotalSuministro: econ.costoDirecto,
      subtotalInstalacion: 0,
      ivaSuministroPct: econ.ivaSuministroPct,
      ivaSuministroVal: 0
    };
  };

  // 4. Construir o recuperar el estado de la Minuta (con auto-hidratación dual + cronograma +45 días + checklist automático)
  const buildDefaultMinutaState = (
    req: RequerimientoRecord | null,
    prop: ProponenteData | null,
    econ: ReturnType<typeof computeEconomicSummary>
  ): MinutaContractState => {
    const existing = req?.minutaContrato;
    const contractor = resolveContractorFromTwoSources(
      prop,
      existing?.contratistaNit,
      existing?.contratistaSociedad
    );
    const crono = extractCronogramaConLiquidacion(req);

    if (existing) {
      const hydratedChecklist = hydrateChecklistWithProcessDocs(existing.checklist, req, prop);
      return {
        ...existing,
        contratistaSociedad: existing.contratistaSociedad?.trim() || contractor.sociedad,
        contratistaNit: existing.contratistaNit?.trim() || contractor.nit,
        representanteLegalNombre: existing.representanteLegalNombre?.trim() || contractor.representanteLegalNombre,
        representanteLegalCedula: existing.representanteLegalCedula?.trim() || contractor.representanteLegalCedula,
        contratistaDireccion: existing.contratistaDireccion?.trim() || contractor.direccion,
        contratistaEmail: existing.contratistaEmail?.trim() || contractor.email,
        contratistaTelefono: existing.contratistaTelefono?.trim() || contractor.telefono,
        fechaInicio: existing.fechaInicio?.trim() || crono.fechaInicio,
        fechaFinEjecucionItems: existing.fechaFinEjecucionItems?.trim() || crono.fechaFinEjecucionItems,
        fechaFinal: existing.fechaFinal?.trim() || crono.fechaFinal,
        checklist: hydratedChecklist
      };
    }

    const defaultTipo: TipoMinuta = detectTipoMinutaFromContext(req, prop);
    const econTipo = getEconomicsForTipo(defaultTipo, econ);
    const defaultAnticipo = defaultTipo === 'OBRA_CIVIL' ? 30 : 5;
    const defaultCortes = defaultTipo === 'OBRA_CIVIL' ? 70 : 85;
    const now = new Date();
    const meses = [
      'enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio',
      'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'
    ];

    return {
      tipoMinuta: defaultTipo,
      numeroContrato: req?.consecutivoCodigo ? `BVTO – ${req.consecutivoCodigo}` : 'BVTO – ',
      contratistaSociedad: contractor.sociedad,
      contratistaNit: contractor.nit,
      representanteLegalNombre: contractor.representanteLegalNombre,
      representanteLegalCedula: contractor.representanteLegalCedula,
      contratistaDireccion: contractor.direccion,
      contratistaEmail: contractor.email,
      contratistaTelefono: contractor.telefono,
      fechaInicio: crono.fechaInicio,
      fechaFinEjecucionItems: crono.fechaFinEjecucionItems,
      fechaFinal: crono.fechaFinal,
      objetoContrato: req?.objetoContrato || req?.nombre || '',
      alcanceContrato: req?.alcance || '',
      valorTotalNumero: econTipo.totalNum,
      valorTotalLetras: numeroALetrasCOP(econTipo.totalNum),
      costoDirecto: econ.costoDirecto,
      administracionPct: econ.aPct,
      administracionVal: econTipo.administracionVal,
      imprevistosPct: econ.iPct,
      imprevistosVal: econTipo.imprevistosVal,
      utilidadPct: econ.uPct,
      utilidadVal: econTipo.utilidadVal,
      ivaUtilidadPct: econ.ivaUtilPct,
      ivaUtilidadVal: econTipo.ivaUtilidadVal,
      subtotalSuministro: econTipo.subtotalSuministro,
      subtotalInstalacion: econTipo.subtotalInstalacion,
      ivaSuministroPct: econTipo.ivaSuministroPct,
      ivaSuministroVal: econTipo.ivaSuministroVal,
      ivaPlenoPct: econ.ivaPlenoPct,
      ivaPlenoVal: econ.valorIvaPleno,
      anticipoPorcentajeNum: defaultAnticipo,
      anticipoPorcentajeLetras: porcentajeALetras(defaultAnticipo),
      cortesPorcentajeNum: defaultCortes,
      cortesPorcentajeLetras: porcentajeALetras(defaultCortes),
      diasCortesObra: 21,
      retencionGarantiaPct: 10,
      polizas: getDefaultPolizasForTipo(defaultTipo),
      diaFirma: String(now.getDate()).padStart(2, '0'),
      mesFirma: meses[now.getMonth()],
      anioFirma: String(now.getFullYear()),
      estadoMinuta: 'edicion',
      checklist: hydrateChecklistWithProcessDocs(getInitialChecklist(), req, prop)
    };
  };

  const [minuta, setMinuta] = useState<MinutaContractState>(() =>
    buildDefaultMinutaState(activeRequerimiento, selectedProponente, economicSummary)
  );

  const [notification, setNotification] = useState<{
    type: 'success' | 'warning' | 'info';
    message: string;
  } | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const contractorExcelInputRef = useRef<HTMLInputElement | null>(null);
  const [activeChecklistItemId, setActiveChecklistItemId] = useState<string | null>(null);

  // Cuando cambia el requerimiento activo o el proponente, sincronizar/hidratar estado (sin sobrescribir datos ya diligenciados manualmente)
  useEffect(() => {
    if (!activeRequerimiento) return;
    let cancelled = false;
    const base = buildDefaultMinutaState(activeRequerimiento, selectedProponente, economicSummary);
    setMinuta(base);

    // Si existía una minuta guardada con campos clave en blanco y la hidratación logró completarlos, persistir automáticamente
    const existing = activeRequerimiento.minutaContrato;
    if (existing) {
      const filledMissing =
        (!existing.representanteLegalCedula?.trim() && Boolean(base.representanteLegalCedula?.trim())) ||
        (!existing.contratistaDireccion?.trim() && Boolean(base.contratistaDireccion?.trim())) ||
        (!existing.representanteLegalNombre?.trim() && Boolean(base.representanteLegalNombre?.trim())) ||
        (!existing.fechaInicio?.trim() && Boolean(base.fechaInicio?.trim())) ||
        (!existing.fechaFinal?.trim() && Boolean(base.fechaFinal?.trim()));
      if (filledMissing) {
        onUpdateRequerimiento({
          ...activeRequerimiento,
          minutaContrato: base
        });
      }
    }

    // Si faltan Cédula o Dirección pero el proponente tiene su Plantilla Excel almacenada en dataUrl, re-leerla automáticamente
    const needsExcelLookup =
      (!base.representanteLegalCedula?.trim() || !base.contratistaDireccion?.trim()) &&
      selectedProponente?.propuestaEconomica?.dataUrl &&
      /\.xlsx?$/i.test(selectedProponente.propuestaEconomica.nombre || '');

    if (needsExcelLookup && selectedProponente?.propuestaEconomica?.dataUrl) {
      const ab = dataUrlToArrayBuffer(selectedProponente.propuestaEconomica.dataUrl);
      if (ab) {
        parseCotizacionExcel(ab, capitulos)
          .then(pi => {
            if (cancelled || !pi) return;
            const dirFromExcel = (pi.direccionRepresentanteLegal || pi.ciudad || '').trim();
            const fullDir =
              dirFromExcel && pi.ciudad && !dirFromExcel.toLowerCase().includes(pi.ciudad.toLowerCase())
                ? `${dirFromExcel} - ${pi.ciudad}`
                : dirFromExcel;
            setMinuta(prev => ({
              ...prev,
              representanteLegalNombre:
                prev.representanteLegalNombre?.trim() || pi.representanteLegalNombre || pi.contactoNombre || '',
              representanteLegalCedula:
                prev.representanteLegalCedula?.trim() || pi.representanteLegalCedula || '',
              contratistaDireccion: prev.contratistaDireccion?.trim() || fullDir,
              contratistaEmail: prev.contratistaEmail?.trim() || pi.emailNotificacion || '',
              contratistaTelefono:
                prev.contratistaTelefono?.trim() || pi.telefonoRepresentanteLegal || pi.telefonoContacto || ''
            }));
          })
          .catch(() => {
            // Ignorar si el Excel no se puede parsear en segundo plano
          });
      }
    }

    return () => {
      cancelled = true;
    };
  }, [activeRequerimiento?.id, selectedProponente?.id]);

  // Guardar cambios en el requerimiento activo
  const persistMinuta = (
    updatedMinuta: MinutaContractState,
    overrideFlowStatus?: RequerimientoRecord['flowStatus'],
    overrideContratacionStatus?: RequerimientoRecord['contratacionStatus'],
    updatedProponentes?: ProponenteData[]
  ) => {
    setMinuta(updatedMinuta);
    if (!activeRequerimiento) return;
    onUpdateRequerimiento({
      ...activeRequerimiento,
      flowStatus: overrideFlowStatus || activeRequerimiento.flowStatus,
      contratacionStatus: overrideContratacionStatus || activeRequerimiento.contratacionStatus,
      cuadroComparativo:
        updatedProponentes && activeRequerimiento.cuadroComparativo
          ? {
              ...activeRequerimiento.cuadroComparativo,
              proponentes: updatedProponentes
            }
          : activeRequerimiento.cuadroComparativo,
      minutaContrato: updatedMinuta,
      fechaActualizacion: new Date().toISOString().split('T')[0]
    });
  };

  // Importar datos faltantes del contratista directamente desde la Plantilla de Licitación (.xlsx)
  const handleImportContractorFromExcel = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    try {
      const pi = await parseCotizacionExcel(file, capitulos);
      const dirRaw = (pi.direccionRepresentanteLegal || '').trim();
      const ciudadRaw = (pi.ciudad || '').trim();
      let direccionCompleta = dirRaw;
      if (direccionCompleta && ciudadRaw && !direccionCompleta.toLowerCase().includes(ciudadRaw.toLowerCase())) {
        direccionCompleta = `${direccionCompleta} - ${ciudadRaw}`;
      } else if (!direccionCompleta && ciudadRaw) {
        direccionCompleta = ciudadRaw;
      }

      // Actualizar también el ProponenteData en el Cuadro Comparativo si corresponde
      const updatedProponentes =
        selectedProponente && activeRequerimiento?.cuadroComparativo?.proponentes
          ? activeRequerimiento.cuadroComparativo.proponentes.map(p =>
              p.id !== selectedProponente.id
                ? p
                : {
                    ...p,
                    nombre: pi.nombre || p.nombre,
                    nit: pi.nit || p.nit,
                    representanteLegalNombre: pi.representanteLegalNombre || p.representanteLegalNombre,
                    representanteLegalCedula: pi.representanteLegalCedula || p.representanteLegalCedula,
                    direccionRepresentanteLegal: pi.direccionRepresentanteLegal || p.direccionRepresentanteLegal,
                    telefonoRepresentanteLegal: pi.telefonoRepresentanteLegal || p.telefonoRepresentanteLegal,
                    ciudad: pi.ciudad || p.ciudad,
                    emailNotificacion: pi.emailNotificacion || p.emailNotificacion,
                    telefonoContacto: pi.telefonoContacto || p.telefonoContacto,
                    contactoNombre: pi.contactoNombre || p.contactoNombre
                  }
            )
          : undefined;

      const updated: MinutaContractState = {
        ...minuta,
        contratistaSociedad: pi.nombre || minuta.contratistaSociedad,
        contratistaNit: pi.nit || minuta.contratistaNit,
        representanteLegalNombre:
          pi.representanteLegalNombre || pi.contactoNombre || minuta.representanteLegalNombre,
        representanteLegalCedula: pi.representanteLegalCedula || minuta.representanteLegalCedula,
        contratistaDireccion: direccionCompleta || minuta.contratistaDireccion,
        contratistaEmail: pi.emailNotificacion || minuta.contratistaEmail,
        contratistaTelefono:
          pi.telefonoRepresentanteLegal || pi.telefonoContacto || minuta.contratistaTelefono
      };

      persistMinuta(updated, undefined, undefined, updatedProponentes);
      setNotification({
        type: 'success',
        message: `Datos legales del contratista completados desde "${file.name}" y guardados en el Maestro de Proveedores (C.C.: ${pi.representanteLegalCedula || 'N/A'}, Dirección: ${direccionCompleta || 'N/A'}).`
      });
      setTimeout(() => setNotification(null), 6000);
    } catch (err: any) {
      alert(err?.message || 'No se pudieron leer los datos del contratista desde la plantilla Excel.');
    }
  };

  // Sincronizar datos del proponente (Maestro + Plantilla), cronograma (+45 días), economía y checklist con un clic
  const handleSyncFromComparativo = async (targetProp: ProponenteData | null, targetTipo?: TipoMinuta) => {
    if (!targetProp) return;
    const econForProp = computeEconomicSummary(targetProp);
    const tipo = targetTipo || minuta.tipoMinuta;
    const econTipo = getEconomicsForTipo(tipo, econForProp);
    const contractor = resolveContractorFromTwoSources(targetProp);
    const crono = extractCronogramaConLiquidacion(activeRequerimiento);
    const hydratedChecklist = hydrateChecklistWithProcessDocs(minuta.checklist, activeRequerimiento, targetProp);

    // Fallback: si aún falta cédula o dirección pero el proponente tiene dataUrl de Excel, re-leer
    let repNombre = contractor.representanteLegalNombre || minuta.representanteLegalNombre;
    let repCedula = contractor.representanteLegalCedula || minuta.representanteLegalCedula;
    let dir = contractor.direccion || minuta.contratistaDireccion;
    let email = contractor.email || minuta.contratistaEmail;
    let tel = contractor.telefono || minuta.contratistaTelefono;

    if ((!repCedula || !dir) && targetProp.propuestaEconomica?.dataUrl && /\.xlsx?$/i.test(targetProp.propuestaEconomica.nombre || '')) {
      const ab = dataUrlToArrayBuffer(targetProp.propuestaEconomica.dataUrl);
      if (ab) {
        try {
          const pi = await parseCotizacionExcel(ab, capitulos);
          repNombre = repNombre || pi.representanteLegalNombre || pi.contactoNombre || '';
          repCedula = repCedula || pi.representanteLegalCedula || '';
          const dRaw = (pi.direccionRepresentanteLegal || pi.ciudad || '').trim();
          dir =
            dir ||
            (dRaw && pi.ciudad && !dRaw.toLowerCase().includes(pi.ciudad.toLowerCase())
              ? `${dRaw} - ${pi.ciudad}`
              : dRaw);
          email = email || pi.emailNotificacion || '';
          tel = tel || pi.telefonoRepresentanteLegal || pi.telefonoContacto || '';
        } catch {
          // Ignorar fallo de lectura secundaria
        }
      }
    }

    const defaultAnticipo = tipo === 'OBRA_CIVIL' ? 30 : 5;
    const defaultCortes = tipo === 'OBRA_CIVIL' ? 70 : 85;

    const updated: MinutaContractState = {
      ...minuta,
      tipoMinuta: tipo,
      contratistaSociedad: contractor.sociedad || minuta.contratistaSociedad,
      contratistaNit: contractor.nit || minuta.contratistaNit,
      representanteLegalNombre: repNombre,
      representanteLegalCedula: repCedula,
      contratistaDireccion: dir,
      contratistaEmail: email,
      contratistaTelefono: tel,
      fechaInicio: crono.fechaInicio || minuta.fechaInicio,
      fechaFinEjecucionItems: crono.fechaFinEjecucionItems || minuta.fechaFinEjecucionItems,
      fechaFinal: crono.fechaFinal || minuta.fechaFinal,
      objetoContrato: activeRequerimiento?.objetoContrato || activeRequerimiento?.nombre || minuta.objetoContrato,
      alcanceContrato: activeRequerimiento?.alcance || minuta.alcanceContrato,
      valorTotalNumero: econTipo.totalNum,
      valorTotalLetras: numeroALetrasCOP(econTipo.totalNum),
      costoDirecto: econForProp.costoDirecto,
      administracionPct: econForProp.aPct,
      administracionVal: econTipo.administracionVal,
      imprevistosPct: econForProp.iPct,
      imprevistosVal: econTipo.imprevistosVal,
      utilidadPct: econForProp.uPct,
      utilidadVal: econTipo.utilidadVal,
      ivaUtilidadPct: econForProp.ivaUtilPct,
      ivaUtilidadVal: econTipo.ivaUtilidadVal,
      subtotalSuministro: econTipo.subtotalSuministro,
      subtotalInstalacion: econTipo.subtotalInstalacion,
      ivaSuministroPct: econTipo.ivaSuministroPct,
      ivaSuministroVal: econTipo.ivaSuministroVal,
      ivaPlenoPct: econForProp.ivaPlenoPct,
      ivaPlenoVal: econForProp.valorIvaPleno,
      anticipoPorcentajeNum: defaultAnticipo,
      anticipoPorcentajeLetras: porcentajeALetras(defaultAnticipo),
      cortesPorcentajeNum: defaultCortes,
      cortesPorcentajeLetras: porcentajeALetras(defaultCortes),
      polizas: getDefaultPolizasForTipo(tipo),
      checklist: hydratedChecklist
    };

    persistMinuta(updated);
    setNotification({
      type: 'info',
      message: `Datos sincronizados desde "${targetProp.nombre}" (Maestro + Plantilla), cronograma con +45 días de liquidación y anexos del proceso.`
    });
    setTimeout(() => setNotification(null), 5000);
  };

  // Cambio de formato de minuta (1 de los 4 archivos de public/)
  const handleChangeTipoMinuta = (newTipo: TipoMinuta) => {
    const econTipo = getEconomicsForTipo(newTipo, economicSummary);
    const totalNum = econTipo.totalNum;
    const defaultAnticipo = newTipo === 'OBRA_CIVIL' ? 30 : 5;
    const defaultCortes = newTipo === 'OBRA_CIVIL' ? 70 : 85;

    const updated: MinutaContractState = {
      ...minuta,
      tipoMinuta: newTipo,
      valorTotalNumero: totalNum > 0 ? totalNum : minuta.valorTotalNumero,
      valorTotalLetras: numeroALetrasCOP(totalNum > 0 ? totalNum : minuta.valorTotalNumero),
      costoDirecto: economicSummary.costoDirecto,
      administracionPct: economicSummary.aPct,
      administracionVal: econTipo.administracionVal,
      imprevistosPct: economicSummary.iPct,
      imprevistosVal: econTipo.imprevistosVal,
      utilidadPct: economicSummary.uPct,
      utilidadVal: econTipo.utilidadVal,
      ivaUtilidadPct: economicSummary.ivaUtilPct,
      ivaUtilidadVal: econTipo.ivaUtilidadVal,
      subtotalSuministro: econTipo.subtotalSuministro,
      subtotalInstalacion: econTipo.subtotalInstalacion,
      ivaSuministroPct: econTipo.ivaSuministroPct,
      ivaSuministroVal: econTipo.ivaSuministroVal,
      ivaPlenoPct: economicSummary.ivaPlenoPct,
      ivaPlenoVal: economicSummary.valorIvaPleno,
      anticipoPorcentajeNum: defaultAnticipo,
      anticipoPorcentajeLetras: porcentajeALetras(defaultAnticipo),
      cortesPorcentajeNum: defaultCortes,
      cortesPorcentajeLetras: porcentajeALetras(defaultCortes),
      polizas: getDefaultPolizasForTipo(newTipo)
    };
    persistMinuta(updated);
  };

  const handleFieldChange = <K extends keyof MinutaContractState>(
    field: K,
    value: MinutaContractState[K]
  ) => {
    const updated: MinutaContractState = {
      ...minuta,
      [field]: value
    };
    if (field === 'valorTotalNumero') {
      updated.valorTotalLetras = numeroALetrasCOP(Number(value) || 0);
    }
    if (field === 'anticipoPorcentajeNum') {
      const ant = Number(value) || 0;
      updated.anticipoPorcentajeLetras = porcentajeALetras(ant);
    }
    if (field === 'cortesPorcentajeNum') {
      const cor = Number(value) || 0;
      updated.cortesPorcentajeLetras = porcentajeALetras(cor);
    }
    // Persistir automáticamente los datos legales editados en el Maestro de Proveedores
    const contractorFields: (keyof MinutaContractState)[] = [
      'contratistaSociedad',
      'contratistaNit',
      'representanteLegalNombre',
      'representanteLegalCedula',
      'contratistaDireccion',
      'contratistaEmail',
      'contratistaTelefono'
    ];
    if (contractorFields.includes(field) && (updated.contratistaNit || updated.contratistaSociedad)) {
      upsertProveedorMaestro({
        nit: updated.contratistaNit,
        razonSocial: updated.contratistaSociedad,
        representanteLegalNombre: updated.representanteLegalNombre,
        representanteLegalCedula: updated.representanteLegalCedula,
        direccion: updated.contratistaDireccion,
        emailFirma: updated.contratistaEmail,
        telefono: updated.contratistaTelefono
      });
    }
    persistMinuta(updated);
  };

  const handleTogglePoliza = (polId: string) => {
    const updatedPolizas = minuta.polizas.map(p =>
      p.id === polId ? { ...p, activa: !p.activa } : p
    );
    persistMinuta({ ...minuta, polizas: updatedPolizas });
  };

  const handleUpdatePolizaField = (
    polId: string,
    field: keyof MinutaPolizaConfig,
    value: string | number | boolean
  ) => {
    const updatedPolizas = minuta.polizas.map(p =>
      p.id === polId ? { ...p, [field]: value } : p
    );
    persistMinuta({ ...minuta, polizas: updatedPolizas });
  };

  // Paso 1 del Coordinador: Emitir Copia Preliminar de la Minuta para Revisión
  const handleEmitirCopiaPreliminar = () => {
    const nowStr =
      new Date().toLocaleDateString('es-CO') +
      ' ' +
      new Date().toLocaleTimeString('es-CO', { hour: '2-digit', minute: '2-digit' });
    const updated: MinutaContractState = {
      ...minuta,
      estadoMinuta:
        minuta.estadoMinuta === 'edicion' ? 'preliminar_emitida' : minuta.estadoMinuta,
      fechaPreliminar: nowStr
    };
    persistMinuta(updated);
    const html = generateMinutaHtmlDocument(updated, itemsContratados, true);
    openMinutaPreviewWindow(html);
    setNotification({
      type: 'info',
      message: 'Copia preliminar de la minuta emitida con campos resaltados para revisión del Coordinador de Contratación.'
    });
    setTimeout(() => setNotification(null), 5000);
  };

  // Paso 2 del Coordinador: Generar Documento Organizado para la Firma y Activar Checklist
  const handleActivarDocumentoParaFirma = () => {
    if (!minuta.contratistaSociedad.trim() || !minuta.contratistaNit.trim()) {
      alert('Por favor diligencie al menos la Razón Social y el NIT del Contratista antes de generar el documento definitivo para la firma.');
      return;
    }
    if (!minuta.objetoContrato.trim()) {
      alert('Por favor diligencie el Objeto del Contrato (Cláusula Primera).');
      return;
    }

    const nowStr =
      new Date().toLocaleDateString('es-CO') +
      ' ' +
      new Date().toLocaleTimeString('es-CO', { hour: '2-digit', minute: '2-digit' });

    const updated: MinutaContractState = {
      ...minuta,
      estadoMinuta:
        minuta.estadoMinuta === 'legalizado' ? 'legalizado' : 'lista_para_firma',
      fechaListaFirma: nowStr
    };
    persistMinuta(updated);

    const html = generateMinutaHtmlDocument(updated, itemsContratados, false);
    openMinutaPreviewWindow(html);

    setNotification({
      type: 'success',
      message: '¡Documento definitivo generado para firma! Se ha activado el Checklist obligatorio de los 5 documentos excluyentes para legalizar el contrato.'
    });
    setTimeout(() => setNotification(null), 6000);
  };

  // Manejo del Checklist Excluyente de 5 Documentos
  const isChecklistUnlocked =
    minuta.estadoMinuta === 'lista_para_firma' || minuta.estadoMinuta === 'legalizado';

  const handleTriggerChecklistUpload = (itemId: string) => {
    if (!isChecklistUnlocked) {
      alert('Primero debes activar el botón "Generar Documento Organizado para la Firma" para habilitar la carga del Checklist de legalización.');
      return;
    }
    setActiveChecklistItemId(itemId);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
      fileInputRef.current.click();
    }
  };

  const handleChecklistFileSelected = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !activeChecklistItemId) return;

    const nowStr =
      new Date().toLocaleDateString('es-CO') +
      ' ' +
      new Date().toLocaleTimeString('es-CO', { hour: '2-digit', minute: '2-digit' });

    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = typeof reader.result === 'string' ? reader.result : undefined;
      const updatedChecklist = minuta.checklist.map(item => {
        if (item.id !== activeChecklistItemId) return item;
        return {
          ...item,
          fileName: file.name,
          fileSize: file.size,
          uploadedAt: nowStr,
          dataUrl: file.size <= 3 * 1024 * 1024 ? dataUrl : undefined,
          origenAutomatico: undefined,
          documentosIncluidos: undefined,
          cargado: true
        };
      });

      const updated: MinutaContractState = {
        ...minuta,
        checklist: updatedChecklist
      };
      persistMinuta(updated);
      setActiveChecklistItemId(null);
    };
    reader.readAsDataURL(file);
  };

  const handleRemoveChecklistDoc = (itemId: string) => {
    const target = minuta.checklist.find(c => c.id === itemId);
    if (!target) return;
    if (!confirm(`¿Deseas remover el documento cargado en "${target.titulo}"?`)) return;

    const updatedChecklist = minuta.checklist.map(item => {
      if (item.id !== itemId) return item;
      return {
        ...item,
        fileName: undefined,
        fileSize: undefined,
        uploadedAt: undefined,
        dataUrl: undefined,
        origenAutomatico: undefined,
        documentosIncluidos: undefined,
        cargado: false
      };
    });

    // Si se quita uno de los 5 documentos excluyentes, no puede permanecer en estado 'legalizado'
    const nextEstado =
      minuta.estadoMinuta === 'legalizado' ? 'lista_para_firma' : minuta.estadoMinuta;

    persistMinuta(
      {
        ...minuta,
        estadoMinuta: nextEstado,
        checklist: updatedChecklist
      },
      nextEstado === 'lista_para_firma' ? 'approved' : undefined,
      nextEstado === 'lista_para_firma' ? 'approved' : undefined
    );
  };

  const completedChecklistCount = useMemo(() => {
    return (minuta.checklist || []).filter(c => c.cargado).length;
  }, [minuta.checklist]);

  const allFiveUploaded = completedChecklistCount === 5;

  // Paso Final Excluyente: Dar por terminado el proceso ("Legalizado")
  const handleFinalizarLegalizacion = () => {
    if (!allFiveUploaded) {
      alert(
        `Los 5 documentos del checklist son excluyentes. Actualmente se han cargado ${completedChecklistCount} de 5 documentos. Hasta que no se suban todos, no se puede dar por terminado el proceso.`
      );
      return;
    }

    const nowStr =
      new Date().toLocaleDateString('es-CO') +
      ' ' +
      new Date().toLocaleTimeString('es-CO', { hour: '2-digit', minute: '2-digit' });

    const updated: MinutaContractState = {
      ...minuta,
      estadoMinuta: 'legalizado',
      fechaLegalizacion: nowStr
    };

    persistMinuta(updated, 'legalizado', 'legalizado');

    setNotification({
      type: 'success',
      message: `¡Proceso de contratación 100% terminado! El requerimiento ${activeRequerimiento?.consecutivoCodigo || ''} ha cambiado a estado "Legalizado".`
    });
  };

  if (!activeRequerimiento) {
    return (
      <div className="max-w-5xl mx-auto px-4 py-12">
        <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center space-y-4 shadow-xs">
          <div className="w-14 h-14 rounded-2xl bg-amber-50 border border-amber-200 text-amber-600 flex items-center justify-center mx-auto">
            <FileSignature className="w-7 h-7" />
          </div>
          <h2 className="text-lg font-black text-slate-900">
            No hay ningún requerimiento seleccionado
          </h2>
          <p className="text-xs text-slate-500 max-w-md mx-auto">
            Selecciona primero un requerimiento desde el Tablero Principal o desde el Cuadro Comparativo para diligenciar su minuta contractual y el checklist de legalización.
          </p>
          <div className="pt-2 flex justify-center gap-3">
            <button
              type="button"
              onClick={() => onNavigate('tablero')}
              className="px-5 py-2.5 bg-[#1a3560] text-white rounded-xl text-xs font-bold hover:bg-[#0f2340] cursor-pointer"
            >
              Ir al Tablero Principal
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6 pb-20">
      {/* Hidden File Input for Checklist */}
      <input
        ref={fileInputRef}
        type="file"
        accept=".pdf,.doc,.docx,.xls,.xlsx,.zip,.png,.jpg,.jpeg"
        onChange={handleChecklistFileSelected}
        className="hidden"
      />
      {/* Hidden File Input for Contractor Data from Plantilla de Licitación (.xlsx) */}
      <input
        ref={contractorExcelInputRef}
        type="file"
        accept=".xlsx,.xls"
        onChange={handleImportContractorFromExcel}
        className="hidden"
      />

      {/* Top Banner */}
      <div className="bg-gradient-to-r from-[#0f2340] via-[#1a3560] to-[#156082] rounded-2xl p-6 text-white shadow-xl border border-blue-900">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-400/20 text-amber-300 border border-amber-400/30 text-xs font-black">
                <FileSignature className="w-3.5 h-3.5" />
                Paso 5 · Elaboración de Minuta y Checklist de Legalización
              </span>
              <span className="px-2.5 py-1 rounded bg-white/10 font-mono text-xs font-bold text-amber-200">
                {activeRequerimiento.consecutivoCodigo}
              </span>
              {minuta.estadoMinuta === 'legalizado' ? (
                <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-emerald-500 text-slate-950 text-xs font-black">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  ESTADO: LEGALIZADO
                </span>
              ) : minuta.estadoMinuta === 'lista_para_firma' ? (
                <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-blue-400 text-slate-950 text-xs font-black">
                  <FileCheck2 className="w-3.5 h-3.5" />
                  DOCUMENTO LISTO PARA FIRMA (CHECKLIST ACTIVO)
                </span>
              ) : minuta.estadoMinuta === 'preliminar_emitida' ? (
                <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-amber-300 text-slate-950 text-xs font-black">
                  <Eye className="w-3.5 h-3.5" />
                  COPIA PRELIMINAR EMITIDA EN REVISIÓN
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-slate-700 text-slate-200 text-xs font-bold">
                  Diligenciamiento de Campos Resaltados
                </span>
              )}
            </div>
            <h1 className="text-xl sm:text-2xl font-black text-white">
              {activeRequerimiento.nombre} — {activeRequerimiento.obraNombre}
            </h1>
            <p className="text-xs text-blue-100 max-w-3xl">
              Diligencia los campos resaltados en amarillo de las 4 minutas oficiales de <strong>PROMOTORA BARLOVENTO DEL MAR S.A.S.</strong> alimentados desde el Cuadro Comparativo, emite la copia preliminar para revisión del Coordinador de Contratación, genera el documento final para firma y completa los 5 soportes excluyentes del checklist.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleEmitirCopiaPreliminar}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-black transition-all shadow-md cursor-pointer"
              title="Genera vista e impresión de la Copia Preliminar con los campos resaltados en amarillo para revisión del Coordinador"
            >
              <Eye className="w-4 h-4" />
              1. Emitir Copia Preliminar (Revisión)
            </button>

            <button
              type="button"
              onClick={handleActivarDocumentoParaFirma}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-black transition-all shadow-md cursor-pointer"
              title="Genera el documento limpio organizado para la firma y activa el Checklist obligatorio"
            >
              <FileSignature className="w-4 h-4" />
              2. Generar Documento para Firma y Activar Checklist
            </button>
          </div>
        </div>
      </div>

      {notification && (
        <div
          className={`p-4 rounded-xl border flex items-center justify-between text-xs font-bold ${
            notification.type === 'success'
              ? 'bg-emerald-50 border-emerald-300 text-emerald-900'
              : notification.type === 'warning'
              ? 'bg-amber-50 border-amber-300 text-amber-900'
              : 'bg-blue-50 border-blue-300 text-blue-900'
          }`}
        >
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{notification.message}</span>
          </div>
          <button
            type="button"
            onClick={() => setNotification(null)}
            className="text-slate-500 hover:text-slate-800 font-black px-2"
          >
            ✕
          </button>
        </div>
      )}

      {/* Selector de Formato de Minuta (los 4 archivos .docx de public/) y Proponente del Comparativo */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-100 pb-4">
          <div>
            <h2 className="text-sm font-black text-[#1a3560] uppercase tracking-wide flex items-center gap-2">
              <FileText className="w-4 h-4 text-blue-600" />
              Paso A: Selección del Formato de Minuta (`public/`) y Proponente Adjudicado
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Selecciona uno de los 4 modelos oficiales de contrato en la carpeta <code className="bg-slate-100 px-1 rounded">public/</code> y sincroniza los datos del proponente del comparativo.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => downloadMinutaWordDoc(minuta, itemsContratados, true)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-300 text-xs font-bold cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              Descargar Preliminar (.doc)
            </button>
            <button
              type="button"
              onClick={() => downloadMinutaWordDoc(minuta, itemsContratados, false)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-blue-50 hover:bg-blue-100 text-[#1a3560] border border-blue-200 text-xs font-bold cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              Descargar Definitiva Firma (.doc)
            </button>
          </div>
        </div>

        {/* 4 Tarjetas de Formatos de Minuta */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {(Object.keys(MINUTA_TEMPLATE_LABELS) as TipoMinuta[]).map(tipo => {
            const info = MINUTA_TEMPLATE_LABELS[tipo];
            const isSelected = minuta.tipoMinuta === tipo;
            return (
              <button
                key={tipo}
                type="button"
                onClick={() => handleChangeTipoMinuta(tipo)}
                className={`text-left p-3.5 rounded-xl border transition-all cursor-pointer flex flex-col justify-between ${
                  isSelected
                    ? 'bg-blue-50/90 border-[#1a3560] ring-2 ring-[#1a3560]/20 shadow-xs'
                    : 'bg-slate-50/60 border-slate-200 hover:bg-slate-100'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded bg-[#1a3560] text-amber-300">
                      {tipo.replace('_', ' ')}
                    </span>
                    {isSelected && <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />}
                  </div>
                  <div className="text-xs font-black text-slate-900 leading-snug mt-1">
                    {info.descripcionCorta}
                  </div>
                </div>
                <div className="mt-2 pt-2 border-t border-slate-200/70 text-[10px] font-mono text-slate-500 truncate" title={info.nombreArchivo}>
                  📄 {info.nombreArchivo}
                </div>
              </button>
            );
          })}
        </div>

        {/* Proponente del Comparativo */}
        <div className="bg-slate-50 rounded-xl p-4 border border-slate-200 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex-1 space-y-1">
            <label className="block text-[11px] font-black uppercase text-slate-700">
              Proponente Seleccionado del Cuadro Comparativo ({proponentes.length} disponibles)
            </label>
            {proponentes.length === 0 ? (
              <div className="text-xs text-amber-700 font-semibold">
                Aún no hay proponentes cargados en el Cuadro Comparativo de este requerimiento. Puedes diligenciar los campos manualmente o cargar las ofertas en el Paso 4.
              </div>
            ) : (
              <div className="flex flex-wrap items-center gap-3">
                <select
                  value={selectedProponenteId}
                  onChange={e => {
                    const newId = e.target.value;
                    setSelectedProponenteId(newId);
                    const found = proponentes.find(p => p.id === newId) || null;
                    if (found) {
                      handleSyncFromComparativo(found);
                    }
                  }}
                  className="text-xs font-bold border border-slate-300 rounded-lg px-3 py-2 bg-white text-slate-900 min-w-[280px]"
                >
                  {proponentes.map(p => (
                    <option key={p.id} value={p.id}>
                      {p.nombre} — NIT: {p.nit || 'S/N'} ({p.tipoContrato || 'TODO COSTO'})
                      {p.id === adjudicadoIdFromComp ? ' ★ ADJUDICADO' : ''}
                    </option>
                  ))}
                </select>

                <button
                  type="button"
                  onClick={() => handleSyncFromComparativo(selectedProponente)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#1a3560] hover:bg-[#0f2340] text-white text-xs font-bold cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5 text-amber-300" />
                  Sincronizar Datos y Precios Unitarios del Proponente
                </button>

                <button
                  type="button"
                  onClick={() => contractorExcelInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-900 border border-emerald-300 text-xs font-bold cursor-pointer"
                  title="Lee la hoja INFORMACIÓN CONTRATISTA de la Plantilla de Licitación (.xlsx) y guarda los datos en el Maestro de Proveedores"
                >
                  <Upload className="w-3.5 h-3.5 text-emerald-700" />
                  Completar desde Plantilla (.xlsx)
                </button>
              </div>
            )}
          </div>

          {selectedProponente && (
            <div className="text-right bg-white px-4 py-2.5 rounded-lg border border-slate-200 shrink-0">
              <span className="text-[10px] font-bold uppercase text-slate-400 block">
                Valor Calculado en Comparativo
              </span>
              <span className="text-base font-mono font-black text-emerald-700">
                {fmtMoney(getEconomicsForTipo(minuta.tipoMinuta, economicSummary).totalNum)}
              </span>
              <span className="block text-[10px] text-slate-500">
                Costo Directo: {fmtMoney(economicSummary.costoDirecto)} ({itemsContratados.length} ítems)
              </span>
            </div>
          )}
        </div>
      </div>

      {/* Formulario de Campos Resaltados en el Documento */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Columna Izquierda: Campos Resaltados en la Minuta (7 cols) */}
        <div className="lg:col-span-7 space-y-6">
          {/* 1. Cuadro Resumen y Datos del Contratista */}
          <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-xs font-black uppercase tracking-wider text-[#1a3560] flex items-center gap-2">
                <UserCheck className="w-4 h-4 text-amber-500" />
                1. Campos Resaltados en Encabezado, Cuadro Resumen y Firmas
              </h3>
              <span className="px-2 py-0.5 rounded bg-yellow-200 text-yellow-900 text-[10px] font-extrabold border border-yellow-400">
                Resaltados en Amarillo [XXX]
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">
                  Número de Contrato (<code className="text-amber-700">BVTO – XXX-XX</code>) *
                </label>
                <input
                  type="text"
                  value={minuta.numeroContrato}
                  onChange={e => handleFieldChange('numeroContrato', e.target.value)}
                  placeholder="Ej: BVTO – BE5-116-002"
                  className="w-full px-3 py-2 text-xs font-mono font-bold border border-amber-300 bg-yellow-50/60 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1a3560]"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">
                  Sociedad Contratista (Razón Social) *
                </label>
                <input
                  type="text"
                  value={minuta.contratistaSociedad}
                  onChange={e => handleFieldChange('contratistaSociedad', e.target.value)}
                  placeholder="Nombre o Razón Social de la empresa"
                  className="w-full px-3 py-2 text-xs font-bold border border-amber-300 bg-yellow-50/60 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1a3560]"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">
                  NIT del Contratista *
                </label>
                <input
                  type="text"
                  value={minuta.contratistaNit}
                  onChange={e => handleFieldChange('contratistaNit', e.target.value)}
                  placeholder="Ej: 901.078.795-1"
                  className="w-full px-3 py-2 text-xs font-mono font-bold border border-amber-300 bg-yellow-50/60 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1a3560]"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">
                  Nombre del Representante Legal (Contratista) *
                </label>
                <input
                  type="text"
                  value={minuta.representanteLegalNombre}
                  onChange={e => handleFieldChange('representanteLegalNombre', e.target.value)}
                  placeholder="Nombre completo del Representante Legal"
                  className="w-full px-3 py-2 text-xs font-bold border border-amber-300 bg-yellow-50/60 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1a3560]"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">
                  Cédula de Ciudadanía del Representante Legal *
                </label>
                <input
                  type="text"
                  value={minuta.representanteLegalCedula}
                  onChange={e => handleFieldChange('representanteLegalCedula', e.target.value)}
                  placeholder="No. de documento de identidad"
                  className="w-full px-3 py-2 text-xs font-mono font-bold border border-amber-300 bg-yellow-50/60 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1a3560]"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">
                  Dirección de Notificación (Cláusula 33 Domicilio) *
                </label>
                <input
                  type="text"
                  value={minuta.contratistaDireccion}
                  onChange={e => handleFieldChange('contratistaDireccion', e.target.value)}
                  placeholder="Dirección física del Contratista"
                  className="w-full px-3 py-2 text-xs font-medium border border-amber-300 bg-yellow-50/60 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1a3560]"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">
                  Correo Electrónico Notificación / Zoho Sign
                </label>
                <input
                  type="email"
                  value={minuta.contratistaEmail || ''}
                  onChange={e => handleFieldChange('contratistaEmail', e.target.value)}
                  placeholder="correo@contratista.com"
                  className="w-full px-3 py-2 text-xs font-medium border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1a3560]"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">
                  Teléfono de Contacto
                </label>
                <input
                  type="text"
                  value={minuta.contratistaTelefono || ''}
                  onChange={e => handleFieldChange('contratistaTelefono', e.target.value)}
                  placeholder="Teléfono móvil / fijo"
                  className="w-full px-3 py-2 text-xs font-medium border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1a3560]"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">
                  Fecha de Inicio (Cuadro Resumen) *
                </label>
                <input
                  type="date"
                  value={minuta.fechaInicio}
                  onChange={e => handleFieldChange('fechaInicio', e.target.value)}
                  className="w-full px-3 py-2 text-xs font-bold border border-amber-300 bg-yellow-50/60 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1a3560]"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">
                  Fecha Final (Cuadro Resumen) *
                </label>
                <input
                  type="date"
                  value={minuta.fechaFinal}
                  onChange={e => handleFieldChange('fechaFinal', e.target.value)}
                  className="w-full px-3 py-2 text-xs font-bold border border-amber-300 bg-yellow-50/60 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1a3560]"
                />
                {minuta.fechaFinEjecucionItems && (
                  <p className="text-[10px] text-blue-800 font-semibold mt-1">
                    Última fecha de ejecución ítems: {minuta.fechaFinEjecucionItems} + 45 días calendario (liquidación).
                  </p>
                )}
              </div>
            </div>

            {/* Fecha de Firma Cláusula 34 */}
            <div className="pt-2 border-t border-slate-100 grid grid-cols-3 gap-3">
              <div>
                <label className="block text-[10px] font-bold text-slate-600 mb-1">
                  Día de Firma (Cartagena)
                </label>
                <input
                  type="text"
                  value={minuta.diaFirma}
                  onChange={e => handleFieldChange('diaFirma', e.target.value)}
                  className="w-full px-2.5 py-1.5 text-xs font-bold border border-amber-300 bg-yellow-50/60 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-[10px] font-bold text-slate-600 mb-1">
                  Mes de Firma
                </label>
                <input
                  type="text"
                  value={minuta.mesFirma}
                  onChange={e => handleFieldChange('mesFirma', e.target.value)}
                  className="w-full px-2.5 py-1.5 text-xs font-bold border border-amber-300 bg-yellow-50/60 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-[10px] font-bold text-slate-600 mb-1">
                  Año de Firma
                </label>
                <input
                  type="text"
                  value={minuta.anioFirma}
                  onChange={e => handleFieldChange('anioFirma', e.target.value)}
                  className="w-full px-2.5 py-1.5 text-xs font-bold border border-slate-200 rounded-lg"
                />
              </div>
            </div>
          </div>

          {/* 2. Cláusula Primera (Objeto y Alcance) */}
          <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-4">
            <h3 className="text-xs font-black uppercase tracking-wider text-[#1a3560] border-b border-slate-100 pb-3">
              2. Cláusula Primera: Objeto (“ ”) y Parágrafo Quinto: Alcance (“ ”)
            </h3>

            <div className="space-y-3">
              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">
                  Objeto del Contrato (en proyecto Baia Kristal - Cartagena) *
                </label>
                <textarea
                  rows={2}
                  value={minuta.objetoContrato}
                  onChange={e => handleFieldChange('objetoContrato', e.target.value)}
                  placeholder="Ej: Suministro e instalación de concreto de 3500 PSI impermeabilizado para vigas de cimentación..."
                  className="w-full px-3 py-2 text-xs font-medium border border-amber-300 bg-yellow-50/60 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1a3560]"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">
                  Parágrafo Quinto — Alcance Detallado *
                </label>
                <textarea
                  rows={3}
                  value={minuta.alcanceContrato}
                  onChange={e => handleFieldChange('alcanceContrato', e.target.value)}
                  placeholder="Descripción del alcance técnico del contrato..."
                  className="w-full px-3 py-2 text-xs font-medium border border-amber-300 bg-yellow-50/60 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1a3560]"
                />
              </div>
            </div>
          </div>

          {/* 3. Cláusula Tercera (Valor y Tabla AIU / IVA) y Cláusula Cuarta (Forma de Pago) */}
          <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-4">
            <h3 className="text-xs font-black uppercase tracking-wider text-[#1a3560] border-b border-slate-100 pb-3 flex items-center gap-2">
              <DollarSign className="w-4 h-4 text-emerald-600" />
              3. Cláusula Tercera (Valor) y Cláusula Cuarta (Forma de Pago)
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">
                  Valor Total del Contrato ($ COP) *
                </label>
                <input
                  type="number"
                  value={minuta.valorTotalNumero}
                  onChange={e => handleFieldChange('valorTotalNumero', Number(e.target.value))}
                  className="w-full px-3 py-2 text-xs font-mono font-black border border-amber-300 bg-yellow-50/60 rounded-lg"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">
                  Valor en Letras (PESOS M/CTE) *
                </label>
                <input
                  type="text"
                  value={minuta.valorTotalLetras}
                  onChange={e => handleFieldChange('valorTotalLetras', e.target.value)}
                  className="w-full px-3 py-2 text-xs font-bold border border-amber-300 bg-yellow-50/60 rounded-lg"
                />
              </div>
            </div>

            {/* Resumen de tabla de valor */}
            <div className="bg-slate-50 rounded-xl p-3.5 border border-slate-200 text-xs space-y-1.5">
              <div className="font-bold text-slate-700 text-[11px] uppercase mb-1">
                Desglose en Tabla de Cláusula Tercera (
                {minuta.tipoMinuta === 'SUMINISTRO'
                  ? 'IVA Incluido'
                  : minuta.tipoMinuta === 'SUMINISTRO_INSTALACION' && (minuta.subtotalInstalacion || 0) > 0
                  ? 'Suministro IVA 19% + Instalación AIU'
                  : 'AIU Incluido'}
                ):
              </div>
              {minuta.tipoMinuta === 'SUMINISTRO' ? (
                <div className="grid grid-cols-3 gap-2 font-mono text-xs">
                  <div>Subtotal: <strong>{fmtMoney(minuta.subtotalSuministro)}</strong></div>
                  <div>IVA ({(minuta.ivaPlenoPct * 100).toFixed(0)}%): <strong>{fmtMoney(minuta.ivaPlenoVal)}</strong></div>
                  <div>Total: <strong className="text-emerald-700">{fmtMoney(minuta.valorTotalNumero)}</strong></div>
                </div>
              ) : minuta.tipoMinuta === 'SUMINISTRO_INSTALACION' && (minuta.subtotalInstalacion || 0) > 0 ? (
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 font-mono text-[11px]">
                  <div>Subtotal Suministro: <strong>{fmtMoney(minuta.subtotalSuministro)}</strong></div>
                  <div>IVA Suministro ({((minuta.ivaSuministroPct ?? 0.19) * 100).toFixed(0)}%): <strong>{fmtMoney(minuta.ivaSuministroVal || 0)}</strong></div>
                  <div>Subtotal Instalación: <strong>{fmtMoney(minuta.subtotalInstalacion || 0)}</strong></div>
                  <div>Admin ({(minuta.administracionPct * 100).toFixed(1)}%): <strong>{fmtMoney(minuta.administracionVal)}</strong></div>
                  <div>Imprev ({(minuta.imprevistosPct * 100).toFixed(1)}%): <strong>{fmtMoney(minuta.imprevistosVal)}</strong></div>
                  <div>Utilidad ({(minuta.utilidadPct * 100).toFixed(1)}%): <strong>{fmtMoney(minuta.utilidadVal)}</strong></div>
                  <div>IVA s/Util ({(minuta.ivaUtilidadPct * 100).toFixed(0)}%): <strong>{fmtMoney(minuta.ivaUtilidadVal)}</strong></div>
                  <div className="col-span-2">Total Contrato: <strong className="text-emerald-700">{fmtMoney(minuta.valorTotalNumero)}</strong></div>
                </div>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 font-mono text-[11px]">
                  <div>Costo Directo: <strong>{fmtMoney(minuta.costoDirecto)}</strong></div>
                  <div>Admin ({(minuta.administracionPct * 100).toFixed(1)}%): <strong>{fmtMoney(minuta.administracionVal)}</strong></div>
                  <div>Imprev ({(minuta.imprevistosPct * 100).toFixed(1)}%): <strong>{fmtMoney(minuta.imprevistosVal)}</strong></div>
                  <div>Utilidad ({(minuta.utilidadPct * 100).toFixed(1)}%): <strong>{fmtMoney(minuta.utilidadVal)}</strong></div>
                  <div>IVA s/Util ({(minuta.ivaUtilidadPct * 100).toFixed(0)}%): <strong>{fmtMoney(minuta.ivaUtilidadVal)}</strong></div>
                  <div>Total: <strong className="text-emerald-700">{fmtMoney(minuta.valorTotalNumero)}</strong></div>
                </div>
              )}
            </div>

            {/* Forma de Pago */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2">
              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">
                  % Anticipo (Acta de Inicio)
                </label>
                <input
                  type="number"
                  value={minuta.anticipoPorcentajeNum}
                  onChange={e => handleFieldChange('anticipoPorcentajeNum', Number(e.target.value))}
                  className="w-full px-3 py-2 text-xs font-bold border border-amber-300 bg-yellow-50/60 rounded-lg"
                />
                <span className="text-[10px] text-slate-500 block mt-0.5">
                  {minuta.anticipoPorcentajeLetras}
                </span>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">
                  % Cortes de Obra (Actas)
                </label>
                <input
                  type="number"
                  value={minuta.cortesPorcentajeNum}
                  onChange={e => handleFieldChange('cortesPorcentajeNum', Number(e.target.value))}
                  className="w-full px-3 py-2 text-xs font-bold border border-amber-300 bg-yellow-50/60 rounded-lg"
                />
                <span className="text-[10px] text-slate-500 block mt-0.5">
                  {minuta.cortesPorcentajeLetras}
                </span>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">
                   Periodicidad Cortes (Días)
                </label>
                <input
                  type="number"
                  value={minuta.diasCortesObra}
                  onChange={e => handleFieldChange('diasCortesObra', Number(e.target.value))}
                  className="w-full px-3 py-2 text-xs font-bold border border-slate-200 rounded-lg"
                />
                <span className="text-[10px] text-slate-500 block mt-0.5">
                  Retención garantía: {minuta.retencionGarantiaPct}%
                </span>
              </div>
            </div>
          </div>

          {/* 4. Cláusula Séptima (Garantías / Pólizas) */}
          <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-3">
            <h3 className="text-xs font-black uppercase tracking-wider text-[#1a3560] border-b border-slate-100 pb-3 flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-blue-600" />
              4. Cláusula Séptima: Garantías / Pólizas (DELIMA MARSH S.A.)
            </h3>

            <div className="space-y-2">
              {minuta.polizas.map(pol => (
                <div
                  key={pol.id}
                  className={`p-3 rounded-xl border text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2 ${
                    pol.activa ? 'bg-slate-50 border-slate-200' : 'bg-slate-100/50 border-slate-200 opacity-60'
                  }`}
                >
                  <label className="flex items-start gap-2 cursor-pointer flex-1">
                    <input
                      type="checkbox"
                      checked={pol.activa}
                      onChange={() => handleTogglePoliza(pol.id)}
                      className="mt-0.5 rounded border-slate-300"
                    />
                    <div>
                      <div className="font-bold text-slate-900">{pol.nombre}</div>
                      <div className="text-[11px] text-slate-600">
                        Cuantía: <strong>{pol.porcentajeTexto}</strong> • {pol.vigenciaTexto}
                      </div>
                    </div>
                  </label>
                  <input
                    type="text"
                    value={pol.porcentajeTexto}
                    onChange={e => handleUpdatePolizaField(pol.id, 'porcentajeTexto', e.target.value)}
                    className="px-2.5 py-1 text-[11px] font-bold border border-amber-300 bg-yellow-50/70 rounded-lg sm:w-48"
                    title="Editar cuantía resaltada"
                  />
                </div>
              ))}
            </div>
          </div>

          {/* 5. Tabla Anexo 1: Cantidades y Precios Unitarios del Comparativo */}
          <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-3">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-xs font-black uppercase tracking-wider text-[#1a3560]">
                5. Anexo 1 — Cantidades y Unitarios del Cuadro Comparativo ({itemsContratados.length} ítems)
              </h3>
              <span className="text-[11px] font-bold text-emerald-700">
                Costo Directo: {fmtMoney(minuta.costoDirecto)}
              </span>
            </div>

            <div className="overflow-x-auto max-h-64 border border-slate-200 rounded-xl">
              <table className="w-full text-left text-[11px]">
                <thead className="bg-[#1a3560] text-white uppercase text-[10px]">
                  <tr>
                    <th className="py-2 px-3">Ítem / Cap</th>
                    <th className="py-2 px-3">Descripción Insumo / Actividad</th>
                    <th className="py-2 px-2 text-center">Und</th>
                    <th className="py-2 px-3 text-right">Cant.</th>
                    <th className="py-2 px-3 text-right">Vr. Unitario</th>
                    <th className="py-2 px-3 text-right">Vr. Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {itemsContratados.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-6 text-center text-slate-400">
                        Sin ítems cotizados en el comparativo para este proponente.
                      </td>
                    </tr>
                  ) : (
                    itemsContratados.map((it, idx) => (
                      <tr key={idx} className="hover:bg-slate-50">
                        <td className="py-2 px-3 font-mono text-[10px] text-slate-600">
                          {it.itemCodigo}
                        </td>
                        <td className="py-2 px-3 font-semibold text-slate-900">
                          {it.descripcion}
                        </td>
                        <td className="py-2 px-2 text-center text-slate-600">{it.unidad}</td>
                        <td className="py-2 px-3 text-right font-mono">{fmtQty(it.cantidad)}</td>
                        <td className="py-2 px-3 text-right font-mono font-bold text-amber-900 bg-yellow-50">
                          {fmtMoney(it.valorUnitario)}
                        </td>
                        <td className="py-2 px-3 text-right font-mono font-black text-slate-900">
                          {fmtMoney(it.valorTotal)}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        {/* Columna Derecha: Flujo de Emisión + Checklist Excluyente de 5 Documentos (5 cols) */}
        <div className="lg:col-span-5 space-y-6">
          {/* Panel de Acciones del Coordinador de Contratación */}
          <div className="bg-white rounded-2xl border-2 border-[#1a3560] p-5 shadow-md space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-black text-[#1a3560] uppercase tracking-wide flex items-center gap-2">
                <ClipboardCheck className="w-4 h-4 text-amber-500" />
                 Revisión y Activación por Coordinador
              </h3>
            </div>

            <div className="space-y-3 text-xs">
              {/* Paso 1: Copia Preliminar */}
              <div className="p-3.5 rounded-xl bg-amber-50/70 border border-amber-200 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-black text-amber-950">
                    Paso 1: Copia Preliminar para Revisión
                  </span>
                  {minuta.fechaPreliminar && (
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-amber-200 text-amber-900">
                      Emitida: {minuta.fechaPreliminar}
                    </span>
                  )}
                </div>
                <p className="text-[11px] text-amber-900/80">
                  Emite la minuta preliminar con todos los campos resaltados en amarillo para validación del Coordinador de Contratación.
                </p>
                <div className="flex items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={handleEmitirCopiaPreliminar}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 bg-amber-400 hover:bg-amber-300 text-slate-950 rounded-lg font-black text-xs transition-all cursor-pointer"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    Ver / Imprimir Copia Preliminar
                  </button>
                  <button
                    type="button"
                    onClick={() => downloadMinutaWordDoc(minuta, itemsContratados, true)}
                    className="px-3 py-2 bg-white hover:bg-amber-100 text-amber-900 border border-amber-300 rounded-lg font-bold text-xs cursor-pointer"
                    title="Descargar borrador preliminar en Word (.doc)"
                  >
                    <Download className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {/* Paso 2: Generar Documento Organizado para la Firma y Activar Checklist */}
              <div className="p-3.5 rounded-xl bg-blue-50/80 border border-blue-200 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-black text-[#1a3560]">
                    Paso 2: Documento Organizado para Firma
                  </span>
                  {minuta.fechaListaFirma && (
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-emerald-200 text-emerald-900">
                      Activado: {minuta.fechaListaFirma}
                    </span>
                  )}
                </div>
                <p className="text-[11px] text-slate-600">
                  Una vez revisada la copia preliminar, genera la minuta definitiva limpia para firma electrónica (Zoho Sign) y <strong>activa el Checklist excluyente</strong>.
                </p>
                <div className="flex items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={handleActivarDocumentoParaFirma}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2.5 bg-[#1a3560] hover:bg-[#0f2340] text-white rounded-lg font-black text-xs transition-all cursor-pointer shadow-xs"
                  >
                    <FileSignature className="w-3.5 h-3.5 text-amber-300" />
                    Generar Documento para Firma y Activar Checklist
                  </button>
                  <button
                    type="button"
                    onClick={() => downloadMinutaWordDoc(minuta, itemsContratados, false)}
                    className="px-3 py-2.5 bg-white hover:bg-blue-100 text-[#1a3560] border border-blue-300 rounded-lg font-bold text-xs cursor-pointer"
                    title="Descargar documento definitivo en Word (.doc)"
                  >
                    <Download className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* CHECKLIST EXCLUYENTE DE 5 DOCUMENTOS */}
          <div
            className={`bg-white rounded-2xl border-2 p-5 shadow-md space-y-4 transition-all ${
              isChecklistUnlocked
                ? 'border-emerald-600'
                : 'border-slate-300 opacity-80'
            }`}
          >
            <div className="flex items-start justify-between gap-2 border-b border-slate-100 pb-3">
              <div>
                <div className="flex items-center gap-2">
                  {isChecklistUnlocked ? (
                    <Unlock className="w-4 h-4 text-emerald-600" />
                  ) : (
                    <Lock className="w-4 h-4 text-slate-400" />
                  )}
                  <h3 className="text-sm font-black text-slate-900 uppercase tracking-wide">
                    Checklist Excluyente de Legalización (5/5)
                  </h3>
                </div>
                <p className="text-[11px] text-slate-500 mt-1">
                  Todos los 5 documentos siguientes son <strong>estrictamente excluyentes</strong>. Hasta que no se suba cada uno de ellos no se puede dar por terminado el proceso.
                </p>
              </div>

              <span
                className={`px-2.5 py-1 rounded-full text-xs font-black shrink-0 ${
                  allFiveUploaded
                    ? 'bg-emerald-100 text-emerald-800 border border-emerald-300'
                    : 'bg-amber-100 text-amber-800 border border-amber-300'
                }`}
              >
                {completedChecklistCount} / 5 Cargados
              </span>
            </div>

            {!isChecklistUnlocked && (
              <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-[11px] text-amber-900 font-semibold flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                <span>
                  Haz clic arriba en <strong>&quot;Generar Documento para Firma y Activar Checklist&quot;</strong> para habilitar la carga de los 5 documentos.
                </span>
              </div>
            )}

            {/* Barra de progreso */}
            <div className="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden">
              <div
                className={`h-full transition-all duration-300 ${
                  allFiveUploaded ? 'bg-emerald-500' : 'bg-[#1a3560]'
                }`}
                style={{ width: `${(completedChecklistCount / 5) * 100}%` }}
              />
            </div>

            {/* Los 5 ítems del Checklist */}
            <div className="space-y-3">
              {minuta.checklist.map(item => (
                <div
                  key={item.id}
                  className={`p-3.5 rounded-xl border transition-all ${
                    item.cargado
                      ? 'bg-emerald-50/60 border-emerald-300'
                      : 'bg-slate-50 border-slate-200'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-start gap-2.5">
                      <div
                        className={`w-5 h-5 rounded-md flex items-center justify-center mt-0.5 shrink-0 font-black text-xs ${
                          item.cargado
                            ? 'bg-emerald-600 text-white'
                            : 'bg-slate-200 text-slate-600'
                        }`}
                      >
                        {item.cargado ? '✓' : '!'}
                      </div>
                      <div>
                        <div className="text-xs font-black text-slate-900">
                          {item.titulo}
                        </div>
                        <p className="text-[10.5px] text-slate-500 leading-snug mt-0.5">
                          {item.descripcion}
                        </p>
                      </div>
                    </div>

                    <span
                      className={`text-[10px] font-extrabold px-2 py-0.5 rounded shrink-0 ${
                        item.cargado
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-red-100 text-red-700'
                      }`}
                    >
                      {item.cargado ? 'CARGADO' : 'PENDIENTE'}
                    </span>
                  </div>

                  {item.cargado && item.fileName ? (
                    <div className="mt-2.5 pt-2 border-t border-emerald-200/80 space-y-2 text-[11px]">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0 flex-1 text-emerald-950 font-semibold">
                          <div className="truncate" title={item.fileName}>
                            📎 {item.fileName}
                          </div>
                          {item.origenAutomatico && (
                            <span className="inline-flex items-center gap-1 mt-1 px-2 py-0.5 rounded-full bg-blue-100 text-blue-900 border border-blue-200 text-[9.5px] font-bold">
                              ⚡ {item.origenAutomatico}
                            </span>
                          )}
                          {item.uploadedAt && (
                            <span className="text-[10px] text-slate-500 block mt-0.5">
                              Fecha registro: {item.uploadedAt}
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => handleTriggerChecklistUpload(item.id)}
                            className="px-2 py-1 rounded bg-white border border-slate-300 text-slate-700 hover:bg-slate-100 text-[10px] font-bold cursor-pointer"
                          >
                            Reemplazar
                          </button>
                          <button
                            type="button"
                            onClick={() => handleRemoveChecklistDoc(item.id)}
                            className="p-1 rounded bg-red-50 text-red-600 hover:bg-red-100 cursor-pointer"
                            title="Eliminar archivo"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                      {item.documentosIncluidos && item.documentosIncluidos.length > 1 && (
                        <ul className="bg-white/80 rounded-lg border border-emerald-200/80 px-2.5 py-1.5 space-y-0.5 text-[10px] text-slate-700">
                          {item.documentosIncluidos.map((docLabel, dIdx) => (
                            <li key={dIdx} className="truncate" title={docLabel}>
                              • {docLabel}
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  ) : (
                    <div className="mt-2.5">
                      <button
                        type="button"
                        disabled={!isChecklistUnlocked}
                        onClick={() => handleTriggerChecklistUpload(item.id)}
                        className={`w-full inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg text-xs font-bold transition-all ${
                          isChecklistUnlocked
                            ? 'bg-white hover:bg-blue-50 text-[#1a3560] border border-dashed border-[#1a3560] cursor-pointer'
                            : 'bg-slate-100 text-slate-400 border border-slate-200 cursor-not-allowed'
                        }`}
                      >
                        <Upload className="w-3.5 h-3.5" />
                        Subir Documento Obligatorio
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>

            {/* Botón Final Excluyente: Dar por terminado el proceso ("Legalizado") */}
            <div className="pt-3 border-t border-slate-200">
              {minuta.estadoMinuta === 'legalizado' ? (
                <div className="p-4 rounded-xl bg-emerald-600 text-white text-center space-y-1 shadow-md">
                  <div className="flex items-center justify-center gap-2 font-black text-sm">
                    <Award className="w-5 h-5 text-amber-300" />
                    PROCESO TERMINADO — CONTRATO LEGALIZADO
                  </div>
                  <p className="text-[11px] text-emerald-100">
                    Legalizado el {minuta.fechaLegalizacion}. Los 5 documentos obligatorios reposan en el expediente contractual.
                  </p>
                </div>
              ) : (
                <button
                  type="button"
                  disabled={!allFiveUploaded}
                  onClick={handleFinalizarLegalizacion}
                  className={`w-full py-3.5 px-4 rounded-xl font-black text-xs uppercase tracking-wider flex items-center justify-center gap-2 transition-all shadow-md ${
                    allFiveUploaded
                      ? 'bg-emerald-600 hover:bg-emerald-500 text-white cursor-pointer active:scale-98'
                      : 'bg-slate-200 text-slate-500 cursor-not-allowed'
                  }`}
                >
                  {allFiveUploaded ? (
                    <>
                      <CheckSquare className="w-4 h-4" />
                      Dar por Terminado el Proceso (Marcar como Legalizado)
                    </>
                  ) : (
                    <>
                      <Lock className="w-4 h-4" />
                      Bloqueado — Faltan {5 - completedChecklistCount} documento(s) por subir
                    </>
                  )}
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

