import React, { useState, useRef } from 'react';
import {
  ProponenteData,
  ProponenteDocumento
} from '../types';
import { upsertProveedorMaestro } from '../utils/maestroProveedores';
import {
  Building2,
  User,
  Mail,
  Phone,
  FileText,
  FileSpreadsheet,
  FileUp,
  Download,
  Trash2,
  X,
  CheckCircle2,
  AlertTriangle,
  Paperclip,
  Check,
  ShieldCheck,
  Info,
  Calendar,
  HardDrive
} from 'lucide-react';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  proponente: ProponenteData | null;
  propIndex: number;
  onUpdate: (updated: ProponenteData) => void;
  onTriggerExcelImport: (propId: string) => void;
  onUploadPropuesta: (propId: string, file: File) => void;
  onRemovePropuesta: (propId: string) => void;
  onUploadDocumentoAdicional: (propId: string, file: File, tipo: string) => void;
  onRemoveDocumentoAdicional: (propId: string, docId: string) => void;
  onDownloadDocumento: (doc: ProponenteDocumento, propNombre: string) => void;
  economicSummary?: {
    totalDirecto: number;
    totalOferta: number;
    insumosCount: number;
  };
}

export const ProponenteModal: React.FC<Props> = ({
  isOpen,
  onClose,
  proponente,
  propIndex,
  onUpdate,
  onTriggerExcelImport,
  onUploadPropuesta,
  onRemovePropuesta,
  onUploadDocumentoAdicional,
  onRemoveDocumentoAdicional,
  onDownloadDocumento,
  economicSummary
}) => {
  const propuestaFileRef = useRef<HTMLInputElement | null>(null);
  const adicionalFileRef = useRef<HTMLInputElement | null>(null);
  const [selectedTipoDoc, setSelectedTipoDoc] = useState<'manual' | 'especificacion_tecnica' | 'otro'>('especificacion_tecnica');

  if (!isOpen || !proponente) return null;

  const handleFieldChange = (field: keyof ProponenteData, val: any) => {
    const nextProp: ProponenteData = {
      ...proponente,
      [field]: val
    };
    onUpdate(nextProp);
    if (nextProp.nit || nextProp.nombre) {
      upsertProveedorMaestro({
        nit: nextProp.nit,
        razonSocial: nextProp.nombre,
        representanteLegalNombre: nextProp.representanteLegalNombre || nextProp.contactoNombre,
        representanteLegalCedula: nextProp.representanteLegalCedula,
        direccion: nextProp.direccionRepresentanteLegal,
        ciudad: nextProp.ciudad,
        telefono: nextProp.telefonoRepresentanteLegal || nextProp.telefonoContacto,
        emailFirma: nextProp.emailNotificacion,
        contactoNombre: nextProp.contactoNombre,
        telefonoContacto: nextProp.telefonoContacto
      });
    }
  };

  const handlePropuestaFileSelected = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      onUploadPropuesta(proponente.id, file);
      e.target.value = '';
    }
  };

  const handleAdicionalFileSelected = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      onUploadDocumentoAdicional(proponente.id, file, selectedTipoDoc);
      e.target.value = '';
    }
  };

  const formatFileSize = (bytes?: number) => {
    if (!bytes) return '';
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  };

  const formatMoney = (val: number) => {
    return new Intl.NumberFormat('es-CO', {
      style: 'currency',
      currency: 'COP',
      maximumFractionDigits: 0
    }).format(val || 0);
  };

  const hasPropuesta = Boolean(proponente.propuestaEconomica);
  const docsAdicionales = proponente.documentosAdicionales || [];
  const insumosCount = new Set([
    ...Object.keys(proponente.cotizaciones || {}),
    ...Object.keys(proponente.cotizacionesInstalacion || {})
  ]).size;

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-900/70 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5 animate-fade-in">
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-4xl max-h-[92vh] flex flex-col overflow-hidden">
        
        {/* Top Header */}
        <div className="px-6 py-4 bg-gradient-to-r from-[#1a3560] to-[#0f2340] text-white flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-white/10 border border-white/20 flex items-center justify-center text-amber-300 font-black text-sm">
              #{propIndex + 1}
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded bg-blue-500/30 text-blue-200 border border-blue-400/30">
                  Ficha Oficial del Proponente
                </span>
                <span className="text-xs text-slate-300 font-mono">
                  {proponente.tipoContrato}
                </span>
              </div>
              <h3 className="text-base font-black text-white tracking-tight flex items-center gap-2">
                {proponente.nombre || `Proponente ${propIndex + 1}`}
              </h3>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-2 text-slate-300 hover:text-white hover:bg-white/10 rounded-xl transition-colors cursor-pointer"
            title="Cerrar ventana"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="p-6 overflow-y-auto space-y-6 text-xs text-slate-700 bg-slate-50/50">
          
          {/* Section 1: Información Legal y del Proponente */}
          <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
              <h4 className="font-black text-slate-900 text-sm flex items-center gap-2">
                <Building2 className="w-4 h-4 text-blue-700" />
                Información Legal de la Empresa / Proponente
              </h4>
              <span className="text-[11px] text-slate-400">Datos para contratación</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
              {/* Nombre de la Empresa */}
              <div className="space-y-1">
                <label className="text-[11px] font-black text-slate-600 uppercase tracking-wide block">
                  Razón Social / Nombre Proponente <span className="text-red-500">*</span>
                </label>
                <div className="relative">
                  <input
                    type="text"
                    value={proponente.nombre}
                    onChange={e => handleFieldChange('nombre', e.target.value)}
                    placeholder="Ej: Constructora & Acabados S.A.S."
                    className="w-full px-3 py-2 bg-slate-50 focus:bg-white text-slate-900 rounded-xl border border-slate-300 focus:border-blue-600 focus:ring-1 focus:ring-blue-600 text-xs font-bold transition-all"
                  />
                </div>
              </div>

              {/* NIT */}
              <div className="space-y-1">
                <label className="text-[11px] font-black text-slate-600 uppercase tracking-wide block">
                  NIT o Identificación Tributaria <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  value={proponente.nit}
                  onChange={e => handleFieldChange('nit', e.target.value)}
                  placeholder="Ej: 900.123.456-1"
                  className="w-full px-3 py-2 bg-slate-50 focus:bg-white text-slate-900 rounded-xl border border-slate-300 focus:border-blue-600 focus:ring-1 focus:ring-blue-600 text-xs font-mono font-bold transition-all"
                />
              </div>

              {/* Modalidad de Contrato */}
              <div className="space-y-1">
                <label className="text-[11px] font-black text-slate-600 uppercase tracking-wide block">
                  Tipo de Contratación
                </label>
                <select
                  value={proponente.tipoContrato}
                  onChange={e => handleFieldChange('tipoContrato', e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 focus:bg-white text-slate-900 rounded-xl border border-slate-300 focus:border-blue-600 text-xs font-bold cursor-pointer"
                >
                  <option value="TODO COSTO">TODO COSTO (Materiales + Mano de Obra)</option>
                  <option value="MANO DE OBRA">SOLO MANO DE OBRA</option>
                </select>
              </div>
            </div>
          </div>

          {/* Section 2: Contacto y Notificación Oficial para Minuta de Contrato */}
          <div className="bg-white p-5 rounded-2xl border border-blue-200 shadow-xs space-y-4 ring-1 ring-blue-500/10">
            <div className="flex items-center justify-between border-b border-blue-100 pb-2.5">
              <div className="flex items-center gap-2">
                <div className="p-1 rounded-lg bg-blue-100 text-blue-700">
                  <Mail className="w-4 h-4" />
                </div>
                <div>
                  <h4 className="font-black text-slate-900 text-sm">
                    Contacto Oficial y Correo de Notificación (Minuta de Contrato)
                  </h4>
                  <p className="text-[11px] text-slate-500">
                    Canal oficial para envío de requerimientos, aclaraciones y la minuta del contrato en caso de adjudicación.
                  </p>
                </div>
              </div>
              <span className="hidden sm:inline-block px-2 py-0.5 rounded bg-blue-50 text-blue-800 text-[10px] font-bold border border-blue-200">
                Requerido para Minuta
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
              {/* Nombre del Representante Legal */}
              <div className="space-y-1">
                <label className="text-[11px] font-black text-slate-700 uppercase tracking-wide flex items-center gap-1.5">
                  <User className="w-3.5 h-3.5 text-blue-700" />
                  Representante Legal <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  value={proponente.representanteLegalNombre || proponente.contactoNombre || ''}
                  onChange={e => handleFieldChange('representanteLegalNombre', e.target.value)}
                  placeholder="Nombre completo del Representante Legal"
                  className="w-full px-3 py-2 bg-slate-50 focus:bg-white text-slate-900 rounded-xl border border-slate-300 focus:border-blue-600 focus:ring-1 focus:ring-blue-600 text-xs font-semibold transition-all"
                />
                <span className="text-[10px] text-slate-400 block">
                  Persona facultada legalmente para suscribir el contrato.
                </span>
              </div>

              {/* Cédula de Ciudadanía del Representante Legal */}
              <div className="space-y-1">
                <label className="text-[11px] font-black text-slate-700 uppercase tracking-wide flex items-center gap-1.5">
                  <ShieldCheck className="w-3.5 h-3.5 text-blue-700" />
                  Cédula Representante Legal <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  value={proponente.representanteLegalCedula || ''}
                  onChange={e => handleFieldChange('representanteLegalCedula', e.target.value)}
                  placeholder="Ej: 1.901.234.567"
                  className="w-full px-3 py-2 bg-slate-50 focus:bg-white text-slate-900 rounded-xl border border-slate-300 focus:border-blue-600 focus:ring-1 focus:ring-blue-600 text-xs font-mono font-semibold transition-all"
                />
                <span className="text-[10px] text-slate-400 block">
                  Se traslada automáticamente a la minuta y al Maestro de Proveedores.
                </span>
              </div>

              {/* Dirección de Notificación / Domicilio */}
              <div className="space-y-1">
                <label className="text-[11px] font-black text-slate-700 uppercase tracking-wide flex items-center gap-1.5">
                  <Building2 className="w-3.5 h-3.5 text-blue-700" />
                  Dirección de Notificación / Ciudad <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  value={proponente.direccionRepresentanteLegal || proponente.ciudad || ''}
                  onChange={e => handleFieldChange('direccionRepresentanteLegal', e.target.value)}
                  placeholder="Dirección física para Cláusula 33 (Domicilio)"
                  className="w-full px-3 py-2 bg-slate-50 focus:bg-white text-slate-900 rounded-xl border border-slate-300 focus:border-blue-600 focus:ring-1 focus:ring-blue-600 text-xs font-semibold transition-all"
                />
                <span className="text-[10px] text-slate-400 block">
                  Dirección oficial de notificaciones del contratista.
                </span>
              </div>

              {/* Nombre del Contacto */}
              <div className="space-y-1">
                <label className="text-[11px] font-black text-slate-700 uppercase tracking-wide flex items-center gap-1.5">
                  <User className="w-3.5 h-3.5 text-blue-700" />
                  Nombre del Contacto Comercial
                </label>
                <input
                  type="text"
                  value={proponente.contactoNombre || ''}
                  onChange={e => handleFieldChange('contactoNombre', e.target.value)}
                  placeholder="Ej: Ing. Carlos Pérez / Rep. Comercial"
                  className="w-full px-3 py-2 bg-slate-50 focus:bg-white text-slate-900 rounded-xl border border-slate-300 focus:border-blue-600 focus:ring-1 focus:ring-blue-600 text-xs font-semibold transition-all"
                />
                <span className="text-[10px] text-slate-400 block">
                  Persona de contacto para coordinación de oferta.
                </span>
              </div>

              {/* Correo de Notificación para Minuta */}
              <div className="space-y-1">
                <label className="text-[11px] font-black text-slate-700 uppercase tracking-wide flex items-center gap-1.5">
                  <Mail className="w-3.5 h-3.5 text-blue-700" />
                  Correo de Notificación (Minuta de Contrato) <span className="text-red-500">*</span>
                </label>
                <input
                  type="email"
                  value={proponente.emailNotificacion || ''}
                  onChange={e => handleFieldChange('emailNotificacion', e.target.value)}
                  placeholder="contratacion@empresa.com / juridico@empresa.com"
                  className="w-full px-3 py-2 bg-slate-50 focus:bg-white text-slate-900 rounded-xl border border-slate-300 focus:border-blue-600 focus:ring-1 focus:ring-blue-600 text-xs font-semibold transition-all"
                />
                <span className="text-[10px] text-slate-400 block">
                  Buzón oficial donde se enviará la minuta del contrato.
                </span>
              </div>

              {/* Teléfono de Contacto (Opcional) */}
              <div className="space-y-1">
                <label className="text-[11px] font-black text-slate-700 uppercase tracking-wide flex items-center gap-1.5">
                  <Phone className="w-3.5 h-3.5 text-slate-500" />
                  Teléfono / Móvil de Contacto
                </label>
                <input
                  type="text"
                  value={proponente.telefonoContacto || ''}
                  onChange={e => handleFieldChange('telefonoContacto', e.target.value)}
                  placeholder="Ej: +57 300 123 4567"
                  className="w-full px-3 py-2 bg-slate-50 focus:bg-white text-slate-900 rounded-xl border border-slate-300 focus:border-blue-600 focus:ring-1 focus:ring-blue-600 text-xs font-semibold transition-all"
                />
                <span className="text-[10px] text-slate-400 block">
                  Línea directa para notificaciones urgentes.
                </span>
              </div>
            </div>
          </div>

          {/* Section 2.5: Forma de Pago y Condiciones Especiales de la Oferta */}
          <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
              <div className="flex items-center gap-2">
                <div className="p-1 rounded-lg bg-emerald-100 text-emerald-700">
                  <ShieldCheck className="w-4 h-4" />
                </div>
                <div>
                  <h4 className="font-black text-slate-900 text-sm">
                    Condiciones Comerciales y Forma de Pago de la Oferta
                  </h4>
                  <p className="text-[11px] text-slate-500">
                    Términos de desembolso y condiciones especiales estipuladas en la propuesta del contratista.
                  </p>
                </div>
              </div>
              <span className="text-[10px] text-slate-400 font-bold uppercase">
                Requerido para Adjudicación
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* Forma de Pago */}
              <div className="space-y-1.5">
                <label className="text-[11px] font-black text-slate-700 uppercase tracking-wide flex items-center justify-between">
                  <span>Forma de Pago Propuesta</span>
                  <span className="text-[10px] text-emerald-700 font-bold font-mono">Anticipo / Actas</span>
                </label>
                <textarea
                  rows={3}
                  value={proponente.formaPago || ''}
                  onChange={e => handleFieldChange('formaPago', e.target.value)}
                  placeholder="Ej: Anticipo 30% contra entrega de pólizas de buen manejo y cumplimiento. Saldo 60% en actas de avance quincenales/mensuales aprobadas por interventoría. Retención de garantía 10% a la liquidación final."
                  className="w-full px-3 py-2 bg-slate-50 focus:bg-white text-slate-900 rounded-xl border border-slate-300 focus:border-blue-600 focus:ring-1 focus:ring-blue-600 text-xs font-medium transition-all"
                />
                <span className="text-[10px] text-slate-400 block">
                  Se reflejará en el Cuadro Comparativo y en el Acta de Adjudicación.
                </span>
              </div>

              {/* Condiciones Especiales */}
              <div className="space-y-1.5">
                <label className="text-[11px] font-black text-slate-700 uppercase tracking-wide flex items-center justify-between">
                  <span>Condiciones Especiales de la Oferta</span>
                  <span className="text-[10px] text-purple-700 font-bold font-mono">Términos Clave</span>
                </label>
                <textarea
                  rows={3}
                  value={proponente.condicionesEspeciales || ''}
                  onChange={e => handleFieldChange('condicionesEspeciales', e.target.value)}
                  placeholder="Ej: Vigencia de la oferta: 30 días calendario. Incluye transporte, cargue y descargue en obra. Garantía de obra: 2 años. Exclusiones: acometidas provisionales y permisos especiales."
                  className="w-full px-3 py-2 bg-slate-50 focus:bg-white text-slate-900 rounded-xl border border-slate-300 focus:border-blue-600 focus:ring-1 focus:ring-blue-600 text-xs font-medium transition-all"
                />
                <span className="text-[10px] text-slate-400 block">
                  Consideraciones técnicas o comerciales particulares incluidas en la oferta.
                </span>
              </div>
            </div>
          </div>

          {/* Section 3: Documentación Obligatoria y Archivos de Oferta */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            
            {/* Box A: Propuesta Económica Formal (OBLIGATORIA) */}
            <div className={`p-5 rounded-2xl border transition-all flex flex-col justify-between ${
              hasPropuesta
                ? 'bg-emerald-50/60 border-emerald-300 ring-1 ring-emerald-500/20'
                : 'bg-amber-50/70 border-amber-300 ring-2 ring-amber-500/20'
            }`}>
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <div className={`p-2 rounded-xl ${hasPropuesta ? 'bg-emerald-600 text-white' : 'bg-amber-600 text-white'}`}>
                      <FileText className="w-5 h-5" />
                    </div>
                    <div>
                      <div className="flex items-center gap-1.5">
                        <h4 className="font-black text-slate-900 text-sm">
                          Propuesta Económica Formal
                        </h4>
                        <span className={`px-2 py-0.5 rounded text-[10px] font-black uppercase tracking-wider ${
                          hasPropuesta
                            ? 'bg-emerald-200 text-emerald-900'
                            : 'bg-red-500 text-white animate-pulse'
                        }`}>
                          OBLIGATORIO
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        Documento oficial firmado / membretado por el proponente (PDF, DOCX).
                      </p>
                    </div>
                  </div>
                </div>

                {/* Status Indicator Card */}
                {hasPropuesta ? (
                  <div className="p-3 bg-white rounded-xl border border-emerald-200 shadow-xs space-y-2">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2 min-w-0">
                        <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                        <span className="font-bold text-slate-800 truncate text-xs" title={proponente.propuestaEconomica?.nombre}>
                          {proponente.propuestaEconomica?.nombre}
                        </span>
                      </div>
                      <span className="text-[10px] text-slate-400 font-mono shrink-0 ml-2">
                        {formatFileSize(proponente.propuestaEconomica?.size)}
                      </span>
                    </div>

                    <div className="flex items-center justify-between text-[10.5px] text-slate-500 border-t border-slate-100 pt-1.5">
                      <span className="flex items-center gap-1">
                        <Calendar className="w-3 h-3 text-slate-400" />
                        {proponente.propuestaEconomica?.fecha}
                      </span>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => proponente.propuestaEconomica && onDownloadDocumento(proponente.propuestaEconomica, proponente.nombre)}
                          className="px-2 py-1 bg-emerald-100 hover:bg-emerald-200 text-emerald-900 rounded font-bold transition-colors cursor-pointer inline-flex items-center gap-1"
                          title="Descargar propuesta económica cargada"
                        >
                          <Download className="w-3 h-3" />
                          Descargar
                        </button>
                        <button
                          type="button"
                          onClick={() => onRemovePropuesta(proponente.id)}
                          className="px-2 py-1 bg-red-100 hover:bg-red-200 text-red-700 rounded font-bold transition-colors cursor-pointer inline-flex items-center gap-1"
                          title="Eliminar este archivo"
                        >
                          <Trash2 className="w-3 h-3" />
                          Eliminar
                        </button>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="p-3 bg-amber-100/70 rounded-xl border border-amber-300 text-amber-900 flex items-center gap-2 text-xs">
                    <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0" />
                    <span>
                      <strong>Requisito Pendiente:</strong> Aún no se ha adjuntado el documento oficial de propuesta económica. Es obligatorio para la minuta.
                    </span>
                  </div>
                )}
              </div>

              {/* Upload Action */}
              <div className="pt-4 mt-3 border-t border-slate-200/60 flex items-center justify-between">
                <input
                  type="file"
                  ref={propuestaFileRef}
                  onChange={handlePropuestaFileSelected}
                  accept=".pdf, .doc, .docx, .xlsx, .xls"
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => propuestaFileRef.current?.click()}
                  className={`w-full py-2.5 px-4 rounded-xl font-black text-xs transition-all flex items-center justify-center gap-2 cursor-pointer shadow-xs active:scale-95 ${
                    hasPropuesta
                      ? 'bg-white hover:bg-emerald-100 text-emerald-900 border border-emerald-300'
                      : 'bg-emerald-700 hover:bg-emerald-600 text-white shadow-emerald-800/30'
                  }`}
                >
                  <FileUp className="w-4 h-4" />
                  {hasPropuesta ? 'Reemplazar Propuesta Económica (.pdf / doc)' : 'Subir Propuesta Económica (Obligatorio)'}
                </button>
              </div>
            </div>

            {/* Box B: Documentos Adicionales (Manuales y Especificaciones Técnicas) */}
            <div className="p-5 rounded-2xl bg-white border border-slate-200 shadow-xs flex flex-col justify-between">
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <div className="p-2 rounded-xl bg-purple-100 text-purple-700">
                      <Paperclip className="w-5 h-5" />
                    </div>
                    <div>
                      <h4 className="font-black text-slate-900 text-sm">
                        Documentos Adicionales
                      </h4>
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        Manuales técnicos, fichas técnicas, catálogos o certificaciones.
                      </p>
                    </div>
                  </div>
                  <span className="px-2 py-0.5 rounded bg-purple-50 text-purple-800 text-[10px] font-black border border-purple-200">
                    {docsAdicionales.length} adjuntos
                  </span>
                </div>

                {/* Selector de Tipo de Documento Adicional */}
                <div className="flex items-center gap-2 pt-1">
                  <span className="text-[10px] font-bold text-slate-500 uppercase shrink-0">Tipo:</span>
                  <div className="flex flex-wrap gap-1.5">
                    {[
                      { id: 'especificacion_tecnica', label: 'Espec. Técnica' },
                      { id: 'manual', label: 'Manual' },
                      { id: 'otro', label: 'Otro Anexo' }
                    ].map(t => (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => setSelectedTipoDoc(t.id as any)}
                        className={`px-2 py-0.5 rounded-lg text-[10.5px] font-bold cursor-pointer transition-colors ${
                          selectedTipoDoc === t.id
                            ? 'bg-purple-700 text-white'
                            : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                        }`}
                      >
                        {t.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* List of uploaded additional documents */}
                <div className="space-y-1.5 max-h-36 overflow-y-auto pr-1">
                  {docsAdicionales.length === 0 ? (
                    <div className="p-3 bg-slate-50 rounded-xl border border-dashed border-slate-200 text-center text-slate-400 text-xs">
                      No hay manuales ni especificaciones técnicas adjuntas.
                    </div>
                  ) : (
                    docsAdicionales.map(doc => (
                      <div
                        key={doc.id}
                        className="p-2 bg-slate-50 hover:bg-purple-50/50 rounded-xl border border-slate-200 flex items-center justify-between text-xs transition-colors"
                      >
                        <div className="flex items-center gap-2 min-w-0 pr-2">
                          <Paperclip className="w-3.5 h-3.5 text-purple-600 shrink-0" />
                          <div className="truncate">
                            <span className="font-bold text-slate-800 block truncate" title={doc.nombre}>
                              {doc.nombre}
                            </span>
                            <span className="text-[10px] text-slate-400">
                              {doc.tipo === 'manual' ? 'Manual Técnico' : doc.tipo === 'especificacion_tecnica' ? 'Especificación Técnica' : 'Documento Anexo'} · {formatFileSize(doc.size)}
                            </span>
                          </div>
                        </div>

                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => onDownloadDocumento(doc, proponente.nombre)}
                            className="p-1 text-slate-600 hover:text-purple-700 rounded hover:bg-white transition-colors cursor-pointer"
                            title="Descargar documento"
                          >
                            <Download className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onRemoveDocumentoAdicional(proponente.id, doc.id)}
                            className="p-1 text-slate-400 hover:text-red-600 rounded hover:bg-white transition-colors cursor-pointer"
                            title="Eliminar documento"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>

              {/* Upload Button */}
              <div className="pt-4 mt-3 border-t border-slate-100">
                <input
                  type="file"
                  ref={adicionalFileRef}
                  onChange={handleAdicionalFileSelected}
                  accept=".pdf, .doc, .docx, .zip, .rar, .dwg, .xlsx, .xls, .png, .jpg"
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => adicionalFileRef.current?.click()}
                  className="w-full py-2.5 px-4 bg-purple-700 hover:bg-purple-600 text-white rounded-xl font-black text-xs transition-all flex items-center justify-center gap-2 cursor-pointer active:scale-95 shadow-xs shadow-purple-800/20"
                >
                  <Paperclip className="w-4 h-4" />
                  + Subir Documento Adicional (Manual / Espec. Técnica)
                </button>
              </div>
            </div>
          </div>

          {/* Section 4: Estado del Formulario Excel y Resumen Económico */}
          <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="p-2.5 rounded-xl bg-blue-100 text-blue-700">
                <FileSpreadsheet className="w-6 h-6" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h4 className="font-black text-slate-900 text-sm">
                    Formulario de Cotización Excel (.xlsx)
                  </h4>
                  <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                    insumosCount > 0
                      ? 'bg-emerald-100 text-emerald-800 border border-emerald-300'
                      : 'bg-slate-100 text-slate-600'
                  }`}>
                    {insumosCount > 0 ? `✓ ${insumosCount} Insumos Cotizados` : 'Sin Precios Cargados'}
                  </span>
                </div>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Plantilla oficial diligenciada con los valores unitarios por ítem y porcentajes de AIU.
                </p>
              </div>
            </div>

            <div className="flex items-center gap-3 shrink-0">
              <div className="text-right">
                <span className="text-[10px] font-bold text-slate-400 uppercase block">Total Oferta con AIU</span>
                <span className="text-base font-black font-mono text-[#1a3560]">
                  {formatMoney(economicSummary?.totalOferta || 0)}
                </span>
              </div>
              <button
                type="button"
                onClick={() => {
                  onTriggerExcelImport(proponente.id);
                  onClose();
                }}
                className="px-3.5 py-2 bg-blue-700 hover:bg-blue-600 text-white rounded-xl text-xs font-black transition-all flex items-center gap-1.5 cursor-pointer active:scale-95 shadow-xs shadow-blue-800/20"
                title="Cargar archivo Excel con la oferta"
              >
                <FileUp className="w-4 h-4 text-amber-300" />
                Importar Excel
              </button>
            </div>
          </div>

        </div>

        {/* Modal Footer */}
        <div className="px-6 py-4 bg-slate-100 border-t border-slate-200 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2 text-xs text-slate-500">
            <Info className="w-4 h-4 text-slate-400" />
            <span>Los cambios en los campos se guardan automáticamente.</span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-5 py-2 bg-[#1a3560] hover:bg-[#0f2340] text-white font-bold rounded-xl text-xs transition-all cursor-pointer shadow-xs active:scale-95 flex items-center gap-1.5"
            >
              <Check className="w-4 h-4 text-emerald-400" />
              Guardar y Cerrar
            </button>
          </div>
        </div>

      </div>
    </div>
  );
};
