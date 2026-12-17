import { useState, useEffect } from 'react';
import {
  ObraSeleccionada,
  Budget,
  BudgetObraSummary,
  FlowStatus,
  PaqueteState,
  EdtRow,
  PlanoItem,
  EdtDetalle,
  RequerimientoRecord,
  AppView,
  TipoContratacionLicitacion
} from './types';
import { Navbar } from './components/Navbar';
import { PortadaView } from './components/PortadaView';
import { CargarPresupuestoView } from './components/CargarPresupuestoView';
import { SolicitudProyeccionView } from './components/SolicitudProyeccionView';
import { RequerimientoView } from './components/RequerimientoView';
import { TableroRequerimientosView } from './components/TableroRequerimientosView';
import { CuadroComparativoView } from './components/CuadroComparativoView';
import { ComiteContratacionView } from './components/ComiteContratacionView';
import { MinutaContratacionView } from './components/MinutaContratacionView';
import { EdtModal } from './components/EdtModal';
import { CatalogModal } from './components/CatalogModal';
import { AnexoModal } from './components/AnexoModal';
import { ExportablesModal } from './components/ExportablesModal';
import { SAMPLE_BUDGET } from './data/sampleBudget';
import { INITIAL_REQUERIMIENTOS, generateConsecutivoCodigo, getNextConsecutivoForObra } from './data/seedRequerimientos';
import { findObraInCatalog } from './utils/projectLogosData';
import {
  normalizeObraKey,
  listBudgetSummariesSync,
  loadAllBudgetsFromStorage,
  saveBudgetForObra,
  deleteBudgetForObra,
  buildBudgetSummary
} from './utils/budgetStorage';

const ISLA_LAGUNA_OBRA: ObraSeleccionada = {
  macro: 'B - BAIA KRISTAL',
  nombreObra: 'Isla Laguna',
  etapa: 'E5',
  codigo: 'BE5-116'
};

const ISLA_LAGUNA_BUDGET: Budget = {
  ...SAMPLE_BUDGET,
  meta: {
    ...SAMPLE_BUDGET.meta,
    obraCodigo: 'BE5-116',
    obraNombre: 'Isla Laguna',
    macro: 'B - BAIA KRISTAL',
    etapa: 'E5',
    fechaCarga: SAMPLE_BUDGET.meta?.fecha || '04/09/2026'
  }
};

const ISLA_DELETED_FLAG = 'aed_isla_budget_deleted_v1';

// Helper to recover stored state
const getStoredState = () => {
  if (typeof window !== 'undefined' && (window as any).__AED_INITIAL_STATE__) {
    return (window as any).__AED_INITIAL_STATE__;
  }
  try {
    const saved = localStorage.getItem('aed_saved_app_state');
    if (saved) return JSON.parse(saved);
  } catch (e) {
    // ignore
  }
  return null;
};

