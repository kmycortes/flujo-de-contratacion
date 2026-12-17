import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  RequerimientoRecord,
  ObraSeleccionada,
  Budget,
  ProponenteData,
  ProponenteDocumento,
  PrecioReferenciaData,
  CuadroComparativoState,
  AdjudicacionState,
  AppView
} from '../types';
import {
  extractLicitacionData,
  downloadLicitacionExcel,
  LicitacionCapitulo
} from '../utils/licitacionExport';
import { getXLSX, fmtMoney, fmtQty, parseNum } from '../utils/excelParser';
import {
  Building,
  Building2,
  Calendar,
  FileSpreadsheet,
  Plus,
  Trash2,
  Download,
  Printer,
  CheckCircle2,
  AlertTriangle,
  Award,
  ArrowUpDown,
  TrendingDown,
  TrendingUp,
  Percent,
  Calculator,
  Tag,
  Info,
  Save,
  Check,
  User,
  Mail,
  Phone,
  FileText,
  Paperclip,
  Hash,
  ShieldCheck,
  RotateCcw,
  FileUp,
  Upload,
  FileDown,
  ExternalLink,
  FolderOpen,
  Lock,
  Unlock,
  Users,
  Send,
  ShieldAlert,
  ChevronDown,
  ChevronUp,
  Pin,
  PinOff,
  PanelTop,
  Globe,
  RefreshCw
} from 'lucide-react';
import { parseCotizacionExcel } from '../utils/cotizacionParser';
import { ProponenteModal } from './ProponenteModal';
import { AdjudicacionModal } from './AdjudicacionModal';
import { AprobacionJuntaModal } from './AprobacionJuntaModal';
import { FormularioWebModal } from './FormularioWebModal';
import { WebFormSubmissionPayload } from '../types';
import {
  getWebFormConfig,
  isCloudInboxConfigured,
  fetchSubmissionsFromCloud,
  listLocalWebSubmissions,
  mapWebSubmissionToProponenteData
} from '../utils/webFormService';
import {
  WEB_FORM_BROADCAST_CHANNEL,
  WEB_FORM_LOCAL_INBOX_KEY
} from '../utils/webFormCodec';
import { DEFAULT_FIRMAS } from '../utils/adjudicacionExport';
import { detectarActividadNegociacion } from '../utils/semanasYTerminosUtils';
import {
  getJuevesSemanasDelAnio,
  getCurrentOrNextJuevesSemana,
  printCuadroComparativoPreComitePdf,
  triggerPreComiteEmail,
  calculateComparativoResumenForComite
} from '../utils/comiteUtils';

interface Props {
  activeRequerimiento: RequerimientoRecord | null;
  obra: ObraSeleccionada | null;
  budget: Budget | null;
  onNavigate: (view: AppView) => void;
  onUpdateRequerimiento?: (updatedReq: RequerimientoRecord) => void;
  navbarSlot?: React.ReactNode;
}

