import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  WebFormInvitationPayload,
  WebFormSubmissionPayload,
  TipoContratacionLicitacion
} from '../types';
import {
  decodeInvitationFromBase64Url,
  pushSubmissionToLocalInbox,
  formatCopCurrency,
  formatQtyDisplay,
  generateSecureToken
} from '../utils/webFormCodec';
import {
  ShieldCheck,
  Building2,
  FileText,
  Calculator,
  CheckCircle2,
  AlertCircle,
  Send,
  Paperclip,
  Trash2,
  Download,
  Printer,
  Lock,
  Calendar,
  Layers,
  Info,
  Percent,
  ClipboardCheck
} from 'lucide-react';

declare global {
  interface Window {
    __AED_GAS_BOOTSTRAP__?: {
      token?: string;
      estado?: string;
      invitation?: WebFormInvitationPayload | null;
      apiUrl?: string;
    };
  }
}

type LoadStatus = 'loading' | 'ready' | 'closed' | 'invalid' | 'error';

function parseMoneyInput(val: string): number {
  const cleaned = val.replace(/[^0-9.,]/g, '').replace(/\./g, '').replace(',', '.');
  const n = parseFloat(cleaned);
  return Number.isFinite(n) && n >= 0 ? n : 0;
}

function parsePctInput(val: string): number {
  const cleaned = val.replace(/[^0-9.,]/g, '').replace(',', '.');
  const n = parseFloat(cleaned);
  if (!Number.isFinite(n) || n < 0) return 0;
  return Math.min(100, n) / 100;
}

