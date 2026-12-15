import React, { useState, useRef } from 'react';
import {
  RequerimientoRecord,
  ObraSeleccionada,
  Budget,
  AprobacionJuntaState,
  ComiteActaSemanaState
} from '../types';
import { fmtMoney } from '../utils/excelParser';
import {
  detectarTerminoReferenciaPorEspecialidad,
  downloadTerminoReferenciaExcel
} from '../utils/semanasYTerminosUtils';
import {
  printCuadroComparativoPreComitePdf,
  printActaResumenComitePdf,
  getJuevesSemanasDelAnio,
  buildFilasResumenComiteSemana,
  PARTICIPANTES_COMITE_OFICIALES
} from '../utils/comiteUtils';
import {
  generateCuadroComparativoPdfBytes,
  generateActaResumenComitePdfBytes
} from '../utils/pdfGenerator';
import {
  EmlAttachment,
  fileToAttachment,
  dataUrlToAttachment,
  base64ToAttachment,
  downloadEmlWithAttachments,
  downloadAttachmentsZip
} from '../utils/emlGenerator';
import {
  X,
  ShieldAlert,
  Mail,
  Plus,
  Trash2,
  CheckCircle2,
  FileText,
  Paperclip,
  Send,
  Download,
  Lock,
  AlertTriangle,
  FileSpreadsheet
} from 'lucide-react';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  requerimiento: RequerimientoRecord;
  allRequerimientos?: RequerimientoRecord[];
  obra: ObraSeleccionada | null;
  budget: Budget | null;
  actividadAJNombre: string;
  proponenteAdjudicadoNombre: string;
  valorAdjudicado: number;
  actaComiteSemana?: ComiteActaSemanaState | null;
  onSaveAprobacionJunta: (state: AprobacionJuntaState) => void;
}

