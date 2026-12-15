import React, { useState } from 'react';
import {
  RequerimientoRecord,
  ObraSeleccionada,
  ProponenteData,
  FirmaItem,
  AdjudicacionState
} from '../types';
import { fmtMoney } from '../utils/excelParser';
import { LicitacionCapitulo } from '../utils/licitacionExport';
import {
  DEFAULT_FIRMAS,
  generateActaAdjudicacionHtml,
  downloadExpedienteZip,
  printHtmlContent,
  generateSolicitudContratacionHtml,
  generateTerminosReferenciaHtml
} from '../utils/adjudicacionExport';
import {
  X,
  Award,
  FileText,
  CheckCircle2,
  Lock,
  Download,
  Eye,
  Mail,
  UserCheck,
  Building,
  Calendar,
  Clock,
  ShieldCheck,
  FileSpreadsheet,
  Package,
  Sparkles,
  ExternalLink,
  ChevronDown,
  Layers
} from 'lucide-react';

interface Props {
  isOpen: boolean;
  onClose: () => void;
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
  initialFirmas?: FirmaItem[];
  onSaveFirmas: (adjudicacion: AdjudicacionState) => void;
  sessionFilesMap?: Map<string, File>;
}

export const AdjudicacionModal: React.FC<Props> = ({
  isOpen,
  onClose,
  requerimiento,
  obra,
  adjudicadoProp,
  proponentes,
  capitulos,
  calculations,
  initialFirmas,
  onSaveFirmas,
  sessionFilesMap
}) => {
  // Initialize firmas state (either from existing saved state or defaults)
  const [firmas, setFirmas] = useState<FirmaItem[]>(() => {
    if (initialFirmas && initialFirmas.length === 4) {
      return initialFirmas;
    }
    return DEFAULT_FIRMAS;
  });

  // State for Director General de Obras selection (options: Julio Ribon, Emiro Sanchez)
  const [selectedDirectorObras, setSelectedDirectorObras] = useState<string>(() => {
    const f3 = (initialFirmas && initialFirmas.find(f => f.orden === 3)) || DEFAULT_FIRMAS[2];
    return f3.nombre || 'Julio Ribon';
  });

  const [isPreviewOpen, setIsPreviewOpen] = useState(false);
  const [isZipping, setIsZipping] = useState(false);
  const [zipSuccessNotification, setZipSuccessNotification] = useState(false);

  if (!isOpen) return null;

  const obraNombre = obra?.nombreObra || requerimiento.obraNombre;
  const adjRes = calculations.propResults.find(r => r.propId === adjudicadoProp.id);
  const totalAdj = adjRes?.totalOferta || 0;
  const directoAdj = adjRes?.totalDirecto || 0;

  // Signatures completion tracking
  const firmasCompletadas = firmas.filter(f => f.firmado).length;
  const isAllSigned = firmasCompletadas === 4;

  // Handle consecutive signature execution
  const handleSignStep = (orden: number) => {
    const nowStr = new Date().toLocaleDateString('es-CO') + ' ' + new Date().toLocaleTimeString('es-CO', { hour: '2-digit', minute: '2-digit' });
    const token = `AED-SIG-${orden}-${Math.random().toString(36).substring(2, 7).toUpperCase()}`;

    const updated = firmas.map(f => {
      if (f.orden !== orden) return f;
      const signerName = orden === 3 ? selectedDirectorObras : f.nombre;
      return {
        ...f,
        nombre: signerName,
        firmado: true,
        fechaFirma: nowStr,
        tokenFirma: token
      };
    });

    setFirmas(updated);

    const isNowAllSigned = updated.every(f => f.firmado);
    const adjudicacionState: AdjudicacionState = {
      proponenteId: adjudicadoProp.id,
      fechaAdjudicacion: new Date().toISOString(),
      firmas: updated,
      notificadoJacqueline: isNowAllSigned,
      fechaNotificacionJacqueline: isNowAllSigned ? nowStr : undefined
    };

    onSaveFirmas(adjudicacionState);
  };

  // Preview the Acta de Adjudicación HTML in a new window / printable dialog
  const handlePreviewActa = () => {
    const html = generateActaAdjudicacionHtml({
      requerimiento,
      obra,
      adjudicadoProp,
      proponentes,
      capitulos,
      calculations,
      firmas
    });
    printHtmlContent(html);
  };

  // Download the ZIP package for Jacqueline Angelone
  const handleDownloadZipPackage = async () => {
    try {
      setIsZipping(true);
      await downloadExpedienteZip(
        {
          requerimiento,
          obra,
          adjudicadoProp,
          proponentes,
          capitulos,
          calculations,
          firmas
        },
        sessionFilesMap
      );
      setZipSuccessNotification(true);
      setTimeout(() => setZipSuccessNotification(false), 6000);
    } catch (e: any) {
      alert('Error generando paquete comprimido: ' + (e?.message || 'Error desconocido'));
    } finally {
      setIsZipping(false);
    }
  };

  // Download individual Solicitud PDF/HTML
  const handleDownloadSolicitud = () => {
    const html = generateSolicitudContratacionHtml(requerimiento, obra);
    printHtmlContent(html);
  };

  // Download individual Términos de Referencia PDF/HTML
  const handleDownloadTerminos = () => {
    const html = generateTerminosReferenciaHtml(requerimiento, obra);
    printHtmlContent(html);
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5 overflow-y-auto">
      <div className="bg-white rounded-3xl max-w-4xl w-full shadow-2xl border border-slate-200 overflow-hidden animate-scaleIn my-auto">
        
        {/* Modal Top Banner */}
        <div className="bg-gradient-to-r from-[#002060] via-[#0f2340] to-[#002060] p-5 sm:p-6 text-white flex items-center justify-between relative overflow-hidden">
          <div className="absolute top-0 right-0 w-64 h-64 bg-emerald-500/10 rounded-full blur-3xl pointer-events-none" />
          
          <div className="flex items-center gap-3 relative z-10">
            <div className="w-12 h-12 rounded-2xl bg-amber-500/20 border border-amber-400/40 text-amber-300 flex items-center justify-center font-bold shadow-inner">
              <Award className="w-6 h-6" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="px-2 py-0.5 rounded-md bg-amber-400 text-slate-950 font-black text-[10px] uppercase tracking-wider">
                  Adjudicación Oficial
                </span>
                <span className="font-mono text-xs text-blue-200 font-bold">
                  {requerimiento.consecutivoCodigo}
                </span>
              </div>
              <h3 className="text-lg sm:text-xl font-black text-white tracking-tight mt-0.5">
                Acta de Adjudicación y Flujo de Firmas Consecutivas
              </h3>
              <p className="text-xs text-blue-100/80">
                Proyecto: <strong className="text-white">{obraNombre}</strong>
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="text-slate-300 hover:text-white p-2 rounded-xl hover:bg-white/10 transition-colors cursor-pointer relative z-10"
            title="Cerrar ventana"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-6 space-y-6 max-h-[80vh] overflow-y-auto">

          {/* 1. Awarded Proponent & Contract Summary Card */}
          <div className="bg-gradient-to-br from-emerald-50/80 via-white to-emerald-50/40 border-2 border-emerald-400/70 rounded-2xl p-5 shadow-xs relative overflow-hidden">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-emerald-200/70">
              <div>
                <span className="text-[10px] font-black uppercase text-emerald-800 tracking-wider flex items-center gap-1.5">
                  <Award className="w-3.5 h-3.5 text-emerald-600" />
                  Proponente Seleccionado y Adjudicado
                </span>
                <h4 className="text-base sm:text-lg font-black text-slate-900 mt-0.5">
                  {adjudicadoProp.nombre}
                </h4>
                <p className="text-xs text-slate-500 font-mono">
                  NIT: {adjudicadoProp.nit || 'No registrado'} · Modalidad: {adjudicadoProp.tipoContrato}
                </p>
              </div>

              <div className="text-left sm:text-right bg-white p-2.5 rounded-xl border border-emerald-200 shadow-2xs">
                <span className="text-[10px] font-bold text-slate-500 uppercase block">
                  Valor Total Adjudicado (S+I)
                </span>
                <span className="text-lg sm:text-xl font-black font-mono text-emerald-700">
                  {fmtMoney(totalAdj)}
                </span>
                <div className="text-[10.5px] text-slate-500">
                  Costo Directo: <strong className="font-mono text-slate-800">{fmtMoney(directoAdj)}</strong>
                </div>
              </div>
            </div>

            {/* Scope, Payment and Special Conditions */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-3 text-xs">
              <div className="p-2.5 bg-white rounded-xl border border-slate-200/90">
                <span className="text-[10px] font-bold text-blue-900 uppercase block">
                  Objeto Contractual:
                </span>
                <p className="font-medium text-slate-800 mt-0.5 line-clamp-2">
                  {requerimiento.objetoContrato || requerimiento.nombre}
                </p>
              </div>

              <div className="p-2.5 bg-white rounded-xl border border-slate-200/90">
                <span className="text-[10px] font-bold text-purple-900 uppercase block">
                  Alcance Contractual:
                </span>
                <p className="font-medium text-slate-700 mt-0.5 line-clamp-2">
                  {requerimiento.alcance || 'Según planos y especificaciones contractuales.'}
                </p>
              </div>

              <div className="p-2.5 bg-white rounded-xl border border-emerald-200/80">
                <span className="text-[10px] font-bold text-emerald-800 uppercase block">
                  Forma de Pago Diligenciada:
                </span>
                <p className="font-semibold text-slate-900 mt-0.5">
                  {adjudicadoProp.formaPago || 'Anticipo 30% contra póliza y saldo mediante actas mensuales de avance de obra aprobadas.'}
                </p>
              </div>

              <div className="p-2.5 bg-white rounded-xl border border-emerald-200/80">
                <span className="text-[10px] font-bold text-emerald-800 uppercase block">
                  Condiciones Especiales de la Oferta:
                </span>
                <p className="font-semibold text-slate-900 mt-0.5">
                  {adjudicadoProp.condicionesEspeciales || 'Precios firmes durante vigencia contractual. Cumplimiento de especificaciones y cronograma.'}
                </p>
              </div>
            </div>

            {/* Preview & Print Action Buttons */}
            <div className="pt-4 mt-3 border-t border-emerald-200/60 flex flex-wrap items-center justify-between gap-2.5">
              <div className="text-xs text-slate-600 flex items-center gap-1.5">
                <FileText className="w-4 h-4 text-emerald-600" />
                <span>
                  El Acta en PDF incluye el cuadro comparativo detallado con <strong>{adjudicadoProp.nombre}</strong> resaltado.
                </span>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handlePreviewActa}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-blue-50 hover:bg-blue-100 text-[#002060] border border-blue-200 rounded-xl text-xs font-black shadow-xs transition-all cursor-pointer active:scale-95"
                  title="Abrir vista previa del Acta Oficial de Adjudicación con el cuadro comparativo resaltado"
                >
                  <Eye className="w-4 h-4 text-blue-700" />
                  Previsualizar Comparativo y Acta (PDF)
                </button>

                <button
                  type="button"
                  onClick={handlePreviewActa}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#002060] hover:bg-[#0f3d32] text-white rounded-xl text-xs font-black shadow-xs transition-all cursor-pointer active:scale-95"
                  title="Imprimir o exportar el Acta de Adjudicación en formato PDF"
                >
                  <Download className="w-4 h-4 text-amber-300" />
                  Descargar Acta PDF
                </button>
              </div>
            </div>
          </div>

          {/* 2. Sequential Consecutive Signatures Flow */}
          <div className="bg-slate-50 rounded-2xl border border-slate-200 p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <div>
                <h4 className="text-sm font-black text-slate-900 uppercase tracking-wide flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-blue-700" />
                  Flujo de Firmas y Aprobaciones Consecutivas
                </h4>
                <p className="text-xs text-slate-500">
                  En su orden reglamentario consecutivo deben autorizar los 4 responsables institucionales:
                </p>
              </div>

              <div className="text-right">
                <span className={`px-2.5 py-1 rounded-full text-xs font-bold ${
                  isAllSigned
                    ? 'bg-emerald-100 text-emerald-900 border border-emerald-300'
                    : 'bg-amber-100 text-amber-900 border border-amber-300'
                }`}>
                  {isAllSigned ? '✓ 4 de 4 Firmas Completadas' : `Firmas: ${firmasCompletadas} de 4`}
                </span>
              </div>
            </div>

            {/* 4 Sequential Signature Steps */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">

              {/* Step 1: Gerente de Compras y Contratación (Didier Moreno) */}
              {(() => {
                const f1 = firmas.find(f => f.orden === 1) || DEFAULT_FIRMAS[0];
                const canSign1 = !f1.firmado;

                return (
                  <div className={`p-4 rounded-2xl border transition-all ${
                    f1.firmado
                      ? 'bg-emerald-50/70 border-emerald-300 ring-1 ring-emerald-300'
                      : 'bg-white border-blue-200 shadow-xs'
                  }`}>
                    <div className="flex items-center justify-between text-xs mb-1">
                      <span className="font-black text-slate-400 text-[10px] uppercase">
                        1º Firma Consecutiva
                      </span>
                      {f1.firmado ? (
                        <span className="px-2 py-0.5 rounded-full bg-emerald-200 text-emerald-900 font-extrabold text-[9.5px]">
                          ✓ Firmado
                        </span>
                      ) : (
                        <span className="px-2 py-0.5 rounded-full bg-blue-100 text-blue-800 font-bold text-[9.5px]">
                          Pendiente
                        </span>
                      )}
                    </div>

                    <div className="space-y-0.5 mb-2">
                      <div className="text-[11px] font-bold text-slate-500 uppercase">
                        Gerente de Compras y Contratación:
                      </div>
                      <div className="text-sm font-black text-slate-900">
                        {f1.nombre}
                      </div>
                    </div>

                    {f1.firmado ? (
                      <div className="p-2 bg-white/90 rounded-xl border border-emerald-200 text-[10.5px] text-emerald-900 space-y-0.5 font-mono">
                        <div>Sello: <strong>{f1.tokenFirma}</strong></div>
                        <div className="text-[10px] text-slate-500">{f1.fechaFirma}</div>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => handleSignStep(1)}
                        className="w-full py-2 px-3 bg-blue-700 hover:bg-blue-600 text-white rounded-xl text-xs font-black shadow-xs transition-all cursor-pointer active:scale-95"
                      >
                        ✍️ Firmar como Didier Moreno
                      </button>
                    )}
                  </div>
                );
              })()}

              {/* Step 2: Director de Control de Proyectos (Ana Denise de la Ossa) */}
              {(() => {
                const f1 = firmas.find(f => f.orden === 1);
                const f2 = firmas.find(f => f.orden === 2) || DEFAULT_FIRMAS[1];
                const isLocked2 = !f1?.firmado;
                const canSign2 = !isLocked2 && !f2.firmado;

                return (
                  <div className={`p-4 rounded-2xl border transition-all ${
                    f2.firmado
                      ? 'bg-emerald-50/70 border-emerald-300 ring-1 ring-emerald-300'
                      : isLocked2
                      ? 'bg-slate-100/80 border-slate-200 opacity-65'
                      : 'bg-white border-blue-200 shadow-xs'
                  }`}>
                    <div className="flex items-center justify-between text-xs mb-1">
                      <span className="font-black text-slate-400 text-[10px] uppercase">
                        2º Firma Consecutiva
                      </span>
                      {f2.firmado ? (
                        <span className="px-2 py-0.5 rounded-full bg-emerald-200 text-emerald-900 font-extrabold text-[9.5px]">
                          ✓ Firmado
                        </span>
                      ) : isLocked2 ? (
                        <span className="px-2 py-0.5 rounded-full bg-slate-200 text-slate-600 font-bold text-[9.5px] flex items-center gap-1">
                          <Lock className="w-2.5 h-2.5" /> Bloqueado (Esperando 1º)
                        </span>
                      ) : (
                        <span className="px-2 py-0.5 rounded-full bg-blue-100 text-blue-800 font-bold text-[9.5px]">
                          Listo para Firmar
                        </span>
                      )}
                    </div>

                    <div className="space-y-0.5 mb-2">
                      <div className="text-[11px] font-bold text-slate-500 uppercase">
                        Directora de Control de Proyectos:
                      </div>
                      <div className="text-sm font-black text-slate-900">
                        {f2.nombre}
                      </div>
                    </div>

                    {f2.firmado ? (
                      <div className="p-2 bg-white/90 rounded-xl border border-emerald-200 text-[10.5px] text-emerald-900 space-y-0.5 font-mono">
                        <div>Sello: <strong>{f2.tokenFirma}</strong></div>
                        <div className="text-[10px] text-slate-500">{f2.fechaFirma}</div>
                      </div>
                    ) : (
                      <button
                        type="button"
                        disabled={isLocked2}
                        onClick={() => handleSignStep(2)}
                        className={`w-full py-2 px-3 rounded-xl text-xs font-black shadow-xs transition-all ${
                          isLocked2
                            ? 'bg-slate-200 text-slate-400 cursor-not-allowed'
                            : 'bg-blue-700 hover:bg-blue-600 text-white cursor-pointer active:scale-95'
                        }`}
                      >
                        ✍️ Firmar como Ana Denise de la Ossa
                      </button>
                    )}
                  </div>
                );
              })()}

              {/* Step 3: Director General de Obras (Dropdown: Julio Ribon / Emiro Sanchez) */}
              {(() => {
                const f2 = firmas.find(f => f.orden === 2);
                const f3 = firmas.find(f => f.orden === 3) || DEFAULT_FIRMAS[2];
                const isLocked3 = !f2?.firmado;
                const canSign3 = !isLocked3 && !f3.firmado;

                return (
                  <div className={`p-4 rounded-2xl border transition-all ${
                    f3.firmado
                      ? 'bg-emerald-50/70 border-emerald-300 ring-1 ring-emerald-300'
                      : isLocked3
                      ? 'bg-slate-100/80 border-slate-200 opacity-65'
                      : 'bg-white border-blue-200 shadow-xs'
                  }`}>
                    <div className="flex items-center justify-between text-xs mb-1">
                      <span className="font-black text-slate-400 text-[10px] uppercase">
                        3º Firma Consecutiva
                      </span>
                      {f3.firmado ? (
                        <span className="px-2 py-0.5 rounded-full bg-emerald-200 text-emerald-900 font-extrabold text-[9.5px]">
                          ✓ Firmado por {f3.nombre}
                        </span>
                      ) : isLocked3 ? (
                        <span className="px-2 py-0.5 rounded-full bg-slate-200 text-slate-600 font-bold text-[9.5px] flex items-center gap-1">
                          <Lock className="w-2.5 h-2.5" /> Bloqueado (Esperando 2º)
                        </span>
                      ) : (
                        <span className="px-2 py-0.5 rounded-full bg-blue-100 text-blue-800 font-bold text-[9.5px]">
                          Listo para Firmar
                        </span>
                      )}
                    </div>

                    <div className="space-y-1 mb-2">
                      <div className="text-[11px] font-bold text-slate-500 uppercase">
                        Director General de Obras: <span className="text-red-500">* (Seleccionar)</span>
                      </div>
                      
                      {f3.firmado ? (
                        <div className="text-sm font-black text-slate-900">
                          {f3.nombre}
                        </div>
                      ) : (
                        <select
                          disabled={isLocked3}
                          value={selectedDirectorObras}
                          onChange={e => setSelectedDirectorObras(e.target.value)}
                          className="w-full text-xs font-bold border border-slate-300 rounded-lg p-2 bg-white text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-600 disabled:bg-slate-100 disabled:text-slate-400"
                        >
                          <option value="Julio Ribon">Julio Ribon (Director General de Obras)</option>
                          <option value="Emiro Sanchez">Emiro Sanchez (Director General de Obras)</option>
                        </select>
                      )}
                    </div>

                    {f3.firmado ? (
                      <div className="p-2 bg-white/90 rounded-xl border border-emerald-200 text-[10.5px] text-emerald-900 space-y-0.5 font-mono">
                        <div>Sello: <strong>{f3.tokenFirma}</strong></div>
                        <div className="text-[10px] text-slate-500">{f3.fechaFirma}</div>
                      </div>
                    ) : (
                      <button
                        type="button"
                        disabled={isLocked3}
                        onClick={() => handleSignStep(3)}
                        className={`w-full py-2 px-3 rounded-xl text-xs font-black shadow-xs transition-all ${
                          isLocked3
                            ? 'bg-slate-200 text-slate-400 cursor-not-allowed'
                            : 'bg-blue-700 hover:bg-blue-600 text-white cursor-pointer active:scale-95'
                        }`}
                      >
                        ✍️ Firmar como {selectedDirectorObras}
                      </button>
                    )}
                  </div>
                );
              })()}

              {/* Step 4: Gerente de Construcción (Alberto Bastidas) */}
              {(() => {
                const f3 = firmas.find(f => f.orden === 3);
                const f4 = firmas.find(f => f.orden === 4) || DEFAULT_FIRMAS[3];
                const isLocked4 = !f3?.firmado;
                const canSign4 = !isLocked4 && !f4.firmado;

                return (
                  <div className={`p-4 rounded-2xl border transition-all ${
                    f4.firmado
                      ? 'bg-emerald-50/70 border-emerald-300 ring-1 ring-emerald-300'
                      : isLocked4
                      ? 'bg-slate-100/80 border-slate-200 opacity-65'
                      : 'bg-white border-blue-200 shadow-xs'
                  }`}>
                    <div className="flex items-center justify-between text-xs mb-1">
                      <span className="font-black text-slate-400 text-[10px] uppercase">
                        4º Firma Consecutiva (Cierre)
                      </span>
                      {f4.firmado ? (
                        <span className="px-2 py-0.5 rounded-full bg-emerald-200 text-emerald-900 font-extrabold text-[9.5px]">
                          ✓ Firmado
                        </span>
                      ) : isLocked4 ? (
                        <span className="px-2 py-0.5 rounded-full bg-slate-200 text-slate-600 font-bold text-[9.5px] flex items-center gap-1">
                          <Lock className="w-2.5 h-2.5" /> Bloqueado (Esperando 3º)
                        </span>
                      ) : (
                        <span className="px-2 py-0.5 rounded-full bg-blue-100 text-blue-800 font-bold text-[9.5px]">
                          Listo para Firmar
                        </span>
                      )}
                    </div>

                    <div className="space-y-0.5 mb-2">
                      <div className="text-[11px] font-bold text-slate-500 uppercase">
                        Gerente de Construcción:
                      </div>
                      <div className="text-sm font-black text-slate-900">
                        {f4.nombre}
                      </div>
                    </div>

                    {f4.firmado ? (
                      <div className="p-2 bg-white/90 rounded-xl border border-emerald-200 text-[10.5px] text-emerald-900 space-y-0.5 font-mono">
                        <div>Sello: <strong>{f4.tokenFirma}</strong></div>
                        <div className="text-[10px] text-slate-500">{f4.fechaFirma}</div>
                      </div>
                    ) : (
                      <button
                        type="button"
                        disabled={isLocked4}
                        onClick={() => handleSignStep(4)}
                        className={`w-full py-2 px-3 rounded-xl text-xs font-black shadow-xs transition-all ${
                          isLocked4
                            ? 'bg-slate-200 text-slate-400 cursor-not-allowed'
                            : 'bg-emerald-600 hover:bg-emerald-500 text-white cursor-pointer active:scale-95'
                        }`}
                      >
                        ✍️ Firmar como Alberto Bastidas (Finalizar)
                      </button>
                    )}
                  </div>
                );
              })()}

            </div>
          </div>

          {/* 3. Automatic Notification & ZIP Delivery to Jacqueline Angelone */}
          {isAllSigned ? (
            <div className="bg-gradient-to-r from-emerald-500/15 via-emerald-500/10 to-blue-500/15 border-2 border-emerald-500 rounded-3xl p-6 space-y-4 shadow-lg animate-scaleIn">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-3 border-b border-emerald-200">
                <div className="flex items-center gap-3">
                  <div className="w-12 h-12 rounded-2xl bg-emerald-600 text-white flex items-center justify-center font-bold shadow-md shadow-emerald-600/30">
                    <Sparkles className="w-6 h-6" />
                  </div>
                  <div>
                    <span className="px-2 py-0.5 rounded-full bg-emerald-200 text-emerald-950 font-black text-[10px] uppercase tracking-wider">
                      Notificación de Contrato Activada
                    </span>
                    <h4 className="text-base sm:text-lg font-black text-slate-900 mt-0.5">
                      Expediente Completo Notificado a Jacqueline Angelone
                    </h4>
                    <p className="text-xs text-slate-600">
                      Destinataria: <strong className="text-slate-900">Jacqueline Angelone</strong> (Contratos & Minutas) · <span className="font-mono text-emerald-800">jangelone@aedconstructores.com</span>
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  disabled={isZipping}
                  onClick={handleDownloadZipPackage}
                  className="px-5 py-3 bg-emerald-700 hover:bg-emerald-600 text-white rounded-2xl text-xs font-black shadow-lg shadow-emerald-700/30 transition-all cursor-pointer active:scale-95 flex items-center gap-2 self-start sm:self-center"
                >
                  {isZipping ? (
                    <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                  ) : (
                    <Package className="w-5 h-5 text-amber-300" />
                  )}
                  <span>Descargar Expediente Completo (.zip)</span>
                </button>
              </div>

              {/* Success alert on zip download */}
              {zipSuccessNotification && (
                <div className="p-3 bg-emerald-100 border border-emerald-300 rounded-xl text-xs text-emerald-950 font-bold flex items-center gap-2 animate-fade-in">
                  <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
                  <span>¡Archivo .zip generado y descargado exitosamente con los 5 documentos reglamentarios!</span>
                </div>
              )}

              {/* 5 Files Included in ZIP Detailed Breakdown */}
              <div className="space-y-2">
                <span className="text-[11px] font-black uppercase text-slate-700 tracking-wider block">
                  Documentos vinculantes consolidados en el archivo comprimido (.zip):
                </span>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                  {/* File 1 */}
                  <div className="p-2.5 bg-white rounded-xl border border-emerald-200 flex items-center justify-between gap-2 shadow-2xs">
                    <div className="flex items-center gap-2">
                      <FileText className="w-4 h-4 text-emerald-600 shrink-0" />
                      <div>
                        <div className="font-bold text-slate-900 text-[11px]">
                          1. Acta de Adjudicación Firmada (PDF)
                        </div>
                        <div className="text-[10px] text-slate-500">
                          Cuadro comparativo con 4 firmas institucionales y sellos
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={handlePreviewActa}
                      className="p-1 text-emerald-700 hover:text-emerald-900 hover:bg-emerald-50 rounded cursor-pointer"
                      title="Ver o imprimir"
                    >
                      <Eye className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  {/* File 2 */}
                  <div className="p-2.5 bg-white rounded-xl border border-emerald-200 flex items-center justify-between gap-2 shadow-2xs">
                    <div className="flex items-center gap-2">
                      <FileSpreadsheet className="w-4 h-4 text-emerald-600 shrink-0" />
                      <div>
                        <div className="font-bold text-slate-900 text-[11px]">
                          2. Excel Oferta del Contratista (.xlsx)
                        </div>
                        <div className="text-[10px] text-slate-500">
                          Plantilla oficial con insumos cotizados y factores AIU
                        </div>
                      </div>
                    </div>
                    <span className="text-[10px] font-bold text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded">
                      Generado
                    </span>
                  </div>

                  {/* File 3 */}
                  <div className="p-2.5 bg-white rounded-xl border border-emerald-200 flex items-center justify-between gap-2 shadow-2xs">
                    <div className="flex items-center gap-2">
                      <Layers className="w-4 h-4 text-purple-600 shrink-0" />
                      <div>
                        <div className="font-bold text-slate-900 text-[11px]">
                          3. Propuesta Comercial y Anexos
                        </div>
                        <div className="text-[10px] text-slate-500">
                          {adjudicadoProp.propuestaEconomica?.nombre || 'Propuesta formal del contratista'}
                        </div>
                      </div>
                    </div>
                    <span className="text-[10px] font-bold text-purple-700 bg-purple-50 px-1.5 py-0.5 rounded">
                      Anexo
                    </span>
                  </div>

                  {/* File 4 */}
                  <div className="p-2.5 bg-white rounded-xl border border-emerald-200 flex items-center justify-between gap-2 shadow-2xs">
                    <div className="flex items-center gap-2">
                      <FileText className="w-4 h-4 text-blue-600 shrink-0" />
                      <div>
                        <div className="font-bold text-slate-900 text-[11px]">
                          4. Términos de Referencia & Condiciones Técnicas
                        </div>
                        <div className="text-[10px] text-slate-500">
                          Términos contractuales oficiales utilizados en la licitación
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={handleDownloadTerminos}
                      className="p-1 text-blue-700 hover:text-blue-900 hover:bg-blue-50 rounded cursor-pointer"
                      title="Ver documento"
                    >
                      <Eye className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  {/* File 5 */}
                  <div className="p-2.5 bg-white rounded-xl border border-emerald-200 flex items-center justify-between gap-2 shadow-2xs sm:col-span-2">
                    <div className="flex items-center gap-2">
                      <Building className="w-4 h-4 text-blue-700 shrink-0" />
                      <div>
                        <div className="font-bold text-slate-900 text-[11px]">
                          5. Solicitud Oficial de Contratación (PDF con Objeto y Alcance)
                        </div>
                        <div className="text-[10px] text-slate-500">
                          Objeto contractual formal: {requerimiento.objetoContrato || requerimiento.nombre}
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={handleDownloadSolicitud}
                      className="p-1 text-blue-700 hover:text-blue-900 hover:bg-blue-50 rounded cursor-pointer"
                      title="Ver solicitud oficial"
                    >
                      <Eye className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            </div>
          ) : (
            <div className="p-4 bg-blue-50/70 border border-blue-200 rounded-2xl flex items-center justify-between gap-3 text-xs text-blue-950">
              <div className="flex items-center gap-2.5">
                <Mail className="w-5 h-5 text-blue-700 shrink-0" />
                <div>
                  <strong>Entrega pendiente para Jacqueline Angelone:</strong> Al completarse las 4 firmas consecutivas se habilitará automáticamente el envío y la descarga del archivo comprimido (.zip) con los 5 documentos vinculantes.
                </div>
              </div>
              <span className="font-bold text-blue-800 text-[11px] shrink-0">
                Faltan {4 - firmasCompletadas} firmas
              </span>
            </div>
          )}

        </div>

        {/* Modal Footer */}
        <div className="p-4 bg-slate-100 border-t border-slate-200 flex items-center justify-between">
          <div className="text-[11px] text-slate-500">
            Adjudicado a: <strong className="text-slate-800">{adjudicadoProp.nombre}</strong> ({adjudicadoProp.tipoContrato})
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 bg-white hover:bg-slate-50 text-slate-700 border border-slate-300 rounded-xl text-xs font-bold transition-all cursor-pointer shadow-2xs"
            >
              Cerrar
            </button>
          </div>
        </div>

      </div>
    </div>
  );
};
