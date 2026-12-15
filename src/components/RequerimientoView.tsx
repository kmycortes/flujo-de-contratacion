import React, { useState, useRef, useEffect } from 'react';
import { EdtRow, PlanoItem, ObraSeleccionada, RequerimientoRecord, FlowStatus, EdtDetalle, AppView, TipoContratacionLicitacion } from '../types';
import { fmtMoney, fmtQty } from '../utils/excelParser';
import { EDT_CATALOGO } from '../data/edtCatalogo';
import {
  ACTIVIDADES_NEGOCIACION,
  TERMINOS_REFERENCIA_FILES
} from '../data/semanasYTerminosData';
import {
  getFechaDiligenciamientoIso,
  getMinFechaInicioIso,
  formatIsoDateEs,
  detectarTerminoReferenciaPorEspecialidad,
  downloadTerminoReferenciaExcel,
  detectarActividadNegociacion
} from '../utils/semanasYTerminosUtils';
import {
  ArrowLeft,
  ArrowRight,
  Search,
  FileText,
  Calendar,
  Layers,
  CheckCircle2,
  AlertTriangle,
  Send,
  CheckCheck,
  Building,
  Paperclip,
  Trash2,
  LayoutDashboard,
  Tag,
  Clock,
  Database,
  Sparkles,
  RotateCcw,
  Check,
  X,
  ShieldCheck,
  FileCheck2,
  HelpCircle,
  FileSpreadsheet,
  PackageCheck,
  Scale,
  Lock,
  Download,
  ShieldAlert
} from 'lucide-react';

interface Props {
  obra: ObraSeleccionada | null;
  reqApproved: boolean;
  edtRows: EdtRow[];
  setEdtRows: React.Dispatch<React.SetStateAction<EdtRow[]>>;
  planos: PlanoItem[];
  setPlanos: React.Dispatch<React.SetStateAction<PlanoItem[]>>;
  onOpenEdtModal: (rowIdx: number) => void;
  onViewAnexo: (rowIdx: number) => void;
  onNavigate: (view: AppView) => void;
  activeRequerimiento?: RequerimientoRecord | null;
  contratacionStatus?: FlowStatus;
  onUpdateActiveReqName?: (name: string) => void;
  onUpdateActiveReqSolicitante?: (solicitante: string) => void;
  onUpdateActiveReqTipoContratacion?: (tipo: TipoContratacionLicitacion) => void;
  onUpdateStatus?: (status: 'draft' | 'sent' | 'approved') => void;
  onUpdateRequerimiento?: (updated: RequerimientoRecord) => void;
  onOpenExportables?: () => void;
}

function calculateDurationDays(startStr: string, endStr: string): number | null {
  if (!startStr || !endStr) return null;
  const s = new Date(startStr);
  const e = new Date(endStr);
  const diffTime = e.getTime() - s.getTime();
  if (isNaN(diffTime) || diffTime < 0) return null;
  return Math.round(diffTime / (1000 * 60 * 60 * 24)) + 1;
}

function scoreMatch(query: string, text: string): number {
  const q = String(query || '').toLowerCase();
  const t = String(text || '').toLowerCase();
  const qWords = q.split(/[\s,.\-_/]+/).filter(w => w.length > 2);
  if (qWords.length === 0) return 0;
  let hits = 0;
  qWords.forEach(w => {
    if (t.includes(w)) hits++;
  });
  return hits / qWords.length;
}

