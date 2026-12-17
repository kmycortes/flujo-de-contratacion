import React, { useState, useMemo } from 'react';
import {
  RequerimientoRecord,
  ObraSeleccionada,
  Budget
} from '../types';
import {
  extractLicitacionData,
  downloadLicitacionExcel,
  getPlantillaLicitacionMeta,
  LicitacionCapitulo
} from '../utils/licitacionExport';
import { resolveTipoContratacion } from '../utils/excelGenerator';
import { resolveProjectLogo, resolveObraMetaFromReq } from '../utils/projectLogosData';
import { fmtMoney, fmtQty } from '../utils/excelParser';
import {
  detectarTerminoReferenciaPorEspecialidad,
  downloadTerminoReferenciaExcel
} from '../utils/semanasYTerminosUtils';
import {
  X,
  FileSpreadsheet,
  FileText,
  Download,
  Printer,
  CheckCircle2,
  Building,
  Calendar,
  Layers,
  ShieldCheck,
  Tag,
  AlertCircle,
  HelpCircle,
  ChevronRight,
  Sparkles,
  Paperclip,
  Check,
  Copy,
  Info,
  Globe,
  ExternalLink
} from 'lucide-react';
import { FormularioWebModal } from './FormularioWebModal';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  req: RequerimientoRecord | null;
  obra: ObraSeleccionada | null;
  budget: Budget | null;
  onUpdateRequerimiento?: (updated: RequerimientoRecord) => void;
}