interface SelectableDocItem {
  id: string;
  label: string;
  descripcion: string;
  obligatorio: boolean;
  checked: boolean;
  uploadedFileName?: string;
}

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const AprobacionJuntaModal: React.FC<Props> = ({
  isOpen,
  onClose,
  requerimiento,
  allRequerimientos,
  obra,
  budget,
  actividadAJNombre,
  proponenteAdjudicadoNombre,
  valorAdjudicado,
  actaComiteSemana,
  onSaveAprobacionJunta
}) => {
  const trFile = detectarTerminoReferenciaPorEspecialidad(requerimiento);

  // Correos digitados por el coordinador de compras (inicia vacío o con los ya guardados)
  const [correosJunta, setCorreosJunta] = useState<string[]>(
    requerimiento.aprobacionJunta?.correosJunta || []
  );
  const [emailInput, setEmailInput] = useState('');
  const [emailError, setEmailError] = useState<string | null>(null);
  const [notas, setNotas] = useState(requerimiento.aprobacionJunta?.notas || '');

  // Archivos elegibles para enviar a la Junta (los 2 primeros son mínimos obligatorios)
  const [docs, setDocs] = useState<SelectableDocItem[]>(() => {
    const prevSelected = new Set(requerimiento.aprobacionJunta?.archivosSeleccionados || []);
    return [
      {
        id: 'cuadro_comparativo_firmado',
        label: '1. Cuadro Comparativo con las Firmas',
        descripcion: 'Obligatorio (mínimo requerido). Cuadro comparativo oficial aprobado con firmas.',
        obligatorio: true,
        checked: true
      },
      {
        id: 'acta_comite_firmada',
        label: '2. Archivo del Comité Firmado por Todas las Partes',
        descripcion: 'Obligatorio (mínimo requerido). Acta Resumen del Comité de Contratación firmada por todos los integrantes.',
        obligatorio: true,
        checked: true
      },
      {
        id: 'propuesta_adjudicado',
        label: '3. Propuesta Económica del Proponente Adjudicado',
        descripcion: `Oferta presentada por ${proponenteAdjudicadoNombre || 'el proponente adjudicado'}.`,
        obligatorio: false,
        checked: prevSelected.size > 0 ? prevSelected.has('propuesta_adjudicado') : true
      },
      {
        id: 'terminos_referencia_costos',
        label: trFile
          ? `4. Términos de Referencia (${trFile.especialidad})`
          : '4. Documentos y Adjuntos Extraídos del Departamento de Costos',
        descripcion: trFile
          ? `Archivo oficial: ${trFile.fileName}`
          : 'Soportes técnicos, presupuesto y anexos extraídos desde el aplicativo de Costos.',
        obligatorio: false,
        checked: prevSelected.size > 0 ? prevSelected.has('terminos_referencia_costos') : true
      },
      {
        id: 'planos_anexos',
        label: '5. Planos de Referencia y Especificaciones Técnicas',
        descripcion: `${requerimiento.planos?.length || 0} plano(s) y fichas técnicas asociadas al requerimiento.`,
        obligatorio: false,
        checked: prevSelected.has('planos_anexos')
      }
    ];
  });

  const [archivosAdicionales, setArchivosAdicionales] = useState<string[]>(
    requerimiento.aprobacionJunta?.archivosAdicionales || []
  );
  const [docUploadedFiles, setDocUploadedFiles] = useState<Record<string, File>>({});
  const [extraFileObjects, setExtraFileObjects] = useState<Record<string, File>>({});
  const [validationMsg, setValidationMsg] = useState<string | null>(null);
  const [envioExitoso, setEnvioExitoso] = useState<{
    emlFilename: string;
    attachmentNames: string[];
    attachments: EmlAttachment[];
  } | null>(null);
  const [isSending, setIsSending] = useState(false);

  const extraFileInputRef = useRef<HTMLInputElement>(null);
  const docFileInputRefs = useRef<Record<string, HTMLInputElement | null>>({});

  if (!isOpen) return null;

  const handleAddEmails = () => {
    setEmailError(null);
    const rawParts = emailInput
      .split(/[,;\s]+/)
      .map(s => s.trim().toLowerCase())
      .filter(Boolean);

    if (rawParts.length === 0) {
      setEmailError('Digita al menos un correo electrónico válido.');
      return;
    }

    const invalid = rawParts.filter(e => !EMAIL_REGEX.test(e));
    if (invalid.length > 0) {
      setEmailError(`Correo(s) con formato inválido: ${invalid.join(', ')}`);
      return;
    }

    const merged = Array.from(new Set([...correosJunta, ...rawParts]));
    setCorreosJunta(merged);
    setEmailInput('');
  };

  const handleRemoveEmail = (email: string) => {
    setCorreosJunta(prev => prev.filter(e => e !== email));
  };

  const handleToggleDoc = (id: string) => {
    setDocs(prev =>
      prev.map(d => {
        if (d.id !== id) return d;
        return { ...d, checked: !d.checked };
      })
    );
  };

  const handleAttachSignedFileToDoc = (docId: string, file?: File) => {
    if (!file) return;
    setDocUploadedFiles(prev => ({ ...prev, [docId]: file }));
    setDocs(prev =>
      prev.map(d =>
        d.id === docId
          ? { ...d, checked: true, uploadedFileName: file.name }
          : d
      )
    );
  };

  const handleAddExtraFiles = (files: FileList | null) => {
    if (!files || files.length === 0) return;
    const names: string[] = [];
    const nextFileMap: Record<string, File> = {};
    for (let i = 0; i < files.length; i++) {
      names.push(files[i].name);
      nextFileMap[files[i].name] = files[i];
    }
    setExtraFileObjects(prev => ({ ...prev, ...nextFileMap }));
    setArchivosAdicionales(prev => Array.from(new Set([...prev, ...names])));
  };

  const handleRemoveExtraFile = (name: string) => {
    setArchivosAdicionales(prev => prev.filter(n => n !== name));
    setExtraFileObjects(prev => {
      const next = { ...prev };
      delete next[name];
      return next;
    });
  };

  const handleDownloadComitePdf = () => {
    const asig = requerimiento.cuadroComparativo?.comiteAsignacion;
    const anio = asig?.anio || 2026;
    const semanas = getJuevesSemanasDelAnio(anio);
    const semObj =
      (asig?.semanaKey && semanas.find(s => s.semanaKey === asig.semanaKey)) ||
      semanas[0];

    const reqList = allRequerimientos && allRequerimientos.length > 0 ? allRequerimientos : [requerimiento];
    const filas = buildFilasResumenComiteSemana(reqList, semObj.semanaKey, budget);

    const actaToPrint: ComiteActaSemanaState = actaComiteSemana || {
      semanaKey: semObj.semanaKey,
      anio: semObj.anio,
      semanaNumero: semObj.semanaNumero,
      fechaJueves: semObj.fechaJueves,
      fechaJuevesTexto: semObj.fechaJuevesTexto,
      cerrado: true,
      enviadoFirmas: true,
      firmas: PARTICIPANTES_COMITE_OFICIALES
    };

    printActaResumenComitePdf(semObj, filas, actaToPrint);
  };

  const handleSendToJunta = async () => {
    setValidationMsg(null);

    // Capturar si el usuario escribió un correo en el input pero no presionó "Agregar"
    let finalEmails = [...correosJunta];
    if (emailInput.trim()) {
      const parts = emailInput
        .split(/[,;\s]+/)
        .map(s => s.trim().toLowerCase())
        .filter(Boolean);
      const invalid = parts.filter(e => !EMAIL_REGEX.test(e));
      if (invalid.length > 0) {
        setEmailError(`Correo(s) con formato inválido: ${invalid.join(', ')}`);
        return;
      }
      finalEmails = Array.from(new Set([...finalEmails, ...parts]));
      setCorreosJunta(finalEmails);
      setEmailInput('');
    }

    if (finalEmails.length === 0) {
      setValidationMsg('Debes digitar al menos un correo electrónico de los integrantes de la Junta para enviar la solicitud de aprobación.');
      return;
    }

    const hasCuadroFirmado = docs.find(d => d.id === 'cuadro_comparativo_firmado')?.checked;
    const hasComiteFirmado = docs.find(d => d.id === 'acta_comite_firmada')?.checked;

    if (!hasCuadroFirmado || !hasComiteFirmado) {
      setValidationMsg(
        'Como mínimo obligatorio debes seleccionar: (1) Cuadro Comparativo con las Firmas y (2) Archivo del Comité Firmado por Todas las Partes.'
      );
      return;
    }

    setIsSending(true);
    try {
      const selectedDocs = docs.filter(d => d.checked);
      const selectedIds = selectedDocs.map(d => d.id);
      const nowStr =
        new Date().toLocaleDateString('es-CO') +
        ' ' +
        new Date().toLocaleTimeString('es-CO', { hour: '2-digit', minute: '2-digit' });

      const obraNombre = obra?.nombreObra || requerimiento.obraNombre;
      const safeCode = (requerimiento.consecutivoCodigo || 'Comparativo').replace(/[^a-zA-Z0-9_-]/g, '_');

      // Construir adjuntos binarios REALES para cada documento seleccionado
      const attachments: EmlAttachment[] = [];

      for (const docItem of selectedDocs) {
        const uploaded = docUploadedFiles[docItem.id];
        if (uploaded) {
          attachments.push(await fileToAttachment(uploaded));
          continue;
        }

        if (docItem.id === 'cuadro_comparativo_firmado') {
          const pdfBytes = generateCuadroComparativoPdfBytes(requerimiento, budget);
          attachments.push({
            filename: `1_Cuadro_Comparativo_Firmado_${safeCode}.pdf`,
            mimeType: 'application/pdf',
            bytes: pdfBytes
          });
        } else if (docItem.id === 'acta_comite_firmada') {
          const asig = requerimiento.cuadroComparativo?.comiteAsignacion;
          const anio = asig?.anio || 2026;
          const semanas = getJuevesSemanasDelAnio(anio);
          const semObj =
            (asig?.semanaKey && semanas.find(s => s.semanaKey === asig.semanaKey)) ||
            semanas[0];
          const reqList =
            allRequerimientos && allRequerimientos.length > 0 ? allRequerimientos : [requerimiento];
          const filas = buildFilasResumenComiteSemana(reqList, semObj.semanaKey, budget);
          const actaToBuild: ComiteActaSemanaState = actaComiteSemana || {
            semanaKey: semObj.semanaKey,
            anio: semObj.anio,
            semanaNumero: semObj.semanaNumero,
            fechaJueves: semObj.fechaJueves,
            fechaJuevesTexto: semObj.fechaJuevesTexto,
            cerrado: true,
            enviadoFirmas: true,
            firmas: PARTICIPANTES_COMITE_OFICIALES
          };
          const actaPdf = generateActaResumenComitePdfBytes(semObj, filas, actaToBuild);
          attachments.push({
            filename: `2_Acta_Comite_Firmada_Sem${semObj.semanaNumero}_${safeCode}.pdf`,
            mimeType: 'application/pdf',
            bytes: actaPdf
          });
        } else if (docItem.id === 'propuesta_adjudicado') {
          const adjId = requerimiento.cuadroComparativo?.adjudicacion?.proponenteId;
          const propAdj = (requerimiento.cuadroComparativo?.proponentes || []).find(
            p => p.id === adjId || p.nombre === proponenteAdjudicadoNombre
          );
          if (propAdj?.propuestaEconomica?.dataUrl && propAdj.propuestaEconomica.nombre) {
            const att = dataUrlToAttachment(
              `3_Propuesta_${propAdj.propuestaEconomica.nombre}`,
              propAdj.propuestaEconomica.dataUrl
            );
            if (att) attachments.push(att);
          }
        } else if (docItem.id === 'terminos_referencia_costos') {
          if (trFile?.base64) {
            const trAtt = base64ToAttachment(
              `4_TDR_${trFile.fileName}`,
              trFile.base64,
              'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
            );
            if (trAtt) attachments.push(trAtt);
          }
        }
      }

      // Adjuntar todos los archivos adicionales cargados por el coordinador
      for (const fname of archivosAdicionales) {
        const extraF = extraFileObjects[fname];
        if (extraF) {
          attachments.push(await fileToAttachment(extraF));
        }
      }

      const listadoArchivosTexto = attachments.map(a => `  • ${a.filename}`).join('\n');

      const subject = `[APROBACIÓN DE JUNTA - AJ] ${requerimiento.consecutivoCodigo} - ${requerimiento.objetoContrato || requerimiento.nombre} (${obraNombre})`;
      const body = `Estimados integrantes de la Junta Directiva,

De acuerdo con la matriz "Semanas de negociación, fabricación e importación" (actividad marcada con código AJ: ${actividadAJNombre}), se remite para su revisión y APROBACIÓN DE JUNTA la siguiente adjudicación evaluada en el Comité de Contratación:

• Obra / Frente de Trabajo: ${obraNombre} (${requerimiento.obraCodigo})
• Código de Requerimiento: ${requerimiento.consecutivoCodigo}
• Objeto del Contrato: ${requerimiento.objetoContrato || requerimiento.nombre}
• Actividad Matriz (AJ): ${actividadAJNombre}
• Proponente Adjudicado: ${proponenteAdjudicadoNombre}
• Valor Adjudicado: ${fmtMoney(valorAdjudicado)}
${notas.trim() ? `• Notas adicionales: ${notas.trim()}\n` : ''}
Documentos oficiales adjuntos en este correo (${attachments.length}):
${listadoArchivosTexto}

Agradecemos su confirmación y aprobación para proceder con la elaboración de minuta y legalización del contrato.

Cordialmente,
Mayra Marmolejo
Coordinador de Compras (mmarmolejo@aed.com.co)`;

      const emlResult = downloadEmlWithAttachments(
        `Solicitud_Aprobacion_Junta_AJ_${safeCode}.eml`,
        {
          to: finalEmails,
          cc: ['mmarmolejo@aed.com.co', 'dmoreno@aed.com.co'],
          subject,
          textBody: body,
          attachments
        }
      );

      const nextState: AprobacionJuntaState = {
        enviado: true,
        fechaEnvio: nowStr,
        correosJunta: finalEmails,
        archivosSeleccionados: selectedIds,
        archivosAdicionales,
        actividadAJ: actividadAJNombre,
        notas: notas.trim() || undefined
      };

      onSaveAprobacionJunta(nextState);
      setEnvioExitoso({
        emlFilename: emlResult.emlFilename,
        attachmentNames: emlResult.attachmentNames,
        attachments
      });
    } finally {
      setIsSending(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5 overflow-y-auto">
      <div className="bg-white rounded-3xl max-w-3xl w-full shadow-2xl border-2 border-amber-400 overflow-hidden animate-scaleIn my-auto">
        {/* Header */}
        <div className="bg-gradient-to-r from-amber-700 via-[#0f2340] to-[#1a3560] p-5 text-white flex items-start justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="w-11 h-11 rounded-2xl bg-amber-400 text-slate-950 flex items-center justify-center font-black shrink-0 shadow-md">
              <ShieldAlert className="w-6 h-6" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <span className="px-2.5 py-0.5 rounded-full bg-amber-400 text-slate-950 text-[10px] font-black uppercase tracking-wider">
                  ÍTEM MARCADO "AJ" · REQUIERE APROBACIÓN DE JUNTA
                </span>
                <span className="px-2 py-0.5 rounded bg-white/15 text-amber-200 font-mono text-[10.5px] font-bold">
                  {requerimiento.consecutivoCodigo}
                </span>
              </div>
              <h3 className="text-lg font-black mt-1">
                Envío a Aprobación de Junta Directiva
              </h3>
              <p className="text-xs text-blue-100/90 mt-0.5">
                Actividad detectada en <em>Semanas de Negociación</em>: <strong className="text-amber-300">{actividadAJNombre}</strong>
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white cursor-pointer"
            title="Cerrar ventana"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 sm:p-6 space-y-5 max-h-[75vh] overflow-y-auto">
          {/* Resumen de Adjudicación */}
          <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
            <div>
              <span className="text-[10px] font-bold uppercase text-slate-500 block">Obra / Frente</span>
              <strong className="text-slate-900">{obra?.nombreObra || requerimiento.obraNombre}</strong>
            </div>
            <div>
              <span className="text-[10px] font-bold uppercase text-slate-500 block">Proponente Adjudicado</span>
              <strong className="text-emerald-800">{proponenteAdjudicadoNombre}</strong>
            </div>
            <div>
              <span className="text-[10px] font-bold uppercase text-slate-500 block">Valor Adjudicado</span>
              <strong className="font-mono text-[#1a3560] text-sm">{fmtMoney(valorAdjudicado)}</strong>
            </div>
          </div>

          {validationMsg && (
            <div className="p-3 rounded-xl bg-red-50 border border-red-300 text-red-800 text-xs font-bold flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
              <span>{validationMsg}</span>
            </div>
          )}

          {envioExitoso && (
            <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-300 text-emerald-950 text-xs space-y-2">
              <div className="flex items-start gap-2 font-bold">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                <div>
                  <div>
                    ¡Correo listo con adjuntos descargado como <code className="bg-emerald-100 px-1 rounded">{envioExitoso.emlFilename}</code>!
                  </div>
                  <p className="font-normal text-emerald-900 mt-0.5">
                    Haz doble clic en el archivo <strong>.eml</strong> descargado para abrirlo en Outlook con los destinatarios, el resumen y <strong>TODOS los PDFs y anexos ({envioExitoso.attachmentNames.length}) ya adjuntos</strong>, listo para presionar Enviar.
                  </p>
                </div>
              </div>
              <div className="pl-6 space-y-1">
                <div className="text-[11px] font-bold text-emerald-900">Archivos incrustados dentro del correo:</div>
                <ul className="list-disc pl-4 text-[11px] text-emerald-800 space-y-0.5">
                  {envioExitoso.attachmentNames.map((n, i) => (
                    <li key={i}>{n}</li>
                  ))}
                </ul>
                <div className="pt-1">
                  <button
                    type="button"
                    onClick={() =>
                      downloadAttachmentsZip(
                        `Adjuntos_Junta_${(requerimiento.consecutivoCodigo || 'AJ').replace(/[^a-zA-Z0-9_-]/g, '_')}.zip`,
                        envioExitoso.attachments
                      )
                    }
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white hover:bg-emerald-100 text-emerald-900 border border-emerald-300 text-[11px] font-bold cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Descargar también los adjuntos en .ZIP (para correo web)
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* 1. Correos de los Integrantes de la Junta */}
          <div className="space-y-2.5">
            <label className="text-xs font-black text-[#1a3560] uppercase tracking-wider flex items-center gap-1.5">
              <Mail className="w-4 h-4 text-blue-700" />
              1. Correos de los Integrantes de la Junta (Digitar Destinatarios) *
            </label>
            <p className="text-[11px] text-slate-500">
              Digita los correos electrónicos de los integrantes de la Junta que aprobarán esta contratación (puedes ingresar varios separados por coma o agregarlos uno a uno).
            </p>

            <div className="flex gap-2">
              <input
                type="text"
                value={emailInput}
                onChange={e => {
                  setEmailInput(e.target.value);
                  setEmailError(null);
                }}
                onKeyDown={e => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleAddEmails();
                  }
                }}
                placeholder="Ej: miembro1@aed.com.co, miembro2@aed.com.co"
                className="flex-1 px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs font-mono text-slate-900 focus:ring-2 focus:ring-blue-600 focus:outline-none"
              />
              <button
                type="button"
                onClick={handleAddEmails}
                className="px-4 py-2 bg-[#1a3560] hover:bg-[#0f2340] text-white rounded-xl text-xs font-black cursor-pointer flex items-center gap-1 shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                Agregar
              </button>
            </div>

            {emailError && (
              <p className="text-[11px] text-red-600 font-bold">{emailError}</p>
            )}

            {correosJunta.length > 0 ? (
              <div className="flex flex-wrap gap-2 pt-1">
                {correosJunta.map(email => (
                  <span
                    key={email}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-blue-50 border border-blue-200 text-blue-900 font-mono text-xs font-bold"
                  >
                    {email}
                    <button
                      type="button"
                      onClick={() => handleRemoveEmail(email)}
                      className="text-blue-400 hover:text-red-600 cursor-pointer"
                      title="Quitar correo"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </span>
                ))}
              </div>
            ) : (
              <div className="p-2.5 rounded-lg bg-amber-50 border border-amber-200 text-[11px] text-amber-900 font-medium">
                Aún no has digitado correos de integrantes de la Junta.
              </div>
            )}
          </div>

          {/* 2. Selección de Archivos a Adjuntar */}
          <div className="space-y-2.5 pt-2 border-t border-slate-200">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <label className="text-xs font-black text-[#1a3560] uppercase tracking-wider flex items-center gap-1.5">
                <FileText className="w-4 h-4 text-emerald-700" />
                2. Elegir Archivos para Enviar a la Junta *
              </label>
              <span className="text-[10.5px] font-bold text-amber-800 bg-amber-100 px-2 py-0.5 rounded-full">
                Mínimo obligatorio: Cuadro Comparativo con Firmas + Comité Firmado
              </span>
            </div>

            <div className="space-y-2">
              {docs.map(doc => (
                <div
                  key={doc.id}
                  className={`p-3 rounded-xl border transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 ${
                    doc.checked
                      ? doc.obligatorio
                        ? 'bg-emerald-50/70 border-emerald-300'
                        : 'bg-blue-50/60 border-blue-200'
                      : 'bg-slate-50 border-slate-200'
                  }`}
                >
                  <label className="flex items-start gap-2.5 cursor-pointer flex-1">
                    <input
                      type="checkbox"
                      checked={doc.checked}
                      onChange={() => handleToggleDoc(doc.id)}
                      className="w-4 h-4 mt-0.5 rounded text-emerald-600 cursor-pointer shrink-0"
                    />
                    <div className="text-xs">
                      <div className="font-black text-slate-900 flex items-center gap-1.5 flex-wrap">
                        <span>{doc.label}</span>
                        {doc.obligatorio && (
                          <span className="inline-flex items-center gap-0.5 px-1.5 py-0.2 rounded bg-red-100 text-red-800 text-[9.5px] font-black uppercase">
                            <Lock className="w-2.5 h-2.5" />
                            Mínimo obligatorio
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-slate-600 mt-0.5">{doc.descripcion}</p>
                      {doc.uploadedFileName && (
                        <span className="inline-block mt-1 px-2 py-0.5 rounded bg-emerald-100 text-emerald-900 font-mono text-[10px] font-bold">
                          ✓ Archivo cargado: {doc.uploadedFileName}
                        </span>
                      )}
                    </div>
                  </label>

                  <div className="flex items-center gap-1.5 shrink-0">
                    {doc.id === 'cuadro_comparativo_firmado' && (
                      <button
                        type="button"
                        onClick={() => printCuadroComparativoPreComitePdf(requerimiento, budget)}
                        className="px-2.5 py-1.5 bg-white hover:bg-slate-100 text-slate-800 border border-slate-300 rounded-lg text-[10.5px] font-bold cursor-pointer flex items-center gap-1"
                        title="Descargar/imprimir PDF del Cuadro Comparativo"
                      >
                        <Download className="w-3 h-3 text-blue-700" />
                        PDF
                      </button>
                    )}
                    {doc.id === 'acta_comite_firmada' && (
                      <button
                        type="button"
                        onClick={handleDownloadComitePdf}
                        className="px-2.5 py-1.5 bg-white hover:bg-slate-100 text-slate-800 border border-slate-300 rounded-lg text-[10.5px] font-bold cursor-pointer flex items-center gap-1"
                        title="Descargar/imprimir PDF del Acta del Comité"
                      >
                        <Download className="w-3 h-3 text-blue-700" />
                        PDF Comité
                      </button>
                    )}
                    {doc.id === 'terminos_referencia_costos' && trFile && (
                      <button
                        type="button"
                        onClick={() => downloadTerminoReferenciaExcel(trFile)}
                        className="px-2.5 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg text-[10.5px] font-bold cursor-pointer flex items-center gap-1"
                        title={`Descargar ${trFile.fileName}`}
                      >
                        <FileSpreadsheet className="w-3 h-3" />
                        .xlsx
                      </button>
                    )}

                    <input
                      ref={el => {
                        docFileInputRefs.current[doc.id] = el;
                      }}
                      type="file"
                      accept=".pdf,.xlsx,.xls,.doc,.docx,.zip"
                      className="hidden"
                      onChange={e => handleAttachSignedFileToDoc(doc.id, e.target.files?.[0])}
                    />
                    <button
                      type="button"
                      onClick={() => docFileInputRefs.current[doc.id]?.click()}
                      className="px-2.5 py-1.5 bg-white hover:bg-blue-50 text-blue-900 border border-blue-200 rounded-lg text-[10.5px] font-bold cursor-pointer flex items-center gap-1"
                      title="Cargar versión firmada desde tu equipo"
                    >
                      <Paperclip className="w-3 h-3" />
                      Adjuntar
                    </button>
                  </div>
                </div>
              ))}
            </div>

            {/* Archivos adicionales desde el equipo */}
            <div className="pt-2 space-y-2">
              <input
                ref={extraFileInputRef}
                type="file"
                multiple
                onChange={e => handleAddExtraFiles(e.target.files)}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => extraFileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-300 rounded-xl text-xs font-bold cursor-pointer"
              >
                <Paperclip className="w-3.5 h-3.5 text-blue-700" />
                + Elegir archivos adicionales desde el computador
              </button>

              {archivosAdicionales.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  {archivosAdicionales.map(fname => (
                    <span
                      key={fname}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-100 border border-slate-300 text-xs font-medium text-slate-800"
                    >
                      <Paperclip className="w-3 h-3 text-slate-500" />
                      {fname}
                      <button
                        type="button"
                        onClick={() => handleRemoveExtraFile(fname)}
                        className="text-slate-400 hover:text-red-600 cursor-pointer"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </span>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* 3. Notas opcionales */}
          <div className="space-y-1.5 pt-2 border-t border-slate-200">
            <label className="text-xs font-bold text-slate-700 block">
              Notas o comentarios adicionales para la Junta (opcional):
            </label>
            <textarea
              rows={2}
              value={notas}
              onChange={e => setNotas(e.target.value)}
              placeholder="Ej: Se solicita aprobación urgente para emisión de orden de compra y pago de anticipo..."
              className="w-full p-2.5 bg-slate-50 focus:bg-white border border-slate-300 rounded-xl text-xs text-slate-800 focus:ring-2 focus:ring-blue-600 focus:outline-none"
            />
          </div>
        </div>

        {/* Footer */}
        <div className="px-6 py-4 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2.5 bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 rounded-xl text-xs font-bold cursor-pointer"
          >
            Cerrar
          </button>

          <button
            type="button"
            disabled={isSending}
            onClick={handleSendToJunta}
            className="inline-flex items-center gap-2 px-5 py-2.5 bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-400 hover:to-amber-500 text-slate-950 rounded-xl text-xs font-black shadow-md transition-all cursor-pointer active:scale-95 disabled:opacity-60"
          >
            <Send className="w-4 h-4" />
            {isSending
              ? 'Empaquetando PDFs y adjuntos...'
              : `Generar Correo (.eml) con PDFs y Adjuntos (${correosJunta.length} destinatario(s))`}
          </button>
        </div>
      </div>
    </div>
  );
};
