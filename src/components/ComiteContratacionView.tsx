import React, { useState, useMemo, useEffect } from 'react';
import {
  RequerimientoRecord,
  ObraSeleccionada,
  Budget,
  AppView,
  ComiteActaSemanaState,
  ComiteObservacionPrevia,
  ComiteAsignacion,
  ComiteHistorialItem
} from '../types';
import { fmtMoney } from '../utils/excelParser';
import {
  getJuevesSemanasDelAnio,
  getCurrentOrNextJuevesSemana,
  PARTICIPANTES_COMITE_OFICIALES,
  DESTINATARIOS_NOTIFICACION_PRE_COMITE,
  calculateComparativoResumenForComite,
  buildFilasResumenComiteSemana,
  printCuadroComparativoPreComitePdf,
  triggerPreComiteEmail,
  printActaResumenComitePdf,
  triggerActaResumenComiteEmail
} from '../utils/comiteUtils';
import { DEFAULT_FIRMAS } from '../utils/adjudicacionExport';
import { AprobacionJuntaModal } from './AprobacionJuntaModal';
import { detectarActividadNegociacion } from '../utils/semanasYTerminosUtils';
import { ACTIVIDADES_NEGOCIACION } from '../data/semanasYTerminosData';
import {
  Calendar,
  Award,
  Lock,
  Unlock,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  Mail,
  Printer,
  Eye,
  MessageSquarePlus,
  Building2,
  Users,
  Filter,
  Send,
  FileSignature,
  Check,
  Clock,
  Scale,
  ArrowRight,
  PlusCircle,
  ShieldCheck,
  ShieldAlert,
  FileText
} from 'lucide-react';

interface Props {
  requerimientos: RequerimientoRecord[];
  activeRequerimiento: RequerimientoRecord | null;
  obra: ObraSeleccionada | null;
  budget: Budget | null;
  onNavigate: (view: AppView) => void;
  onUpdateRequerimiento: (updated: RequerimientoRecord) => void;
  onSelectRequerimiento: (req: RequerimientoRecord, targetView?: 'proyeccion' | 'edt' | 'comparativo' | 'comite' | 'minuta') => void;
}

const STORAGE_KEY_ACTAS_COMITE = 'aed_comite_actas_semanas_v1';