export const CuadroComparativoView: React.FC<Props> = ({
  activeRequerimiento,
  obra,
  budget,
  onNavigate,
  onUpdateRequerimiento,
  navbarSlot
}) => {
  // Extract items and chapters from the approved requirement
  const capitulos = useMemo<LicitacionCapitulo[]>(() => {
    if (!activeRequerimiento) return [];
    return extractLicitacionData(activeRequerimiento, budget);
  }, [activeRequerimiento, budget]);

  // Initial proponent setup: empty unless loaded from requirement or imported
  const defaultProponentes: ProponenteData[] = [
    {
      id: 'prop-1',
      nombre: '',
      nit: '',
      tipoContrato: 'TODO COSTO',
      contactoNombre: '',
      emailNotificacion: '',
      telefonoContacto: '',
      formaPago: '',
      condicionesEspeciales: '',
      propuestaEconomica: null,
      documentosAdicionales: [],
      aPct: 0,
      iPct: 0,
      uPct: 0,
      ivaUtilPct: 0.19,
      ivaPlenoPct: 0,
      cotizaciones: {}
    },
    {
      id: 'prop-2',
      nombre: '',
      nit: '',
      tipoContrato: 'TODO COSTO',
      contactoNombre: '',
      emailNotificacion: '',
      telefonoContacto: '',
      formaPago: '',
      condicionesEspeciales: '',
      propuestaEconomica: null,
      documentosAdicionales: [],
      aPct: 0,
      iPct: 0,
      uPct: 0,
      ivaUtilPct: 0.19,
      ivaPlenoPct: 0,
      cotizaciones: {}
    },
    {
      id: 'prop-3',
      nombre: '',
      nit: '',
      tipoContrato: 'TODO COSTO',
      contactoNombre: '',
      emailNotificacion: '',
      telefonoContacto: '',
      formaPago: '',
      condicionesEspeciales: '',
      propuestaEconomica: null,
      documentosAdicionales: [],
      aPct: 0,
      iPct: 0,
      uPct: 0,
      ivaUtilPct: 0.19,
      ivaPlenoPct: 0,
      cotizaciones: {}
    }
  ];

  const [proponentes, setProponentes] = useState<ProponenteData[]>(() => {
    if (activeRequerimiento?.cuadroComparativo?.proponentes && activeRequerimiento.cuadroComparativo.proponentes.length >= 2) {
      return activeRequerimiento.cuadroComparativo.proponentes.map(p => ({
        ...p,
        contactoNombre: p.contactoNombre || '',
        emailNotificacion: p.emailNotificacion || '',
        telefonoContacto: p.telefonoContacto || '',
        formaPago: p.formaPago || '',
        condicionesEspeciales: p.condicionesEspeciales || '',
        propuestaEconomica: p.propuestaEconomica || null,
        documentosAdicionales: p.documentosAdicionales || []
      }));
    }
    return defaultProponentes;
  });

  const [adjudicacionState, setAdjudicacionState] = useState<AdjudicacionState | null>(() => {
    return activeRequerimiento?.cuadroComparativo?.adjudicacion || null;
  });
  const [precioReferencia, setPrecioReferencia] = useState<PrecioReferenciaData>(() => {
    return (
      activeRequerimiento?.cuadroComparativo?.precioReferencia || {
        contratoReferencia: '',
        frenteTrabajoReferencia: '',
        precios: {}
      }
    );
  });
  const [isAdjudicacionModalOpen, setIsAdjudicacionModalOpen] = useState(false);
  const [isJuntaModalOpen, setIsJuntaModalOpen] = useState(false);
  const [isFormularioWebModalOpen, setIsFormularioWebModalOpen] = useState(false);
  const [isSyncingWebQuotes, setIsSyncingWebQuotes] = useState(false);
  const { actividad: detectedActividadAJ, requiereAprobacionJunta } = detectarActividadNegociacion(activeRequerimiento);

  const [saveSuccessNotification, setSaveSuccessNotification] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [isImporting, setIsImporting] = useState(false);
  const [isDownloadingTemplate, setIsDownloadingTemplate] = useState(false);
  const [targetPropForImport, setTargetPropForImport] = useState<string | null>(null);
  const [targetPropForPropuesta, setTargetPropForPropuesta] = useState<string | null>(null);
  const [targetPropForAdicional, setTargetPropForAdicional] = useState<string | null>(null);
  const [selectedPropForModal, setSelectedPropForModal] = useState<string | null>(null);
  const [showExpedienteAislado, setShowExpedienteAislado] = useState(false);
  const [showAnalisisDiferenciador, setShowAnalisisDiferenciador] = useState(false);

  // Auto-ocultamiento de la barra de navegación y las 2 tiras superiores para dar protagonismo al Cuadro Comparativo
  const [isTopChromeOpen, setIsTopChromeOpen] = useState(false);
  const [isTopChromePinned, setIsTopChromePinned] = useState(false);
  const topChromeRef = useRef<HTMLDivElement | null>(null);
  const hideChromeTimeoutRef = useRef<number | null>(null);

  const showTopChrome = () => {
    if (hideChromeTimeoutRef.current !== null) {
      window.clearTimeout(hideChromeTimeoutRef.current);
      hideChromeTimeoutRef.current = null;
    }
    setIsTopChromeOpen(true);
  };

  const scheduleHideTopChrome = () => {
    if (isTopChromePinned) return;
    if (hideChromeTimeoutRef.current !== null) {
      window.clearTimeout(hideChromeTimeoutRef.current);
    }
    hideChromeTimeoutRef.current = window.setTimeout(() => {
      const activeEl = document.activeElement;
      if (
        activeEl &&
        topChromeRef.current &&
        topChromeRef.current.contains(activeEl) &&
        (activeEl.tagName === 'SELECT' || activeEl.tagName === 'INPUT' || activeEl.tagName === 'TEXTAREA')
      ) {
        return;
      }
      setIsTopChromeOpen(false);
    }, 320);
  };

  // Auto-ocultamiento de la línea de información del contratista (Row 1 de la tabla) para enfocarse en los valores cotizados
  const [isContractorRowOpen, setIsContractorRowOpen] = useState(false);
  const [isContractorRowPinned, setIsContractorRowPinned] = useState(false);
  const contractorRowRef = useRef<HTMLTableRowElement | null>(null);
  const hideContractorRowTimeoutRef = useRef<number | null>(null);

  const showContractorRow = () => {
    if (hideContractorRowTimeoutRef.current !== null) {
      window.clearTimeout(hideContractorRowTimeoutRef.current);
      hideContractorRowTimeoutRef.current = null;
    }
    setIsContractorRowOpen(true);
  };

  const scheduleHideContractorRow = () => {
    if (isContractorRowPinned) return;
    if (hideContractorRowTimeoutRef.current !== null) {
      window.clearTimeout(hideContractorRowTimeoutRef.current);
    }
    hideContractorRowTimeoutRef.current = window.setTimeout(() => {
      const activeEl = document.activeElement;
      if (
        activeEl &&
        contractorRowRef.current &&
        contractorRowRef.current.contains(activeEl) &&
        (activeEl.tagName === 'SELECT' || activeEl.tagName === 'INPUT' || activeEl.tagName === 'TEXTAREA')
      ) {
        return;
      }
      setIsContractorRowOpen(false);
    }, 300);
  };

  const isContractorRowVisible = isContractorRowPinned || isContractorRowOpen;

  useEffect(() => {
    return () => {
      if (hideChromeTimeoutRef.current !== null) {
        window.clearTimeout(hideChromeTimeoutRef.current);
      }
      if (hideContractorRowTimeoutRef.current !== null) {
        window.clearTimeout(hideContractorRowTimeoutRef.current);
      }
    };
  }, []);

  const fmtSignedMoney = (n: number | undefined | null): string => {
    const num = Math.round((Number(n) || 0) * 100) / 100;
    if (num < 0) {
      return '-$' + Math.abs(num).toLocaleString('es-CO', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2
      });
    }
    return fmtMoney(num);
  };

  const [importNotification, setImportNotification] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const propuestaFileInputRef = useRef<HTMLInputElement | null>(null);
  const adicionalFileInputRef = useRef<HTMLInputElement | null>(null);

  // In-memory cache for actual uploaded File objects for instant faithful download during session
  const sessionFilesMap = useRef<Map<string, File>>(new Map());

  const formatFileSize = (bytes?: number) => {
    if (!bytes) return '';
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  };

  const handleDownloadBlankTemplate = async () => {
    try {
      setIsDownloadingTemplate(true);
      await downloadLicitacionExcel(activeRequerimiento, obra, budget);
    } catch (e: any) {
      alert('Error descargando plantilla: ' + (e?.message || 'Error desconocido'));
    } finally {
      setIsDownloadingTemplate(false);
    }
  };

  const handleTriggerImport = (propId?: string) => {
    if (activeRequerimiento?.cuadroComparativo?.comiteAsignacion?.bloqueadoStandBy) {
      alert('Este cuadro comparativo se encuentra en STAND BY asignado al Comité de Contratación. No se puede editar a menos que en el Comité sea marcado como No Adjudicado.');
      return;
    }
    setTargetPropForImport(propId || null);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
      fileInputRef.current.click();
    }
  };

  // Upload handler for Propuesta Económica (Obligatorio)
  const handleTriggerUploadPropuesta = (propId: string) => {
    setTargetPropForPropuesta(propId);
    if (propuestaFileInputRef.current) {
      propuestaFileInputRef.current.value = '';
      propuestaFileInputRef.current.click();
    }
  };

  const handlePropuestaFileSelected = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !targetPropForPropuesta) return;
    handleUploadPropuesta(targetPropForPropuesta, file);
    setTargetPropForPropuesta(null);
  };

  const handleUploadPropuesta = async (propId: string, file: File) => {
    if (activeRequerimiento?.cuadroComparativo?.comiteAsignacion?.bloqueadoStandBy) {
      alert('Este cuadro comparativo se encuentra en STAND BY asignado al Comité de Contratación. No se puede editar a menos que en el Comité sea marcado como No Adjudicado.');
      return;
    }

    const docId = `doc-pe-${Date.now()}`;
    sessionFilesMap.current.set(docId, file);

    const doc: ProponenteDocumento = {
      id: docId,
      nombre: file.name,
      fecha: new Date().toLocaleDateString('es-CO') + ' ' + new Date().toLocaleTimeString('es-CO', { hour: '2-digit', minute: '2-digit' }),
      size: file.size,
      tipo: 'propuesta_economica'
    };

    if (file.size <= 2.5 * 1024 * 1024) {
      try {
        doc.dataUrl = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result || ''));
          reader.onerror = reject;
          reader.readAsDataURL(file);
        });
      } catch {
        // Ignore dataUrl read error
      }
    }

    const isExcelFile = /\.(xlsx|xls)$/i.test(file.name);
    let parsed: Awaited<ReturnType<typeof parseCotizacionExcel>> | null = null;
    if (isExcelFile) {
      try {
        setIsImporting(true);
        parsed = await parseCotizacionExcel(file, capitulos);
      } catch (err) {
        console.warn('No se pudo extraer tabla de cotización desde el archivo de propuesta:', err);
      } finally {
        setIsImporting(false);
      }
    }

    const updated = proponentes.map(p => {
      if (p.id !== propId) return p;
      if (!parsed) {
        return { ...p, propuestaEconomica: doc };
      }
      return {
        ...p,
        propuestaEconomica: doc,
        nombre: parsed.nombre || p.nombre,
        nit: parsed.nit || p.nit,
        tipoContrato: (parsed.tipoContrato as any) || p.tipoContrato,
        contactoNombre: parsed.contactoNombre || p.contactoNombre || '',
        telefonoContacto: parsed.telefonoContacto || p.telefonoContacto || '',
        emailNotificacion: parsed.emailNotificacion || p.emailNotificacion || '',
        representanteLegalNombre: parsed.representanteLegalNombre || p.representanteLegalNombre || '',
        representanteLegalCedula: parsed.representanteLegalCedula || p.representanteLegalCedula || '',
        direccionRepresentanteLegal: parsed.direccionRepresentanteLegal || p.direccionRepresentanteLegal || '',
        telefonoRepresentanteLegal: parsed.telefonoRepresentanteLegal || p.telefonoRepresentanteLegal || '',
        ciudad: parsed.ciudad || p.ciudad || '',
        vigenciaOferta: parsed.vigenciaOferta || p.vigenciaOferta || '',
        tiempoEntrega: parsed.tiempoEntrega || p.tiempoEntrega || '',
        mantenimiento: parsed.mantenimiento || p.mantenimiento || '',
        garantia: parsed.garantia || p.garantia || '',
        descargueMaterial: parsed.descargueMaterial || p.descargueMaterial || '',
        formaPago: parsed.formaPago || p.formaPago || '',
        tieneCanjeEnCurso: parsed.tieneCanjeEnCurso || p.tieneCanjeEnCurso || '',
        comprometeVincularCanje: parsed.comprometeVincularCanje || p.comprometeVincularCanje || '',
        observacionesOferta: parsed.observacionesOferta || p.observacionesOferta || p.condicionesEspeciales || '',
        condicionesEspeciales: parsed.observacionesOferta || p.condicionesEspeciales || '',
        aPct: parsed.aPct !== undefined ? parsed.aPct : p.aPct,
        iPct: parsed.iPct !== undefined ? parsed.iPct : p.iPct,
        uPct: parsed.uPct !== undefined ? parsed.uPct : p.uPct,
        ivaUtilPct: parsed.ivaUtilPct !== undefined ? parsed.ivaUtilPct : p.ivaUtilPct,
        ivaPlenoPct: parsed.ivaPlenoPct !== undefined ? parsed.ivaPlenoPct : p.ivaPlenoPct,
        ivaSumPct: parsed.ivaSumPct !== undefined ? parsed.ivaSumPct : (p.ivaSumPct ?? 0.19),
        cotizaciones: {
          ...p.cotizaciones,
          ...parsed.cotizaciones
        },
        cotizacionesInstalacion: {
          ...(p.cotizacionesInstalacion || {}),
          ...(parsed.cotizacionesInstalacion || {})
        }
      };
    });

    setProponentes(updated);
    persistChanges(updated);

    const updatedProp = updated.find(p => p.id === propId);
    setImportNotification({
      type: 'success',
      message: parsed
        ? `¡Propuesta de "${updatedProp?.nombre || 'Proponente'}" cargada e importada! Se leyeron ${parsed.insumosLoadedCount} insumos cotizados, datos del contratista, AIU y condiciones comerciales.`
        : `¡Propuesta Económica (Obligatoria) de "${updatedProp?.nombre || 'Proponente'}" cargada exitosamente!`
    });
    setTimeout(() => setImportNotification(null), 6000);
  };

  const handleRemovePropuesta = (propId: string) => {
    const prop = proponentes.find(p => p.id === propId);
    if (confirm(`¿Deseas eliminar la propuesta económica cargada para ${prop?.nombre || 'este proponente'}?`)) {
      const updated = proponentes.map(p => {
        if (p.id !== propId) return p;
        return { ...p, propuestaEconomica: null };
      });
      setProponentes(updated);
      persistChanges(updated);
    }
  };

  // Upload handler for Documentos Adicionales (Manuales / Espec. Técnicas)
  const handleTriggerUploadAdicional = (propId: string) => {
    setTargetPropForAdicional(propId);
    if (adicionalFileInputRef.current) {
      adicionalFileInputRef.current.value = '';
      adicionalFileInputRef.current.click();
    }
  };

  const handleAdicionalFileSelected = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !targetPropForAdicional) return;
    handleUploadDocumentoAdicional(targetPropForAdicional, file, 'especificacion_tecnica');
    setTargetPropForAdicional(null);
  };

  const handleUploadDocumentoAdicional = (propId: string, file: File, tipo: string = 'especificacion_tecnica') => {
    const docId = `doc-ad-${Date.now()}-${Math.random().toString(36).substr(2, 4)}`;
    sessionFilesMap.current.set(docId, file);

    const doc: ProponenteDocumento = {
      id: docId,
      nombre: file.name,
      fecha: new Date().toLocaleDateString('es-CO') + ' ' + new Date().toLocaleTimeString('es-CO', { hour: '2-digit', minute: '2-digit' }),
      size: file.size,
      tipo: tipo as any
    };

    const updated = proponentes.map(p => {
      if (p.id !== propId) return p;
      return {
        ...p,
        documentosAdicionales: [...(p.documentosAdicionales || []), doc]
      };
    });

    setProponentes(updated);
    persistChanges(updated);

    const prop = proponentes.find(p => p.id === propId);
    setImportNotification({
      type: 'success',
      message: `¡Documento adicional "${file.name}" adjuntado a "${prop?.nombre || 'Proponente'}"!`
    });
    setTimeout(() => setImportNotification(null), 5000);
  };

  const handleRemoveDocumentoAdicional = (propId: string, docId: string) => {
    const updated = proponentes.map(p => {
      if (p.id !== propId) return p;
      return {
        ...p,
        documentosAdicionales: (p.documentosAdicionales || []).filter(d => d.id !== docId)
      };
    });
    setProponentes(updated);
    persistChanges(updated);
  };

  const handleDownloadDocumento = (doc: ProponenteDocumento, propNombre: string) => {
    const cachedFile = sessionFilesMap.current.get(doc.id);
    if (cachedFile) {
      const url = URL.createObjectURL(cachedFile);
      const a = document.createElement('a');
      a.href = url;
      a.download = cachedFile.name;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      return;
    }

    if (doc.dataUrl) {
      const a = document.createElement('a');
      a.href = doc.dataUrl;
      a.download = doc.nombre;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      return;
    }

    const content = `DOCUMENTO DE LICITACIÓN - AED CONSTRUCTORES\nProponente: ${propNombre}\nArchivo: ${doc.nombre}\nTipo: ${doc.tipo || 'Documento Adjunto'}\nFecha de Registro: ${doc.fecha}\nTamaño Registrado: ${doc.size ? (doc.size / 1024).toFixed(1) + ' KB' : 'N/A'}\nEstado: Documento validado en Cuadro Comparativo de Ofertas.`;
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = doc.nombre.endsWith('.txt') || doc.nombre.endsWith('.pdf') ? doc.nombre : `${doc.nombre}.txt`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleUpdateProponenteComplete = (updatedProp: ProponenteData) => {
    const updated = proponentes.map(p => (p.id === updatedProp.id ? updatedProp : p));
    setProponentes(updated);
    persistChanges(updated);
  };

  const handleFileImportChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    try {
      setIsImporting(true);
      const parsed = await parseCotizacionExcel(file, capitulos);

      let updated = [...proponentes];
      let targetIndex = -1;

      if (targetPropForImport) {
        targetIndex = updated.findIndex(p => p.id === targetPropForImport);
      }

      // If no specific target selected, look for first proponent with empty cotizaciones
      if (targetIndex === -1) {
        targetIndex = updated.findIndex(p => Object.keys(p.cotizaciones).length === 0);
      }

      const docId = `doc-pe-${Date.now()}`;
      sessionFilesMap.current.set(docId, file);
      const importedDoc: ProponenteDocumento = {
        id: docId,
        nombre: file.name,
        fecha: new Date().toLocaleDateString('es-CO') + ' ' + new Date().toLocaleTimeString('es-CO', { hour: '2-digit', minute: '2-digit' }),
        size: file.size,
        tipo: 'propuesta_economica'
      };
      if (file.size <= 2.5 * 1024 * 1024) {
        try {
          importedDoc.dataUrl = await new Promise<string>((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => resolve(String(reader.result || ''));
            reader.onerror = reject;
            reader.readAsDataURL(file);
          });
        } catch {
          // Ignore dataUrl read error
        }
      }

      // If all are filled, add a new proponent
      if (targetIndex === -1) {
        const newProp: ProponenteData = {
          id: `prop-${Date.now()}`,
          nombre: parsed.nombre || `Proponente ${updated.length + 1}`,
          nit: parsed.nit || '',
          tipoContrato: (parsed.tipoContrato as any) || 'TODO COSTO',
          contactoNombre: parsed.contactoNombre || '',
          emailNotificacion: parsed.emailNotificacion || '',
          telefonoContacto: parsed.telefonoContacto || '',
          representanteLegalNombre: parsed.representanteLegalNombre || '',
          representanteLegalCedula: parsed.representanteLegalCedula || '',
          direccionRepresentanteLegal: parsed.direccionRepresentanteLegal || '',
          telefonoRepresentanteLegal: parsed.telefonoRepresentanteLegal || '',
          ciudad: parsed.ciudad || '',
          vigenciaOferta: parsed.vigenciaOferta || '',
          tiempoEntrega: parsed.tiempoEntrega || '',
          mantenimiento: parsed.mantenimiento || '',
          garantia: parsed.garantia || '',
          descargueMaterial: parsed.descargueMaterial || '',
          formaPago: parsed.formaPago || '',
          tieneCanjeEnCurso: parsed.tieneCanjeEnCurso || '',
          comprometeVincularCanje: parsed.comprometeVincularCanje || '',
          observacionesOferta: parsed.observacionesOferta || '',
          condicionesEspeciales: parsed.observacionesOferta || '',
          propuestaEconomica: importedDoc,
          documentosAdicionales: [],
          aPct: parsed.aPct,
          iPct: parsed.iPct,
          uPct: parsed.uPct,
          ivaUtilPct: parsed.ivaUtilPct,
          ivaPlenoPct: parsed.ivaPlenoPct,
          ivaSumPct: parsed.ivaSumPct ?? 0.19,
          cotizaciones: parsed.cotizaciones,
          cotizacionesInstalacion: parsed.cotizacionesInstalacion || {}
        };
        updated.push(newProp);
        targetIndex = updated.length - 1;
      } else {
        const existing = updated[targetIndex];
        updated[targetIndex] = {
          ...existing,
          propuestaEconomica: existing.propuestaEconomica || importedDoc,
          nombre: parsed.nombre || existing.nombre,
          nit: parsed.nit || existing.nit,
          tipoContrato: (parsed.tipoContrato as any) || existing.tipoContrato,
          contactoNombre: parsed.contactoNombre || existing.contactoNombre || '',
          telefonoContacto: parsed.telefonoContacto || existing.telefonoContacto || '',
          emailNotificacion: parsed.emailNotificacion || existing.emailNotificacion || '',
          representanteLegalNombre: parsed.representanteLegalNombre || existing.representanteLegalNombre || '',
          representanteLegalCedula: parsed.representanteLegalCedula || existing.representanteLegalCedula || '',
          direccionRepresentanteLegal: parsed.direccionRepresentanteLegal || existing.direccionRepresentanteLegal || '',
          telefonoRepresentanteLegal: parsed.telefonoRepresentanteLegal || existing.telefonoRepresentanteLegal || '',
          ciudad: parsed.ciudad || existing.ciudad || '',
          vigenciaOferta: parsed.vigenciaOferta || existing.vigenciaOferta || '',
          tiempoEntrega: parsed.tiempoEntrega || existing.tiempoEntrega || '',
          mantenimiento: parsed.mantenimiento || existing.mantenimiento || '',
          garantia: parsed.garantia || existing.garantia || '',
          descargueMaterial: parsed.descargueMaterial || existing.descargueMaterial || '',
          formaPago: parsed.formaPago || existing.formaPago || '',
          tieneCanjeEnCurso: parsed.tieneCanjeEnCurso || existing.tieneCanjeEnCurso || '',
          comprometeVincularCanje: parsed.comprometeVincularCanje || existing.comprometeVincularCanje || '',
          observacionesOferta: parsed.observacionesOferta || existing.observacionesOferta || existing.condicionesEspeciales || '',
          condicionesEspeciales: parsed.observacionesOferta || existing.condicionesEspeciales || '',
          aPct: parsed.aPct !== undefined ? parsed.aPct : existing.aPct,
          iPct: parsed.iPct !== undefined ? parsed.iPct : existing.iPct,
          uPct: parsed.uPct !== undefined ? parsed.uPct : existing.uPct,
          ivaUtilPct: parsed.ivaUtilPct !== undefined ? parsed.ivaUtilPct : existing.ivaUtilPct,
          ivaPlenoPct: parsed.ivaPlenoPct !== undefined ? parsed.ivaPlenoPct : existing.ivaPlenoPct,
          ivaSumPct: parsed.ivaSumPct !== undefined ? parsed.ivaSumPct : (existing.ivaSumPct ?? 0.19),
          cotizaciones: {
            ...existing.cotizaciones,
            ...parsed.cotizaciones
          },
          cotizacionesInstalacion: {
            ...(existing.cotizacionesInstalacion || {}),
            ...(parsed.cotizacionesInstalacion || {})
          }
        };
      }

      setProponentes(updated);
      persistChanges(updated);

      const targetName = updated[targetIndex]?.nombre || 'Contratista';
      setImportNotification({
        type: 'success',
        message: `¡Oferta de "${targetName}" importada exitosamente! Se cargaron ${parsed.insumosLoadedCount} insumos cotizados y factores de AIU.`
      });
      setTimeout(() => setImportNotification(null), 6000);
    } catch (err: any) {
      setImportNotification({
        type: 'error',
        message: `Error al importar: ${err?.message || 'Archivo incompatible'}`
      });
      setTimeout(() => setImportNotification(null), 7000);
    } finally {
      setIsImporting(false);
      setTargetPropForImport(null);
    }
  };

  // Sync state if active requirement changes
  useEffect(() => {
    if (activeRequerimiento?.cuadroComparativo?.proponentes && activeRequerimiento.cuadroComparativo.proponentes.length >= 2) {
      setProponentes(activeRequerimiento.cuadroComparativo.proponentes);
    }
    if (activeRequerimiento?.cuadroComparativo?.adjudicacion) {
      setAdjudicacionState(activeRequerimiento.cuadroComparativo.adjudicacion);
    }
    setPrecioReferencia(
      activeRequerimiento?.cuadroComparativo?.precioReferencia || {
        contratoReferencia: '',
        frenteTrabajoReferencia: '',
        precios: {}
      }
    );
  }, [activeRequerimiento?.id]);

  const comiteAsignacion = activeRequerimiento?.cuadroComparativo?.comiteAsignacion;
  const isLockedByStandBy = Boolean(comiteAsignacion?.bloqueadoStandBy);
  const semanasJueves2026 = useMemo(() => getJuevesSemanasDelAnio(2026), []);
  const [selectedSemanaComiteKey, setSelectedSemanaComiteKey] = useState<string>(() => {
    return (
      activeRequerimiento?.cuadroComparativo?.comiteAsignacion?.semanaKey ||
      getCurrentOrNextJuevesSemana(2026).semanaKey
    );
  });

  useEffect(() => {
    if (activeRequerimiento?.cuadroComparativo?.comiteAsignacion?.semanaKey) {
      setSelectedSemanaComiteKey(activeRequerimiento.cuadroComparativo.comiteAsignacion.semanaKey);
    }
  }, [activeRequerimiento?.id, activeRequerimiento?.cuadroComparativo?.comiteAsignacion?.semanaKey]);

  // Auto-save changes back to activeRequerimiento
  const persistChanges = (
    updatedProps: ProponenteData[],
    updatedAdj?: AdjudicacionState | null,
    updatedRef?: PrecioReferenciaData
  ) => {
    if (!activeRequerimiento || !onUpdateRequerimiento) return;
    const currentAdj = updatedAdj !== undefined ? updatedAdj : adjudicacionState;
    const currentRef = updatedRef !== undefined ? updatedRef : precioReferencia;
    const updatedState: CuadroComparativoState = {
      ...activeRequerimiento.cuadroComparativo,
      proponentes: updatedProps,
      precioReferencia: currentRef,
      fecha: new Date().toISOString(),
      modalidad: 'UNITARIO/COP',
      adjudicacion: currentAdj || undefined
    };
    onUpdateRequerimiento({
      ...activeRequerimiento,
      cuadroComparativo: updatedState,
      fechaActualizacion: new Date().toISOString()
    });
  };

  // -------------------------------------------------------------
  // AUTO-INGESTION OF ONLINE WEB FORM SUBMISSIONS INTO COMPARATIVO
  // -------------------------------------------------------------
  const proponentesRef = useRef<ProponenteData[]>(proponentes);
  proponentesRef.current = proponentes;
  const persistChangesRef = useRef(persistChanges);
  persistChangesRef.current = persistChanges;
  const processedWebSubIdsRef = useRef<Set<string>>(new Set());

  // Keep processed set synced with already loaded proponents
  useEffect(() => {
    proponentes.forEach(p => {
      if (p.webSubmissionId) processedWebSubIdsRef.current.add(p.webSubmissionId);
    });
  }, [proponentes]);

  const ingestWebSubmissions = (submissions: WebFormSubmissionPayload[]): number => {
    if (!activeRequerimiento || isLockedByStandBy || !submissions.length) return 0;

    const existingProps = [...proponentesRef.current];
    const existingIds = new Set<string>([
      ...processedWebSubIdsRef.current,
      ...existingProps.map(p => p.webSubmissionId).filter((x): x is string => Boolean(x))
    ]);

    const newSubs = submissions.filter(s => s && s.submissionId && !existingIds.has(s.submissionId));
    if (newSubs.length === 0) return 0;

    const addedNames: string[] = [];
    let updated = [...existingProps];

    newSubs.forEach(sub => {
      const { proponente: mappedProp } = mapWebSubmissionToProponenteData(sub, capitulos);
      processedWebSubIdsRef.current.add(sub.submissionId);

      // Find first completely empty default slot (no name and no quotes)
      const emptyIdx = updated.findIndex(
        p =>
          !p.nombre.trim() &&
          Object.keys(p.cotizaciones || {}).length === 0 &&
          Object.keys(p.cotizacionesInstalacion || {}).length === 0
      );

      if (emptyIdx !== -1) {
        updated[emptyIdx] = {
          ...mappedProp,
          id: updated[emptyIdx].id
        };
      } else {
        updated.push(mappedProp);
      }
      addedNames.push(mappedProp.nombre);
    });

    proponentesRef.current = updated;
    setProponentes(updated);
    persistChangesRef.current(updated);

    setImportNotification({
      type: 'success',
      message:
        addedNames.length === 1
          ? `🌐 Nueva oferta recibida por Formulario Web: "${addedNames[0]}" — cargada automáticamente al Cuadro Comparativo.`
          : `🌐 Se cargaron automáticamente ${addedNames.length} nuevas ofertas recibidas por Formulario Web (${addedNames.join(', ')}).`
    });
    setTimeout(() => setImportNotification(null), 8000);
    return addedNames.length;
  };

  const syncWebSubmissionsNow = async (silent: boolean = false): Promise<number> => {
    if (!activeRequerimiento) return 0;
    if (!silent) setIsSyncingWebQuotes(true);
    try {
      const token = activeRequerimiento.formularioWeb?.token;
      const localSubs = listLocalWebSubmissions(activeRequerimiento.id, token);
      let cloudSubs: WebFormSubmissionPayload[] = [];
      const cfg = getWebFormConfig();
      if (isCloudInboxConfigured(cfg)) {
        cloudSubs = await fetchSubmissionsFromCloud(cfg, activeRequerimiento.id, token);
      }
      const combined = [...cloudSubs, ...localSubs];
      return ingestWebSubmissions(combined);
    } finally {
      if (!silent) setIsSyncingWebQuotes(false);
    }
  };

  // Auto-sync on mount, every 20s (when Cloud Inbox configured), and instantaneously via BroadcastChannel / storage
  useEffect(() => {
    if (!activeRequerimiento?.id) return;

    // Initial check (local + cloud)
    syncWebSubmissionsNow(true).catch(() => {});

    // Listen for instant local preview submissions from another tab
    let channel: BroadcastChannel | null = null;
    try {
      if (typeof BroadcastChannel !== 'undefined') {
        channel = new BroadcastChannel(WEB_FORM_BROADCAST_CHANNEL);
        channel.onmessage = ev => {
          const sub = ev?.data?.submission as WebFormSubmissionPayload | undefined;
          if (!sub) return;
          const matchesReq =
            sub.reqId === activeRequerimiento.id ||
            (activeRequerimiento.formularioWeb?.token &&
              sub.token === activeRequerimiento.formularioWeb.token);
          if (matchesReq) {
            ingestWebSubmissions([sub]);
          }
        };
      }
    } catch {
      // ignore
    }

    const onStorage = (ev: StorageEvent) => {
      if (ev.key === WEB_FORM_LOCAL_INBOX_KEY) {
        const localSubs = listLocalWebSubmissions(
          activeRequerimiento.id,
          activeRequerimiento.formularioWeb?.token
        );
        ingestWebSubmissions(localSubs);
      }
    };
    window.addEventListener('storage', onStorage);

    // Periodic cloud sync every 20 seconds when Cloud Inbox is configured
    const intervalId = window.setInterval(() => {
      const cfg = getWebFormConfig();
      if (isCloudInboxConfigured(cfg)) {
        syncWebSubmissionsNow(true).catch(() => {});
      }
    }, 20000);

    return () => {
      window.clearInterval(intervalId);
      window.removeEventListener('storage', onStorage);
      if (channel) channel.close();
    };
  }, [activeRequerimiento?.id, activeRequerimiento?.formularioWeb?.token, capitulos.length]);

  const handleUpdatePrecioReferenciaMeta = (
    field: 'contratoReferencia' | 'frenteTrabajoReferencia',
    value: string
  ) => {
    if (isLockedByStandBy) {
      alert('Este cuadro comparativo se encuentra en STAND BY asignado al Comité de Contratación. No se puede editar a menos que en el Comité sea marcado como No Adjudicado.');
      return;
    }
    const updatedRef: PrecioReferenciaData = {
      ...precioReferencia,
      [field]: value
    };
    setPrecioReferencia(updatedRef);
    persistChanges(proponentes, undefined, updatedRef);
  };

  const handleUpdatePrecioReferenciaUnit = (insumoKey: string, valStr: string) => {
    if (isLockedByStandBy) {
      alert('Este cuadro comparativo se encuentra en STAND BY asignado al Comité de Contratación. No se puede editar a menos que en el Comité sea marcado como No Adjudicado.');
      return;
    }
    const numVal = valStr === '' ? 0 : parseNum(valStr);
    const nextPrecios = { ...(precioReferencia.precios || {}) };
    if (valStr === '' || numVal === 0) {
      delete nextPrecios[insumoKey];
    } else {
      nextPrecios[insumoKey] = numVal;
    }
    const updatedRef: PrecioReferenciaData = {
      ...precioReferencia,
      precios: nextPrecios
    };
    setPrecioReferencia(updatedRef);
    persistChanges(proponentes, undefined, updatedRef);
  };

  // Asignar con 1 clic el cuadro comparativo a la semana del comité (jueves), bloquear en Stand By y enviar notificación + PDF
  const handleAsignarAComiteSemana = () => {
    if (!activeRequerimiento || !onUpdateRequerimiento) return;
    const semObj = semanasJueves2026.find(s => s.semanaKey === selectedSemanaComiteKey) || semanasJueves2026[0];
    const nowStr = new Date().toLocaleDateString('es-CO') + ' ' + new Date().toLocaleTimeString('es-CO', { hour: '2-digit', minute: '2-digit' });
    const calc = calculateComparativoResumenForComite(activeRequerimiento, budget);

    const nuevaAsignacion = {
      semanaKey: semObj.semanaKey,
      anio: semObj.anio,
      semanaNumero: semObj.semanaNumero,
      fechaJueves: semObj.fechaJueves,
      fechaJuevesTexto: semObj.fechaJuevesTexto,
      estado: 'stand_by' as const,
      bloqueadoStandBy: true,
      fechaAsignacion: nowStr,
      asignadoPor: 'Mayra Marmolejo (mmarmolejo@aed.com.co)',
      notificadoPreComite: true,
      fechaNotificacionPreComite: nowStr,
      observacionesPrevias: activeRequerimiento.cuadroComparativo?.comiteAsignacion?.observacionesPrevias || [],
      decisionComite: 'pendiente' as const,
      presupuestoBase: calc.presupuestoTotal
    };

    const updatedReq: RequerimientoRecord = {
      ...activeRequerimiento,
      cuadroComparativo: {
        ...activeRequerimiento.cuadroComparativo,
        proponentes,
        precioReferencia,
        fecha: new Date().toISOString(),
        modalidad: 'UNITARIO/COP',
        adjudicacion: adjudicacionState || undefined,
        comiteAsignacion: nuevaAsignacion
      },
      fechaActualizacion: new Date().toISOString()
    };

    onUpdateRequerimiento(updatedReq);
    const emailRes = triggerPreComiteEmail(updatedReq, semObj, budget);

    setImportNotification({
      type: 'success',
      message: `✓ Cuadro Comparativo asignado a la Semana ${semObj.semanaNumero} (${semObj.fechaJuevesTexto}) en STAND BY. Se descargó el correo "${emailRes.emlFilename}" con ${emailRes.attachmentsCount} adjunto(s) real(es) incrustado(s) (${emailRes.attachmentNames.join(', ')}). Ábrelo en Outlook para enviarlo.`
    });
  };

  // Add a new proponent
  const handleAddProponente = () => {
    if (isLockedByStandBy) {
      alert('Este cuadro comparativo se encuentra en STAND BY asignado al Comité de Contratación. No se puede editar a menos que en el Comité sea marcado como No Adjudicado.');
      return;
    }
    const nextNum = proponentes.length + 1;
    const newProp: ProponenteData = {
      id: `prop-${Date.now()}`,
      nombre: `Proponente ${nextNum}`,
      nit: '',
      tipoContrato: 'TODO COSTO',
      contactoNombre: '',
      emailNotificacion: '',
      telefonoContacto: '',
      formaPago: '',
      condicionesEspeciales: '',
      propuestaEconomica: null,
      documentosAdicionales: [],
      aPct: 0.10,
      iPct: 0.05,
      uPct: 0.05,
      ivaUtilPct: 0.19,
      ivaPlenoPct: 0,
      cotizaciones: {}
    };
    const updated = [...proponentes, newProp];
    setProponentes(updated);
    persistChanges(updated);
  };

  // Remove a proponent
  const handleRemoveProponente = (propId: string) => {
    if (isLockedByStandBy) {
      alert('Este cuadro comparativo se encuentra en STAND BY asignado al Comité de Contratación. No se puede editar a menos que en el Comité sea marcado como No Adjudicado.');
      return;
    }
    if (proponentes.length <= 2) {
      alert('Se requiere un mínimo de 2 proponentes para realizar una comparación.');
      return;
    }
    const prop = proponentes.find(p => p.id === propId);
    if (confirm(`¿Deseas eliminar las cotizaciones de "${prop?.nombre || 'este proponente'}"?`)) {
      const updated = proponentes.filter(p => p.id !== propId);
      setProponentes(updated);
      persistChanges(updated);
    }
  };

  // Update proponent metadata (Name, NIT, Tipo)
  const handleUpdateProponenteMeta = (propId: string, field: keyof ProponenteData, val: any) => {
    if (isLockedByStandBy) {
      alert('Este cuadro comparativo se encuentra en STAND BY asignado al Comité de Contratación. No se puede editar a menos que en el Comité sea marcado como No Adjudicado.');
      return;
    }
    const updated = proponentes.map(p => {
      if (p.id !== propId) return p;
      return { ...p, [field]: val };
    });
    setProponentes(updated);
    persistChanges(updated);
  };

  // Update quoted unit price for an insumo (Suministro in SUM+INST, or single unit in MO/TC)
  const handleUpdateCotizacion = (propId: string, insumoKey: string, valStr: string) => {
    if (isLockedByStandBy) {
      alert('Este cuadro comparativo se encuentra en STAND BY asignado al Comité de Contratación. No se puede editar a menos que en el Comité sea marcado como No Adjudicado.');
      return;
    }
    const num = parseNum(valStr);
    const updated = proponentes.map(p => {
      if (p.id !== propId) return p;
      const cots = { ...p.cotizaciones };
      if (num === 0 && valStr.trim() === '') {
        delete cots[insumoKey];
      } else {
        cots[insumoKey] = num;
      }
      return { ...p, cotizaciones: cots };
    });
    setProponentes(updated);
    persistChanges(updated);
  };

  // Update quoted unit price for Instalación (used when contract is SUM+INST)
  const handleUpdateCotizacionInstalacion = (propId: string, insumoKey: string, valStr: string) => {
    if (isLockedByStandBy) {
      alert('Este cuadro comparativo se encuentra en STAND BY asignado al Comité de Contratación. No se puede editar a menos que en el Comité sea marcado como No Adjudicado.');
      return;
    }
    const num = parseNum(valStr);
    const updated = proponentes.map(p => {
      if (p.id !== propId) return p;
      const cotsInst = { ...(p.cotizacionesInstalacion || {}) };
      if (num === 0 && valStr.trim() === '') {
        delete cotsInst[insumoKey];
      } else {
        cotsInst[insumoKey] = num;
      }
      return { ...p, cotizacionesInstalacion: cotsInst };
    });
    setProponentes(updated);
    persistChanges(updated);
  };

  // Detectar si el cuadro comparativo opera en modalidad SUM+INST (columnas separadas Suministro + Instalación)
  const isSumInstMode = useMemo(() => {
    if (activeRequerimiento?.tipoContratacion === 'SUM+INST') return true;
    return proponentes.some(
      p => p.tipoContrato === 'SUM+INST' || Object.keys(p.cotizacionesInstalacion || {}).length > 0
    );
  }, [activeRequerimiento?.tipoContratacion, proponentes]);

  const propColSpan = isSumInstMode ? 6 : 3;

  // Unique identifier for an insumo
  const getInsumoKey = (capCode: string, itemCode: string, insumoNombre: string, idx: number) => {
    return `${capCode}-${itemCode}-${insumoNombre.trim().toLowerCase()}-${idx}`;
  };

  // -------------------------------------------------------------
  // CALCULATIONS PER PROPONENT + PRESUPUESTO & PROYECTADO (SOPORTA SUM+INST)
  // -------------------------------------------------------------
  const calculations = useMemo(() => {
    // 1. Calculate real Presupuesto, Pendiente por Contratar, Proyectado & Precios de Referencia totals and subtotals
    let totalPresupuesto = 0;
    let totalPresPendiente = 0;
    let totalProyectado = 0;
    let totalReferencia = 0;
    const capPresSubtotals: Record<string, number> = {};
    const capPresPendSubtotals: Record<string, number> = {};
    const capProySubtotals: Record<string, number> = {};
    const capRefSubtotals: Record<string, number> = {};
    const itemPresSubtotals: Record<string, number> = {};
    const itemPresPendSubtotals: Record<string, number> = {};
    const itemProySubtotals: Record<string, number> = {};
    const itemRefSubtotals: Record<string, number> = {};
    const refInsumoParcial: Record<string, { unit: number; parcial: number }> = {};

    capitulos.forEach(cap => {
      let capPres = 0;
      let capPresPend = 0;
      let capProy = 0;
      let capRef = 0;
      cap.items.forEach(item => {
        let itemPres = 0;
        let itemPresPend = 0;
        let itemProy = 0;
        let itemRef = 0;
        item.insumos.forEach((ins, idx) => {
          const insKey = getInsumoKey(cap.codigo, item.codigo, ins.nombre, idx);
          const unitRef = precioReferencia.precios?.[insKey] || 0;
          const parcialRef = unitRef * (Number(ins.solCant) || 0);
          refInsumoParcial[insKey] = { unit: unitRef, parcial: parcialRef };
          itemPres += Number(ins.presVal) || 0;
          itemPresPend += (Number(ins.saldoCant) || 0) * (Number(ins.presUnit) || 0);
          itemProy += Number(ins.proyVal) || 0;
          itemRef += parcialRef;
        });
        itemPresSubtotals[item.codigo] = itemPres;
        itemPresPendSubtotals[item.codigo] = itemPresPend;
        itemProySubtotals[item.codigo] = itemProy;
        itemRefSubtotals[item.codigo] = itemRef;
        capPres += itemPres;
        capPresPend += itemPresPend;
        capProy += itemProy;
        capRef += itemRef;
      });
      capPresSubtotals[cap.codigo] = capPres;
      capPresPendSubtotals[cap.codigo] = capPresPend;
      capProySubtotals[cap.codigo] = capProy;
      capRefSubtotals[cap.codigo] = capRef;
      totalPresupuesto += capPres;
      totalPresPendiente += capPresPend;
      totalProyectado += capProy;
      totalReferencia += capRef;
    });

    const totalDirectoPpto = totalPresupuesto;

    const propResults = proponentes.map(prop => {
      let totalDirectoSum = 0;
      let totalDirectoInst = 0;
      let totalPrecioPorCantidad = 0;
      let totalDifPrecio = 0;
      let totalPrecioPorCantidadSum = 0;
      let totalDifPrecioSum = 0;
      let totalPrecioPorCantidadInst = 0;
      let totalDifPrecioInst = 0;
      const capSubtotals: Record<string, number> = {};
      const itemSubtotals: Record<string, number> = {};
      const capSubtotalsInst: Record<string, number> = {};
      const itemSubtotalsInst: Record<string, number> = {};
      const capDiffSubtotals: Record<string, {
        precioPorCantidad: number;
        difPrecio: number;
        precioPorCantidadSum: number;
        difPrecioSum: number;
        precioPorCantidadInst: number;
        difPrecioInst: number;
      }> = {};
      const itemDiffSubtotals: Record<string, {
        precioPorCantidad: number;
        difPrecio: number;
        precioPorCantidadSum: number;
        difPrecioSum: number;
        precioPorCantidadInst: number;
        difPrecioInst: number;
      }> = {};
      const insumoPrices: Record<string, {
        unit: number;
        unitConAiu: number;
        total: number;
        unitInst: number;
        unitInstConAiu: number;
        totalInst: number;
        difCantidad: number;
        precioPorCantidad: number;
        difPrecio: number;
        precioPorCantidadSum: number;
        difPrecioSum: number;
        precioPorCantidadInst: number;
        difPrecioInst: number;
      }> = {};

      const aiuFactor = 1 + (prop.aPct || 0) + (prop.iPct || 0) + (prop.uPct || 0) + ((prop.uPct || 0) * (prop.ivaUtilPct || 0));
      const ivaSumPct = prop.ivaSumPct !== undefined ? prop.ivaSumPct : 0.19;

      capitulos.forEach(cap => {
        let capSum = 0;
        let capInst = 0;
        let capPrecioCant = 0;
        let capDifPrecio = 0;
        let capPrecioCantSum = 0;
        let capDifPrecioSum = 0;
        let capPrecioCantInst = 0;
        let capDifPrecioInst = 0;
        cap.items.forEach(item => {
          let itemSum = 0;
          let itemInst = 0;
          let itemPrecioCant = 0;
          let itemDifPrecio = 0;
          let itemPrecioCantSum = 0;
          let itemDifPrecioSum = 0;
          let itemPrecioCantInst = 0;
          let itemDifPrecioInst = 0;
          item.insumos.forEach((ins, idx) => {
            const key = getInsumoKey(cap.codigo, item.codigo, ins.nombre, idx);
            const unit = prop.cotizaciones[key] || 0;
            const unitInst = isSumInstMode ? (prop.cotizacionesInstalacion?.[key] || 0) : 0;
            const solCant = Number(ins.solCant) || 0;
            // Cantidad del presupuesto para Análisis Diferenciador: SIEMPRE desde Pendiente por Contratar (saldoCant)
            const pendCant = Number(ins.saldoCant) || 0;
            const presUnit = Number(ins.presUnit) || 0;

            const unitConAiu = isSumInstMode ? unit * (1 + ivaSumPct) : unit * aiuFactor;
            const totalSinIva = unit * solCant;
            const unitInstConAiu = unitInst * aiuFactor;
            const totalInstSinIva = unitInst * solCant;

            // Fórmulas oficiales del Análisis Diferenciador:
            // Cantidad base = Pendiente por contratar (saldoCant)
            const difCantidad = pendCant - solCant;

            // En SUM+INST: se calculan Suministro e Instalación por separado aplicando regla 50/50 al Vr. Unit. Presupuesto
            const presUnitHalf = presUnit * 0.5;
            const precioPorCantidadSum = difCantidad * unit;
            const difPrecioSum = isSumInstMode
              ? solCant * (unit - presUnitHalf)
              : solCant * (unit - presUnit);

            const precioPorCantidadInst = isSumInstMode ? difCantidad * unitInst : 0;
            const difPrecioInst = isSumInstMode ? solCant * (unitInst - presUnitHalf) : 0;

            const precioPorCantidad = isSumInstMode
              ? precioPorCantidadSum + precioPorCantidadInst
              : precioPorCantidadSum;
            const difPrecio = isSumInstMode
              ? difPrecioSum + difPrecioInst
              : difPrecioSum;

            insumoPrices[key] = {
              unit,
              unitConAiu,
              total: totalSinIva,
              unitInst,
              unitInstConAiu,
              totalInst: totalInstSinIva,
              difCantidad,
              precioPorCantidad,
              difPrecio,
              precioPorCantidadSum,
              difPrecioSum,
              precioPorCantidadInst,
              difPrecioInst
            };

            itemSum += totalSinIva;
            itemInst += totalInstSinIva;
            itemPrecioCant += precioPorCantidad;
            itemDifPrecio += difPrecio;
            itemPrecioCantSum += precioPorCantidadSum;
            itemDifPrecioSum += difPrecioSum;
            itemPrecioCantInst += precioPorCantidadInst;
            itemDifPrecioInst += difPrecioInst;
          });
          itemSubtotals[item.codigo] = itemSum;
          itemSubtotalsInst[item.codigo] = itemInst;
          itemDiffSubtotals[item.codigo] = {
            precioPorCantidad: itemPrecioCant,
            difPrecio: itemDifPrecio,
            precioPorCantidadSum: itemPrecioCantSum,
            difPrecioSum: itemDifPrecioSum,
            precioPorCantidadInst: itemPrecioCantInst,
            difPrecioInst: itemDifPrecioInst
          };
          capSum += itemSum;
          capInst += itemInst;
          capPrecioCant += itemPrecioCant;
          capDifPrecio += itemDifPrecio;
          capPrecioCantSum += itemPrecioCantSum;
          capDifPrecioSum += itemDifPrecioSum;
          capPrecioCantInst += itemPrecioCantInst;
          capDifPrecioInst += itemDifPrecioInst;
        });
        capSubtotals[cap.codigo] = capSum;
        capSubtotalsInst[cap.codigo] = capInst;
        capDiffSubtotals[cap.codigo] = {
          precioPorCantidad: capPrecioCant,
          difPrecio: capDifPrecio,
          precioPorCantidadSum: capPrecioCantSum,
          difPrecioSum: capDifPrecioSum,
          precioPorCantidadInst: capPrecioCantInst,
          difPrecioInst: capDifPrecioInst
        };
        totalDirectoSum += capSum;
        totalDirectoInst += capInst;
        totalPrecioPorCantidad += capPrecioCant;
        totalDifPrecio += capDifPrecio;
        totalPrecioPorCantidadSum += capPrecioCantSum;
        totalDifPrecioSum += capDifPrecioSum;
        totalPrecioPorCantidadInst += capPrecioCantInst;
        totalDifPrecioInst += capDifPrecioInst;
      });

      const totalDirecto = totalDirectoSum + totalDirectoInst;

      // En SUM+INST: Suministro lleva IVA pleno (ivaSumPct) y la Instalación lleva AIU + IVA/Utilidad
      const baseAiu = isSumInstMode ? totalDirectoInst : totalDirectoSum;
      const valorA = baseAiu * (prop.aPct || 0);
      const valorI = baseAiu * (prop.iPct || 0);
      const valorU = baseAiu * (prop.uPct || 0);
      const valorIvaUtil = (prop.ivaUtilPct || 0) * valorU;
      const valorIvaSum = isSumInstMode ? totalDirectoSum * ivaSumPct : 0;
      const valorIvaPleno = isSumInstMode ? 0 : totalDirectoSum * (prop.ivaPlenoPct || 0);

      const totalParcialSum = isSumInstMode ? totalDirectoSum + valorIvaSum : 0;
      const totalParcialInst = isSumInstMode ? totalDirectoInst + valorA + valorI + valorU + valorIvaUtil : 0;
      const totalParcial = isSumInstMode
        ? totalParcialSum + totalParcialInst
        : totalDirectoSum + valorA + valorI + valorU + valorIvaUtil + valorIvaPleno;
      const totalOferta = totalParcial;

      const diffVsPresupuesto = totalOferta - totalPresupuesto;
      const pctVsPresupuesto = totalPresupuesto > 0 ? (diffVsPresupuesto / totalPresupuesto) * 100 : null;
      const diffVsProyectado = totalOferta - totalProyectado;
      const pctVsProyectado = totalProyectado > 0 ? (diffVsProyectado / totalProyectado) * 100 : null;
      const diffVsReferencia = totalOferta - totalReferencia;
      const pctVsReferencia = totalReferencia > 0 ? (diffVsReferencia / totalReferencia) * 100 : null;

      return {
        propId: prop.id,
        nombre: prop.nombre,
        nit: prop.nit,
        totalDirecto,
        totalDirectoSum,
        totalDirectoInst,
        totalParcialSum,
        totalParcialInst,
        valorIvaSum,
        totalPrecioPorCantidad,
        totalDifPrecio,
        totalPrecioPorCantidadSum,
        totalDifPrecioSum,
        totalPrecioPorCantidadInst,
        totalDifPrecioInst,
        valorA,
        valorI,
        valorU,
        valorIvaUtil,
        valorIvaPleno,
        totalParcial,
        totalOferta,
        diffVsPresupuesto,
        pctVsPresupuesto,
        diffVsProyectado,
        pctVsProyectado,
        diffVsReferencia,
        pctVsReferencia,
        capSubtotals,
        itemSubtotals,
        capSubtotalsInst,
        itemSubtotalsInst,
        capDiffSubtotals,
        itemDiffSubtotals,
        insumoPrices
      };
    });

    // Find best offer (lowest total > 0)
    const validOffers = propResults.filter(p => p.totalOferta > 0);
    let bestPropId: string | null = null;
    let minTotal = Infinity;
    validOffers.forEach(p => {
      if (p.totalOferta < minTotal) {
        minTotal = p.totalOferta;
        bestPropId = p.propId;
      }
    });

    return {
      propResults,
      bestPropId,
      totalDirectoPpto,
      totalPresupuesto,
      totalPresPendiente,
      totalProyectado,
      totalReferencia,
      capPresSubtotals,
      capPresPendSubtotals,
      capProySubtotals,
      capRefSubtotals,
      itemPresSubtotals,
      itemPresPendSubtotals,
      itemProySubtotals,
      itemRefSubtotals,
      refInsumoParcial
    };
  }, [capitulos, proponentes, isSumInstMode, precioReferencia]);

  // Count of proposals received or filled out (>= 3 required for adjudication)
  const propuestasRecibidasCount = useMemo(() => {
    return proponentes.filter(p => {
      const hasDoc = Boolean(p.propuestaEconomica);
      const hasCots =
        Object.keys(p.cotizaciones || {}).length > 0 ||
        Object.keys(p.cotizacionesInstalacion || {}).length > 0;
      const res = calculations.propResults.find(r => r.propId === p.id);
      const hasTotal = (res?.totalOferta || 0) > 0;
      return hasDoc || hasCots || hasTotal;
    }).length;
  }, [proponentes, calculations.propResults]);

  const canAdjudicar = propuestasRecibidasCount >= 3;

  const adjudicadoProp = useMemo(() => {
    if (!adjudicacionState?.proponenteId) return null;
    return proponentes.find(p => p.id === adjudicacionState.proponenteId) || null;
  }, [proponentes, adjudicacionState?.proponenteId]);

  const firmasCompletadasCount = adjudicacionState?.firmas?.filter(f => f.firmado).length || 0;

  // Handle adjudication selection
  const handleSelectAdjudicar = (propId: string) => {
    if (!canAdjudicar) {
      alert(`Para adjudicar el contrato se requiere recibir o diligenciar al menos 3 propuestas (actualmente van ${propuestasRecibidasCount}/3).`);
      return;
    }

    const nowIso = new Date().toISOString();
    const isCurrentAdj = adjudicacionState?.proponenteId === propId;
    const existingFirmas = isCurrentAdj && adjudicacionState?.firmas?.length === 4
      ? adjudicacionState.firmas
      : DEFAULT_FIRMAS;

    const newAdjState: AdjudicacionState = {
      proponenteId: propId,
      fechaAdjudicacion: isCurrentAdj && adjudicacionState ? adjudicacionState.fechaAdjudicacion : nowIso,
      firmas: existingFirmas,
      notificadoJacqueline: isCurrentAdj && adjudicacionState ? adjudicacionState.notificadoJacqueline : false,
      fechaNotificacionJacqueline: isCurrentAdj && adjudicacionState ? adjudicacionState.fechaNotificacionJacqueline : undefined
    };

    setAdjudicacionState(newAdjState);
    persistChanges(proponentes, newAdjState);
    if (requiereAprobacionJunta) {
      setIsJuntaModalOpen(true);
    } else {
      setIsAdjudicacionModalOpen(true);
    }
  };

  const handleSaveAdjudicacionState = (newAdj: AdjudicacionState) => {
    setAdjudicacionState(newAdj);
    persistChanges(proponentes, newAdj);
  };

  // Export Cuadro Comparativo to Excel
  const handleExportExcel = async () => {
    try {
      setIsExporting(true);
      const XLSX = await getXLSX();
      if (!XLSX) throw new Error('XLSX no disponible.');

      const wb = XLSX.utils.book_new();
      const ws_data: any[][] = [];

      const obraName = obra?.nombreObra || activeRequerimiento?.obraNombre || 'OBRA AED';
      const etapaStr = obra?.etapa || 'ETAPA 1';
      const macroStr = obra?.macro || activeRequerimiento?.macroProyecto || 'FRENTE 1';
      const dateStr = new Date().toLocaleDateString('es-CO');

      const propPad = isSumInstMode ? ['', '', '', '', ''] : ['', ''];

      // Title & Header rows
      ws_data.push(['', '', '', '', '', '', '', `CUADRO COMPARATIVO DE SELECCIÓN DE OFERTAS\nPROYECTO: ${obraName}\nETAPA: ${etapaStr}\nFRENTE: ${macroStr}`]);
      ws_data.push([]);
      ws_data.push([]);
      ws_data.push(['', 'FECHA: ', '', dateStr]);
      ws_data.push(['', 'MODALIDAD DE CONTRATACIÓN / MONEDA: ', '', 'UNITARIO/COP']);
      ws_data.push(['', 'TIPO DE CONTRATO: ', '', isSumInstMode ? 'SUMINISTRO E INSTALACIÓN (SUM+INST)' : (activeRequerimiento?.tipoContratacion || 'TODO COSTO')]);
      ws_data.push([]);
      ws_data.push([]);

      // Row 9: Group Headers (ÍTEMS + PRESUPUESTO + PROYECTADO + PRECIOS DE REFERENCIA + PROPONENTES)
      const refLabel = [
        precioReferencia.contratoReferencia ? `Contrato: ${precioReferencia.contratoReferencia}` : '',
        precioReferencia.frenteTrabajoReferencia ? `Frente: ${precioReferencia.frenteTrabajoReferencia}` : ''
      ].filter(Boolean).join(' · ') || 'Otro Contrato / Frente de Trabajo';
      const row9 = ['', 'ÍTEMS POR CONTRATAR', '', '', '', '', '', 'PRESUPUESTO', '', '', 'PROYECTADO', '', '', 'PRECIOS DE REFERENCIA', ''];
      proponentes.forEach(p => {
        row9.push(p.nombre || 'PROPONENTE', ...propPad);
      });
      ws_data.push(row9);

      // Row 10: NITs & Contract Types
      const row10 = ['', '', '', '', '', '', '', 'Base Presupuestal', '', '', 'Proyección Base', '', '', refLabel, ''];
      proponentes.forEach(p => {
        row10.push(`NIT: ${p.nit || 'Sin registrar'} (${p.tipoContrato})`, ...propPad);
      });
      ws_data.push(row10);

      // Row 10b: Contacto y Correo de Notificación (Minuta)
      const rowContact = ['', '', '', '', '', '', '', '', '', '', '', '', '', '', ''];
      proponentes.forEach(p => {
        rowContact.push(`Contacto: ${p.contactoNombre || 'Sin registrar'} | Correo Minuta: ${p.emailNotificacion || 'Sin registrar'}`, ...propPad);
      });
      ws_data.push(rowContact);

      // Row 10c: Documentación Adjunta (Propuesta Económica Obligatoria y Adicionales)
      const rowDocs = ['', '', '', '', '', '', '', '', '', '', '', '', '', '', ''];
      proponentes.forEach(p => {
        const propStr = p.propuestaEconomica ? `Propuesta: CARGADA (${p.propuestaEconomica.nombre})` : 'Propuesta: PENDIENTE (OBLIGATORIA)';
        const adicStr = `Docs Adicionales: ${(p.documentosAdicionales || []).length} archivos`;
        rowDocs.push(`${propStr} | ${adicStr}`, ...propPad);
      });
      ws_data.push(rowDocs);

      // Row 10d (solo SUM+INST): Sub-encabezado SUMINISTRO / INSTALACIÓN
      if (isSumInstMode) {
        const rowSubGroup = ['', '', '', '', '', '', '', 'PRESUPUESTO', '', '', 'PROYECTADO', '', '', 'PRECIOS DE REFERENCIA', ''];
        proponentes.forEach(() => {
          rowSubGroup.push('SUMINISTRO', '', '', 'INSTALACIÓN', '', '');
        });
        ws_data.push(rowSubGroup);
      }

      // Row 11: Column Headers
      const row11 = [
        '',
        'ÍTEM /SUB CAPITULO ',
        'DESCRIPCIÓN',
        '',
        '',
        'UNIDAD',
        'CANT. SOL.',
        'CANT. PPTO',
        'VR. UNIT. PPTO',
        'VR. TOTAL PPTO',
        'CANT. PROY',
        'VR. UNIT. PROY',
        'VR. TOTAL PROY',
        'VR. UNIT. REF.',
        'VR. PARCIAL REF.'
      ];
      proponentes.forEach(() => {
        if (isSumInstMode) {
          row11.push(
            'VR. UNIT. SUM',
            'VR. UNIT. SUM C/IVA',
            'VR. TOTAL SUM',
            'VR. UNIT. INST',
            'VR. UNIT. INST C/AIU',
            'VR. TOTAL INST'
          );
        } else {
          row11.push('VR. UNITARIO', 'VR. UNITARIO CON AIU', 'VR. TOTAL SIN IVA');
        }
      });
      ws_data.push(row11);

      // Data Rows
      capitulos.forEach(cap => {
        const capRow = [
          '',
          cap.codigo,
          cap.nombre,
          '',
          '',
          '',
          '',
          '',
          '',
          calculations.capPresSubtotals[cap.codigo] || 0,
          '',
          '',
          calculations.capProySubtotals[cap.codigo] || 0,
          '',
          calculations.capRefSubtotals[cap.codigo] || 0
        ];
        proponentes.forEach(p => {
          const res = calculations.propResults.find(r => r.propId === p.id);
          if (isSumInstMode) {
            capRow.push('', '', res?.capSubtotals[cap.codigo] || 0, '', '', res?.capSubtotalsInst[cap.codigo] || 0);
          } else {
            capRow.push('', '', res?.capSubtotals[cap.codigo] || 0);
          }
        });
        ws_data.push(capRow);

        cap.items.forEach(item => {
          const itemRow = [
            '',
            item.codigo,
            item.nombre,
            '',
            '',
            '',
            '',
            '',
            '',
            calculations.itemPresSubtotals[item.codigo] || 0,
            '',
            '',
            calculations.itemProySubtotals[item.codigo] || 0,
            '',
            calculations.itemRefSubtotals[item.codigo] || 0
          ];
          proponentes.forEach(p => {
            const res = calculations.propResults.find(r => r.propId === p.id);
            if (isSumInstMode) {
              itemRow.push('', '', res?.itemSubtotals[item.codigo] || 0, '', '', res?.itemSubtotalsInst[item.codigo] || 0);
            } else {
              itemRow.push('', '', res?.itemSubtotals[item.codigo] || 0);
            }
          });
          ws_data.push(itemRow);

          item.insumos.forEach((ins, idx) => {
            const insKey = getInsumoKey(cap.codigo, item.codigo, ins.nombre, idx);
            const refInfo = calculations.refInsumoParcial[insKey] || { unit: 0, parcial: 0 };
            const insRow = [
              '',
              '',
              ins.nombre,
              '',
              '',
              ins.um,
              ins.solCant,
              ins.presCant,
              ins.presUnit,
              ins.presVal,
              ins.proyCant,
              ins.proyUnit,
              ins.proyVal,
              refInfo.unit,
              refInfo.parcial
            ];
            proponentes.forEach(p => {
              const res = calculations.propResults.find(r => r.propId === p.id);
              const info = res?.insumoPrices[insKey] || {
                unit: 0,
                unitConAiu: 0,
                total: 0,
                unitInst: 0,
                unitInstConAiu: 0,
                totalInst: 0
              };
              if (isSumInstMode) {
                insRow.push(info.unit, info.unitConAiu, info.total, info.unitInst, info.unitInstConAiu, info.totalInst);
              } else {
                insRow.push(info.unit, info.unitConAiu, info.total);
              }
            });
            ws_data.push(insRow);
          });
        });
      });

      // AIU & Totals
      const directRow = ['', 'TOTAL - COSTOS DIRECTO ', '', '', '', '', '', '', '', calculations.totalPresupuesto, '', '', calculations.totalProyectado, '', calculations.totalReferencia];
      proponentes.forEach(p => {
        const res = calculations.propResults.find(r => r.propId === p.id);
        if (isSumInstMode) {
          directRow.push('', '', res?.totalDirectoSum || 0, '', '', res?.totalDirectoInst || 0);
        } else {
          directRow.push('', '', res?.totalDirecto || 0);
        }
      });
      ws_data.push(directRow);

      const aRow = ['', 'A', '', '', '', '', '', '', '', '', '', '', '', '', ''];
      proponentes.forEach(p => {
        const res = calculations.propResults.find(r => r.propId === p.id);
        if (isSumInstMode) {
          aRow.push('', '', '', p.aPct, '', res?.valorA || 0);
        } else {
          aRow.push(p.aPct, '', res?.valorA || 0);
        }
      });
      ws_data.push(aRow);

      const iRow = ['', 'I', '', '', '', '', '', '', '', '', '', '', '', '', ''];
      proponentes.forEach(p => {
        const res = calculations.propResults.find(r => r.propId === p.id);
        if (isSumInstMode) {
          iRow.push('', '', '', p.iPct, '', res?.valorI || 0);
        } else {
          iRow.push(p.iPct, '', res?.valorI || 0);
        }
      });
      ws_data.push(iRow);

      const uRow = ['', 'U', '', '', '', '', '', '', '', '', '', '', '', '', ''];
      proponentes.forEach(p => {
        const res = calculations.propResults.find(r => r.propId === p.id);
        if (isSumInstMode) {
          uRow.push('', '', '', p.uPct, '', res?.valorU || 0);
        } else {
          uRow.push(p.uPct, '', res?.valorU || 0);
        }
      });
      ws_data.push(uRow);

      const ivaRow = ['', isSumInstMode ? 'IVA SUMINISTRO / IVA UTILIDAD' : 'IVA/UTILIDAD', '', '', '', '', '', '', '', '', '', '', '', '', ''];
      proponentes.forEach(p => {
        const res = calculations.propResults.find(r => r.propId === p.id);
        if (isSumInstMode) {
          ivaRow.push(p.ivaSumPct !== undefined ? p.ivaSumPct : 0.19, '', res?.valorIvaSum || 0, p.ivaUtilPct, '', res?.valorIvaUtil || 0);
        } else {
          ivaRow.push(p.ivaUtilPct, '', res?.valorIvaUtil || 0);
        }
      });
      ws_data.push(ivaRow);

      if (isSumInstMode) {
        const parcialRow = ['', 'TOTAL PARCIAL', '', '', '', '', '', '', '', '', '', '', '', '', ''];
        proponentes.forEach(p => {
          const res = calculations.propResults.find(r => r.propId === p.id);
          parcialRow.push('', '', res?.totalParcialSum || 0, '', '', res?.totalParcialInst || 0);
        });
        ws_data.push(parcialRow);
      }

      const totalRow = ['', 'TOTAL OFERTA S+I', '', '', '', '', '', '', '', calculations.totalPresupuesto, '', '', calculations.totalProyectado, '', calculations.totalReferencia];
      proponentes.forEach(p => {
        const res = calculations.propResults.find(r => r.propId === p.id);
        totalRow.push(res?.totalOferta || 0, ...propPad);
      });
      ws_data.push(totalRow);

      const diffPresRow = ['', 'DIFERENCIA VS. PRESUPUESTO', '', '', '', '', '', '', '', 0, '', '', calculations.totalProyectado - calculations.totalPresupuesto, '', calculations.totalReferencia > 0 ? calculations.totalReferencia - calculations.totalPresupuesto : ''];
      proponentes.forEach(p => {
        const res = calculations.propResults.find(r => r.propId === p.id);
        diffPresRow.push((res?.totalOferta || 0) > 0 ? (res?.diffVsPresupuesto || 0) : '', ...propPad);
      });
      ws_data.push(diffPresRow);

      const diffProyRow = ['', 'DIFERENCIA VS. PROYECTADO', '', '', '', '', '', '', '', '', '', '', 0, '', calculations.totalReferencia > 0 ? calculations.totalReferencia - calculations.totalProyectado : ''];
      proponentes.forEach(p => {
        const res = calculations.propResults.find(r => r.propId === p.id);
        diffProyRow.push((res?.totalOferta || 0) > 0 ? (res?.diffVsProyectado || 0) : '', ...propPad);
      });
      ws_data.push(diffProyRow);

      const diffRefRow = ['', 'DIFERENCIA VS. PRECIO REFERENCIA', '', '', '', '', '', '', '', '', '', '', '', '', 0];
      proponentes.forEach(p => {
        const res = calculations.propResults.find(r => r.propId === p.id);
        diffRefRow.push((res?.totalOferta || 0) > 0 && calculations.totalReferencia > 0 ? (res?.diffVsReferencia || 0) : '', ...propPad);
      });
      ws_data.push(diffRefRow);

      // Condiciones Comerciales (exactas del formato de licitación)
      ws_data.push([]);
      const condHeaderRow = ['', 'CONDICIONES COMERCIALES', '', '', '', '', '', '', '', '', '', '', '', '', ''];
      proponentes.forEach((p, idx) => {
        condHeaderRow.push(p.nombre || `OFERENTE ${idx + 1}`, ...propPad);
      });
      ws_data.push(condHeaderRow);

      const condExportRows: Array<{ label: string; getVal: (p: ProponenteData) => string }> = [
        { label: 'VIGENCIA OFERTA:', getVal: p => p.vigenciaOferta || '' },
        { label: 'TIEMPO DE ENTREGA:', getVal: p => p.tiempoEntrega || '' },
        { label: 'MANTENIMIENTO', getVal: p => p.mantenimiento || '' },
        { label: 'GARANTIA', getVal: p => p.garantia || '' },
        { label: 'DESCARGUE DEL MATERIAL', getVal: p => p.descargueMaterial || '' },
        { label: 'FORMA DE PAGO:', getVal: p => p.formaPago || '' },
        { label: '¿TIENE CANJE EN CURSO?', getVal: p => p.tieneCanjeEnCurso || '' },
        { label: '¿SE COMPROMETE A VINCULAR EL NEGOCIO CON UN CANJE?', getVal: p => p.comprometeVincularCanje || '' },
        { label: 'OBSERVACIONES DE LA OFERTA', getVal: p => p.observacionesOferta || p.condicionesEspeciales || '' }
      ];

      condExportRows.forEach(cr => {
        const row = ['', cr.label, '', '', '', '', '', '', '', '', '', '', '', '', ''];
        proponentes.forEach(p => {
          row.push(cr.getVal(p), ...propPad);
        });
        ws_data.push(row);
      });

      const ws = XLSX.utils.aoa_to_sheet(ws_data);
      XLSX.utils.book_append_sheet(wb, ws, 'CUADRO COMPARATIVO');

      // Hoja 2: ANÁLISIS DIFERENCIADOR (Cantidades siempre desde Pendiente por Contratar; regla 50/50 en SUM+INST)
      const diff_data: any[][] = [];
      diff_data.push(['', `ANÁLISIS DIFERENCIADOR DE ÍTEMS - ${obraName} (${activeRequerimiento?.consecutivoCodigo || ''})${isSumInstMode ? ' · SUM+INST (REGLA 50/50 PPTO)' : ''}`]);
      diff_data.push([]);
      const diffGroupRow = ['', 'ÍTEMS POR CONTRATAR', '', '', '', '', '', 'PENDIENTE POR CONTRATAR', '', '', 'PROYECTADO', '', ''];
      proponentes.forEach((p, idx) => {
        diffGroupRow.push(`ANÁLISIS: ${p.nombre || `PROPONENTE ${idx + 1}`}`, ...propPad);
      });
      diff_data.push(diffGroupRow);

      if (isSumInstMode) {
        const diffSubGroupRow = ['', '', '', '', '', '', '', 'BASE PENDIENTE (50/50 UNIT.)', '', '', 'PROYECTADO', '', ''];
        proponentes.forEach(() => {
          diffSubGroupRow.push('SUMINISTRO (50% PPTO)', '', '', 'INSTALACIÓN (50% PPTO)', '', '');
        });
        diff_data.push(diffSubGroupRow);
      }

      const diffColRow = [
        '', 'ÍTEM / SUB CAP', 'DESCRIPCIÓN', '', '', 'UNIDAD', 'CANT. SOL.',
        'CANT. PEND. CONTR.', 'VR. UNIT. PPTO', 'VR. TOTAL PEND.',
        'CANT. PROY', 'VR. UNIT. PROY', 'VR. TOTAL PROY'
      ];
      proponentes.forEach(() => {
        if (isSumInstMode) {
          diffColRow.push(
            'DIF. CANTIDAD (SUM)',
            'PRECIO POR CANTIDAD (SUM)',
            'DIF. PRECIO (SUM 50%)',
            'DIF. CANTIDAD (INST)',
            'PRECIO POR CANTIDAD (INST)',
            'DIF. PRECIO (INST 50%)'
          );
        } else {
          diffColRow.push('DIFERENCIA POR CANTIDAD', 'PRECIO POR CANTIDAD', 'DIFERENCIA POR PRECIO');
        }
      });
      diff_data.push(diffColRow);

      capitulos.forEach(cap => {
        const capDiffRow: any[] = [
          '', cap.codigo, cap.nombre, '', '', '', '',
          '', '', calculations.capPresPendSubtotals[cap.codigo] || 0,
          '', '', calculations.capProySubtotals[cap.codigo] || 0
        ];
        proponentes.forEach(p => {
          const res = calculations.propResults.find(r => r.propId === p.id);
          const sub = res?.capDiffSubtotals[cap.codigo] || {
            precioPorCantidad: 0,
            difPrecio: 0,
            precioPorCantidadSum: 0,
            difPrecioSum: 0,
            precioPorCantidadInst: 0,
            difPrecioInst: 0
          };
          if (isSumInstMode) {
            capDiffRow.push('', sub.precioPorCantidadSum, sub.difPrecioSum, '', sub.precioPorCantidadInst, sub.difPrecioInst);
          } else {
            capDiffRow.push('', sub.precioPorCantidad, sub.difPrecio);
          }
        });
        diff_data.push(capDiffRow);

        cap.items.forEach(item => {
          const itemDiffRow: any[] = [
            '', item.codigo, item.nombre, '', '', '', '',
            '', '', calculations.itemPresPendSubtotals[item.codigo] || 0,
            '', '', calculations.itemProySubtotals[item.codigo] || 0
          ];
          proponentes.forEach(p => {
            const res = calculations.propResults.find(r => r.propId === p.id);
            const sub = res?.itemDiffSubtotals[item.codigo] || {
              precioPorCantidad: 0,
              difPrecio: 0,
              precioPorCantidadSum: 0,
              difPrecioSum: 0,
              precioPorCantidadInst: 0,
              difPrecioInst: 0
            };
            if (isSumInstMode) {
              itemDiffRow.push('', sub.precioPorCantidadSum, sub.difPrecioSum, '', sub.precioPorCantidadInst, sub.difPrecioInst);
            } else {
              itemDiffRow.push('', sub.precioPorCantidad, sub.difPrecio);
            }
          });
          diff_data.push(itemDiffRow);

          item.insumos.forEach((ins, idx) => {
            const insKey = getInsumoKey(cap.codigo, item.codigo, ins.nombre, idx);
            const pendVal = (Number(ins.saldoCant) || 0) * (Number(ins.presUnit) || 0);
            const row: any[] = [
              '', '', ins.nombre, '', '', ins.um, ins.solCant,
              ins.saldoCant, ins.presUnit, pendVal,
              ins.proyCant, ins.proyUnit, ins.proyVal
            ];
            proponentes.forEach(p => {
              const res = calculations.propResults.find(r => r.propId === p.id);
              const info = res?.insumoPrices[insKey] || {
                difCantidad: 0,
                precioPorCantidad: 0,
                difPrecio: 0,
                precioPorCantidadSum: 0,
                difPrecioSum: 0,
                precioPorCantidadInst: 0,
                difPrecioInst: 0
              };
              if (isSumInstMode) {
                row.push(
                  info.difCantidad,
                  info.precioPorCantidadSum,
                  info.difPrecioSum,
                  info.difCantidad,
                  info.precioPorCantidadInst,
                  info.difPrecioInst
                );
              } else {
                row.push(info.difCantidad, info.precioPorCantidad, info.difPrecio);
              }
            });
            diff_data.push(row);
          });
        });
      });

      const diffTotalRow: any[] = [
        '', 'TOTAL', '', '', '', '', '',
        '', '', calculations.totalPresPendiente,
        '', '', calculations.totalProyectado
      ];
      proponentes.forEach(p => {
        const res = calculations.propResults.find(r => r.propId === p.id);
        if (isSumInstMode) {
          diffTotalRow.push(
            '',
            res?.totalPrecioPorCantidadSum || 0,
            res?.totalDifPrecioSum || 0,
            '',
            res?.totalPrecioPorCantidadInst || 0,
            res?.totalDifPrecioInst || 0
          );
        } else {
          diffTotalRow.push('', res?.totalPrecioPorCantidad || 0, res?.totalDifPrecio || 0);
        }
      });
      diff_data.push(diffTotalRow);

      const wsDiff = XLSX.utils.aoa_to_sheet(diff_data);
      XLSX.utils.book_append_sheet(wb, wsDiff, 'ANALISIS DIFERENCIADOR');

      const wbout = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
      const blob = new Blob([wbout], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `CUADRO_COMPARATIVO_${activeRequerimiento?.consecutivoCodigo || 'REQ'}_${obraName}.xlsx`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch (e: any) {
      alert('Error exportando Excel: ' + (e?.message || 'Error desconocido'));
    } finally {
      setIsExporting(false);
    }
  };

  if (!activeRequerimiento) {
    return (
      <div className="max-w-4xl mx-auto px-4 py-16 text-center animate-fade-in">
        <div className="p-8 bg-white rounded-2xl border border-slate-200 shadow-sm max-w-lg mx-auto space-y-4">
          <AlertTriangle className="w-12 h-12 text-amber-500 mx-auto" />
          <h3 className="text-base font-bold text-slate-800">
            No hay requerimiento seleccionado
          </h3>
          <p className="text-xs text-slate-500">
            Para visualizar y diligenciar el Cuadro Comparativo, selecciona primero un requerimiento en el Tablero o en Portada.
          </p>
          <button
            type="button"
            onClick={() => onNavigate('tablero')}
            className="px-5 py-2.5 bg-[#1a3560] text-white rounded-xl text-xs font-bold hover:bg-[#0f2340] cursor-pointer"
          >
            Ir al Tablero de Requerimientos
          </button>
        </div>
      </div>
    );
  }

  const isApproved = activeRequerimiento.flowStatus === 'approved' || activeRequerimiento.contratacionStatus === 'approved';

  const topBannersContent = (
    <div className="max-w-[1700px] mx-auto px-3 sm:px-6 pt-3 pb-3 space-y-3">
      {/* Tira 1: Encabezado y Botones de Acción */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pb-3 border-b border-slate-200">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="px-2.5 py-0.5 rounded-md bg-blue-100 text-blue-900 text-[11px] font-black uppercase tracking-wide">
              PASO 4 · ANÁLISIS DE OFERTAS
            </span>
            <span className="font-mono text-xs font-bold text-[#1a3560]">
              {activeRequerimiento.consecutivoCodigo}
            </span>
            {isApproved ? (
              <span className="px-2 py-0.5 rounded-md bg-emerald-100 text-emerald-800 border border-emerald-300 text-[10.5px] font-bold">
                ✓ Requerimiento Aprobado
              </span>
            ) : (
              <span className="px-2 py-0.5 rounded-md bg-amber-100 text-amber-800 border border-amber-300 text-[10.5px] font-bold">
                Pendiente de aprobación formal
              </span>
            )}
          </div>

          <h2 className="text-xl sm:text-2xl font-black text-[#1a3560] tracking-tight">
            Cuadro Comparativo de Selección de Ofertas
          </h2>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500 mt-1">
            <span>
              Proyecto: <strong className="text-slate-800">{obra?.nombreObra || activeRequerimiento.obraNombre}</strong>
            </span>
            <span>
              Objeto: <strong className="text-slate-800">{activeRequerimiento.objetoContrato || activeRequerimiento.nombre}</strong>
            </span>
            {activeRequerimiento.alcance && (
              <span className="text-purple-900 bg-purple-50 px-2 py-0.5 rounded border border-purple-200 text-[11px]" title={activeRequerimiento.alcance}>
                Alcance: <strong className="font-semibold">{activeRequerimiento.alcance.length > 70 ? activeRequerimiento.alcance.substring(0, 70) + '...' : activeRequerimiento.alcance}</strong>
              </span>
            )}
          </div>
        </div>

        {/* Action Buttons */}
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => setShowExpedienteAislado(prev => !prev)}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl text-xs font-black shadow-xs transition-all cursor-pointer active:scale-95 border ${
              showExpedienteAislado
                ? 'bg-blue-900 text-white border-blue-950 shadow-blue-900/20'
                : 'bg-white hover:bg-blue-50 text-blue-950 border-blue-300'
            }`}
            title="Abrir o aislar el panel de gestión documental y legal de los proponentes"
          >
            <FolderOpen className="w-4 h-4 text-blue-500" />
            {showExpedienteAislado ? 'Ocultar Expediente Aislado' : '📁 Expediente Proponentes (Aislado)'}
            {proponentes.some(p => !p.propuestaEconomica) && (
              <span className="w-2 h-2 rounded-full bg-amber-500 animate-pulse ml-0.5" title="Faltan propuestas económicas obligatorias" />
            )}
          </button>

          <button
            type="button"
            onClick={handleDownloadBlankTemplate}
            disabled={isDownloadingTemplate}
            className="inline-flex items-center gap-1.5 px-3.5 py-2.5 bg-white hover:bg-slate-50 text-slate-800 border border-slate-300 rounded-xl text-xs font-black shadow-xs transition-all cursor-pointer active:scale-95"
            title="Descargar la plantilla oficial de licitación en Excel con logo AED y formatos corporativos para enviar al contratista"
          >
            {isDownloadingTemplate ? (
              <div className="w-3.5 h-3.5 border-2 border-slate-700 border-t-transparent rounded-full animate-spin" />
            ) : (
              <FileDown className="w-4 h-4 text-blue-700" />
            )}
            Descargar Plantilla (.xlsx)
          </button>

          <button
            type="button"
            onClick={() => handleTriggerImport()}
            disabled={isImporting}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 bg-blue-700 hover:bg-blue-600 text-white rounded-xl text-xs font-black shadow-sm transition-all cursor-pointer active:scale-95 shadow-blue-800/20"
            title="Importar el archivo Excel diligenciado por el contratista con sus precios cotizados"
          >
            {isImporting ? (
              <div className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
            ) : (
              <FileUp className="w-4 h-4 text-amber-300" />
            )}
            📥 Importar Oferta (.xlsx)
          </button>

          <button
            type="button"
            onClick={() => setIsFormularioWebModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2.5 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-xs font-black shadow-sm transition-all cursor-pointer active:scale-95 shadow-indigo-900/25"
            title="Crear/compartir enlace del Formulario Web en línea para que los contratistas coticen y se cargue automáticamente aquí (sin acceso a información interna)"
          >
            <Globe className="w-4 h-4 text-amber-300" />
            🌐 Formulario Web
            {proponentes.filter(p => p.origenOferta === 'formulario_web').length > 0 && (
              <span className="px-1.5 py-0.2 rounded-full bg-emerald-400 text-slate-950 text-[10px] font-black">
                {proponentes.filter(p => p.origenOferta === 'formulario_web').length}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => {
              syncWebSubmissionsNow(false)
                .then(added => {
                  if (added === 0) {
                    setImportNotification({
                      type: 'success',
                      message: '🔄 Sincronización web al día. No hay nuevas cotizaciones pendientes.'
                    });
                    setTimeout(() => setImportNotification(null), 3500);
                  }
                })
                .catch(err => {
                  setImportNotification({
                    type: 'error',
                    message: `Error sincronizando ofertas web: ${err?.message || 'Error de conexión'}`
                  });
                  setTimeout(() => setImportNotification(null), 5000);
                });
            }}
            disabled={isSyncingWebQuotes}
            className="inline-flex items-center gap-1 px-2.5 py-2.5 bg-white hover:bg-indigo-50 text-indigo-800 border border-indigo-200 rounded-xl text-xs font-black shadow-xs transition-all cursor-pointer active:scale-95"
            title="Buscar y cargar automáticamente nuevas ofertas enviadas por el Formulario Web"
          >
            <RefreshCw className={`w-4 h-4 text-indigo-600 ${isSyncingWebQuotes ? 'animate-spin' : ''}`} />
          </button>

          <button
            type="button"
            onClick={handleAddProponente}
            className="inline-flex items-center gap-1.5 px-3.5 py-2.5 bg-[#1a3560] hover:bg-[#0f2340] text-white rounded-xl text-xs font-black shadow-sm transition-all cursor-pointer active:scale-95"
            title="Agregar una nueva columna de proponente"
          >
            <Plus className="w-4 h-4 text-emerald-400" />
            + Proponente
          </button>

          {/* Adjudicación Action Button */}
          {adjudicadoProp ? (
            <>
              <button
                type="button"
                onClick={() => setIsAdjudicacionModalOpen(true)}
                className="inline-flex items-center gap-2 px-4 py-2.5 bg-gradient-to-r from-emerald-700 via-teal-700 to-emerald-800 hover:from-emerald-600 hover:to-teal-600 text-white rounded-xl text-xs font-black shadow-md shadow-emerald-950/30 transition-all cursor-pointer active:scale-95 ring-2 ring-emerald-400"
                title="Abrir Acta de Adjudicación Oficial y Flujo de Firmas"
              >
                <Award className="w-4 h-4 text-amber-300 animate-pulse" />
                <span>🏆 Adjudicado: {adjudicadoProp.nombre} ({firmasCompletadasCount}/4 Firmas)</span>
              </button>
              {requiereAprobacionJunta && (
                <button
                  type="button"
                  onClick={() => setIsJuntaModalOpen(true)}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 bg-amber-500 hover:bg-amber-400 text-slate-950 rounded-xl text-xs font-black shadow-md transition-all cursor-pointer active:scale-95"
                  title="Ítem marcado AJ en Semanas de Negociación: abrir ventana para elegir archivos y enviar correo a Aprobación de Junta"
                >
                  <ShieldAlert className="w-4 h-4" />
                  <span>Aprobación Junta (AJ)</span>
                </button>
              )}
            </>
          ) : canAdjudicar ? (
            <div className="inline-flex items-center gap-1.5 px-3.5 py-2.5 bg-emerald-50 text-emerald-800 border border-emerald-300 rounded-xl text-xs font-black shadow-xs">
              <CheckCircle2 className="w-4 h-4 text-emerald-600" />
              <span>✓ Listo para Adjudicar ({propuestasRecibidasCount}/3 Ofertas)</span>
            </div>
          ) : (
            <div
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 bg-slate-100 text-slate-500 border border-slate-200 rounded-xl text-xs font-bold"
              title="Se requieren mín. 3 propuestas recibidas o diligenciadas para habilitar la adjudicación del contrato"
            >
              <Lock className="w-3.5 h-3.5 text-slate-400" />
              <span>Adjudicación ({propuestasRecibidasCount}/3 propuestas)</span>
            </div>
          )}

          <button
            type="button"
            onClick={handleExportExcel}
            disabled={isExporting}
            className="inline-flex items-center gap-1.5 px-3.5 py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-black shadow-sm transition-all cursor-pointer active:scale-95 shadow-emerald-700/20"
            title="Exportar la matriz comparativa a archivo Excel"
          >
            {isExporting ? (
              <div className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
            ) : (
              <FileSpreadsheet className="w-4 h-4" />
            )}
            Exportar Cuadro (.xlsx)
          </button>

          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-3 py-2.5 bg-white hover:bg-slate-50 text-slate-700 border border-slate-300 rounded-xl text-xs font-bold transition-all cursor-pointer shadow-xs"
            title="Imprimir el cuadro comparativo en PDF"
          >
            <Printer className="w-4 h-4 text-slate-500" />
            <span className="hidden sm:inline">Imprimir</span>
          </button>
        </div>
      </div>

      {/* Tira 2: PANEL DE PROGRAMACIÓN A COMITÉ DE CONTRATACIÓN (JUEVES) Y BLOQUEO STAND BY */}
      {isLockedByStandBy && comiteAsignacion ? (
        <div className="bg-gradient-to-r from-amber-950 via-slate-900 to-amber-950 text-white rounded-2xl p-4 border-2 border-amber-400 shadow-md flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-amber-400 text-slate-950 flex items-center justify-center font-black shrink-0">
              <Lock className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <span className="px-2.5 py-0.5 rounded-full bg-amber-400 text-slate-950 text-[10px] font-black uppercase">
                  {comiteAsignacion.estado === 'adjudicado'
                    ? 'ADJUDICADO EN COMITÉ DE CONTRATACIÓN'
                    : 'CUADRO EN STAND BY (BLOQUEADO PARA EDICIÓN)'}
                </span>
                <span className="text-xs font-bold text-amber-200">
                  Asignado a Semana {comiteAsignacion.semanaNumero} · {comiteAsignacion.fechaJuevesTexto}
                </span>
              </div>
              <p className="text-xs text-slate-200 mt-1">
                Este cuadro comparativo ya fue asignado al Comité de Contratación del jueves y <strong>no puede editarse</strong>. Si en el Comité del jueves se decide <strong>No Adjudicar</strong>, se desbloqueará automáticamente para permitir modificaciones.
              </p>
              <div className="text-[10.5px] text-amber-300/90 mt-1">
                Notificados con PDF: Ana Denise de la Ossa (adelaossa@aed.com.co) · Álvaro Verjel Ortiz (averjel@aed.com.co) · Julio Ribon (jribon@aed.com.co) / Emiro Sanchez (esanchez@aed.com.co) · Alberto Bastidas (abastidas@aed.com.co)
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap shrink-0">
            <button
              type="button"
              onClick={() => printCuadroComparativoPreComitePdf(activeRequerimiento, budget)}
              className="px-3.5 py-2 bg-white/10 hover:bg-white/20 text-white rounded-xl text-xs font-bold border border-white/20 cursor-pointer flex items-center gap-1.5"
            >
              <Printer className="w-3.5 h-3.5 text-amber-300" />
              PDF Cuadro Comité
            </button>
          </div>
        </div>
      ) : (
        <div className="bg-gradient-to-r from-[#0f2340] via-[#1a3560] to-[#0f2340] text-white rounded-2xl p-4 border border-blue-800 shadow-sm flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="px-2.5 py-0.5 rounded-full bg-amber-400 text-slate-950 text-[10px] font-black uppercase">
                COORDINACIÓN DE COMPRAS · MAYRA MARMOLEJO (mmarmolejo@aed.com.co)
              </span>
              {comiteAsignacion?.estado === 'no_adjudicado' && (
                <span className="px-2.5 py-0.5 rounded-full bg-emerald-500 text-slate-950 text-[10px] font-black flex items-center gap-1">
                  <Unlock className="w-3 h-3" />
                  DESBLOQUEADO TRAS NO ADJUDICACIÓN EN SEMANA {comiteAsignacion.semanaNumero} · LISTO PARA EDITAR Y REPROGRAMAR
                </span>
              )}
            </div>
            <h4 className="text-sm font-black text-white flex items-center gap-2">
              <Calendar className="w-4 h-4 text-amber-300" />
              Asignar Cuadro Comparativo Completo al Comité de Contratación de los Jueves (1 Clic)
            </h4>
            <p className="text-xs text-blue-100/90">
              Selecciona la <strong>Semana del Año y Fecha del Jueves</strong>. Al asignarlo, el cuadro pasará a estado <strong>Stand By (no editable)</strong> y se enviará en PDF a <strong>Ana Denise de la Ossa</strong>, <strong>Álvaro Verjel Ortiz</strong>, <strong>Julio Ribon / Emiro Sanchez</strong> y <strong>Alberto Bastidas</strong>.
            </p>
          </div>

          <div className="flex flex-wrap sm:flex-nowrap items-center gap-2 shrink-0">
            <select
              value={selectedSemanaComiteKey}
              onChange={e => setSelectedSemanaComiteKey(e.target.value)}
              className="px-3 py-2 bg-white text-slate-900 rounded-xl text-xs font-black border border-amber-300 focus:outline-none focus:ring-2 focus:ring-amber-400 cursor-pointer"
            >
              {semanasJueves2026.map(sem => (
                <option key={sem.semanaKey} value={sem.semanaKey}>
                  Semana {sem.semanaNumero} ({sem.fechaJuevesCorto}) · {sem.fechaJuevesTexto}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={handleAsignarAComiteSemana}
              className="px-4 py-2.5 bg-amber-400 hover:bg-amber-300 text-slate-950 rounded-xl text-xs font-black transition-all cursor-pointer flex items-center gap-1.5 shadow-sm active:scale-95 whitespace-nowrap"
            >
              <Send className="w-3.5 h-3.5" />
              Asignar a Semana y Poner en Stand By (PDF + Correo)
            </button>
          </div>
        </div>
      )}

      {/* Barra de control para fijar o auto-ocultar los paneles superiores */}
      <div className="flex items-center justify-between pt-0.5 text-[11px] text-slate-500">
        <span className="hidden sm:inline">
          {isTopChromePinned
            ? 'Paneles superiores fijados en pantalla.'
            : 'Modo enfoque activo: al bajar el cursor al cuadro comparativo, estos paneles se ocultarán automáticamente.'}
        </span>
        <div className="flex items-center gap-2 ml-auto">
          <button
            type="button"
            onClick={() => {
              setIsTopChromePinned(prev => {
                const next = !prev;
                if (!next) setIsTopChromeOpen(false);
                else setIsTopChromeOpen(true);
                return next;
              });
            }}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-colors cursor-pointer ${
              isTopChromePinned
                ? 'bg-blue-50 text-[#1a3560] border-blue-300 hover:bg-blue-100'
                : 'bg-slate-100 text-slate-700 border-slate-300 hover:bg-slate-200'
            }`}
            title={isTopChromePinned ? 'Activar ocultamiento automático de banners' : 'Fijar banners en pantalla'}
          >
            {isTopChromePinned ? (
              <>
                <PinOff className="w-3.5 h-3.5 text-blue-700" />
                <span>Auto-ocultar paneles</span>
              </>
            ) : (
              <>
                <Pin className="w-3.5 h-3.5 text-slate-600" />
                <span>Fijar paneles</span>
              </>
            )}
          </button>

          {!isTopChromePinned && (
            <button
              type="button"
              onClick={() => setIsTopChromeOpen(false)}
              className="inline-flex items-center gap-1 px-2.5 py-1 bg-[#1a3560] hover:bg-[#0f2340] text-white rounded-lg text-[11px] font-bold transition-colors cursor-pointer"
              title="Ocultar ahora para ver el cuadro comparativo a pantalla completa"
            >
              <ChevronUp className="w-3.5 h-3.5" />
              <span>Ocultar</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );

  return (
    <div className="w-full text-slate-800 animate-fade-in">
      {/* Inputs ocultos siempre montados para permitir carga de Excel/Propuestas incluso con los banners ocultos */}
      <input
        type="file"
        ref={fileInputRef}
        onChange={handleFileImportChange}
        accept=".xlsx, .xls"
        className="hidden"
      />
      <input
        type="file"
        ref={propuestaFileInputRef}
        onChange={handlePropuestaFileSelected}
        accept=".pdf, .doc, .docx, .xlsx, .xls"
        className="hidden"
      />
      <input
        type="file"
        ref={adicionalFileInputRef}
        onChange={handleAdicionalFileSelected}
        accept=".pdf, .doc, .docx, .zip, .rar, .dwg, .xlsx, .xls, .png, .jpg"
        className="hidden"
      />

      {/* PANELES SUPERIORES (Navbar + Encabezado + Comité): Auto-ocultables por defecto */}
      {isTopChromePinned ? (
        <div className="bg-white border-b border-slate-200 shadow-xs">
          {navbarSlot}
          {topBannersContent}
        </div>
      ) : (
        <>
          {/* Zona sensible en el borde superior de la ventana para revelar los paneles al acercar el cursor */}
          <div
            onMouseEnter={showTopChrome}
            className="fixed top-0 left-0 right-0 h-2.5 z-40"
          />

          {/* Pestaña discreta centrada en el borde superior cuando los paneles están ocultos */}
          {!isTopChromeOpen && (
            <div
              onMouseEnter={showTopChrome}
              className="fixed top-0 left-1/2 -translate-x-1/2 z-40"
            >
              <button
                type="button"
                onClick={showTopChrome}
                className="flex items-center gap-2 px-4 py-1 bg-[#1a3560]/95 hover:bg-[#0f2340] text-white text-[11px] font-black rounded-b-xl shadow-md border-x border-b border-blue-400/40 backdrop-blur-md transition-all cursor-pointer"
                title="Acercar el cursor o hacer clic para desplegar la barra de módulos, acciones y panel de Comité"
              >
                <ChevronDown className="w-3.5 h-3.5 text-amber-300" />
                <span>Menú de Módulos · Acciones · Comité</span>
                <span className="px-1.5 py-0.2 rounded bg-white/15 font-mono text-[10px] text-amber-200">
                  {activeRequerimiento.consecutivoCodigo}
                </span>
              </button>
            </div>
          )}

          {/* Cajón desplegable flotante con Navbar + Tira 1 + Tira 2 */}
          <div
            ref={topChromeRef}
            onMouseEnter={showTopChrome}
            onMouseLeave={scheduleHideTopChrome}
            className={`fixed top-0 left-0 right-0 z-50 bg-white/98 backdrop-blur-md shadow-2xl border-b-2 border-[#1a3560]/30 transition-transform duration-300 ease-out max-h-[85vh] overflow-y-auto ${
              isTopChromeOpen ? 'translate-y-0' : '-translate-y-full pointer-events-none'
            }`}
          >
            {navbarSlot}
            {topBannersContent}
          </div>
        </>
      )}

      {/* CONTENEDOR PRINCIPAL DEL CUADRO COMPARATIVO (MÁXIMO PROTAGONISMO) */}
      <div
        onMouseDown={() => {
          if (!isTopChromePinned && isTopChromeOpen) {
            setIsTopChromeOpen(false);
          }
        }}
        className={`max-w-full mx-auto px-2 sm:px-4 space-y-3 ${
          isTopChromePinned ? 'py-3' : 'pt-7 pb-3'
        }`}
      >

      {/* Import Notification Banner */}
      {importNotification && (
        <div
          className={`p-3.5 rounded-xl border flex items-center justify-between gap-3 text-xs animate-fade-in ${
            importNotification.type === 'success'
              ? 'bg-emerald-50 border-emerald-300 text-emerald-950 font-medium'
              : 'bg-red-50 border-red-300 text-red-950 font-medium'
          }`}
        >
          <div className="flex items-center gap-2">
            {importNotification.type === 'success' ? (
              <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
            ) : (
              <AlertTriangle className="w-5 h-5 text-red-600 shrink-0" />
            )}
            <span>{importNotification.message}</span>
          </div>
          <button
            type="button"
            onClick={() => setImportNotification(null)}
            className="text-slate-400 hover:text-slate-700 text-sm font-bold px-1.5 cursor-pointer"
          >
            ×
          </button>
        </div>
      )}

      {/* Warning banner if not approved yet */}
      {!isApproved && (
        <div className="bg-amber-50 border border-amber-200 rounded-xl p-3.5 text-xs text-amber-900 flex items-center gap-2">
          <Info className="w-4 h-4 text-amber-600 shrink-0" />
          <span>
            <strong>Nota:</strong> Este requerimiento aún está en proceso de autorización. Puedes simular cotizaciones o revisarlo desde la pestaña <strong>3. Requerimiento</strong> en la barra superior.
          </span>
        </div>
      )}

      {/* Expediente y Documentación de Proponentes (Módulo Aislado del Cuadro) */}
      {showExpedienteAislado && (
        <div className="bg-white rounded-2xl border-2 border-blue-200 shadow-md p-5 space-y-4 animate-scaleIn">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-700 flex items-center justify-center font-bold">
                <FolderOpen className="w-5 h-5" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="text-sm font-black text-[#1a3560] uppercase tracking-wide">
                    Expediente Documental y Datos Legales de Proponentes
                  </h3>
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-100 text-blue-800">
                    Módulo Aislado del Cuadro Comparativo
                  </span>
                </div>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Espacio aislado para gestión documental profunda: propuestas económicas obligatorias, contactos comerciales, correos para minuta y anexos técnicos.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setShowExpedienteAislado(false)}
              className="self-end sm:self-center px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-1"
            >
              <span>Ocultar Expediente Aislado</span>
              <span className="text-slate-400">✕</span>
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
            {proponentes.map((prop, idx) => {
              const res = calculations.propResults.find(r => r.propId === prop.id);
              const isBest = prop.id === calculations.bestPropId && (res?.totalOferta || 0) > 0;
              const hasPropuesta = Boolean(prop.propuestaEconomica);
              const docsCount = prop.documentosAdicionales?.length || 0;
              const insumosCount = new Set([
                ...Object.keys(prop.cotizaciones || {}),
                ...Object.keys(prop.cotizacionesInstalacion || {})
              ]).size;

              return (
                <div
                  key={prop.id}
                  className={`rounded-2xl p-4 border transition-all flex flex-col justify-between relative shadow-xs ${
                    isBest
                      ? 'bg-gradient-to-b from-emerald-50/60 to-white border-emerald-400 ring-2 ring-emerald-400/30'
                      : 'bg-slate-50/70 border-slate-200 hover:border-slate-300'
                  }`}
                >
                  {isBest && (
                    <div className="absolute -top-2.5 right-4 px-2.5 py-0.5 rounded-full bg-emerald-600 text-white text-[10px] font-black uppercase tracking-wider shadow-xs flex items-center gap-1 z-10">
                      <Award className="w-3 h-3 text-amber-300" />
                      Mejor Oferta
                    </div>
                  )}

                  <div className="space-y-3">
                    {/* Header Tag and Type */}
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] font-black uppercase text-slate-400 tracking-wider">
                        Proponente #{idx + 1}
                      </span>
                      <div className="flex items-center gap-1">
                        <span className="text-[9.5px] font-bold px-2 py-0.5 rounded bg-slate-200/80 text-slate-700">
                          {prop.tipoContrato}
                        </span>
                        <button
                          type="button"
                          onClick={() => setSelectedPropForModal(prop.id)}
                          className="p-1 text-slate-400 hover:text-blue-700 hover:bg-slate-200 rounded transition-colors cursor-pointer"
                          title="Editar ficha completa y documentos"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    {/* Company Name and NIT */}
                    <div>
                      <h4 className="text-sm font-black text-slate-900 truncate" title={prop.nombre}>
                        {prop.nombre || `Proponente ${idx + 1}`}
                      </h4>
                      <p className="text-[11px] text-slate-500 font-mono mt-0.5">
                        NIT: {prop.nit ? prop.nit : <span className="italic text-slate-400">Sin registrar</span>}
                      </p>
                    </div>

                    {/* Contact and Notification Email inputs */}
                    <div className="p-2.5 bg-white rounded-xl border border-slate-200 space-y-2 text-xs">
                      {/* Contact Name */}
                      <div className="space-y-0.5">
                        <label className="text-[10px] font-bold text-slate-500 uppercase flex items-center gap-1">
                          <User className="w-3 h-3 text-blue-600 shrink-0" />
                          Contacto Comercial / Técnico:
                        </label>
                        <input
                          type="text"
                          value={prop.contactoNombre || ''}
                          onChange={e => handleUpdateProponenteMeta(prop.id, 'contactoNombre', e.target.value)}
                          placeholder="Nombre del contacto"
                          className="w-full px-2 py-1 bg-slate-50 text-slate-800 text-[11px] rounded-lg border border-slate-200 focus:border-blue-500 focus:bg-white focus:ring-1 focus:ring-blue-500 font-medium transition-colors"
                          title="Nombre del representante o contacto del proponente"
                        />
                      </div>

                      {/* Notification Email (for Contract Minuta) */}
                      <div className="space-y-0.5">
                        <label className="text-[10px] font-bold text-slate-500 uppercase flex items-center gap-1">
                          <Mail className="w-3 h-3 text-blue-600 shrink-0" />
                          Correo Notificación (Minuta):
                        </label>
                        <input
                          type="email"
                          value={prop.emailNotificacion || ''}
                          onChange={e => handleUpdateProponenteMeta(prop.id, 'emailNotificacion', e.target.value)}
                          placeholder="correo@notificacion.com"
                          className="w-full px-2 py-1 bg-slate-50 text-slate-800 text-[11px] rounded-lg border border-slate-200 focus:border-blue-500 focus:bg-white focus:ring-1 focus:ring-blue-500 font-mono transition-colors"
                          title="Correo electrónico oficial para envío de información o la minuta del contrato"
                        />
                      </div>
                    </div>

                    {/* Document Buttons & Status */}
                    <div className="space-y-2 pt-1">
                      
                      {/* 1. Propuesta Económica (OBLIGATORIO) */}
                      <div className={`p-2.5 rounded-xl border transition-all ${
                        hasPropuesta
                          ? 'bg-emerald-50/70 border-emerald-300 text-emerald-950'
                          : 'bg-amber-50/80 border-amber-300 text-amber-950 ring-1 ring-amber-400/30'
                      }`}>
                        <div className="flex items-center justify-between text-[11px] font-bold mb-1">
                          <span className="flex items-center gap-1">
                            <FileText className={`w-3.5 h-3.5 ${hasPropuesta ? 'text-emerald-700' : 'text-amber-700'}`} />
                            Propuesta Económica
                          </span>
                          <span className={`text-[9.5px] px-1.5 py-0.2 rounded font-extrabold uppercase ${
                            hasPropuesta
                              ? 'bg-emerald-200 text-emerald-900'
                              : 'bg-red-500 text-white animate-pulse'
                          }`}>
                            {hasPropuesta ? '✓ Cargada' : 'Obligatorio'}
                          </span>
                        </div>

                        {hasPropuesta ? (
                          <div className="flex items-center justify-between text-[10.5px] text-slate-600 bg-white/80 p-1.5 rounded-lg border border-emerald-200">
                            <span className="truncate max-w-[140px] font-medium" title={prop.propuestaEconomica?.nombre}>
                              {prop.propuestaEconomica?.nombre}
                            </span>
                            <div className="flex items-center gap-1 shrink-0 ml-1">
                              <button
                                type="button"
                                onClick={() => handleDownloadDocumento(prop.propuestaEconomica!, prop.nombre)}
                                className="p-1 text-emerald-800 hover:bg-emerald-100 rounded transition-colors cursor-pointer"
                                title="Descargar propuesta económica cargada"
                              >
                                <Download className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleRemovePropuesta(prop.id)}
                                className="p-1 text-red-600 hover:bg-red-50 rounded transition-colors cursor-pointer"
                                title="Eliminar archivo"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => handleTriggerUploadPropuesta(prop.id)}
                            className="w-full py-1.5 px-2 bg-emerald-700 hover:bg-emerald-600 text-white rounded-lg text-[10.5px] font-black transition-all flex items-center justify-center gap-1.5 cursor-pointer shadow-xs active:scale-95"
                          >
                            <FileUp className="w-3.5 h-3.5" />
                            Subir Propuesta Económica (Obligatorio)
                          </button>
                        )}
                      </div>

                      {/* 2. Documentos Adicionales (Manuales / Especificaciones Técnicas) */}
                      <div className="p-2.5 rounded-xl bg-purple-50/60 border border-purple-200 text-purple-950 space-y-1.5">
                        <div className="flex items-center justify-between text-[11px] font-bold">
                          <span className="flex items-center gap-1 text-purple-900">
                            <Paperclip className="w-3.5 h-3.5 text-purple-700" />
                            Manuales y Espec. Técnicas
                          </span>
                          <span className="text-[9.5px] px-1.5 py-0.2 rounded bg-purple-200 text-purple-900 font-extrabold">
                            {docsCount} {docsCount === 1 ? 'doc' : 'docs'}
                          </span>
                        </div>

                        {/* Chips for additional documents */}
                        {docsCount > 0 && (
                          <div className="space-y-1 max-h-20 overflow-y-auto">
                            {prop.documentosAdicionales?.map(doc => (
                              <div
                                key={doc.id}
                                className="flex items-center justify-between text-[10px] bg-white p-1 rounded-md border border-purple-200/70"
                              >
                                <span className="truncate max-w-[130px] font-medium text-slate-700" title={doc.nombre}>
                                  {doc.nombre}
                                </span>
                                <div className="flex items-center gap-1 shrink-0">
                                  <button
                                    type="button"
                                    onClick={() => handleDownloadDocumento(doc, prop.nombre)}
                                    className="text-purple-700 hover:text-purple-950 p-0.5 cursor-pointer"
                                    title="Descargar"
                                  >
                                    <Download className="w-3 h-3" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleRemoveDocumentoAdicional(prop.id, doc.id)}
                                    className="text-red-500 hover:text-red-700 p-0.5 cursor-pointer"
                                    title="Eliminar"
                                  >
                                    <Trash2 className="w-3 h-3" />
                                  </button>
                                </div>
                              </div>
                            ))}
                          </div>
                        )}

                        <button
                          type="button"
                          onClick={() => handleTriggerUploadAdicional(prop.id)}
                          className="w-full py-1.5 px-2 bg-purple-700 hover:bg-purple-600 text-white rounded-lg text-[10.5px] font-bold transition-all flex items-center justify-center gap-1.5 cursor-pointer active:scale-95 shadow-xs"
                        >
                          <Paperclip className="w-3.5 h-3.5" />
                          + Subir Manuales / Espec. Técnicas
                        </button>
                      </div>

                      {/* 3. Formulario Excel */}
                      <div className="flex items-center justify-between pt-1 text-[11px] text-slate-500">
                        <span className="text-[10px] text-slate-500">
                          {insumosCount > 0 ? (
                            <strong className="text-emerald-700">✓ {insumosCount} cotizados</strong>
                          ) : (
                            <span className="italic text-slate-400">Sin cotizaciones</span>
                          )}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleTriggerImport(prop.id)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 bg-blue-50 hover:bg-blue-100 text-blue-800 rounded-lg text-[10.5px] font-bold border border-blue-200 transition-colors cursor-pointer"
                          title={`Subir archivo Excel diligenciado para ${prop.nombre}`}
                        >
                          <FileUp className="w-3 h-3 text-blue-700" />
                          {insumosCount > 0 ? 'Reemplazar Excel' : 'Cargar Formulario Excel'}
                        </button>
                      </div>

                    </div>

                    {/* Offer Totals */}
                    <div className="pt-2 border-t border-slate-100">
                      <span className="text-[10px] text-slate-400 uppercase font-bold block">
                        Valor Total Oferta (S+I)
                      </span>
                      <div className="text-lg font-black font-mono tracking-tight text-[#1a3560]">
                        {fmtMoney(res?.totalOferta || 0)}
                      </div>
                    </div>
                  </div>

                  {/* Card Footer: Costo Directo & Ficha Detallada */}
                  <div className="pt-3 border-t border-slate-100 mt-3 flex items-center justify-between text-[11px] text-slate-500">
                    <div>
                      <span>Costo Directo: </span>
                      <strong className="font-mono text-slate-800">{fmtMoney(res?.totalDirecto || 0)}</strong>
                    </div>
                    <button
                      type="button"
                      onClick={() => setSelectedPropForModal(prop.id)}
                      className="text-blue-700 hover:text-blue-900 font-bold hover:underline cursor-pointer text-[10.5px]"
                    >
                      Ficha y Anexos →
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Main Comparative Matrix — 3D Flip Card (Frente: Propuestas / Reverso: Análisis Diferenciador) */}
      <div style={{ perspective: '2200px' }}>
        <div
          className="grid transition-transform duration-700 ease-in-out"
          style={{
            transformStyle: 'preserve-3d',
            transform: showAnalisisDiferenciador ? 'rotateY(180deg)' : 'rotateY(0deg)'
          }}
        >
          {/* ================= CARA FRONTAL: VALORES DE PROPUESTAS ================= */}
          <div
            className={`col-start-1 row-start-1 bg-white rounded-2xl border border-slate-300 shadow-sm overflow-hidden ${
              showAnalisisDiferenciador ? 'pointer-events-none max-h-[calc(100vh-80px)]' : 'pointer-events-auto'
            }`}
            style={{ backfaceVisibility: 'hidden', WebkitBackfaceVisibility: 'hidden' }}
          >
            {/* Table Toolbar */}
            <div className="px-4 py-2.5 bg-slate-100/80 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
              <div className="flex flex-wrap items-center gap-2 font-bold text-slate-800">
                <button
                  type="button"
                  onClick={showTopChrome}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 bg-white hover:bg-blue-50 text-[#1a3560] border border-slate-300 rounded-lg text-[11px] font-black shadow-2xs transition-colors cursor-pointer"
                  title="Desplegar barra de módulos, acciones del cuadro y asignación a Comité"
                >
                  <PanelTop className="w-3.5 h-3.5 text-blue-700" />
                  <span>Menú / Paneles</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (isContractorRowPinned) {
                      setIsContractorRowPinned(false);
                      setIsContractorRowOpen(false);
                    } else {
                      setIsContractorRowPinned(true);
                      setIsContractorRowOpen(true);
                    }
                  }}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-black border shadow-2xs transition-colors cursor-pointer ${
                    isContractorRowPinned
                      ? 'bg-[#1a3560] text-white border-[#0f2340]'
                      : 'bg-white hover:bg-amber-50 text-slate-800 border-slate-300'
                  }`}
                  title={isContractorRowPinned ? 'Volver a ocultar automáticamente la fila de información del contratista' : 'Fijar visible la fila de información del contratista'}
                >
                  {isContractorRowPinned ? <PinOff className="w-3.5 h-3.5 text-amber-300" /> : <User className="w-3.5 h-3.5 text-blue-700" />}
                  <span>{isContractorRowPinned ? 'Auto-ocultar Info Contratistas' : 'Info Contratistas'}</span>
                </button>
                <Calculator className="w-4 h-4 text-blue-700" />
                <span>Matriz Comparativa ({proponentes.length} Proponentes)</span>
                {isSumInstMode && (
                  <span className="px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-900 border border-amber-300 font-black text-[10.5px] uppercase tracking-wide">
                    SUMINISTRO + INSTALACIÓN (2 BLOQUES)
                  </span>
                )}
                <span className="px-2.5 py-0.5 rounded-full bg-indigo-100 text-indigo-900 border border-indigo-200 font-mono text-[11px] font-black">
                  Presupuesto: {fmtMoney(calculations.totalPresupuesto)}
                </span>
                <span className="px-2.5 py-0.5 rounded-full bg-sky-100 text-sky-900 border border-sky-200 font-mono text-[11px] font-black">
                  Proyectado: {fmtMoney(calculations.totalProyectado)}
                </span>
                {calculations.totalReferencia > 0 && (
                  <span className="px-2.5 py-0.5 rounded-full bg-violet-100 text-violet-900 border border-violet-300 font-mono text-[11px] font-black">
                    Precio Ref.: {fmtMoney(calculations.totalReferencia)}
                  </span>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-2.5">
                <span className="text-[10.5px] font-bold px-2 py-0.5 rounded bg-blue-100 text-blue-900 border border-blue-200">
                  FRENTE · PROPUESTAS
                </span>
                <button
                  type="button"
                  onClick={() => setShowAnalisisDiferenciador(true)}
                  className="inline-flex items-center gap-2 px-3.5 py-2 bg-gradient-to-r from-indigo-700 via-purple-700 to-fuchsia-700 hover:from-indigo-600 hover:to-fuchsia-600 text-white rounded-xl text-xs font-black shadow-md transition-all cursor-pointer active:scale-95"
                  title="Voltear la tarjeta para ver el Análisis Diferenciador (Diferencia por Cantidad, Precio por Cantidad y Diferencia por Precio)"
                >
                  <RotateCcw className="w-4 h-4 text-amber-300" />
                  <span>Análisis Diferenciador (Voltear Tarjeta)</span>
                </button>
              </div>
            </div>

        {/* Scrollable Responsive Table */}
        <div className={`overflow-x-auto ${isTopChromePinned ? 'max-h-[64vh]' : 'max-h-[calc(100vh-115px)]'}`}>
          <table className="w-full text-xs border-collapse">
            <thead className="sticky top-0 z-20 bg-slate-800 text-white shadow-xs">
              {/* Row 1 Compacta (cuando la info del contratista está auto-oculta) */}
              {!isContractorRowVisible ? (
                <tr
                  onMouseEnter={showContractorRow}
                  className="border-b border-slate-700 bg-slate-900/95 cursor-pointer"
                  title="Acerca el cursor o haz clic para desplegar la información completa de los contratistas"
                >
                  <th
                    colSpan={4}
                    onClick={showContractorRow}
                    className="px-2.5 py-1.5 text-left bg-slate-950 border-r border-slate-700"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span className="px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 font-mono text-[10px] font-black border border-amber-500/30 shrink-0">
                          {activeRequerimiento.consecutivoCodigo}
                        </span>
                        <span className="text-[10.5px] font-bold text-slate-200 truncate">
                          {obra?.nombreObra || activeRequerimiento.obraNombre}
                        </span>
                      </div>
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-blue-900/80 text-blue-200 text-[9.5px] font-black shrink-0 border border-blue-500/40">
                        <ChevronDown className="w-3 h-3 text-amber-300" />
                        Info Contratistas
                      </span>
                    </div>
                  </th>
                  <th
                    colSpan={3}
                    onClick={showContractorRow}
                    className="px-2.5 py-1.5 bg-[#162a52] border-r border-indigo-400/50 text-left"
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-[10px] font-black text-indigo-200 uppercase">PRESUPUESTO</span>
                      <span className="font-mono font-black text-white text-[11px]">{fmtMoney(calculations.totalPresupuesto)}</span>
                    </div>
                  </th>
                  <th
                    colSpan={3}
                    onClick={showContractorRow}
                    className="px-2.5 py-1.5 bg-[#0c3547] border-r border-sky-400/60 text-left"
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-[10px] font-black text-sky-200 uppercase">PROYECTADO</span>
                      <span className="font-mono font-black text-sky-100 text-[11px]">{fmtMoney(calculations.totalProyectado)}</span>
                    </div>
                  </th>
                  <th
                    colSpan={2}
                    onClick={showContractorRow}
                    className="px-2.5 py-1.5 bg-[#3b1d5e] border-r-2 border-violet-400/70 text-left"
                    title="Precios de referencia de otro contrato y frente de trabajo (clic o acercar cursor para editar contrato y frente)"
                  >
                    <div className="flex items-center justify-between gap-1.5">
                      <span className="text-[10px] font-black text-violet-200 uppercase truncate">
                        {precioReferencia.contratoReferencia || precioReferencia.frenteTrabajoReferencia
                          ? `REF: ${precioReferencia.contratoReferencia || precioReferencia.frenteTrabajoReferencia}`
                          : 'PRECIO REF.'}
                      </span>
                      <span className="font-mono font-black text-amber-200 text-[11px] shrink-0">
                        {fmtMoney(calculations.totalReferencia)}
                      </span>
                    </div>
                  </th>
                  {proponentes.map((prop, propIdx) => {
                    const res = calculations.propResults.find(r => r.propId === prop.id);
                    const isBest = prop.id === calculations.bestPropId && (res?.totalOferta || 0) > 0;
                    const isAdj = prop.id === adjudicacionState?.proponenteId;
                    return (
                      <th
                        key={prop.id}
                        colSpan={propColSpan}
                        onClick={showContractorRow}
                        className={`px-2.5 py-1.5 border-r text-left ${
                          isAdj
                            ? 'bg-[#06422d] border-emerald-400'
                            : isBest
                            ? 'bg-[#093327] border-emerald-500/60'
                            : propIdx % 2 === 0
                            ? 'bg-slate-800 border-slate-700'
                            : 'bg-slate-900 border-slate-700'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <span className="text-[9.5px] text-blue-300 font-black shrink-0">#{propIdx + 1}</span>
                            <span className="text-[11px] font-black text-white truncate">
                              {prop.nombre || `Proponente ${propIdx + 1}`}
                            </span>
                            {isAdj ? (
                              <span className="px-1.5 py-0.2 rounded-full bg-emerald-500 text-white text-[8.5px] font-black uppercase shrink-0">
                                ★ Adj
                              </span>
                            ) : isBest ? (
                              <span className="px-1.5 py-0.2 rounded-full bg-emerald-600 text-white text-[8.5px] font-black uppercase shrink-0">
                                ✓ Mejor
                              </span>
                            ) : null}
                          </div>
                          <span className="font-mono font-black text-amber-300 text-[11px] shrink-0">
                            {fmtMoney(res?.totalOferta || 0)}
                          </span>
                        </div>
                      </th>
                    );
                  })}
                </tr>
              ) : (
              /* Row 1 Expandida: Proponent Header Cards with Inputs */
              <tr
                ref={contractorRowRef}
                onMouseEnter={showContractorRow}
                onMouseLeave={scheduleHideContractorRow}
                className="border-b border-slate-700"
              >
                <th
                  colSpan={4}
                  className="p-3 text-left bg-slate-900 border-r border-slate-700 text-xs text-slate-200 align-top"
                >
                  <div className="space-y-2 max-w-[420px]">
                    <div className="flex items-center justify-between gap-1">
                      <span className="px-2 py-0.5 rounded bg-amber-500/20 text-amber-300 font-mono text-[11px] font-black border border-amber-500/30">
                        {activeRequerimiento.consecutivoCodigo}
                      </span>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => setIsContractorRowPinned(prev => !prev)}
                          className={`px-1.5 py-0.5 rounded text-[9.5px] font-bold flex items-center gap-1 border cursor-pointer transition-colors ${
                            isContractorRowPinned
                              ? 'bg-amber-400 text-slate-950 border-amber-300'
                              : 'bg-white/10 hover:bg-white/20 text-slate-200 border-white/20'
                          }`}
                          title={isContractorRowPinned ? 'Auto-ocultar al bajar a los precios' : 'Fijar visible esta fila'}
                        >
                          {isContractorRowPinned ? <PinOff className="w-2.5 h-2.5" /> : <Pin className="w-2.5 h-2.5" />}
                          {isContractorRowPinned ? 'Auto-ocultar' : 'Fijar'}
                        </button>
                        {!isContractorRowPinned && (
                          <button
                            type="button"
                            onClick={() => setIsContractorRowOpen(false)}
                            className="px-1.5 py-0.5 rounded bg-white/10 hover:bg-white/20 text-slate-200 text-[9.5px] font-bold flex items-center gap-0.5 border border-white/20 cursor-pointer"
                            title="Contraer fila de información del contratista"
                          >
                            <ChevronUp className="w-2.5 h-2.5" />
                            Ocultar
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="text-[10px] text-slate-400 font-bold uppercase truncate">
                      {obra?.nombreObra || activeRequerimiento.obraNombre}
                    </div>

                    <div>
                      <span className="text-[9.5px] font-bold text-blue-300 uppercase block tracking-wider">
                        Objeto del Contrato:
                      </span>
                      <p className="text-[11px] font-semibold text-slate-100 line-clamp-2" title={activeRequerimiento.objetoContrato || activeRequerimiento.nombre}>
                        {activeRequerimiento.objetoContrato || activeRequerimiento.nombre}
                      </p>
                    </div>

                    {activeRequerimiento.alcance && (
                      <div>
                        <span className="text-[9.5px] font-bold text-purple-300 uppercase block tracking-wider">
                          Alcance del Contrato:
                        </span>
                        <p className="text-[10.5px] text-slate-300 line-clamp-2" title={activeRequerimiento.alcance}>
                          {activeRequerimiento.alcance}
                        </p>
                      </div>
                    )}

                    <div className="pt-1 flex items-center gap-1.5 border-t border-slate-800">
                      <button
                        type="button"
                        onClick={() => setShowExpedienteAislado(prev => !prev)}
                        className="px-2 py-1 bg-blue-900 hover:bg-blue-800 text-blue-200 hover:text-white rounded text-[10px] font-bold flex items-center gap-1 border border-blue-700/60 transition-colors cursor-pointer"
                        title="Ver o aislar el expediente documental de proponentes"
                      >
                        <FolderOpen className="w-3 h-3 text-blue-400" />
                        {showExpedienteAislado ? 'Ocultar Expediente' : 'Expediente Aislado'}
                      </button>
                      <button
                        type="button"
                        onClick={handleAddProponente}
                        className="px-2 py-1 bg-emerald-800 hover:bg-emerald-700 text-emerald-200 hover:text-white rounded text-[10px] font-bold flex items-center gap-1 border border-emerald-600/60 transition-colors cursor-pointer"
                        title="Agregar nueva columna de proponente"
                      >
                        <Plus className="w-3 h-3 text-emerald-400" />
                        + Proponente
                      </button>
                    </div>
                  </div>
                </th>

                {/* PRESUPUESTO REFERENCE HEADER GROUP */}
                <th
                  colSpan={3}
                  className="p-3 text-left bg-[#162a52] border-r border-indigo-400/50 align-top min-w-[260px]"
                >
                  <div className="space-y-2 h-full flex flex-col justify-between">
                    <div>
                      <div className="flex items-center justify-between gap-1 pb-1 border-b border-indigo-400/30">
                        <span className="text-[10.5px] font-black text-indigo-200 uppercase tracking-wider">
                          PRESUPUESTO
                        </span>
                        <span className="px-1.5 py-0.5 rounded bg-indigo-500/30 text-indigo-100 text-[9px] font-black uppercase border border-indigo-400/40">
                          BASE ADPRO
                        </span>
                      </div>
                      <p className="text-[10.5px] text-indigo-100/80 font-normal mt-2 leading-snug">
                        Cantidades, valores unitarios y totales del presupuesto inicial del proyecto. Los ítems no presupuestados se muestran en $0.
                      </p>
                    </div>
                    <div className="pt-2 border-t border-indigo-400/30">
                      <span className="text-[9.5px] text-indigo-300 font-bold uppercase block">
                        Total Presupuestado:
                      </span>
                      <span className="font-mono font-black text-white text-sm">
                        {fmtMoney(calculations.totalPresupuesto)}
                      </span>
                    </div>
                  </div>
                </th>

                {/* PROYECTADO REFERENCE HEADER GROUP */}
                <th
                  colSpan={3}
                  className="p-3 text-left bg-[#0c3547] border-r border-sky-400/60 align-top min-w-[260px]"
                >
                  <div className="space-y-2 h-full flex flex-col justify-between">
                    <div>
                      <div className="flex items-center justify-between gap-1 pb-1 border-b border-sky-400/30">
                        <span className="text-[10.5px] font-black text-sky-200 uppercase tracking-wider">
                          PROYECTADO
                        </span>
                        <span className="px-1.5 py-0.5 rounded bg-sky-500/30 text-sky-100 text-[9px] font-black uppercase border border-sky-400/40">
                          PROYECCIÓN BASE
                        </span>
                      </div>
                      <p className="text-[10.5px] text-sky-100/80 font-normal mt-2 leading-snug">
                        Cantidades, valores unitarios y totales proyectados aprobados para control de costos.
                      </p>
                    </div>
                    <div className="pt-2 border-t border-sky-400/30 space-y-0.5">
                      <span className="text-[9.5px] text-sky-300 font-bold uppercase block">
                        Total Proyectado:
                      </span>
                      <span className="font-mono font-black text-sky-100 text-sm block">
                        {fmtMoney(calculations.totalProyectado)}
                      </span>
                      {calculations.totalPresupuesto > 0 && (
                        <span className={`text-[9.5px] font-mono font-bold block ${
                          calculations.totalProyectado - calculations.totalPresupuesto > 0.01
                            ? 'text-rose-300'
                            : 'text-emerald-300'
                        }`}>
                          vs Ppto: {calculations.totalProyectado - calculations.totalPresupuesto > 0 ? '+' : ''}
                          {fmtMoney(calculations.totalProyectado - calculations.totalPresupuesto)}
                        </span>
                      )}
                    </div>
                  </div>
                </th>

                {/* PRECIOS DE REFERENCIA (OTRO CONTRATO / FRENTE DE TRABAJO) */}
                <th
                  colSpan={2}
                  className="p-3 text-left bg-[#3b1d5e] border-r-2 border-violet-400/70 align-top min-w-[280px]"
                >
                  <div className="space-y-2 h-full flex flex-col justify-between">
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-1 pb-1 border-b border-violet-400/30">
                        <span className="text-[10.5px] font-black text-violet-200 uppercase tracking-wider">
                          PRECIOS DE REFERENCIA
                        </span>
                        <span className="px-1.5 py-0.5 rounded bg-violet-500/30 text-violet-100 text-[9px] font-black uppercase border border-violet-400/40">
                          OTRO CONTRATO
                        </span>
                      </div>

                      <div className="space-y-1 pt-0.5">
                        <label className="text-[9px] text-violet-200 font-bold uppercase block">
                          Contrato de Referencia:
                        </label>
                        <input
                          type="text"
                          value={precioReferencia.contratoReferencia}
                          onChange={e => handleUpdatePrecioReferenciaMeta('contratoReferencia', e.target.value)}
                          placeholder="Ej: CTO-114-008 / Etapa anterior"
                          className="w-full px-2 py-1 bg-white/10 hover:bg-white/20 focus:bg-white focus:text-slate-900 text-white text-[11px] font-bold rounded border border-violet-400/40 focus:border-amber-300 outline-none placeholder:text-violet-300/60"
                        />
                      </div>

                      <div className="space-y-1">
                        <label className="text-[9px] text-violet-200 font-bold uppercase block">
                          Frente de Trabajo / Obra:
                        </label>
                        <input
                          type="text"
                          value={precioReferencia.frenteTrabajoReferencia}
                          onChange={e => handleUpdatePrecioReferenciaMeta('frenteTrabajoReferencia', e.target.value)}
                          placeholder="Ej: Baia Kristal - Etapa 3 / Kala 2"
                          className="w-full px-2 py-1 bg-white/10 hover:bg-white/20 focus:bg-white focus:text-slate-900 text-white text-[11px] font-semibold rounded border border-violet-400/40 focus:border-amber-300 outline-none placeholder:text-violet-300/60"
                        />
                      </div>
                    </div>

                    <div className="pt-2 border-t border-violet-400/30 space-y-0.5">
                      <span className="text-[9.5px] text-violet-200 font-bold uppercase block">
                        Total Precio Referencia:
                      </span>
                      <span className="font-mono font-black text-amber-200 text-sm block">
                        {fmtMoney(calculations.totalReferencia)}
                      </span>
                    </div>
                  </div>
                </th>

                {proponentes.map((prop, propIdx) => {
                  const res = calculations.propResults.find(r => r.propId === prop.id);
                  const isBest = prop.id === calculations.bestPropId && (res?.totalOferta || 0) > 0;
                  const isAdj = prop.id === adjudicacionState?.proponenteId;
                  const hasPropuesta = Boolean(prop.propuestaEconomica);
                  const docsCount = prop.documentosAdicionales?.length || 0;
                  const insumosCount = new Set([
                    ...Object.keys(prop.cotizaciones || {}),
                    ...Object.keys(prop.cotizacionesInstalacion || {})
                  ]).size;

                  return (
                    <th
                      key={prop.id}
                      colSpan={propColSpan}
                      className={`p-3 text-center border-r relative align-top transition-all ${
                        isAdj
                          ? 'bg-[#06422d] border-emerald-400 ring-2 ring-emerald-400'
                          : isBest
                          ? 'bg-[#093327] border-emerald-500/60'
                          : propIdx % 2 === 0
                          ? 'bg-slate-800 border-slate-700'
                          : 'bg-slate-850 bg-slate-900/90 border-slate-700'
                      }`}
                    >
                      <div className={`space-y-2 ${isSumInstMode ? 'max-w-[540px]' : 'max-w-[340px]'} mx-auto text-left`}>
                        {/* Top bar with tag & actions */}
                        <div className="flex items-center justify-between gap-1 pb-1 border-b border-white/10">
                          <div className="flex items-center gap-1.5">
                            <span className="text-[10px] text-blue-300 font-extrabold uppercase tracking-wide">
                              PROPONENTE #{propIdx + 1}
                            </span>
                            {prop.origenOferta === 'formulario_web' && (
                              <span
                                className="px-1.5 py-0.2 rounded-full bg-indigo-500/80 text-white text-[9px] font-black uppercase tracking-wider flex items-center gap-0.5"
                                title={prop.webReceiptCode ? `Recibido por Formulario Web · Radicado ${prop.webReceiptCode}` : 'Recibido por Formulario Web'}
                              >
                                <Globe className="w-2.5 h-2.5 text-amber-300" />
                                Web
                              </span>
                            )}
                            {isAdj ? (
                              <span className="px-1.5 py-0.2 rounded-full bg-emerald-500 text-white text-[9px] font-black uppercase tracking-wider flex items-center gap-0.5">
                                <Award className="w-2.5 h-2.5 text-amber-300" />
                                Adjudicado
                              </span>
                            ) : isBest ? (
                              <span className="px-1.5 py-0.2 rounded-full bg-emerald-600 text-white text-[9px] font-black uppercase tracking-wider flex items-center gap-0.5">
                                <Award className="w-2.5 h-2.5 text-amber-300" />
                                Mejor
                              </span>
                            ) : null}
                          </div>
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => setSelectedPropForModal(prop.id)}
                              className="p-1 text-blue-300 hover:text-white rounded hover:bg-white/10 transition-colors cursor-pointer"
                              title={`Abrir ficha integral y documentos de ${prop.nombre}`}
                            >
                              <ExternalLink className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleTriggerImport(prop.id)}
                              className="p-1 text-amber-300 hover:text-white rounded hover:bg-white/10 transition-colors cursor-pointer"
                              title={`Importar cotización Excel para ${prop.nombre}`}
                            >
                              <FileUp className="w-3.5 h-3.5" />
                            </button>
                            {proponentes.length > 2 && (
                              <button
                                type="button"
                                onClick={() => handleRemoveProponente(prop.id)}
                                className="p-1 text-red-400 hover:text-red-200 rounded hover:bg-white/10 transition-colors cursor-pointer"
                                title="Eliminar este proponente"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </div>

                        {/* Checkbox / Botón de Adjudicación */}
                        <div className="pt-0.5">
                          {isAdj ? (
                            <div className="p-1.5 rounded-lg bg-emerald-950 border border-emerald-400/80 flex items-center justify-between gap-1 shadow-xs">
                              <div className="flex items-center gap-1.5 text-emerald-300 font-black text-[10.5px]">
                                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                                <span>ADJUDICADO</span>
                              </div>
                              <button
                                type="button"
                                onClick={() => setIsAdjudicacionModalOpen(true)}
                                className="px-2 py-0.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded text-[9.5px] font-black tracking-wide flex items-center gap-1 cursor-pointer transition-colors shadow-xs"
                                title="Ver Acta de Adjudicación y Estado de Firmas"
                              >
                                Firmas ({firmasCompletadasCount}/4) →
                              </button>
                            </div>
                          ) : canAdjudicar ? (
                            <label className="flex items-center gap-2 p-1.5 rounded-lg bg-blue-950/70 hover:bg-emerald-950/80 border border-blue-400/50 hover:border-emerald-400 text-blue-100 hover:text-emerald-200 transition-colors cursor-pointer select-none">
                              <input
                                type="checkbox"
                                checked={false}
                                onChange={() => handleSelectAdjudicar(prop.id)}
                                className="w-4 h-4 rounded text-emerald-600 focus:ring-emerald-500 cursor-pointer shrink-0"
                              />
                              <span className="text-[10px] font-black tracking-wide">
                                🔘 Elegir para Adjudicar
                              </span>
                            </label>
                          ) : (
                            <div
                              className="flex items-center gap-1.5 p-1 rounded-lg bg-slate-900/60 border border-slate-700/60 text-slate-500 select-none cursor-not-allowed"
                              title={`Para adjudicar se requiere recibir o diligenciar mín. 3 propuestas (actual: ${propuestasRecibidasCount}/3)`}
                            >
                              <input
                                type="checkbox"
                                disabled
                                checked={false}
                                className="w-3.5 h-3.5 rounded opacity-40 cursor-not-allowed shrink-0"
                              />
                              <span className="text-[9.5px] font-semibold text-slate-400">
                                Adjudicar (Mín. 3 prop.: {propuestasRecibidasCount}/3)
                              </span>
                            </div>
                          )}
                        </div>

                        {/* Proponent Name Input */}
                        <div>
                          <input
                            type="text"
                            value={prop.nombre}
                            onChange={e => handleUpdateProponenteMeta(prop.id, 'nombre', e.target.value)}
                            placeholder={`Nombre Proponente ${propIdx + 1}`}
                            className="w-full px-2.5 py-1 bg-white/10 hover:bg-white/20 focus:bg-white focus:text-slate-900 text-white text-xs font-bold rounded-lg border border-white/20 focus:border-blue-400 transition-colors"
                            title="Nombre de la empresa proponente"
                          />
                        </div>

                        {/* NIT & Tipo Contrato */}
                        <div className="grid grid-cols-2 gap-1.5">
                          <div className="flex items-center gap-1 bg-white/5 px-2 py-0.5 rounded border border-white/10">
                            <span className="text-[9.5px] text-slate-400 font-bold shrink-0">NIT:</span>
                            <input
                              type="text"
                              value={prop.nit}
                              onChange={e => handleUpdateProponenteMeta(prop.id, 'nit', e.target.value)}
                              placeholder="900.xxx.xxx-x"
                              className="w-full bg-transparent text-white text-[10.5px] font-mono focus:outline-none"
                            />
                          </div>

                          <select
                            value={prop.tipoContrato}
                            onChange={e => handleUpdateProponenteMeta(prop.id, 'tipoContrato', e.target.value)}
                            className="w-full px-2 py-0.5 bg-slate-950 text-slate-200 text-[10px] font-semibold rounded border border-white/10 cursor-pointer"
                          >
                            <option value="TODO COSTO">TODO COSTO</option>
                            <option value="MANO DE OBRA">MANO DE OBRA</option>
                            <option value="SUM+INST">SUM+INST</option>
                          </select>
                        </div>

                        {/* Contact Person Input */}
                        <div className="flex items-center gap-1.5 bg-white/5 px-2 py-0.5 rounded border border-white/10">
                          <User className="w-3 h-3 text-blue-300 shrink-0" />
                          <input
                            type="text"
                            value={prop.contactoNombre || ''}
                            onChange={e => handleUpdateProponenteMeta(prop.id, 'contactoNombre', e.target.value)}
                            placeholder="Nombre Contacto Comercial/Técnico"
                            className="w-full bg-transparent text-white text-[10.5px] focus:outline-none placeholder:text-slate-400"
                            title="Nombre de la persona de contacto comercial o técnica"
                          />
                        </div>

                        {/* Correo Notificación (Minuta) Input */}
                        <div className="flex items-center gap-1.5 bg-white/5 px-2 py-0.5 rounded border border-white/10">
                          <Mail className="w-3 h-3 text-blue-300 shrink-0" />
                          <input
                            type="email"
                            value={prop.emailNotificacion || ''}
                            onChange={e => handleUpdateProponenteMeta(prop.id, 'emailNotificacion', e.target.value)}
                            placeholder="correo@notificacion.com (Minuta)"
                            className="w-full bg-transparent text-white text-[10.5px] font-mono focus:outline-none placeholder:text-slate-400"
                            title="Correo electrónico oficial para envío de información o la minuta del contrato"
                          />
                        </div>

                        {/* Document Action Buttons */}
                        <div className="pt-1 border-t border-white/10 space-y-1.5">
                          {/* Propuesta Económica (OBLIGATORIA) */}
                          {hasPropuesta ? (
                            <div className="flex items-center justify-between text-[10.5px] bg-emerald-950/70 border border-emerald-500/60 p-1.5 rounded-lg text-emerald-200">
                              <span className="truncate max-w-[170px] font-medium" title={prop.propuestaEconomica?.nombre}>
                                ✓ {prop.propuestaEconomica?.nombre}
                              </span>
                              <div className="flex items-center gap-1 shrink-0 ml-1">
                                <button
                                  type="button"
                                  onClick={() => handleDownloadDocumento(prop.propuestaEconomica!, prop.nombre)}
                                  className="p-0.5 text-emerald-300 hover:text-white rounded transition-colors cursor-pointer"
                                  title="Descargar propuesta económica cargada"
                                >
                                  <Download className="w-3 h-3" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleRemovePropuesta(prop.id)}
                                  className="p-0.5 text-red-400 hover:text-red-200 rounded transition-colors cursor-pointer"
                                  title="Eliminar archivo de propuesta"
                                >
                                  <Trash2 className="w-3 h-3" />
                                </button>
                              </div>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => handleTriggerUploadPropuesta(prop.id)}
                              className="w-full py-1.5 px-2 bg-amber-500 hover:bg-amber-400 text-slate-950 rounded-lg text-[10.5px] font-black transition-all flex items-center justify-center gap-1.5 cursor-pointer shadow-xs active:scale-95 animate-pulse"
                              title="¡OBLIGATORIO! Subir documento oficial de propuesta económica"
                            >
                              <FileText className="w-3.5 h-3.5" />
                              Subir Propuesta Económica (Oblig.)
                            </button>
                          )}

                          {/* Extra Docs + Excel import row */}
                          <div className="flex items-center justify-between gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleTriggerUploadAdicional(prop.id)}
                              className="flex-1 py-1 px-1.5 bg-white/10 hover:bg-white/20 text-purple-200 rounded text-[10px] font-bold flex items-center justify-center gap-1 transition-colors cursor-pointer"
                              title="Subir documentos adicionales (Manuales técnicos, especificaciones, etc.)"
                            >
                              <Paperclip className="w-3 h-3 text-purple-300" />
                              <span>+ Docs / Manuales</span>
                              {docsCount > 0 && (
                                <span className="px-1 py-0.2 rounded-full bg-purple-500 text-white text-[9px] font-black">
                                  {docsCount}
                                </span>
                              )}
                            </button>

                            <button
                              type="button"
                              onClick={() => handleTriggerImport(prop.id)}
                              className="py-1 px-2 bg-blue-900/80 hover:bg-blue-800 text-blue-200 hover:text-white rounded text-[10px] font-bold flex items-center gap-1 border border-blue-700/60 transition-colors cursor-pointer"
                              title={`Importar archivo Excel de cotización para ${prop.nombre}`}
                            >
                              <FileUp className="w-3 h-3 text-amber-300" />
                              <span>{insumosCount > 0 ? 'Excel ✓' : 'Excel'}</span>
                            </button>
                          </div>
                        </div>

                        {/* Total Quoted Summary in Header + Comparison vs Presupuesto & Proyectado */}
                        <div className="pt-1.5 border-t border-white/10 space-y-1 text-[10.5px]">
                          <div className="flex items-center justify-between">
                            <span className="text-slate-400 font-bold uppercase text-[9.5px]">Total Oferta:</span>
                            <span className="font-mono font-black text-amber-300 text-xs">
                              {fmtMoney(res?.totalOferta || 0)}
                            </span>
                          </div>
                          {isSumInstMode && (
                            <div className="grid grid-cols-2 gap-1 text-[9.5px] font-mono">
                              <div className="px-1.5 py-0.5 rounded bg-amber-950/60 border border-amber-500/40 text-amber-200 flex items-center justify-between gap-1">
                                <span className="text-[8.5px] uppercase font-sans font-bold">Sum:</span>
                                <span className="font-black">{fmtMoney(res?.totalParcialSum || 0)}</span>
                              </div>
                              <div className="px-1.5 py-0.5 rounded bg-teal-950/60 border border-teal-500/40 text-teal-200 flex items-center justify-between gap-1">
                                <span className="text-[8.5px] uppercase font-sans font-bold">Inst:</span>
                                <span className="font-black">{fmtMoney(res?.totalParcialInst || 0)}</span>
                              </div>
                            </div>
                          )}
                          {(res?.totalOferta || 0) > 0 && (
                            <div className="grid grid-cols-2 gap-1 pt-0.5 text-[9.5px] font-mono">
                              <div className={`px-1.5 py-0.5 rounded border ${
                                (res?.diffVsPresupuesto || 0) > 0.01
                                  ? 'bg-rose-950/70 border-rose-500/40 text-rose-200'
                                  : 'bg-emerald-950/70 border-emerald-500/40 text-emerald-200'
                              }`} title="Diferencia Oferta vs Presupuesto">
                                <span className="text-[8.5px] uppercase block opacity-80">vs Ppto</span>
                                <span className="font-black">
                                  {(res?.diffVsPresupuesto || 0) > 0 ? '+' : ''}
                                  {res?.pctVsPresupuesto !== null && res?.pctVsPresupuesto !== undefined
                                    ? `${res.pctVsPresupuesto.toFixed(1)}%`
                                    : fmtMoney(res?.diffVsPresupuesto || 0)}
                                </span>
                              </div>
                              <div className={`px-1.5 py-0.5 rounded border ${
                                (res?.diffVsProyectado || 0) > 0.01
                                  ? 'bg-rose-950/70 border-rose-500/40 text-rose-200'
                                  : 'bg-emerald-950/70 border-emerald-500/40 text-emerald-200'
                              }`} title="Diferencia Oferta vs Proyectado">
                                <span className="text-[8.5px] uppercase block opacity-80">vs Proy</span>
                                <span className="font-black">
                                  {(res?.diffVsProyectado || 0) > 0 ? '+' : ''}
                                  {res?.pctVsProyectado !== null && res?.pctVsProyectado !== undefined
                                    ? `${res.pctVsProyectado.toFixed(1)}%`
                                    : fmtMoney(res?.diffVsProyectado || 0)}
                                </span>
                              </div>
                            </div>
                          )}
                        </div>
                      </div>
                    </th>
                  );
                })}
              </tr>
              )}

              {/* Row 1b (solo SUM+INST): Subgrupos SUMINISTRO | INSTALACIÓN por proponente */}
              {isSumInstMode && (
                <tr className="bg-slate-950 text-white text-[10px] font-black uppercase tracking-wider border-b border-slate-700">
                  <th colSpan={4} className="p-1.5 border-r border-slate-700 text-left text-slate-400">
                    ÍTEMS POR CONTRATAR
                  </th>
                  <th colSpan={3} className="p-1.5 border-r border-indigo-400/50 text-center bg-[#162a52] text-indigo-200">
                    PRESUPUESTO
                  </th>
                  <th colSpan={3} className="p-1.5 border-r border-sky-400/60 text-center bg-[#0c3547] text-sky-200">
                    PROYECTADO
                  </th>
                  <th colSpan={2} className="p-1.5 border-r-2 border-violet-400/70 text-center bg-[#3b1d5e] text-violet-200">
                    PRECIOS DE REFERENCIA
                  </th>
                  {proponentes.map(prop => {
                    const isAdj = prop.id === adjudicacionState?.proponenteId;
                    return (
                      <React.Fragment key={prop.id}>
                        <th
                          colSpan={3}
                          className={`p-1.5 border-r text-center ${
                            isAdj
                              ? 'bg-emerald-950 text-amber-300 border-emerald-500'
                              : 'bg-amber-950/70 text-amber-200 border-amber-600/50'
                          }`}
                        >
                          SUMINISTRO (CON IVA)
                        </th>
                        <th
                          colSpan={3}
                          className={`p-1.5 border-r-2 text-center ${
                            isAdj
                              ? 'bg-[#06422d] text-emerald-200 border-emerald-400'
                              : 'bg-teal-950/80 text-teal-200 border-slate-600'
                          }`}
                        >
                          INSTALACIÓN (CON AIU)
                        </th>
                      </React.Fragment>
                    );
                  })}
                </tr>
              )}

              {/* Row 2: Column Subheaders */}
              <tr className="bg-slate-900 text-slate-300 text-[10.5px] border-b border-slate-700">
                <th className="p-2 border-r border-slate-700 text-left w-24">ÍTEM / SUB</th>
                <th className="p-2 border-r border-slate-700 text-left min-w-[240px]">DESCRIPCIÓN</th>
                <th className="p-2 border-r border-slate-700 text-center w-16">UNIDAD</th>
                <th className="p-2 border-r border-slate-700 text-right w-20" title="Cantidad solicitada a contratar">CANT. SOL.</th>

                {/* PRESUPUESTO Subheaders */}
                <th className="p-2 border-r border-indigo-800/70 text-right min-w-[85px] bg-[#1e3463] text-indigo-200 font-semibold whitespace-nowrap">
                  CANT. PPTO
                </th>
                <th className="p-2 border-r border-indigo-800/70 text-right min-w-[125px] bg-[#1e3463] text-indigo-200 font-semibold whitespace-nowrap">
                  VR. UNIT. PPTO
                </th>
                <th className="p-2 border-r border-indigo-400/50 text-right min-w-[135px] bg-[#162a52] text-white font-black whitespace-nowrap">
                  VR. TOTAL PPTO
                </th>

                {/* PROYECTADO Subheaders */}
                <th className="p-2 border-r border-sky-800/70 text-right min-w-[85px] bg-[#114257] text-sky-200 font-semibold whitespace-nowrap">
                  CANT. PROY
                </th>
                <th className="p-2 border-r border-sky-800/70 text-right min-w-[125px] bg-[#114257] text-sky-200 font-semibold whitespace-nowrap">
                  VR. UNIT. PROY
                </th>
                <th className="p-2 border-r border-sky-400/60 text-right min-w-[135px] bg-[#0c3547] text-white font-black whitespace-nowrap">
                  VR. TOTAL PROY
                </th>

                {/* PRECIOS DE REFERENCIA Subheaders */}
                <th className="p-2 border-r border-violet-700/70 text-right min-w-[145px] bg-[#4c2478] text-amber-200 font-bold whitespace-nowrap" title="Valor unitario de referencia digitado por el Coordinador de Contratación">
                  VR. UNIT. REF.
                </th>
                <th className="p-2 border-r-2 border-violet-400/70 text-right min-w-[135px] bg-[#3b1d5e] text-white font-black whitespace-nowrap" title="Vr. Unitario Referencia × Cantidad Solicitada">
                  VR. PARCIAL REF.
                </th>

                {proponentes.map(prop => {
                  const isAdj = prop.id === adjudicacionState?.proponenteId;
                  if (isSumInstMode) {
                    return (
                      <React.Fragment key={prop.id}>
                        {/* SUMINISTRO Subheaders */}
                        <th className={`p-2 border-r text-right min-w-[145px] whitespace-nowrap font-bold transition-colors ${
                          isAdj ? 'bg-emerald-950 text-amber-200 border-emerald-500' : 'bg-amber-950/40 text-amber-200 border-slate-700'
                        }`}>
                          VR. UNIT. SUM
                        </th>
                        <th className={`p-2 border-r text-right min-w-[125px] whitespace-nowrap font-normal transition-colors ${
                          isAdj ? 'bg-emerald-950/80 text-emerald-300 border-emerald-500' : 'text-slate-400 border-slate-700'
                        }`}>
                          VR. UNIT. C/IVA
                        </th>
                        <th className={`p-2 border-r text-right min-w-[135px] whitespace-nowrap font-bold transition-colors ${
                          isAdj ? 'bg-[#06422d] text-white border-emerald-500' : 'bg-amber-950/60 text-white border-amber-600/50'
                        }`}>
                          VR. TOTAL SUM
                        </th>
                        {/* INSTALACIÓN Subheaders */}
                        <th className={`p-2 border-r text-right min-w-[145px] whitespace-nowrap font-bold transition-colors ${
                          isAdj ? 'bg-emerald-950 text-emerald-200 border-emerald-500' : 'bg-teal-950/40 text-teal-200 border-slate-700'
                        }`}>
                          VR. UNIT. INST
                        </th>
                        <th className={`p-2 border-r text-right min-w-[125px] whitespace-nowrap font-normal transition-colors ${
                          isAdj ? 'bg-emerald-950/80 text-emerald-300 border-emerald-500' : 'text-slate-400 border-slate-700'
                        }`}>
                          VR. UNIT. C/AIU
                        </th>
                        <th className={`p-2 border-r-2 text-right min-w-[135px] whitespace-nowrap font-bold transition-colors ${
                          isAdj ? 'bg-[#06422d] text-white border-emerald-400' : 'bg-teal-950/60 text-white border-slate-600'
                        }`}>
                          VR. TOTAL INST
                        </th>
                      </React.Fragment>
                    );
                  }
                  return (
                    <React.Fragment key={prop.id}>
                      <th className={`p-2 border-r text-right min-w-[145px] whitespace-nowrap font-bold transition-colors ${
                        isAdj ? 'bg-emerald-950 text-emerald-200 border-emerald-500' : 'bg-blue-950/40 text-blue-200 border-slate-700'
                      }`}>
                        VR. UNITARIO
                      </th>
                      <th className={`p-2 border-r text-right min-w-[125px] whitespace-nowrap font-normal transition-colors ${
                        isAdj ? 'bg-emerald-950/80 text-emerald-300 border-emerald-500' : 'text-slate-400 border-slate-700'
                      }`}>
                        VR. UNIT. C/AIU
                      </th>
                      <th className={`p-2 border-r text-right min-w-[135px] whitespace-nowrap font-bold transition-colors ${
                        isAdj ? 'bg-[#06422d] text-white border-emerald-400' : 'bg-slate-950/50 text-white border-slate-700'
                      }`}>
                        VR. TOTAL
                      </th>
                    </React.Fragment>
                  );
                })}
              </tr>
            </thead>

            <tbody
              onMouseEnter={scheduleHideContractorRow}
              onMouseDown={() => {
                if (!isContractorRowPinned && isContractorRowOpen) {
                  setIsContractorRowOpen(false);
                }
              }}
              className="divide-y divide-slate-200 font-sans text-xs"
            >
              {capitulos.map(cap => (
                <React.Fragment key={cap.codigo}>
                  {/* Chapter Row (Dark Blue #002060) */}
                  <tr className="bg-[#002060] text-white font-black text-xs">
                    <td className="p-2 border-r border-blue-900">{cap.codigo}</td>
                    <td className="p-2 border-r border-blue-900 uppercase" colSpan={3}>
                      CAPÍTULO {cap.codigo}: {cap.nombre}
                    </td>

                    {/* Presupuesto Chapter Subtotal */}
                    <td className="p-2 border-r border-indigo-800/60 text-right text-indigo-200 font-mono text-[10px] italic bg-[#162a52]/90" colSpan={2}>
                      Subt. Ppto
                    </td>
                    <td className="p-2 border-r border-indigo-400/50 text-right font-mono font-black text-white bg-[#162a52]">
                      {fmtMoney(calculations.capPresSubtotals[cap.codigo] || 0)}
                    </td>

                    {/* Proyectado Chapter Subtotal */}
                    <td className="p-2 border-r border-sky-800/60 text-right text-sky-200 font-mono text-[10px] italic bg-[#0c3547]/90" colSpan={2}>
                      Subt. Proy
                    </td>
                    <td className="p-2 border-r border-sky-400/60 text-right font-mono font-black text-sky-100 bg-[#0c3547] whitespace-nowrap">
                      {fmtMoney(calculations.capProySubtotals[cap.codigo] || 0)}
                    </td>

                    {/* Precios de Referencia Chapter Subtotal */}
                    <td className="p-2 border-r border-violet-800/60 text-right text-violet-200 font-mono text-[10px] italic bg-[#3b1d5e]/90">
                      Subt. Ref.
                    </td>
                    <td className="p-2 border-r-2 border-violet-400/70 text-right font-mono font-black text-amber-200 bg-[#3b1d5e] whitespace-nowrap">
                      {fmtMoney(calculations.capRefSubtotals[cap.codigo] || 0)}
                    </td>

                    {/* Proponent Chapter Subtotals */}
                    {proponentes.map(prop => {
                      const res = calculations.propResults.find(r => r.propId === prop.id);
                      const capTotal = res?.capSubtotals[cap.codigo] || 0;
                      const capTotalInst = res?.capSubtotalsInst[cap.codigo] || 0;
                      if (isSumInstMode) {
                        return (
                          <React.Fragment key={prop.id}>
                            <td className="p-2 border-r border-blue-900 text-right text-amber-200 font-mono text-[10px] italic" colSpan={2}>
                              Subt. Sum
                            </td>
                            <td className="p-2 border-r border-amber-500/50 text-right font-mono font-black text-amber-100">
                              {fmtMoney(capTotal)}
                            </td>
                            <td className="p-2 border-r border-blue-900 text-right text-teal-200 font-mono text-[10px] italic" colSpan={2}>
                              Subt. Inst
                            </td>
                            <td className="p-2 border-r-2 border-slate-600 text-right font-mono font-black text-teal-100">
                              {fmtMoney(capTotalInst)}
                            </td>
                          </React.Fragment>
                        );
                      }
                      return (
                        <React.Fragment key={prop.id}>
                          <td className="p-2 border-r border-blue-900 text-right text-blue-300 font-mono text-[10px] italic" colSpan={2}>
                            Subtotal Capítulo
                          </td>
                          <td className="p-2 border-r border-blue-900 text-right font-mono font-black text-white">
                            {fmtMoney(capTotal)}
                          </td>
                        </React.Fragment>
                      );
                    })}
                  </tr>

                  {/* Items in this Chapter */}
                  {cap.items.map(item => (
                    <React.Fragment key={item.codigo}>
                      {/* Item Row (Light Green #dcf0d8) */}
                      <tr className="bg-[#dcf0d8] text-slate-950 font-bold text-[11px] border-t border-slate-300">
                        <td className="p-1.5 pl-3 border-r border-slate-300 font-mono">{item.codigo}</td>
                        <td className="p-1.5 border-r border-slate-300 uppercase" colSpan={3}>
                          {item.nombre}
                        </td>

                        {/* Presupuesto Item Subtotal */}
                        <td className="p-1.5 border-r border-indigo-200 text-right text-indigo-800 font-mono text-[10px] italic bg-indigo-100/70" colSpan={2}>
                          Subt. Ppto
                        </td>
                        <td className="p-1.5 border-r border-indigo-300 text-right font-mono font-black text-indigo-950 bg-indigo-100/90">
                          {fmtMoney(calculations.itemPresSubtotals[item.codigo] || 0)}
                        </td>

                        {/* Proyectado Item Subtotal */}
                        <td className="p-1.5 border-r border-sky-200 text-right text-sky-800 font-mono text-[10px] italic bg-sky-100/70" colSpan={2}>
                          Subt. Proy
                        </td>
                        <td className="p-1.5 border-r border-sky-400/70 text-right font-mono font-black text-sky-950 bg-sky-100/90 whitespace-nowrap">
                          {fmtMoney(calculations.itemProySubtotals[item.codigo] || 0)}
                        </td>

                        {/* Precios de Referencia Item Subtotal */}
                        <td className="p-1.5 border-r border-violet-200 text-right text-violet-800 font-mono text-[10px] italic bg-violet-100/70">
                          Subt. Ref.
                        </td>
                        <td className="p-1.5 border-r-2 border-violet-400/70 text-right font-mono font-black text-violet-950 bg-violet-100/90 whitespace-nowrap">
                          {fmtMoney(calculations.itemRefSubtotals[item.codigo] || 0)}
                        </td>

                        {/* Proponent Item Subtotals */}
                        {proponentes.map(prop => {
                          const res = calculations.propResults.find(r => r.propId === prop.id);
                          const itemTotal = res?.itemSubtotals[item.codigo] || 0;
                          const itemTotalInst = res?.itemSubtotalsInst[item.codigo] || 0;
                          if (isSumInstMode) {
                            return (
                              <React.Fragment key={prop.id}>
                                <td className="p-1.5 border-r border-slate-300 text-right text-amber-800 font-mono text-[10px] italic bg-amber-50/50" colSpan={2}>
                                  Subt. Sum
                                </td>
                                <td className="p-1.5 border-r border-amber-300 text-right font-mono font-bold text-slate-900 bg-amber-50/70">
                                  {fmtMoney(itemTotal)}
                                </td>
                                <td className="p-1.5 border-r border-slate-300 text-right text-teal-800 font-mono text-[10px] italic bg-teal-50/50" colSpan={2}>
                                  Subt. Inst
                                </td>
                                <td className="p-1.5 border-r-2 border-slate-400 text-right font-mono font-bold text-slate-900 bg-teal-50/70">
                                  {fmtMoney(itemTotalInst)}
                                </td>
                              </React.Fragment>
                            );
                          }
                          return (
                            <React.Fragment key={prop.id}>
                              <td className="p-1.5 border-r border-slate-300 text-right text-slate-600 font-mono text-[10px] italic" colSpan={2}>
                                Subtotal Ítem
                              </td>
                              <td className="p-1.5 border-r border-slate-300 text-right font-mono font-bold text-slate-900">
                                {fmtMoney(itemTotal)}
                              </td>
                            </React.Fragment>
                          );
                        })}
                      </tr>

                      {/* Insumos of this Item */}
                      {item.insumos.map((ins, insIdx) => {
                        const insKey = getInsumoKey(cap.codigo, item.codigo, ins.nombre, insIdx);
                        return (
                          <tr key={insIdx} className="hover:bg-blue-50/40 transition-colors text-[11px]">
                            <td className="p-1.5 text-center text-slate-400 border-r border-slate-200 font-mono text-[10px]">
                              -
                            </td>
                            <td className="p-1.5 pl-6 border-r border-slate-200 text-slate-800 font-medium">
                              {ins.nombre}
                            </td>
                            <td className="p-1.5 border-r border-slate-200 text-center text-slate-500 font-mono">
                              {ins.um}
                            </td>
                            <td className="p-1.5 border-r border-slate-200 text-right font-mono font-bold text-slate-700">
                              {fmtQty(ins.solCant)}
                            </td>

                            {/* PRESUPUESTO Columns */}
                            <td className="p-1.5 border-r border-indigo-200/70 text-right font-mono text-indigo-900 bg-indigo-50/40 whitespace-nowrap">
                              {fmtQty(ins.presCant)}
                            </td>
                            <td className="p-1.5 border-r border-indigo-200/70 text-right font-mono text-indigo-800 bg-indigo-50/40 whitespace-nowrap">
                              {ins.presUnit > 0 ? fmtMoney(ins.presUnit) : '$ 0'}
                            </td>
                            <td className="p-1.5 border-r border-indigo-300 text-right font-mono font-bold text-indigo-950 bg-indigo-50/70 whitespace-nowrap">
                              {fmtMoney(ins.presVal)}
                            </td>

                            {/* PROYECTADO Columns */}
                            <td className="p-1.5 border-r border-sky-200/70 text-right font-mono text-sky-900 bg-sky-50/40 whitespace-nowrap">
                              {fmtQty(ins.proyCant)}
                            </td>
                            <td className="p-1.5 border-r border-sky-200/70 text-right font-mono text-sky-800 bg-sky-50/40 whitespace-nowrap">
                              {ins.proyUnit > 0 ? fmtMoney(ins.proyUnit) : '$ 0'}
                            </td>
                            <td className="p-1.5 border-r border-sky-400/70 text-right font-mono font-bold text-sky-950 bg-sky-50/70 whitespace-nowrap">
                              {fmtMoney(ins.proyVal)}
                            </td>

                            {/* PRECIOS DE REFERENCIA Columns (Editable por Coordinador de Contratación) */}
                            <td className="p-1 border-r border-violet-200/80 min-w-[145px] bg-violet-50/50">
                              <input
                                type="number"
                                step="any"
                                min="0"
                                value={precioReferencia.precios?.[insKey] !== undefined ? precioReferencia.precios[insKey] : ''}
                                onChange={e => handleUpdatePrecioReferenciaUnit(insKey, e.target.value)}
                                placeholder="$ 0"
                                title="Precio unitario de referencia de otro contrato / frente de trabajo"
                                className="w-full min-w-[132px] px-2 py-1 text-right font-mono text-xs font-bold text-violet-950 bg-white border border-violet-300 rounded focus:ring-1 focus:ring-violet-500 focus:border-violet-500 outline-none hover:border-violet-400"
                              />
                            </td>
                            <td className="p-1.5 border-r-2 border-violet-400/70 text-right font-mono font-bold text-violet-950 bg-violet-50/70 whitespace-nowrap">
                              {(calculations.refInsumoParcial[insKey]?.parcial || 0) > 0
                                ? fmtMoney(calculations.refInsumoParcial[insKey].parcial)
                                : '$ 0'}
                            </td>

                            {/* Proponent Input Cells */}
                            {proponentes.map(prop => {
                              const res = calculations.propResults.find(r => r.propId === prop.id);
                              const info = res?.insumoPrices[insKey] || {
                                unit: 0,
                                unitConAiu: 0,
                                total: 0,
                                unitInst: 0,
                                unitInstConAiu: 0,
                                totalInst: 0
                              };
                              const rawVal = prop.cotizaciones[insKey];
                              const rawValInst = prop.cotizacionesInstalacion?.[insKey];
                              const isAdj = prop.id === adjudicacionState?.proponenteId;
                              if (isSumInstMode) {
                                return (
                                  <React.Fragment key={prop.id}>
                                    {/* SUMINISTRO: VR. UNITARIO INPUT */}
                                    <td className={`p-1 border-r min-w-[145px] transition-colors ${
                                      isAdj ? 'bg-emerald-500/10 border-emerald-400 border-l-2' : 'border-slate-200 bg-amber-50/40'
                                    }`}>
                                      <input
                                        type="number"
                                        step="any"
                                        min="0"
                                        value={rawVal !== undefined ? rawVal : ''}
                                        onChange={e => handleUpdateCotizacion(prop.id, insKey, e.target.value)}
                                        placeholder="$ 0"
                                        title="Valor unitario de Suministro"
                                        className={`w-full min-w-[132px] px-2 py-1 text-right font-mono text-xs font-bold text-slate-900 bg-white border rounded focus:ring-1 focus:ring-amber-500 focus:border-amber-500 outline-none hover:border-slate-400 ${
                                          isAdj ? 'border-emerald-400 ring-1 ring-emerald-400/40' : 'border-amber-300'
                                        }`}
                                      />
                                    </td>
                                    {/* SUMINISTRO: VR. UNIT. C/IVA */}
                                    <td className={`p-1.5 border-r text-right font-mono text-[10.5px] whitespace-nowrap transition-colors ${
                                      isAdj ? 'bg-emerald-500/10 border-emerald-400 text-emerald-950 font-semibold' : 'border-slate-200 bg-amber-50/20 text-slate-500'
                                    }`}>
                                      {info.unitConAiu > 0 ? fmtMoney(info.unitConAiu) : '-'}
                                    </td>
                                    {/* SUMINISTRO: VR. TOTAL */}
                                    <td className={`p-1.5 border-r text-right font-mono font-bold whitespace-nowrap transition-colors ${
                                      isAdj ? 'bg-emerald-500/15 border-emerald-400 text-emerald-950 font-black' : 'border-amber-300 bg-amber-50/30 text-slate-900'
                                    }`}>
                                      {info.total > 0 ? fmtMoney(info.total) : '$ 0'}
                                    </td>

                                    {/* INSTALACIÓN: VR. UNITARIO INPUT */}
                                    <td className={`p-1 border-r min-w-[145px] transition-colors ${
                                      isAdj ? 'bg-emerald-500/10 border-emerald-400' : 'border-slate-200 bg-teal-50/40'
                                    }`}>
                                      <input
                                        type="number"
                                        step="any"
                                        min="0"
                                        value={rawValInst !== undefined ? rawValInst : ''}
                                        onChange={e => handleUpdateCotizacionInstalacion(prop.id, insKey, e.target.value)}
                                        placeholder="$ 0"
                                        title="Valor unitario de Instalación"
                                        className={`w-full min-w-[132px] px-2 py-1 text-right font-mono text-xs font-bold text-slate-900 bg-white border rounded focus:ring-1 focus:ring-teal-500 focus:border-teal-500 outline-none hover:border-slate-400 ${
                                          isAdj ? 'border-emerald-400 ring-1 ring-emerald-400/40' : 'border-teal-300'
                                        }`}
                                      />
                                    </td>
                                    {/* INSTALACIÓN: VR. UNIT. C/AIU */}
                                    <td className={`p-1.5 border-r text-right font-mono text-[10.5px] whitespace-nowrap transition-colors ${
                                      isAdj ? 'bg-emerald-500/10 border-emerald-400 text-emerald-950 font-semibold' : 'border-slate-200 bg-teal-50/20 text-slate-500'
                                    }`}>
                                      {info.unitInstConAiu > 0 ? fmtMoney(info.unitInstConAiu) : '-'}
                                    </td>
                                    {/* INSTALACIÓN: VR. TOTAL */}
                                    <td className={`p-1.5 border-r-2 text-right font-mono font-bold whitespace-nowrap transition-colors ${
                                      isAdj ? 'bg-emerald-500/15 border-emerald-500 text-emerald-950 font-black' : 'border-slate-300 bg-teal-50/30 text-slate-900'
                                    }`}>
                                      {info.totalInst > 0 ? fmtMoney(info.totalInst) : '$ 0'}
                                    </td>
                                  </React.Fragment>
                                );
                              }
                              return (
                                <React.Fragment key={prop.id}>
                                  {/* VR. UNITARIO INPUT */}
                                  <td className={`p-1 border-r min-w-[145px] transition-colors ${
                                    isAdj ? 'bg-emerald-500/10 border-emerald-400 border-l-2' : 'border-slate-200 bg-amber-50/30'
                                  }`}>
                                    <input
                                      type="number"
                                      step="any"
                                      min="0"
                                      value={rawVal !== undefined ? rawVal : ''}
                                      onChange={e => handleUpdateCotizacion(prop.id, insKey, e.target.value)}
                                      placeholder="$ 0"
                                      className={`w-full min-w-[132px] px-2 py-1 text-right font-mono text-xs font-bold text-slate-900 bg-white border rounded focus:ring-1 focus:ring-blue-500 focus:border-blue-500 outline-none hover:border-slate-400 ${
                                        isAdj ? 'border-emerald-400 ring-1 ring-emerald-400/40' : 'border-slate-300'
                                      }`}
                                    />
                                  </td>

                                  {/* VR. UNIT. CON AIU (Calculated) */}
                                  <td className={`p-1.5 border-r text-right font-mono text-[10.5px] whitespace-nowrap transition-colors ${
                                    isAdj ? 'bg-emerald-500/10 border-emerald-400 text-emerald-950 font-semibold' : 'border-slate-200 text-slate-500'
                                  }`}>
                                    {info.unitConAiu > 0 ? fmtMoney(info.unitConAiu) : '-'}
                                  </td>

                                  {/* VR. TOTAL SIN IVA (Calculated) */}
                                  <td className={`p-1.5 border-r text-right font-mono font-bold whitespace-nowrap transition-colors ${
                                    isAdj ? 'bg-emerald-500/15 border-emerald-500 border-r-2 text-emerald-950 font-black' : 'border-slate-200 text-slate-900'
                                  }`}>
                                    {info.total > 0 ? fmtMoney(info.total) : '$ 0'}
                                  </td>
                                </React.Fragment>
                              );
                            })}
                          </tr>
                        );
                      })}
                    </React.Fragment>
                  ))}
                </React.Fragment>
              ))}

              {/* ------------------------------------------------------------- */}
              {/* FOOTER: TOTALES DIRECTOS Y CUADRO DE AIU POR PROPONENTE */}
              {/* ------------------------------------------------------------- */}
              {/* Fila: TOTAL - COSTOS DIRECTO */}
              <tr className="bg-slate-800 text-white font-black text-xs border-t-2 border-slate-400">
                <td className="p-2.5 border-r border-slate-700" colSpan={4}>
                  TOTAL - COSTOS DIRECTO
                </td>
                <td className="p-2 border-r border-indigo-800/70 text-right text-indigo-200 italic text-[10px] bg-[#162a52]/90" colSpan={2}>
                  Total Presupuesto
                </td>
                <td className="p-2 border-r border-indigo-400/50 text-right font-mono font-black text-white text-xs bg-[#162a52]">
                  {fmtMoney(calculations.totalPresupuesto)}
                </td>
                <td className="p-2 border-r border-sky-800/70 text-right text-sky-200 italic text-[10px] bg-[#0c3547]/90" colSpan={2}>
                  Total Proyectado
                </td>
                <td className="p-2 border-r border-sky-400/60 text-right font-mono font-black text-sky-100 text-xs bg-[#0c3547] whitespace-nowrap">
                  {fmtMoney(calculations.totalProyectado)}
                </td>
                <td className="p-2 border-r border-violet-800/70 text-right text-violet-200 italic text-[10px] bg-[#3b1d5e]/90">
                  Total Ref.
                </td>
                <td className="p-2 border-r-2 border-violet-400/70 text-right font-mono font-black text-amber-200 text-xs bg-[#3b1d5e] whitespace-nowrap">
                  {fmtMoney(calculations.totalReferencia)}
                </td>
                {proponentes.map(prop => {
                  const res = calculations.propResults.find(r => r.propId === prop.id);
                  if (isSumInstMode) {
                    return (
                      <React.Fragment key={prop.id}>
                        <td className="p-2 border-r border-slate-700 text-right text-amber-300 italic text-[10px]" colSpan={2}>
                          Subt. Suministro
                        </td>
                        <td className="p-2 border-r border-amber-500/50 text-right font-mono font-black text-amber-200 text-xs">
                          {fmtMoney(res?.totalDirectoSum || 0)}
                        </td>
                        <td className="p-2 border-r border-slate-700 text-right text-teal-300 italic text-[10px]" colSpan={2}>
                          Subt. Instalación
                        </td>
                        <td className="p-2 border-r-2 border-slate-600 text-right font-mono font-black text-teal-200 text-xs">
                          {fmtMoney(res?.totalDirectoInst || 0)}
                        </td>
                      </React.Fragment>
                    );
                  }
                  return (
                    <React.Fragment key={prop.id}>
                      <td className="p-2 border-r border-slate-700 text-right text-slate-400 italic text-[10px]" colSpan={2}>
                        Subtotal Directos
                      </td>
                      <td className="p-2 border-r border-slate-700 text-right font-mono font-black text-emerald-300 text-xs">
                        {fmtMoney(res?.totalDirecto || 0)}
                      </td>
                    </React.Fragment>
                  );
                })}
              </tr>

              {/* Fila: A (Administración) */}
              <tr className="bg-slate-50 text-slate-800 text-xs font-semibold border-b border-slate-200">
                <td className="p-1.5 pl-4 border-r border-slate-200" colSpan={4}>
                  A (Administración){isSumInstMode ? ' — s/ Instalación' : ''}
                </td>
                <td className="p-1.5 border-r border-indigo-200 text-center text-slate-400 bg-indigo-50/30 text-[10px]" colSpan={3}>—</td>
                <td className="p-1.5 border-r border-sky-300 text-center text-slate-400 bg-sky-50/30 text-[10px]" colSpan={3}>—</td>
                <td className="p-1.5 border-r-2 border-violet-300 text-center text-slate-400 bg-violet-50/30 text-[10px]" colSpan={2}>—</td>
                {proponentes.map(prop => {
                  const res = calculations.propResults.find(r => r.propId === prop.id);
                  return (
                    <React.Fragment key={prop.id}>
                      {isSumInstMode && (
                        <td className="p-1.5 border-r border-amber-200 text-center text-slate-400 bg-amber-50/20 text-[10px]" colSpan={3}>
                          —
                        </td>
                      )}
                      <td className="p-1 border-r border-slate-200 text-right" colSpan={2}>
                        <div className="flex items-center justify-end gap-1">
                          <input
                            type="number"
                            step="0.01"
                            min="0"
                            max="1"
                            value={prop.aPct !== undefined ? prop.aPct : 0}
                            onChange={e => handleUpdateProponenteMeta(prop.id, 'aPct', parseFloat(e.target.value) || 0)}
                            className="w-16 px-1.5 py-0.5 text-right font-mono text-[11px] rounded border border-slate-300 bg-white"
                          />
                          <span className="text-[10px] text-slate-500 font-bold">%</span>
                        </div>
                      </td>
                      <td className={`p-1.5 text-right font-mono text-slate-700 ${isSumInstMode ? 'border-r-2 border-slate-300' : 'border-r border-slate-200'}`}>
                        {fmtMoney(res?.valorA || 0)}
                      </td>
                    </React.Fragment>
                  );
                })}
              </tr>

              {/* Fila: I (Imprevistos) */}
              <tr className="bg-slate-50 text-slate-800 text-xs font-semibold border-b border-slate-200">
                <td className="p-1.5 pl-4 border-r border-slate-200" colSpan={4}>
                  I (Imprevistos){isSumInstMode ? ' — s/ Instalación' : ''}
                </td>
                <td className="p-1.5 border-r border-indigo-200 text-center text-slate-400 bg-indigo-50/30 text-[10px]" colSpan={3}>—</td>
                <td className="p-1.5 border-r border-sky-300 text-center text-slate-400 bg-sky-50/30 text-[10px]" colSpan={3}>—</td>
                <td className="p-1.5 border-r-2 border-violet-300 text-center text-slate-400 bg-violet-50/30 text-[10px]" colSpan={2}>—</td>
                {proponentes.map(prop => {
                  const res = calculations.propResults.find(r => r.propId === prop.id);
                  return (
                    <React.Fragment key={prop.id}>
                      {isSumInstMode && (
                        <td className="p-1.5 border-r border-amber-200 text-center text-slate-400 bg-amber-50/20 text-[10px]" colSpan={3}>
                          —
                        </td>
                      )}
                      <td className="p-1 border-r border-slate-200 text-right" colSpan={2}>
                        <div className="flex items-center justify-end gap-1">
                          <input
                            type="number"
                            step="0.01"
                            min="0"
                            max="1"
                            value={prop.iPct !== undefined ? prop.iPct : 0}
                            onChange={e => handleUpdateProponenteMeta(prop.id, 'iPct', parseFloat(e.target.value) || 0)}
                            className="w-16 px-1.5 py-0.5 text-right font-mono text-[11px] rounded border border-slate-300 bg-white"
                          />
                          <span className="text-[10px] text-slate-500 font-bold">%</span>
                        </div>
                      </td>
                      <td className={`p-1.5 text-right font-mono text-slate-700 ${isSumInstMode ? 'border-r-2 border-slate-300' : 'border-r border-slate-200'}`}>
                        {fmtMoney(res?.valorI || 0)}
                      </td>
                    </React.Fragment>
                  );
                })}
              </tr>

              {/* Fila: U (Utilidad) */}
              <tr className="bg-slate-50 text-slate-800 text-xs font-semibold border-b border-slate-200">
                <td className="p-1.5 pl-4 border-r border-slate-200" colSpan={4}>
                  U (Utilidad){isSumInstMode ? ' — s/ Instalación' : ''}
                </td>
                <td className="p-1.5 border-r border-indigo-200 text-center text-slate-400 bg-indigo-50/30 text-[10px]" colSpan={3}>—</td>
                <td className="p-1.5 border-r border-sky-300 text-center text-slate-400 bg-sky-50/30 text-[10px]" colSpan={3}>—</td>
                <td className="p-1.5 border-r-2 border-violet-300 text-center text-slate-400 bg-violet-50/30 text-[10px]" colSpan={2}>—</td>
                {proponentes.map(prop => {
                  const res = calculations.propResults.find(r => r.propId === prop.id);
                  return (
                    <React.Fragment key={prop.id}>
                      {isSumInstMode && (
                        <td className="p-1.5 border-r border-amber-200 text-center text-slate-400 bg-amber-50/20 text-[10px]" colSpan={3}>
                          —
                        </td>
                      )}
                      <td className="p-1 border-r border-slate-200 text-right" colSpan={2}>
                        <div className="flex items-center justify-end gap-1">
                          <input
                            type="number"
                            step="0.01"
                            min="0"
                            max="1"
                            value={prop.uPct !== undefined ? prop.uPct : 0}
                            onChange={e => handleUpdateProponenteMeta(prop.id, 'uPct', parseFloat(e.target.value) || 0)}
                            className="w-16 px-1.5 py-0.5 text-right font-mono text-[11px] rounded border border-slate-300 bg-white"
                          />
                          <span className="text-[10px] text-slate-500 font-bold">%</span>
                        </div>
                      </td>
                      <td className={`p-1.5 text-right font-mono text-slate-700 ${isSumInstMode ? 'border-r-2 border-slate-300' : 'border-r border-slate-200'}`}>
                        {fmtMoney(res?.valorU || 0)}
                      </td>
                    </React.Fragment>
                  );
                })}
              </tr>

              {/* Fila: IVA (Suministro pleno en SUM+INST + 19% s/ Utilidad en Instalación) */}
              <tr className="bg-slate-50 text-slate-800 text-xs font-semibold border-b border-slate-200">
                <td className="p-1.5 pl-4 border-r border-slate-200" colSpan={4}>
                  {isSumInstMode ? 'IVA SUMINISTRO / IVA s/ UTILIDAD' : 'IVA / UTILIDAD (19%)'}
                </td>
                <td className="p-1.5 border-r border-indigo-200 text-center text-slate-400 bg-indigo-50/30 text-[10px]" colSpan={3}>—</td>
                <td className="p-1.5 border-r border-sky-300 text-center text-slate-400 bg-sky-50/30 text-[10px]" colSpan={3}>—</td>
                <td className="p-1.5 border-r-2 border-violet-300 text-center text-slate-400 bg-violet-50/30 text-[10px]" colSpan={2}>—</td>
                {proponentes.map(prop => {
                  const res = calculations.propResults.find(r => r.propId === prop.id);
                  return (
                    <React.Fragment key={prop.id}>
                      {isSumInstMode && (
                        <>
                          <td className="p-1 border-r border-slate-200 text-right bg-amber-50/30" colSpan={2}>
                            <div className="flex items-center justify-end gap-1">
                              <span className="text-[10px] text-amber-800 font-semibold italic">IVA Sum:</span>
                              <input
                                type="number"
                                step="0.01"
                                min="0"
                                max="1"
                                value={prop.ivaSumPct !== undefined ? prop.ivaSumPct : 0.19}
                                onChange={e => handleUpdateProponenteMeta(prop.id, 'ivaSumPct', parseFloat(e.target.value) || 0)}
                                className="w-16 px-1.5 py-0.5 text-right font-mono text-[11px] rounded border border-amber-300 bg-white"
                              />
                            </div>
                          </td>
                          <td className="p-1.5 border-r border-amber-300 text-right font-mono text-amber-950 font-semibold bg-amber-50/40">
                            {fmtMoney(res?.valorIvaSum || 0)}
                          </td>
                        </>
                      )}
                      <td className="p-1.5 border-r border-slate-200 text-right font-mono text-[10.5px] text-slate-500 italic" colSpan={2}>
                        19% s/ Utilidad
                      </td>
                      <td className={`p-1.5 text-right font-mono text-slate-700 ${isSumInstMode ? 'border-r-2 border-slate-300' : 'border-r border-slate-200'}`}>
                        {fmtMoney(res?.valorIvaUtil || 0)}
                      </td>
                    </React.Fragment>
                  );
                })}
              </tr>

              {/* Fila: TOTAL PARCIAL (Solo en SUM+INST: Suministro con IVA | Instalación con AIU+IVA/U) */}
              {isSumInstMode && (
                <tr className="bg-slate-200/90 text-slate-900 font-black text-xs border-t border-slate-300">
                  <td className="p-2 pl-4 border-r border-slate-300 uppercase" colSpan={4}>
                    TOTAL PARCIAL (SUMINISTRO | INSTALACIÓN)
                  </td>
                  <td className="p-2 border-r border-indigo-200 text-center text-slate-400 bg-indigo-50/40 text-[10px]" colSpan={3}>—</td>
                  <td className="p-2 border-r border-sky-300 text-center text-slate-400 bg-sky-50/40 text-[10px]" colSpan={3}>—</td>
                  <td className="p-2 border-r-2 border-violet-300 text-center text-slate-400 bg-violet-50/40 text-[10px]" colSpan={2}>—</td>
                  {proponentes.map(prop => {
                    const res = calculations.propResults.find(r => r.propId === prop.id);
                    return (
                      <React.Fragment key={prop.id}>
                        <td className="p-2 border-r border-amber-300 text-right text-amber-900 text-[10px] italic bg-amber-50/60" colSpan={2}>
                          Total Parcial Suministro
                        </td>
                        <td className="p-2 border-r border-amber-400 text-right font-mono font-black text-amber-950 bg-amber-100/70">
                          {fmtMoney(res?.totalParcialSum || 0)}
                        </td>
                        <td className="p-2 border-r border-teal-300 text-right text-teal-900 text-[10px] italic bg-teal-50/60" colSpan={2}>
                          Total Parcial Instalación
                        </td>
                        <td className="p-2 border-r-2 border-slate-400 text-right font-mono font-black text-teal-950 bg-teal-100/70">
                          {fmtMoney(res?.totalParcialInst || 0)}
                        </td>
                      </React.Fragment>
                    );
                  })}
                </tr>
              )}

              {/* Fila: TOTAL OFERTA S+I */}
              <tr className="bg-[#1a3560] text-white font-black text-xs border-t-2 border-slate-400">
                <td className="p-3 border-r border-blue-900" colSpan={4}>
                  TOTAL OFERTA S+I
                </td>
                <td className="p-3 border-r border-indigo-400/50 text-right font-mono font-black text-sm bg-[#162a52] text-white" colSpan={3}>
                  {fmtMoney(calculations.totalPresupuesto)}
                  <span className="block text-[9px] font-sans font-bold uppercase text-indigo-200 tracking-wider">
                    BASE PRESUPUESTO
                  </span>
                </td>
                <td className="p-3 border-r border-sky-400/60 text-right font-mono font-black text-sm bg-[#0c3547] text-sky-100" colSpan={3}>
                  {fmtMoney(calculations.totalProyectado)}
                  <span className="block text-[9px] font-sans font-bold uppercase text-sky-200 tracking-wider">
                    BASE PROYECTADO
                  </span>
                </td>
                <td className="p-3 border-r-2 border-violet-400/70 text-right font-mono font-black text-sm bg-[#3b1d5e] text-amber-200" colSpan={2}>
                  {fmtMoney(calculations.totalReferencia)}
                  <span className="block text-[9px] font-sans font-bold uppercase text-violet-200 tracking-wider truncate">
                    {precioReferencia.contratoReferencia || 'PRECIO REFERENCIA'}
                  </span>
                </td>
                {proponentes.map(prop => {
                  const res = calculations.propResults.find(r => r.propId === prop.id);
                  const isBest = prop.id === calculations.bestPropId && (res?.totalOferta || 0) > 0;
                  const isAdj = prop.id === adjudicacionState?.proponenteId;
                  return (
                    <React.Fragment key={prop.id}>
                      <td
                        className={`p-3 border-r border-blue-900 text-right font-mono font-black text-sm transition-all ${
                          isAdj
                            ? 'text-emerald-200 bg-emerald-950 ring-2 ring-emerald-400'
                            : isBest
                            ? 'text-emerald-300 bg-emerald-950/60'
                            : 'text-white'
                        }`}
                        colSpan={propColSpan}
                      >
                        {fmtMoney(res?.totalOferta || 0)}
                        {isSumInstMode && (
                          <span className="block text-[9.5px] font-mono font-normal text-slate-300 mt-0.5">
                            Sum: {fmtMoney(res?.totalParcialSum || 0)} + Inst: {fmtMoney(res?.totalParcialInst || 0)}
                          </span>
                        )}
                        {isAdj ? (
                          <span className="block text-[9.5px] font-sans font-extrabold uppercase text-emerald-300 tracking-wider">
                            ★ ADJUDICADO ★
                          </span>
                        ) : isBest ? (
                          <span className="block text-[9.5px] font-sans font-extrabold uppercase text-emerald-400 tracking-wider">
                            ✓ Menor Oferta
                          </span>
                        ) : null}
                      </td>
                    </React.Fragment>
                  );
                })}
              </tr>

              {/* Fila: VARIACIÓN VS. PRESUPUESTO */}
              <tr className="bg-indigo-50/80 text-slate-900 font-bold text-xs border-t border-indigo-200">
                <td className="p-2.5 border-r border-indigo-200" colSpan={4}>
                  <span className="font-black text-indigo-950 uppercase text-[11px]">
                    DIFERENCIA VS. PRESUPUESTO (Oferta − Presupuesto)
                  </span>
                </td>
                <td className="p-2.5 border-r border-indigo-300 text-center font-mono text-[10.5px] text-indigo-700 bg-indigo-100/70" colSpan={3}>
                  Referencia (0%)
                </td>
                <td className={`p-2.5 border-r border-sky-400/70 text-right font-mono text-xs font-black bg-sky-50/70 ${
                  calculations.totalProyectado - calculations.totalPresupuesto > 0.01 ? 'text-rose-700' : 'text-emerald-700'
                }`} colSpan={3}>
                  {calculations.totalProyectado - calculations.totalPresupuesto > 0 ? '+' : ''}
                  {fmtMoney(calculations.totalProyectado - calculations.totalPresupuesto)}
                </td>
                <td className={`p-2.5 border-r-2 border-violet-400/70 text-right font-mono text-xs font-black bg-violet-50/70 ${
                  calculations.totalReferencia <= 0
                    ? 'text-slate-400 font-normal italic'
                    : calculations.totalReferencia - calculations.totalPresupuesto > 0.01
                    ? 'text-rose-700'
                    : 'text-emerald-700'
                }`} colSpan={2}>
                  {calculations.totalReferencia > 0
                    ? `${calculations.totalReferencia - calculations.totalPresupuesto > 0 ? '+' : ''}${fmtMoney(calculations.totalReferencia - calculations.totalPresupuesto)}`
                    : '—'}
                </td>
                {proponentes.map(prop => {
                  const res = calculations.propResults.find(r => r.propId === prop.id);
                  const hasOffer = (res?.totalOferta || 0) > 0;
                  const diff = res?.diffVsPresupuesto || 0;
                  const pct = res?.pctVsPresupuesto;
                  const isOver = diff > 0.01;
                  return (
                    <td
                      key={prop.id}
                      colSpan={propColSpan}
                      className={`p-2.5 border-r border-indigo-200 text-right font-mono font-black text-xs ${
                        !hasOffer
                          ? 'text-slate-400 bg-slate-50 font-normal italic'
                          : isOver
                          ? 'text-rose-700 bg-rose-50/70'
                          : 'text-emerald-700 bg-emerald-50/70'
                      }`}
                    >
                      {hasOffer ? (
                        <div>
                          <span>{diff > 0 ? '+' : ''}{fmtMoney(diff)}</span>
                          <span className="block text-[9.5px] font-sans uppercase tracking-wide">
                            {isOver ? 'Sobrecosto' : 'Ahorro'}
                            {pct !== null && pct !== undefined ? ` (${diff > 0 ? '+' : ''}${pct.toFixed(1)}%)` : ''}
                          </span>
                        </div>
                      ) : (
                        'Sin cotizar'
                      )}
                    </td>
                  );
                })}
              </tr>

              {/* Fila: VARIACIÓN VS. PROYECTADO */}
              <tr className="bg-sky-50/80 text-slate-900 font-bold text-xs border-t border-sky-200">
                <td className="p-2.5 border-r border-sky-200" colSpan={4}>
                  <span className="font-black text-sky-950 uppercase text-[11px]">
                    DIFERENCIA VS. PROYECTADO (Oferta − Proyectado)
                  </span>
                </td>
                <td className="p-2.5 border-r border-indigo-200 text-center font-mono text-[10.5px] text-slate-400 bg-indigo-50/40" colSpan={3}>
                  —
                </td>
                <td className="p-2.5 border-r border-sky-400/70 text-center font-mono text-[10.5px] text-sky-700 bg-sky-100/70" colSpan={3}>
                  Referencia (0%)
                </td>
                <td className={`p-2.5 border-r-2 border-violet-400/70 text-right font-mono text-xs font-black bg-violet-50/70 ${
                  calculations.totalReferencia <= 0
                    ? 'text-slate-400 font-normal italic'
                    : calculations.totalReferencia - calculations.totalProyectado > 0.01
                    ? 'text-rose-700'
                    : 'text-emerald-700'
                }`} colSpan={2}>
                  {calculations.totalReferencia > 0
                    ? `${calculations.totalReferencia - calculations.totalProyectado > 0 ? '+' : ''}${fmtMoney(calculations.totalReferencia - calculations.totalProyectado)}`
                    : '—'}
                </td>
                {proponentes.map(prop => {
                  const res = calculations.propResults.find(r => r.propId === prop.id);
                  const hasOffer = (res?.totalOferta || 0) > 0;
                  const diff = res?.diffVsProyectado || 0;
                  const pct = res?.pctVsProyectado;
                  const isOver = diff > 0.01;
                  return (
                    <td
                      key={prop.id}
                      colSpan={propColSpan}
                      className={`p-2.5 border-r border-sky-200 text-right font-mono font-black text-xs ${
                        !hasOffer
                          ? 'text-slate-400 bg-slate-50 font-normal italic'
                          : isOver
                          ? 'text-rose-700 bg-rose-50/70'
                          : 'text-emerald-700 bg-emerald-50/70'
                      }`}
                    >
                      {hasOffer ? (
                        <div>
                          <span>{diff > 0 ? '+' : ''}{fmtMoney(diff)}</span>
                          <span className="block text-[9.5px] font-sans uppercase tracking-wide">
                            {isOver ? 'Sobrecosto' : 'Ahorro'}
                            {pct !== null && pct !== undefined ? ` (${diff > 0 ? '+' : ''}${pct.toFixed(1)}%)` : ''}
                          </span>
                        </div>
                      ) : (
                        'Sin cotizar'
                      )}
                    </td>
                  );
                })}
              </tr>

              {/* Fila: VARIACIÓN VS. PRECIO DE REFERENCIA (OTRO CONTRATO / FRENTE) */}
              <tr className="bg-violet-50/80 text-slate-900 font-bold text-xs border-t border-violet-200">
                <td className="p-2.5 border-r border-violet-200" colSpan={4}>
                  <span className="font-black text-violet-950 uppercase text-[11px]">
                    DIFERENCIA VS. PRECIO REFERENCIA (Oferta − Referencia)
                  </span>
                </td>
                <td className="p-2.5 border-r border-indigo-200 text-center font-mono text-[10.5px] text-slate-400 bg-indigo-50/40" colSpan={3}>
                  —
                </td>
                <td className="p-2.5 border-r border-sky-200 text-center font-mono text-[10.5px] text-slate-400 bg-sky-50/40" colSpan={3}>
                  —
                </td>
                <td className="p-2.5 border-r-2 border-violet-400/70 text-center font-mono text-[10.5px] text-violet-700 bg-violet-100/70" colSpan={2}>
                  {calculations.totalReferencia > 0 ? 'Referencia (0%)' : 'Sin ref.'}
                </td>
                {proponentes.map(prop => {
                  const res = calculations.propResults.find(r => r.propId === prop.id);
                  const hasBoth = (res?.totalOferta || 0) > 0 && calculations.totalReferencia > 0;
                  const diff = res?.diffVsReferencia || 0;
                  const pct = res?.pctVsReferencia;
                  const isOver = diff > 0.01;
                  return (
                    <td
                      key={prop.id}
                      colSpan={propColSpan}
                      className={`p-2.5 border-r border-violet-200 text-right font-mono font-black text-xs ${
                        !hasBoth
                          ? 'text-slate-400 bg-slate-50 font-normal italic'
                          : isOver
                          ? 'text-rose-700 bg-rose-50/70'
                          : 'text-emerald-700 bg-emerald-50/70'
                      }`}
                    >
                      {hasBoth ? (
                        <div>
                          <span>{diff > 0 ? '+' : ''}{fmtMoney(diff)}</span>
                          <span className="block text-[9.5px] font-sans uppercase tracking-wide">
                            {isOver ? 'Por encima' : 'Por debajo'}
                            {pct !== null && pct !== undefined ? ` (${diff > 0 ? '+' : ''}${pct.toFixed(1)}%)` : ''}
                          </span>
                        </div>
                      ) : (
                        '—'
                      )}
                    </td>
                  );
                })}
              </tr>

              {/* ------------------------------------------------------------- */}
              {/* BLOQUE OFICIAL DE CONDICIONES COMERCIALES (FORMATO LICITACIÓN) */}
              {/* ------------------------------------------------------------- */}
              <tr className="bg-[#002060] text-white text-xs border-t-2 border-slate-400">
                <td className="p-2.5 border-r border-blue-900 font-black uppercase tracking-wider" colSpan={12}>
                  CONDICIONES COMERCIALES (OFERTA DEL PROPONENTE)
                </td>
                {proponentes.map((prop, idx) => (
                  <td
                    key={prop.id}
                    colSpan={propColSpan}
                    className="p-2.5 border-r border-blue-900 text-center font-black uppercase text-[11px] text-amber-300"
                  >
                    {prop.nombre || `OFERENTE ${idx + 1}`}
                  </td>
                ))}
              </tr>

              {([
                {
                  field: 'vigenciaOferta' as keyof ProponenteData,
                  label: 'VIGENCIA OFERTA:',
                  placeholder: 'Ej: 30 días calendario',
                  multiline: false
                },
                {
                  field: 'tiempoEntrega' as keyof ProponenteData,
                  label: 'TIEMPO DE ENTREGA:',
                  placeholder: 'Ej: 15 días hábiles / según cronograma',
                  multiline: false
                },
                {
                  field: 'mantenimiento' as keyof ProponenteData,
                  label: 'MANTENIMIENTO',
                  placeholder: 'Ej: Incluye mantenimiento preventivo / N/A',
                  multiline: false
                },
                {
                  field: 'garantia' as keyof ProponenteData,
                  label: 'GARANTIA',
                  placeholder: 'Ej: 1 año por calidad y estabilidad',
                  multiline: false
                },
                {
                  field: 'descargueMaterial' as keyof ProponenteData,
                  label: 'DESCARGUE DEL MATERIAL',
                  placeholder: 'Ej: A cargo del contratista en obra',
                  multiline: false
                },
                {
                  field: 'formaPago' as keyof ProponenteData,
                  label: 'FORMA DE PAGO:',
                  placeholder: 'Ej: Anticipo 30%, actas 60%, liquidación 10%',
                  multiline: true
                },
                {
                  field: 'tieneCanjeEnCurso' as keyof ProponenteData,
                  label: '¿TIENE CANJE EN CURSO?',
                  placeholder: 'Sí / No (detallar si aplica)',
                  multiline: false
                },
                {
                  field: 'comprometeVincularCanje' as keyof ProponenteData,
                  label: '¿SE COMPROMETE A VINCULAR EL NEGOCIO CON UN CANJE?',
                  placeholder: 'Sí / No (porcentaje o condiciones)',
                  multiline: false
                },
                {
                  field: 'observacionesOferta' as keyof ProponenteData,
                  label: 'OBSERVACIONES DE LA OFERTA',
                  placeholder: 'Exclusiones, notas técnicas o condiciones especiales de la oferta...',
                  multiline: true
                }
              ]).map((cond, condIdx) => (
                <tr
                  key={String(cond.field)}
                  className={`${condIdx % 2 === 0 ? 'bg-slate-50' : 'bg-white'} text-slate-800 text-xs border-t border-slate-200`}
                >
                  <td className="p-2.5 border-r border-slate-300 align-middle bg-slate-100/90 font-extrabold text-slate-900 text-[11px] uppercase tracking-wide" colSpan={12}>
                    {cond.label}
                  </td>
                  {proponentes.map(prop => {
                    const isAdj = prop.id === adjudicacionState?.proponenteId;
                    const currentVal =
                      cond.field === 'observacionesOferta'
                        ? (prop.observacionesOferta ?? prop.condicionesEspeciales ?? '')
                        : String((prop as any)[cond.field] || '');
                    const handleChangeVal = (val: string) => {
                      if (cond.field === 'observacionesOferta') {
                        // Mantener sincronizado observacionesOferta y condicionesEspeciales para el Acta
                        if (isLockedByStandBy) {
                          alert('Este cuadro comparativo se encuentra en STAND BY asignado al Comité de Contratación. No se puede editar a menos que en el Comité sea marcado como No Adjudicado.');
                          return;
                        }
                        const updated = proponentes.map(p =>
                          p.id === prop.id ? { ...p, observacionesOferta: val, condicionesEspeciales: val } : p
                        );
                        setProponentes(updated);
                        persistChanges(updated);
                      } else {
                        handleUpdateProponenteMeta(prop.id, cond.field, val);
                      }
                    };
                    return (
                      <td
                        key={prop.id}
                        colSpan={propColSpan}
                        className={`p-2 border-r border-slate-300 align-top transition-colors ${
                          isAdj ? 'bg-emerald-50/90 border-l-2 border-r-2 border-emerald-500' : ''
                        }`}
                      >
                        {cond.multiline ? (
                          <textarea
                            rows={2}
                            value={currentVal}
                            onChange={e => handleChangeVal(e.target.value)}
                            placeholder={cond.placeholder}
                            className="w-full px-2.5 py-1.5 bg-slate-50 focus:bg-white text-slate-800 text-[11px] rounded-lg border border-slate-300 focus:border-blue-600 focus:ring-1 focus:ring-blue-600 font-medium transition-all resize-y"
                          />
                        ) : (
                          <input
                            type="text"
                            value={currentVal}
                            onChange={e => handleChangeVal(e.target.value)}
                            placeholder={cond.placeholder}
                            className="w-full px-2.5 py-1.5 bg-slate-50 focus:bg-white text-slate-800 text-[11px] rounded-lg border border-slate-300 focus:border-blue-600 focus:ring-1 focus:ring-blue-600 font-medium transition-all"
                          />
                        )}
                      </td>
                    );
                  })}
                </tr>
              ))}

              {/* Fila: ELECCIÓN Y ADJUDICACIÓN DE CONTRATO */}
              <tr className="bg-slate-900 text-white text-xs border-t-2 border-slate-400">
                <td className="p-3 border-r border-slate-700 align-middle bg-slate-950" colSpan={12}>
                  <div className="flex items-center justify-between">
                    <div>
                      <div className="font-extrabold text-amber-300 text-xs uppercase tracking-wide flex items-center gap-1.5">
                        <Award className="w-4 h-4 text-amber-400" />
                        DECISIÓN DE ADJUDICACIÓN
                      </div>
                      <div className="text-[10px] text-slate-400 mt-0.5">
                        {canAdjudicar
                          ? `✓ Habilitado (${propuestasRecibidasCount}/3 propuestas diligenciadas)`
                          : `🔒 Bloqueado: Se requieren mín. 3 propuestas (${propuestasRecibidasCount}/3)`}
                      </div>
                    </div>
                  </div>
                </td>
                {proponentes.map(prop => {
                  const isAdj = prop.id === adjudicacionState?.proponenteId;
                  return (
                    <td
                      key={prop.id}
                      colSpan={propColSpan}
                      className={`p-3 border-r border-slate-700 text-center align-middle transition-colors ${
                        isAdj ? 'bg-emerald-950/90 border-l-2 border-r-2 border-emerald-400' : 'bg-slate-900'
                      }`}
                    >
                      {isAdj ? (
                        <div className="flex flex-col items-center gap-1.5">
                          <span className="px-3 py-1 rounded-full bg-emerald-600 text-white text-[11px] font-black uppercase tracking-wider flex items-center gap-1 shadow-xs">
                            <CheckCircle2 className="w-3.5 h-3.5 text-amber-300" />
                            PROPONENTE ADJUDICADO
                          </span>
                          <button
                            type="button"
                            onClick={() => setIsAdjudicacionModalOpen(true)}
                            className="px-3 py-1 bg-white hover:bg-emerald-100 text-emerald-950 font-black rounded-lg text-xs cursor-pointer transition-all shadow-xs"
                          >
                            Ver Acta y Firmas ({firmasCompletadasCount}/4) →
                          </button>
                        </div>
                      ) : canAdjudicar ? (
                        <button
                          type="button"
                          onClick={() => handleSelectAdjudicar(prop.id)}
                          className="w-full py-2 px-3 bg-emerald-700 hover:bg-emerald-600 text-white rounded-xl text-xs font-black transition-all cursor-pointer flex items-center justify-center gap-2 shadow-xs active:scale-95"
                          title={`Elegir a ${prop.nombre} para adjudicar el contrato`}
                        >
                          <input
                            type="checkbox"
                            checked={false}
                            readOnly
                            className="w-4 h-4 rounded text-emerald-500 cursor-pointer pointer-events-none"
                          />
                          <span>Elegir para Adjudicar</span>
                        </button>
                      ) : (
                        <div
                          className="flex items-center justify-center gap-2 py-1.5 px-2 bg-slate-950/80 rounded-xl border border-slate-800 text-slate-500 text-[10.5px] cursor-not-allowed"
                          title="Se requieren al menos 3 propuestas recibidas o diligenciadas"
                        >
                          <Lock className="w-3.5 h-3.5 text-slate-500" />
                          <span>Requiere mín. 3 propuestas ({propuestasRecibidasCount}/3)</span>
                        </div>
                      )}
                    </td>
                  );
                })}
              </tr>
            </tbody>
          </table>
        </div>
          </div>

          {/* ================= CARA TRASERA: ANÁLISIS DIFERENCIADOR ================= */}
          <div
            className={`col-start-1 row-start-1 bg-white rounded-2xl border-2 border-purple-400 shadow-lg overflow-hidden ${
              showAnalisisDiferenciador ? 'pointer-events-auto' : 'pointer-events-none max-h-[calc(100vh-80px)]'
            }`}
            style={{
              transform: 'rotateY(180deg)',
              backfaceVisibility: 'hidden',
              WebkitBackfaceVisibility: 'hidden'
            }}
          >
            {/* Back Toolbar */}
            <div className="px-4 py-2.5 bg-gradient-to-r from-[#1e1b4b] via-[#3b0764] to-[#1e1b4b] text-white border-b border-purple-400/40 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={showTopChrome}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 bg-white/10 hover:bg-white/20 text-white border border-white/25 rounded-lg text-[11px] font-black transition-colors cursor-pointer"
                  title="Desplegar barra de módulos, acciones del cuadro y asignación a Comité"
                >
                  <PanelTop className="w-3.5 h-3.5 text-amber-300" />
                  <span>Menú / Paneles</span>
                </button>
                <ArrowUpDown className="w-4 h-4 text-amber-300" />
                <span className="font-black tracking-wide uppercase">
                  Análisis Diferenciador por Ítem ({proponentes.length} Proponentes)
                </span>
                {isSumInstMode && (
                  <span className="px-2 py-0.5 rounded-full bg-teal-400 text-slate-950 text-[10px] font-black uppercase">
                    SUM+INST · REGLA 50/50 PPTO
                  </span>
                )}
                <span className="px-2 py-0.5 rounded-full bg-amber-400 text-slate-950 text-[10px] font-black uppercase">
                  REVERSO · DIFERENCIAS
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-2.5">
                <span className="text-[10.5px] text-purple-200 hidden xl:inline">
                  Dif. Cant = Pend. x Contratar − Cant. Sol. · Precio×Cant = Dif. Cant × Unit. Prop. · Dif. Precio = Cant. Sol. × (Unit. Prop. − {isSumInstMode ? '50% Unit. Ppto' : 'Unit. Ppto'})
                </span>
                <button
                  type="button"
                  onClick={() => setShowAnalisisDiferenciador(false)}
                  className="inline-flex items-center gap-2 px-4 py-2 bg-amber-400 hover:bg-amber-300 text-slate-950 rounded-xl text-xs font-black shadow-md transition-all cursor-pointer active:scale-95"
                  title="Voltear la tarjeta para regresar a los valores de las propuestas"
                >
                  <RotateCcw className="w-4 h-4 text-slate-950" />
                  <span>Volver a Propuestas (Frente)</span>
                </button>
              </div>
            </div>

            {/* Formulas Strip */}
            <div className="px-5 py-2 bg-purple-50 border-b border-purple-200 flex flex-wrap items-center gap-x-5 gap-y-1 text-[11px] text-purple-950">
              <span><strong>Diferencia por Cantidad:</strong> Cant. Pendiente por Contratar − Cant. Solicitada</span>
              <span><strong>Precio por Cantidad:</strong> (Dif. por Cantidad) × Vr. Unitario Proponente</span>
              <span>
                <strong>Diferencia por Precio:</strong>{' '}
                {isSumInstMode
                  ? 'Cant. Solicitada × (Vr. Unit. Bloque − 50% Vr. Unit. Presupuesto) [Regla 50/50 Suministro / Instalación]'
                  : 'Cant. Solicitada × (Vr. Unit. Contratista − Vr. Unit. Presupuesto)'}
              </span>
            </div>

            {/* Scrollable Back Analysis Table */}
            <div className={`overflow-x-auto ${isTopChromePinned ? 'max-h-[60vh]' : 'max-h-[calc(100vh-145px)]'}`}>
              <table className="w-full text-xs border-collapse">
                <thead className="sticky top-0 z-20 bg-slate-900 text-white shadow-xs">
                  {/* Back Header Row 1 (Auto-oculta en modo compacto igual que el frente) */}
                  {!isContractorRowVisible ? (
                    <tr
                      onMouseEnter={showContractorRow}
                      className="border-b border-slate-700 bg-slate-950 cursor-pointer"
                      title="Acerca el cursor o haz clic para ver el resumen completo de encabezados"
                    >
                      <th colSpan={4} onClick={showContractorRow} className="px-2.5 py-1.5 text-left border-r border-slate-700">
                        <div className="flex items-center justify-between gap-2">
                          <span className="px-1.5 py-0.5 rounded bg-purple-500/30 text-purple-200 font-mono text-[10px] font-black border border-purple-400/40">
                            {activeRequerimiento.consecutivoCodigo}
                          </span>
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-purple-900/80 text-purple-200 text-[9.5px] font-black border border-purple-500/40">
                            <ChevronDown className="w-3 h-3 text-amber-300" />
                            Resumen Proponentes
                          </span>
                        </div>
                      </th>
                      <th colSpan={3} onClick={showContractorRow} className="px-2.5 py-1.5 bg-[#162a52] border-r border-indigo-400/50 text-left">
                        <div className="flex items-center justify-between gap-1">
                          <span className="text-[10px] font-black text-indigo-200 uppercase">PEND. CONTR.</span>
                          <span className="font-mono font-black text-white text-[11px]">{fmtMoney(calculations.totalPresPendiente)}</span>
                        </div>
                      </th>
                      <th colSpan={3} onClick={showContractorRow} className="px-2.5 py-1.5 bg-[#0c3547] border-r-2 border-sky-400/60 text-left">
                        <div className="flex items-center justify-between gap-1">
                          <span className="text-[10px] font-black text-sky-200 uppercase">PROYECTADO</span>
                          <span className="font-mono font-black text-sky-100 text-[11px]">{fmtMoney(calculations.totalProyectado)}</span>
                        </div>
                      </th>
                      {proponentes.map((prop, propIdx) => {
                        const res = calculations.propResults.find(r => r.propId === prop.id);
                        const isAdj = prop.id === adjudicacionState?.proponenteId;
                        return (
                          <th
                            key={prop.id}
                            colSpan={propColSpan}
                            onClick={showContractorRow}
                            className={`px-2.5 py-1.5 border-r text-left ${
                              isAdj
                                ? 'bg-[#06422d] border-emerald-400'
                                : propIdx % 2 === 0
                                ? 'bg-[#2e1065] border-purple-500/40'
                                : 'bg-[#1e1b4b] border-purple-500/40'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-[11px] font-black text-white truncate">
                                #{propIdx + 1} · {prop.nombre || `Proponente ${propIdx + 1}`}
                              </span>
                              <span className="font-mono text-[10px] text-amber-300 font-black shrink-0">
                                {fmtSignedMoney((res?.totalPrecioPorCantidad || 0) + (res?.totalDifPrecio || 0))}
                              </span>
                            </div>
                          </th>
                        );
                      })}
                    </tr>
                  ) : (
                  <tr
                    onMouseEnter={showContractorRow}
                    onMouseLeave={scheduleHideContractorRow}
                    className="border-b border-slate-700"
                  >
                    <th colSpan={4} className="p-3 text-left bg-slate-950 border-r border-slate-700 align-top">
                      <div className="space-y-1.5 max-w-[380px]">
                        <div className="flex items-center justify-between gap-2">
                          <span className="px-2 py-0.5 rounded bg-purple-500/30 text-purple-200 font-mono text-[11px] font-black border border-purple-400/40">
                            {activeRequerimiento.consecutivoCodigo}
                          </span>
                          <span className="text-[10px] text-slate-400 font-bold uppercase truncate">
                            {obra?.nombreObra || activeRequerimiento.obraNombre}
                          </span>
                        </div>
                        <div className="text-[11px] font-bold text-white line-clamp-2">
                          {activeRequerimiento.objetoContrato || activeRequerimiento.nombre}
                        </div>
                        <div className="text-[10px] text-purple-300">
                          Base cantidad: <strong>Pendiente por contratar</strong>.{isSumInstMode ? ' Regla 50/50 sobre Vr. Unit. Ppto.' : ''}
                        </div>
                      </div>
                    </th>

                    {/* PRESUPUESTO PENDIENTE POR CONTRATAR Reference Group */}
                    <th colSpan={3} className="p-3 text-left bg-[#162a52] border-r border-indigo-400/50 align-top min-w-[240px]">
                      <div className="space-y-1">
                        <div className="flex items-center justify-between border-b border-indigo-400/30 pb-1">
                          <span className="text-[10.5px] font-black text-indigo-200 uppercase">PEND. POR CONTRATAR</span>
                          <span className="text-[9px] font-black px-1.5 py-0.5 rounded bg-indigo-500/30 text-indigo-100">
                            {isSumInstMode ? '50/50 UNIT.' : 'SALDO PPTO'}
                          </span>
                        </div>
                        <div className="pt-1">
                          <span className="text-[9.5px] text-indigo-300 uppercase block">Total Pend. por Contratar:</span>
                          <span className="font-mono font-black text-white text-sm">{fmtMoney(calculations.totalPresPendiente)}</span>
                        </div>
                      </div>
                    </th>

                    {/* PROYECTADO Reference Group */}
                    <th colSpan={3} className="p-3 text-left bg-[#0c3547] border-r-2 border-sky-400/60 align-top min-w-[240px]">
                      <div className="space-y-1">
                        <div className="flex items-center justify-between border-b border-sky-400/30 pb-1">
                          <span className="text-[10.5px] font-black text-sky-200 uppercase">PROYECTADO</span>
                          <span className="text-[9px] font-black px-1.5 py-0.5 rounded bg-sky-500/30 text-sky-100">BASE</span>
                        </div>
                        <div className="pt-1">
                          <span className="text-[9.5px] text-sky-300 uppercase block">Total Proyectado:</span>
                          <span className="font-mono font-black text-sky-100 text-sm">{fmtMoney(calculations.totalProyectado)}</span>
                        </div>
                      </div>
                    </th>

                    {/* Proponent Variance Header Cards */}
                    {proponentes.map((prop, propIdx) => {
                      const res = calculations.propResults.find(r => r.propId === prop.id);
                      const isAdj = prop.id === adjudicacionState?.proponenteId;
                      return (
                        <th
                          key={prop.id}
                          colSpan={propColSpan}
                          className={`p-3 text-left border-r align-top min-w-[310px] ${
                            isAdj
                              ? 'bg-[#06422d] border-emerald-400'
                              : propIdx % 2 === 0
                              ? 'bg-[#2e1065] border-purple-500/40'
                              : 'bg-[#1e1b4b] border-purple-500/40'
                          }`}
                        >
                          <div className="space-y-1.5">
                            <div className="flex items-center justify-between gap-1 border-b border-white/15 pb-1">
                              <span className="text-[10px] font-black uppercase text-amber-300">
                                PROPONENTE #{propIdx + 1}
                              </span>
                              {isAdj && (
                                <span className="px-1.5 py-0.5 rounded-full bg-emerald-500 text-white text-[9px] font-black uppercase">
                                  ★ Adjudicado
                                </span>
                              )}
                            </div>
                            <div className="text-xs font-black text-white truncate" title={prop.nombre}>
                              {prop.nombre || `Proponente ${propIdx + 1}`}
                            </div>
                            {isSumInstMode ? (
                              <div className="grid grid-cols-2 gap-1.5 pt-1 text-[9.5px] font-mono">
                                <div className="bg-amber-950/50 rounded px-2 py-1 border border-amber-500/30">
                                  <span className="text-[8.5px] text-amber-200 uppercase block font-sans font-bold">SUMINISTRO (50% Ppto)</span>
                                  <div className="flex justify-between gap-1">
                                    <span className="text-slate-300">P×C:</span>
                                    <span className="font-black text-amber-200">{fmtSignedMoney(res?.totalPrecioPorCantidadSum || 0)}</span>
                                  </div>
                                  <div className="flex justify-between gap-1">
                                    <span className="text-slate-300">Dif.$:</span>
                                    <span className={`font-black ${(res?.totalDifPrecioSum || 0) > 0.01 ? 'text-rose-300' : 'text-emerald-300'}`}>
                                      {fmtSignedMoney(res?.totalDifPrecioSum || 0)}
                                    </span>
                                  </div>
                                </div>
                                <div className="bg-teal-950/50 rounded px-2 py-1 border border-teal-500/30">
                                  <span className="text-[8.5px] text-teal-200 uppercase block font-sans font-bold">INSTALACIÓN (50% Ppto)</span>
                                  <div className="flex justify-between gap-1">
                                    <span className="text-slate-300">P×C:</span>
                                    <span className="font-black text-teal-200">{fmtSignedMoney(res?.totalPrecioPorCantidadInst || 0)}</span>
                                  </div>
                                  <div className="flex justify-between gap-1">
                                    <span className="text-slate-300">Dif.$:</span>
                                    <span className={`font-black ${(res?.totalDifPrecioInst || 0) > 0.01 ? 'text-rose-300' : 'text-emerald-300'}`}>
                                      {fmtSignedMoney(res?.totalDifPrecioInst || 0)}
                                    </span>
                                  </div>
                                </div>
                              </div>
                            ) : (
                              <div className="grid grid-cols-2 gap-1.5 pt-1 text-[10px] font-mono">
                                <div className="bg-black/25 rounded px-2 py-1 border border-white/10">
                                  <span className="text-[8.5px] text-purple-200 uppercase block">Precio × Cant.</span>
                                  <span className={`font-black ${(res?.totalPrecioPorCantidad || 0) < 0 ? 'text-rose-300' : 'text-emerald-300'}`}>
                                    {fmtSignedMoney(res?.totalPrecioPorCantidad || 0)}
                                  </span>
                                </div>
                                <div className="bg-black/25 rounded px-2 py-1 border border-white/10">
                                  <span className="text-[8.5px] text-purple-200 uppercase block">Dif. × Precio</span>
                                  <span className={`font-black ${(res?.totalDifPrecio || 0) > 0.01 ? 'text-rose-300' : 'text-emerald-300'}`}>
                                    {fmtSignedMoney(res?.totalDifPrecio || 0)}
                                  </span>
                                </div>
                              </div>
                            )}
                          </div>
                        </th>
                      );
                    })}
                  </tr>
                  )}

                  {/* Back Header Row 1b (solo SUM+INST): Subgrupos SUMINISTRO (50% PPTO) | INSTALACIÓN (50% PPTO) */}
                  {isSumInstMode && (
                    <tr className="bg-slate-950 text-white text-[10px] font-black uppercase tracking-wider border-b border-slate-700">
                      <th colSpan={4} className="p-1.5 border-r border-slate-700 text-left text-slate-400">
                        ÍTEMS POR CONTRATAR
                      </th>
                      <th colSpan={3} className="p-1.5 border-r border-indigo-400/50 text-center bg-[#162a52] text-indigo-200">
                        PENDIENTE POR CONTRATAR (50/50)
                      </th>
                      <th colSpan={3} className="p-1.5 border-r-2 border-sky-400/60 text-center bg-[#0c3547] text-sky-200">
                        PROYECTADO
                      </th>
                      {proponentes.map(prop => (
                        <React.Fragment key={prop.id}>
                          <th colSpan={3} className="p-1.5 border-r border-amber-600/50 text-center bg-amber-950/75 text-amber-200">
                            SUMINISTRO (50% VR. UNIT. PPTO)
                          </th>
                          <th colSpan={3} className="p-1.5 border-r-2 border-purple-400/60 text-center bg-teal-950/80 text-teal-200">
                            INSTALACIÓN (50% VR. UNIT. PPTO)
                          </th>
                        </React.Fragment>
                      ))}
                    </tr>
                  )}

                  {/* Back Header Row 2: Column Subheaders */}
                  <tr className="bg-slate-900 text-slate-300 text-[10.5px] border-b border-slate-700">
                    <th className="p-2 border-r border-slate-700 text-left w-24">ÍTEM / SUB</th>
                    <th className="p-2 border-r border-slate-700 text-left min-w-[240px]">DESCRIPCIÓN</th>
                    <th className="p-2 border-r border-slate-700 text-center w-16">UNIDAD</th>
                    <th className="p-2 border-r border-slate-700 text-right w-20">CANT. SOL.</th>

                    <th className="p-2 border-r border-indigo-800/70 text-right min-w-[95px] bg-[#1e3463] text-amber-200 font-bold whitespace-nowrap" title="Cantidad Pendiente por Contratar (Saldo por Contratar)">
                      CANT. PEND. CONTR.
                    </th>
                    <th className="p-2 border-r border-indigo-800/70 text-right min-w-[130px] bg-[#1e3463] text-indigo-200 font-semibold whitespace-nowrap">
                      {isSumInstMode ? 'VR. UNIT. PPTO (100%)' : 'VR. UNIT. PPTO'}
                    </th>
                    <th className="p-2 border-r border-indigo-400/50 text-right min-w-[135px] bg-[#162a52] text-white font-black whitespace-nowrap">
                      VR. TOTAL PEND.
                    </th>

                    <th className="p-2 border-r border-sky-800/70 text-right min-w-[85px] bg-[#114257] text-sky-200 font-semibold whitespace-nowrap">CANT. PROY</th>
                    <th className="p-2 border-r border-sky-800/70 text-right min-w-[130px] bg-[#114257] text-sky-200 font-semibold whitespace-nowrap">VR. UNIT. PROY</th>
                    <th className="p-2 border-r-2 border-sky-400/60 text-right min-w-[135px] bg-[#0c3547] text-white font-black whitespace-nowrap">VR. TOTAL PROY</th>

                    {proponentes.map(prop => (
                      isSumInstMode ? (
                        <React.Fragment key={prop.id}>
                          <th className="p-2 border-r border-amber-700/60 text-center min-w-[95px] bg-amber-950/80 text-amber-100 font-black leading-tight">
                            DIF. CANTIDAD
                          </th>
                          <th className="p-2 border-r border-amber-700/60 text-center min-w-[130px] bg-amber-950 text-amber-200 font-black leading-tight">
                            PRECIO × CANT. SUM
                          </th>
                          <th className="p-2 border-r border-amber-500/70 text-center min-w-[130px] bg-amber-900/90 text-white font-black leading-tight">
                            DIF. PRECIO SUM (50%)
                          </th>
                          <th className="p-2 border-r border-teal-700/60 text-center min-w-[95px] bg-teal-950/80 text-teal-100 font-black leading-tight">
                            DIF. CANTIDAD
                          </th>
                          <th className="p-2 border-r border-teal-700/60 text-center min-w-[130px] bg-teal-950 text-teal-200 font-black leading-tight">
                            PRECIO × CANT. INST
                          </th>
                          <th className="p-2 border-r-2 border-purple-400/60 text-center min-w-[130px] bg-teal-900/90 text-white font-black leading-tight">
                            DIF. PRECIO INST (50%)
                          </th>
                        </React.Fragment>
                      ) : (
                        <React.Fragment key={prop.id}>
                          <th className="p-2 border-r border-purple-700/60 text-center min-w-[105px] bg-purple-950 text-purple-100 font-black leading-tight">
                            DIFERENCIA POR CANTIDAD
                          </th>
                          <th className="p-2 border-r border-purple-700/60 text-center min-w-[135px] bg-[#2e1065] text-amber-200 font-black leading-tight">
                            PRECIO POR CANTIDAD
                          </th>
                          <th className="p-2 border-r-2 border-purple-400/60 text-center min-w-[135px] bg-indigo-950 text-white font-black leading-tight">
                            DIFERENCIA POR PRECIO
                          </th>
                        </React.Fragment>
                      )
                    ))}
                  </tr>
                </thead>

                <tbody
                  onMouseEnter={scheduleHideContractorRow}
                  onMouseDown={() => {
                    if (!isContractorRowPinned && isContractorRowOpen) {
                      setIsContractorRowOpen(false);
                    }
                  }}
                  className="divide-y divide-slate-200 font-sans text-xs"
                >
                  {capitulos.map(cap => (
                    <React.Fragment key={cap.codigo}>
                      {/* Chapter Row */}
                      <tr className="bg-[#002060] text-white font-black text-xs">
                        <td className="p-2 border-r border-blue-900">{cap.codigo}</td>
                        <td className="p-2 border-r border-blue-900 uppercase" colSpan={3}>
                          CAPÍTULO {cap.codigo}: {cap.nombre}
                        </td>
                        <td className="p-2 border-r border-indigo-800/60 text-right text-indigo-200 font-mono text-[10px] italic bg-[#162a52]/90" colSpan={2}>
                          Subt. Pend.
                        </td>
                        <td className="p-2 border-r border-indigo-400/50 text-right font-mono font-black text-white bg-[#162a52]">
                          {fmtMoney(calculations.capPresPendSubtotals[cap.codigo] || 0)}
                        </td>
                        <td className="p-2 border-r border-sky-800/60 text-right text-sky-200 font-mono text-[10px] italic bg-[#0c3547]/90" colSpan={2}>
                          Subt. Proy
                        </td>
                        <td className="p-2 border-r-2 border-sky-400/60 text-right font-mono font-black text-sky-100 bg-[#0c3547]">
                          {fmtMoney(calculations.capProySubtotals[cap.codigo] || 0)}
                        </td>
                        {proponentes.map(prop => {
                          const res = calculations.propResults.find(r => r.propId === prop.id);
                          const sub = res?.capDiffSubtotals[cap.codigo] || {
                            precioPorCantidad: 0,
                            difPrecio: 0,
                            precioPorCantidadSum: 0,
                            difPrecioSum: 0,
                            precioPorCantidadInst: 0,
                            difPrecioInst: 0
                          };
                          if (isSumInstMode) {
                            return (
                              <React.Fragment key={prop.id}>
                                <td className="p-2 border-r border-amber-800/60 text-right text-amber-200 font-mono text-[10px] italic">
                                  Subt. Sum
                                </td>
                                <td className="p-2 border-r border-amber-800/60 text-right font-mono font-black text-amber-200">
                                  {fmtSignedMoney(sub.precioPorCantidadSum)}
                                </td>
                                <td className="p-2 border-r border-amber-500/60 text-right font-mono font-black text-white">
                                  {fmtSignedMoney(sub.difPrecioSum)}
                                </td>
                                <td className="p-2 border-r border-teal-800/60 text-right text-teal-200 font-mono text-[10px] italic">
                                  Subt. Inst
                                </td>
                                <td className="p-2 border-r border-teal-800/60 text-right font-mono font-black text-teal-200">
                                  {fmtSignedMoney(sub.precioPorCantidadInst)}
                                </td>
                                <td className="p-2 border-r-2 border-purple-500/60 text-right font-mono font-black text-white">
                                  {fmtSignedMoney(sub.difPrecioInst)}
                                </td>
                              </React.Fragment>
                            );
                          }
                          return (
                            <React.Fragment key={prop.id}>
                              <td className="p-2 border-r border-purple-900 text-right text-purple-200 font-mono text-[10px] italic">
                                Subt. Cap.
                              </td>
                              <td className="p-2 border-r border-purple-900 text-right font-mono font-black text-amber-200">
                                {fmtSignedMoney(sub.precioPorCantidad)}
                              </td>
                              <td className="p-2 border-r-2 border-purple-500/60 text-right font-mono font-black text-white">
                                {fmtSignedMoney(sub.difPrecio)}
                              </td>
                            </React.Fragment>
                          );
                        })}
                      </tr>

                      {/* Items */}
                      {cap.items.map(item => (
                        <React.Fragment key={item.codigo}>
                          <tr className="bg-[#dcf0d8] text-slate-950 font-bold text-[11px] border-t border-slate-300">
                            <td className="p-1.5 pl-3 border-r border-slate-300 font-mono">{item.codigo}</td>
                            <td className="p-1.5 border-r border-slate-300 uppercase" colSpan={3}>
                              {item.nombre}
                            </td>
                            <td className="p-1.5 border-r border-indigo-200 text-right text-indigo-800 font-mono text-[10px] italic bg-indigo-100/70" colSpan={2}>
                              Subt. Pend.
                            </td>
                            <td className="p-1.5 border-r border-indigo-300 text-right font-mono font-black text-indigo-950 bg-indigo-100/90">
                              {fmtMoney(calculations.itemPresPendSubtotals[item.codigo] || 0)}
                            </td>
                            <td className="p-1.5 border-r border-sky-200 text-right text-sky-800 font-mono text-[10px] italic bg-sky-100/70" colSpan={2}>
                              Subt. Proy
                            </td>
                            <td className="p-1.5 border-r-2 border-sky-400/70 text-right font-mono font-black text-sky-950 bg-sky-100/90">
                              {fmtMoney(calculations.itemProySubtotals[item.codigo] || 0)}
                            </td>
                            {proponentes.map(prop => {
                              const res = calculations.propResults.find(r => r.propId === prop.id);
                              const sub = res?.itemDiffSubtotals[item.codigo] || {
                                precioPorCantidad: 0,
                                difPrecio: 0,
                                precioPorCantidadSum: 0,
                                difPrecioSum: 0,
                                precioPorCantidadInst: 0,
                                difPrecioInst: 0
                              };
                              if (isSumInstMode) {
                                return (
                                  <React.Fragment key={prop.id}>
                                    <td className="p-1.5 border-r border-slate-300 text-right text-amber-800 font-mono text-[10px] italic bg-amber-50/50">
                                      Subt. Sum
                                    </td>
                                    <td className="p-1.5 border-r border-slate-300 text-right font-mono font-bold text-slate-900 bg-amber-50/60">
                                      {fmtSignedMoney(sub.precioPorCantidadSum)}
                                    </td>
                                    <td className="p-1.5 border-r border-amber-300 text-right font-mono font-bold text-slate-900 bg-amber-50/70">
                                      {fmtSignedMoney(sub.difPrecioSum)}
                                    </td>
                                    <td className="p-1.5 border-r border-slate-300 text-right text-teal-800 font-mono text-[10px] italic bg-teal-50/50">
                                      Subt. Inst
                                    </td>
                                    <td className="p-1.5 border-r border-slate-300 text-right font-mono font-bold text-slate-900 bg-teal-50/60">
                                      {fmtSignedMoney(sub.precioPorCantidadInst)}
                                    </td>
                                    <td className="p-1.5 border-r-2 border-purple-300 text-right font-mono font-bold text-slate-900 bg-teal-50/70">
                                      {fmtSignedMoney(sub.difPrecioInst)}
                                    </td>
                                  </React.Fragment>
                                );
                              }
                              return (
                                <React.Fragment key={prop.id}>
                                  <td className="p-1.5 border-r border-slate-300 text-right text-slate-600 font-mono text-[10px] italic">
                                    Subt. Ítem
                                  </td>
                                  <td className="p-1.5 border-r border-slate-300 text-right font-mono font-bold text-slate-900">
                                    {fmtSignedMoney(sub.precioPorCantidad)}
                                  </td>
                                  <td className="p-1.5 border-r-2 border-purple-300 text-right font-mono font-bold text-slate-900">
                                    {fmtSignedMoney(sub.difPrecio)}
                                  </td>
                                </React.Fragment>
                              );
                            })}
                          </tr>

                          {/* Insumos */}
                          {item.insumos.map((ins, insIdx) => {
                            const insKey = getInsumoKey(cap.codigo, item.codigo, ins.nombre, insIdx);
                            const pendVal = (Number(ins.saldoCant) || 0) * (Number(ins.presUnit) || 0);
                            return (
                              <tr key={insIdx} className="hover:bg-purple-50/40 transition-colors text-[11px]">
                                <td className="p-1.5 text-center text-slate-400 border-r border-slate-200 font-mono text-[10px]">-</td>
                                <td className="p-1.5 pl-6 border-r border-slate-200 text-slate-800 font-medium">{ins.nombre}</td>
                                <td className="p-1.5 border-r border-slate-200 text-center text-slate-500 font-mono">{ins.um}</td>
                                <td className="p-1.5 border-r border-slate-200 text-right font-mono font-bold text-slate-700">{fmtQty(ins.solCant)}</td>

                                {/* Pendiente por Contratar (Base del Análisis Diferenciador) */}
                                <td
                                  className="p-1.5 border-r border-indigo-200/70 text-right font-mono font-bold text-indigo-950 bg-indigo-50/60"
                                  title={`Presupuesto: ${fmtQty(ins.presCant)} · Asegurado: ${fmtQty(ins.aseguradoCant)} · Pendiente por contratar: ${fmtQty(ins.saldoCant)}`}
                                >
                                  {fmtQty(ins.saldoCant)}
                                </td>
                                <td
                                  className="p-1.5 border-r border-indigo-200/70 text-right font-mono text-indigo-800 bg-indigo-50/40"
                                  title={isSumInstMode ? `100%: ${fmtMoney(ins.presUnit)} · Regla 50/50: ${fmtMoney(ins.presUnit * 0.5)} Sum / ${fmtMoney(ins.presUnit * 0.5)} Inst` : undefined}
                                >
                                  {ins.presUnit > 0 ? fmtMoney(ins.presUnit) : '$ 0'}
                                  {isSumInstMode && ins.presUnit > 0 && (
                                    <span className="block text-[9px] text-indigo-500">50%: {fmtMoney(ins.presUnit * 0.5)}</span>
                                  )}
                                </td>
                                <td className="p-1.5 border-r border-indigo-300 text-right font-mono font-bold text-indigo-950 bg-indigo-50/70">{fmtMoney(pendVal)}</td>

                                {/* Proyectado */}
                                <td className="p-1.5 border-r border-sky-200/70 text-right font-mono text-sky-900 bg-sky-50/40">{fmtQty(ins.proyCant)}</td>
                                <td className="p-1.5 border-r border-sky-200/70 text-right font-mono text-sky-800 bg-sky-50/40">{ins.proyUnit > 0 ? fmtMoney(ins.proyUnit) : '$ 0'}</td>
                                <td className="p-1.5 border-r-2 border-sky-400/70 text-right font-mono font-bold text-sky-950 bg-sky-50/70">{fmtMoney(ins.proyVal)}</td>

                                {/* Columnas del Análisis Diferenciador por Proponente (6 cols en SUM+INST, 3 cols en otros) */}
                                {proponentes.map(prop => {
                                  const res = calculations.propResults.find(r => r.propId === prop.id);
                                  const info = res?.insumoPrices[insKey] || {
                                    difCantidad: 0,
                                    precioPorCantidad: 0,
                                    difPrecio: 0,
                                    precioPorCantidadSum: 0,
                                    difPrecioSum: 0,
                                    precioPorCantidadInst: 0,
                                    difPrecioInst: 0
                                  };
                                  if (isSumInstMode) {
                                    return (
                                      <React.Fragment key={prop.id}>
                                        {/* SUMINISTRO: DIFERENCIA POR CANTIDAD */}
                                        <td className={`p-1.5 border-r border-amber-200/70 text-center font-mono font-bold ${
                                          info.difCantidad < -0.001
                                            ? 'text-rose-700 bg-rose-50/50'
                                            : info.difCantidad > 0.001
                                            ? 'text-emerald-700 bg-emerald-50/40'
                                            : 'text-slate-600 bg-amber-50/20'
                                        }`}>
                                          {fmtQty(info.difCantidad)}
                                        </td>
                                        {/* SUMINISTRO: PRECIO POR CANTIDAD */}
                                        <td className={`p-1.5 border-r border-amber-200/70 text-right font-mono font-black ${
                                          info.precioPorCantidadSum < -0.01
                                            ? 'text-rose-800 bg-rose-50/60'
                                            : info.precioPorCantidadSum > 0.01
                                            ? 'text-slate-900 bg-amber-50/40'
                                            : 'text-slate-500 bg-amber-50/20'
                                        }`}>
                                          {fmtSignedMoney(info.precioPorCantidadSum)}
                                        </td>
                                        {/* SUMINISTRO: DIFERENCIA POR PRECIO (50% PPTO) */}
                                        <td className={`p-1.5 border-r border-amber-300 text-right font-mono font-bold ${
                                          info.difPrecioSum > 0.01
                                            ? 'text-rose-700 bg-rose-50/50'
                                            : info.difPrecioSum < -0.01
                                            ? 'text-emerald-700 bg-emerald-50/50'
                                            : 'text-slate-500 bg-amber-50/20'
                                        }`}>
                                          {fmtSignedMoney(info.difPrecioSum)}
                                        </td>

                                        {/* INSTALACIÓN: DIFERENCIA POR CANTIDAD */}
                                        <td className={`p-1.5 border-r border-teal-200/70 text-center font-mono font-bold ${
                                          info.difCantidad < -0.001
                                            ? 'text-rose-700 bg-rose-50/50'
                                            : info.difCantidad > 0.001
                                            ? 'text-emerald-700 bg-emerald-50/40'
                                            : 'text-slate-600 bg-teal-50/20'
                                        }`}>
                                          {fmtQty(info.difCantidad)}
                                        </td>
                                        {/* INSTALACIÓN: PRECIO POR CANTIDAD */}
                                        <td className={`p-1.5 border-r border-teal-200/70 text-right font-mono font-black ${
                                          info.precioPorCantidadInst < -0.01
                                            ? 'text-rose-800 bg-rose-50/60'
                                            : info.precioPorCantidadInst > 0.01
                                            ? 'text-slate-900 bg-teal-50/40'
                                            : 'text-slate-500 bg-teal-50/20'
                                        }`}>
                                          {fmtSignedMoney(info.precioPorCantidadInst)}
                                        </td>
                                        {/* INSTALACIÓN: DIFERENCIA POR PRECIO (50% PPTO) */}
                                        <td className={`p-1.5 border-r-2 border-purple-300 text-right font-mono font-bold ${
                                          info.difPrecioInst > 0.01
                                            ? 'text-rose-700 bg-rose-50/50'
                                            : info.difPrecioInst < -0.01
                                            ? 'text-emerald-700 bg-emerald-50/50'
                                            : 'text-slate-500 bg-teal-50/20'
                                        }`}>
                                          {fmtSignedMoney(info.difPrecioInst)}
                                        </td>
                                      </React.Fragment>
                                    );
                                  }
                                  return (
                                    <React.Fragment key={prop.id}>
                                      {/* DIFERENCIA POR CANTIDAD */}
                                      <td className={`p-1.5 border-r border-purple-200/70 text-center font-mono font-bold ${
                                        info.difCantidad < -0.001
                                          ? 'text-rose-700 bg-rose-50/40'
                                          : info.difCantidad > 0.001
                                          ? 'text-emerald-700 bg-emerald-50/40'
                                          : 'text-slate-600'
                                      }`}>
                                        {fmtQty(info.difCantidad)}
                                      </td>

                                      {/* PRECIO POR CANTIDAD */}
                                      <td className={`p-1.5 border-r border-purple-200/70 text-right font-mono font-black ${
                                        info.precioPorCantidad < -0.01
                                          ? 'text-rose-800 bg-rose-50/50'
                                          : info.precioPorCantidad > 0.01
                                          ? 'text-slate-900 bg-purple-50/40'
                                          : 'text-slate-500'
                                      }`}>
                                        {fmtSignedMoney(info.precioPorCantidad)}
                                      </td>

                                      {/* DIFERENCIA POR PRECIO */}
                                      <td className={`p-1.5 border-r-2 border-purple-300 text-right font-mono font-bold ${
                                        info.difPrecio > 0.01
                                          ? 'text-rose-700 bg-rose-50/50'
                                          : info.difPrecio < -0.01
                                          ? 'text-emerald-700 bg-emerald-50/50'
                                          : 'text-slate-500'
                                      }`}>
                                        {fmtSignedMoney(info.difPrecio)}
                                      </td>
                                    </React.Fragment>
                                  );
                                })}
                              </tr>
                            );
                          })}
                        </React.Fragment>
                      ))}
                    </React.Fragment>
                  ))}

                  {/* Fila TOTAL del Análisis Diferenciador */}
                  <tr className="bg-[#1e1b4b] text-white font-black text-xs border-t-2 border-purple-400">
                    <td className="p-3 border-r border-purple-800 uppercase tracking-wider" colSpan={4}>
                      TOTAL ANÁLISIS DIFERENCIADOR
                    </td>
                    <td className="p-3 border-r border-indigo-400/50 text-right font-mono text-sm bg-[#162a52]" colSpan={3}>
                      {fmtMoney(calculations.totalPresPendiente)}
                    </td>
                    <td className="p-3 border-r-2 border-sky-400/60 text-right font-mono text-sm bg-[#0c3547]" colSpan={3}>
                      {fmtMoney(calculations.totalProyectado)}
                    </td>
                    {proponentes.map(prop => {
                      const res = calculations.propResults.find(r => r.propId === prop.id);
                      if (isSumInstMode) {
                        return (
                          <React.Fragment key={prop.id}>
                            <td className="p-3 border-r border-amber-800/70 text-center text-amber-300 text-[10px]">
                              SUM
                            </td>
                            <td className="p-3 border-r border-amber-800/70 text-right font-mono text-sm text-amber-300">
                              {fmtSignedMoney(res?.totalPrecioPorCantidadSum || 0)}
                            </td>
                            <td className="p-3 border-r border-amber-500/60 text-right font-mono text-sm text-emerald-300">
                              {fmtSignedMoney(res?.totalDifPrecioSum || 0)}
                            </td>
                            <td className="p-3 border-r border-teal-800/70 text-center text-teal-300 text-[10px]">
                              INST
                            </td>
                            <td className="p-3 border-r border-teal-800/70 text-right font-mono text-sm text-teal-300">
                              {fmtSignedMoney(res?.totalPrecioPorCantidadInst || 0)}
                            </td>
                            <td className="p-3 border-r-2 border-purple-400/60 text-right font-mono text-sm text-emerald-300">
                              {fmtSignedMoney(res?.totalDifPrecioInst || 0)}
                            </td>
                          </React.Fragment>
                        );
                      }
                      return (
                        <React.Fragment key={prop.id}>
                          <td className="p-3 border-r border-purple-800 text-center text-purple-300 text-[10px]">
                            —
                          </td>
                          <td className="p-3 border-r border-purple-800 text-right font-mono text-sm text-amber-300">
                            {fmtSignedMoney(res?.totalPrecioPorCantidad || 0)}
                          </td>
                          <td className="p-3 border-r-2 border-purple-400/60 text-right font-mono text-sm text-emerald-300">
                            {fmtSignedMoney(res?.totalDifPrecio || 0)}
                          </td>
                        </React.Fragment>
                      );
                    })}
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>

      {/* Action Footer */}
      <div className="bg-slate-100 p-4 rounded-xl border border-slate-200 flex flex-wrap items-center justify-between gap-3 text-xs">
        <div className="text-slate-600">
          Requerimiento: <strong className="text-slate-900">{activeRequerimiento.consecutivoCodigo}</strong> · Estado: <strong className="text-slate-900">{activeRequerimiento.flowStatus}</strong>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleAddProponente}
            className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#1a3560] hover:bg-[#0f2340] text-white rounded-xl font-bold shadow-xs cursor-pointer active:scale-95"
          >
            <Plus className="w-3.5 h-3.5 text-emerald-400" />
            + Agregar Proponente
          </button>
        </div>
      </div>
      </div>

      {/* Modal Ficha Integral y Gestión de Documentos del Proponente */}
      {selectedPropForModal && (
        <ProponenteModal
          isOpen={Boolean(selectedPropForModal)}
          onClose={() => setSelectedPropForModal(null)}
          proponente={proponentes.find(p => p.id === selectedPropForModal) || null}
          propIndex={proponentes.findIndex(p => p.id === selectedPropForModal)}
          onUpdate={handleUpdateProponenteComplete}
          onTriggerExcelImport={handleTriggerImport}
          onUploadPropuesta={handleUploadPropuesta}
          onRemovePropuesta={handleRemovePropuesta}
          onUploadDocumentoAdicional={handleUploadDocumentoAdicional}
          onRemoveDocumentoAdicional={handleRemoveDocumentoAdicional}
          onDownloadDocumento={handleDownloadDocumento}
          economicSummary={{
            totalDirecto: calculations.propResults.find(r => r.propId === selectedPropForModal)?.totalDirecto || 0,
            totalOferta: calculations.propResults.find(r => r.propId === selectedPropForModal)?.totalOferta || 0,
            insumosCount: new Set([
              ...Object.keys(proponentes.find(p => p.id === selectedPropForModal)?.cotizaciones || {}),
              ...Object.keys(proponentes.find(p => p.id === selectedPropForModal)?.cotizacionesInstalacion || {})
            ]).size
          }}
        />
      )}

      {/* Modal de Adjudicación y Flujo Consecutivo de Firmas */}
      {isAdjudicacionModalOpen && adjudicadoProp && activeRequerimiento && (
        <AdjudicacionModal
          isOpen={isAdjudicacionModalOpen}
          onClose={() => setIsAdjudicacionModalOpen(false)}
          requerimiento={activeRequerimiento}
          obra={obra}
          adjudicadoProp={adjudicadoProp}
          proponentes={proponentes}
          capitulos={capitulos}
          calculations={calculations}
          initialFirmas={adjudicacionState?.firmas}
          onSaveFirmas={handleSaveAdjudicacionState}
          sessionFilesMap={sessionFilesMap.current}
        />
      )}

      {/* Ventana Emergente de Formulario Web en Línea (Aislado para Contratistas) */}
      {isFormularioWebModalOpen && activeRequerimiento && (
        <FormularioWebModal
          isOpen={isFormularioWebModalOpen}
          onClose={() => setIsFormularioWebModalOpen(false)}
          req={activeRequerimiento}
          obra={obra}
          budget={budget}
          onUpdateRequerimiento={onUpdateRequerimiento}
          onSyncNow={() => syncWebSubmissionsNow(false)}
          onImportSubmissionDirect={sub => {
            ingestWebSubmissions([sub]);
          }}
          receivedWebCount={proponentes.filter(p => p.origenOferta === 'formulario_web').length}
        />
      )}

      {/* Ventana Emergente de Aprobación de Junta (Ítems marcados AJ en Semanas de Negociación) */}
      {isJuntaModalOpen && adjudicadoProp && activeRequerimiento && (
        <AprobacionJuntaModal
          isOpen={isJuntaModalOpen}
          onClose={() => setIsJuntaModalOpen(false)}
          requerimiento={activeRequerimiento}
          obra={obra}
          budget={budget}
          actividadAJNombre={detectedActividadAJ?.actividad || activeRequerimiento.objetoContrato || activeRequerimiento.nombre}
          proponenteAdjudicadoNombre={adjudicadoProp.nombre}
          valorAdjudicado={calculations.propResults.find(r => r.propId === adjudicadoProp.id)?.totalOferta || 0}
          onSaveAprobacionJunta={juntaState => {
            if (onUpdateRequerimiento) {
              onUpdateRequerimiento({
                ...activeRequerimiento,
                aprobacionJunta: juntaState,
                fechaActualizacion: new Date().toISOString()
              });
            }
          }}
        />
      )}

    </div>
  );
};
