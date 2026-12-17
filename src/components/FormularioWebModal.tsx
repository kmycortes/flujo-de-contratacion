import React, { useState, useMemo, useRef } from 'react';
import {
  RequerimientoRecord,
  ObraSeleccionada,
  Budget,
  WebFormConfig,
  WebFormSubmissionPayload
} from '../types';
import {
  getWebFormConfig,
  saveWebFormConfig,
  isCloudInboxConfigured,
  buildSanitizedInvitation,
  buildContractorPublicUrl,
  resolveLocalPreviewFormUrl,
  publishInvitationToCloud,
  setInvitationStatusInCloud,
  testCloudInboxConnection,
  buildContractorInvitationMessage,
  generateGoogleAppsScriptCode,
  parseWebSubmissionJsonFile
} from '../utils/webFormService';
import { generateSecureToken } from '../utils/webFormCodec';
import {
  X,
  Globe,
  ShieldCheck,
  Copy,
  Check,
  ExternalLink,
  RefreshCw,
  Settings,
  Link2,
  Lock,
  Unlock,
  Mail,
  Upload,
  CheckCircle2,
  AlertCircle,
  KeyRound,
  Code2,
  Calendar,
  Sparkles
} from 'lucide-react';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  req: RequerimientoRecord | null;
  obra: ObraSeleccionada | null;
  budget: Budget | null;
  onUpdateRequerimiento?: (updated: RequerimientoRecord) => void;
  onSyncNow?: () => Promise<number>;
  onImportSubmissionDirect?: (sub: WebFormSubmissionPayload) => void;
  receivedWebCount?: number;
}