export const ContractorFormApp: React.FC = () => {
  const [status, setStatus] = useState<LoadStatus>('loading');
  const [errorMsg, setErrorMsg] = useState<string>('');
  const [invitation, setInvitation] = useState<WebFormInvitationPayload | null>(null);
  const [apiUrl, setApiUrl] = useState<string>('');

  // Contractor Info (exact 11 fields from AED Plantilla de Licitación)
  const [nombre, setNombre] = useState('');
  const [nit, setNit] = useState('');
  const [representanteLegalNombre, setRepresentanteLegalNombre] = useState('');
  const [representanteLegalCedula, setRepresentanteLegalCedula] = useState('');
  const [emailNotificacion, setEmailNotificacion] = useState('');
  const [direccionRepresentanteLegal, setDireccionRepresentanteLegal] = useState('');
  const [telefonoRepresentanteLegal, setTelefonoRepresentanteLegal] = useState('');
  const [contactoNombre, setContactoNombre] = useState('');
  const [telefonoContacto, setTelefonoContacto] = useState('');
  const [correoContacto, setCorreoContacto] = useState('');
  const [ciudad, setCiudad] = useState('');

  // Quoted unit prices (raw string values for smooth typing)
  const [unitInputs, setUnitInputs] = useState<Record<string, string>>({});
  const [unitInstInputs, setUnitInstInputs] = useState<Record<string, string>>({});

  // AIU & Taxes (%)
  const [aPctStr, setAPctStr] = useState('0');
  const [iPctStr, setIPctStr] = useState('0');
  const [uPctStr, setUPctStr] = useState('0');
  const [ivaUtilPctStr, setIvaUtilPctStr] = useState('19');
  const [ivaPlenoPctStr, setIvaPlenoPctStr] = useState('0');
  const [ivaSumPctStr, setIvaSumPctStr] = useState('19');

  // Commercial Conditions (exact 9 fields from AED Plantilla de Licitación)
  const [vigenciaOferta, setVigenciaOferta] = useState('30 días calendario');
  const [tiempoEntrega, setTiempoEntrega] = useState('');
  const [mantenimiento, setMantenimiento] = useState('No aplica');
  const [garantia, setGarantia] = useState('');
  const [descargueMaterial, setDescargueMaterial] = useState('Incluido por cuenta del contratista');
  const [formaPago, setFormaPago] = useState('');
  const [tieneCanjeEnCurso, setTieneCanjeEnCurso] = useState('NO');
  const [comprometeVincularCanje, setComprometeVincularCanje] = useState('NO');
  const [observacionesOferta, setObservacionesOferta] = useState('');

  // Optional PDF proposal
  const [propuestaPdf, setPropuestaPdf] = useState<{
    nombre: string;
    size: number;
    dataUrl: string;
  } | null>(null);
  const [pdfError, setPdfError] = useState<string>('');
  const pdfInputRef = useRef<HTMLInputElement | null>(null);

  // Submission state
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string>('');
  const [validationErrors, setValidationErrors] = useState<string[]>([]);
  const [submittedData, setSubmittedData] = useState<{
    submission: WebFormSubmissionPayload;
    deliveredVia: 'cloud' | 'local_preview';
    totalOferta: number;
  } | null>(null);

  // Load ONLY the specific public invitation from GAS bootstrap, query params, or hash
  useEffect(() => {
    const loadInvitation = async () => {
      try {
        // 1. Check Google Apps Script server-side bootstrap
        const gas = window.__AED_GAS_BOOTSTRAP__;
        if (gas) {
          if (gas.estado === 'cerrada') {
            setInvitation(gas.invitation || null);
            setStatus('closed');
            return;
          }
          if (gas.invitation && Array.isArray(gas.invitation.capitulos)) {
            setInvitation(gas.invitation);
            setApiUrl(gas.apiUrl || gas.invitation.apiUrl || '');
            setStatus('ready');
            return;
          }
          setStatus('invalid');
          return;
        }

        // 2. Check URL hash (#inv=BASE64URL)
        const hash = window.location.hash || '';
        const hashMatch = hash.match(/inv=([^&]+)/);
        if (hashMatch && hashMatch[1]) {
          const decoded = decodeInvitationFromBase64Url(decodeURIComponent(hashMatch[1]));
          if (decoded) {
            setInvitation(decoded);
            setApiUrl(decoded.apiUrl || '');
            setStatus('ready');
            return;
          }
        }

        // 3. Check query params (?inv=TOKEN&api=SCRIPT_URL)
        const params = new URLSearchParams(window.location.search);
        const tokenParam = params.get('inv') || params.get('token');
        const apiParam = params.get('api');
        if (tokenParam && apiParam) {
          const url = `${apiParam}${apiParam.includes('?') ? '&' : '?'}action=getInvitation&token=${encodeURIComponent(tokenParam)}`;
          const resp = await fetch(url, { method: 'GET', redirect: 'follow' });
          const data = await resp.json();
          if (!data || !data.ok) {
            setErrorMsg(data?.error || 'Invitación no encontrada.');
            setStatus('invalid');
            return;
          }
          if (data.estado === 'cerrada') {
            setInvitation(data.invitation || null);
            setStatus('closed');
            return;
          }
          if (data.invitation && Array.isArray(data.invitation.capitulos)) {
            setInvitation(data.invitation);
            setApiUrl(apiParam);
            setStatus('ready');
            return;
          }
        }

        setStatus('invalid');
      } catch (err: any) {
        setErrorMsg(err?.message || 'No fue posible cargar la invitación.');
        setStatus('error');
      }
    };

    loadInvitation();
  }, []);

  const isSumInst = invitation?.tipoContratacion === 'SUM+INST';

  // Count total insumos and compute real-time totals
  const totals = useMemo(() => {
    if (!invitation) {
      return {
        totalInsumos: 0,
        quotedInsumos: 0,
        totalDirectoSum: 0,
        totalDirectoInst: 0,
        totalDirecto: 0,
        valorA: 0,
        valorI: 0,
        valorU: 0,
        valorIvaUtil: 0,
        valorIvaSum: 0,
        valorIvaPleno: 0,
        totalParcialSum: 0,
        totalParcialInst: 0,
        totalOferta: 0,
        cotizacionesMap: {} as Record<string, number>,
        cotizacionesInstMap: {} as Record<string, number>
      };
    }

    let totalInsumos = 0;
    let quotedInsumos = 0;
    let totalDirectoSum = 0;
    let totalDirectoInst = 0;
    const cotizacionesMap: Record<string, number> = {};
    const cotizacionesInstMap: Record<string, number> = {};

    invitation.capitulos.forEach(cap => {
      cap.items.forEach(item => {
        item.insumos.forEach(ins => {
          totalInsumos++;
          const uSum = parseMoneyInput(unitInputs[ins.key] || '');
          const uInst = isSumInst ? parseMoneyInput(unitInstInputs[ins.key] || '') : 0;
          if (uSum > 0) cotizacionesMap[ins.key] = uSum;
          if (isSumInst && uInst > 0) cotizacionesInstMap[ins.key] = uInst;
          if (uSum > 0 || uInst > 0) quotedInsumos++;

          const qty = Number(ins.solCant) || 0;
          totalDirectoSum += uSum * qty;
          totalDirectoInst += uInst * qty;
        });
      });
    });

    const aPct = parsePctInput(aPctStr);
    const iPct = parsePctInput(iPctStr);
    const uPct = parsePctInput(uPctStr);
    const ivaUtilPct = parsePctInput(ivaUtilPctStr);
    const ivaPlenoPct = parsePctInput(ivaPlenoPctStr);
    const ivaSumPct = parsePctInput(ivaSumPctStr);

    const totalDirecto = totalDirectoSum + totalDirectoInst;
    const baseAiu = isSumInst ? totalDirectoInst : totalDirectoSum;
    const valorA = baseAiu * aPct;
    const valorI = baseAiu * iPct;
    const valorU = baseAiu * uPct;
    const valorIvaUtil = valorU * ivaUtilPct;
    const valorIvaSum = isSumInst ? totalDirectoSum * ivaSumPct : 0;
    const valorIvaPleno = isSumInst ? 0 : totalDirectoSum * ivaPlenoPct;

    const totalParcialSum = isSumInst ? totalDirectoSum + valorIvaSum : 0;
    const totalParcialInst = isSumInst ? totalDirectoInst + valorA + valorI + valorU + valorIvaUtil : 0;
    const totalOferta = isSumInst
      ? totalParcialSum + totalParcialInst
      : totalDirectoSum + valorA + valorI + valorU + valorIvaUtil + valorIvaPleno;

    return {
      totalInsumos,
      quotedInsumos,
      totalDirectoSum,
      totalDirectoInst,
      totalDirecto,
      valorA,
      valorI,
      valorU,
      valorIvaUtil,
      valorIvaSum,
      valorIvaPleno,
      totalParcialSum,
      totalParcialInst,
      totalOferta,
      cotizacionesMap,
      cotizacionesInstMap
    };
  }, [
    invitation,
    isSumInst,
    unitInputs,
    unitInstInputs,
    aPctStr,
    iPctStr,
    uPctStr,
    ivaUtilPctStr,
    ivaPlenoPctStr,
    ivaSumPctStr
  ]);

  const handlePdfChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setPdfError('');
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.name.toLowerCase().endsWith('.pdf') && file.type !== 'application/pdf') {
      setPdfError('Por favor seleccione un archivo en formato PDF (.pdf).');
      return;
    }
    if (file.size > 2.5 * 1024 * 1024) {
      setPdfError('El archivo PDF supera el límite de 2.5 MB. Comprímalo o envíelo sin adjunto.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      setPropuestaPdf({
        nombre: file.name,
        size: file.size,
        dataUrl: String(reader.result || '')
      });
    };
    reader.onerror = () => setPdfError('No se pudo leer el archivo PDF seleccionado.');
    reader.readAsDataURL(file);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!invitation) return;

    const errs: string[] = [];
    if (!nombre.trim()) errs.push('La Razón Social es obligatoria.');
    if (!nit.trim()) errs.push('El NIT es obligatorio.');
    if (!representanteLegalNombre.trim()) errs.push('El nombre del Representante Legal es obligatorio.');
    if (!representanteLegalCedula.trim()) errs.push('La Cédula de Ciudadanía del Representante Legal es obligatoria.');
    if (!emailNotificacion.trim() || !emailNotificacion.includes('@')) {
      errs.push('Ingrese un correo electrónico válido para firma de contrato.');
    }
    if (!direccionRepresentanteLegal.trim()) errs.push('La dirección del contratista es obligatoria.');
    if (!contactoNombre.trim()) errs.push('El nombre de contacto es obligatorio.');
    if (!telefonoContacto.trim()) errs.push('El teléfono de contacto es obligatorio.');
    if (!ciudad.trim()) errs.push('La ciudad es obligatoria.');
    if (totals.quotedInsumos === 0) {
      errs.push('Debe diligenciar el valor unitario de al menos un insumo antes de enviar.');
    }

    if (errs.length > 0) {
      setValidationErrors(errs);
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    if (totals.quotedInsumos < totals.totalInsumos) {
      const proceed = window.confirm(
        `Ha cotizado ${totals.quotedInsumos} de ${totals.totalInsumos} insumos. Los insumos sin valor quedarán en $0. ¿Desea enviar su cotización de todas formas?`
      );
      if (!proceed) return;
    }

    setValidationErrors([]);
    setSubmitError('');
    setIsSubmitting(true);

    const now = new Date();
    const receiptCode = `COT-${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(
      now.getDate()
    ).padStart(2, '0')}-${Math.floor(1000 + Math.random() * 9000)}`;

    const submission: WebFormSubmissionPayload = {
      submissionId: generateSecureToken('sub'),
      receiptCode,
      token: invitation.token,
      reqId: invitation.reqId,
      consecutivoCodigo: invitation.consecutivoCodigo,
      submittedAt: now.toISOString(),
      tipoContrato: invitation.tipoContratacion as TipoContratacionLicitacion,
      nombre: nombre.trim(),
      nit: nit.trim(),
      representanteLegalNombre: representanteLegalNombre.trim(),
      representanteLegalCedula: representanteLegalCedula.trim(),
      emailNotificacion: emailNotificacion.trim(),
      direccionRepresentanteLegal: direccionRepresentanteLegal.trim(),
      telefonoRepresentanteLegal: telefonoRepresentanteLegal.trim() || telefonoContacto.trim(),
      contactoNombre: contactoNombre.trim(),
      telefonoContacto: telefonoContacto.trim(),
      correoContacto: correoContacto.trim() || emailNotificacion.trim(),
      ciudad: ciudad.trim(),
      aPct: parsePctInput(aPctStr),
      iPct: parsePctInput(iPctStr),
      uPct: parsePctInput(uPctStr),
      ivaUtilPct: parsePctInput(ivaUtilPctStr),
      ivaPlenoPct: parsePctInput(ivaPlenoPctStr),
      ivaSumPct: parsePctInput(ivaSumPctStr),
      cotizaciones: totals.cotizacionesMap,
      cotizacionesInstalacion: totals.cotizacionesInstMap,
      vigenciaOferta: vigenciaOferta.trim(),
      tiempoEntrega: tiempoEntrega.trim(),
      mantenimiento: mantenimiento.trim(),
      garantia: garantia.trim(),
      descargueMaterial: descargueMaterial.trim(),
      formaPago: formaPago.trim(),
      tieneCanjeEnCurso,
      comprometeVincularCanje,
      observacionesOferta: observacionesOferta.trim(),
      propuestaPdf
    };

    try {
      let deliveredVia: 'cloud' | 'local_preview' = 'local_preview';

      if (apiUrl && apiUrl.startsWith('https://')) {
        const resp = await fetch(apiUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'text/plain;charset=utf-8' },
          body: JSON.stringify({
            action: 'submitQuote',
            submission
          }),
          redirect: 'follow'
        });
        const text = await resp.text();
        let parsed: any = null;
        try {
          parsed = JSON.parse(text);
        } catch {
          throw new Error('No se recibió confirmación del servidor de recepción. Intente nuevamente.');
        }
        if (!resp.ok || parsed?.ok === false) {
          throw new Error(parsed?.error || 'No fue posible radicar la cotización en línea.');
        }
        if (parsed.receiptCode) {
          submission.receiptCode = parsed.receiptCode;
        }
        deliveredVia = 'cloud';
      }

      // Also push to local inbox/BroadcastChannel so live local previews update Cuadro Comparativo instantly
      pushSubmissionToLocalInbox(submission);

      setSubmittedData({
        submission,
        deliveredVia,
        totalOferta: totals.totalOferta
      });
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err: any) {
      setSubmitError(err?.message || 'Ocurrió un error al enviar la cotización.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDownloadJsonBackup = () => {
    if (!submittedData) return;
    const blob = new Blob([JSON.stringify(submittedData.submission, null, 2)], {
      type: 'application/json;charset=utf-8'
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    const safeName = (submittedData.submission.nombre || 'Oferta').replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 30);
    a.download = `Cotizacion_${submittedData.submission.consecutivoCodigo}_${safeName}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  // =========================================================================
  // STATES: LOADING / INVALID / CLOSED / ERROR
  // =========================================================================
  if (status === 'loading') {
    return (
      <div className="min-h-screen bg-slate-100 flex items-center justify-center p-6">
        <div className="bg-white rounded-2xl shadow-lg border border-slate-200 p-8 max-w-md w-full text-center space-y-4">
          <div className="w-10 h-10 border-4 border-[#1a3560] border-t-transparent rounded-full animate-spin mx-auto" />
          <h1 className="text-base font-black text-slate-800">Cargando formulario de cotización...</h1>
          <p className="text-xs text-slate-500">Verificando invitación segura de AED Constructores S.A.S.</p>
        </div>
      </div>
    );
  }

  if (status === 'invalid' || status === 'error') {
    return (
      <div className="min-h-screen bg-slate-100 flex items-center justify-center p-6">
        <div className="bg-white rounded-2xl shadow-xl border border-slate-200 p-8 max-w-lg w-full text-center space-y-4">
          <div className="w-14 h-14 rounded-2xl bg-amber-50 border border-amber-200 flex items-center justify-center mx-auto">
            <Lock className="w-7 h-7 text-amber-600" />
          </div>
          <h1 className="text-lg font-black text-slate-900">Enlace de Invitación No Válido</h1>
          <p className="text-sm text-slate-600 leading-relaxed">
            {errorMsg ||
              'Este portal es exclusivo para la recepción de cotizaciones mediante enlace directo de invitación. Solicite a AED Constructores S.A.S. el enlace oficial de su proceso.'}
          </p>
          <div className="pt-3 border-t border-slate-100 text-[11px] text-slate-400 font-medium">
            AED Constructores S.A.S. · Portal Externo de Recepción de Ofertas
          </div>
        </div>
      </div>
    );
  }

  if (status === 'closed') {
    return (
      <div className="min-h-screen bg-slate-100 flex items-center justify-center p-6">
        <div className="bg-white rounded-2xl shadow-xl border border-slate-200 p-8 max-w-lg w-full text-center space-y-4">
          <div className="w-14 h-14 rounded-2xl bg-slate-100 border border-slate-200 flex items-center justify-center mx-auto">
            <Calendar className="w-7 h-7 text-slate-600" />
          </div>
          <h1 className="text-lg font-black text-slate-900">Convocatoria Cerrada</h1>
          <p className="text-sm text-slate-600 leading-relaxed">
            El proceso{' '}
            <strong>
              {invitation?.consecutivoCodigo} {invitation?.reqNombre ? `— ${invitation.reqNombre}` : ''}
            </strong>{' '}
            ya no se encuentra recibiendo cotizaciones a través de este formulario. Si requiere aclaraciones, comuníquese con el equipo de Contrataciones de AED Constructores.
          </p>
        </div>
      </div>
    );
  }

  // =========================================================================
  // CONFIRMATION RECEIPT SCREEN (AFTER SUBMIT)
  // =========================================================================
  if (submittedData && invitation) {
    const { submission, deliveredVia, totalOferta } = submittedData;
    return (
      <div className="min-h-screen bg-gradient-to-b from-slate-100 to-slate-200/70 py-10 px-4">
        <div className="max-w-2xl mx-auto bg-white rounded-2xl shadow-xl border border-slate-200 overflow-hidden">
          <div className="bg-gradient-to-r from-emerald-700 to-teal-700 text-white p-8 text-center space-y-3">
            <div className="w-16 h-16 rounded-full bg-white/15 border border-white/30 flex items-center justify-center mx-auto">
              <CheckCircle2 className="w-9 h-9 text-white" />
            </div>
            <h1 className="text-2xl font-black tracking-tight">¡Cotización Enviada Exitosamente!</h1>
            <p className="text-sm text-emerald-100">
              Su oferta económica ha sido recibida y registrada para el proceso de evaluación de AED Constructores S.A.S.
            </p>
            <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-white/20 text-white font-mono font-bold text-sm mt-2">
              Radicado: {submission.receiptCode}
            </div>
          </div>

          <div className="p-6 sm:p-8 space-y-6">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs bg-slate-50 rounded-xl p-4 border border-slate-200">
              <div>
                <span className="text-slate-500 block">Proceso / Requerimiento</span>
                <strong className="text-slate-900">
                  {invitation.consecutivoCodigo} — {invitation.reqNombre}
                </strong>
              </div>
              <div>
                <span className="text-slate-500 block">Proyecto</span>
                <strong className="text-slate-900">
                  {invitation.obraNombre} ({invitation.obraCodigo})
                </strong>
              </div>
              <div>
                <span className="text-slate-500 block">Contratista (Razón Social)</span>
                <strong className="text-slate-900">{submission.nombre}</strong>
              </div>
              <div>
                <span className="text-slate-500 block">NIT</span>
                <strong className="text-slate-900 font-mono">{submission.nit}</strong>
              </div>
              <div>
                <span className="text-slate-500 block">Modalidad</span>
                <strong className="text-slate-900">{submission.tipoContrato}</strong>
              </div>
              <div>
                <span className="text-slate-500 block">Valor Total Ofertado</span>
                <strong className="text-emerald-700 text-base font-black">{formatCopCurrency(totalOferta)}</strong>
              </div>
              <div>
                <span className="text-slate-500 block">Fecha y Hora de Radicación</span>
                <strong className="text-slate-900">
                  {new Date(submission.submittedAt).toLocaleString('es-CO')}
                </strong>
              </div>
              <div>
                <span className="text-slate-500 block">Propuesta PDF Adjunta</span>
                <strong className="text-slate-900">
                  {submission.propuestaPdf ? submission.propuestaPdf.nombre : 'No adjuntado (opcional)'}
                </strong>
              </div>
            </div>

            {deliveredVia === 'local_preview' && (
              <div className="bg-blue-50 border border-blue-200 rounded-xl p-3.5 text-xs text-blue-900 flex items-start gap-2.5">
                <Info className="w-4 h-4 text-blue-700 shrink-0 mt-0.5" />
                <div>
                  <strong>Modo Vista Previa Local:</strong> La oferta se transmitió automáticamente al Cuadro Comparativo abierto en este navegador. También puede descargar una copia de respaldo en archivo <code>.json</code>.
                </div>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-center gap-3 pt-2 print:hidden">
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#1a3560] hover:bg-[#0f2340] text-white text-xs font-bold shadow-sm transition-all cursor-pointer"
              >
                <Printer className="w-4 h-4" />
                Imprimir / Guardar Comprobante PDF
              </button>
              <button
                type="button"
                onClick={handleDownloadJsonBackup}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-white hover:bg-slate-50 text-slate-700 border border-slate-300 text-xs font-bold shadow-xs transition-all cursor-pointer"
              >
                <Download className="w-4 h-4 text-slate-600" />
                Descargar Copia de Respaldo (.json)
              </button>
            </div>

            <p className="text-center text-[11px] text-slate-400 pt-2 border-t border-slate-100">
              Puede cerrar esta ventana de forma segura. AED Constructores S.A.S. se pondrá en contacto en caso de requerir aclaraciones sobre su oferta.
            </p>
          </div>
        </div>
      </div>
    );
  }

  if (!invitation) return null;

  // =========================================================================
  // MAIN MS-FORMS-STYLE CONTRACTOR FORM
  // =========================================================================
  const progressPct = totals.totalInsumos > 0 ? Math.round((totals.quotedInsumos / totals.totalInsumos) * 100) : 0;

  return (
    <div className="min-h-screen bg-slate-100 pb-20">
      {/* Corporate Top Banner */}
      <header className="bg-gradient-to-r from-[#1a3560] via-[#13294b] to-[#0f2340] text-white shadow-lg border-b-4 border-amber-400">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 py-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-4">
              <div className="w-14 h-14 rounded-2xl bg-white p-2 flex items-center justify-center shadow-md shrink-0">
                <img src="/aed-logo.png" alt="AED Constructores" className="w-full h-full object-contain" />
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2 mb-1">
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-500/20 text-emerald-200 border border-emerald-400/30 text-[10px] font-black uppercase tracking-wider">
                    <ShieldCheck className="w-3 h-3" />
                    Formulario Oficial de Cotización
                  </span>
                  <span className="px-2.5 py-0.5 rounded-full bg-amber-400 text-slate-950 text-[10px] font-black uppercase">
                    {invitation.tipoContratacion}
                  </span>
                </div>
                <h1 className="text-lg sm:text-xl font-black tracking-tight text-white">
                  {invitation.consecutivoCodigo} — {invitation.reqNombre}
                </h1>
                <p className="text-xs text-blue-200 mt-0.5">
                  AED Constructores S.A.S. · Diligenciamiento en Línea para Proponentes
                </p>
              </div>
            </div>

            <div className="bg-white/10 border border-white/15 rounded-xl px-4 py-2.5 text-xs space-y-0.5 shrink-0">
              <div className="text-blue-200 font-semibold">Proyecto</div>
              <div className="font-black text-white text-sm">{invitation.obraNombre}</div>
              <div className="text-[11px] text-blue-100">
                {invitation.obraCodigo}
                {invitation.etapa ? ` · Etapa ${invitation.etapa}` : ''}
                {invitation.frente ? ` · ${invitation.frente}` : ''}
              </div>
              {invitation.fechaLimite && (
                <div className="text-[11px] text-amber-300 font-bold pt-1 flex items-center gap-1">
                  <Calendar className="w-3 h-3" />
                  Límite: {invitation.fechaLimite}
                </div>
              )}
            </div>
          </div>
        </div>
      </header>

      {/* Sticky Progress & Live Total Bar */}
      <div className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-slate-200 shadow-xs">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 py-2.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="text-xs font-bold text-slate-700">
              Insumos cotizados:{' '}
              <span className="text-[#1a3560] font-black">
                {totals.quotedInsumos} / {totals.totalInsumos}
              </span>
            </div>
            <div className="w-28 sm:w-40 h-2 bg-slate-200 rounded-full overflow-hidden">
              <div
                className="h-full bg-emerald-600 transition-all duration-300"
                style={{ width: `${progressPct}%` }}
              />
            </div>
            <span className="text-[11px] font-bold text-slate-500">{progressPct}%</span>
          </div>

          <div className="flex items-center gap-4 text-xs">
            <div className="hidden sm:block text-slate-500">
              Costo Directo:{' '}
              <strong className="text-slate-800 font-mono">{formatCopCurrency(totals.totalDirecto)}</strong>
            </div>
            <div className="px-3 py-1 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-900 font-black">
              Total Oferta: <span className="font-mono">{formatCopCurrency(totals.totalOferta)}</span>
            </div>
          </div>
        </div>
      </div>

      {/* Main Form Container */}
      <form onSubmit={handleSubmit} className="max-w-5xl mx-auto px-4 sm:px-6 pt-6 space-y-6">
        {/* Privacy notice */}
        <div className="bg-blue-50/90 border border-blue-200 rounded-xl px-4 py-3 text-xs text-blue-950 flex items-start gap-2.5">
          <Lock className="w-4 h-4 text-blue-700 shrink-0 mt-0.5" />
          <div>
            <strong>Envío confidencial y aislado:</strong> Este formulario está destinado únicamente para recibir su propuesta económica. La información diligenciada se envía directamente a la Dirección de Contrataciones de AED Constructores S.A.S.
          </div>
        </div>

        {/* Objeto & Alcance if provided */}
        {(invitation.objetoContrato || invitation.alcance) && (
          <section className="bg-white rounded-2xl shadow-xs border border-slate-200 p-5 space-y-3">
            <h2 className="text-xs font-black uppercase tracking-wider text-[#1a3560] flex items-center gap-2">
              <FileText className="w-4 h-4 text-blue-700" />
              Objeto y Alcance de la Invitación
            </h2>
            {invitation.objetoContrato && (
              <div className="text-xs text-slate-700 bg-slate-50 p-3 rounded-xl border border-slate-200">
                <span className="font-bold text-slate-900 block mb-0.5">Objeto:</span>
                {invitation.objetoContrato}
              </div>
            )}
            {invitation.alcance && (
              <div className="text-xs text-slate-700 bg-slate-50 p-3 rounded-xl border border-slate-200 whitespace-pre-line">
                <span className="font-bold text-slate-900 block mb-0.5">Alcance:</span>
                {invitation.alcance}
              </div>
            )}
          </section>
        )}

        {/* Validation Errors Banner */}
        {validationErrors.length > 0 && (
          <div className="bg-red-50 border-2 border-red-300 rounded-2xl p-4 text-xs text-red-900 space-y-1.5">
            <div className="font-black flex items-center gap-2 text-sm">
              <AlertCircle className="w-4 h-4 text-red-600" />
              Por favor corrija los siguientes campos obligatorios antes de enviar:
            </div>
            <ul className="list-disc pl-5 space-y-0.5">
              {validationErrors.map((err, i) => (
                <li key={i}>{err}</li>
              ))}
            </ul>
          </div>
        )}

        {/* ================================================================= */}
        {/* SECCIÓN 1: INFORMACIÓN DEL CONTRATISTA */}
        {/* ================================================================= */}
        <section className="bg-white rounded-2xl shadow-xs border border-slate-200 overflow-hidden">
          <div className="bg-[#1a3560] text-white px-5 py-3.5 flex items-center gap-2.5">
            <span className="w-6 h-6 rounded-full bg-amber-400 text-slate-950 font-black text-xs flex items-center justify-center">
              1
            </span>
            <div>
              <h2 className="text-sm font-black tracking-tight">Información del Contratista</h2>
              <p className="text-[11px] text-blue-200">Datos legales y de contacto para el cuadro comparativo y eventual minuta</p>
            </div>
          </div>

          <div className="p-5 grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="md:col-span-2">
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Razón Social <span className="text-red-600">*</span>
              </label>
              <input
                type="text"
                required
                value={nombre}
                onChange={e => setNombre(e.target.value)}
                placeholder="Ej. CONSTRUCTORA E INGENIERÍA S.A.S."
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                NIT <span className="text-red-600">*</span>
              </label>
              <input
                type="text"
                required
                value={nit}
                onChange={e => setNit(e.target.value)}
                placeholder="Ej. 900.123.456-7"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Ciudad <span className="text-red-600">*</span>
              </label>
              <input
                type="text"
                required
                value={ciudad}
                onChange={e => setCiudad(e.target.value)}
                placeholder="Ej. Cartagena / Barranquilla / Bogotá"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Representante Legal <span className="text-red-600">*</span>
              </label>
              <input
                type="text"
                required
                value={representanteLegalNombre}
                onChange={e => setRepresentanteLegalNombre(e.target.value)}
                placeholder="Nombre completo del representante legal"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Cédula de Ciudadanía (Rep. Legal) <span className="text-red-600">*</span>
              </label>
              <input
                type="text"
                required
                value={representanteLegalCedula}
                onChange={e => setRepresentanteLegalCedula(e.target.value)}
                placeholder="Ej. 73.123.456"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Correo firma electrónica (para envío de contrato) <span className="text-red-600">*</span>
              </label>
              <input
                type="email"
                required
                value={emailNotificacion}
                onChange={e => setEmailNotificacion(e.target.value)}
                placeholder="gerencia@empresa.com"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Dirección Representante Legal <span className="text-red-600">*</span>
              </label>
              <input
                type="text"
                required
                value={direccionRepresentanteLegal}
                onChange={e => setDireccionRepresentanteLegal(e.target.value)}
                placeholder="Dirección fiscal / domicilio contractual"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Teléfono Representante Legal
              </label>
              <input
                type="tel"
                value={telefonoRepresentanteLegal}
                onChange={e => setTelefonoRepresentanteLegal(e.target.value)}
                placeholder="Ej. 300 123 4567"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Nombre de Contacto Comercial <span className="text-red-600">*</span>
              </label>
              <input
                type="text"
                required
                value={contactoNombre}
                onChange={e => setContactoNombre(e.target.value)}
                placeholder="Persona encargada de la cotización"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Teléfono Contacto <span className="text-red-600">*</span>
              </label>
              <input
                type="tel"
                required
                value={telefonoContacto}
                onChange={e => setTelefonoContacto(e.target.value)}
                placeholder="Ej. 310 987 6543"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Correo Contacto
              </label>
              <input
                type="email"
                value={correoContacto}
                onChange={e => setCorreoContacto(e.target.value)}
                placeholder="comercial@empresa.com"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>
          </div>
        </section>

        {/* ================================================================= */}
        {/* SECCIÓN 2: COTIZACIÓN DE ÍTEMS E INSUMOS */}
        {/* ================================================================= */}
        <section className="bg-white rounded-2xl shadow-xs border border-slate-200 overflow-hidden">
          <div className="bg-[#1a3560] text-white px-5 py-3.5 flex items-center justify-between gap-2.5">
            <div className="flex items-center gap-2.5">
              <span className="w-6 h-6 rounded-full bg-amber-400 text-slate-950 font-black text-xs flex items-center justify-center">
                2
              </span>
              <div>
                <h2 className="text-sm font-black tracking-tight">Cotización Económica de Ítems e Insumos</h2>
                <p className="text-[11px] text-blue-200">
                  Ingrese únicamente el <strong>Valor Unitario sin IVA ni AIU</strong> en pesos colombianos (COP)
                </p>
              </div>
            </div>
            <span className="hidden sm:inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white/10 text-xs font-bold">
              <Layers className="w-3.5 h-3.5 text-amber-300" />
              {totals.totalInsumos} insumos
            </span>
          </div>

          <div className="p-4 sm:p-5 space-y-5">
            {invitation.capitulos.map((cap, capIdx) => (
              <div key={capIdx} className="border border-slate-200 rounded-xl overflow-hidden">
                <div className="bg-slate-800 text-white px-4 py-2.5 flex items-center justify-between text-xs font-black uppercase tracking-wide">
                  <span>
                    CAPÍTULO {cap.codigo} — {cap.nombre}
                  </span>
                </div>

                <div className="divide-y divide-slate-200">
                  {cap.items.map((item, itemIdx) => (
                    <div key={itemIdx} className="bg-white">
                      <div className="bg-slate-100 px-4 py-2 text-xs font-bold text-slate-800 border-b border-slate-200">
                        <span className="font-mono text-blue-800 mr-2">{item.codigo}</span>
                        {item.nombre}
                      </div>

                      <div className="overflow-x-auto">
                        <table className="w-full text-left text-xs">
                          <thead className="bg-slate-50 text-slate-600 font-bold text-[11px] border-b border-slate-200">
                            <tr>
                              <th className="py-2.5 px-3">Descripción del Insumo</th>
                              <th className="py-2.5 px-2 text-center w-20">Und.</th>
                              <th className="py-2.5 px-2 text-right w-24">Cant.</th>
                              {isSumInst ? (
                                <>
                                  <th className="py-2.5 px-2 text-right w-36 bg-blue-50/70 text-blue-900">
                                    Vr. Unit. Suministro
                                  </th>
                                  <th className="py-2.5 px-2 text-right w-32 bg-blue-50/40 text-blue-900">
                                    Parcial Sum.
                                  </th>
                                  <th className="py-2.5 px-2 text-right w-36 bg-amber-50/70 text-amber-950">
                                    Vr. Unit. Instalación
                                  </th>
                                  <th className="py-2.5 px-2 text-right w-32 bg-amber-50/40 text-amber-950">
                                    Parcial Inst.
                                  </th>
                                </>
                              ) : (
                                <>
                                  <th className="py-2.5 px-3 text-right w-44 bg-blue-50/70 text-blue-900">
                                    Vr. Unitario (COP)
                                  </th>
                                  <th className="py-2.5 px-3 text-right w-36 bg-emerald-50/50 text-emerald-900">
                                    Vr. Parcial
                                  </th>
                                </>
                              )}
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {item.insumos.map(ins => {
                              const uSum = parseMoneyInput(unitInputs[ins.key] || '');
                              const uInst = isSumInst ? parseMoneyInput(unitInstInputs[ins.key] || '') : 0;
                              const pSum = uSum * (Number(ins.solCant) || 0);
                              const pInst = uInst * (Number(ins.solCant) || 0);

                              return (
                                <tr key={ins.key} className="hover:bg-slate-50/70">
                                  <td className="py-2.5 px-3 font-medium text-slate-900">{ins.nombre}</td>
                                  <td className="py-2.5 px-2 text-center font-mono text-slate-600">{ins.um}</td>
                                  <td className="py-2.5 px-2 text-right font-mono font-bold text-slate-800">
                                    {formatQtyDisplay(ins.solCant)}
                                  </td>
                                  {isSumInst ? (
                                    <>
                                      <td className="py-2 px-2 bg-blue-50/30">
                                        <input
                                          type="text"
                                          inputMode="numeric"
                                          value={unitInputs[ins.key] || ''}
                                          onChange={e =>
                                            setUnitInputs(prev => ({ ...prev, [ins.key]: e.target.value }))
                                          }
                                          placeholder="$ 0"
                                          className="w-full text-right font-mono px-2.5 py-1.5 rounded-lg border border-blue-300 bg-white focus:outline-none focus:ring-2 focus:ring-blue-600 text-xs font-bold"
                                        />
                                      </td>
                                      <td className="py-2.5 px-2 text-right font-mono font-semibold text-blue-900 bg-blue-50/20">
                                        {formatCopCurrency(pSum)}
                                      </td>
                                      <td className="py-2 px-2 bg-amber-50/30">
                                        <input
                                          type="text"
                                          inputMode="numeric"
                                          value={unitInstInputs[ins.key] || ''}
                                          onChange={e =>
                                            setUnitInstInputs(prev => ({ ...prev, [ins.key]: e.target.value }))
                                          }
                                          placeholder="$ 0"
                                          className="w-full text-right font-mono px-2.5 py-1.5 rounded-lg border border-amber-300 bg-white focus:outline-none focus:ring-2 focus:ring-amber-500 text-xs font-bold"
                                        />
                                      </td>
                                      <td className="py-2.5 px-2 text-right font-mono font-semibold text-amber-950 bg-amber-50/20">
                                        {formatCopCurrency(pInst)}
                                      </td>
                                    </>
                                  ) : (
                                    <>
                                      <td className="py-2 px-3 bg-blue-50/30">
                                        <input
                                          type="text"
                                          inputMode="numeric"
                                          value={unitInputs[ins.key] || ''}
                                          onChange={e =>
                                            setUnitInputs(prev => ({ ...prev, [ins.key]: e.target.value }))
                                          }
                                          placeholder="$ 0"
                                          className="w-full text-right font-mono px-3 py-1.5 rounded-lg border border-blue-300 bg-white focus:outline-none focus:ring-2 focus:ring-blue-600 text-xs font-bold"
                                        />
                                      </td>
                                      <td className="py-2.5 px-3 text-right font-mono font-bold text-emerald-900 bg-emerald-50/20">
                                        {formatCopCurrency(pSum)}
                                      </td>
                                    </>
                                  )}
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* ================================================================= */}
        {/* SECCIÓN 3: AIU E IMPUESTOS */}
        {/* ================================================================= */}
        <section className="bg-white rounded-2xl shadow-xs border border-slate-200 overflow-hidden">
          <div className="bg-[#1a3560] text-white px-5 py-3.5 flex items-center gap-2.5">
            <span className="w-6 h-6 rounded-full bg-amber-400 text-slate-950 font-black text-xs flex items-center justify-center">
              3
            </span>
            <div>
              <h2 className="text-sm font-black tracking-tight">Estructura AIU e Impuestos</h2>
              <p className="text-[11px] text-blue-200">
                {isSumInst
                  ? 'En modalidad SUM+INST: Suministro lleva IVA y la Instalación lleva AIU + IVA sobre Utilidad'
                  : 'Diligencie AIU + IVA/Utilidad o IVA Pleno según su régimen tributario'}
              </p>
            </div>
          </div>

          <div className="p-5 grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Administración (A %)</label>
                <div className="relative">
                  <input
                    type="text"
                    inputMode="decimal"
                    value={aPctStr}
                    onChange={e => setAPctStr(e.target.value)}
                    className="w-full pr-7 pl-3 py-2 rounded-xl border border-slate-300 font-mono text-sm font-bold text-right focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                  <Percent className="w-3.5 h-3.5 text-slate-400 absolute right-2.5 top-3" />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Imprevistos (I %)</label>
                <div className="relative">
                  <input
                    type="text"
                    inputMode="decimal"
                    value={iPctStr}
                    onChange={e => setIPctStr(e.target.value)}
                    className="w-full pr-7 pl-3 py-2 rounded-xl border border-slate-300 font-mono text-sm font-bold text-right focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                  <Percent className="w-3.5 h-3.5 text-slate-400 absolute right-2.5 top-3" />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Utilidad (U %)</label>
                <div className="relative">
                  <input
                    type="text"
                    inputMode="decimal"
                    value={uPctStr}
                    onChange={e => setUPctStr(e.target.value)}
                    className="w-full pr-7 pl-3 py-2 rounded-xl border border-slate-300 font-mono text-sm font-bold text-right focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                  <Percent className="w-3.5 h-3.5 text-slate-400 absolute right-2.5 top-3" />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">IVA / Utilidad (%)</label>
                <div className="relative">
                  <input
                    type="text"
                    inputMode="decimal"
                    value={ivaUtilPctStr}
                    onChange={e => setIvaUtilPctStr(e.target.value)}
                    className="w-full pr-7 pl-3 py-2 rounded-xl border border-slate-300 font-mono text-sm font-bold text-right focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                  <Percent className="w-3.5 h-3.5 text-slate-400 absolute right-2.5 top-3" />
                </div>
              </div>

              {isSumInst ? (
                <div>
                  <label className="block text-xs font-bold text-blue-900 mb-1">IVA Suministro (%)</label>
                  <div className="relative">
                    <input
                      type="text"
                      inputMode="decimal"
                      value={ivaSumPctStr}
                      onChange={e => setIvaSumPctStr(e.target.value)}
                      className="w-full pr-7 pl-3 py-2 rounded-xl border border-blue-300 bg-blue-50/40 font-mono text-sm font-bold text-right focus:outline-none focus:ring-2 focus:ring-blue-600"
                    />
                    <Percent className="w-3.5 h-3.5 text-blue-500 absolute right-2.5 top-3" />
                  </div>
                </div>
              ) : (
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">IVA Pleno (%)</label>
                  <div className="relative">
                    <input
                      type="text"
                      inputMode="decimal"
                      value={ivaPlenoPctStr}
                      onChange={e => setIvaPlenoPctStr(e.target.value)}
                      className="w-full pr-7 pl-3 py-2 rounded-xl border border-slate-300 font-mono text-sm font-bold text-right focus:outline-none focus:ring-2 focus:ring-blue-600"
                    />
                    <Percent className="w-3.5 h-3.5 text-slate-400 absolute right-2.5 top-3" />
                  </div>
                </div>
              )}
            </div>

            {/* Live Financial Summary Box */}
            <div className="bg-slate-50 rounded-xl border border-slate-200 p-4 space-y-2 text-xs">
              <div className="font-black text-slate-800 uppercase tracking-wider text-[11px] flex items-center gap-1.5 pb-1 border-b border-slate-200">
                <Calculator className="w-3.5 h-3.5 text-blue-700" />
                Resumen Automático de Oferta
              </div>

              {isSumInst ? (
                <>
                  <div className="flex justify-between">
                    <span className="text-slate-600">Costo Directo Suministro:</span>
                    <strong className="font-mono">{formatCopCurrency(totals.totalDirectoSum)}</strong>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-600">IVA Suministro ({ivaSumPctStr || 0}%):</span>
                    <strong className="font-mono">{formatCopCurrency(totals.valorIvaSum)}</strong>
                  </div>
                  <div className="flex justify-between pt-1 border-t border-slate-200">
                    <span className="text-slate-600">Costo Directo Instalación:</span>
                    <strong className="font-mono">{formatCopCurrency(totals.totalDirectoInst)}</strong>
                  </div>
                </>
              ) : (
                <div className="flex justify-between">
                  <span className="text-slate-600">Total Costo Directo:</span>
                  <strong className="font-mono">{formatCopCurrency(totals.totalDirecto)}</strong>
                </div>
              )}

              <div className="flex justify-between">
                <span className="text-slate-600">Administración ({aPctStr || 0}%):</span>
                <span className="font-mono">{formatCopCurrency(totals.valorA)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-600">Imprevistos ({iPctStr || 0}%):</span>
                <span className="font-mono">{formatCopCurrency(totals.valorI)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-600">Utilidad ({uPctStr || 0}%):</span>
                <span className="font-mono">{formatCopCurrency(totals.valorU)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-600">IVA sobre Utilidad ({ivaUtilPctStr || 0}%):</span>
                <span className="font-mono">{formatCopCurrency(totals.valorIvaUtil)}</span>
              </div>
              {!isSumInst && (
                <div className="flex justify-between">
                  <span className="text-slate-600">IVA Pleno ({ivaPlenoPctStr || 0}%):</span>
                  <span className="font-mono">{formatCopCurrency(totals.valorIvaPleno)}</span>
                </div>
              )}

              <div className="flex justify-between items-center pt-2.5 mt-1 border-t-2 border-slate-300 text-sm font-black text-emerald-900">
                <span>VALOR TOTAL OFERTA:</span>
                <span className="font-mono text-base">{formatCopCurrency(totals.totalOferta)}</span>
              </div>
            </div>
          </div>
        </section>

        {/* ================================================================= */}
        {/* SECCIÓN 4: CONDICIONES COMERCIALES */}
        {/* ================================================================= */}
        <section className="bg-white rounded-2xl shadow-xs border border-slate-200 overflow-hidden">
          <div className="bg-[#1a3560] text-white px-5 py-3.5 flex items-center gap-2.5">
            <span className="w-6 h-6 rounded-full bg-amber-400 text-slate-950 font-black text-xs flex items-center justify-center">
              4
            </span>
            <div>
              <h2 className="text-sm font-black tracking-tight">Condiciones Comerciales</h2>
              <p className="text-[11px] text-blue-200">Términos comerciales que acompañan su oferta</p>
            </div>
          </div>

          <div className="p-5 grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Vigencia de la Oferta</label>
              <input
                type="text"
                value={vigenciaOferta}
                onChange={e => setVigenciaOferta(e.target.value)}
                placeholder="Ej. 30 días calendario"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Tiempo de Entrega / Ejecución</label>
              <input
                type="text"
                value={tiempoEntrega}
                onChange={e => setTiempoEntrega(e.target.value)}
                placeholder="Ej. 45 días calendario a partir del acta de inicio"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Forma de Pago</label>
              <input
                type="text"
                value={formaPago}
                onChange={e => setFormaPago(e.target.value)}
                placeholder="Ej. Anticipo 30%, cortes quincenales según avance, retegarantía 10%"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Garantía</label>
              <input
                type="text"
                value={garantia}
                onChange={e => setGarantia(e.target.value)}
                placeholder="Ej. 1 año por calidad y estabilidad de obra"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Mantenimiento</label>
              <input
                type="text"
                value={mantenimiento}
                onChange={e => setMantenimiento(e.target.value)}
                placeholder="Ej. No aplica / Según ficha técnica"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Descargue del Material</label>
              <input
                type="text"
                value={descargueMaterial}
                onChange={e => setDescargueMaterial(e.target.value)}
                placeholder="Ej. Por cuenta del contratista en obra"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">¿Tiene canje en curso con AED?</label>
              <select
                value={tieneCanjeEnCurso}
                onChange={e => setTieneCanjeEnCurso(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-blue-600"
              >
                <option value="NO">NO</option>
                <option value="SÍ">SÍ</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                ¿Se compromete a vincular el negocio con un canje?
              </label>
              <select
                value={comprometeVincularCanje}
                onChange={e => setComprometeVincularCanje(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-blue-600"
              >
                <option value="NO">NO</option>
                <option value="SÍ">SÍ</option>
                <option value="A CONVENIR">A CONVENIR</option>
              </select>
            </div>

            <div className="md:col-span-2">
              <label className="block text-xs font-bold text-slate-700 mb-1">Observaciones de la Oferta</label>
              <textarea
                rows={3}
                value={observacionesOferta}
                onChange={e => setObservacionesOferta(e.target.value)}
                placeholder="Aclaraciones técnicas, inclusiones, exclusiones o notas adicionales..."
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>
          </div>
        </section>

        {/* ================================================================= */}
        {/* SECCIÓN 5: PROPUESTA ECONÓMICA EN PDF (OPCIONAL) */}
        {/* ================================================================= */}
        <section className="bg-white rounded-2xl shadow-xs border border-slate-200 overflow-hidden">
          <div className="bg-[#1a3560] text-white px-5 py-3.5 flex items-center gap-2.5">
            <span className="w-6 h-6 rounded-full bg-amber-400 text-slate-950 font-black text-xs flex items-center justify-center">
              5
            </span>
            <div>
              <h2 className="text-sm font-black tracking-tight">Propuesta Formal en PDF (Opcional)</h2>
              <p className="text-[11px] text-blue-200">
                Si desea adjuntar su cotización firmada en papelería de su empresa (máx. 2.5 MB)
              </p>
            </div>
          </div>

          <div className="p-5">
            <input
              ref={pdfInputRef}
              type="file"
              accept="application/pdf,.pdf"
              onChange={handlePdfChange}
              className="hidden"
            />

            {propuestaPdf ? (
              <div className="flex items-center justify-between gap-3 p-3.5 rounded-xl bg-emerald-50 border border-emerald-200">
                <div className="flex items-center gap-3 min-w-0">
                  <Paperclip className="w-5 h-5 text-emerald-700 shrink-0" />
                  <div className="min-w-0">
                    <div className="text-xs font-black text-emerald-950 truncate">{propuestaPdf.nombre}</div>
                    <div className="text-[11px] text-emerald-700">
                      {(propuestaPdf.size / 1024).toFixed(0)} KB · Listo para enviar junto con el formulario
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setPropuestaPdf(null);
                    if (pdfInputRef.current) pdfInputRef.current.value = '';
                  }}
                  className="p-2 rounded-lg text-red-600 hover:bg-red-50 transition-colors cursor-pointer"
                  title="Quitar PDF"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => pdfInputRef.current?.click()}
                className="w-full py-6 px-4 border-2 border-dashed border-slate-300 hover:border-blue-500 hover:bg-blue-50/40 rounded-xl transition-all flex flex-col items-center justify-center gap-2 cursor-pointer"
              >
                <Paperclip className="w-6 h-6 text-slate-400" />
                <span className="text-xs font-bold text-slate-700">
                  Haga clic aquí para adjuntar su propuesta económica en PDF (opcional)
                </span>
                <span className="text-[11px] text-slate-400">Formato PDF · Tamaño máximo 2.5 MB</span>
              </button>
            )}

            {pdfError && (
              <p className="mt-2 text-xs text-red-600 font-semibold flex items-center gap-1.5">
                <AlertCircle className="w-3.5 h-3.5" />
                {pdfError}
              </p>
            )}
          </div>
        </section>

        {/* Submit Error */}
        {submitError && (
          <div className="bg-red-50 border border-red-300 rounded-xl p-4 text-xs text-red-900 font-semibold flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
            <span>{submitError}</span>
          </div>
        )}

        {/* Final Submit Bar */}
        <section className="bg-white rounded-2xl shadow-md border border-slate-200 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-0.5">
            <div className="text-xs font-bold text-slate-500 flex items-center gap-1.5">
              <ClipboardCheck className="w-4 h-4 text-emerald-600" />
              Al enviar, su oferta se radica directamente en AED Constructores S.A.S.
            </div>
            <div className="text-sm font-black text-slate-900">
              Total a ofertar:{' '}
              <span className="text-emerald-700 font-mono text-base">{formatCopCurrency(totals.totalOferta)}</span>
              <span className="text-xs font-semibold text-slate-500 ml-2">
                ({totals.quotedInsumos}/{totals.totalInsumos} insumos cotizados)
              </span>
            </div>
          </div>

          <button
            type="submit"
            disabled={isSubmitting}
            className="inline-flex items-center justify-center gap-2 px-7 py-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:bg-slate-400 text-white font-black text-sm shadow-lg shadow-emerald-700/25 transition-all cursor-pointer active:scale-95"
          >
            {isSubmitting ? (
              <>
                <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                Enviando Cotización...
              </>
            ) : (
              <>
                <Send className="w-4 h-4" />
                Enviar Cotización a AED
              </>
            )}
          </button>
        </section>

        <footer className="text-center text-[11px] text-slate-400 pt-2 flex items-center justify-center gap-1.5">
          <Building2 className="w-3.5 h-3.5" />
          AED Constructores S.A.S. · Formulario Seguro de Recepción de Ofertas
        </footer>
      </form>
    </div>
  );
};