export const ExportablesModal: React.FC<Props> = ({
  isOpen,
  onClose,
  req,
  obra,
  budget,
  onUpdateRequerimiento
}) => {
  const [activeTab, setActiveTab] = useState<'pdf' | 'excel' | 'web'>('pdf');
  const [isWebFormModalOpen, setIsWebFormModalOpen] = useState(false);
  const [isExportingExcel, setIsExportingExcel] = useState(false);
  const [excelSuccess, setExcelSuccess] = useState(false);
  const [copiedNotification, setCopiedNotification] = useState(false);

  // Extract structured chapters & items
  const capitulosData = useMemo<LicitacionCapitulo[]>(() => {
    if (!req) return [];
    return extractLicitacionData(req, budget);
  }, [req, budget]);

  const totalItemsCount = useMemo(() => {
    return capitulosData.reduce((acc, cap) => acc + cap.items.length, 0);
  }, [capitulosData]);

  const totalInsumosCount = useMemo(() => {
    return capitulosData.reduce(
      (acc, cap) => acc + cap.items.reduce((iAcc, item) => iAcc + item.insumos.length, 0),
      0
    );
  }, [capitulosData]);

  if (!isOpen || !req) return null;

  const trEspecialidadFile = detectarTerminoReferenciaPorEspecialidad(req);
  const tipoContratacion = resolveTipoContratacion(req);
  const plantillaMeta = getPlantillaLicitacionMeta(tipoContratacion);
  const isSumInst = tipoContratacion === 'SUM+INST';
  const projectLogo = resolveProjectLogo(req, obra);

  const resolvedObra = resolveObraMetaFromReq(req, obra);
  const obraNombre = resolvedObra.nombreObra || 'Obra Principal';
  const obraCodigo = resolvedObra.codigo || req.obraCodigo || '';
  const macroProyecto = resolvedObra.macro || '';
  const etapa = resolvedObra.etapa || '';
  const consecutivo = req.consecutivoCodigo || 'REQ-001';
  const reqNombre = req.nombre || `Requerimiento ${consecutivo}`;
  const solicitante = req.solicitante || 'Ing. Residente de Obra';
  const fechaAprobacion = new Date().toLocaleDateString('es-CO', {
    day: '2-digit',
    month: 'long',
    year: 'numeric'
  });

  const handleDownloadExcel = async () => {
    try {
      setIsExportingExcel(true);
      await downloadLicitacionExcel(req, obra, budget);
      setExcelSuccess(true);
      setTimeout(() => setExcelSuccess(false), 4000);
    } catch (err: any) {
      alert('Error al generar el archivo Excel: ' + (err?.message || 'Error desconocido'));
    } finally {
      setIsExportingExcel(false);
    }
  };

  const handlePrintPdf = () => {
    window.print();
  };

  const handleCopySummary = () => {
    const summaryText = `*PAQUETE DE LICITACIÓN - AED CONSTRUCTORES*\nProyecto: ${obraNombre} (${obraCodigo})\nRequerimiento: ${consecutivo} - ${reqNombre}\nCapítulos: ${capitulosData.length}\nÍtems: ${totalItemsCount}\nInsumos: ${totalInsumosCount}\nDocumentos: Términos de Referencia (PDF) + Plantilla de Oferta (Excel)\nEstado: Aprobado para envío a proponentes`;
    navigator.clipboard.writeText(summaryText);
    setCopiedNotification(true);
    setTimeout(() => setCopiedNotification(false), 3000);
  };

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-900/70 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4 animate-fade-in print:p-0 print:bg-white print:static">
      {/* Modal Container */}
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-6xl max-h-[92vh] flex flex-col overflow-hidden print:max-h-none print:max-w-none print:shadow-none print:border-none print:rounded-none">
        
        {/* Top Header - Hidden on Print */}
        <div className="px-6 py-4 bg-gradient-to-r from-[#1a3560] to-[#0f2340] text-white flex items-center justify-between shrink-0 print:hidden">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-white p-1 flex items-center justify-center shrink-0 shadow-md">
              <img src="/aed-logo.png" alt="AED" className="w-full h-full object-contain" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="px-2 py-0.5 rounded-md bg-emerald-500/20 text-emerald-300 border border-emerald-400/30 text-[10px] font-black uppercase tracking-wider">
                  ✓ Requerimiento Aprobado
                </span>
                <span className="text-xs text-blue-200 font-mono font-bold">
                  {consecutivo}
                </span>
              </div>
              <h3 className="text-base font-black text-white tracking-tight flex items-center gap-2">
                Paquete de Exportables para Proponentes
              </h3>
            </div>
          </div>

          {/* Action buttons on header */}
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handlePrintPdf}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-white/10 hover:bg-white/20 text-white border border-white/20 transition-all cursor-pointer active:scale-95 shadow-xs"
              title="Descargar en PDF o Imprimir Términos de Referencia"
            >
              <Printer className="w-4 h-4 text-blue-200" />
              <span className="hidden sm:inline">Imprimir / PDF</span>
            </button>

            <button
              type="button"
              onClick={handleDownloadExcel}
              disabled={isExportingExcel}
              className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-black transition-all cursor-pointer active:scale-95 shadow-md ${
                excelSuccess
                  ? 'bg-emerald-500 text-white'
                  : 'bg-emerald-600 hover:bg-emerald-500 text-white shadow-emerald-700/30'
              }`}
              title="Descargar Plantilla de Licitación en formato Excel"
            >
              {isExportingExcel ? (
                <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
              ) : excelSuccess ? (
                <Check className="w-4 h-4" />
              ) : (
                <FileSpreadsheet className="w-4 h-4" />
              )}
              <span>{excelSuccess ? '¡Descargado!' : 'Descargar Excel (.xlsx)'}</span>
            </button>

            <button
              type="button"
              onClick={() => setIsWebFormModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-black bg-indigo-600 hover:bg-indigo-500 text-white transition-all cursor-pointer active:scale-95 shadow-md shadow-indigo-900/30"
              title="Generar o compartir enlace del Formulario Web en línea para contratistas (aislado, sin acceso a información interna)"
            >
              <Globe className="w-4 h-4 text-amber-300" />
              <span>Formulario Web</span>
            </button>

            {trEspecialidadFile && (
              <button
                type="button"
                onClick={() => downloadTerminoReferenciaExcel(trEspecialidadFile)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-black bg-amber-400 hover:bg-amber-300 text-slate-950 transition-all cursor-pointer active:scale-95 shadow-md"
                title={`Descargar Términos de Referencia oficiales de la especialidad: ${trEspecialidadFile.fileName}`}
              >
                <Download className="w-4 h-4" />
                <span className="hidden md:inline">T.R. Especialidad (.xlsx)</span>
              </button>
            )}

            <button
              type="button"
              onClick={onClose}
              className="p-2 text-white/70 hover:text-white hover:bg-white/10 rounded-xl transition-colors cursor-pointer ml-1"
              title="Cerrar ventana"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Project Meta Bar & Tabs - Hidden on Print */}
        <div className="px-6 py-3 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3 shrink-0 print:hidden">
          <div className="flex flex-wrap items-center gap-4 text-xs text-slate-600">
            <div className="flex items-center gap-1.5 font-bold text-slate-800">
              <Building className="w-3.5 h-3.5 text-blue-700" />
              {obraNombre} ({obraCodigo})
            </div>
            <div className="hidden sm:flex items-center gap-1 text-slate-500">
              <span>Etapa:</span>
              <strong className="text-slate-700">{etapa}</strong>
            </div>
            <div className="hidden md:flex items-center gap-1 text-slate-500">
              <span>Frente:</span>
              <strong className="text-slate-700">{macroProyecto}</strong>
            </div>
            <div className="flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-blue-100 text-blue-900 font-extrabold text-[11px]">
              {totalItemsCount} Ítems · {totalInsumosCount} Insumos
            </div>
            <div className="flex items-center gap-1.5 px-2.5 py-0.5 rounded-md bg-amber-100 text-amber-950 border border-amber-300 font-black text-[11px]">
              Plantilla: {plantillaMeta.etiqueta}
            </div>
            {trEspecialidadFile ? (
              <div className="flex items-center gap-1.5 px-2.5 py-0.5 rounded-md bg-emerald-100 text-emerald-900 font-extrabold text-[11px]">
                ✓ T.R. Especialidad incluido: {trEspecialidadFile.especialidad}
              </div>
            ) : (
              <div className="flex items-center gap-1.5 px-2.5 py-0.5 rounded-md bg-slate-200 text-slate-700 font-bold text-[11px]">
                Sin T.R. específico · Documentos y adjuntos de Costos
              </div>
            )}
          </div>

          {/* Tab Selector */}
          <div className="flex items-center bg-slate-200/80 p-1 rounded-xl">
            <button
              type="button"
              onClick={() => setActiveTab('pdf')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                activeTab === 'pdf'
                  ? 'bg-white text-[#1a3560] shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <FileText className="w-3.5 h-3.5 text-blue-700" />
              1. Términos de Referencia (PDF)
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('excel')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                activeTab === 'excel'
                  ? 'bg-white text-emerald-800 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
              2. Plantilla Excel (.xlsx)
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('web')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                activeTab === 'web'
                  ? 'bg-white text-indigo-800 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Globe className="w-3.5 h-3.5 text-indigo-600" />
              3. Formulario Web (En Línea)
            </button>
          </div>
        </div>

        {/* Modal Scrollable Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 print:overflow-visible print:p-0">
          
          {/* ========================================================================= */}
          {/* TAB 1: TÉRMINOS DE REFERENCIA Y CONDICIONES TÉCNICAS (PDF PRINT READY) */}
          {/* ========================================================================= */}
          {activeTab === 'pdf' && (
            <div className="space-y-6">
              
              {/* Informational banner before document (Hidden on Print) */}
              <div className="bg-blue-50 border border-blue-200 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-blue-900 print:hidden">
                <div className="flex items-start gap-2.5">
                  <Info className="w-5 h-5 text-blue-700 shrink-0 mt-0.5" />
                  <div>
                    <h4 className="font-bold text-sm text-[#1a3560]">
                      Documento Oficial de Términos de Referencia Consensado
                    </h4>
                    <p className="text-blue-800 text-[11.5px] mt-0.5 leading-relaxed">
                      Este documento unifica las condiciones generales de contratación y el desglose de especificaciones técnicas por cada ítem individualmente (alcance, proceso constructivo, materiales, criterios de calidad y HSE) para entregar al proponente.
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={handleCopySummary}
                    className="px-3 py-2 bg-white hover:bg-slate-50 text-blue-900 border border-blue-200 rounded-lg font-bold text-xs transition-colors cursor-pointer"
                    title="Copiar resumen para WhatsApp / Correo"
                  >
                    {copiedNotification ? '✓ Copiado' : 'Copiar Resumen'}
                  </button>
                  <button
                    type="button"
                    onClick={handlePrintPdf}
                    className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#1a3560] hover:bg-[#0f2340] text-white rounded-lg font-bold text-xs transition-all shadow-sm cursor-pointer"
                  >
                    <Printer className="w-3.5 h-3.5" />
                    Imprimir / Guardar en PDF
                  </button>
                </div>
              </div>

              {/* PRINTABLE OFFICIAL DOCUMENT */}
              <div
                id="print-terminos-referencia"
                className="bg-white border border-slate-300 rounded-xl p-6 sm:p-10 shadow-sm text-slate-800 print:border-none print:shadow-none print:p-0 max-w-4xl mx-auto space-y-8"
              >
                {/* 1. Official Header */}
                <div className="border-b-2 border-slate-900 pb-5 space-y-3">
                  <div className="flex items-center justify-between gap-4">
                    <div className="w-32 h-14 object-contain">
                      <img src="/aed-logo.png" alt="AED Constructores" className="h-full w-auto object-contain" />
                    </div>
                    <div className="text-right">
                      <h2 className="text-base font-black text-slate-950 uppercase tracking-tight">
                        AED CONSTRUCTORES S.A.S.
                      </h2>
                      <p className="text-[11px] font-bold text-slate-600">
                        DEPARTAMENTO DE CONTRATACIÓN Y COMPRAS
                      </p>
                      <p className="text-[10px] text-slate-500">
                        NIT. 900.123.456-7 · Barranquilla / Colombia
                      </p>
                    </div>
                  </div>

                  <div className="bg-slate-100 p-3 rounded-lg border border-slate-200 text-center">
                    <h1 className="text-sm sm:text-base font-black text-[#1a3560] uppercase tracking-wide">
                      PLIEGO DE TÉRMINOS DE REFERENCIA Y ESPECIFICACIONES TÉCNICAS
                    </h1>
                    <p className="text-xs font-semibold text-slate-600 mt-0.5">
                      INVITACIÓN A PRESENTAR OFERTA ECONÓMICA · CONTRATO A TODO COSTO
                    </p>
                  </div>
                </div>

                {/* 2. Process Summary Metadata Table */}
                <div className="border border-slate-300 rounded-lg overflow-hidden text-xs">
                  <div className="bg-slate-800 text-white px-3 py-1.5 font-bold uppercase tracking-wider text-[11px]">
                    1. DATOS GENERALES DEL PROCESO DE LICITACIÓN
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 divide-y sm:divide-y-0 sm:divide-x divide-slate-200">
                    <div className="p-3 space-y-1.5">
                      <div>
                        <span className="text-slate-500 font-semibold block text-[10.5px]">REQUERIMIENTO OFICIAL:</span>
                        <strong className="text-slate-900 text-xs font-mono">{consecutivo}</strong>
                      </div>
                      <div>
                        <span className="text-slate-500 font-semibold block text-[10.5px]">OBJETO / ALCANCE:</span>
                        <strong className="text-slate-900 text-xs">{reqNombre}</strong>
                      </div>
                      <div>
                        <span className="text-slate-500 font-semibold block text-[10.5px]">PROYECTO:</span>
                        <strong className="text-slate-900 text-xs">{obraNombre} ({obraCodigo})</strong>
                      </div>
                    </div>

                    <div className="p-3 space-y-1.5">
                      <div>
                        <span className="text-slate-500 font-semibold block text-[10.5px]">MACROPROYECTO / FRENTE:</span>
                        <strong className="text-slate-900 text-xs">{macroProyecto} - {etapa}</strong>
                      </div>
                      <div>
                        <span className="text-slate-500 font-semibold block text-[10.5px]">FECHA DE APROBACIÓN:</span>
                        <strong className="text-slate-900 text-xs">{fechaAprobacion}</strong>
                      </div>
                      <div>
                        <span className="text-slate-500 font-semibold block text-[10.5px]">SOLICITANTE TÉCNICO:</span>
                        <strong className="text-slate-900 text-xs">{solicitante}</strong>
                      </div>
                    </div>
                  </div>
                </div>

                {/* 3. General Terms & Conditions */}
                <div className="space-y-3 text-xs leading-relaxed text-slate-700">
                  <div className="bg-slate-800 text-white px-3 py-1.5 rounded-t-lg font-bold uppercase tracking-wider text-[11px]">
                    2. CONDICIONES Y TÉRMINOS GENERALES DE LA INVITACIÓN
                  </div>
                  <div className="border border-slate-300 rounded-b-lg p-4 space-y-2.5 bg-white">
                    <p>
                      <strong>2.1. Modalidad de Contratación:</strong> Precios Unitarios fijos, firmes y sin reajuste expresados en Pesos Colombianos (COP). Los precios cotizados deben cubrir la totalidad de insumos, herramientas, mano de obra especializada, transporte y prestaciones.
                    </p>
                    <p>
                      <strong>2.2. Tipo de Contrato:</strong> Contrato de Obra / Subcontrato A TODO COSTO.
                    </p>
                    <p>
                      <strong>2.3. Estructura de la Propuesta:</strong> El proponente debe diligenciar obligatoriamente el formato digital <em>"PLANTILLA LICITACION.xlsx"</em> suministrado por AED Constructores. No se aceptarán ofertas con modificaciones a la descripción, unidad ni cantidad de los ítems.
                    </p>
                    <p>
                      <strong>2.4. Desglose de AIU:</strong> La propuesta económica debe indicar de forma explícita los porcentajes de Administración (A), Imprevistos (I) y Utilidad (U), así como el IVA del 19% aplicado exclusivamente sobre la utilidad, conforme al cuadro comparativo oficial.
                    </p>
                    <p>
                      <strong>2.5. Seguros y Pólizas Obligatorias:</strong> El contratista seleccionado deberá constituir a favor de AED Constructores S.A.S.:
                      Póliza de Cumplimiento (20%), Pago de Salarios y Prestaciones Sociales (15%), Calidad y Correcta Ejecución de la Obra (20%), y Póliza de Responsabilidad Civil Extracontractual (RCE).
                    </p>
                    <p>
                      <strong>2.6. Seguridad y Salud en el Trabajo (SST / HSE):</strong> Es requisito indispensable que todo el personal en obra cuente con afiliación vigente al Sistema de Seguridad Social Integral (EPS, ARL Riesgo IV o V, Pensión), dotación reglamentaria, EPP certificados y coordinador de trabajo seguro en alturas cuando aplique.
                    </p>
                  </div>
                </div>

                {/* 4. Technical Specifications Item by Item (CON CADA ITEM POR SEPARADO) */}
                <div className="space-y-4 text-xs">
                  <div className="bg-slate-800 text-white px-3 py-1.5 rounded-t-lg font-bold uppercase tracking-wider text-[11px]">
                    3. ESPECIFICACIONES TÉCNICAS Y REQUERIMIENTO POR ÍTEM
                  </div>

                  <p className="text-slate-600 italic text-[11px] px-1">
                    A continuación se detallan individualmente las condiciones técnicas, proceso constructivo y criterios de aceptación para cada ítem solicitado en este requerimiento:
                  </p>

                  <div className="space-y-6">
                    {capitulosData.map((cap, capIdx) => (
                      <div key={cap.codigo || capIdx} className="space-y-4">
                        {/* Chapter Banner */}
                        <div className="bg-[#1a3560] text-white px-3.5 py-2 rounded-lg font-black text-xs uppercase flex items-center justify-between">
                          <span>CAPÍTULO {cap.codigo}: {cap.nombre}</span>
                          <span className="text-[10px] text-blue-200 font-normal">
                            {cap.items.length} ítem(s) en este capítulo
                          </span>
                        </div>

                        {/* Items under this chapter */}
                        {cap.items.map((item, itemIdx) => {
                          const edt = item.edtDetalle;
                          return (
                            <div
                              key={item.codigo || itemIdx}
                              className="border-2 border-slate-300 rounded-xl overflow-hidden bg-white shadow-xs break-inside-avoid print:break-inside-avoid page-break-inside-avoid"
                              style={{ breakInside: 'avoid', pageBreakInside: 'avoid' }}
                            >
                              {/* Item Header */}
                              <div className="bg-slate-100 border-b border-slate-300 px-4 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                                <div>
                                  <div className="flex items-center gap-2">
                                    <span className="px-2 py-0.5 rounded bg-[#1a3560] text-white font-mono font-bold text-[10.5px]">
                                      ÍTEM {item.codigo}
                                    </span>
                                    <span className="px-2 py-0.5 rounded bg-blue-100 text-blue-900 font-bold text-[10.5px]">
                                      {edt.codigoEdt} · {edt.categoria}
                                    </span>
                                  </div>
                                  <h4 className="text-xs sm:text-sm font-black text-slate-900 mt-1 uppercase">
                                    {item.nombre}
                                  </h4>
                                </div>

                                <div className="text-right text-[11px] text-slate-500 shrink-0">
                                  <span>Insumos asociados: <strong>{item.insumos.length}</strong></span>
                                </div>
                              </div>

                              {/* Table of Insumos for this Item */}
                              <div className="p-3 bg-slate-50/50 border-b border-slate-200">
                                <span className="font-bold text-slate-700 block text-[11px] mb-1.5 uppercase tracking-wide">
                                  Insumos Requeridos para este Ítem:
                                </span>
                                <table className="w-full text-left text-xs border border-slate-300 bg-white rounded-lg overflow-hidden">
                                  <thead className="bg-slate-200 text-slate-700 font-bold text-[10.5px]">
                                    <tr>
                                      <th className="p-2 border-b border-slate-300">Descripción del Insumo</th>
                                      <th className="p-2 border-b border-slate-300 text-center w-24">Unidad</th>
                                      <th className="p-2 border-b border-slate-300 text-right w-32">Cant. Requerida</th>
                                    </tr>
                                  </thead>
                                  <tbody className="divide-y divide-slate-200 text-[11px]">
                                    {item.insumos.map((ins, insIdx) => (
                                      <tr key={insIdx} className="hover:bg-slate-50">
                                        <td className="p-2 font-medium text-slate-900">{ins.nombre}</td>
                                        <td className="p-2 text-center font-mono text-slate-600">{ins.um}</td>
                                        <td className="p-2 text-right font-mono font-bold text-blue-900">
                                          {fmtQty(ins.solCant)}
                                        </td>
                                      </tr>
                                    ))}
                                  </tbody>
                                </table>
                              </div>

                              {/* Technical Details Breakdown */}
                              <div className="p-4 space-y-3 text-[11.5px] leading-relaxed text-slate-700">
                                <div>
                                  <strong className="text-slate-900 text-xs block mb-0.5">
                                    1. Alcance Técnico del Trabajo:
                                  </strong>
                                  <p className="bg-slate-50 p-2.5 rounded-lg border border-slate-200 text-slate-800">
                                    {edt.alcance}
                                  </p>
                                </div>

                                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                                  <div>
                                    <strong className="text-slate-900 block mb-0.5">
                                      2. Condiciones Previas y Generales:
                                    </strong>
                                    <p className="bg-slate-50 p-2 rounded-lg border border-slate-200 text-slate-700">
                                      {edt.condicionesGenerales}
                                    </p>
                                  </div>

                                  <div>
                                    <strong className="text-slate-900 block mb-0.5">
                                      3. Proceso Constructivo y Metodología:
                                    </strong>
                                    <p className="bg-slate-50 p-2 rounded-lg border border-slate-200 text-slate-700">
                                      {edt.procesoConstructivo}
                                    </p>
                                  </div>
                                </div>

                                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                                  <div>
                                    <strong className="text-slate-900 block mb-0.5">
                                      4. Materiales, Herramientas y Equipos Exigidos:
                                    </strong>
                                    <p className="bg-slate-50 p-2 rounded-lg border border-slate-200 text-slate-700">
                                      {edt.materialesEquipos}
                                    </p>
                                  </div>

                                  <div>
                                    <strong className="text-slate-900 block mb-0.5">
                                      5. Criterios de Aceptación, Calidad y Tolerancias:
                                    </strong>
                                    <p className="bg-slate-50 p-2 rounded-lg border border-slate-200 text-slate-700">
                                      {edt.criteriosAceptacion}
                                    </p>
                                  </div>
                                </div>

                                <div>
                                  <strong className="text-red-900 block mb-0.5">
                                    6. Requisitos de Seguridad y Salud en el Trabajo (HSE):
                                  </strong>
                                  <p className="bg-red-50/60 p-2 rounded-lg border border-red-200 text-red-900">
                                    {edt.hse}
                                  </p>
                                </div>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    ))}
                  </div>
                </div>

                {/* 5. Plans Reference Section if any */}
                {req.planos && req.planos.length > 0 && (
                  <div className="border border-slate-300 rounded-lg overflow-hidden text-xs break-inside-avoid">
                    <div className="bg-slate-800 text-white px-3 py-1.5 font-bold uppercase tracking-wider text-[11px]">
                      4. PLANOS TÉCNICOS DE REFERENCIA VINCULADOS
                    </div>
                    <div className="p-3 bg-white space-y-2">
                      <p className="text-slate-600 text-[11px]">
                        Los siguientes planos constituyen información contractual y técnica obligatoria para la cotización de los ítems:
                      </p>
                      <ul className="divide-y divide-slate-100 border border-slate-200 rounded-lg">
                        {req.planos.map((plano, pIdx) => (
                          <li key={plano.id || pIdx} className="p-2 flex items-center justify-between text-slate-800 text-[11px]">
                            <span className="font-semibold flex items-center gap-1.5">
                              <Paperclip className="w-3.5 h-3.5 text-blue-700" />
                              {plano.name}
                            </span>
                            <span className="text-slate-500 font-mono text-[10px]">
                              {plano.size ? `${(plano.size / 1024).toFixed(0)} KB` : 'Revisión técnica'}
                            </span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  </div>
                )}

                {/* 6. Approval & Signatures Block */}
                <div className="pt-6 border-t-2 border-slate-300 break-inside-avoid print:break-inside-avoid">
                  <span className="font-bold text-slate-900 block text-xs mb-8 uppercase tracking-wider text-center">
                    CONSTANCIA DE APROBACIÓN Y VALIDEZ TÉCNICA
                  </span>
                  <div className="grid grid-cols-3 gap-6 text-center text-xs">
                    <div className="space-y-1">
                      <div className="border-b border-slate-400 w-40 mx-auto mb-2" />
                      <strong className="block text-slate-900">{solicitante}</strong>
                      <span className="text-slate-500 text-[10.5px] block">Ing. Residente de Obra</span>
                      <span className="text-emerald-700 font-bold text-[10px] block">✓ Elaboró Solicitud</span>
                    </div>

                    <div className="space-y-1">
                      <div className="border-b border-slate-400 w-40 mx-auto mb-2" />
                      <strong className="block text-slate-900">Ing. Control de Costos</strong>
                      <span className="text-slate-500 text-[10.5px] block">Control de Obra y Presupuestos</span>
                      <span className="text-emerald-700 font-bold text-[10px] block">✓ Validó Proyección y Bajas</span>
                    </div>

                    <div className="space-y-1">
                      <div className="border-b border-slate-400 w-40 mx-auto mb-2" />
                      <strong className="block text-slate-900">Dirección de Contrataciones</strong>
                      <span className="text-slate-500 text-[10.5px] block">AED Constructores S.A.S.</span>
                      <span className="text-emerald-700 font-bold text-[10px] block">✓ Aprobado para Licitación</span>
                    </div>
                  </div>
                </div>

              </div>
            </div>
          )}

          {/* ========================================================================= */}
          {/* TAB 2: PLANTILLA DE LICITACIÓN / CUADRO COMPARATIVO (EXCEL .XLSX) */}
          {/* ========================================================================= */}
          {activeTab === 'excel' && (
            <div className="space-y-6 max-w-5xl mx-auto">
              
              {/* Informational Callout */}
              <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-5 text-emerald-950 flex flex-col md:flex-row md:items-center justify-between gap-4 shadow-xs">
                <div className="space-y-1.5">
                  <div className="flex items-center gap-2 flex-wrap">
                    <FileSpreadsheet className="w-5 h-5 text-emerald-700" />
                    <h4 className="font-black text-sm text-emerald-900">
                      Plantilla Oficial Seleccionada: {plantillaMeta.archivoPlantilla}
                    </h4>
                    <span className="px-2.5 py-0.5 rounded-full bg-[#1a3560] text-amber-300 text-[10px] font-black uppercase">
                      {plantillaMeta.tipo}
                    </span>
                  </div>
                  <p className="text-xs text-emerald-800 leading-relaxed max-w-2xl">
                    {plantillaMeta.descripcion} El aplicativo diligencia automáticamente <strong>Proyecto ({obraNombre})</strong>, <strong>Etapa ({etapa})</strong>, <strong>Frente ({macroProyecto})</strong>, <strong>Tipo de Contrato ({plantillaMeta.tipo})</strong>, capítulos, ítems, insumos y cantidades, dejando listos el formulario de <strong>Información Contratista</strong>, precios unitarios y <strong>Condiciones Comerciales</strong> para el proveedor.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={handleDownloadExcel}
                  disabled={isExportingExcel}
                  className={`inline-flex items-center gap-2 px-6 py-3.5 rounded-xl font-black text-xs transition-all shadow-md cursor-pointer shrink-0 ${
                    excelSuccess
                      ? 'bg-emerald-700 text-white'
                      : 'bg-emerald-600 hover:bg-emerald-500 text-white shadow-emerald-700/25 active:scale-95'
                  }`}
                >
                  {isExportingExcel ? (
                    <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                  ) : excelSuccess ? (
                    <Check className="w-4 h-4" />
                  ) : (
                    <Download className="w-4 h-4" />
                  )}
                  {excelSuccess ? '¡Archivo Descargado!' : `Descargar ${plantillaMeta.tipo} (.xlsx)`}
                </button>
              </div>

              {/* Excel Preview Mockup */}
              <div className="bg-white border border-slate-300 rounded-2xl shadow-sm overflow-hidden">
                <div className="px-5 py-3.5 bg-slate-100 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
                  <span className="font-bold text-xs text-slate-700 flex items-center gap-2 font-mono">
                    <FileSpreadsheet className="w-4 h-4 text-emerald-600" />
                    Hoja: [CUADRO COMPARATIVO] · {plantillaMeta.archivoPlantilla}
                  </span>
                  <span className="text-[11px] text-slate-500">
                    Archivo generado: <strong>PLANTILLA_LICITACION_{plantillaMeta.fileSlug}_{consecutivo}_{obraCodigo}.xlsx</strong>
                  </span>
                </div>

                {/* Bloque de Datos Precargados + Logo del Proyecto + Información Contratista */}
                <div className="px-4 pt-4 grid grid-cols-1 md:grid-cols-2 gap-3 text-[11px]">
                  <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between gap-3">
                    <div className="space-y-1">
                      <div className="font-black text-[#1a3560] uppercase text-[10px]">
                        Encabezado Diligenciado Automáticamente (Filas 2–6)
                      </div>
                      <div><strong>PROYECTO:</strong> {obraNombre}</div>
                      <div><strong>ETAPA:</strong> {etapa} · <strong>FRENTE:</strong> {macroProyecto}</div>
                      <div><strong>TIPO DE CONTRATO:</strong> <span className="font-mono font-black text-emerald-800">{plantillaMeta.tipo}</span></div>
                    </div>
                    {projectLogo ? (
                      <div className="shrink-0 bg-white border border-slate-200 rounded-lg p-2 flex flex-col items-center justify-center min-w-[96px]">
                        <img
                          src={`data:${projectLogo.mime};base64,${projectLogo.base64}`}
                          alt={`Logo ${projectLogo.nombre}`}
                          className="h-12 max-w-[110px] object-contain"
                        />
                        <span className="text-[9px] font-bold text-emerald-700 mt-1">
                          ✓ Logo en D1:F6
                        </span>
                      </div>
                    ) : (
                      <div className="shrink-0 bg-slate-100 border border-dashed border-slate-300 rounded-lg p-2 text-center text-[9.5px] text-slate-500 min-w-[96px]">
                        Sin logo específico
                        <span className="block text-[8.5px]">(D1:F6 genérico)</span>
                      </div>
                    )}
                  </div>
                  <div className="p-3 rounded-xl bg-amber-50/70 border border-amber-200 space-y-1">
                    <div className="font-black text-amber-900 uppercase text-[10px]">
                      Formulario Listo para el Proveedor (Filas 8–19 y Final)
                    </div>
                    <div className="text-amber-950">
                      • <strong>INFORMACIÓN CONTRATISTA:</strong> Razón Social, NIT, Rep. Legal, Cédula, Correo firma electrónica, Dirección, Teléfono, Contacto y Ciudad.
                    </div>
                    <div className="text-amber-950">
                      • <strong>CONDICIONES COMERCIALES:</strong> Vigencia, Tiempo de entrega, Mantenimiento, Garantía, Descargue, Forma de pago, Canje y Observaciones.
                    </div>
                  </div>
                </div>

                {/* Simulated Sheet Table */}
                <div className="overflow-x-auto p-4">
                  <table className="w-full text-xs border-collapse font-mono">
                    <thead>
                      {isSumInst && (
                        <tr className="bg-[#1a3560] text-white font-black text-[10.5px] border border-slate-300">
                          <th className="p-1.5 border border-slate-400 text-left" colSpan={4}>ÍTEMS POR CONTRATAR</th>
                          <th className="p-1.5 border border-slate-400 text-center bg-blue-900" colSpan={3}>SUMINISTRO (Cols H–J)</th>
                          <th className="p-1.5 border border-slate-400 text-center bg-teal-900" colSpan={3}>INSTALACIÓN (Cols K–M)</th>
                        </tr>
                      )}
                      <tr className="bg-slate-200 text-slate-800 font-bold border border-slate-300 text-[11px]">
                        <th className="p-2 border border-slate-300 text-left w-36">ÍTEM / SUB CAP</th>
                        <th className="p-2 border border-slate-300 text-left">DESCRIPCIÓN</th>
                        <th className="p-2 border border-slate-300 text-center w-20">UNIDAD</th>
                        <th className="p-2 border border-slate-300 text-right w-24">CANT.</th>
                        <th className="p-2 border border-slate-300 text-right w-32 bg-amber-50 text-amber-900">
                          {isSumInst ? 'VR. UNIT. SUM.' : 'VR. UNITARIO (Cotizar)'}
                        </th>
                        <th className="p-2 border border-slate-300 text-right w-32 text-slate-600">
                          VR. UNIT. C/AIU
                        </th>
                        <th className="p-2 border border-slate-300 text-right w-32 text-slate-600">
                          VR. TOTAL SIN IVA
                        </th>
                        {isSumInst && (
                          <>
                            <th className="p-2 border border-slate-300 text-right w-32 bg-amber-50 text-amber-900">
                              VR. UNIT. INST.
                            </th>
                            <th className="p-2 border border-slate-300 text-right w-32 text-slate-600">
                              VR. UNIT. C/AIU
                            </th>
                            <th className="p-2 border border-slate-300 text-right w-32 text-slate-600">
                              VR. TOTAL SIN IVA
                            </th>
                          </>
                        )}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {capitulosData.map(cap => (
                        <React.Fragment key={cap.codigo}>
                          {/* Chapter Row (Dark Blue #002060) */}
                          <tr className="bg-[#002060] text-white font-black text-[11px]">
                            <td className="p-2 border border-slate-400">{cap.codigo}</td>
                            <td className="p-2 border border-slate-400" colSpan={4}>{cap.nombre}</td>
                            <td className="p-2 border border-slate-400 text-right text-blue-200 font-normal italic">
                              [Suma]
                            </td>
                            <td className="p-2 border border-slate-400 text-right font-mono">
                              =+J..
                            </td>
                            {isSumInst && (
                              <>
                                <td className="p-2 border border-slate-400" colSpan={2}></td>
                                <td className="p-2 border border-slate-400 text-right font-mono">=+M..</td>
                              </>
                            )}
                          </tr>

                          {/* Items */}
                          {cap.items.map(item => (
                            <React.Fragment key={item.codigo}>
                              {/* Item Row (Light Green #A9D08E) */}
                              <tr className="bg-[#A9D08E] text-slate-950 font-bold text-[11px]">
                                <td className="p-1.5 border border-slate-300 pl-4">{item.codigo}</td>
                                <td className="p-1.5 border border-slate-300" colSpan={4}>{item.nombre}</td>
                                <td className="p-1.5 border border-slate-300 text-right text-slate-700 font-normal italic">
                                  [Subt.]
                                </td>
                                <td className="p-1.5 border border-slate-300 text-right font-mono font-bold">
                                  =+SUM(J..)
                                </td>
                                {isSumInst && (
                                  <>
                                    <td className="p-1.5 border border-slate-300" colSpan={2}></td>
                                    <td className="p-1.5 border border-slate-300 text-right font-mono font-bold">
                                      =+SUM(M..)
                                    </td>
                                  </>
                                )}
                              </tr>

                              {/* Insumos */}
                              {item.insumos.map((ins, insIdx) => (
                                <tr key={insIdx} className="hover:bg-slate-50 text-[10.5px]">
                                  <td className="p-1.5 border border-slate-200 text-slate-400 text-center">-</td>
                                  <td className="p-1.5 border border-slate-200 pl-6 text-slate-900 font-sans font-medium">
                                    {ins.nombre}
                                  </td>
                                  <td className="p-1.5 border border-slate-200 text-center text-slate-600">{ins.um}</td>
                                  <td className="p-1.5 border border-slate-200 text-right font-bold text-slate-800">
                                    {fmtQty(ins.solCant)}
                                  </td>
                                  <td className="p-1.5 border border-slate-200 text-right bg-amber-50/50 text-slate-400 italic">
                                    [Cotizar]
                                  </td>
                                  <td className="p-1.5 border border-slate-200 text-right text-slate-500 font-mono">
                                    =AIU
                                  </td>
                                  <td className="p-1.5 border border-slate-200 text-right text-slate-600 font-mono font-bold">
                                    =+H*$G
                                  </td>
                                  {isSumInst && (
                                    <>
                                      <td className="p-1.5 border border-slate-200 text-right bg-amber-50/50 text-slate-400 italic">
                                        [Cotizar]
                                      </td>
                                      <td className="p-1.5 border border-slate-200 text-right text-slate-500 font-mono">
                                        =AIU
                                      </td>
                                      <td className="p-1.5 border border-slate-200 text-right text-slate-600 font-mono font-bold">
                                        =+K*$G
                                      </td>
                                    </>
                                  )}
                                </tr>
                              ))}
                            </React.Fragment>
                          ))}
                        </React.Fragment>
                      ))}

                      {/* Summary & AIU Section */}
                      <tr className="bg-slate-800 text-white font-black text-xs border-t-2 border-slate-400">
                        <td className="p-2 border border-slate-300" colSpan={5}>TOTAL - COSTOS DIRECTO</td>
                        <td className="p-2 border border-slate-300 text-right text-slate-400 font-normal italic">Subtotal</td>
                        <td className="p-2 border border-slate-300 text-right font-mono text-emerald-300">=Suma J</td>
                        {isSumInst && (
                          <>
                            <td className="p-2 border border-slate-300" colSpan={2}></td>
                            <td className="p-2 border border-slate-300 text-right font-mono text-emerald-300">=Suma M</td>
                          </>
                        )}
                      </tr>
                      <tr className="bg-emerald-900 text-white font-black text-xs border-t-2 border-emerald-600">
                        <td className="p-2 border border-slate-300" colSpan={4}>TOTAL OFERTA S+I</td>
                        <td className="p-2 border border-slate-300 text-right font-mono text-emerald-200" colSpan={3}>
                          =+TOTAL PARCIAL {isSumInst ? 'SUMINISTRO' : ''}
                        </td>
                        {isSumInst && (
                          <td className="p-2 border border-slate-300 text-right font-mono text-emerald-200" colSpan={3}>
                            =+TOTAL PARCIAL INSTALACIÓN
                          </td>
                        )}
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Instructions list */}
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 text-xs text-slate-600 space-y-1.5">
                <span className="font-bold text-slate-800 block text-xs">
                  Recomendaciones para el envío a contratistas:
                </span>
                <p>• Envía conjuntamente el documento de <strong>Términos de Referencia</strong> y la plantilla oficial <strong>{plantillaMeta.archivoPlantilla}</strong>.</p>
                <p>
                  • {isSumInst
                    ? 'El proveedor deberá completar Información Contratista (filas 9–19), precios unitarios de Suministro (col H) e Instalación (col K), AIU de Instalación y Condiciones Comerciales.'
                    : 'El proveedor deberá completar Información Contratista (filas 9–19), precios unitarios en la columna H, porcentajes de AIU / IVA Pleno y Condiciones Comerciales.'}
                </p>
                <p>• Al recibir la oferta diligenciada por el proveedor, puedes importarla directamente en el <strong>Paso 4 · Cuadro Comparativo</strong>.</p>
              </div>

            </div>
          )}

          {/* ========================================================================= */}
          {/* TAB 3: FORMULARIO WEB EN LÍNEA (TIPO FORMS - AISLADO PARA CONTRATISTAS) */}
          {/* ========================================================================= */}
          {activeTab === 'web' && (
            <div className="space-y-5 max-w-4xl mx-auto">
              <div className="bg-indigo-50 border border-indigo-200 rounded-2xl p-6 flex flex-col md:flex-row md:items-center justify-between gap-4 shadow-xs">
                <div className="space-y-2">
                  <div className="flex items-center gap-2 flex-wrap">
                    <Globe className="w-5 h-5 text-indigo-700" />
                    <h4 className="font-black text-sm text-indigo-950">
                      Opción 2: Formulario Web en Línea para Contratistas (Tipo Forms)
                    </h4>
                    <span className="px-2.5 py-0.5 rounded-full bg-emerald-600 text-white text-[10px] font-black uppercase">
                      Carga Automática al Comparativo
                    </span>
                  </div>
                  <p className="text-xs text-indigo-900 leading-relaxed max-w-2xl">
                    En lugar de enviar el archivo Excel (o como alternativa adicional), comparte un enlace seguro de formulario en línea donde el contratista diligencia sus datos, precios unitarios, AIU/IVA, condiciones comerciales y opcionalmente adjunta su propuesta en PDF. Al enviarlo, la oferta ingresa <strong>automáticamente</strong> como columna en el <strong>Cuadro Comparativo</strong>.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => setIsWebFormModalOpen(true)}
                  className="inline-flex items-center gap-2 px-5 py-3.5 rounded-xl font-black text-xs bg-indigo-600 hover:bg-indigo-500 text-white shadow-md shadow-indigo-700/25 transition-all cursor-pointer shrink-0 active:scale-95"
                >
                  <ExternalLink className="w-4 h-4" />
                  Gestionar y Copiar Enlace Web
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
                <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-1.5">
                  <div className="font-black text-slate-900 flex items-center gap-1.5">
                    <ShieldCheck className="w-4 h-4 text-emerald-600" />
                    100% Aislado y Seguro
                  </div>
                  <p className="text-slate-600 leading-relaxed">
                    El contratista únicamente ve los ítems, unidades y cantidades de esta invitación. No tiene acceso a presupuestos, precios internos, otras ofertas ni al aplicativo AED.
                  </p>
                </div>
                <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-1.5">
                  <div className="font-black text-slate-900 flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4 text-blue-600" />
                    Exactamente los Mismos Campos
                  </div>
                  <p className="text-slate-600 leading-relaxed">
                    Captura los 11 datos del contratista, precios unitarios ({isSumInst ? 'Suministro + Instalación' : 'Unitario'}), AIU/IVA, las 9 condiciones comerciales y PDF opcional.
                  </p>
                </div>
                <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-1.5">
                  <div className="font-black text-slate-900 flex items-center gap-1.5">
                    <FileSpreadsheet className="w-4 h-4 text-amber-600" />
                    Convive con Excel (.xlsx)
                  </div>
                  <p className="text-slate-600 leading-relaxed">
                    Puedes combinar libremente proponentes que envíen por Formulario Web y proponentes que prefieran diligenciar la Plantilla Excel dentro del mismo Cuadro Comparativo.
                  </p>
                </div>
              </div>
            </div>
          )}

        </div>

        {/* Modal Footer (Hidden on Print) */}
        <div className="px-6 py-3.5 bg-slate-100 border-t border-slate-200 flex items-center justify-between shrink-0 print:hidden">
          <div className="text-xs text-slate-500">
            Exportables del Requerimiento: <strong className="text-slate-800">{consecutivo}</strong>
          </div>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 bg-white hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-bold transition-colors cursor-pointer border border-slate-300"
            >
              Cerrar
            </button>
            <button
              type="button"
              onClick={
                activeTab === 'pdf'
                  ? handlePrintPdf
                  : activeTab === 'excel'
                  ? handleDownloadExcel
                  : () => setIsWebFormModalOpen(true)
              }
              className="inline-flex items-center gap-1.5 px-5 py-2 bg-[#1a3560] hover:bg-[#0f2340] text-white rounded-xl text-xs font-black transition-all shadow-md cursor-pointer active:scale-95"
            >
              {activeTab === 'pdf' ? (
                <Printer className="w-3.5 h-3.5" />
              ) : activeTab === 'excel' ? (
                <Download className="w-3.5 h-3.5" />
              ) : (
                <Globe className="w-3.5 h-3.5" />
              )}
              {activeTab === 'pdf'
                ? 'Imprimir / Descargar PDF'
                : activeTab === 'excel'
                ? 'Descargar Archivo Excel (.xlsx)'
                : 'Abrir Gestión de Formulario Web'}
            </button>
          </div>
        </div>

      </div>

      {/* Modal de Gestión de Formulario Web en Línea */}
      <FormularioWebModal
        isOpen={isWebFormModalOpen}
        onClose={() => setIsWebFormModalOpen(false)}
        req={req}
        obra={obra}
        budget={budget}
        onUpdateRequerimiento={onUpdateRequerimiento}
        receivedWebCount={(req.cuadroComparativo?.proponentes || []).filter(p => p.origenOferta === 'formulario_web').length}
      />
    </div>
  );
};