export default function App() {
  const initial = getStoredState();

  const [currentView, setCurrentView] = useState<AppView>(
    initial?.currentView || 'tablero'
  );

  // Requirements Database State (limpiando cualquier residuo de requerimientos demo simulados de forma 100% segura)
  const [requerimientos, setRequerimientos] = useState<RequerimientoRecord[]>(() => {
    try {
      const raw = initial?.requerimientos && Array.isArray(initial.requerimientos)
        ? initial.requerimientos
        : INITIAL_REQUERIMIENTOS;
      if (!Array.isArray(raw)) return [];
      return raw.filter((r: any) => {
        if (!r || typeof r !== 'object') return false;
        const id = String(r.id || '');
        const code = String(r.consecutivoCodigo || '');
        const name = String(r.nombre || '').toLowerCase();
        if (id.includes('be1') || id.includes('seed')) return false;
        if (code.includes('BE1-001')) return false;
        if (code === 'K118-001' && name === 'requerimiento k118-001' && (!r.insumosCount || r.insumosCount === 0)) return false;
        if (name.includes('geomembrana')) return false;
        if (name.includes('ventanería') || name.includes('ventaneria')) return false;
        if (name.includes('mampostería') || name.includes('mamposteria')) return false;
        return true;
      });
    } catch {
      return [];
    }
  });

  const [activeRequerimientoId, setActiveRequerimientoId] = useState<string | null>(() => {
    try {
      const actId = String(initial?.activeRequerimientoId || '');
      if (!actId || actId.includes('be1') || actId === 'req-be1-001') {
        return null;
      }
      return initial?.activeRequerimientoId || null;
    } catch {
      return null;
    }
  });

  // Obra starts with initial or null if not yet selected
  const [obra, setObra] = useState<ObraSeleccionada | null>(
    initial?.obra || null
  );

  // Presupuestos indexados estrictamente por código de obra/frente.
  // Isla Laguna (BE5-116) conserva su presupuesto oficial real (117 - Seguimiento Insumos (1).xlsx)
  // y NINGUNA otra obra hereda ese presupuesto: cada frente nuevo inicia en $0 / Sin presupuesto asignado.
  const [budgetsByObra, setBudgetsByObra] = useState<Record<string, Budget>>(() => {
    const map: Record<string, Budget> = {};
    const islaDeleted =
      typeof window !== 'undefined' &&
      window.localStorage?.getItem(ISLA_DELETED_FLAG) === 'true';

    if (!islaDeleted) {
      map['BE5-116'] = ISLA_LAGUNA_BUDGET;
    }

    // Migración segura de un presupuesto previo guardado en caché (nunca asignar el archivo de Isla Laguna a otro frente)
    const legacyBudget = initial?.budget as Budget | undefined;
    const legacyObra = initial?.obra as ObraSeleccionada | undefined;
    if (
      legacyBudget &&
      Array.isArray(legacyBudget.capitulos) &&
      legacyBudget.capitulos.length > 0
    ) {
      const firstInsumo = legacyBudget.capitulos[0]?.items?.[0]?.insumos?.[0];
      const isSyntheticOldBudget =
        legacyBudget.meta?.fileName === 'AED_Seguimiento_Presupuesto_Oficial_33_Capitulos.xlsx' ||
        firstInsumo?.codigo === 'MAT-0111';
      const isIslaFile = legacyBudget.meta?.fileName === '117 - Seguimiento Insumos (1).xlsx';
      const targetCode = isIslaFile
        ? 'BE5-116'
        : normalizeObraKey(legacyBudget.meta?.obraCodigo || legacyObra?.codigo);
      if (!isSyntheticOldBudget && targetCode && (targetCode !== 'BE5-116' || !islaDeleted)) {
        map[targetCode] = {
          ...legacyBudget,
          meta: {
            ...legacyBudget.meta,
            obraCodigo: targetCode,
            obraNombre:
              targetCode === 'BE5-116'
                ? 'Isla Laguna'
                : legacyBudget.meta?.obraNombre || legacyObra?.nombreObra || targetCode,
            macro:
              targetCode === 'BE5-116'
                ? 'B - BAIA KRISTAL'
                : legacyBudget.meta?.macro || legacyObra?.macro || '',
            etapa:
              targetCode === 'BE5-116'
                ? 'E5'
                : legacyBudget.meta?.etapa || legacyObra?.etapa || ''
          }
        };
      }
    }
    return map;
  });

  const [budgetSummaries, setBudgetSummaries] = useState<Record<string, BudgetObraSummary>>(() => {
    const base = listBudgetSummariesSync();
    const islaDeleted =
      typeof window !== 'undefined' &&
      window.localStorage?.getItem(ISLA_DELETED_FLAG) === 'true';
    // Limpiar si el archivo de Isla Laguna quedó migrado por error a otro código distinto de BE5-116
    Object.keys(base).forEach(code => {
      if (code !== 'BE5-116' && base[code]?.fileName === '117 - Seguimiento Insumos (1).xlsx') {
        delete base[code];
      }
    });
    if (!islaDeleted && !base['BE5-116']) {
      base['BE5-116'] = buildBudgetSummary(ISLA_LAGUNA_OBRA, ISLA_LAGUNA_BUDGET);
    }
    return base;
  });

  // Cargar todos los presupuestos guardados por obra desde IndexedDB / almacenamiento local al iniciar
  useEffect(() => {
    let cancelled = false;
    loadAllBudgetsFromStorage().then(async storedMap => {
      if (cancelled) return;
      const merged: Record<string, Budget> = {};
      const islaDeleted =
        typeof window !== 'undefined' &&
        window.localStorage?.getItem(ISLA_DELETED_FLAG) === 'true';

      // Limpiar cualquier copia accidental del archivo de Isla Laguna en otro frente
      for (const [code, b] of Object.entries(storedMap)) {
        if (code !== 'BE5-116' && b.meta?.fileName === '117 - Seguimiento Insumos (1).xlsx') {
          await deleteBudgetForObra(code);
          continue;
        }
        merged[code] = b;
      }

      // Asegurar que Isla Laguna (BE5-116) siempre conserve su presupuesto real
      if (!islaDeleted && !merged['BE5-116']) {
        merged['BE5-116'] = ISLA_LAGUNA_BUDGET;
        await saveBudgetForObra(ISLA_LAGUNA_OBRA, ISLA_LAGUNA_BUDGET);
      }

      if (cancelled) return;

      setBudgetsByObra(prev => {
        const next: Record<string, Budget> = { ...merged };
        (Object.entries(prev) as [string, Budget][]).forEach(([k, v]) => {
          if (!next[k]) next[k] = v;
        });
        return next;
      });

      // Reconstruir resúmenes exactos de todos los presupuestos existentes por obra
      setBudgetSummaries(() => {
        const next: Record<string, BudgetObraSummary> = {};
        Object.entries(merged).forEach(([code, b]) => {
          const cat = findObraInCatalog(code);
          const obraInfo: ObraSeleccionada = cat
            ? {
                macro: cat.macro,
                nombreObra: cat.nombreObra,
                etapa: cat.etapa,
                codigo: cat.codigo
              }
            : {
                macro: b.meta?.macro || '',
                nombreObra: b.meta?.obraNombre || code,
                etapa: b.meta?.etapa || '',
                codigo: code
              };
          next[code] = buildBudgetSummary(obraInfo, b);
        });
        return next;
      });
    });
    return () => {
      cancelled = true;
    };
  }, []);

  // Presupuesto activo derivado estrictamente de la obra seleccionada
  const activeObraKey = normalizeObraKey(obra?.codigo);
  const budget: Budget | null = activeObraKey ? (budgetsByObra[activeObraKey] || null) : null;

  const [flowStatus, setFlowStatus] = useState<FlowStatus>(
    initial?.flowStatus || 'draft'
  );

  // Paquetes state for Solicitud de Proyección
  const [paquetes, setPaquetes] = useState<PaqueteState[]>(
    initial?.paquetes && Array.isArray(initial.paquetes) && initial.paquetes.length > 0
      ? initial.paquetes
      : [
          {
            id: 'pkg-1',
            capIndex: '',
            itemBlocks: []
          }
        ]
  );

  // Consolidated rows for Requerimiento
  const [edtRows, setEdtRows] = useState<EdtRow[]>(
    initial?.edtRows || []
  );
  const [planos, setPlanos] = useState<PlanoItem[]>(
    initial?.planos || []
  );
  const [contratacionStatus, setContratacionStatus] = useState<FlowStatus>(
    initial?.contratacionStatus || 'draft'
  );

  // Exportables Modal State
  const [isExportablesModalOpen, setIsExportablesModalOpen] = useState(false);
  const [exportablesReq, setExportablesReq] = useState<RequerimientoRecord | null>(null);

  // Active requirement helper
  const activeRequerimiento = requerimientos.find(r => r.id === activeRequerimientoId) || null;

  const handleOpenExportables = (targetReq?: RequerimientoRecord) => {
    const r = targetReq || activeRequerimiento;
    if (!r) return;
    if (r.contratacionStatus !== 'approved' && r.contratacionStatus !== 'legalizado') {
      alert('Los exportables para el proponente solo quedan activos luego de que el usuario revisor apruebe el requerimiento.');
      return;
    }
    setExportablesReq(r);
    setIsExportablesModalOpen(true);
  };

  // Sync active requirement when obra changes (without inventing simulated requirements or leaking another obra's requirement)
  useEffect(() => {
    if (!obra) return;

    const currentMatchesObra =
      activeRequerimiento &&
      normalizeObraKey(activeRequerimiento.obraCodigo) === normalizeObraKey(obra.codigo);

    if (!currentMatchesObra) {
      const existingForObra = requerimientos.find(
        r => r && normalizeObraKey(r.obraCodigo) === normalizeObraKey(obra.codigo)
      );
      if (existingForObra) {
        setActiveRequerimientoId(existingForObra.id);
        setFlowStatus(existingForObra.flowStatus);
        setContratacionStatus(existingForObra.contratacionStatus || 'draft');
        setPaquetes(
          existingForObra.paquetes && existingForObra.paquetes.length > 0
            ? existingForObra.paquetes
            : [{ id: 'pkg-' + Date.now(), capIndex: '', itemBlocks: [] }]
        );
        setEdtRows(existingForObra.edtRows || []);
        setPlanos(existingForObra.planos || []);
      } else {
        setActiveRequerimientoId(null);
        setFlowStatus('draft');
        setContratacionStatus('draft');
        setPaquetes([{ id: 'pkg-' + Date.now(), capIndex: '', itemBlocks: [] }]);
        setEdtRows([]);
        setPlanos([]);
      }
    }
  }, [obra?.codigo]);

  // Auto-persist lightweight app state to localStorage (budgets live per-obra in IndexedDB/budgetStorage)
  useEffect(() => {
    try {
      const stateToSave = {
        currentView,
        requerimientos,
        activeRequerimientoId,
        obra,
        flowStatus,
        contratacionStatus,
        paquetes,
        edtRows,
        planos
      };
      localStorage.setItem('aed_saved_app_state', JSON.stringify(stateToSave));
    } catch (e) {
      // ignore
    }
  }, [currentView, requerimientos, activeRequerimientoId, obra, flowStatus, contratacionStatus, paquetes, edtRows, planos]);

  // Sync changes in packages and status back to the active requirement in the database
  useEffect(() => {
    // Calculate totals from current packages
    let totalInsumos = 0;
    let totalPresupuesto = 0;
    let totalSolicitado = 0;
    const caps = new Set<string>();

    paquetes.forEach(pkg => {
      if (pkg.capIndex !== '' && budget?.capitulos[pkg.capIndex]) {
        caps.add(budget.capitulos[pkg.capIndex].nombre);
      }
      pkg.itemBlocks.forEach(ib => {
        ib.insumos.forEach(ins => {
          totalInsumos += 1;
          totalPresupuesto += ins.presVal || 0;
          totalSolicitado += ins.solVal || 0;
        });
      });
    });

    const sobrecosto = Math.max(0, totalSolicitado - totalPresupuesto);
    const ahorro = Math.max(0, totalPresupuesto - totalSolicitado);
    const now = new Date().toISOString();

    if (activeRequerimientoId && requerimientos.some(r => r.id === activeRequerimientoId)) {
      setRequerimientos(prev =>
        prev.map(req => {
          if (req.id !== activeRequerimientoId) return req;
          return {
            ...req,
            flowStatus,
            contratacionStatus,
            paquetes,
            edtRows,
            planos,
            insumosCount: totalInsumos,
            totalSolicitado: totalSolicitado,
            totalProyeccionFinal: totalSolicitado,
            totalSobrecosto: sobrecosto,
            totalAhorro: ahorro,
            capitulosNombres: caps.size > 0 ? Array.from(caps) : req.capitulosNombres,
            fechaActualizacion: now
          };
        })
      );
    }
  }, [flowStatus, paquetes, budget, obra?.codigo]);

  // Modals state
  const [edtModalRowIdx, setEdtModalRowIdx] = useState<number | null>(null);
  const [catalogModalRowIdx, setCatalogModalRowIdx] = useState<number | null>(null);
  const [anexoModalRowIdx, setAnexoModalRowIdx] = useState<number | null>(null);

  // Requirement CRUD actions
  const handleSelectRequerimiento = (
    req: RequerimientoRecord,
    targetView?: 'proyeccion' | 'edt' | 'comparativo' | 'comite' | 'minuta'
  ) => {
    setActiveRequerimientoId(req.id);
    
    // Set matching obra from OBRAS_DATA catalog (matching item.cod)
    const catalogMatch = findObraInCatalog(req.obraCodigo) || findObraInCatalog(req.consecutivoCodigo);
    if (catalogMatch) {
      setObra({
        macro: catalogMatch.macro,
        nombreObra: req.obraNombre || `${catalogMatch.macro} - ${catalogMatch.nombreObra}`,
        etapa: catalogMatch.etapa,
        codigo: catalogMatch.codigo
      });
    } else {
      setObra({
        macro: req.macroProyecto,
        nombreObra: req.obraNombre,
        etapa: 'Etapa 1',
        codigo: req.obraCodigo
      });
    }

    setFlowStatus(req.flowStatus);
    setContratacionStatus(req.contratacionStatus || 'draft');

    if (req.paquetes && req.paquetes.length > 0) {
      setPaquetes(req.paquetes);
    } else {
      setPaquetes([
        {
          id: 'pkg-' + Date.now(),
          capIndex: '',
          itemBlocks: []
        }
      ]);
    }

    if (req.edtRows && req.edtRows.length > 0) {
      setEdtRows(req.edtRows);
    } else {
      setEdtRows([]);
    }

    if (req.planos && req.planos.length > 0) {
      setPlanos(req.planos);
    } else {
      setPlanos([]);
    }

    if (targetView === 'minuta') {
      setCurrentView('minuta');
    } else if (targetView === 'comite') {
      setCurrentView('comite');
    } else if (targetView === 'comparativo') {
      setCurrentView('comparativo');
    } else if (targetView === 'edt') {
      setCurrentView('edt');
    } else {
      setCurrentView('requerimiento');
    }
  };

  const handleCreateRequerimiento = (
    newReqData: Omit<RequerimientoRecord, 'id' | 'fechaCreacion' | 'fechaActualizacion'>
  ) => {
    const id = 'req-' + Date.now() + '-' + Math.random().toString(36).substring(2, 6);
    const now = new Date().toISOString();
    const fullReq: RequerimientoRecord = {
      ...newReqData,
      id,
      fechaCreacion: now,
      fechaActualizacion: now
    };

    setRequerimientos(prev => [fullReq, ...prev]);
    setActiveRequerimientoId(id);

    // Sync obra from OBRAS_DATA catalog
    const catalogMatch = findObraInCatalog(fullReq.obraCodigo) || findObraInCatalog(fullReq.consecutivoCodigo);
    if (catalogMatch) {
      setObra({
        macro: catalogMatch.macro,
        nombreObra: fullReq.obraNombre || `${catalogMatch.macro} - ${catalogMatch.nombreObra}`,
        etapa: catalogMatch.etapa,
        codigo: catalogMatch.codigo
      });
    } else {
      setObra({
        macro: fullReq.macroProyecto,
        nombreObra: fullReq.obraNombre,
        etapa: 'Etapa 1',
        codigo: fullReq.obraCodigo
      });
    }

    setFlowStatus(fullReq.flowStatus);

    if (fullReq.paquetes && fullReq.paquetes.length > 0) {
      setPaquetes(fullReq.paquetes);
    } else {
      setPaquetes([
        {
          id: 'pkg-' + Date.now(),
          capIndex: '',
          itemBlocks: []
        }
      ]);
    }

    setCurrentView('requerimiento');
  };

  const handleUpdateRequerimiento = (updated: RequerimientoRecord) => {
    if (updated.id === activeRequerimientoId) {
      if (updated.flowStatus) setFlowStatus(updated.flowStatus);
      if (updated.contratacionStatus) setContratacionStatus(updated.contratacionStatus);
      const catalogMatch = findObraInCatalog(updated.obraCodigo) || findObraInCatalog(updated.consecutivoCodigo);
      if (catalogMatch) {
        setObra({
          macro: catalogMatch.macro,
          nombreObra: updated.obraNombre || `${catalogMatch.macro} - ${catalogMatch.nombreObra}`,
          etapa: catalogMatch.etapa,
          codigo: catalogMatch.codigo
        });
      }
    }
    setRequerimientos(prev =>
      prev.map(r => (r.id === updated.id ? { ...updated, fechaActualizacion: new Date().toISOString() } : r))
    );
  };

  const handleDeleteRequerimiento = (id: string) => {
    setRequerimientos(prev => prev.filter(r => r.id !== id));
    if (activeRequerimientoId === id) {
      setActiveRequerimientoId(null);
    }
  };

  const handleDuplicateRequerimiento = (reqOrId: RequerimientoRecord | string) => {
    const id = typeof reqOrId === 'string' ? reqOrId : reqOrId.id;
    const orig = requerimientos.find(r => r.id === id);
    if (!orig) return;

    const nextConsec = getNextConsecutivoForObra(requerimientos, orig.obraCodigo);
    const consecutivoStr = generateConsecutivoCodigo(orig.obraCodigo, nextConsec);
    const newId = 'req-' + Date.now() + '-' + Math.random().toString(36).substring(2, 6);
    const now = new Date().toISOString();

    const duplicated: RequerimientoRecord = {
      ...orig,
      id: newId,
      consecutivoNumero: nextConsec,
      consecutivoCodigo: consecutivoStr,
      codigoCompleto: `${consecutivoStr} - ${orig.nombre} (Copia)`,
      nombre: `${orig.nombre} (Copia)`,
      flowStatus: 'draft',
      paquetes: JSON.parse(JSON.stringify(orig.paquetes || [])),
      fechaCreacion: now,
      fechaActualizacion: now
    };

    setRequerimientos(prev => [duplicated, ...prev]);
  };

  const handleUpdateActiveReqName = (name: string) => {
    if (!activeRequerimientoId) return;
    setRequerimientos(prev =>
      prev.map(r => {
        if (r.id !== activeRequerimientoId) return r;
        return {
          ...r,
          nombre: name,
          codigoCompleto: `${r.consecutivoCodigo} - ${name}`,
          fechaActualizacion: new Date().toISOString()
        };
      })
    );
  };

  const handleUpdateActiveReqSolicitante = (solicitante: string) => {
    if (!activeRequerimientoId) return;
    setRequerimientos(prev =>
      prev.map(r => {
        if (r.id !== activeRequerimientoId) return r;
        return {
          ...r,
          solicitante,
          fechaActualizacion: new Date().toISOString()
        };
      })
    );
  };

  const handleUpdateActiveReqTipoContratacion = (tipoContratacion: TipoContratacionLicitacion) => {
    if (!activeRequerimientoId) return;
    setRequerimientos(prev =>
      prev.map(r => {
        if (r.id !== activeRequerimientoId) return r;
        return {
          ...r,
          tipoContratacion,
          fechaActualizacion: new Date().toISOString()
        };
      })
    );
  };

  // When a project/obra is selected, update obra and create/filter requirements
  const handleSelectObra = (newObra: ObraSeleccionada) => {
    setObra(newObra);
  };

  const handleResetForm = () => {
    // Nunca inventar una obra ficticia: si no hay obra del listado maestro seleccionada, regresar al Tablero
    const catalogObra = obra ? findObraInCatalog(obra.codigo) : null;
    if (!obra || !catalogObra) {
      setCurrentView('tablero');
      return;
    }

    const targetObra: ObraSeleccionada = {
      macro: catalogObra.macro,
      nombreObra: `${catalogObra.macro} - ${catalogObra.nombreObra}`,
      etapa: catalogObra.etapa,
      codigo: catalogObra.codigo
    };

    const nextSeq = getNextConsecutivoForObra(requerimientos, targetObra.codigo);
    const consecutivoCodigo = generateConsecutivoCodigo(targetObra.codigo, nextSeq);
    const newId = 'req-' + targetObra.codigo.toLowerCase().replace(/[^a-z0-9]/g, '') + '-' + Date.now();
    const now = new Date().toISOString();

    const newReq: RequerimientoRecord = {
      id: newId,
      obraCodigo: targetObra.codigo,
      obraNombre: targetObra.nombreObra,
      macroProyecto: targetObra.macro,
      consecutivoNumero: nextSeq,
      consecutivoCodigo,
      nombre: '',
      codigoCompleto: consecutivoCodigo,
      objetoContrato: '',
      alcance: '',
      descripcion: '',
      solicitante: '',
      fechaCreacion: now,
      fechaActualizacion: now,
      flowStatus: 'draft',
      insumosCount: 0,
      totalSolicitado: 0,
      totalProyeccionFinal: 0,
      totalSobrecosto: 0,
      totalAhorro: 0,
      capitulosNombres: [],
      paquetes: [
        {
          id: 'pkg-' + Date.now(),
          capIndex: '',
          itemBlocks: []
        }
      ],
      edtRows: [],
      planos: []
    };

    setRequerimientos(prev => [newReq, ...prev]);
    setActiveRequerimientoId(newId);
    setPaquetes(newReq.paquetes);
    setFlowStatus('draft');
    setEdtRows([]);
    setPlanos([]);
  };

  // Cargar presupuesto asignándolo EXCLUSIVAMENTE a la obra destino (sin borrar ni modificar el de otros frentes)
  const handleBudgetLoaded = async (newBudget: Budget, targetObraOverride?: ObraSeleccionada) => {
    const targetObra = targetObraOverride || obra;
    if (!targetObra || !targetObra.codigo) {
      alert('Debes seleccionar primero la obra/frente a la cual deseas asignar este presupuesto.');
      return;
    }
    const key = normalizeObraKey(targetObra.codigo);
    if (key === 'BE5-116' && typeof window !== 'undefined') {
      try {
        window.localStorage.removeItem(ISLA_DELETED_FLAG);
      } catch {
        // ignore
      }
    }

    const enrichedBudget: Budget = {
      ...newBudget,
      meta: {
        ...newBudget.meta,
        obraCodigo: key,
        obraNombre: targetObra.nombreObra,
        macro: targetObra.macro,
        etapa: targetObra.etapa,
        fechaCarga: new Date().toISOString().split('T')[0]
      }
    };

    setBudgetsByObra(prev => ({ ...prev, [key]: enrichedBudget }));
    const summary = await saveBudgetForObra(targetObra, enrichedBudget);
    setBudgetSummaries(prev => ({ ...prev, [key]: summary }));

    // Si se cargó directo desde la fila de otro frente en el cuadro maestro, activar ese frente
    if (targetObraOverride && normalizeObraKey(obra?.codigo) !== key) {
      setObra(targetObraOverride);
    }

    if (!activeRequerimiento || normalizeObraKey(activeRequerimiento.obraCodigo) !== key) {
      setFlowStatus('draft');
      setPaquetes([
        {
          id: 'pkg-' + Date.now(),
          capIndex: '',
          itemBlocks: []
        }
      ]);
      setEdtRows([]);
      setPlanos([]);
    }
  };

  const handleDeleteBudgetForObra = async (obraCodigo: string) => {
    const key = normalizeObraKey(obraCodigo);
    if (!key) return;
    if (key === 'BE5-116' && typeof window !== 'undefined') {
      try {
        window.localStorage.setItem(ISLA_DELETED_FLAG, 'true');
      } catch {
        // ignore
      }
    }
    await deleteBudgetForObra(key);
    setBudgetsByObra(prev => {
      const next = { ...prev };
      delete next[key];
      return next;
    });
    setBudgetSummaries(prev => {
      const next = { ...prev };
      delete next[key];
      return next;
    });
  };

  const handleSendRequest = () => {
    setFlowStatus('sent');
    if (activeRequerimientoId) {
      setRequerimientos(prev =>
        prev.map(r => (r.id === activeRequerimientoId ? { ...r, flowStatus: 'sent', fechaActualizacion: new Date().toISOString() } : r))
      );
    }
  };

  const handleResetFlowToDraft = () => {
    setFlowStatus('draft');
    if (activeRequerimientoId) {
      setRequerimientos(prev =>
        prev.map(r => (r.id === activeRequerimientoId ? { ...r, flowStatus: 'draft', fechaActualizacion: new Date().toISOString() } : r))
      );
    }
  };

  const handleApproveRequest = () => {
    setFlowStatus('approved');
    if (activeRequerimientoId) {
      setRequerimientos(prev =>
        prev.map(r => (r.id === activeRequerimientoId ? { ...r, flowStatus: 'approved', fechaActualizacion: new Date().toISOString() } : r))
      );
    }

    // Build consolidated EDT rows
    if (!budget) return;
    const consolidated: EdtRow[] = [];

    paquetes.forEach(pkg => {
      if (pkg.capIndex === '') return;
      const cap = budget.capitulos[pkg.capIndex];
      if (!cap) return;

      pkg.itemBlocks.forEach(ib => {
        const itemObj = ib.itemIndex !== '' ? cap.items[ib.itemIndex] : null;

        ib.insumos.forEach(r => {
          const isNoPresupuestado = Boolean(r.manual || r.solicitadoInclusion);
          // Un insumo no presupuestado solo queda dentro del requerimiento si fue aprobado por el Coordinador de Control
          if (isNoPresupuestado && r.aprobadoInclusionControl !== true) return;
          const effPresCant = isNoPresupuestado ? 0 : (Number(r.presCant) || 0);
          const effProyCant = isNoPresupuestado ? 0 : (Number(r.proyCant) || 0);
          const effProyVal = isNoPresupuestado ? 0 : (Number(r.proyVal) || 0);
          const isProyCero = isNoPresupuestado || effProyVal <= 0 || effProyCant <= 0;
          const mayorCant = isProyCero ? 0 : Math.max(effPresCant, effProyCant);
          const asegCant = Number(r.aseguradoCant) || 0;
          const saldoCant = isProyCero ? 0 : Math.max(0, mayorCant - asegCant);
          consolidated.push({
            id: r.id,
            capitulo: cap.nombre,
            capCode: cap.structCode,
            itemNombre: itemObj ? itemObj.nombre : 'Ítem',
            itemCode: itemObj ? itemObj.structCode : '',
            nombre: r.nombre,
            tipo: r.tipo,
            codigo: r.codigo,
            um: r.um,
            presCant: isNoPresupuestado ? 0 : r.presCant,
            presVal: isNoPresupuestado ? 0 : r.presVal,
            proyCant: isNoPresupuestado ? 0 : r.proyCant,
            proyVal: isNoPresupuestado ? 0 : r.proyVal,
            aseguradoCant: asegCant,
            saldoCant,
            solCant: r.solCant,
            solVal: r.solVal,
            edtCode: '',
            edtDetalle: null,
            fechaInicio: '',
            fechaFin: ''
          });
        });
      });
    });

    setEdtRows(consolidated);
  };

  // Auto-generate edtRows if entering edt view and edtRows is empty
  useEffect(() => {
    if (currentView === 'edt' && edtRows.length === 0 && budget) {
      const consolidated: EdtRow[] = [];
      paquetes.forEach(pkg => {
        if (pkg.capIndex === '') return;
        const cap = budget.capitulos[pkg.capIndex];
        if (!cap) return;
        pkg.itemBlocks.forEach(ib => {
          const itemObj = ib.itemIndex !== '' ? cap.items[ib.itemIndex] : null;
          ib.insumos.forEach(r => {
            const isNoPresupuestado = Boolean(r.manual || r.solicitadoInclusion);
            if (isNoPresupuestado && r.aprobadoInclusionControl !== true) return;
            const effPresCant = isNoPresupuestado ? 0 : (Number(r.presCant) || 0);
            const effProyCant = isNoPresupuestado ? 0 : (Number(r.proyCant) || 0);
            const effProyVal = isNoPresupuestado ? 0 : (Number(r.proyVal) || 0);
            const isProyCero = isNoPresupuestado || effProyVal <= 0 || effProyCant <= 0;
            const mayorCant = isProyCero ? 0 : Math.max(effPresCant, effProyCant);
            const asegCant = Number(r.aseguradoCant) || 0;
            const saldoCant = isProyCero ? 0 : Math.max(0, mayorCant - asegCant);
            consolidated.push({
              id: r.id,
              capitulo: cap.nombre,
              capCode: cap.structCode,
              itemNombre: itemObj ? itemObj.nombre : 'Ítem',
              itemCode: itemObj ? itemObj.structCode : '',
              nombre: r.nombre,
              tipo: r.tipo,
              codigo: r.codigo,
              um: r.um,
              presCant: isNoPresupuestado ? 0 : r.presCant,
              presVal: isNoPresupuestado ? 0 : r.presVal,
              proyCant: isNoPresupuestado ? 0 : r.proyCant,
              proyVal: isNoPresupuestado ? 0 : r.proyVal,
              aseguradoCant: asegCant,
              saldoCant,
              solCant: r.solCant,
              solVal: r.solVal,
              edtCode: '',
              edtDetalle: null,
              fechaInicio: '',
              fechaFin: ''
            });
          });
        });
      });
      if (consolidated.length > 0) {
        setEdtRows(consolidated);
      }
    }
  }, [currentView, edtRows.length, budget, paquetes]);

  const handleSelectEdtForActiveRow = (edt: EdtDetalle) => {
    if (edtModalRowIdx !== null) {
      setEdtRows(prev =>
        prev.map((r, i) => {
          if (i !== edtModalRowIdx) return r;
          return {
            ...r,
            edtCode: edt.codigoEdt,
            edtDetalle: edt
          };
        })
      );
    }
  };

  const handleSelectCatalogForActiveRow = (edt: EdtDetalle) => {
    if (catalogModalRowIdx !== null) {
      setEdtRows(prev =>
        prev.map((r, i) => {
          if (i !== catalogModalRowIdx) return r;
          return {
            ...r,
            edtCode: edt.codigoEdt,
            edtDetalle: edt
          };
        })
      );
    }
  };

  const activeEdtRow = edtModalRowIdx !== null ? edtRows[edtModalRowIdx] : null;
  const activeCatalogRow = catalogModalRowIdx !== null ? edtRows[catalogModalRowIdx] : null;
  const activeAnexoRow = anexoModalRowIdx !== null ? edtRows[anexoModalRowIdx] : null;

  const hideGlobalNavbar = currentView === 'comparativo' && Boolean(activeRequerimiento);
  const activeReqBudget: Budget | null = activeRequerimiento?.obraCodigo
    ? (budgetsByObra[normalizeObraKey(activeRequerimiento.obraCodigo)] || budget)
    : budget;
  const exportablesBudget: Budget | null = (exportablesReq || activeRequerimiento)?.obraCodigo
    ? (budgetsByObra[normalizeObraKey((exportablesReq || activeRequerimiento)!.obraCodigo)] || budget)
    : budget;

  const navbarElement = (
    <Navbar
      currentView={currentView}
      onNavigate={setCurrentView}
      obra={obra}
      budgetLoaded={!!(budget && budget.capitulos.length > 0)}
      reqApproved={flowStatus === 'approved'}
      totalRequerimientosCount={requerimientos.length}
    />
  );

  return (
    <div className="min-h-screen bg-[#f5f7fa] text-[#1d2430] flex flex-col selection:bg-blue-100 selection:text-blue-900">
      {/* Top Navbar (en Cuadro Comparativo se auto-oculta junto con las 2 tiras superiores) */}
      {!hideGlobalNavbar && navbarElement}

      {/* Main View Display */}
      <main className="flex-1">
        {currentView === 'tablero' && (
          <TableroRequerimientosView
            requerimientos={requerimientos}
            activeRequerimientoId={activeRequerimientoId}
            onSelectRequerimiento={handleSelectRequerimiento}
            onCreateRequerimiento={handleCreateRequerimiento}
            onUpdateRequerimiento={handleUpdateRequerimiento}
            onDeleteRequerimiento={handleDeleteRequerimiento}
            onDuplicateRequerimiento={handleDuplicateRequerimiento}
            onNavigate={setCurrentView}
            onOpenExportables={handleOpenExportables}
          />
        )}

        {currentView === 'portada' && (
          <PortadaView
            obra={obra}
            onSaveObra={handleSelectObra}
            budget={budget}
            budgetSummaries={budgetSummaries}
            onBudgetLoadedForObra={handleBudgetLoaded}
            onDeleteBudgetForObra={handleDeleteBudgetForObra}
            flowStatus={flowStatus}
            onNavigate={setCurrentView}
          />
        )}

        {currentView === 'cargar' && (
          <CargarPresupuestoView
            obra={obra}
            budget={budget}
            budgetSummaries={budgetSummaries}
            onSelectObra={handleSelectObra}
            onDeleteBudgetForObra={handleDeleteBudgetForObra}
            onBudgetLoaded={handleBudgetLoaded}
            onNavigate={setCurrentView}
          />
        )}

        {currentView === 'requerimiento' && (
          <SolicitudProyeccionView
            budget={budget}
            obra={obra}
            flowStatus={flowStatus}
            paquetes={paquetes}
            setPaquetes={setPaquetes}
            onSendRequest={handleSendRequest}
            onApproveRequest={handleApproveRequest}
            onResetForm={handleResetForm}
            onResetFlowToDraft={handleResetFlowToDraft}
            onNavigate={setCurrentView}
            activeRequerimiento={activeRequerimiento}
            onUpdateActiveReqName={handleUpdateActiveReqName}
            onUpdateActiveReqSolicitante={handleUpdateActiveReqSolicitante}
            onUpdateActiveReqTipoContratacion={handleUpdateActiveReqTipoContratacion}
            onOpenExportables={() => handleOpenExportables()}
          />
        )}

        {currentView === 'edt' && (
          <RequerimientoView
            obra={obra}
            reqApproved={flowStatus === 'approved'}
            edtRows={edtRows}
            setEdtRows={setEdtRows}
            planos={planos}
            setPlanos={setPlanos}
            onOpenEdtModal={idx => setEdtModalRowIdx(idx)}
            onViewAnexo={idx => setAnexoModalRowIdx(idx)}
            onNavigate={setCurrentView}
            activeRequerimiento={activeRequerimiento}
            contratacionStatus={contratacionStatus}
            onUpdateActiveReqName={handleUpdateActiveReqName}
            onUpdateActiveReqSolicitante={handleUpdateActiveReqSolicitante}
            onUpdateActiveReqTipoContratacion={handleUpdateActiveReqTipoContratacion}
            onUpdateRequerimiento={handleUpdateRequerimiento}
            onOpenExportables={() => handleOpenExportables()}
            onUpdateStatus={status => {
              setContratacionStatus(status);
              if (activeRequerimientoId) {
                setRequerimientos(prev =>
                  prev.map(r => (r.id === activeRequerimientoId ? {
                    ...r,
                    contratacionStatus: status,
                    edtRows,
                    planos,
                    fechaActualizacion: new Date().toISOString()
                  } : r))
                );
              }
            }}
          />
        )}

        {currentView === 'comparativo' && (
          <CuadroComparativoView
            activeRequerimiento={activeRequerimiento}
            obra={obra}
            budget={activeReqBudget}
            onNavigate={setCurrentView}
            onUpdateRequerimiento={handleUpdateRequerimiento}
            navbarSlot={hideGlobalNavbar ? navbarElement : undefined}
          />
        )}

        {currentView === 'comite' && (
          <ComiteContratacionView
            requerimientos={requerimientos}
            activeRequerimiento={activeRequerimiento}
            obra={obra}
            budget={activeReqBudget}
            onNavigate={setCurrentView}
            onUpdateRequerimiento={handleUpdateRequerimiento}
            onSelectRequerimiento={handleSelectRequerimiento}
          />
        )}

        {currentView === 'minuta' && (
          <MinutaContratacionView
            activeRequerimiento={activeRequerimiento}
            obra={obra}
            budget={activeReqBudget}
            onNavigate={setCurrentView}
            onUpdateRequerimiento={handleUpdateRequerimiento}
          />
        )}
      </main>

      {/* EDT Recommendation Modal */}
      <EdtModal
        isOpen={edtModalRowIdx !== null}
        onClose={() => setEdtModalRowIdx(null)}
        insumoNombre={activeEdtRow ? activeEdtRow.nombre : ''}
        onSelect={handleSelectEdtForActiveRow}
        onOpenFullCatalog={() => {
          const curIdx = edtModalRowIdx;
          setEdtModalRowIdx(null);
          setCatalogModalRowIdx(curIdx);
        }}
      />

      {/* Full Catalog Modal */}
      <CatalogModal
        isOpen={catalogModalRowIdx !== null}
        onClose={() => setCatalogModalRowIdx(null)}
        insumoNombre={activeCatalogRow ? activeCatalogRow.nombre : ''}
        onSelect={handleSelectCatalogForActiveRow}
      />

      {/* Technical Specifications Anexo Modal */}
      <AnexoModal
        isOpen={anexoModalRowIdx !== null}
        onClose={() => setAnexoModalRowIdx(null)}
        insumoNombre={activeAnexoRow ? activeAnexoRow.nombre : ''}
        edtDetalle={activeAnexoRow?.edtDetalle || null}
      />

      {/* Exportables Licitación Modal (PDF Terms, Excel Plantilla & Formulario Web) */}
      <ExportablesModal
        isOpen={isExportablesModalOpen}
        onClose={() => setIsExportablesModalOpen(false)}
        req={exportablesReq || activeRequerimiento}
        obra={obra}
        budget={exportablesBudget}
        onUpdateRequerimiento={handleUpdateRequerimiento}
      />
    </div>
  );
}