export const ComiteContratacionView: React.FC<Props> = ({
  requerimientos,
  budget,
  onNavigate,
  onUpdateRequerimiento,
  onSelectRequerimiento
}) => {
  const [selectedAnio, setSelectedAnio] = useState<number>(2026);
  const semanasDelAnio = useMemo(() => getJuevesSemanasDelAnio(selectedAnio), [selectedAnio]);

  // Semana seleccionada por defecto: primera semana que tenga cuadros asignados o el próximo jueves
  const [selectedSemanaKey, setSelectedSemanaKey] = useState<string>(() => {
    const withAssigned = requerimientos.find(r => r.cuadroComparativo?.comiteAsignacion?.semanaKey);
    if (withAssigned?.cuadroComparativo?.comiteAsignacion?.semanaKey) {
      return withAssigned.cuadroComparativo.comiteAsignacion.semanaKey;
    }
    return getCurrentOrNextJuevesSemana(2026).semanaKey;
  });

  const [onlyWeeksWithComparativos, setOnlyWeeksWithComparativos] = useState<boolean>(false);
  const [bannerMsg, setBannerMsg] = useState<{ type: 'success' | 'info' | 'warning'; text: string } | null>(null);

  // Estado persistido de las Actas y Firmas por Semana
  const [actasPorSemana, setActasPorSemana] = useState<Record<string, ComiteActaSemanaState>>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY_ACTAS_COMITE);
      if (raw) return JSON.parse(raw);
    } catch {
      // ignore
    }
    return {};
  });

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY_ACTAS_COMITE, JSON.stringify(actasPorSemana));
    } catch {
      // ignore
    }
  }, [actasPorSemana]);

  const currentSemanaObj = useMemo(() => {
    return semanasDelAnio.find(s => s.semanaKey === selectedSemanaKey) || semanasDelAnio[0];
  }, [semanasDelAnio, selectedSemanaKey]);

  const currentActaState: ComiteActaSemanaState = useMemo(() => {
    const existing = actasPorSemana[currentSemanaObj.semanaKey];
    if (existing) return existing;
    return {
      semanaKey: currentSemanaObj.semanaKey,
      anio: currentSemanaObj.anio,
      semanaNumero: currentSemanaObj.semanaNumero,
      fechaJueves: currentSemanaObj.fechaJueves,
      fechaJuevesTexto: currentSemanaObj.fechaJuevesTexto,
      cerrado: false,
      enviadoFirmas: false,
      observacionesGenerales: '',
      firmas: JSON.parse(JSON.stringify(PARTICIPANTES_COMITE_OFICIALES))
    };
  }, [actasPorSemana, currentSemanaObj]);

  const updateCurrentActaState = (updater: (prev: ComiteActaSemanaState) => ComiteActaSemanaState) => {
    setActasPorSemana(prev => {
      const next = updater(currentActaState);
      return {
        ...prev,
        [currentSemanaObj.semanaKey]: next
      };
    });
  };

  // Mapa de conteo de cuadros asignados o evaluados por cada semana del año
  const conteoPorSemana = useMemo(() => {
    const map: Record<string, { total: number; standBy: number; adjudicados: number; noAdjudicados: number }> = {};
    semanasDelAnio.forEach(s => {
      map[s.semanaKey] = { total: 0, standBy: 0, adjudicados: 0, noAdjudicados: 0 };
    });

    requerimientos.forEach(req => {
      const addedKeys = new Set<string>();
      const asig = req.cuadroComparativo?.comiteAsignacion;
      if (asig && map[asig.semanaKey]) {
        map[asig.semanaKey].total += 1;
        if (asig.estado === 'adjudicado') map[asig.semanaKey].adjudicados += 1;
        else if (asig.estado === 'no_adjudicado') map[asig.semanaKey].noAdjudicados += 1;
        else map[asig.semanaKey].standBy += 1;
        addedKeys.add(asig.semanaKey);
      }
      (req.cuadroComparativo?.comiteHistorial || []).forEach(h => {
        if (map[h.semanaKey] && !addedKeys.has(h.semanaKey)) {
          map[h.semanaKey].total += 1;
          if (h.decision === 'adjudicado') map[h.semanaKey].adjudicados += 1;
          else map[h.semanaKey].noAdjudicados += 1;
          addedKeys.add(h.semanaKey);
        }
      });
    });

    return map;
  }, [requerimientos, semanasDelAnio]);

  // Cuadros comparativos asignados actualmente a la semana seleccionada
  const cuadrosDeLaSemana = useMemo(() => {
    return requerimientos.filter(
      r => r.cuadroComparativo?.comiteAsignacion?.semanaKey === currentSemanaObj.semanaKey
    );
  }, [requerimientos, currentSemanaObj.semanaKey]);

  // Cuadros comparativos en el sistema que están listos o editables y pueden asignarse con 1 clic a esta semana
  const cuadrosDisponiblesParaAsignar = useMemo(() => {
    return requerimientos.filter(r => {
      const asig = r.cuadroComparativo?.comiteAsignacion;
      // Si ya está en stand_by o adjudicado en alguna semana, no está libre para asignar
      if (asig && (asig.estado === 'stand_by' || asig.estado === 'adjudicado') && asig.bloqueadoStandBy) {
        return false;
      }
      return true;
    });
  }, [requerimientos]);

  // Filas consolidadas para el Cuadro Resumen del Acta (separado por Frente de Trabajo)
  const filasResumenSemana = useMemo(() => {
    return buildFilasResumenComiteSemana(requerimientos, currentSemanaObj.semanaKey, budget);
  }, [requerimientos, currentSemanaObj.semanaKey, budget]);

  // Agrupación de filas del Cuadro Resumen por Frente de Trabajo
  const resumenPorFrente = useMemo(() => {
    const groups = new Map<string, typeof filasResumenSemana>();
    filasResumenSemana.forEach(f => {
      if (!groups.has(f.frenteTrabajoNombre)) {
        groups.set(f.frenteTrabajoNombre, []);
      }
      groups.get(f.frenteTrabajoNombre)!.push(f);
    });
    return Array.from(groups.entries());
  }, [filasResumenSemana]);

  // Estado local para formularios de decisión y observaciones por cada requerimiento
  const [selectedWinnerByReq, setSelectedWinnerByReq] = useState<Record<string, string>>({});
  const [observacionDecisionByReq, setObservacionDecisionByReq] = useState<Record<string, string>>({});
  const [newObsAutorByReq, setNewObsAutorByReq] = useState<Record<string, string>>({});
  const [newObsTextoByReq, setNewObsTextoByReq] = useState<Record<string, string>>({});
  const [juntaModalContext, setJuntaModalContext] = useState<{
    req: RequerimientoRecord;
    actividadAJNombre: string;
    proponenteNombre: string;
    valorAdjudicado: number;
  } | null>(null);

  // Asignar con 1 clic un cuadro comparativo a la semana seleccionada y ponerlo en Stand By
  const handleAsignarCuadroASemana = (req: RequerimientoRecord, sendNotificationAndPdf: boolean = true) => {
    const nowStr = new Date().toLocaleDateString('es-CO') + ' ' + new Date().toLocaleTimeString('es-CO', { hour: '2-digit', minute: '2-digit' });
    const calc = calculateComparativoResumenForComite(req, budget);

    const nuevaAsignacion: ComiteAsignacion = {
      semanaKey: currentSemanaObj.semanaKey,
      anio: currentSemanaObj.anio,
      semanaNumero: currentSemanaObj.semanaNumero,
      fechaJueves: currentSemanaObj.fechaJueves,
      fechaJuevesTexto: currentSemanaObj.fechaJuevesTexto,
      estado: 'stand_by',
      bloqueadoStandBy: true,
      fechaAsignacion: nowStr,
      asignadoPor: 'Mayra Marmolejo (mmarmolejo@aed.com.co)',
      notificadoPreComite: sendNotificationAndPdf,
      fechaNotificacionPreComite: sendNotificationAndPdf ? nowStr : undefined,
      observacionesPrevias: req.cuadroComparativo?.comiteAsignacion?.observacionesPrevias || [],
      decisionComite: 'pendiente',
      presupuestoBase: calc.presupuestoTotal
    };

    const updatedReq: RequerimientoRecord = {
      ...req,
      cuadroComparativo: {
        proponentes: req.cuadroComparativo?.proponentes || [],
        ...req.cuadroComparativo,
        comiteAsignacion: nuevaAsignacion
      }
    };

    onUpdateRequerimiento(updatedReq);

    let emailInfo = '';
    if (sendNotificationAndPdf) {
      const res = triggerPreComiteEmail(updatedReq, currentSemanaObj, budget);
      emailInfo = ` Se descargó el correo borrador "${res.emlFilename}" con ${res.attachmentsCount} adjunto(s) real(es) incrustado(s) (${res.attachmentNames.join(', ')}). Haz doble clic en el .eml para abrirlo en Outlook con los PDFs/adjuntos ya cargados y enviarlo.`;
    }

    setBannerMsg({
      type: 'success',
      text: `✓ Cuadro Comparativo ${req.consecutivoCodigo} asignado a la Semana ${currentSemanaObj.semanaNumero} (${currentSemanaObj.fechaJuevesTexto}) en STAND BY.${emailInfo}`
    });
  };

  // Agregar observación previa de alguno de los evaluadores del comité
  const handleAddObservacionPrevia = (req: RequerimientoRecord) => {
    const texto = (newObsTextoByReq[req.id] || '').trim();
    if (!texto) {
      alert('Escribe la observación referente al cuadro comparativo antes de guardarla.');
      return;
    }

    const autorEmail = newObsAutorByReq[req.id] || DESTINATARIOS_NOTIFICACION_PRE_COMITE[0].email;
    const autorObj =
      DESTINATARIOS_NOTIFICACION_PRE_COMITE.find(d => d.email === autorEmail) ||
      DESTINATARIOS_NOTIFICACION_PRE_COMITE[0];

    const nuevaObs: ComiteObservacionPrevia = {
      id: 'obs-' + Date.now(),
      autorCargo: autorObj.cargo,
      autorNombre: autorObj.nombre,
      autorEmail: autorObj.email,
      texto,
      fecha: new Date().toLocaleDateString('es-CO') + ' ' + new Date().toLocaleTimeString('es-CO', { hour: '2-digit', minute: '2-digit' })
    };

    const asigActual = req.cuadroComparativo?.comiteAsignacion;
    if (!asigActual) return;

    const updatedReq: RequerimientoRecord = {
      ...req,
      cuadroComparativo: {
        proponentes: req.cuadroComparativo?.proponentes || [],
        ...req.cuadroComparativo,
        comiteAsignacion: {
          ...asigActual,
          observacionesPrevias: [...(asigActual.observacionesPrevias || []), nuevaObs]
        }
      }
    };

    onUpdateRequerimiento(updatedReq);
    setNewObsTextoByReq(prev => ({ ...prev, [req.id]: '' }));
    setBannerMsg({
      type: 'info',
      text: `Observación registrada por ${autorObj.nombre} (${autorObj.cargo}) en el cuadro ${req.consecutivoCodigo}.`
    });
  };

  // Decisión 1 del Comité: ADJUDICAR CONTRATACIÓN
  const handleAdjudicarEnComite = (req: RequerimientoRecord) => {
    const calc = calculateComparativoResumenForComite(req, budget);
    const chosenPropId =
      selectedWinnerByReq[req.id] ||
      req.cuadroComparativo?.comiteAsignacion?.proponenteAdjudicadoId ||
      calc.mejorProponenteId ||
      calc.proponentesResumen[0]?.id;

    if (!chosenPropId) {
      alert('No hay un proponente seleccionado para adjudicar este cuadro comparativo.');
      return;
    }

    const chosenProp = calc.proponentesResumen.find(p => p.id === chosenPropId);
    if (!chosenProp) {
      alert('Selecciona un proponente válido.');
      return;
    }

    const obs = (
      observacionDecisionByReq[req.id] ??
      req.cuadroComparativo?.comiteAsignacion?.observacionDecision ??
      ''
    ).trim();

    if (!obs) {
      alert('Por favor diligencia la casilla de Observaciones / Justificación de la contratación para el Acta Resumen del Comité.');
      return;
    }

    const nowStr = new Date().toLocaleDateString('es-CO') + ' ' + new Date().toLocaleTimeString('es-CO', { hour: '2-digit', minute: '2-digit' });
    const diff = chosenProp.totalOferta - calc.presupuestoTotal;
    const tieneSobrecosto = diff > 0.01;

    const asigActual = req.cuadroComparativo?.comiteAsignacion;
    const updatedAsignacion: ComiteAsignacion = {
      ...(asigActual || {
        semanaKey: currentSemanaObj.semanaKey,
        anio: currentSemanaObj.anio,
        semanaNumero: currentSemanaObj.semanaNumero,
        fechaJueves: currentSemanaObj.fechaJueves,
        fechaJuevesTexto: currentSemanaObj.fechaJuevesTexto,
        fechaAsignacion: nowStr,
        asignadoPor: 'Mayra Marmolejo (mmarmolejo@aed.com.co)',
        notificadoPreComite: true,
        observacionesPrevias: []
      }),
      estado: 'adjudicado',
      bloqueadoStandBy: true,
      decisionComite: 'adjudicado',
      proponenteAdjudicadoId: chosenProp.id,
      proponenteAdjudicadoNombre: chosenProp.nombre,
      presupuestoBase: calc.presupuestoTotal,
      valorAdjudicado: chosenProp.totalOferta,
      tieneSobrecosto,
      diferenciaValor: diff,
      observacionDecision: obs,
      fechaDecision: nowStr
    };

    const updatedReq: RequerimientoRecord = {
      ...req,
      cuadroComparativo: {
        proponentes: req.cuadroComparativo?.proponentes || [],
        ...req.cuadroComparativo,
        comiteAsignacion: updatedAsignacion,
        adjudicacion: {
          proponenteId: chosenProp.id,
          fechaAdjudicacion: new Date().toISOString(),
          observaciones: obs,
          firmas: req.cuadroComparativo?.adjudicacion?.firmas || DEFAULT_FIRMAS,
          notificadoJacqueline: false
        }
      }
    };

    onUpdateRequerimiento(updatedReq);

    // Si la actividad está marcada con AJ en Semanas de Negociación, abrir automáticamente ventana emergente de Aprobación de Junta
    const { actividad: actNeg, requiereAprobacionJunta } = detectarActividadNegociacion(updatedReq);
    if (requiereAprobacionJunta) {
      setJuntaModalContext({
        req: updatedReq,
        actividadAJNombre: actNeg?.actividad || updatedReq.objetoContrato || updatedReq.nombre,
        proponenteNombre: chosenProp.nombre,
        valorAdjudicado: chosenProp.totalOferta
      });
      setBannerMsg({
        type: 'warning',
        text: `🏆 Cuadro ${req.consecutivoCodigo} ADJUDICADO a "${chosenProp.nombre}" por ${fmtMoney(chosenProp.totalOferta)}. Como corresponde a un ítem marcado "AJ" (${actNeg?.actividad || 'Aprobación de Junta'}), se abrió la ventana para enviar los archivos firmados a Aprobación de Junta.`
      });
    } else {
      setBannerMsg({
        type: 'success',
        text: `🏆 Cuadro ${req.consecutivoCodigo} ADJUDICADO en Comité a "${chosenProp.nombre}" por ${fmtMoney(chosenProp.totalOferta)}. Ya quedó registrado en el Cuadro Resumen del Comité por Frente de Trabajo y habilitado para Minuta.`
      });
    }
  };

  // Decisión 2 del Comité: NO ADJUDICAR (Registra en Acta Resumen y DESBLOQUEA el Stand By para que vuelva a ser editable)
  const handleNoAdjudicarEnComite = (req: RequerimientoRecord) => {
    const calc = calculateComparativoResumenForComite(req, budget);
    const obs = (
      observacionDecisionByReq[req.id] ??
      req.cuadroComparativo?.comiteAsignacion?.observacionDecision ??
      ''
    ).trim();

    if (!obs) {
      alert('Debes ingresar en Observaciones la razón por la cual NO se adjudicó este cuadro comparativo en el comité.');
      return;
    }

    const nowStr = new Date().toLocaleDateString('es-CO') + ' ' + new Date().toLocaleTimeString('es-CO', { hour: '2-digit', minute: '2-digit' });
    const asigActual = req.cuadroComparativo?.comiteAsignacion;

    const historialEntry: ComiteHistorialItem = {
      semanaKey: currentSemanaObj.semanaKey,
      anio: currentSemanaObj.anio,
      semanaNumero: currentSemanaObj.semanaNumero,
      fechaJueves: currentSemanaObj.fechaJueves,
      fechaJuevesTexto: currentSemanaObj.fechaJuevesTexto,
      decision: 'no_adjudicado',
      presupuestoBase: calc.presupuestoTotal,
      valorAdjudicado: 0,
      tieneSobrecosto: false,
      diferenciaValor: 0,
      observacionDecision: obs,
      fechaDecision: nowStr
    };

    const prevHistorial = (req.cuadroComparativo?.comiteHistorial || []).filter(
      h => h.semanaKey !== currentSemanaObj.semanaKey
    );

    const updatedAsignacion: ComiteAsignacion = {
      ...(asigActual || {
        semanaKey: currentSemanaObj.semanaKey,
        anio: currentSemanaObj.anio,
        semanaNumero: currentSemanaObj.semanaNumero,
        fechaJueves: currentSemanaObj.fechaJueves,
        fechaJuevesTexto: currentSemanaObj.fechaJuevesTexto,
        fechaAsignacion: nowStr,
        asignadoPor: 'Mayra Marmolejo (mmarmolejo@aed.com.co)',
        notificadoPreComite: true,
        observacionesPrevias: []
      }),
      estado: 'no_adjudicado',
      bloqueadoStandBy: false, // ¡Vuelve a quedar editable para presentar en siguiente semana!
      decisionComite: 'no_adjudicado',
      proponenteAdjudicadoId: undefined,
      proponenteAdjudicadoNombre: undefined,
      presupuestoBase: calc.presupuestoTotal,
      valorAdjudicado: 0,
      tieneSobrecosto: false,
      diferenciaValor: 0,
      observacionDecision: obs,
      fechaDecision: nowStr
    };

    const updatedReq: RequerimientoRecord = {
      ...req,
      cuadroComparativo: {
        proponentes: req.cuadroComparativo?.proponentes || [],
        ...req.cuadroComparativo,
        adjudicacion: undefined,
        comiteAsignacion: updatedAsignacion,
        comiteHistorial: [...prevHistorial, historialEntry]
      }
    };

    onUpdateRequerimiento(updatedReq);
    setBannerMsg({
      type: 'warning',
      text: `🔓 Cuadro ${req.consecutivoCodigo} marcado como NO ADJUDICADO en la Semana ${currentSemanaObj.semanaNumero}. Quedó registrado en el Acta Resumen con su motivo y automáticamente SE DESBLOQUEÓ del Stand By: ya está 100% editable en "4. Comparativo" para ajustarlo y presentarlo en una próxima semana.`
    });
  };

  // Actualizar observación directamente desde la tabla del Cuadro Resumen
  const handleUpdateObservacionDesdeResumen = (reqId: string, nuevaObs: string) => {
    const req = requerimientos.find(r => r.id === reqId);
    if (!req || !req.cuadroComparativo) return;

    const asig = req.cuadroComparativo.comiteAsignacion;
    const updatedHist = (req.cuadroComparativo.comiteHistorial || []).map(h =>
      h.semanaKey === currentSemanaObj.semanaKey ? { ...h, observacionDecision: nuevaObs } : h
    );

    const updatedReq: RequerimientoRecord = {
      ...req,
      cuadroComparativo: {
        ...req.cuadroComparativo,
        comiteAsignacion:
          asig && asig.semanaKey === currentSemanaObj.semanaKey
            ? { ...asig, observacionDecision: nuevaObs }
            : asig,
        comiteHistorial: updatedHist
      }
    };
    onUpdateRequerimiento(updatedReq);
  };

  // Firmar Acta Resumen por uno de los 6 participantes oficiales
  const handleFirmarActaParticipante = (orden: number) => {
    const nowStr = new Date().toLocaleDateString('es-CO') + ' ' + new Date().toLocaleTimeString('es-CO', { hour: '2-digit', minute: '2-digit' });
    const token = `COMITE-W${currentSemanaObj.semanaNumero}-P${orden}-${Math.random().toString(36).substring(2, 7).toUpperCase()}`;

    updateCurrentActaState(prev => ({
      ...prev,
      firmas: prev.firmas.map(f =>
        f.orden === orden
          ? {
              ...f,
              firmado: true,
              fechaFirma: nowStr,
              tokenFirma: token
            }
          : f
      )
    }));
  };

  const handleCambiarOpcionParticipante = (orden: number, emailSeleccionado: string) => {
    updateCurrentActaState(prev => ({
      ...prev,
      firmas: prev.firmas.map(f => {
        if (f.orden !== orden || !f.opciones) return f;
        const opt = f.opciones.find(o => o.email === emailSeleccionado);
        if (!opt) return f;
        return {
          ...f,
          nombre: opt.nombre,
          email: opt.email
        };
      })
    }));
  };

  // Cerrar comité del jueves 12:00 m. y enviar Acta Resumen para firma de todos los participantes
  const handleEnviarActaResumenComite = () => {
    if (filasResumenSemana.length === 0) {
      alert('No hay cuadros comparativos asignados o evaluados en esta semana para generar el Acta Resumen.');
      return;
    }

    const pendientes = filasResumenSemana.filter(f => f.decision === 'pendiente');
    if (pendientes.length > 0) {
      const confirmar = window.confirm(
        `Aún hay ${pendientes.length} cuadro(s) comparativo(s) sin decisión (Adjudicado / No Adjudicado). ¿Deseas emitir y enviar el Acta Resumen de todas formas?`
      );
      if (!confirmar) return;
    }

    const nowStr = new Date().toLocaleDateString('es-CO') + ' ' + new Date().toLocaleTimeString('es-CO', { hour: '2-digit', minute: '2-digit' });
    const nextActaState: ComiteActaSemanaState = {
      ...currentActaState,
      cerrado: true,
      fechaCierre: nowStr,
      enviadoFirmas: true,
      fechaEnvioFirmas: nowStr
    };

    setActasPorSemana(prev => ({
      ...prev,
      [currentSemanaObj.semanaKey]: nextActaState
    }));

    const emailRes = triggerActaResumenComiteEmail(
      currentSemanaObj,
      filasResumenSemana,
      nextActaState,
      cuadrosDeLaSemana,
      budget
    );

    setBannerMsg({
      type: 'success',
      text: `✓ Correo del Acta Resumen del Comité (Semana ${currentSemanaObj.semanaNumero} · ${currentSemanaObj.fechaJuevesTexto}) descargado como "${emailRes.emlFilename}" con ${emailRes.attachmentsCount} PDF(s) adjunto(s): ${emailRes.attachmentNames.join(', ')}. Abre el archivo .eml en Outlook para enviarlo a todos los participantes con todos los PDFs ya anexados.`
    });
  };

  const semanasVisibles = useMemo(() => {
    if (!onlyWeeksWithComparativos) return semanasDelAnio;
    const filtered = semanasDelAnio.filter(s => (conteoPorSemana[s.semanaKey]?.total || 0) > 0);
    return filtered.length > 0 ? filtered : semanasDelAnio;
  }, [semanasDelAnio, onlyWeeksWithComparativos, conteoPorSemana]);

  const totalFirmasCompletadas = currentActaState.firmas.filter(f => f.firmado).length;

  return (
    <div className="max-w-[1600px] mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6 animate-fade-in">
      {/* Encabezado Principal del Comité de Contratación */}
      <div className="bg-gradient-to-r from-[#0f2340] via-[#1a3560] to-[#0f2340] rounded-2xl p-6 text-white shadow-lg border border-blue-900/60">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-amber-400 text-slate-950">
                SESIÓN ORDINARIA · TODOS LOS JUEVES (CIERRE 12:00 M.)
              </span>
              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-blue-500/20 text-blue-200 border border-blue-400/30">
                Semana {currentSemanaObj.semanaNumero} del Año {currentSemanaObj.anio}
              </span>
            </div>
            <h2 className="text-xl sm:text-2xl font-black tracking-tight flex items-center gap-2.5">
              <Users className="w-6 h-6 text-amber-400 shrink-0" />
              Comité de Contratación y Adjudicación Semanal (Jueves)
            </h2>
            <p className="text-xs text-blue-100/90 max-w-4xl leading-relaxed">
              Programación semanal por jueves para revisión de cuadros comparativos en <strong>Stand By</strong>, registro de observaciones previas, adjudicación colegiada en sesión liderada por Control/Costos (<strong>Álvaro Verjel Ortiz</strong>) y Compras (<strong>Mayra Marmolejo</strong> / <strong>Didier Moreno</strong>), y emisión del <strong>Acta Resumen por Frente de Trabajo</strong> al mediodía de cada jueves para firma de todos los participantes.
            </p>
          </div>

          {/* Selector de Semana del Año y Filtro */}
          <div className="bg-white/10 backdrop-blur-xs p-3.5 rounded-xl border border-white/15 space-y-2 min-w-[320px]">
            <div className="flex items-center justify-between gap-2">
              <label className="text-[10.5px] font-black uppercase tracking-wider text-amber-300 flex items-center gap-1.5">
                <Calendar className="w-3.5 h-3.5" />
                Llamar Semana del Comité (Jueves):
              </label>
              <button
                type="button"
                onClick={() => setOnlyWeeksWithComparativos(prev => !prev)}
                className={`px-2 py-0.5 rounded text-[10px] font-bold transition-all cursor-pointer flex items-center gap-1 ${
                  onlyWeeksWithComparativos
                    ? 'bg-amber-400 text-slate-950 font-black'
                    : 'bg-white/15 text-blue-100 hover:bg-white/25'
                }`}
                title="Filtrar para reunir únicamente las semanas que tienen cuadros comparativos asignados"
              >
                <Filter className="w-3 h-3" />
                {onlyWeeksWithComparativos ? 'Mostrando semanas con cuadros' : 'Filtrar semanas con cuadros'}
              </button>
            </div>

            <div className="flex items-center gap-2">
              <select
                value={selectedAnio}
                onChange={e => {
                  const y = Number(e.target.value);
                  setSelectedAnio(y);
                  const s = getJuevesSemanasDelAnio(y)[0];
                  if (s) setSelectedSemanaKey(s.semanaKey);
                }}
                className="px-2.5 py-2 bg-slate-900 text-white rounded-lg text-xs font-bold border border-white/20 cursor-pointer"
              >
                <option value={2025}>2025</option>
                <option value={2026}>2026</option>
                <option value={2027}>2027</option>
              </select>

              <select
                value={currentSemanaObj.semanaKey}
                onChange={e => setSelectedSemanaKey(e.target.value)}
                className="flex-1 px-3 py-2 bg-white text-slate-900 rounded-lg text-xs font-black border border-amber-300 focus:outline-none focus:ring-2 focus:ring-amber-400 cursor-pointer"
              >
                {semanasVisibles.map(sem => {
                  const c = conteoPorSemana[sem.semanaKey];
                  const badge = c && c.total > 0 ? ` ★ [${c.total} cuadro(s)]` : '';
                  return (
                    <option key={sem.semanaKey} value={sem.semanaKey}>
                      Semana {sem.semanaNumero} · {sem.fechaJuevesTexto}{badge}
                    </option>
                  );
                })}
              </select>
            </div>
          </div>
        </div>

        {/* Barra de Semanas con Cuadros Asignados (Acceso Rápido 1 Clic) */}
        <div className="mt-4 pt-3 border-t border-white/15 flex items-center gap-2 flex-wrap text-xs">
          <span className="text-[11px] font-bold text-blue-200 flex items-center gap-1">
            <Clock className="w-3.5 h-3.5 text-amber-400" />
            Semanas con Cuadros Asignados:
          </span>
          {semanasDelAnio.filter(s => (conteoPorSemana[s.semanaKey]?.total || 0) > 0).length === 0 ? (
            <span className="text-[11px] text-blue-300/80 italic">
              Aún no hay semanas con cuadros asignados. Asigna un cuadro desde el listado inferior o desde "4. Comparativo".
            </span>
          ) : (
            semanasDelAnio
              .filter(s => (conteoPorSemana[s.semanaKey]?.total || 0) > 0)
              .map(sem => {
                const info = conteoPorSemana[sem.semanaKey];
                const isSelected = sem.semanaKey === currentSemanaObj.semanaKey;
                return (
                  <button
                    key={sem.semanaKey}
                    type="button"
                    onClick={() => setSelectedSemanaKey(sem.semanaKey)}
                    className={`px-3 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                      isSelected
                        ? 'bg-amber-400 text-slate-950 font-black shadow-sm ring-2 ring-white'
                        : 'bg-white/10 hover:bg-white/20 text-white border border-white/15'
                    }`}
                  >
                    <span>Semana {sem.semanaNumero} ({sem.fechaJuevesCorto})</span>
                    <span className={`px-1.5 py-0.2 rounded-full text-[10px] font-black ${
                      isSelected ? 'bg-slate-950 text-amber-300' : 'bg-amber-400 text-slate-950'
                    }`}>
                      {info.total}
                    </span>
                  </button>
                );
              })
          )}
        </div>
      </div>

      {/* Banner de Notificación */}
      {bannerMsg && (
        <div
          className={`p-4 rounded-xl border flex items-start justify-between gap-3 text-xs animate-fade-in ${
            bannerMsg.type === 'success'
              ? 'bg-emerald-50 border-emerald-300 text-emerald-950'
              : bannerMsg.type === 'warning'
              ? 'bg-amber-50 border-amber-300 text-amber-950'
              : 'bg-blue-50 border-blue-300 text-blue-950'
          }`}
        >
          <div className="flex items-start gap-2.5">
            {bannerMsg.type === 'success' ? (
              <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
            ) : bannerMsg.type === 'warning' ? (
              <Unlock className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
            ) : (
              <Mail className="w-5 h-5 text-blue-600 shrink-0 mt-0.5" />
            )}
            <p className="font-semibold leading-relaxed">{bannerMsg.text}</p>
          </div>
          <button
            type="button"
            onClick={() => setBannerMsg(null)}
            className="text-slate-400 hover:text-slate-700 font-bold text-sm px-1.5 cursor-pointer"
          >
            ✕
          </button>
        </div>
      )}

      {/* Panel Rápido para el Coordinador de Compras (Mayra Marmolejo): Asignar Cuadros Completos a esta Semana con 1 Clic */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2 border-b border-slate-100">
          <div>
            <span className="text-[10px] font-black uppercase tracking-wider text-blue-800 bg-blue-50 px-2 py-0.5 rounded border border-blue-200">
              COORDINACIÓN DE COMPRAS · MAYRA MARMOLEJO (mmarmolejo@aed.com.co)
            </span>
            <h3 className="text-sm font-black text-[#1a3560] mt-1">
              Asignación Rápida (1 Clic) de Cuadros Comparativos a la Semana {currentSemanaObj.semanaNumero} ({currentSemanaObj.fechaJuevesTexto})
            </h3>
          </div>
          <span className="text-[11px] text-slate-500">
            Al asignar un cuadro a la semana elegida, pasa a <strong>Stand By (bloqueado)</strong> y envía PDF a Control, Costos, Dirección de Obras y Gerencia.
          </span>
        </div>

        {cuadrosDisponiblesParaAsignar.length === 0 ? (
          <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 text-xs text-slate-600">
            <span>Todos los cuadros comparativos existentes ya se encuentran asignados en Stand By o Adjudicados en comité.</span>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {cuadrosDisponiblesParaAsignar.map(req => {
              const calc = calculateComparativoResumenForComite(req, budget);
              const propConOferta = calc.proponentesResumen.filter(p => p.totalOferta > 0).length;
              const wasNoAdjudicado = req.cuadroComparativo?.comiteAsignacion?.estado === 'no_adjudicado';

              return (
                <div
                  key={req.id}
                  className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/70 hover:bg-white hover:border-blue-300 transition-all flex flex-col justify-between gap-3"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="px-2 py-0.5 rounded bg-[#1a3560] text-amber-300 font-mono text-[11px] font-black">
                        {req.consecutivoCodigo}
                      </span>
                      <span className="text-[10.5px] font-bold text-slate-500 truncate">
                        {req.obraNombre} ({req.obraCodigo})
                      </span>
                    </div>
                    <p className="text-xs font-bold text-slate-800 mt-1.5 line-clamp-2">
                      {req.objetoContrato || req.nombre}
                    </p>
                    <div className="mt-1.5 flex items-center justify-between text-[11px] text-slate-600">
                      <span>Presupuesto: <strong className="font-mono">{fmtMoney(calc.presupuestoTotal)}</strong></span>
                      <span className={`font-bold ${propConOferta >= 3 ? 'text-emerald-700' : 'text-amber-700'}`}>
                        {propConOferta} oferta(s)
                      </span>
                    </div>
                    {wasNoAdjudicado && (
                      <div className="mt-1.5 px-2 py-1 rounded bg-amber-100/80 border border-amber-300 text-[10px] font-bold text-amber-900">
                        🔓 Desbloqueado tras No Adjudicación previa · Listo para reprogramar
                      </div>
                    )}
                  </div>

                  <div className="flex items-center gap-2 pt-2 border-t border-slate-200/80">
                    <button
                      type="button"
                      onClick={() => handleAsignarCuadroASemana(req, true)}
                      className="flex-1 py-1.5 px-3 bg-blue-700 hover:bg-blue-600 text-white rounded-lg text-[11px] font-black transition-all cursor-pointer flex items-center justify-center gap-1.5 shadow-2xs"
                    >
                      <PlusCircle className="w-3.5 h-3.5 text-amber-300" />
                      Asignar a Semana {currentSemanaObj.semanaNumero} (Stand By + PDF)
                    </button>
                    <button
                      type="button"
                      onClick={() => onSelectRequerimiento(req, 'comparativo')}
                      className="py-1.5 px-2.5 bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 rounded-lg text-[11px] font-bold cursor-pointer"
                      title="Abrir en 4. Comparativo"
                    >
                      Ver
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* SECCIÓN 1: INVENTARIO DE CUADROS COMPARATIVOS ASIGNADOS A LA SEMANA SELECCIONADA */}
      <div className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-[#1a3560] text-amber-300 flex items-center justify-center font-black">
              1
            </div>
            <div>
              <h3 className="text-base font-black text-[#1a3560]">
                Inventario de Cuadros Comparativos Asignados — Semana {currentSemanaObj.semanaNumero} ({currentSemanaObj.fechaJuevesTexto})
              </h3>
              <p className="text-xs text-slate-500">
                Vista de evaluación del Comité llamada por el Coordinador de Control / Costos (<strong>Álvaro Verjel Ortiz - averjel@aed.com.co</strong>) para adjudicar o devolver cuadros.
              </p>
            </div>
          </div>

          <span className="px-3 py-1 rounded-full bg-blue-100 text-blue-900 font-black text-xs">
            {cuadrosDeLaSemana.length} Cuadro(s) en esta Semana
          </span>
        </div>

        {cuadrosDeLaSemana.length === 0 ? (
          <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center space-y-2">
            <Calendar className="w-10 h-10 text-slate-400 mx-auto" />
            <h4 className="text-sm font-black text-slate-700">
              No hay cuadros comparativos asignados actualmente a la Semana {currentSemanaObj.semanaNumero} ({currentSemanaObj.fechaJuevesTexto})
            </h4>
            <p className="text-xs text-slate-500 max-w-lg mx-auto">
              Puedes asignar cualquier cuadro comparativo con un clic desde el panel superior o directamente desde la pestaña <strong>4. Comparativo</strong>.
            </p>
          </div>
        ) : (
          <div className="space-y-5">
            {cuadrosDeLaSemana.map(req => {
              const asig = req.cuadroComparativo?.comiteAsignacion!;
              const calc = calculateComparativoResumenForComite(req, budget);
              const selectedPropId =
                selectedWinnerByReq[req.id] ||
                asig.proponenteAdjudicadoId ||
                calc.mejorProponenteId ||
                calc.proponentesResumen[0]?.id ||
                '';
              const selectedPropObj = calc.proponentesResumen.find(p => p.id === selectedPropId);
              const diffSelected = (selectedPropObj?.totalOferta || 0) - calc.presupuestoTotal;
              const isOvercostSelected = diffSelected > 0.01;
              const obsDecisionVal =
                observacionDecisionByReq[req.id] !== undefined
                  ? observacionDecisionByReq[req.id]
                  : asig.observacionDecision || '';
              const { actividad: actNegReq, requiereAprobacionJunta: isAJReq } = detectarActividadNegociacion(req);

              return (
                <div
                  key={req.id}
                  className={`bg-white rounded-2xl border-2 shadow-sm overflow-hidden transition-all ${
                    asig.estado === 'adjudicado'
                      ? 'border-emerald-400'
                      : asig.estado === 'no_adjudicado'
                      ? 'border-red-300'
                      : 'border-amber-400'
                  }`}
                >
                  {/* Cabecera del Cuadro Comparativo en Comité */}
                  <div
                    className={`px-5 py-3.5 flex flex-wrap items-center justify-between gap-3 border-b ${
                      asig.estado === 'adjudicado'
                        ? 'bg-emerald-950 text-white border-emerald-800'
                        : asig.estado === 'no_adjudicado'
                        ? 'bg-red-950 text-white border-red-800'
                        : 'bg-slate-900 text-white border-slate-800'
                    }`}
                  >
                    <div className="flex items-center gap-3 flex-wrap">
                      <span className="px-2.5 py-1 rounded-lg bg-amber-400 text-slate-950 font-mono font-black text-xs">
                        {req.consecutivoCodigo}
                      </span>
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="text-[10px] font-bold uppercase tracking-wider text-blue-300">
                            Frente de Trabajo: {req.obraNombre} ({req.obraCodigo})
                          </span>
                          {asig.bloqueadoStandBy ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-black bg-amber-500/20 text-amber-300 border border-amber-400/40">
                              <Lock className="w-3 h-3" />
                              EN STAND BY (BLOQUEADO EDICIÓN)
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-black bg-emerald-500/20 text-emerald-300 border border-emerald-400/40">
                              <Unlock className="w-3 h-3" />
                              DESBLOQUEADO PARA EDICIÓN
                            </span>
                          )}
                          {isAJReq && (
                            <span
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-black bg-amber-400 text-slate-950"
                              title={`Actividad marcada con AJ en Semanas de Negociación: ${actNegReq?.actividad || ''}`}
                            >
                              <ShieldAlert className="w-3 h-3" />
                              AJ · REQUIERE APROBACIÓN DE JUNTA
                            </span>
                          )}
                        </div>
                        <h4 className="text-sm font-black text-white mt-0.5">
                          {req.objetoContrato || req.nombre}
                        </h4>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 flex-wrap">
                      <button
                        type="button"
                        onClick={() => printCuadroComparativoPreComitePdf(req, budget)}
                        className="px-3 py-1.5 bg-white/10 hover:bg-white/20 text-white rounded-lg text-xs font-bold border border-white/20 cursor-pointer flex items-center gap-1.5"
                      >
                        <Printer className="w-3.5 h-3.5 text-amber-300" />
                        Ver / Descargar Cuadro PDF
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          const res = triggerPreComiteEmail(req, currentSemanaObj, budget);
                          setBannerMsg({
                            type: 'success',
                            text: `✓ Borrador de notificación "${res.emlFilename}" descargado con ${res.attachmentsCount} adjunto(s) incrustado(s) (${res.attachmentNames.join(', ')}). Haz doble clic en el archivo .eml para abrirlo en Outlook y enviarlo.`
                          });
                        }}
                        className="px-3 py-1.5 bg-blue-600 hover:bg-blue-500 text-white rounded-lg text-xs font-bold cursor-pointer flex items-center gap-1.5"
                        title="Descargar borrador de correo (.eml) con el Cuadro Comparativo en PDF y adjuntos ya incluidos para enviar a los evaluadores"
                      >
                        <Mail className="w-3.5 h-3.5" />
                        Notificar Evaluadores (con PDF)
                      </button>
                      <button
                        type="button"
                        onClick={() => onSelectRequerimiento(req, 'comparativo')}
                        className="px-3 py-1.5 bg-white text-slate-900 hover:bg-slate-100 rounded-lg text-xs font-black cursor-pointer flex items-center gap-1"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        Abrir Matriz Completa
                      </button>
                    </div>
                  </div>

                  {/* Cuerpo del Cuadro: 3 Columnas (Proponentes | Observaciones Previas | Decisión del Comité) */}
                  <div className="p-5 grid grid-cols-1 lg:grid-cols-12 gap-5">
                    {/* Columna 1: Resumen de Proponentes y Presupuesto (5 cols) */}
                    <div className="lg:col-span-5 space-y-3">
                      <div className="flex items-center justify-between bg-slate-100 px-3.5 py-2 rounded-xl border border-slate-200">
                        <span className="text-xs font-bold text-slate-700">Presupuesto Oficial del Paquete:</span>
                        <span className="text-sm font-black font-mono text-[#1a3560]">
                          {fmtMoney(calc.presupuestoTotal)}
                        </span>
                      </div>

                      <div className="space-y-2">
                        <span className="text-[11px] font-black uppercase tracking-wider text-slate-500 block">
                          Ofertas de Proponentes en el Cuadro Comparativo:
                        </span>
                        {calc.proponentesResumen.map((p, idx) => {
                          const isBest = p.id === calc.mejorProponenteId && p.totalOferta > 0;
                          const isChosen = p.id === selectedPropId;
                          const pDiff = p.totalOferta - calc.presupuestoTotal;

                          return (
                            <div
                              key={p.id}
                              onClick={() => setSelectedWinnerByReq(prev => ({ ...prev, [req.id]: p.id }))}
                              className={`p-3 rounded-xl border transition-all cursor-pointer ${
                                isChosen
                                  ? 'bg-blue-50/80 border-blue-500 ring-2 ring-blue-400/30'
                                  : 'bg-slate-50 hover:bg-slate-100/80 border-slate-200'
                              }`}
                            >
                              <div className="flex items-center justify-between gap-2">
                                <div className="flex items-center gap-2">
                                  <input
                                    type="radio"
                                    name={`winner-${req.id}`}
                                    checked={isChosen}
                                    onChange={() => setSelectedWinnerByReq(prev => ({ ...prev, [req.id]: p.id }))}
                                    className="w-4 h-4 text-blue-700 cursor-pointer"
                                  />
                                  <div>
                                    <span className="text-xs font-black text-slate-900">
                                      {idx + 1}. {p.nombre}
                                    </span>
                                    <span className="block text-[10px] text-slate-500 font-mono">
                                      NIT: {p.nit} · {p.tipoContrato}
                                    </span>
                                  </div>
                                </div>

                                <div className="text-right">
                                  {isBest && (
                                    <span className="inline-block px-2 py-0.5 rounded-full bg-emerald-600 text-white text-[9.5px] font-black uppercase mb-0.5">
                                      Mejor Oferta
                                    </span>
                                  )}
                                  <div className="text-sm font-black font-mono text-[#1a3560]">
                                    {fmtMoney(p.totalOferta)}
                                  </div>
                                  <div className={`text-[10px] font-mono font-bold ${
                                    pDiff > 0.01 ? 'text-red-600' : 'text-emerald-700'
                                  }`}>
                                    {pDiff > 0.01
                                      ? `Sobrecosto: +${fmtMoney(pDiff)}`
                                      : `Ahorro: ${fmtMoney(Math.abs(pDiff))}`}
                                  </div>
                                </div>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>

                    {/* Columna 2: Observaciones Previas de los Evaluadores (3 cols) */}
                    <div className="lg:col-span-3 bg-slate-50 rounded-xl p-3.5 border border-slate-200 flex flex-col justify-between space-y-3">
                      <div className="space-y-2">
                        <div className="flex items-center justify-between">
                          <span className="text-[11px] font-black uppercase tracking-wider text-[#1a3560] flex items-center gap-1">
                            <MessageSquarePlus className="w-3.5 h-3.5 text-blue-600" />
                            Observaciones al Cuadro
                          </span>
                          <span className="px-2 py-0.5 rounded-full bg-blue-100 text-blue-800 text-[10px] font-black">
                            {asig.observacionesPrevias?.length || 0}
                          </span>
                        </div>

                        <div className="max-h-44 overflow-y-auto space-y-2 pr-1">
                          {(!asig.observacionesPrevias || asig.observacionesPrevias.length === 0) ? (
                            <p className="text-[11px] text-slate-400 italic py-4 text-center">
                              Sin observaciones previas registradas por Control, Costos, Dirección de Obras o Gerencia.
                            </p>
                          ) : (
                            asig.observacionesPrevias.map(obs => (
                              <div key={obs.id} className="p-2.5 bg-white rounded-lg border border-slate-200 text-[11px] space-y-1">
                                <div className="flex items-center justify-between font-bold text-slate-800">
                                  <span>{obs.autorNombre}</span>
                                  <span className="text-[9.5px] text-slate-400 font-normal">{obs.fecha}</span>
                                </div>
                                <div className="text-[9.5px] text-blue-700 font-semibold">{obs.autorCargo}</div>
                                <p className="text-slate-700 leading-snug">{obs.texto}</p>
                              </div>
                            ))
                          )}
                        </div>
                      </div>

                      {/* Formulario para agregar observación de integrante del comité */}
                      <div className="pt-2 border-t border-slate-200 space-y-2">
                        <select
                          value={newObsAutorByReq[req.id] || DESTINATARIOS_NOTIFICACION_PRE_COMITE[0].email}
                          onChange={e => setNewObsAutorByReq(prev => ({ ...prev, [req.id]: e.target.value }))}
                          className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg text-[11px] font-bold text-slate-800"
                        >
                          {DESTINATARIOS_NOTIFICACION_PRE_COMITE.map(d => (
                            <option key={d.email} value={d.email}>
                              {d.cargo}: {d.nombre}
                            </option>
                          ))}
                        </select>
                        <div className="flex gap-1.5">
                          <input
                            type="text"
                            value={newObsTextoByReq[req.id] || ''}
                            onChange={e => setNewObsTextoByReq(prev => ({ ...prev, [req.id]: e.target.value }))}
                            placeholder="Agregar observación al cuadro..."
                            className="flex-1 px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg text-xs"
                          />
                          <button
                            type="button"
                            onClick={() => handleAddObservacionPrevia(req)}
                            className="px-3 py-1.5 bg-[#1a3560] hover:bg-[#0f2340] text-white rounded-lg text-xs font-bold cursor-pointer"
                          >
                            +
                          </button>
                        </div>
                      </div>
                    </div>

                    {/* Columna 3: Decisión del Comité (Adjudicar / No Adjudicar) (4 cols) */}
                    <div className="lg:col-span-4 bg-blue-50/50 rounded-xl p-4 border border-blue-200 flex flex-col justify-between space-y-3">
                      <div className="space-y-2.5">
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-black uppercase tracking-wider text-[#1a3560]">
                            Decisión Colegiada del Comité
                          </span>
                          {asig.decisionComite === 'adjudicado' && (
                            <span className="px-2.5 py-0.5 rounded-full bg-emerald-600 text-white text-[10px] font-black">
                              ✓ ADJUDICADO
                            </span>
                          )}
                          {asig.decisionComite === 'no_adjudicado' && (
                            <span className="px-2.5 py-0.5 rounded-full bg-red-600 text-white text-[10px] font-black">
                              ✕ NO ADJUDICADO
                            </span>
                          )}
                        </div>

                        {/* Resumen automático de Sobrecosto o Ahorro según proponente elegido */}
                        {selectedPropObj && (
                          <div className={`p-2.5 rounded-xl border text-xs ${
                            isOvercostSelected
                              ? 'bg-red-50 border-red-300 text-red-950'
                              : 'bg-emerald-50 border-emerald-300 text-emerald-950'
                          }`}>
                            <div className="flex items-center justify-between font-bold">
                              <span>Proponente elegido:</span>
                              <span className="font-black">{selectedPropObj.nombre}</span>
                            </div>
                            <div className="flex items-center justify-between mt-1">
                              <span>Valor a Adjudicar:</span>
                              <span className="font-mono font-black">{fmtMoney(selectedPropObj.totalOferta)}</span>
                            </div>
                            <div className="flex items-center justify-between mt-1 pt-1 border-t border-black/10 font-black">
                              <span>¿Presenta Sobrecosto?:</span>
                              <span>
                                {isOvercostSelected
                                  ? `SÍ (+${fmtMoney(diffSelected)})`
                                  : `NO (${diffSelected < -0.01 ? 'Ahorro ' + fmtMoney(Math.abs(diffSelected)) : 'Dentro de presupuesto'})`}
                              </span>
                            </div>
                          </div>
                        )}

                        <div>
                          <label className="block text-[11px] font-black text-slate-700 mb-1">
                            Observaciones del Comité (Justificación de contratación o razón de no adjudicación): *
                          </label>
                          <textarea
                            rows={3}
                            value={obsDecisionVal}
                            onChange={e =>
                              setObservacionDecisionByReq(prev => ({
                                ...prev,
                                [req.id]: e.target.value
                              }))
                            }
                            placeholder="Justifique aquí la adjudicación del contrato o, en su defecto, la razón por la cual el comité decide NO adjudicar..."
                            className="w-full p-2.5 bg-white border border-slate-300 rounded-xl text-xs text-slate-800 focus:ring-2 focus:ring-blue-600 focus:outline-none"
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-2">
                        <button
                          type="button"
                          onClick={() => handleAdjudicarEnComite(req)}
                          className="py-2.5 px-3 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-black shadow-sm transition-all cursor-pointer flex items-center justify-center gap-1.5 active:scale-95"
                        >
                          <Award className="w-4 h-4 text-amber-300" />
                          Adjudicar en Comité
                        </button>

                        <button
                          type="button"
                          onClick={() => handleNoAdjudicarEnComite(req)}
                          className="py-2.5 px-3 bg-red-600 hover:bg-red-500 text-white rounded-xl text-xs font-black shadow-sm transition-all cursor-pointer flex items-center justify-center gap-1.5 active:scale-95"
                          title="Registra en el Acta Resumen por qué no se adjudicó y desbloquea el cuadro comparativo para que vuelva a ser editable"
                        >
                          <XCircle className="w-4 h-4" />
                          No Adjudicar (Desbloquear)
                        </button>
                      </div>

                      {asig.decisionComite === 'adjudicado' && isAJReq && (
                        <button
                          type="button"
                          onClick={() =>
                            setJuntaModalContext({
                              req,
                              actividadAJNombre: actNegReq?.actividad || req.objetoContrato || req.nombre,
                              proponenteNombre: asig.proponenteAdjudicadoNombre || 'Adjudicado',
                              valorAdjudicado: asig.valorAdjudicado || 0
                            })
                          }
                          className="w-full py-2 px-3 bg-amber-500 hover:bg-amber-400 text-slate-950 rounded-xl text-xs font-black transition-all cursor-pointer flex items-center justify-center gap-1.5 shadow-sm"
                        >
                          <ShieldAlert className="w-4 h-4" />
                          {req.aprobacionJunta?.enviado
                            ? `✓ Reabrir / Reenviar Aprobación de Junta (AJ) (${req.aprobacionJunta.correosJunta.length} correo(s))`
                            : 'Enviar a Aprobación de Junta (Ítem AJ)'}
                        </button>
                      )}

                      {asig.decisionComite === 'adjudicado' && (
                        <button
                          type="button"
                          onClick={() => onSelectRequerimiento(req, 'minuta')}
                          className="w-full py-2 px-3 bg-purple-700 hover:bg-purple-600 text-white rounded-xl text-xs font-black transition-all cursor-pointer flex items-center justify-center gap-1.5"
                        >
                          <FileSignature className="w-4 h-4 text-amber-300" />
                          Pasar a Paso 6: Minuta y Legalización →
                        </button>
                      )}

                      {/* Selector rápido de Actividad Semanas de Negociación (AJ) */}
                      <div className="pt-2 border-t border-blue-200/70 flex items-center gap-1.5">
                        <span className="text-[10px] font-bold text-slate-600 shrink-0">Matriz AJ:</span>
                        <select
                          value={req.actividadNegociacionId || 'auto'}
                          onChange={e => {
                            const v = e.target.value;
                            const found = ACTIVIDADES_NEGOCIACION.find(a => a.id === v);
                            onUpdateRequerimiento({
                              ...req,
                              actividadNegociacionId: v === 'auto' ? undefined : v,
                              requiereAprobacionJunta:
                                v === 'auto'
                                  ? undefined
                                  : v === 'none'
                                  ? false
                                  : Boolean(found && (found.codigoAnticipoJunta === 'AJ' || found.requiereJunta))
                            });
                          }}
                          className="flex-1 px-2 py-1 bg-white border border-slate-300 rounded text-[10.5px] font-semibold text-slate-800 cursor-pointer"
                        >
                          <option value="auto">Automático ({actNegReq ? `${actNegReq.codigoAnticipoJunta || '-'} · ${actNegReq.actividad}` : 'Sin coincidencia AJ'})</option>
                          {ACTIVIDADES_NEGOCIACION.filter(a => a.codigoAnticipoJunta === 'AJ').map(a => (
                            <option key={a.id} value={a.id}>
                              [AJ] {a.actividad}
                            </option>
                          ))}
                          <option value="none">No requiere Aprobación de Junta</option>
                        </select>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* SECCIÓN 2: CUADRO RESUMEN DEL ACTA DEL COMITÉ (SEPARADO POR CADA FRENTE DE TRABAJO) */}
      <div className="bg-white rounded-2xl border border-slate-300 shadow-sm overflow-hidden space-y-5 p-6">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-slate-200">
          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-xl bg-[#1a3560] text-amber-300 flex items-center justify-center font-black shrink-0">
              2
            </div>
            <div>
              <span className="text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded bg-amber-100 text-amber-900 border border-amber-300">
                ACTA RESUMEN DE COMITÉ · JUEVES 12:00 M. · SEPARADO POR FRENTE DE TRABAJO
              </span>
              <h3 className="text-base sm:text-lg font-black text-[#1a3560] mt-1">
                Cuadro Resumen del Comité de Contratación — Semana {currentSemanaObj.semanaNumero} ({currentSemanaObj.fechaJuevesTexto})
              </h3>
              <p className="text-xs text-slate-500">
                Incluye todos los cuadros comparativos vistos en el comité (Adjudicados y No Adjudicados), separados por Frente de Trabajo, con Presupuesto, Valor Adjudicado, Sobrecosto y Observaciones.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5 flex-wrap">
            <button
              type="button"
              onClick={() => printActaResumenComitePdf(currentSemanaObj, filasResumenSemana, currentActaState)}
              disabled={filasResumenSemana.length === 0}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 bg-white hover:bg-slate-50 text-slate-800 border border-slate-300 rounded-xl text-xs font-black shadow-2xs transition-all cursor-pointer disabled:opacity-50"
            >
              <Printer className="w-4 h-4 text-blue-700" />
              Vista Previa / PDF Acta Resumen
            </button>

            <button
              type="button"
              onClick={handleEnviarActaResumenComite}
              disabled={filasResumenSemana.length === 0}
              className="inline-flex items-center gap-2 px-5 py-2.5 bg-gradient-to-r from-emerald-700 to-teal-700 hover:from-emerald-600 hover:to-teal-600 text-white rounded-xl text-xs font-black shadow-md transition-all cursor-pointer active:scale-95 disabled:opacity-50"
            >
              <Send className="w-4 h-4 text-amber-300" />
              Emitir y Enviar Acta Resumen para Firmas (Jueves 12:00 m.)
            </button>
          </div>
        </div>

        {resumenPorFrente.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-500 bg-slate-50 rounded-xl border border-slate-200">
            Aún no hay cuadros comparativos registrados en la Semana {currentSemanaObj.semanaNumero}.
          </div>
        ) : (
          <div className="space-y-6">
            {resumenPorFrente.map(([frenteNombre, items]) => {
              const subtotalPresupuesto = items.reduce((acc, it) => acc + it.presupuesto, 0);
              const subtotalAdjudicado = items.reduce(
                (acc, it) => acc + (it.decision === 'adjudicado' ? it.valorAdjudicado : 0),
                0
              );

              return (
                <div key={frenteNombre} className="border border-slate-300 rounded-xl overflow-hidden shadow-2xs">
                  {/* Encabezado del Frente de Trabajo */}
                  <div className="bg-[#0f2340] text-white px-4 py-3 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 font-black text-xs sm:text-sm">
                      <Building2 className="w-4 h-4 text-amber-400" />
                      <span>FRENTE DE TRABAJO: {frenteNombre}</span>
                    </div>
                    <div className="flex items-center gap-4 text-xs">
                      <span className="text-blue-200">
                        Cuadros evaluados: <strong className="text-white">{items.length}</strong>
                      </span>
                      <span className="text-amber-300 font-mono font-bold">
                        Subtotal Adjudicado Frente: {fmtMoney(subtotalAdjudicado)}
                      </span>
                    </div>
                  </div>

                  {/* Tabla del Frente de Trabajo con las 5 columnas solicitadas */}
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs border-collapse">
                      <thead>
                        <tr className="bg-slate-100 text-slate-800 font-black border-b border-slate-300 text-[11px]">
                          <th className="p-3 text-left border-r border-slate-200 w-[28%]">
                            Nombre u Objeto del Contrato
                          </th>
                          <th className="p-3 text-right border-r border-slate-200 w-[14%]">
                            Presupuesto
                          </th>
                          <th className="p-3 text-right border-r border-slate-200 w-[16%]">
                            Valor Adjudicado
                          </th>
                          <th className="p-3 text-center border-r border-slate-200 w-[14%]">
                            ¿Hay Sobrecosto?
                          </th>
                          <th className="p-3 text-left w-[28%]">
                            Observaciones (Justificación de Contratación / Razón de No Adjudicación)
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200">
                        {items.map(item => (
                          <tr key={item.reqId} className="hover:bg-slate-50/80">
                            <td className="p-3 border-r border-slate-200 align-top">
                              <div className="flex items-center gap-2 flex-wrap">
                                <span className="px-2 py-0.5 rounded bg-slate-900 text-amber-300 font-mono text-[10.5px] font-black">
                                  {item.consecutivoCodigo}
                                </span>
                                {item.decision === 'adjudicado' ? (
                                  <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-black">
                                    ✓ ADJUDICADO · {item.proponenteAdjudicadoNombre}
                                  </span>
                                ) : item.decision === 'no_adjudicado' ? (
                                  <span className="px-2 py-0.5 rounded-full bg-red-100 text-red-800 text-[10px] font-black">
                                    ✕ NO ADJUDICADO (Devuelto a edición)
                                  </span>
                                ) : (
                                  <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[10px] font-black">
                                    ⏳ PENDIENTE DECISIÓN
                                  </span>
                                )}
                              </div>
                              <p className="font-bold text-slate-900 mt-1">
                                {item.objetoContrato}
                              </p>
                            </td>

                            <td className="p-3 border-r border-slate-200 text-right font-mono font-bold text-slate-700 align-top">
                              {fmtMoney(item.presupuesto)}
                            </td>

                            <td className="p-3 border-r border-slate-200 text-right font-mono font-black align-top">
                              {item.decision === 'adjudicado' ? (
                                <span className="text-[#1a3560]">{fmtMoney(item.valorAdjudicado)}</span>
                              ) : item.decision === 'no_adjudicado' ? (
                                <span className="text-red-700">NO ADJUDICADO ($0.00)</span>
                              ) : (
                                <span className="text-slate-400">Pendiente</span>
                              )}
                            </td>

                            <td className="p-3 border-r border-slate-200 text-center align-top">
                              {item.decision !== 'adjudicado' ? (
                                <span className="inline-block px-2 py-1 rounded bg-slate-100 text-slate-600 font-bold text-[10.5px]">
                                  N/A (No Adjudicado)
                                </span>
                              ) : item.tieneSobrecosto ? (
                                <div className="p-1.5 rounded-lg bg-red-50 border border-red-200 text-red-800 font-black">
                                  <div>SÍ HAY SOBRECOSTO</div>
                                  <div className="font-mono text-[10.5px]">+{fmtMoney(item.diferenciaValor)}</div>
                                </div>
                              ) : (
                                <div className="p-1.5 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 font-black">
                                  <div>NO (DENTRO DE PPT)</div>
                                  {item.diferenciaValor < -0.01 && (
                                    <div className="font-mono text-[10.5px]">
                                      Ahorro: {fmtMoney(Math.abs(item.diferenciaValor))}
                                    </div>
                                  )}
                                </div>
                              )}
                            </td>

                            <td className="p-3 align-top">
                              <textarea
                                rows={2}
                                value={item.observaciones}
                                onChange={e => handleUpdateObservacionDesdeResumen(item.reqId, e.target.value)}
                                placeholder="Justificación de la contratación o razón por la cual no se adjudicó..."
                                className="w-full p-2 bg-slate-50 focus:bg-white border border-slate-200 rounded-lg text-xs text-slate-800 focus:ring-2 focus:ring-blue-600 focus:outline-none"
                              />
                            </td>
                          </tr>
                        ))}
                      </tbody>
                      <tfoot>
                        <tr className="bg-slate-100 font-black text-slate-900 border-t border-slate-300">
                          <td className="p-2.5 text-right border-r border-slate-200">
                            SUBTOTAL FRENTE DE TRABAJO ({frenteNombre}):
                          </td>
                          <td className="p-2.5 text-right font-mono border-r border-slate-200">
                            {fmtMoney(subtotalPresupuesto)}
                          </td>
                          <td className="p-2.5 text-right font-mono text-[#1a3560] border-r border-slate-200">
                            {fmtMoney(subtotalAdjudicado)}
                          </td>
                          <td colSpan={2} className="p-2.5"></td>
                        </tr>
                      </tfoot>
                    </table>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* SECCIÓN 3: FIRMAS DE TODOS LOS PARTICIPANTES DEL COMITÉ DE CONTRATACIÓN */}
      <div className="bg-white rounded-2xl border border-slate-300 shadow-sm p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-200">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-[#1a3560] text-amber-300 flex items-center justify-center font-black">
              3
            </div>
            <div>
              <h3 className="text-base font-black text-[#1a3560]">
                Firmas Oficiales del Acta Resumen del Comité — Semana {currentSemanaObj.semanaNumero}
              </h3>
              <p className="text-xs text-slate-500">
                El Cuadro Resumen del Comité es firmado por todos los participantes (Compras, Control/Costos, Dirección de Control, Dirección General de Obras y Gerencia de Construcción).
              </p>
            </div>
          </div>

          <span className="px-3 py-1 rounded-full bg-emerald-100 text-emerald-900 font-black text-xs">
            {totalFirmasCompletadas} de {currentActaState.firmas.length} Firmas Registradas
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {currentActaState.firmas.map(f => (
            <div
              key={f.orden}
              className={`p-4 rounded-xl border-2 transition-all flex flex-col justify-between gap-3 ${
                f.firmado
                  ? 'bg-emerald-50/60 border-emerald-400'
                  : 'bg-slate-50 border-slate-200'
              }`}
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10px] font-black uppercase tracking-wider text-slate-500">
                    Participante #{f.orden} · {f.cargo}
                  </span>
                  {f.firmado ? (
                    <span className="px-2 py-0.5 rounded-full bg-emerald-600 text-white text-[9.5px] font-black">
                      ✓ FIRMADO
                    </span>
                  ) : (
                    <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[9.5px] font-bold">
                      Pendiente
                    </span>
                  )}
                </div>

                {f.opciones && f.opciones.length > 1 && !f.firmado ? (
                  <select
                    value={f.email}
                    onChange={e => handleCambiarOpcionParticipante(f.orden, e.target.value)}
                    className="mt-1.5 w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg text-xs font-black text-slate-900"
                  >
                    {f.opciones.map(opt => (
                      <option key={opt.email} value={opt.email}>
                        {opt.nombre} ({opt.email})
                      </option>
                    ))}
                  </select>
                ) : (
                  <div className="text-sm font-black text-slate-900 mt-1">
                    {f.nombre}
                  </div>
                )}

                <div className="text-xs font-mono text-blue-700 mt-0.5">
                  {f.email}
                </div>
              </div>

              <div className="pt-2 border-t border-slate-200/80">
                {f.firmado ? (
                  <div className="text-[10.5px] text-emerald-900 space-y-0.5">
                    <div className="font-bold">Fecha: {f.fechaFirma}</div>
                    <div className="font-mono text-[10px] text-emerald-700">Token: {f.tokenFirma}</div>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => handleFirmarActaParticipante(f.orden)}
                    className="w-full py-2 px-3 bg-[#1a3560] hover:bg-[#0f2340] text-white rounded-lg text-xs font-black transition-all cursor-pointer flex items-center justify-center gap-1.5"
                  >
                    <FileSignature className="w-3.5 h-3.5 text-amber-300" />
                    Registrar Firma Digital ({f.nombre})
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Ventana Emergente de Aprobación de Junta (Ítems marcados AJ en Semanas de Negociación) */}
      {juntaModalContext && (
        <AprobacionJuntaModal
          isOpen={Boolean(juntaModalContext)}
          onClose={() => setJuntaModalContext(null)}
          requerimiento={juntaModalContext.req}
          allRequerimientos={requerimientos}
          obra={null}
          budget={budget}
          actividadAJNombre={juntaModalContext.actividadAJNombre}
          proponenteAdjudicadoNombre={juntaModalContext.proponenteNombre}
          valorAdjudicado={juntaModalContext.valorAdjudicado}
          actaComiteSemana={currentActaState}
          onSaveAprobacionJunta={juntaState => {
            onUpdateRequerimiento({
              ...juntaModalContext.req,
              aprobacionJunta: juntaState
            });
            setBannerMsg({
              type: 'success',
              text: `✓ Correo de Aprobación de Junta (AJ) generado para: ${juntaState.correosJunta.join(', ')} con los soportes mínimos obligatorios seleccionados.`
            });
          }}
        />
      )}
    </div>
  );
};