export const RequerimientoView: React.FC<Props> = ({
  obra,
  reqApproved,
  edtRows,
  setEdtRows,
  planos,
  setPlanos,
  onOpenEdtModal,
  onViewAnexo,
  onNavigate,
  activeRequerimiento,
  contratacionStatus,
  onUpdateActiveReqName,
  onUpdateActiveReqSolicitante,
  onUpdateActiveReqTipoContratacion,
  onUpdateStatus,
  onUpdateRequerimiento,
  onOpenExportables
}) => {
  // contratacionStatus defines the workflow state of Step 3 (Contratación)
  const [edtStatus, setEdtStatus] = useState<'pending' | 'sent' | 'approved'>(
    contratacionStatus === 'approved' || activeRequerimiento?.contratacionStatus === 'approved'
      ? 'approved'
      : contratacionStatus === 'sent' || activeRequerimiento?.contratacionStatus === 'sent'
      ? 'sent'
      : 'pending'
  );

  useEffect(() => {
    if (contratacionStatus) {
      setEdtStatus(contratacionStatus === 'draft' ? 'pending' : contratacionStatus);
    } else if (activeRequerimiento?.contratacionStatus) {
      setEdtStatus(
        activeRequerimiento.contratacionStatus === 'draft'
          ? 'pending'
          : activeRequerimiento.contratacionStatus
      );
    }
  }, [contratacionStatus, activeRequerimiento?.contratacionStatus]);

  const [validationAlert, setValidationAlert] = useState<string | null>(null);
  const [successAlert, setSuccessAlert] = useState<string | null>(null);
  const planoInputRef = useRef<HTMLInputElement>(null);

  // Bulk date state
  const [bulkInicio, setBulkInicio] = useState('');
  const [bulkFin, setBulkFin] = useState('');
  const [showBulkDateBar, setShowBulkDateBar] = useState(false);

  if (!reqApproved) {
    return (
      <div className="max-w-4xl mx-auto px-4 py-16 text-center animate-fade-in">
        <div className="p-8 bg-white rounded-2xl border border-slate-200 shadow-sm max-w-lg mx-auto">
          <AlertTriangle className="w-12 h-12 text-amber-500 mx-auto mb-3" />
          <h3 className="text-base font-bold text-slate-800">
            Aún no hay una solicitud de proyección aprobada por Control
          </h3>
          <p className="text-xs text-slate-500 mt-2 max-w-md mx-auto mb-6 leading-relaxed">
            Para estructurar el requerimiento final con códigos EDT, cronograma y planos, primero completa y envía la solicitud en el paso 2 y obtén la autorización del usuario de Control.
          </p>
          <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => onNavigate('requerimiento')}
              className="w-full sm:w-auto px-5 py-2.5 bg-[#1a3560] hover:bg-[#0f2340] text-white rounded-xl text-xs font-bold transition-all shadow-xs cursor-pointer"
            >
              Ir a Solicitud de Proyección (Paso 2)
            </button>
            <button
              type="button"
              onClick={() => onNavigate('tablero')}
              className="w-full sm:w-auto px-5 py-2.5 bg-amber-500 hover:bg-amber-400 text-slate-950 rounded-xl text-xs font-bold transition-all shadow-xs cursor-pointer"
            >
              Ir al Tablero de Requerimientos
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Fechas límite: se bloquean las 3 semanas (21 días) siguientes a la fecha de diligenciamiento del requerimiento
  const fechaDiligenciamientoIso = getFechaDiligenciamientoIso(activeRequerimiento);
  const minFechaInicioIso = getMinFechaInicioIso(activeRequerimiento);

  // Detección automática de Términos de Referencia (.xlsx) por especialidad y actividad AJ
  const detectedTrFile = detectarTerminoReferenciaPorEspecialidad(activeRequerimiento, edtRows);
  const { actividad: detectedActividadNeg, requiereAprobacionJunta } = detectarActividadNegociacion(activeRequerimiento);

  // Row date changer (bloqueando fechas de inicio dentro de las 3 semanas siguientes a la fecha de diligenciamiento; fecha fin libre)
  const handleDateChange = (idx: number, field: 'fechaInicio' | 'fechaFin', val: string) => {
    if (field === 'fechaInicio' && val && val < minFechaInicioIso) {
      setValidationAlert(
        `Fecha de inicio bloqueada: las 3 semanas siguientes a la fecha de diligenciamiento (${formatIsoDateEs(fechaDiligenciamientoIso)}) están bloqueadas. La primera fecha habilitada es ${formatIsoDateEs(minFechaInicioIso)}.`
      );
      return;
    }
    setValidationAlert(null);
    setEdtRows(prev =>
      prev.map((r, i) => {
        if (i !== idx) return r;
        return {
          ...r,
          [field]: val
        };
      })
    );
  };

  // Direct EDT Code changer
  const handleDirectEdtChange = (idx: number, val: string) => {
    setEdtRows(prev =>
      prev.map((r, i) => {
        if (i !== idx) return r;
        const matchingCat = EDT_CATALOGO.find(
          c => c.codigoEdt.toLowerCase() === val.trim().toLowerCase()
        );
        return {
          ...r,
          edtCode: val.toUpperCase(),
          edtDetalle: matchingCat || r.edtDetalle
        };
      })
    );
  };

  // Auto assign EDT suggested codes to all rows
  const handleAutoAssignAllEdt = () => {
    setEdtRows(prev =>
      prev.map(row => {
        if (row.edtCode && row.edtCode.trim() !== '') return row;
        // Search best match
        const matches = EDT_CATALOGO.map(c => ({
          ...c,
          score: scoreMatch(row.nombre, `${c.descripcion} ${c.categoria}`)
        })).sort((a, b) => (b.score || 0) - (a.score || 0));

        const best = matches[0];
        if (best && (best.score || 0) > 0) {
          return {
            ...row,
            edtCode: best.codigoEdt,
            edtDetalle: best
          };
        }
        // fallback to generic category match
        const catMatch = EDT_CATALOGO.find(c =>
          row.nombre.toLowerCase().includes(c.categoria.toLowerCase())
        );
        if (catMatch) {
          return {
            ...row,
            edtCode: catMatch.codigoEdt,
            edtDetalle: catMatch
          };
        }
        // default fallback
        const defaultEdt = EDT_CATALOGO[0];
        return {
          ...row,
          edtCode: defaultEdt.codigoEdt,
          edtDetalle: defaultEdt
        };
      })
    );
    setSuccessAlert('Se han asignado códigos EDT sugeridos automáticamente a los insumos.');
    setTimeout(() => setSuccessAlert(null), 4000);
  };

  // Bulk apply dates to all rows
  const handleApplyBulkDates = () => {
    if (!bulkInicio || !bulkFin) {
      setValidationAlert('Debes seleccionar fecha de inicio y fecha de fin para aplicar a todos.');
      return;
    }
    if (bulkInicio < minFechaInicioIso) {
      setValidationAlert(
        `Fecha de inicio bloqueada: las 3 semanas siguientes a la fecha de diligenciamiento (${formatIsoDateEs(fechaDiligenciamientoIso)}) están bloqueadas. Selecciona una fecha de inicio a partir del ${formatIsoDateEs(minFechaInicioIso)}.`
      );
      return;
    }
    if (bulkFin < bulkInicio) {
      setValidationAlert('La fecha de fin debe ser igual o posterior a la fecha de inicio.');
      return;
    }
    setEdtRows(prev =>
      prev.map(r => ({
        ...r,
        fechaInicio: bulkInicio,
        fechaFin: bulkFin
      }))
    );
    setValidationAlert(null);
    setSuccessAlert(`Fechas (${bulkInicio} a ${bulkFin}) aplicadas a todos los insumos.`);
    setShowBulkDateBar(false);
    setTimeout(() => setSuccessAlert(null), 4000);
  };

  // Plan attachments
  const handlePlanoAttach = (files: FileList | null) => {
    if (!files || files.length === 0) return;
    const newPlanos: PlanoItem[] = [];
    for (let i = 0; i < files.length; i++) {
      newPlanos.push({
        id: 'plano-' + Date.now() + '-' + i,
        name: files[i].name,
        size: files[i].size,
        uploadedAt: new Date().toLocaleTimeString('es-CO')
      });
    }
    setPlanos(prev => [...prev, ...newPlanos]);
    setSuccessAlert(`Se han adjuntado ${files.length} plano(s) correctamente.`);
    setTimeout(() => setSuccessAlert(null), 3000);
  };

  // Add demo reference plan for easy testing
  const handleAttachDemoPlano = () => {
    const demoPlano: PlanoItem = {
      id: 'plano-demo-' + Date.now(),
      name: `PL-EST-${(planos.length + 1).toString().padStart(2, '0')}_Plano_Estructural_Cimentacion.dwg`,
      size: 2458900,
      uploadedAt: new Date().toLocaleTimeString('es-CO')
    };
    setPlanos(prev => [...prev, demoPlano]);
    setSuccessAlert('Plano de referencia técnico agregado exitosamente.');
    setTimeout(() => setSuccessAlert(null), 3000);
  };

  const removePlano = (id: string) => {
    setPlanos(prev => prev.filter(p => p.id !== id));
  };

  // Validation conditions
  const allCodesAssigned = edtRows.length > 0 && edtRows.every(r => !!r.edtCode && r.edtCode.trim() !== '');
  const missingCodesCount = edtRows.filter(r => !r.edtCode || r.edtCode.trim() === '').length;

  const allDatesValid =
    edtRows.length > 0 &&
    edtRows.every(
      r =>
        !!r.fechaInicio &&
        !!r.fechaFin &&
        r.fechaInicio >= minFechaInicioIso &&
        r.fechaFin >= r.fechaInicio
    );
  const missingDatesCount = edtRows.filter(
    r =>
      !r.fechaInicio ||
      !r.fechaFin ||
      r.fechaInicio < minFechaInicioIso ||
      r.fechaFin < r.fechaInicio
  ).length;

  const hasPlanos = planos.length > 0;
  const isReadyToSend = allCodesAssigned && allDatesValid && hasPlanos;

  const handleChangeEspecialidadTR = (newTrId: string) => {
    if (!activeRequerimiento || !onUpdateRequerimiento) return;
    if (newTrId === 'auto') {
      onUpdateRequerimiento({
        ...activeRequerimiento,
        terminoReferenciaEspecialidadId: undefined,
        terminoReferenciaNombreArchivo: undefined
      });
    } else if (newTrId === 'none') {
      onUpdateRequerimiento({
        ...activeRequerimiento,
        terminoReferenciaEspecialidadId: 'none',
        terminoReferenciaNombreArchivo: undefined
      });
    } else {
      const found = TERMINOS_REFERENCIA_FILES.find(t => t.id === newTrId);
      onUpdateRequerimiento({
        ...activeRequerimiento,
        terminoReferenciaEspecialidadId: found ? found.id : null,
        terminoReferenciaNombreArchivo: found ? found.fileName : undefined
      });
    }
  };

  const handleChangeActividadNegociacion = (newActId: string) => {
    if (!activeRequerimiento || !onUpdateRequerimiento) return;
    if (newActId === 'auto') {
      onUpdateRequerimiento({
        ...activeRequerimiento,
        actividadNegociacionId: undefined,
        requiereAprobacionJunta: undefined
      });
    } else if (newActId === 'none') {
      onUpdateRequerimiento({
        ...activeRequerimiento,
        actividadNegociacionId: 'none',
        requiereAprobacionJunta: false
      });
    } else {
      const found = ACTIVIDADES_NEGOCIACION.find(a => a.id === newActId);
      onUpdateRequerimiento({
        ...activeRequerimiento,
        actividadNegociacionId: found ? found.id : null,
        requiereAprobacionJunta: found ? found.codigoAnticipoJunta === 'AJ' || found.requiereJunta : false
      });
    }
  };

  // Send requirement for contracting (al completar el formulario, incluye automáticamente los Términos de Referencia por especialidad si aplican)
  const handleSendEdt = () => {
    setValidationAlert(null);
    setSuccessAlert(null);

    if (edtRows.length === 0) {
      setValidationAlert('No hay insumos en el requerimiento para contratar.');
      return;
    }
    if (!allCodesAssigned) {
      setValidationAlert(
        `Faltan códigos EDT por asignar en ${missingCodesCount} insumo(s). Puedes asignarlos fila por fila o hacer clic en "Auto-asignar EDT sugeridos".`
      );
      return;
    }
    if (!allDatesValid) {
      setValidationAlert(
        `Faltan fechas válidas de programación en ${missingDatesCount} insumo(s). Recuerda que las 3 semanas siguientes a la fecha de diligenciamiento (${formatIsoDateEs(fechaDiligenciamientoIso)}) están bloqueadas (inicio mínimo: ${formatIsoDateEs(minFechaInicioIso)}) y fecha fin >= fecha inicio.`
      );
      return;
    }
    if (!hasPlanos) {
      setValidationAlert(
        'Debes adjuntar al menos un plano de referencia antes de enviar la solicitud (o hacer clic en "+ Agregar plano demo").'
      );
      return;
    }

    // Incluir automáticamente los Términos de Referencia que aplican según la especialidad y persistir actividad AJ
    if (activeRequerimiento && onUpdateRequerimiento) {
      onUpdateRequerimiento({
        ...activeRequerimiento,
        edtRows,
        planos,
        contratacionStatus: 'sent',
        terminoReferenciaEspecialidadId: detectedTrFile ? detectedTrFile.id : 'none',
        terminoReferenciaNombreArchivo: detectedTrFile ? detectedTrFile.fileName : undefined,
        actividadNegociacionId: detectedActividadNeg ? detectedActividadNeg.id : activeRequerimiento.actividadNegociacionId,
        requiereAprobacionJunta
      });
    }

    setEdtStatus('sent');
    onUpdateStatus?.('sent');
    setSuccessAlert(
      detectedTrFile
        ? `¡Solicitud de contratación enviada! Se incluyeron automáticamente los Términos de Referencia de la especialidad: "${detectedTrFile.fileName}".`
        : '¡Solicitud de contratación enviada! Esta especialidad no cuenta con archivo de Términos de Referencia específico; se utilizarán los documentos y adjuntos extraídos desde Costos.'
    );
  };

  // Approve requirement (Revisor user)
  const handleApproveEdt = () => {
    setValidationAlert(null);
    setSuccessAlert(null);

    if (edtStatus !== 'sent') {
      setValidationAlert(
        'Primero debes enviar la solicitud de contratación para que el usuario revisor pueda aprobarla.'
      );
      return;
    }

    setEdtStatus('approved');
    onUpdateStatus?.('approved');
    setSuccessAlert(
      '¡Requerimiento de contratación aprobado exitosamente por el usuario revisor! El proceso de contratación ha sido completado y actualizado en el Tablero de Control.'
    );
  };

  // Reopen requirement to draft
  const handleReopenEdt = () => {
    setEdtStatus('pending');
    onUpdateStatus?.('draft');
    setSuccessAlert('El requerimiento ha sido reabierto a estado Borrador para edición.');
    setTimeout(() => setSuccessAlert(null), 3000);
  };

  return (
    <div className="max-w-[1600px] mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6 animate-fade-in">
      {/* Header */}
      <div className="flex items-center gap-3 pb-4 border-b border-slate-200">
        <div>
          <div className="flex items-center gap-2">
            <span className="px-2.5 py-0.5 rounded-md bg-purple-100 text-purple-900 text-[11px] font-extrabold uppercase tracking-wide">
              PASO 3 · REQUERIMIENTO
            </span>
            <h2 className="text-xl font-black text-[#1a3560]">
              Requerimiento Consolidado & EDT
            </h2>
          </div>
          <p className="text-xs text-slate-500 mt-0.5">
            Consolidación de insumos requeridos con código EDT del catálogo técnico, especificación de anexo y cronograma de programación
          </p>
        </div>
      </div>

      {/* Active Requirement Details Banner */}
      <div className="bg-gradient-to-r from-slate-900 via-[#1a3560] to-slate-900 text-white rounded-2xl p-5 shadow-sm border border-slate-800">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-start sm:items-center gap-4 flex-wrap flex-1">
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-amber-400 text-slate-950 font-mono font-black text-sm tracking-wide shadow-xs">
                <Tag className="w-4 h-4 text-slate-900" />
                {activeRequerimiento?.consecutivoCodigo || (obra ? `${obra.codigo}-001` : 'REQ-001')}
              </span>
            </div>

            <div className="flex-1 min-w-[260px]">
              <label
                htmlFor="req-view-name-input"
                className="text-[10px] font-bold text-slate-300 uppercase tracking-wider block"
              >
                Nombre del Requerimiento:
              </label>
              <input
                id="req-view-name-input"
                type="text"
                value={activeRequerimiento?.nombre || ''}
                onChange={e => onUpdateActiveReqName?.(e.target.value)}
                placeholder="Nombre descriptivo del requerimiento"
                className="w-full bg-white/10 hover:bg-white/15 focus:bg-white/20 text-white placeholder:text-slate-400 font-bold text-sm px-3 py-1.5 rounded-lg border border-white/20 focus:border-amber-400 focus:outline-none transition-all mt-0.5"
                title="Edita el nombre del requerimiento vinculado al tablero de control"
              />
            </div>

            <div className="w-full sm:w-auto min-w-[190px]">
              <label
                htmlFor="req-view-solicitante-input"
                className="text-[10px] font-bold text-slate-300 uppercase tracking-wider block"
              >
                Solicitante:
              </label>
              <input
                id="req-view-solicitante-input"
                type="text"
                value={activeRequerimiento?.solicitante || ''}
                onChange={e => onUpdateActiveReqSolicitante?.(e.target.value)}
                placeholder="Ingeniero / Residente"
                className="w-full bg-white/10 hover:bg-white/15 focus:bg-white/20 text-white placeholder:text-slate-400 text-xs px-3 py-1.5 rounded-lg border border-white/20 focus:border-amber-400 focus:outline-none transition-all mt-0.5"
              />
            </div>

            <div className="w-full sm:w-auto min-w-[220px]">
              <label
                htmlFor="req-view-tipo-contratacion"
                className="text-[10px] font-bold text-amber-300 uppercase tracking-wider block"
              >
                Tipo de Contratación (Plantilla):
              </label>
              <select
                id="req-view-tipo-contratacion"
                value={activeRequerimiento?.tipoContratacion || 'TODO COSTO'}
                onChange={e => onUpdateActiveReqTipoContratacion?.(e.target.value as TipoContratacionLicitacion)}
                className="w-full bg-slate-900 hover:bg-slate-800 text-amber-200 font-bold text-xs px-3 py-1.5 rounded-lg border border-amber-400/50 focus:border-amber-400 focus:outline-none transition-all mt-0.5 cursor-pointer"
                title="Selecciona el tipo de contratación para elegir automáticamente la plantilla oficial de licitación al exportar para Compras"
              >
                <option value="TODO COSTO">TODO COSTO</option>
                <option value="MANO DE OBRA">MANO DE OBRA</option>
                <option value="SUM+INST">SUMINISTRO E INSTALACIÓN (SUM+INST)</option>
              </select>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0 pt-2 lg:pt-0 border-t lg:border-t-0 border-white/10">
            <div className="text-right text-xs">
              <span className="text-slate-300 block text-[11px]">Estado de Contratación:</span>
              <span
                className={`inline-block px-3 py-1 rounded-full text-xs font-extrabold mt-0.5 ${
                  edtStatus === 'approved'
                    ? 'bg-emerald-400 text-slate-950 font-black'
                    : edtStatus === 'sent'
                    ? 'bg-blue-400 text-slate-950 font-black'
                    : 'bg-amber-400 text-slate-950 font-black'
                }`}
              >
                {edtStatus === 'approved'
                  ? '✓ Contratación Aprobada'
                  : edtStatus === 'sent'
                  ? '✉ Solicitud Enviada a Revisor'
                  : '✎ Borrador de Contratación'}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Obra Metadata Bar */}
      {obra && (
        <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap items-center gap-6 text-xs text-slate-600 shadow-xs">
          <div className="flex items-center gap-2">
            <Building className="w-4 h-4 text-blue-800" />
            <span>
              Macroproyecto: <strong className="text-slate-800">{obra.macro}</strong>
            </span>
          </div>
          <div>
            <span>
              Nombre de obra: <strong className="text-slate-800">{obra.nombreObra}</strong>
            </span>
          </div>
          <div>
            <span>
              Etapa: <strong className="text-slate-800">{obra.etapa}</strong>
            </span>
          </div>
          <div>
            <span>
              Código Obra: <strong className="text-blue-900 font-mono font-bold">{obra.codigo}</strong>
            </span>
          </div>
          <div className="ml-auto flex items-center gap-2 text-slate-500">
            <Database className="w-3.5 h-3.5 text-blue-700" />
            <span>Catálogo EDT & Especificaciones Técnicas:</span>
            <span className="font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
              Activo ({EDT_CATALOGO.length} EDT)
            </span>
          </div>
        </div>
      )}

      {/* Validation/Success banners */}
      {validationAlert && (
        <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs flex items-start gap-3 animate-fade-in shadow-xs">
          <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5 text-red-600" />
          <div>
            <h4 className="font-bold text-red-800">Validación pendiente para contratación</h4>
            <p className="mt-0.5">{validationAlert}</p>
          </div>
        </div>
      )}

      {successAlert && (
        <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs flex items-start gap-3 animate-fade-in shadow-xs">
          <CheckCircle2 className="w-5 h-5 shrink-0 mt-0.5 text-emerald-600" />
          <div>
            <h4 className="font-bold text-emerald-900">Operación exitosa</h4>
            <p className="mt-0.5">{successAlert}</p>
          </div>
        </div>
      )}

      {/* Quick Action Toolbar */}
      <div className="bg-white border border-slate-200 rounded-xl p-3.5 flex flex-wrap items-center justify-between gap-3 text-xs shadow-xs">
        <div className="flex items-center gap-2 flex-wrap">
          <span className="font-bold text-slate-700">Herramientas rápidas:</span>
          
          <button
            type="button"
            onClick={handleAutoAssignAllEdt}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-purple-50 hover:bg-purple-100 text-purple-900 border border-purple-200 rounded-lg font-bold transition-all cursor-pointer active:scale-95 shadow-2xs"
            title="Asigna automáticamente los códigos EDT más coincidentes a todos los insumos"
          >
            <Sparkles className="w-3.5 h-3.5 text-purple-600" />
            Auto-asignar EDT sugeridos ({missingCodesCount} pendientes)
          </button>

          <button
            type="button"
            onClick={() => setShowBulkDateBar(!showBulkDateBar)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-blue-50 hover:bg-blue-100 text-blue-900 border border-blue-200 rounded-lg font-bold transition-all cursor-pointer active:scale-95 shadow-2xs"
            title="Establece fecha de inicio y fin para todas las filas al mismo tiempo"
          >
            <Calendar className="w-3.5 h-3.5 text-blue-700" />
            Aplicar fechas a todos ({missingDatesCount} pendientes)
          </button>

          <button
            type="button"
            onClick={handleAttachDemoPlano}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-900 border border-emerald-200 rounded-lg font-bold transition-all cursor-pointer active:scale-95 shadow-2xs"
            title="Agrega un plano de referencia estructural demo con un clic"
          >
            <Paperclip className="w-3.5 h-3.5 text-emerald-600" />
            + Agregar plano demo (.dwg)
          </button>
        </div>

        <div className="flex items-center gap-2 text-[11px] text-slate-500">
          <span>Insumos a contratar: <strong className="text-slate-800">{edtRows.length}</strong></span>
          <span>·</span>
          <span>Planos adjuntos: <strong className="text-slate-800">{planos.length}</strong></span>
        </div>
      </div>

      {/* Bulk Date Bar Dropdown */}
      {showBulkDateBar && (
        <div className="bg-blue-50/70 border border-blue-200 rounded-xl p-4 flex flex-wrap items-center gap-4 text-xs animate-fade-in">
          <div className="font-bold text-blue-950 flex items-center gap-1.5">
            <Calendar className="w-4 h-4 text-blue-700" />
            Programación masiva para todos los insumos:
          </div>

          <div className="flex items-center gap-2">
            <label className="text-slate-600 font-semibold">Fecha Inicio (mín. {formatIsoDateEs(minFechaInicioIso)}):</label>
            <input
              type="date"
              min={minFechaInicioIso}
              value={bulkInicio}
              onChange={e => setBulkInicio(e.target.value)}
              className="px-2.5 py-1 bg-white border border-slate-300 rounded text-xs font-mono text-slate-800 focus:outline-none focus:ring-1 focus:ring-blue-600"
            />
          </div>

          <div className="flex items-center gap-2">
            <label className="text-slate-600 font-semibold">Fecha Fin (autonomía solicitante):</label>
            <input
              type="date"
              min={bulkInicio || minFechaInicioIso}
              value={bulkFin}
              onChange={e => setBulkFin(e.target.value)}
              className="px-2.5 py-1 bg-white border border-slate-300 rounded text-xs font-mono text-slate-800 focus:outline-none focus:ring-1 focus:ring-blue-600"
            />
          </div>

          <button
            type="button"
            onClick={handleApplyBulkDates}
            className="px-3.5 py-1.5 bg-[#1a3560] hover:bg-[#0f2340] text-white rounded-lg font-bold transition-all cursor-pointer shadow-xs active:scale-95"
          >
            Aplicar a los {edtRows.length} insumos
          </button>

          <button
            type="button"
            onClick={() => setShowBulkDateBar(false)}
            className="px-2.5 py-1 bg-white hover:bg-slate-100 text-slate-600 border border-slate-200 rounded-lg text-xs transition-all cursor-pointer"
          >
            Cancelar
          </button>
        </div>
      )}

      {/* Aviso de Regla de Calendario (+3 semanas bloqueadas desde diligenciamiento) */}
      <div className="bg-blue-50/80 border border-blue-200 rounded-xl px-4 py-2.5 text-xs text-blue-950 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Lock className="w-4 h-4 text-blue-700 shrink-0" />
          <span>
            <strong>Regla de Programación de Actividades:</strong> Fecha de diligenciamiento del requerimiento:{' '}
            <strong className="font-mono">{formatIsoDateEs(fechaDiligenciamientoIso)}</strong>. Las 3 semanas siguientes quedan bloqueadas en el calendario (primera fecha de inicio permitida:{' '}
            <strong className="font-mono text-blue-900">{formatIsoDateEs(minFechaInicioIso)}</strong>). La <strong>Fecha de Fin</strong> es de libre autonomía del solicitante.
          </span>
        </div>
      </div>

      {/* Consolidated Table */}
      <div className="bg-white border border-slate-200 rounded-2xl shadow-xs overflow-hidden">
        <div className="p-4 border-b border-slate-100 bg-slate-50/80 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h3 className="text-xs font-bold text-[#1a3560] uppercase tracking-wider">
              Panel del Requerimiento · Insumos, Presupuesto, EDT & Programación
            </h3>
            <p className="text-[11px] text-slate-500 mt-0.5">
              Campos consolidados con el presupuesto base, la nueva proyección solicitada y la asignación técnica de EDT.
            </p>
          </div>
          <div className="flex items-center gap-3">
            <span className="text-[11px] font-semibold text-slate-600 bg-white px-2.5 py-1 rounded-md border border-slate-200">
              Total Insumos: <strong>{edtRows.length}</strong>
            </span>
          </div>
        </div>

        <div className="overflow-x-auto max-h-[620px]">
          <table className="w-full text-left text-xs border-collapse min-w-[1600px]">
            <thead className="sticky top-0 z-20 bg-[#1a3560] text-white">
              <tr>
                {/* 1. Descripción */}
                <th className="py-3 px-3 font-bold whitespace-nowrap min-w-[250px]">Descripción</th>
                {/* 2. Tipo */}
                <th className="py-3 px-2 font-bold whitespace-nowrap text-center">Tipo</th>
                {/* 3. Código */}
                <th className="py-3 px-2 font-bold whitespace-nowrap text-center">Código</th>
                {/* 4. UM */}
                <th className="py-3 px-2 font-bold whitespace-nowrap text-center">UM</th>
                {/* 5. Presupuesto (Cant & Val) */}
                <th className="py-3 px-3 font-bold text-right whitespace-nowrap bg-[#162e54]">Presupuesto Cant.</th>
                <th className="py-3 px-3 font-bold text-right whitespace-nowrap bg-[#162e54]">Presupuesto Valor</th>
                {/* 6. Nueva Proyección (Cant & Val) */}
                <th className="py-3 px-3 font-bold text-right whitespace-nowrap bg-[#0f2340]">Nueva Proy. Cant.</th>
                <th className="py-3 px-3 font-bold text-right whitespace-nowrap bg-[#0f2340]">Nueva Proy. Valor</th>
                {/* 7. Código EDT */}
                <th className="py-3 px-3 font-bold whitespace-nowrap min-w-[210px]">Código EDT</th>
                {/* 8. Anexo */}
                <th className="py-3 px-2 font-bold text-center whitespace-nowrap">Anexo</th>
                {/* 9. Programación */}
                <th className="py-3 px-3 font-bold whitespace-nowrap min-w-[150px]">Fecha Inicio</th>
                <th className="py-3 px-3 font-bold whitespace-nowrap min-w-[150px]">Fecha Fin</th>
                <th className="py-3 px-2 font-bold text-center whitespace-nowrap">Duración</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-slate-700">
              {edtRows.length === 0 ? (
                <tr>
                  <td colSpan={13} className="p-8 text-center text-slate-400">
                    No hay insumos registrados en este requerimiento. Vuelve al Paso 2 para configurar los insumos requeridos.
                  </td>
                </tr>
              ) : (
                edtRows.map((row, idx) => {
                  const durationDays = calculateDurationDays(row.fechaInicio, row.fechaFin);
                  const isDatesInverted = !!row.fechaInicio && !!row.fechaFin && row.fechaFin < row.fechaInicio;

                  return (
                    <tr key={row.id || idx} className="hover:bg-slate-50/80 transition-colors">
                      {/* 1. Descripción */}
                      <td className="py-2.5 px-3">
                        <div className="font-semibold text-slate-900 leading-tight">
                          {row.nombre}
                        </div>
                        <div className="text-[10px] text-slate-400 mt-0.5 truncate max-w-[280px]">
                          {row.capitulo} &gt; {row.itemNombre}
                        </div>
                      </td>

                      {/* 2. Tipo */}
                      <td className="py-2.5 px-2 font-mono text-[10px] text-center">
                        <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 font-semibold">
                          {row.tipo || '—'}
                        </span>
                      </td>

                      {/* 3. Código */}
                      <td className="py-2.5 px-2 font-mono text-[10px] text-center text-slate-500 font-semibold">
                        {row.codigo || '—'}
                      </td>

                      {/* 4. UM */}
                      <td className="py-2.5 px-2 font-mono text-[10px] text-center text-slate-600">
                        {row.um || '—'}
                      </td>

                      {/* 5. Presupuesto Base */}
                      <td className="py-2.5 px-3 text-right font-mono text-slate-600 bg-slate-50/30">
                        {fmtQty(row.presCant)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono text-slate-700 font-medium bg-slate-50/30">
                        {fmtMoney(row.presVal)}
                      </td>

                      {/* 6. Nueva Proyección */}
                      <td className="py-2.5 px-3 text-right font-mono text-blue-900 font-bold bg-blue-50/20">
                        {fmtQty(row.solCant || row.proyCant)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono text-blue-900 font-bold bg-blue-50/20">
                        {fmtMoney(row.solVal || row.proyVal)}
                      </td>

                      {/* 7. Código EDT */}
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        <div className="flex items-center gap-1.5">
                          <input
                            type="text"
                            value={row.edtCode || ''}
                            onChange={e => handleDirectEdtChange(idx, e.target.value)}
                            placeholder="Ej: CIM-010"
                            className="w-24 px-2 py-1 text-xs font-mono font-bold uppercase rounded border border-slate-300 bg-white text-slate-900 focus:outline-none focus:ring-1 focus:ring-blue-600"
                            title="Código EDT (puedes escribirlo o buscarlo en el catálogo)"
                          />
                          <button
                            type="button"
                            onClick={() => onOpenEdtModal(idx)}
                            className="inline-flex items-center gap-1 px-2 py-1 bg-[#2f7ac2] hover:bg-[#1f5c96] text-white rounded text-[11px] font-bold transition-all cursor-pointer shadow-2xs active:scale-95"
                            title="Buscar coincidencia EDT sugerida o abrir catálogo"
                          >
                            <Search className="w-3 h-3" />
                            Buscar
                          </button>
                        </div>
                      </td>

                      {/* 8. Anexo */}
                      <td className="py-2.5 px-2 text-center whitespace-nowrap">
                        {row.edtCode ? (
                          <button
                            type="button"
                            onClick={() => onViewAnexo(idx)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 bg-emerald-50 hover:bg-emerald-100 text-emerald-850 border border-emerald-200 rounded text-[11px] font-bold transition-all cursor-pointer shadow-2xs"
                            title="Consultar ficha técnica y anexo constructivo"
                          >
                            <FileText className="w-3 h-3 text-emerald-700" />
                            Ver anexo
                          </button>
                        ) : (
                          <span className="text-slate-300 text-[10px]">—</span>
                        )}
                      </td>

                      {/* 9. Programación - Fecha Inicio (3 semanas siguientes bloqueadas desde diligenciamiento) */}
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        <input
                          type="date"
                          min={minFechaInicioIso}
                          value={row.fechaInicio || ''}
                          onChange={e => handleDateChange(idx, 'fechaInicio', e.target.value)}
                          className={`px-2 py-1 border rounded text-xs font-mono focus:bg-white focus:ring-1 focus:ring-blue-600 focus:outline-none transition-colors ${
                            row.fechaInicio && row.fechaInicio < minFechaInicioIso
                              ? 'bg-red-50 border-red-300 text-red-800'
                              : 'bg-slate-50 border-slate-300 text-slate-800'
                          }`}
                          title={`Fecha de inicio programada (mínimo ${formatIsoDateEs(minFechaInicioIso)} — 3 semanas después del diligenciamiento)`}
                        />
                        {row.fechaInicio && row.fechaInicio < minFechaInicioIso && (
                          <span className="block text-[9px] text-red-600 font-bold mt-0.5">
                            Bloqueado: mín. {formatIsoDateEs(minFechaInicioIso)}
                          </span>
                        )}
                      </td>

                      {/* 9. Programación - Fecha Fin (autonomía del solicitante) */}
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        <input
                          type="date"
                          min={row.fechaInicio || minFechaInicioIso}
                          value={row.fechaFin || ''}
                          onChange={e => handleDateChange(idx, 'fechaFin', e.target.value)}
                          className={`px-2 py-1 border rounded text-xs font-mono focus:bg-white focus:ring-1 focus:ring-blue-600 focus:outline-none transition-colors ${
                            isDatesInverted
                              ? 'bg-red-50 border-red-300 text-red-800'
                              : 'bg-slate-50 border-slate-300 text-slate-800'
                          }`}
                          title="Fecha de terminación programada (autonomía del usuario solicitante)"
                        />
                        {isDatesInverted && (
                          <span className="block text-[9px] text-red-600 font-bold mt-0.5">
                            Fecha fin anterior a inicio
                          </span>
                        )}
                      </td>

                      {/* 9. Programación - Duración (Días) */}
                      <td className="py-2.5 px-2 text-center whitespace-nowrap font-mono text-xs">
                        {durationDays !== null ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-slate-100 text-slate-700 font-semibold">
                            <Clock className="w-3 h-3 text-slate-500" />
                            {durationDays} d
                          </span>
                        ) : (
                          <span className="text-slate-300 text-[10px]">—</span>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Inclusión Automática de Términos de Referencia por Especialidad y Matriz Semanas de Negociación (AJ) */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Card 1: Términos de Referencia por Especialidad */}
        <div className={`rounded-2xl p-5 border shadow-xs space-y-3 ${
          detectedTrFile ? 'bg-emerald-50/50 border-emerald-300' : 'bg-white border-slate-200'
        }`}>
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-start gap-2.5">
              <FileSpreadsheet className={`w-5 h-5 shrink-0 mt-0.5 ${detectedTrFile ? 'text-emerald-700' : 'text-slate-500'}`} />
              <div>
                <span className={`text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded ${
                  detectedTrFile ? 'bg-emerald-600 text-white' : 'bg-slate-200 text-slate-700'
                }`}>
                  {detectedTrFile ? 'INCLUSIÓN AUTOMÁTICA POR ESPECIALIDAD' : 'SIN FORMATO ESPECÍFICO DE T.R.'}
                </span>
                <h3 className="text-sm font-black text-[#1a3560] mt-1">
                  Términos de Referencia de la Solicitud
                </h3>
              </div>
            </div>

            {detectedTrFile && (
              <button
                type="button"
                onClick={() => downloadTerminoReferenciaExcel(detectedTrFile)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-emerald-700 hover:bg-emerald-600 text-white rounded-lg text-xs font-bold cursor-pointer shrink-0 shadow-2xs"
              >
                <Download className="w-3.5 h-3.5" />
                Descargar .xlsx
              </button>
            )}
          </div>

          {detectedTrFile ? (
            <div className="p-3 rounded-xl bg-white border border-emerald-200 text-xs space-y-1">
              <div className="font-black text-emerald-900">✓ {detectedTrFile.especialidad}</div>
              <div className="font-mono text-[11px] text-slate-600">{detectedTrFile.fileName}</div>
              <p className="text-[11px] text-slate-500">
                Al completar el formulario, este archivo oficial de Términos de Referencia queda incluido automáticamente en el paquete de contratación.
              </p>
            </div>
          ) : (
            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-700">
              Esta solicitud no corresponde a ninguna de las 7 especialidades con archivo Excel de Términos de Referencia. <strong>Bastará con los documentos y adjuntos extraídos desde el aplicativo del departamento de Costos.</strong>
            </div>
          )}

          <div className="flex items-center gap-2 text-xs pt-1">
            <label className="text-[11px] font-bold text-slate-600 shrink-0">Verificar / cambiar especialidad:</label>
            <select
              value={activeRequerimiento?.terminoReferenciaEspecialidadId || 'auto'}
              onChange={e => handleChangeEspecialidadTR(e.target.value)}
              className="flex-1 px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg text-xs font-semibold text-slate-800 cursor-pointer"
            >
              <option value="auto">Detección automática por especialidad</option>
              {TERMINOS_REFERENCIA_FILES.map(tr => (
                <option key={tr.id} value={tr.id}>
                  {tr.especialidad} ({tr.fileName})
                </option>
              ))}
              <option value="none">No aplica (usar solo documentos de Costos)</option>
            </select>
          </div>
        </div>

        {/* Card 2: Matriz Semanas de Negociación / Clasificación AJ (Aprobación de Junta) */}
        <div className={`rounded-2xl p-5 border shadow-xs space-y-3 ${
          requiereAprobacionJunta ? 'bg-amber-50/70 border-amber-300' : 'bg-white border-slate-200'
        }`}>
          <div className="flex items-start gap-2.5">
            <ShieldAlert className={`w-5 h-5 shrink-0 mt-0.5 ${requiereAprobacionJunta ? 'text-amber-700' : 'text-slate-500'}`} />
            <div>
              <span className={`text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded ${
                requiereAprobacionJunta ? 'bg-amber-500 text-slate-950' : 'bg-slate-200 text-slate-700'
              }`}>
                {requiereAprobacionJunta ? 'MARCA "AJ" · REQUIERE APROBACIÓN DE JUNTA' : 'MATRIZ SEMANAS DE NEGOCIACIÓN'}
              </span>
              <h3 className="text-sm font-black text-[#1a3560] mt-1">
                Control de Negociación y Aprobación de Junta
              </h3>
            </div>
          </div>

          {detectedActividadNeg ? (
            <div className="p-3 rounded-xl bg-white border border-slate-200 text-xs space-y-1">
              <div className="font-black text-slate-900">
                Actividad: {detectedActividadNeg.actividad}
                {detectedActividadNeg.codigoAnticipoJunta && (
                  <span className={`ml-2 px-1.5 py-0.5 rounded font-mono text-[10px] font-black ${
                    requiereAprobacionJunta ? 'bg-amber-400 text-slate-950' : 'bg-blue-100 text-blue-900'
                  }`}>
                    {detectedActividadNeg.codigoAnticipoJunta}
                  </span>
                )}
              </div>
              <div className="text-[11px] text-slate-600">
                Negociación: <strong>{detectedActividadNeg.negociacionSemanas || 'N/A'}</strong>
                {detectedActividadNeg.produccionSemanas !== null && (
                  <> · Producción/Importación: <strong>{detectedActividadNeg.produccionSemanas} sem.</strong></>
                )}
              </div>
              {requiereAprobacionJunta && (
                <p className="text-[11px] font-bold text-amber-900 pt-0.5">
                  Al adjudicarse el cuadro comparativo se abrirá automáticamente la ventana para enviar los archivos firmados a Aprobación de Junta.
                </p>
              )}
            </div>
          ) : (
            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-600">
              No se detectó coincidencia automática con un ítem marcado <strong>AJ</strong> en <em>Semanas de negociación</em>. Puedes asociarlo manualmente si corresponde:
            </div>
          )}

          <div className="flex items-center gap-2 text-xs pt-1">
            <label className="text-[11px] font-bold text-slate-600 shrink-0">Actividad (Semanas Neg.):</label>
            <select
              value={activeRequerimiento?.actividadNegociacionId || 'auto'}
              onChange={e => handleChangeActividadNegociacion(e.target.value)}
              className="flex-1 px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg text-xs font-semibold text-slate-800 cursor-pointer"
            >
              <option value="auto">Detección automática</option>
              {ACTIVIDADES_NEGOCIACION.map(act => (
                <option key={act.id} value={act.id}>
                  {act.codigoAnticipoJunta ? `[${act.codigoAnticipoJunta}] ` : ''}{act.actividad} ({act.negociacionSemanas || '-'})
                </option>
              ))}
              <option value="none">Ninguna (No requiere Junta)</option>
            </select>
          </div>
        </div>
      </div>

      {/* Planos de Referencia Box */}
      <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100">
          <div>
            <div className="flex items-center gap-2">
              <Layers className="w-5 h-5 text-blue-700" />
              <h3 className="text-sm font-bold text-[#1a3560]">
                Planos de referencia del requerimiento
              </h3>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              Adjunta los planos arquitectónicos, estructurales o técnicos que respaldan la contratación.
            </p>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <input
              ref={planoInputRef}
              type="file"
              multiple
              accept=".dwg,.pdf,.zip,.png,.jpg,.jpeg,.xlsx,.doc,.docx"
              onChange={e => handlePlanoAttach(e.target.files)}
              className="hidden"
            />

            <button
              type="button"
              onClick={() => planoInputRef.current?.click()}
              className="inline-flex items-center gap-2 px-4 py-2 bg-[#1a3560] hover:bg-[#0f2340] text-white rounded-xl text-xs font-bold transition-all shadow-xs cursor-pointer active:scale-95"
            >
              <Paperclip className="w-4 h-4" />
              Adjuntar planos desde tu equipo
            </button>

            <button
              type="button"
              onClick={handleAttachDemoPlano}
              className="inline-flex items-center gap-1.5 px-3 py-2 bg-emerald-50 hover:bg-emerald-100 text-emerald-900 border border-emerald-200 rounded-xl text-xs font-bold transition-all cursor-pointer active:scale-95"
              title="Adjuntar plano estructural de referencia de ejemplo"
            >
              + Agregar plano demo (.dwg)
            </button>
          </div>
        </div>

        {planos.length === 0 ? (
          <div className="text-center py-6 border border-dashed border-slate-200 rounded-xl bg-slate-50/50 text-slate-500 text-xs space-y-2">
            <p className="font-semibold text-slate-700">No se han adjuntado planos aún.</p>
            <p className="text-[11px] text-slate-500">
              Es obligatorio adjuntar al menos un plano de referencia para poder solicitar la contratación.
            </p>
            <div className="pt-1">
              <button
                type="button"
                onClick={handleAttachDemoPlano}
                className="px-3.5 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg text-xs font-bold transition-all cursor-pointer shadow-2xs"
              >
                + Cargar plano demo de prueba
              </button>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
            {planos.map(p => (
              <div
                key={p.id}
                className="p-3 bg-slate-50 border border-slate-200 rounded-xl flex items-center justify-between gap-3 text-xs"
              >
                <div className="flex items-center gap-2 truncate">
                  <FileText className="w-4 h-4 text-blue-600 shrink-0" />
                  <span className="font-semibold text-slate-800 truncate" title={p.name}>
                    {p.name}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => removePlano(p.id)}
                  className="text-slate-400 hover:text-red-600 p-1 rounded transition-colors cursor-pointer shrink-0"
                  title="Eliminar plano"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Conditions Checklist Status Bar */}
      <div className="p-4 rounded-xl bg-white border border-slate-200 text-xs shadow-xs space-y-2">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div className="font-bold text-slate-800 flex items-center gap-1.5">
            <ShieldCheck className="w-4 h-4 text-blue-800" />
            Condiciones para activar el envío de la solicitud de contratación:
          </div>
          <span className="text-[11px] font-semibold text-slate-500">
            {isReadyToSend ? '✓ 3 de 3 condiciones completas' : 'Condiciones pendientes de completar'}
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
          {/* 1. EDT */}
          <div
            className={`p-2.5 rounded-lg border flex items-center gap-2.5 ${
              allCodesAssigned
                ? 'bg-emerald-50/80 border-emerald-200 text-emerald-900 font-semibold'
                : 'bg-amber-50/80 border-amber-200 text-amber-900'
            }`}
          >
            {allCodesAssigned ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            ) : (
              <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
            )}
            <div className="text-[11px] leading-tight">
              <strong>1. Códigos EDT:</strong>{' '}
              {allCodesAssigned
                ? 'Todos asignados'
                : `${edtRows.length - missingCodesCount} de ${edtRows.length} asignados`}
            </div>
          </div>

          {/* 2. Fechas */}
          <div
            className={`p-2.5 rounded-lg border flex items-center gap-2.5 ${
              allDatesValid
                ? 'bg-emerald-50/80 border-emerald-200 text-emerald-900 font-semibold'
                : 'bg-amber-50/80 border-amber-200 text-amber-900'
            }`}
          >
            {allDatesValid ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            ) : (
              <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
            )}
            <div className="text-[11px] leading-tight">
              <strong>2. Cronograma de Fechas:</strong>{' '}
              {allDatesValid
                ? 'Todas las fechas válidas'
                : `${edtRows.length - missingDatesCount} de ${edtRows.length} válidas`}
            </div>
          </div>

          {/* 3. Planos */}
          <div
            className={`p-2.5 rounded-lg border flex items-center gap-2.5 ${
              hasPlanos
                ? 'bg-emerald-50/80 border-emerald-200 text-emerald-900 font-semibold'
                : 'bg-amber-50/80 border-amber-200 text-amber-900'
            }`}
          >
            {hasPlanos ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            ) : (
              <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
            )}
            <div className="text-[11px] leading-tight">
              <strong>3. Planos de Referencia:</strong>{' '}
              {hasPlanos ? `${planos.length} plano(s) adjuntos` : '0 adjuntos (obligatorio)'}
            </div>
          </div>
        </div>
      </div>

      {/* Action Buttons & Workflow Progress */}
      <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100">
          <div>
            <h4 className="text-sm font-bold text-[#1a3560] flex items-center gap-2">
              <Send className="w-4 h-4 text-blue-700" />
              Flujo de Envío y Aprobación de Contratación
            </h4>
            <p className="text-xs text-slate-500 mt-0.5">
              Una vez diligenciados los 3 requisitos, envía la solicitud de contratación para habilitar la aprobación por el usuario revisor.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <span className="text-xs text-slate-500 font-semibold">Estado de Contratación:</span>
            <span
              className={`px-3 py-1 rounded-full text-xs font-black uppercase tracking-wider ${
                edtStatus === 'approved'
                  ? 'bg-emerald-500 text-slate-950 ring-2 ring-emerald-300'
                  : edtStatus === 'sent'
                  ? 'bg-blue-600 text-white ring-2 ring-blue-300'
                  : 'bg-amber-400 text-slate-950 ring-2 ring-amber-300'
              }`}
            >
              {edtStatus === 'approved'
                ? '✓ Aprobado por Revisor'
                : edtStatus === 'sent'
                ? '✉ Solicitud Enviada'
                : '✎ Borrador'}
            </span>
          </div>
        </div>

        {/* Action Buttons */}
        <div className="flex flex-wrap items-center gap-4 pt-1">
          {/* Botón 1: Enviar Solicitud de Contratación */}
          <button
            type="button"
            onClick={handleSendEdt}
            disabled={edtStatus === 'sent' || edtStatus === 'approved'}
            className={`inline-flex items-center gap-2 px-6 py-3 rounded-xl text-xs font-black transition-all shadow-md ${
              edtStatus === 'pending'
                ? isReadyToSend
                  ? 'bg-[#1a3560] hover:bg-[#0f2340] text-white active:scale-95 cursor-pointer ring-2 ring-blue-400/50 shadow-blue-900/20'
                  : 'bg-amber-500 hover:bg-amber-400 text-slate-950 cursor-pointer active:scale-95 shadow-amber-500/20'
                : 'bg-slate-100 text-slate-400 border border-slate-200 cursor-not-allowed'
            }`}
            title={
              edtStatus === 'sent' || edtStatus === 'approved'
                ? 'La solicitud de contratación ya ha sido enviada'
                : isReadyToSend
                ? 'Haga clic para enviar la solicitud de contratación'
                : 'Haga clic para validar las condiciones pendientes'
            }
          >
            <Send className="w-4 h-4" />
            {edtStatus === 'sent' || edtStatus === 'approved'
              ? '✓ Solicitud de contratación enviada'
              : 'Enviar solicitud de contratación'}
            {edtStatus === 'pending' && !isReadyToSend && (
              <span className="ml-1 px-2 py-0.5 rounded text-[10px] bg-slate-900 text-white font-bold">
                Requisitos pendientes
              </span>
            )}
            {edtStatus === 'pending' && isReadyToSend && (
              <span className="ml-1 px-2 py-0.5 rounded text-[10px] bg-emerald-400 text-slate-950 font-extrabold animate-pulse">
                ¡Listo para enviar!
              </span>
            )}
          </button>

          {/* Botón 2: Aprobación del Usuario Revisor */}
          <button
            type="button"
            onClick={handleApproveEdt}
            disabled={edtStatus !== 'sent'}
            className={`inline-flex items-center gap-2 px-6 py-3 rounded-xl text-xs font-black transition-all shadow-md border ${
              edtStatus === 'sent'
                ? 'bg-emerald-600 hover:bg-emerald-500 text-white border-emerald-700 cursor-pointer active:scale-95 ring-4 ring-emerald-400/40 shadow-emerald-700/30'
                : edtStatus === 'approved'
                ? 'bg-emerald-100 text-emerald-900 border border-emerald-300 cursor-default font-bold'
                : 'bg-slate-100 border-slate-200 text-slate-400 cursor-not-allowed'
            }`}
            title={
              edtStatus === 'sent'
                ? 'Haga clic para aprobar por completo la solicitud de contratación'
                : edtStatus === 'approved'
                ? 'Solicitud ya aprobada por el usuario revisor'
                : 'Se activará tan pronto como envíes la solicitud de contratación'
            }
          >
            <CheckCheck className="w-4 h-4" />
            {edtStatus === 'approved'
              ? '✓ Aprobado por el usuario revisor'
              : 'Aprobación del usuario (Revisor)'}
            {edtStatus === 'sent' && (
              <span className="ml-1 px-2 py-0.5 rounded text-[10px] bg-white text-emerald-800 font-extrabold animate-pulse">
                ¡Listo para autorizar!
              </span>
            )}
          </button>

          {/* Botón 3: Exportables para Proponente (solo activo luego de que el revisor apruebe el requerimiento) */}
          {onOpenExportables && (
            <button
              type="button"
              onClick={edtStatus === 'approved' ? onOpenExportables : undefined}
              disabled={edtStatus !== 'approved'}
              className={`inline-flex items-center gap-2.5 px-6 py-3 rounded-xl text-xs font-black transition-all shadow-md border ${
                edtStatus === 'approved'
                  ? 'bg-gradient-to-r from-blue-700 via-indigo-700 to-blue-900 hover:from-blue-800 hover:to-indigo-900 text-white shadow-lg shadow-blue-900/25 cursor-pointer active:scale-95 ring-2 ring-blue-400/40 animate-fade-in'
                  : 'bg-slate-100 border-slate-200 text-slate-400 cursor-not-allowed opacity-60'
              }`}
              title={
                edtStatus === 'approved'
                  ? 'Abrir paquete de exportables para proponentes (Términos de Referencia PDF y Plantilla Excel)'
                  : 'Los exportables para el proponente solo se activarán luego de que el usuario revisor apruebe el requerimiento'
              }
            >
              <PackageCheck className={`w-4 h-4 ${edtStatus === 'approved' ? 'text-emerald-300' : 'text-slate-400'}`} />
              Exportables para Proponente
              <span className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase tracking-wide ${
                edtStatus === 'approved' ? 'bg-white/20 text-white' : 'bg-slate-200 text-slate-500'
              }`}>
                PDF + Excel
              </span>
              {edtStatus !== 'approved' && (
                <Lock className="w-3.5 h-3.5 ml-1 text-slate-400" />
              )}
            </button>
          )}

          {/* Botón Reabrir / Modificar si fue enviado o aprobado */}
          {(edtStatus === 'sent' || edtStatus === 'approved') && (
            <button
              type="button"
              onClick={handleReopenEdt}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 bg-white hover:bg-slate-50 text-slate-700 border border-slate-300 rounded-xl text-xs font-bold transition-all cursor-pointer shadow-xs active:scale-95 ml-auto"
              title="Volver el requerimiento a estado borrador para hacer cambios"
            >
              <RotateCcw className="w-3.5 h-3.5 text-slate-500" />
              Reabrir / Modificar requerimiento
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