export const FormularioWebModal: React.FC<Props> = ({
  isOpen,
  onClose,
  req,
  obra,
  budget,
  onUpdateRequerimiento,
  onSyncNow,
  onImportSubmissionDirect,
  receivedWebCount = 0
}) => {
  const [activeTab, setActiveTab] = useState<'enlace' | 'config'>('enlace');
  const [config, setConfig] = useState<WebFormConfig>(() => getWebFormConfig());
  const [fechaLimite, setFechaLimite] = useState<string>(() => req?.formularioWeb?.fechaLimite || '');

  const [isPublishing, setIsPublishing] = useState(false);
  const [isSyncing, setIsSyncing] = useState(false);
  const [isTesting, setIsTesting] = useState(false);
  const [statusMsg, setStatusMsg] = useState<{ type: 'success' | 'error' | 'info'; text: string } | null>(null);
  const [copiedKey, setCopiedKey] = useState<'url' | 'msg' | 'gs' | null>(null);
  const jsonInputRef = useRef<HTMLInputElement | null>(null);

  const cloudReady = isCloudInboxConfigured(config);
  const currentToken = req?.formularioWeb?.token || '';
  const isFormActive = req?.formularioWeb?.activo ?? true;

  const currentInvitation = useMemo(() => {
    if (!req) return null;
    const token = currentToken || `inv_preview_${req.id.slice(-8)}`;
    return buildSanitizedInvitation(
      req,
      obra,
      budget,
      token,
      fechaLimite,
      cloudReady ? config.scriptUrl : undefined
    );
  }, [req, obra, budget, currentToken, fechaLimite, cloudReady, config.scriptUrl]);

  const linkInfo = useMemo(() => {
    if (!currentInvitation) return { url: '', mode: 'local_preview' as const };
    return buildContractorPublicUrl(config, currentInvitation);
  }, [config, currentInvitation]);

  const previewUrl = useMemo(() => {
    if (!currentInvitation) return '';
    return resolveLocalPreviewFormUrl(currentInvitation);
  }, [currentInvitation]);

  if (!isOpen || !req || !currentInvitation) return null;

  const totalInsumos = currentInvitation.capitulos.reduce(
    (sum, c) => sum + c.items.reduce((s2, it) => s2 + it.insumos.length, 0),
    0
  );

  const handleCopy = (text: string, key: 'url' | 'msg' | 'gs') => {
    navigator.clipboard.writeText(text);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 2500);
  };

  const handleGenerateOrPublish = async () => {
    const token = req.formularioWeb?.token || generateSecureToken('inv');
    const invitation = buildSanitizedInvitation(
      req,
      obra,
      budget,
      token,
      fechaLimite,
      cloudReady ? config.scriptUrl : undefined
    );
    const { url } = buildContractorPublicUrl(config, invitation);

    setIsPublishing(true);
    setStatusMsg(null);
    try {
      if (cloudReady) {
        await publishInvitationToCloud(config, invitation, true);
      }

      if (onUpdateRequerimiento) {
        onUpdateRequerimiento({
          ...req,
          formularioWeb: {
            token,
            activo: true,
            fechaCreacion: req.formularioWeb?.fechaCreacion || new Date().toISOString(),
            fechaLimite: fechaLimite || undefined,
            urlPublica: url,
            ultimoSync: req.formularioWeb?.ultimoSync,
            ofertasImportadasIds: req.formularioWeb?.ofertasImportadasIds || []
          }
        });
      }

      setStatusMsg({
        type: 'success',
        text: cloudReady
          ? '¡Enlace público publicado en el Buzón en Línea! Ya puedes copiarlo y enviarlo a los contratistas.'
          : 'Enlace local generado para vista previa/pruebas. Configura el Buzón Google Apps Script en la pestaña "Configurar Buzón" para recibir ofertas por internet.'
      });
    } catch (err: any) {
      setStatusMsg({
        type: 'error',
        text: `Error al publicar la invitación: ${err?.message || 'Error desconocido'}`
      });
    } finally {
      setIsPublishing(false);
    }
  };

  const handleToggleActive = async () => {
    if (!req.formularioWeb?.token) return;
    const nextActive = !isFormActive;
    setIsPublishing(true);
    setStatusMsg(null);
    try {
      if (cloudReady) {
        await setInvitationStatusInCloud(config, req.formularioWeb.token, nextActive);
      }
      if (onUpdateRequerimiento) {
        onUpdateRequerimiento({
          ...req,
          formularioWeb: {
            ...req.formularioWeb,
            activo: nextActive
          }
        });
      }
      setStatusMsg({
        type: 'info',
        text: nextActive
          ? 'Recepción de ofertas REABIERTA para este formulario web.'
          : 'Recepción de ofertas CERRADA. Ningún contratista podrá enviar nuevas respuestas por este enlace.'
      });
    } catch (err: any) {
      setStatusMsg({ type: 'error', text: err?.message || 'No se pudo cambiar el estado.' });
    } finally {
      setIsPublishing(false);
    }
  };

  const handleSyncClick = async () => {
    if (!onSyncNow) return;
    setIsSyncing(true);
    setStatusMsg(null);
    try {
      const added = await onSyncNow();
      setStatusMsg({
        type: 'success',
        text:
          added > 0
            ? `¡Se importaron automáticamente ${added} nueva(s) cotización(es) web al Cuadro Comparativo!`
            : 'Sincronización al día. No hay ofertas web pendientes por importar.'
      });
    } catch (err: any) {
      setStatusMsg({
        type: 'error',
        text: `Error al sincronizar: ${err?.message || 'Error desconocido'}`
      });
    } finally {
      setIsSyncing(false);
    }
  };

  const handleSaveConfig = () => {
    const saved = saveWebFormConfig(config);
    setConfig(saved);
    setStatusMsg({
      type: 'success',
      text: 'Configuración del Buzón en Línea guardada correctamente.'
    });
  };

  const handleTestConnection = async () => {
    setIsTesting(true);
    setStatusMsg(null);
    try {
      const saved = saveWebFormConfig(config);
      setConfig(saved);
      const res = await testCloudInboxConnection(saved);
      setStatusMsg({
        type: 'success',
        text: `✓ ${res.message}`
      });
    } catch (err: any) {
      setStatusMsg({
        type: 'error',
        text: err?.message || 'No se pudo conectar con el Buzón en Línea.'
      });
    } finally {
      setIsTesting(false);
    }
  };

  const handleImportJsonBackup = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !onImportSubmissionDirect) return;
    try {
      const sub = await parseWebSubmissionJsonFile(file);
      onImportSubmissionDirect(sub);
      setStatusMsg({
        type: 'success',
        text: `¡Cotización de "${sub.nombre}" cargada automáticamente al Cuadro Comparativo desde respaldo JSON!`
      });
    } catch (err: any) {
      setStatusMsg({ type: 'error', text: err?.message || 'Archivo JSON incompatible.' });
    } finally {
      if (jsonInputRef.current) jsonInputRef.current.value = '';
    }
  };

  const activePublicUrl = req.formularioWeb?.urlPublica || linkInfo.url;
  const invitationMsg = buildContractorInvitationMessage(req, obra, activePublicUrl, fechaLimite);
  const gasCode = generateGoogleAppsScriptCode(config.adminKey);

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-900/70 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5">
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-4xl max-h-[92vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-6 py-4 bg-gradient-to-r from-[#1a3560] to-[#0f2340] text-white flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-amber-400/20 border border-amber-300/40 flex items-center justify-center shrink-0">
              <Globe className="w-5 h-5 text-amber-300" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="px-2 py-0.5 rounded-md bg-emerald-500/20 text-emerald-300 border border-emerald-400/30 text-[10px] font-black uppercase">
                  Formulario Web en Línea
                </span>
                <span className="text-xs font-mono text-blue-200 font-bold">{req.consecutivoCodigo}</span>
              </div>
              <h3 className="text-base font-black tracking-tight">
                Cotización en Línea para Contratistas (Aislada)
              </h3>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-2 text-white/70 hover:text-white hover:bg-white/10 rounded-xl transition-colors cursor-pointer"
            title="Cerrar"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tabs */}
        <div className="px-6 py-2.5 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="flex items-center bg-slate-200/80 p-1 rounded-xl">
            <button
              type="button"
              onClick={() => setActiveTab('enlace')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                activeTab === 'enlace' ? 'bg-white text-[#1a3560] shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Link2 className="w-3.5 h-3.5 text-blue-700" />
              Enlace y Recepción ({receivedWebCount})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('config')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                activeTab === 'config' ? 'bg-white text-[#1a3560] shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Settings className="w-3.5 h-3.5 text-amber-600" />
              Configurar Buzón en Línea
              <span
                className={`w-2 h-2 rounded-full ${cloudReady ? 'bg-emerald-500' : 'bg-amber-400'}`}
                title={cloudReady ? 'Buzón conectado' : 'Pendiente configurar URL en línea'}
              />
            </button>
          </div>

          <div className="flex items-center gap-2 text-[11px] font-bold">
            {cloudReady ? (
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-800">
                <CheckCircle2 className="w-3.5 h-3.5" />
                Buzón en Línea Conectado
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-100 text-amber-900">
                <Sparkles className="w-3.5 h-3.5" />
                Modo Vista Previa Local (configura Buzón para internet)
              </span>
            )}
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-5">
          {/* Status alert */}
          {statusMsg && (
            <div
              className={`rounded-xl p-3.5 text-xs font-semibold flex items-start gap-2.5 border ${
                statusMsg.type === 'success'
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                  : statusMsg.type === 'error'
                  ? 'bg-red-50 border-red-200 text-red-900'
                  : 'bg-blue-50 border-blue-200 text-blue-900'
              }`}
            >
              {statusMsg.type === 'error' ? (
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-600" />
              ) : (
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-600" />
              )}
              <span>{statusMsg.text}</span>
            </div>
          )}

          {/* =============================================================== */}
          {/* TAB 1: ENLACE PARA CONTRATISTAS */}
          {/* =============================================================== */}
          {activeTab === 'enlace' && (
            <div className="space-y-5">
              {/* Security & Isolation Guarantee Box */}
              <div className="bg-emerald-50/80 border border-emerald-200 rounded-2xl p-4 flex items-start gap-3">
                <ShieldCheck className="w-5 h-5 text-emerald-700 shrink-0 mt-0.5" />
                <div className="text-xs text-emerald-950 space-y-1">
                  <div className="font-black text-emerald-900">
                    Garantía de Aislamiento — Solo Recolección de Datos
                  </div>
                  <p className="leading-relaxed">
                    El formulario web es una página <strong>100% independiente</strong>. Contiene únicamente{' '}
                    <strong>{totalInsumos} insumos (descripción, unidad y cantidad)</strong>, modalidad{' '}
                    <strong>{currentInvitation.tipoContratacion}</strong> y datos del proyecto.{' '}
                    <strong>NO incluye presupuestos, precios internos, precios de referencia, otras ofertas ni acceso al aplicativo AED.</strong>
                  </p>
                </div>
              </div>

              {/* Publish / Deadline Controls */}
              <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-end">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1 flex items-center gap-1.5">
                      <Calendar className="w-3.5 h-3.5 text-blue-700" />
                      Fecha Límite de Cotización (opcional)
                    </label>
                    <input
                      type="text"
                      value={fechaLimite}
                      onChange={e => setFechaLimite(e.target.value)}
                      placeholder="Ej. Viernes 20 de diciembre - 5:00 PM"
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs focus:outline-none focus:ring-2 focus:ring-blue-600"
                    />
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={handleGenerateOrPublish}
                      disabled={isPublishing}
                      className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#1a3560] hover:bg-[#0f2340] text-white text-xs font-black shadow-sm transition-all cursor-pointer active:scale-95"
                    >
                      {isPublishing ? (
                        <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                      ) : (
                        <Globe className="w-4 h-4 text-amber-300" />
                      )}
                      {req.formularioWeb?.token
                        ? cloudReady
                          ? 'Actualizar Invitación en Línea'
                          : 'Actualizar Enlace del Formulario'
                        : cloudReady
                        ? 'Publicar Formulario Web en Línea'
                        : 'Generar Enlace del Formulario'}
                    </button>

                    {req.formularioWeb?.token && (
                      <button
                        type="button"
                        onClick={handleToggleActive}
                        disabled={isPublishing}
                        className={`inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                          isFormActive
                            ? 'bg-white hover:bg-red-50 text-red-700 border-red-200'
                            : 'bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border-emerald-300'
                        }`}
                        title={isFormActive ? 'Cerrar recepción de ofertas' : 'Reabrir recepción de ofertas'}
                      >
                        {isFormActive ? <Lock className="w-3.5 h-3.5" /> : <Unlock className="w-3.5 h-3.5" />}
                        {isFormActive ? 'Cerrar Enlace' : 'Reabrir Enlace'}
                      </button>
                    )}
                  </div>
                </div>

                {/* Generated Link Display */}
                <div className="space-y-2 pt-2 border-t border-slate-200">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold text-slate-700">
                      {cloudReady
                        ? 'Enlace Público para Enviar a Contratistas:'
                        : 'Enlace de Vista Previa Local (para probar ahora mismo):'}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-black uppercase ${
                        isFormActive ? 'bg-emerald-100 text-emerald-800' : 'bg-red-100 text-red-700'
                      }`}
                    >
                      {isFormActive ? '● Recepción Abierta' : '● Recepción Cerrada'}
                    </span>
                  </div>

                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      readOnly
                      value={activePublicUrl}
                      className="flex-1 px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs font-mono text-slate-700 select-all"
                    />
                    <button
                      type="button"
                      onClick={() => handleCopy(activePublicUrl, 'url')}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-700 hover:bg-blue-600 text-white text-xs font-black transition-all cursor-pointer shrink-0"
                    >
                      {copiedKey === 'url' ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                      {copiedKey === 'url' ? '¡Copiado!' : 'Copiar Enlace'}
                    </button>
                  </div>

                  {/* Action Buttons */}
                  <div className="flex flex-wrap items-center gap-2 pt-2">
                    <a
                      href={cloudReady && req.formularioWeb?.urlPublica ? req.formularioWeb.urlPublica : previewUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-black transition-all shadow-xs"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      Abrir / Probar Formulario Web
                    </a>

                    <button
                      type="button"
                      onClick={() => handleCopy(invitationMsg, 'msg')}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white hover:bg-slate-100 text-slate-800 border border-slate-300 text-xs font-bold transition-all cursor-pointer"
                    >
                      {copiedKey === 'msg' ? (
                        <Check className="w-3.5 h-3.5 text-emerald-600" />
                      ) : (
                        <Mail className="w-3.5 h-3.5 text-blue-700" />
                      )}
                      {copiedKey === 'msg' ? '¡Invitación Copiada!' : 'Copiar Texto de Invitación (Correo / WhatsApp)'}
                    </button>

                    {onSyncNow && (
                      <button
                        type="button"
                        onClick={handleSyncClick}
                        disabled={isSyncing}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-black transition-all cursor-pointer"
                      >
                        <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
                        {isSyncing ? 'Sincronizando...' : 'Sincronizar Ofertas al Cuadro'}
                      </button>
                    )}

                    {onImportSubmissionDirect && (
                      <>
                        <input
                          ref={jsonInputRef}
                          type="file"
                          accept=".json,application/json"
                          onChange={handleImportJsonBackup}
                          className="hidden"
                        />
                        <button
                          type="button"
                          onClick={() => jsonInputRef.current?.click()}
                          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white hover:bg-slate-100 text-slate-600 border border-slate-300 text-xs font-bold transition-all cursor-pointer"
                          title="Importar archivo de respaldo .json enviado por un contratista"
                        >
                          <Upload className="w-3.5 h-3.5" />
                          Cargar Respaldo (.json)
                        </button>
                      </>
                    )}
                  </div>
                </div>
              </div>

              {/* Quick guide when not yet connected to Cloud Inbox */}
              {!cloudReady && (
                <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 text-xs text-amber-950 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="space-y-1">
                    <div className="font-black text-amber-900">
                      ¿Listo para enviarlo a contratistas externos por internet?
                    </div>
                    <p className="leading-relaxed">
                      Ahora mismo puedes hacer clic en <strong>"Abrir / Probar Formulario Web"</strong> para llenar una prueba y ver cómo entra automáticamente al Cuadro Comparativo. Para que contratistas externos lo llenen desde sus computadores o celulares, activa el <strong>Buzón Gratuito en Google Apps Script</strong> (5 minutos, 1 sola vez).
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveTab('config')}
                    className="px-4 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs shrink-0 cursor-pointer"
                  >
                    Configurar Buzón →
                  </button>
                </div>
              )}
            </div>
          )}

          {/* =============================================================== */}
          {/* TAB 2: CONFIGURAR BUZÓN EN LÍNEA (GOOGLE APPS SCRIPT) */}
          {/* =============================================================== */}
          {activeTab === 'config' && (
            <div className="space-y-5">
              <div className="bg-blue-50 border border-blue-200 rounded-2xl p-4 text-xs text-blue-950 space-y-2">
                <div className="font-black text-sm text-blue-900">
                  Configuración Única del Buzón Seguro (Google Apps Script — Gratis)
                </div>
                <ol className="list-decimal pl-5 space-y-1 leading-relaxed">
                  <li>
                    Abre{' '}
                    <a
                      href="https://script.google.com"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="underline font-bold text-blue-800"
                    >
                      script.google.com
                    </a>{' '}
                    con tu cuenta de Google y crea un <strong>Nuevo Proyecto</strong> llamado <em>Buzon Cotizaciones AED</em>.
                  </li>
                  <li>
                    Haz clic abajo en <strong>"Copiar Código Apps Script"</strong> y pégalo reemplazando todo el contenido de <code>Código.gs</code>.
                  </li>
                  <li>
                    Haz clic en el botón <strong>+</strong> (Agregar archivo) → <strong>HTML</strong>, nómbralo exactamente{' '}
                    <code>Formulario</code> y pega allí el contenido del archivo compilado{' '}
                    <code>contratacion_app/formulario-cotizacion.html</code> (esto permite que Google sirva el formulario directamente sin exponer tu app interna).
                  </li>
                  <li>
                    Haz clic en <strong>Implementar → Nueva implementación → Aplicación web</strong>, elige{' '}
                    <em>Ejecutar como: Yo</em> y <em>Quién tiene acceso: Cualquier persona</em>.
                  </li>
                  <li>
                    Copia la <strong>URL de la aplicación web</strong> (termina en <code>/exec</code>) y pégala abajo.
                  </li>
                </ol>
              </div>

              {/* Config Inputs */}
              <div className="bg-slate-50 border border-slate-200 rounded-2xl p-5 space-y-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    URL del Web App de Google Apps Script (termina en /exec) <span className="text-red-600">*</span>
                  </label>
                  <input
                    type="url"
                    value={config.scriptUrl}
                    onChange={e => setConfig(prev => ({ ...prev, scriptUrl: e.target.value }))}
                    placeholder="https://script.google.com/macros/s/AKfycb.../exec"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white text-xs font-mono focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1 flex items-center gap-1.5">
                      <KeyRound className="w-3.5 h-3.5 text-amber-600" />
                      Clave Secreta Administrativa AED (solo para AED)
                    </label>
                    <input
                      type="text"
                      value={config.adminKey}
                      onChange={e => setConfig(prev => ({ ...prev, adminKey: e.target.value }))}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white text-xs font-mono focus:outline-none focus:ring-2 focus:ring-blue-600"
                    />
                    <p className="text-[10.5px] text-slate-500 mt-1">
                      Protege la lectura de ofertas. Los contratistas nunca reciben esta clave.
                    </p>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      URL Externa del Formulario (opcional)
                    </label>
                    <input
                      type="url"
                      value={config.publicFormBaseUrl}
                      onChange={e => setConfig(prev => ({ ...prev, publicFormBaseUrl: e.target.value }))}
                      placeholder="Dejar vacío para usar la URL de Apps Script directamente"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white text-xs font-mono focus:outline-none focus:ring-2 focus:ring-blue-600"
                    />
                    <p className="text-[10.5px] text-slate-500 mt-1">
                      Solo si publicas <code>formulario-cotizacion.html</code> en un sitio público separado (Netlify/GitHub Pages aparte).
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2.5 pt-2">
                  <button
                    type="button"
                    onClick={handleSaveConfig}
                    className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#1a3560] hover:bg-[#0f2340] text-white text-xs font-black cursor-pointer"
                  >
                    <Check className="w-4 h-4" />
                    Guardar Configuración
                  </button>

                  <button
                    type="button"
                    onClick={handleTestConnection}
                    disabled={isTesting}
                    className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-black cursor-pointer"
                  >
                    {isTesting ? (
                      <div className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                    ) : (
                      <RefreshCw className="w-3.5 h-3.5" />
                    )}
                    Probar Conexión
                  </button>

                  <button
                    type="button"
                    onClick={() => handleCopy(gasCode, 'gs')}
                    className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-black cursor-pointer ml-auto"
                  >
                    {copiedKey === 'gs' ? <Check className="w-4 h-4" /> : <Code2 className="w-4 h-4" />}
                    {copiedKey === 'gs' ? '¡Código Copiado!' : 'Copiar Código Apps Script (con tu clave)'}
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
