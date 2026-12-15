import React, { useState } from 'react';
import {
  Budget,
  ObraSeleccionada,
  FlowStatus,
  PaqueteState,
  InsumoRowState,
  RequerimientoRecord,
  AppView,
  TipoContratacionLicitacion
} from '../types';
import { fmtMoney, fmtQty, parseNum, isCapituloDesc, isItemDesc, getUnitarioMayor } from '../utils/excelParser';
import { InsumoMaestroModal } from './InsumoMaestroModal';
import {
  ArrowLeft,
  Plus,
  Trash2,
  Paperclip,
  CheckCircle2,
  AlertTriangle,
  AlertCircle,
  Check,
  X,
  Send,
  CheckCheck,
  Building,
  Info,
  Layers,
  FileCheck2,
  Lock,
  RotateCcw,
  LayoutDashboard,
  Tag,
  Save,
  ShieldCheck,
  ArrowRight,
  FileSpreadsheet,
  PackageCheck,
  Search
} from 'lucide-react';

interface Props {
  budget: Budget | null;
  obra: ObraSeleccionada | null;
  flowStatus: FlowStatus;
  paquetes: PaqueteState[];
  setPaquetes: React.Dispatch<React.SetStateAction<PaqueteState[]>>;
  onSendRequest: () => void;
  onApproveRequest: () => void;
  onResetForm?: () => void;
  onResetFlowToDraft?: () => void;
  onNavigate: (view: AppView) => void;
  activeRequerimiento?: RequerimientoRecord | null;
  onUpdateActiveReqName?: (name: string) => void;
  onUpdateActiveReqSolicitante?: (solicitante: string) => void;
  onUpdateActiveReqTipoContratacion?: (tipo: TipoContratacionLicitacion) => void;
  onOpenExportables?: () => void;
}

export const SolicitudProyeccionView: React.FC<Props> = ({
  budget,
  obra,
  flowStatus,
  paquetes,
  setPaquetes,
  onSendRequest,
  onApproveRequest,
  onResetForm,
  onResetFlowToDraft,
  onNavigate,
  activeRequerimiento,
  onUpdateActiveReqName,
  onUpdateActiveReqSolicitante,
  onUpdateActiveReqTipoContratacion,
  onOpenExportables
}) => {
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [successBanner, setSuccessBanner] = useState<string | null>(null);
  const [showRules, setShowRules] = useState(false);
  const [savedFeedback, setSavedFeedback] = useState(false);
  
  // Modal de Catálogo / Informe de Insumos Maestros
  const [isMaestroModalOpen, setIsMaestroModalOpen] = useState(false);
  const [activeTargetBlock, setActiveTargetBlock] = useState<{ pid: string; ibId: string; itemNombre: string } | null>(null);

  const handleOpenMaestroModal = (pid: string, ibId: string) => {
    const p = paquetes.find(x => x.id === pid);
    const ib = p?.itemBlocks.find(x => x.id === ibId);
    let itemNombre = 'Ítem';
    if (p && p.capIndex !== '' && ib && ib.itemIndex !== '') {
      itemNombre = budget?.capitulos[p.capIndex]?.items[ib.itemIndex]?.nombre || 'Ítem';
    }
    setActiveTargetBlock({ pid, ibId, itemNombre });
    setIsMaestroModalOpen(true);
  };

  const handleSelectMaestroInsumo = (selection: {
    nombre: string;
    codigo: string;
    tipo: string;
    um: string;
    unitario: number;
    solCant: number;
    justificacion: string;
  }) => {
    if (!activeTargetBlock) return;
    const { pid, ibId } = activeTargetBlock;
    const rowId = 'row-' + Date.now() + '-' + Math.floor(Math.random() * 1000);

    const newRow: InsumoRowState = {
      id: rowId,
      manual: true,
      solicitadoInclusion: true,
      justificacionInclusion: selection.justificacion,
      nombre: selection.nombre,
      tipo: selection.tipo,
      codigo: selection.codigo,
      um: selection.um,
      presCant: 0,
      presVal: 0,
      proyCant: 0,
      proyVal: 0,
      aseguradoCant: 0,
      aseguradoVal: 0,
      solCant: selection.solCant,
      solVal: selection.solCant * selection.unitario,
      unitario: selection.unitario,
      memoriaAttached: false,
      justificacionAttached: true,
      justificacionFileName: `Justificación: ${selection.justificacion.substring(0, 35)}...`,
      darDeBaja: undefined,
      aprobadoInclusionControl: undefined
    };

    setPaquetes(prev =>
      prev.map(pkg => {
        if (pkg.id !== pid) return pkg;
        return {
          ...pkg,
          itemBlocks: pkg.itemBlocks.map(block => {
            if (block.id !== ibId) return block;
            return {
              ...block,
              insumos: [...block.insumos, newRow]
            };
          })
        };
      })
    );
    setSuccessBanner(`✓ Insumo "${selection.nombre}" agregado con solicitud de inclusión en presupuesto.`);
  };

  const handleManualSave = () => {
    setSavedFeedback(true);
    setSuccessBanner(
      `Requerimiento ${activeRequerimiento?.consecutivoCodigo || ''} guardado y sincronizado correctamente en el Tablero de Control.`
    );
    setTimeout(() => {
      setSavedFeedback(false);
    }, 3000);
  };

  if (!budget || budget.capitulos.length === 0) {
    return (
      <div className="max-w-4xl mx-auto px-4 py-16 text-center animate-fade-in">
        <div className="p-8 bg-white rounded-2xl border border-slate-200 shadow-sm max-w-lg mx-auto">
          <AlertTriangle className="w-12 h-12 text-amber-500 mx-auto mb-3" />
          <h3 className="text-base font-bold text-slate-800">
            {obra ? `Se requiere cargar el presupuesto de "${obra.nombreObra}"` : 'Se requiere seleccionar un proyecto y cargar su presupuesto'}
          </h3>
          <p className="text-xs text-slate-500 mt-2 mb-6 leading-relaxed">
            {obra
              ? `Has seleccionado el proyecto "${obra.nombreObra}" (${obra.codigo}). Para comenzar a diligenciar requerimientos, debes cargar el archivo Excel de seguimiento/presupuesto correspondiente a esta obra.`
              : 'Para iniciar cualquier requerimiento, primero debes elegir el macroproyecto y la obra en la portada, y luego cargar su presupuesto desde Excel.'}
          </p>
          <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
            {!obra ? (
              <button
                type="button"
                onClick={() => onNavigate('portada')}
                className="w-full sm:w-auto px-5 py-2.5 bg-[#1a3560] hover:bg-[#0f2340] text-white rounded-xl text-xs font-bold transition-all shadow-xs cursor-pointer"
              >
                1. Seleccionar Proyecto en Portada
              </button>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => onNavigate('cargar')}
                  className="w-full sm:w-auto px-5 py-2.5 bg-[#1a3560] hover:bg-[#0f2340] text-white rounded-xl text-xs font-bold transition-all shadow-xs cursor-pointer active:scale-95"
                >
                  Cargar presupuesto desde Excel
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('portada')}
                  className="w-full sm:w-auto px-4 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-bold transition-all cursor-pointer"
                >
                  Cambiar obra
                </button>
              </>
            )}
          </div>
        </div>
      </div>
    );
  }

  // Filter chapters for Requirement 1: Only chapters with a single number at the start (e.g. 2-MOVIMIENTO DE TIERRAS)
  const singleNumberChapters = budget.capitulos
    .map((cap, originalIndex) => ({ cap, originalIndex }))
    .filter(({ cap }) => isCapituloDesc(cap.nombre));

  // Fallback if none matched (edge cases in customized sheets)
  const availableChapters = singleNumberChapters.length > 0
    ? singleNumberChapters
    : budget.capitulos.map((cap, originalIndex) => ({ cap, originalIndex }));

  // Helper functions for paquetes
  const addPaquete = () => {
    const newId = 'pkg-' + Date.now();
    setPaquetes(prev => [
      ...prev,
      {
        id: newId,
        capIndex: '',
        itemBlocks: []
      }
    ]);
  };

  const removePaquete = (pid: string) => {
    setPaquetes(prev => prev.filter(p => p.id !== pid));
  };

  const handleCapChange = (pid: string, capIndexStr: string) => {
    const capIdx = capIndexStr === '' ? '' : Number(capIndexStr);
    setPaquetes(prev =>
      prev.map(p => {
        if (p.id !== pid) return p;
        return {
          ...p,
          capIndex: capIdx,
          itemBlocks: []
        };
      })
    );
  };

  // Requirement 2: Adding an item block only when a chapter is selected
  const addItemBlock = (pid: string) => {
    const p = paquetes.find(x => x.id === pid);
    if (!p || p.capIndex === '') {
      return;
    }
    const newBlockId = pid + '-ib-' + Date.now();
    setPaquetes(prev =>
      prev.map(itemPkg => {
        if (itemPkg.id !== pid) return itemPkg;
        return {
          ...itemPkg,
          itemBlocks: [
            ...itemPkg.itemBlocks,
            {
              id: newBlockId,
              itemIndex: '',
              insumos: []
            }
          ]
        };
      })
    );
  };

  const removeItemBlock = (pid: string, ibId: string) => {
    setPaquetes(prev =>
      prev.map(p => {
        if (p.id !== pid) return p;
        return {
          ...p,
          itemBlocks: p.itemBlocks.filter(ib => ib.id !== ibId)
        };
      })
    );
  };

  // When an item is selected, keep insumos empty so the block starts completely blank
  const handleItemSelectChange = (pid: string, ibId: string, itemIndexStr: string) => {
    const itemIdx = itemIndexStr === '' ? '' : Number(itemIndexStr);

    setPaquetes(prev =>
      prev.map(pkg => {
        if (pkg.id !== pid) return pkg;
        return {
          ...pkg,
          itemBlocks: pkg.itemBlocks.map(ib => {
            if (ib.id !== ibId) return ib;
            return {
              ...ib,
              itemIndex: itemIdx,
              insumos: []
            };
          })
        };
      })
    );
  };

  const handleResetToBlank = () => {
    setPaquetes([
      {
        id: 'pkg-' + Date.now(),
        capIndex: '',
        itemBlocks: []
      }
    ]);
    setErrorBanner(null);
    setSuccessBanner('El formulario se ha limpiado por completo para empezar desde cero.');
    if (onResetForm) {
      onResetForm();
    }
  };

  // Requirement 2: Add insumo preventing duplicates
  const addInsumoRow = (pid: string, ibId: string, manual: boolean) => {
    const p = paquetes.find(x => x.id === pid);
    const ib = p?.itemBlocks.find(x => x.id === ibId);
    if (!p || p.capIndex === '' || !ib || ib.itemIndex === '') {
      return;
    }
    const selectedItem = budget.capitulos[p.capIndex]?.items[ib.itemIndex];
    if (!selectedItem) return;

    const rowId = 'row-' + Date.now() + '-' + Math.floor(Math.random() * 1000);

    if (manual) {
      const newRow: InsumoRowState = {
        id: rowId,
        manual: true,
        solicitadoInclusion: true,
        nombre: '',
        tipo: 'MANUAL',
        codigo: 'N/A',
        um: 'GLB',
        presCant: 0,
        presVal: 0,
        proyCant: 0,
        proyVal: 0,
        aseguradoCant: 0,
        aseguradoVal: 0,
        solCant: 0,
        solVal: 0,
        unitario: 0,
        memoriaAttached: false,
        justificacionAttached: false,
        darDeBaja: undefined,
        aprobadoInclusionControl: undefined
      };
      setPaquetes(prev =>
        prev.map(pkg => {
          if (pkg.id !== pid) return pkg;
          return {
            ...pkg,
            itemBlocks: pkg.itemBlocks.map(block => {
              if (block.id !== ibId) return block;
              return {
                ...block,
                insumos: [...block.insumos, newRow]
              };
            })
          };
        })
      );
      return;
    }

    // Find the first insumo NOT yet added in this item block to prevent duplicate insumos
    const alreadyChosenNames = new Set(
      ib.insumos.filter(r => !r.manual && r.nombre).map(r => r.nombre)
    );
    const candidateIns = selectedItem.insumos.find(ins => !alreadyChosenNames.has(ins.nombre));

    if (!candidateIns) {
      alert('Todos los insumos de este ítem ya han sido agregados a la lista.');
      return;
    }

    const unitMayor = getUnitarioMayor(candidateIns);
    const isProyCero = (Number(candidateIns.proyVal) || 0) <= 0 || (Number(candidateIns.proyCant) || 0) <= 0;
    const baseC = isProyCero ? 0 : Math.max(candidateIns.presCant, candidateIns.proyCant);
    const baseV = baseC * unitMayor;
    // Requirement 4: Import Asegurado from database
    const asegC = candidateIns.aseguradoCant || 0;
    const asegV = candidateIns.aseguradoVal || (asegC * unitMayor);
    // Condicional: Si en el proyectado el valor es cero, ya hubo una proyección dando de baja esos insumos -> no hay cantidades por contratar (0)
    const saldoC = isProyCero ? 0 : Math.max(0, baseC - asegC);
    const saldoV = saldoC * unitMayor;
    const solC = saldoC;
    const solV = solC * unitMayor;

    const newRow: InsumoRowState = {
      id: rowId,
      manual: false,
      nombre: candidateIns.nombre,
      tipo: candidateIns.tipo,
      codigo: candidateIns.codigo,
      um: candidateIns.um,
      presCant: candidateIns.presCant,
      presVal: candidateIns.presVal,
      proyCant: candidateIns.proyCant,
      proyVal: candidateIns.proyVal,
      unitario: candidateIns.unitario,
      aseguradoCant: asegC,
      aseguradoVal: asegV,
      consumidoCant: candidateIns.consumidoCant || 0,
      consumidoVal: candidateIns.consumidoVal || 0,
      porConsumirCant: candidateIns.porConsumirCant || 0,
      porConsumirVal: candidateIns.porConsumirVal || 0,
      contratadoCant: candidateIns.contratadoCant || 0,
      contratadoVal: candidateIns.contratadoVal || 0,
      compradoCant: candidateIns.compradoCant || 0,
      compradoVal: candidateIns.compradoVal || 0,
      solCant: solC,
      solVal: solV,
      memoriaAttached: false,
      justificacionAttached: false,
      darDeBaja: undefined
    };

    setPaquetes(prev =>
      prev.map(pkg => {
        if (pkg.id !== pid) return pkg;
        return {
          ...pkg,
          itemBlocks: pkg.itemBlocks.map(block => {
            if (block.id !== ibId) return block;
            return {
              ...block,
              insumos: [...block.insumos, newRow]
            };
          })
        };
      })
    );
  };

  const removeInsumoRow = (pid: string, ibId: string, rowId: string) => {
    setPaquetes(prev =>
      prev.map(p => {
        if (p.id !== pid) return p;
        return {
          ...p,
          itemBlocks: p.itemBlocks.map(ib => {
            if (ib.id !== ibId) return ib;
            return {
              ...ib,
              insumos: ib.insumos.filter(r => r.id !== rowId)
            };
          })
        };
      })
    );
  };

  // Requirement 4: When choosing an insumo in the dropdown, import its Asegurado data
  const handleInsumoSelect = (
    pid: string,
    ibId: string,
    rowId: string,
    insumoIndexStr: string
  ) => {
    const p = paquetes.find(x => x.id === pid);
    const ib = p?.itemBlocks.find(x => x.id === ibId);
    if (!p || p.capIndex === '' || !ib || ib.itemIndex === '' || insumoIndexStr === '') return;

    const ins = budget.capitulos[p.capIndex].items[ib.itemIndex].insumos[Number(insumoIndexStr)];
    if (!ins) return;

    const unitMayor = getUnitarioMayor(ins);
    const isProyCero = (Number(ins.proyVal) || 0) <= 0 || (Number(ins.proyCant) || 0) <= 0;
    const baseC = isProyCero ? 0 : Math.max(ins.presCant, ins.proyCant);
    const baseV = baseC * unitMayor;
    const asegC = ins.aseguradoCant || 0;
    const asegV = ins.aseguradoVal || (asegC * unitMayor);
    // Condicional: Si en el proyectado el valor es cero, ya hubo una proyección dando de baja esos insumos -> no hay cantidades por contratar (0)
    const saldoC = isProyCero ? 0 : Math.max(0, baseC - asegC);
    const saldoV = saldoC * unitMayor;
    const solC = saldoC;
    const solV = solC * unitMayor;

    setPaquetes(prev =>
      prev.map(pkg => {
        if (pkg.id !== pid) return pkg;
        return {
          ...pkg,
          itemBlocks: pkg.itemBlocks.map(block => {
            if (block.id !== ibId) return block;
            return {
              ...block,
              insumos: block.insumos.map(r => {
                if (r.id !== rowId) return r;
                return {
                  ...r,
                  nombre: ins.nombre,
                  tipo: ins.tipo,
                  codigo: ins.codigo,
                  um: ins.um,
                  presCant: ins.presCant,
                  presVal: ins.presVal,
                  proyCant: ins.proyCant,
                  proyVal: ins.proyVal,
                  unitario: ins.unitario,
                  aseguradoCant: asegC,
                  aseguradoVal: asegV,
                  consumidoCant: ins.consumidoCant || 0,
                  consumidoVal: ins.consumidoVal || 0,
                  porConsumirCant: ins.porConsumirCant || 0,
                  porConsumirVal: ins.porConsumirVal || 0,
                  contratadoCant: ins.contratadoCant || 0,
                  contratadoVal: ins.contratadoVal || 0,
                  compradoCant: ins.compradoCant || 0,
                  compradoVal: ins.compradoVal || 0,
                  solCant: solC,
                  solVal: solV,
                  memoriaAttached: false,
                  justificacionAttached: false,
                  darDeBaja: undefined
                };
              })
            };
          })
        };
      })
    );
  };

  const handleRowChange = (
    pid: string,
    ibId: string,
    rowId: string,
    field: keyof InsumoRowState,
    value: unknown
  ) => {
    setPaquetes(prev =>
      prev.map(pkg => {
        if (pkg.id !== pid) return pkg;
        return {
          ...pkg,
          itemBlocks: pkg.itemBlocks.map(block => {
            if (block.id !== ibId) return block;
            return {
              ...block,
              insumos: block.insumos.map(r => {
                if (r.id !== rowId) return r;
                const updated = { ...r, [field]: value };
                const uMayor = getUnitarioMayor(updated);
                if (field === 'aseguradoCant') {
                  const ac = parseNum(value);
                  updated.aseguradoCant = ac;
                  updated.aseguradoVal = ac * uMayor;
                }
                if (field === 'solCant') {
                  const sc = parseNum(value);
                  updated.solCant = sc;
                  updated.solVal = sc * uMayor;
                }
                if (field === 'unitario') {
                  const u = parseNum(value);
                  updated.unitario = u;
                  const newUMayor = getUnitarioMayor(updated);
                  updated.aseguradoVal = updated.aseguradoCant * newUMayor;
                  updated.solVal = updated.solCant * newUMayor;
                }
                return updated;
              })
            };
          })
        };
      })
    );
  };

  const handleFileUpload = (
    pid: string,
    ibId: string,
    rowId: string,
    fileType: 'memoria' | 'justificacion',
    file: File | undefined
  ) => {
    if (!file) return;
    setPaquetes(prev =>
      prev.map(pkg => {
        if (pkg.id !== pid) return pkg;
        return {
          ...pkg,
          itemBlocks: pkg.itemBlocks.map(block => {
            if (block.id !== ibId) return block;
            return {
              ...block,
              insumos: block.insumos.map(r => {
                if (r.id !== rowId) return r;
                if (fileType === 'memoria') {
                  return {
                    ...r,
                    memoriaAttached: true,
                    memoriaFileName: file.name
                  };
                } else {
                  return {
                    ...r,
                    justificacionAttached: true,
                    justificacionFileName: file.name
                  };
                }
              })
            };
          })
        };
      })
    );
  };

  // Requirement 5: Accurately calculated Grand Totals across all packages
  let granPres = 0;
  let granProy = 0;
  let granAseg = 0;
  let granSaldo = 0;
  let granSol = 0;
  let granFin = 0;
  let granDiff = 0;
  let granAhorroDadoDeBaja = 0;
  let granAhorroRetenido = 0;
  let granSobrecosto = 0;
  let totalInsumosAhorro = 0;
  let insumosAhorroPendientes = 0;
  let insumosAhorroAprobados = 0;
  let insumosAhorroRechazados = 0;
  let totalInsumosAdicionales = 0;
  let insumosAdicionalesPendientes = 0;
  let insumosAdicionalesAprobados = 0;
  const uniqueChapters = new Set<number>();
  let totalItemsCount = 0;
  let totalInsumosCount = 0;

  paquetes.forEach(pkg => {
    if (pkg.capIndex !== '') uniqueChapters.add(pkg.capIndex);
    pkg.itemBlocks.forEach(ib => {
      if (ib.itemIndex !== '') totalItemsCount++;
      ib.insumos.forEach(r => {
        totalInsumosCount++;
        const isNoPresupuestado = Boolean(r.manual || r.solicitadoInclusion);
        if (isNoPresupuestado) {
          totalInsumosAdicionales++;
          if (r.aprobadoInclusionControl === true) insumosAdicionalesAprobados++;
          else if (r.aprobadoInclusionControl === undefined) insumosAdicionalesPendientes++;
        }
        const effPresCant = isNoPresupuestado ? 0 : r.presCant;
        const effPresVal = isNoPresupuestado ? 0 : r.presVal;
        const effProyCant = isNoPresupuestado ? 0 : r.proyCant;
        const effProyVal = isNoPresupuestado ? 0 : r.proyVal;

        const unitMayor = isNoPresupuestado
          ? (Number(r.unitario) || 0)
          : getUnitarioMayor(r);
        // Condicional: Si es no presupuestado o si en el proyectado el valor es cero, no hay cantidades por contratar
        const isProyCero = isNoPresupuestado || (Number(effProyVal) || 0) <= 0 || (Number(effProyCant) || 0) <= 0;
        const mayorCant = isProyCero ? 0 : Math.max(effPresCant, effProyCant);
        const mayorVal = isProyCero
          ? 0
          : Math.max(effPresVal, effProyVal) > 0
          ? Math.max(effPresVal, effProyVal)
          : (mayorCant * unitMayor);

        const saldoC = isProyCero ? 0 : Math.max(0, mayorCant - (r.aseguradoCant || 0));
        const saldoV = saldoC * unitMayor;
        const solV = (r.solCant || 0) * unitMayor;

        // 1. Proyección Final SIEMPRE es ASEGURADO + SOLICITADO
        const finC = (r.aseguradoCant || 0) + (r.solCant || 0);
        const finV = finC * unitMayor;

        // 2. Diferencia bruta = mayor valor entre presupuesto y proyectado inicial - proyección final
        const diffC_bruta = mayorCant - finC;
        const diffV_bruta = mayorVal - finV;

        const isOvercost = diffV_bruta < -0.01;
        const isSaving = diffV_bruta > 0.01;

        // Afectado por la condición si el usuario de Control aprueba o no dar de baja los recursos:
        let diffC: number;
        let diffV: number;

        if (isOvercost) {
          diffC = diffC_bruta;
          diffV = diffV_bruta;
          granSobrecosto += Math.abs(diffV_bruta);
        } else if (isSaving) {
          totalInsumosAhorro++;
          if (r.darDeBaja === true) {
            // Aprobado por Control a dar de baja: se aplica la diferencia de ahorro
            insumosAhorroAprobados++;
            diffC = diffC_bruta;
            diffV = diffV_bruta;
            granAhorroDadoDeBaja += diffV_bruta;
          } else if (r.darDeBaja === false) {
            // Control decide conservar en presupuesto: diferencia de baja es 0
            insumosAhorroRechazados++;
            diffC = 0;
            diffV = 0;
            granAhorroRetenido += diffV_bruta;
          } else {
            // Pendiente de aprobación por Control
            insumosAhorroPendientes++;
            diffC = diffC_bruta;
            diffV = diffV_bruta;
          }
        } else {
          diffC = 0;
          diffV = 0;
        }

        granPres += effPresVal;
        granProy += effProyVal;
        granAseg += r.aseguradoVal;
        granSaldo += saldoV;
        granSol += solV;
        granFin += finV;
        granDiff += diffV;
      });
    });
  });

  // Requirement 2: Para calcular el valor del presupuesto solo se deben sumar los valores de los capítulos
  const totalPresupuestoCapitulos = budget ? budget.capitulos.reduce((acc, c) => acc + (c.presVal || 0), 0) : 0;
  const numCapitulos = budget ? budget.capitulos.length : 0;

  // Acciones masivas de Control
  const handleApproveAllBajas = () => {
    setPaquetes(prev =>
      prev.map(pkg => ({
        ...pkg,
        itemBlocks: pkg.itemBlocks.map(ib => ({
          ...ib,
          insumos: ib.insumos.map(r => {
            const unitMayor = getUnitarioMayor(r);
            const isProyCero = !r.manual && !r.solicitadoInclusion && ((Number(r.proyVal) || 0) <= 0 || (Number(r.proyCant) || 0) <= 0);
            const mayorCant = isProyCero ? 0 : Math.max(r.presCant, r.proyCant);
            const mayorVal = isProyCero ? 0 : (Math.max(r.presVal, r.proyVal) > 0 ? Math.max(r.presVal, r.proyVal) : (mayorCant * unitMayor));
            const finC = (r.aseguradoCant || 0) + (r.solCant || 0);
            const finV = finC * unitMayor;
            const diffV_bruta = mayorVal - finV;
            if (diffV_bruta > 0.01) {
              return { ...r, darDeBaja: true };
            }
            return r;
          })
        }))
      }))
    );
    setSuccessBanner('Se han marcado como aprobados para dar de baja todos los insumos con saldo presupuestal.');
  };

  const handleRetainAllBudget = () => {
    setPaquetes(prev =>
      prev.map(pkg => ({
        ...pkg,
        itemBlocks: pkg.itemBlocks.map(ib => ({
          ...ib,
          insumos: ib.insumos.map(r => {
            const unitMayor = getUnitarioMayor(r);
            const isProyCero = !r.manual && !r.solicitadoInclusion && ((Number(r.proyVal) || 0) <= 0 || (Number(r.proyCant) || 0) <= 0);
            const mayorCant = isProyCero ? 0 : Math.max(r.presCant, r.proyCant);
            const mayorVal = isProyCero ? 0 : (Math.max(r.presVal, r.proyVal) > 0 ? Math.max(r.presVal, r.proyVal) : (mayorCant * unitMayor));
            const finC = (r.aseguradoCant || 0) + (r.solCant || 0);
            const finV = finC * unitMayor;
            const diffV_bruta = mayorVal - finV;
            if (diffV_bruta > 0.01) {
              return { ...r, darDeBaja: false };
            }
            return r;
          })
        }))
      }))
    );
    setSuccessBanner('Se han marcado para conservar en presupuesto todos los insumos con saldo (no se darán de baja).');
  };

  // Validación 1: Para Enviar la Solicitud (Usuario Solicitante)
  const validateForSend = (): string | null => {
    if (paquetes.length === 0) return 'Debes crear al menos un paquete.';
    for (const pkg of paquetes) {
      if (pkg.capIndex === '') return 'Todos los paquetes deben tener un capítulo seleccionado.';
      if (pkg.itemBlocks.length === 0) return 'Cada paquete debe tener al menos un ítem asignado.';
      for (const ib of pkg.itemBlocks) {
        if (ib.itemIndex === '') return 'Todos los bloques deben tener un ítem seleccionado.';
        if (ib.insumos.length === 0) return 'Cada ítem debe contener al menos un insumo.';
        for (const row of ib.insumos) {
          if (row.manual && !row.nombre.trim()) return 'Todos los insumos manuales deben tener una descripción.';
          if (!row.manual && !row.nombre) return 'Debes seleccionar todos los insumos de la lista desplegable.';

          const unitMayor = getUnitarioMayor(row);
          const isProyCero = !row.manual && !row.solicitadoInclusion && ((Number(row.proyVal) || 0) <= 0 || (Number(row.proyCant) || 0) <= 0);
          const mayorCant = isProyCero ? 0 : Math.max(row.presCant, row.proyCant);
          const mayorVal = isProyCero
            ? 0
            : Math.max(row.presVal, row.proyVal) > 0
            ? Math.max(row.presVal, row.proyVal)
            : (mayorCant * unitMayor);
          const finC = (row.aseguradoCant || 0) + (row.solCant || 0);
          const finV = finC * unitMayor;
          const diffV_bruta = mayorVal - finV;

          // Si presenta sobrecosto: obligatorio adjuntar memoria y justificación técnica antes de enviar
          if (diffV_bruta < -0.01 && (!row.memoriaAttached || !row.justificacionAttached)) {
            return `El insumo "${row.nombre}" presenta sobrecosto de ${fmtMoney(Math.abs(diffV_bruta))}: es obligatorio adjuntar Memoria de cálculo y Justificación técnica antes de enviar la solicitud.`;
          }
        }
      }
    }
    return null;
  };

  // Validación 2: Para Autorizar por Completo (Usuario de Control)
  const validateForApprove = (): string | null => {
    let pendingCount = 0;
    let samplePendingName = '';
    let pendingInclusionCount = 0;
    let samplePendingInclusionName = '';

    for (const pkg of paquetes) {
      for (const ib of pkg.itemBlocks) {
        for (const row of ib.insumos) {
          const isNoPresupuestado = Boolean(row.manual || row.solicitadoInclusion);
          if (isNoPresupuestado && row.aprobadoInclusionControl === undefined) {
            pendingInclusionCount++;
            if (!samplePendingInclusionName) samplePendingInclusionName = row.nombre;
          }

          const unitMayor = isNoPresupuestado ? (Number(row.unitario) || 0) : getUnitarioMayor(row);
          const isProyCero = isNoPresupuestado || (Number(row.proyVal) || 0) <= 0 || (Number(row.proyCant) || 0) <= 0;
          const mayorCant = isProyCero ? 0 : Math.max(row.presCant, row.proyCant);
          const mayorVal = isProyCero
            ? 0
            : Math.max(row.presVal, row.proyVal) > 0
            ? Math.max(row.presVal, row.proyVal)
            : (mayorCant * unitMayor);
          const finC = (row.aseguradoCant || 0) + (row.solCant || 0);
          const finV = finC * unitMayor;
          const diffV_bruta = mayorVal - finV;

          if (!isNoPresupuestado && diffV_bruta > 0.01 && row.darDeBaja === undefined) {
            pendingCount++;
            if (!samplePendingName) samplePendingName = row.nombre;
          }
        }
      }
    }

    if (pendingInclusionCount > 0) {
      return `Como Coordinador de Control (Álvaro Verjel Ortiz), debes aprobar o rechazar la inclusión de los insumos que no están en el presupuesto inicial para que queden dentro del requerimiento. Hay ${pendingInclusionCount} insumo(s) adicional(es) pendiente(s) de decisión (ej: "${samplePendingInclusionName}").`;
    }

    if (pendingCount > 0) {
      return `Como usuario de Control, debes definir si apruebas dar de baja o conservar el presupuesto en todos los insumos con saldo a favor antes de autorizar por completo el formulario. Hay ${pendingCount} insumo(s) pendiente(s) de aprobación (ej: "${samplePendingName}").`;
    }
    return null;
  };

  const handleSend = () => {
    setErrorBanner(null);
    setSuccessBanner(null);
    const err = validateForSend();
    if (err) {
      setErrorBanner(err);
      return;
    }
    onSendRequest();
    setSuccessBanner('Solicitud de proyección enviada exitosamente a Control de Obra. Como usuario de Control, define las bajas de insumos con saldo y autoriza por completo el formulario.');
  };

  const handleApprove = () => {
    setErrorBanner(null);
    setSuccessBanner(null);
    if (flowStatus !== 'sent') {
      setErrorBanner('Primero debes enviar la solicitud antes de que el usuario de Control pueda autorizarla.');
      return;
    }
    const err = validateForApprove();
    if (err) {
      setErrorBanner(err);
      return;
    }
    onApproveRequest();
    setSuccessBanner('¡Formulario autorizado por completo por el usuario de Control! Todos los insumos y bajas de presupuesto han sido validados. Continúa al paso 3 (Requerimiento).');
  };

  return (
    <div className="max-w-[1600px] mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6 animate-fade-in">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-200">
        <div className="flex items-center gap-3">
          <img src="/aed-logo.png" alt="AED Constructores" className="h-10 w-auto object-contain shrink-0" />
          <div>
            <div className="flex items-center gap-2">
              <span className="px-2.5 py-0.5 rounded-md bg-blue-100 text-blue-900 text-[11px] font-extrabold uppercase tracking-wide">
                PASO 2 · FORMATO OFICIAL
              </span>
              <h2 className="text-xl font-black text-[#1a3560]">
                Solicitud de Proyección
              </h2>
              
              {/* Rules Info Icon Button with Hover / Click Popover */}
              <div
                className="relative inline-block"
                onMouseEnter={() => setShowRules(true)}
                onMouseLeave={() => setShowRules(false)}
              >
              <button
                type="button"
                onClick={() => setShowRules(prev => !prev)}
                className="w-6 h-6 rounded-full bg-blue-100 hover:bg-blue-200 text-blue-800 flex items-center justify-center transition-colors cursor-pointer shadow-xs"
                title="Reglas de configuración"
                aria-label="Reglas de configuración"
              >
                <Info className="w-3.5 h-3.5" />
              </button>

              {showRules && (
                <div className="absolute left-0 top-8 z-50 w-96 max-w-[90vw] bg-white border border-slate-200 rounded-2xl p-4 shadow-xl text-xs text-slate-600 animate-fade-in space-y-2.5">
                  <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                    <span className="font-bold text-slate-800 flex items-center gap-1.5">
                      <Info className="w-4 h-4 text-blue-700" />
                      Reglas de configuración
                    </span>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setShowRules(false);
                      }}
                      className="p-1 text-slate-400 hover:text-slate-600 rounded-md hover:bg-slate-100 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <div className="flex flex-wrap gap-1.5 text-[11px]">
                    <span className="bg-blue-100 text-blue-800 font-bold px-2 py-0.5 rounded">
                      {numCapitulos} Capítulos en base
                    </span>
                    <span className="bg-emerald-100 text-emerald-800 font-bold px-2 py-0.5 rounded font-mono">
                      Presupuesto: {fmtMoney(totalPresupuestoCapitulos)}
                    </span>
                  </div>
                  <div className="space-y-1.5 text-[11.5px] leading-relaxed text-slate-600">
                    <p>
                      <strong>1. Capítulos:</strong> Son {numCapitulos} capítulos del presupuesto de la obra.
                    </p>
                    <p>
                      <strong>2. Cálculo del Presupuesto:</strong> El presupuesto de la obra se calcula sumando exclusivamente los valores de los capítulos.
                    </p>
                    <p>
                      <strong>3. Cascada dependiente sin duplicados:</strong> Al escoger capítulo se activa el selector de ítems; y al escoger ítem se activa el listado de insumos dependientes, garantizando que un insumo ya seleccionado no vuelva a aparecer como duplicado en las demás filas del mismo ítem.
                    </p>
                    <p>
                      <strong>4. Cálculo de Valores:</strong> Para calcular el valor de saldo por contratar, solicitado y proyección final, debe ser la cantidad del campo por el unitario del mayor valor entre el presupuesto y el proyectado inicial (valor/cantidad).
                    </p>
                    <p>
                      <strong>5. Condicional de Diferencias (Última Columna):</strong> De acuerdo al valor de la diferencia, si es <strong>negativa (sobrecosto)</strong> se activan los botones de memorias de cálculo y justificación técnica. Si es <strong>positiva (ahorro)</strong> se pregunta al usuario si autoriza a dar de baja ese valor del presupuesto.
                    </p>
                  </div>
                </div>
              )}
            </div>
          </div>
          <p className="text-xs text-slate-500 mt-0.5">
            Flujo en cascada: Capítulo → Ítem → Insumos dependientes sin duplicados. Base importada: Presupuesto, Proyección y Asegurado.
          </p>
        </div>
      </div>

        <div className="flex items-center gap-2 self-start sm:self-auto flex-wrap">
          <button
            type="button"
            onClick={handleResetToBlank}
            className="inline-flex items-center gap-1.5 px-3 py-2 bg-white border border-slate-200 hover:bg-red-50 hover:border-red-200 hover:text-red-700 text-slate-700 rounded-lg text-xs font-bold transition-all shadow-xs cursor-pointer"
            title="Borrar todos los paquetes y datos para reiniciar la plantilla desde cero"
          >
            <RotateCcw className="w-3.5 h-3.5 text-slate-500" />
            Limpiar plantilla
          </button>
        </div>
      </div>

      {/* Obra Context Bar */}
      {obra && (
        <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap items-center gap-6 text-xs text-slate-600 shadow-xs">
          <div className="flex items-center gap-2">
            <Building className="w-4 h-4 text-blue-800" />
            <span>Macroproyecto: <strong className="text-slate-800">{obra.macro}</strong></span>
          </div>
          <div>
            <span>Nombre de obra: <strong className="text-slate-800">{obra.nombreObra}</strong></span>
          </div>
          <div>
            <span>Etapa: <strong className="text-slate-800">{obra.etapa}</strong></span>
          </div>
          <div>
            <span>Código: <strong className="text-blue-900 font-mono font-bold">{obra.codigo}</strong></span>
          </div>
          <div className="ml-auto">
            <span>Estado: </span>
            <span className={`inline-block px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
              flowStatus === 'approved'
                ? 'bg-emerald-100 text-emerald-800'
                : flowStatus === 'sent'
                ? 'bg-blue-100 text-blue-800'
                : 'bg-amber-100 text-amber-800'
            }`}>
              {flowStatus === 'draft' ? 'Borrador editable' : flowStatus === 'sent' ? 'Enviado / Pendiente aprobación' : 'Aprobado'}
            </span>
          </div>
        </div>
      )}

      {/* Active Requirement Identification & Sync Banner */}
      {activeRequerimiento && (
        <div className="bg-gradient-to-r from-slate-900 via-[#1a3560] to-slate-900 text-white rounded-xl p-4 shadow-sm border border-slate-800 animate-fade-in">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="flex items-start sm:items-center gap-3 flex-wrap flex-1">
              <div className="flex items-center gap-2">
                <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-400 text-slate-950 font-mono font-black text-sm tracking-wide shadow-xs">
                  <Tag className="w-4 h-4 text-slate-900" />
                  {activeRequerimiento.consecutivoCodigo}
                </span>
              </div>

              <div className="flex-1 min-w-[240px]">
                <div className="flex items-center gap-2">
                  <label htmlFor="req-name-input" className="text-[10px] font-bold text-slate-300 uppercase tracking-wider">
                    Nombre del Requerimiento:
                  </label>
                </div>
                <input
                  id="req-name-input"
                  type="text"
                  value={activeRequerimiento.nombre}
                  onChange={e => onUpdateActiveReqName?.(e.target.value)}
                  placeholder="Ej: Cimentación y Solado de Limpieza Torre 1"
                  className="w-full bg-white/10 hover:bg-white/15 focus:bg-white/20 text-white placeholder:text-slate-400 font-bold text-sm px-2.5 py-1 rounded border border-white/20 focus:border-amber-400 focus:outline-none transition-all"
                  title="Haz clic para editar el nombre del requerimiento que se guardará en el tablero"
                />
              </div>

              <div className="w-full sm:w-auto min-w-[180px]">
                <label htmlFor="req-solicitante-input" className="text-[10px] font-bold text-slate-300 uppercase tracking-wider block">
                  Solicitante:
                </label>
                <input
                  id="req-solicitante-input"
                  type="text"
                  value={activeRequerimiento.solicitante || ''}
                  onChange={e => onUpdateActiveReqSolicitante?.(e.target.value)}
                  placeholder="Ej: Ing. Residente"
                  className="w-full bg-white/10 hover:bg-white/15 focus:bg-white/20 text-white placeholder:text-slate-400 text-xs px-2.5 py-1 rounded border border-white/20 focus:border-amber-400 focus:outline-none transition-all"
                />
              </div>

              <div className="w-full sm:w-auto min-w-[210px]">
                <label htmlFor="req-tipo-contratacion-select" className="text-[10px] font-bold text-amber-300 uppercase tracking-wider block">
                  Tipo de Contratación (Plantilla):
                </label>
                <select
                  id="req-tipo-contratacion-select"
                  value={activeRequerimiento.tipoContratacion || 'TODO COSTO'}
                  onChange={e => onUpdateActiveReqTipoContratacion?.(e.target.value as TipoContratacionLicitacion)}
                  className="w-full bg-slate-900 hover:bg-slate-800 text-amber-200 font-bold text-xs px-2.5 py-1 rounded border border-amber-400/50 focus:border-amber-400 focus:outline-none transition-all cursor-pointer"
                  title="Define automáticamente cuál de las 3 plantillas de licitación se generará para Compras y el proveedor"
                >
                  <option value="TODO COSTO">TODO COSTO</option>
                  <option value="MANO DE OBRA">MANO DE OBRA</option>
                  <option value="SUM+INST">SUMINISTRO E INSTALACIÓN (SUM+INST)</option>
                </select>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0 flex-wrap">
              <button
                type="button"
                onClick={handleManualSave}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-bold transition-all shadow-xs cursor-pointer active:scale-95 ${
                  savedFeedback
                    ? 'bg-emerald-500 text-white'
                    : 'bg-amber-400 hover:bg-amber-300 text-slate-950 font-black'
                }`}
                title="Guardar y confirmar registro en el Tablero de Requerimientos"
              >
                {savedFeedback ? (
                  <>
                    <CheckCircle2 className="w-4 h-4 text-white" />
                    ¡Guardado en Tablero!
                  </>
                ) : (
                  <>
                    <Save className="w-4 h-4 text-slate-950" />
                    Guardar cambios
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Banners */}
      {errorBanner && (
        <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-red-700 flex items-start gap-3 text-xs animate-fade-in">
          <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5 text-red-600" />
          <div>
            <h4 className="font-bold">Atención: validaciones pendientes</h4>
            <p className="mt-0.5">{errorBanner}</p>
          </div>
        </div>
      )}

      {successBanner && (
        <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 flex items-start gap-3 text-xs animate-fade-in">
          <CheckCircle2 className="w-5 h-5 shrink-0 mt-0.5 text-emerald-600" />
          <div>
            <h4 className="font-bold">Operación exitosa</h4>
            <p className="mt-0.5">{successBanner}</p>
          </div>
        </div>
      )}

      {/* Control Module Panel (Active when flowStatus === 'sent') */}
      {flowStatus === 'sent' && (
        <div className="p-5 bg-gradient-to-r from-blue-900 via-[#1a3560] to-slate-900 text-white rounded-2xl shadow-lg border border-blue-700/60 space-y-4 animate-fade-in">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <div className="p-2.5 bg-blue-500/20 rounded-xl border border-blue-400/30 text-blue-300 shrink-0">
                <ShieldCheck className="w-6 h-6 text-emerald-400" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <span className="px-2.5 py-0.5 rounded text-[10px] font-extrabold uppercase bg-amber-400 text-slate-950 tracking-wide">
                    MÓDULO DE CONTROL DE OBRA Y COSTOS
                  </span>
                  <span className="text-xs text-blue-200 font-mono font-semibold">
                    Revisión y Aprobación de Solicitud
                  </span>
                </div>
                <h3 className="text-base sm:text-lg font-black text-white mt-1">
                  Aprobación de Insumos para Dar de Baja y Autorización del Formulario
                </h3>
                <p className="text-xs text-blue-100/90 mt-1 max-w-3xl leading-relaxed">
                  La solicitud ha sido enviada por el solicitante. Como <strong>usuario de Control</strong>, debes revisar en la tabla los insumos que presentan saldo a favor presupuestal y definir si se aprueba dar de baja ese valor o si se conservan los recursos en el presupuesto. Para finalizar, haz clic en <strong>Autorizar por completo el formulario</strong>.
                </p>
              </div>
            </div>

            {/* Resumen de Control */}
            <div className="flex flex-wrap sm:flex-nowrap items-center gap-2.5 bg-white/10 p-3 rounded-xl border border-white/15 shrink-0 text-xs">
              <div className="text-center px-3 py-1 border-r border-white/20">
                <span className="text-[10px] text-blue-200 uppercase font-bold block">Insumos con Saldo</span>
                <span className="text-base font-black font-mono text-white">{totalInsumosAhorro}</span>
              </div>
              <div className="text-center px-3 py-1 border-r border-white/20">
                <span className="text-[10px] text-emerald-300 uppercase font-bold block">Bajas Aprobadas</span>
                <span className="text-base font-black font-mono text-emerald-300">{insumosAhorroAprobados}</span>
              </div>
              <div className="text-center px-3 py-1">
                <span className="text-[10px] text-amber-300 uppercase font-bold block">Pendientes</span>
                <span className={`text-base font-black font-mono ${insumosAhorroPendientes > 0 ? 'text-amber-300 animate-pulse' : 'text-slate-300'}`}>
                  {insumosAhorroPendientes}
                </span>
              </div>
            </div>
          </div>

          {totalInsumosAhorro > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-white/10 text-xs">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="font-bold text-blue-200 text-xs">Acciones masivas de Control:</span>
                <button
                  type="button"
                  onClick={handleApproveAllBajas}
                  className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg font-bold transition-all shadow-xs cursor-pointer flex items-center gap-1.5 active:scale-95"
                  title="Aprobar dar de baja todos los saldos presupuestales"
                >
                  <Check className="w-3.5 h-3.5" />
                  Aprobar dar de baja todos ({totalInsumosAhorro})
                </button>
                <button
                  type="button"
                  onClick={handleRetainAllBudget}
                  className="px-3 py-1.5 bg-white/15 hover:bg-white/25 text-white rounded-lg font-bold transition-all border border-white/20 cursor-pointer flex items-center gap-1.5 active:scale-95"
                  title="Conservar todos los saldos en presupuesto (no dar de baja)"
                >
                  <X className="w-3.5 h-3.5" />
                  Conservar todos en presupuesto
                </button>
              </div>

              <button
                type="button"
                onClick={handleApprove}
                className={`px-5 py-2.5 rounded-xl font-bold transition-all shadow-md flex items-center gap-2 cursor-pointer ${
                  insumosAhorroPendientes === 0
                    ? 'bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black shadow-emerald-500/30 active:scale-95'
                    : 'bg-white/20 hover:bg-white/30 text-white'
                }`}
                title={insumosAhorroPendientes > 0 ? `Quedan ${insumosAhorroPendientes} insumo(s) pendientes de definir baja` : 'Autorizar por completo el formulario'}
              >
                <ShieldCheck className="w-4 h-4" />
                Autorizar por completo el formulario
                {insumosAhorroPendientes > 0 && (
                  <span className="px-2 py-0.5 rounded-full text-[10px] bg-amber-400 text-slate-950 font-extrabold ml-1">
                    {insumosAhorroPendientes} pendientes
                  </span>
                )}
              </button>
            </div>
          )}
        </div>
      )}

      {/* Authorized Confirmation Banner (Active when flowStatus === 'approved') */}
      {flowStatus === 'approved' && (
        <div className="p-4 bg-emerald-950/80 border border-emerald-600/70 text-emerald-100 rounded-2xl shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3 animate-fade-in">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-emerald-500/20 text-emerald-400 rounded-xl border border-emerald-400/30">
              <CheckCircle2 className="w-6 h-6" />
            </div>
            <div>
              <span className="text-[10px] font-extrabold uppercase px-2 py-0.5 rounded bg-emerald-500 text-slate-950">
                AUTORIZADO POR COMPLETO
              </span>
              <h4 className="text-sm font-black text-white mt-0.5">
                Formulario Autorizado por Control de Obra y Costos
              </h4>
              <p className="text-xs text-emerald-200/90 mt-0.5">
                Bajas autorizadas procesadas: <strong className="font-mono text-emerald-300">{fmtMoney(granAhorroDadoDeBaja)}</strong> · Retenido en presupuesto: <strong className="font-mono text-emerald-300">{fmtMoney(granAhorroRetenido)}</strong>
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Paquetes Builder */}
      <div className="space-y-6">
        {paquetes.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center space-y-3 shadow-xs">
            <div className="w-12 h-12 rounded-full bg-blue-50 text-[#1a3560] flex items-center justify-center mx-auto">
              <Layers className="w-6 h-6" />
            </div>
            <h3 className="text-sm font-bold text-slate-800">No hay paquetes creados todavía</h3>
            <p className="text-xs text-slate-500 max-w-md mx-auto">
              Haz clic en el botón a continuación para agregar un paquete e iniciar la solicitud de proyección por capítulo.
            </p>
            <button
              type="button"
              onClick={addPaquete}
              className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#1a3560] hover:bg-[#0f2340] text-white rounded-xl text-xs font-bold transition-all shadow-xs cursor-pointer active:scale-95"
            >
              <Plus className="w-4 h-4" />
              + Crear primer paquete
            </button>
          </div>
        ) : (
          paquetes.map((pkg, pIndex) => {
          const selectedCap = pkg.capIndex !== '' ? budget.capitulos[pkg.capIndex] : null;
          const isCapSelected = pkg.capIndex !== '';

          // Show all items belonging to the selected chapter
          const rawItems = selectedCap?.items || [];
          const availableItems = rawItems.map((item, originalIndex) => ({ item, originalIndex }));

          // Calculate chapter-level subtotals
          let capPresCant = 0;
          let capPresVal = 0;
          let capProyCant = 0;
          let capProyVal = 0;
          let capAsegCant = 0;
          let capAsegVal = 0;
          let capSaldoCant = 0;
          let capSaldoVal = 0;
          let capSolCant = 0;
          let capSolVal = 0;
          let capFinCant = 0;
          let capFinVal = 0;
          let capDiffCant = 0;
          let capDiffVal = 0;

          pkg.itemBlocks.forEach(ib => {
            ib.insumos.forEach(r => {
              const isNoPresupuestado = Boolean(r.manual || r.solicitadoInclusion);
              const effPresCant = isNoPresupuestado ? 0 : r.presCant;
              const effPresVal = isNoPresupuestado ? 0 : r.presVal;
              const effProyCant = isNoPresupuestado ? 0 : r.proyCant;
              const effProyVal = isNoPresupuestado ? 0 : r.proyVal;
              const unitMayor = isNoPresupuestado ? (Number(r.unitario) || 0) : getUnitarioMayor(r);
              const isProyCero = isNoPresupuestado || (Number(effProyVal) || 0) <= 0 || (Number(effProyCant) || 0) <= 0;
              const mayorCant = isProyCero ? 0 : Math.max(effPresCant, effProyCant);
              const mayorVal = isProyCero
                ? 0
                : Math.max(effPresVal, effProyVal) > 0
                ? Math.max(effPresVal, effProyVal)
                : (mayorCant * unitMayor);
              const sC = isProyCero ? 0 : Math.max(0, mayorCant - (r.aseguradoCant || 0));
              const sV = sC * unitMayor;
              const solV = (r.solCant || 0) * unitMayor;

              // 1. Proyección Final SIEMPRE es ASEGURADO + SOLICITADO
              const fC = (r.aseguradoCant || 0) + (r.solCant || 0);
              const fV = fC * unitMayor;

              // 2. Diferencia bruta = mayor valor entre presupuesto y proyectado inicial - proyección final
              const diffC_bruta = mayorCant - fC;
              const diffV_bruta = mayorVal - fV;

              const isOvercost = diffV_bruta < -0.01;
              const isSaving = diffV_bruta > 0.01;

              let dC: number;
              let dV: number;

              if (isOvercost) {
                dC = diffC_bruta;
                dV = diffV_bruta;
              } else if (isSaving) {
                if (r.darDeBaja === true) {
                  dC = diffC_bruta;
                  dV = diffV_bruta;
                } else if (r.darDeBaja === false) {
                  dC = 0;
                  dV = 0;
                } else {
                  dC = diffC_bruta;
                  dV = diffV_bruta;
                }
              } else {
                dC = 0;
                dV = 0;
              }

              capPresCant += effPresCant;
              capPresVal += effPresVal;
              capProyCant += effProyCant;
              capProyVal += effProyVal;
              capAsegCant += r.aseguradoCant;
              capAsegVal += r.aseguradoVal;
              capSaldoCant += sC;
              capSaldoVal += sV;
              capSolCant += r.solCant;
              capSolVal += solV;
              capFinCant += fC;
              capFinVal += fV;
              capDiffCant += dC;
              capDiffVal += dV;
            });
          });

          return (
            <div
              key={pkg.id}
              className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs space-y-4"
            >
              {/* Paquete Head */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100">
                <div className="flex flex-wrap items-center gap-3">
                  <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#1a3560] text-white text-xs font-black tracking-wider">
                    <Layers className="w-3.5 h-3.5 text-blue-300" />
                    <span>PAQUETE {pIndex + 1}</span>
                  </div>

                  {/* Requirement 1: Chapter dropdown with only single-number chapters */}
                  <div className="w-80">
                    <select
                      value={pkg.capIndex}
                      onChange={e => handleCapChange(pkg.id, e.target.value)}
                      className="w-full px-3 py-1.5 bg-slate-50 border border-slate-300 rounded-lg text-xs font-bold text-slate-800 focus:bg-white focus:ring-2 focus:ring-blue-600 transition-all cursor-pointer"
                    >
                      <option value="">— 1. Selecciona capítulo de obra —</option>
                      {availableChapters.map(({ cap, originalIndex }) => (
                        <option key={cap.nombre} value={originalIndex}>
                          {cap.nombre}
                        </option>
                      ))}
                    </select>
                  </div>

                  {isCapSelected && (
                    <span className="text-[11px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-md flex items-center gap-1">
                      <CheckCircle2 className="w-3 h-3" />
                      Capítulo activo
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-2 self-end sm:self-auto">
                  <button
                    type="button"
                    onClick={() => removePaquete(pkg.id)}
                    className="p-1.5 text-red-600 hover:bg-red-50 rounded-lg border border-red-200 transition-colors cursor-pointer"
                    title="Eliminar paquete"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* Table of the Paquete (Requirement 3: Clear column references & subtotals with Frozen/Sticky Header) */}
              <div className="overflow-auto max-h-[75vh] border border-slate-200 rounded-xl shadow-xs relative">
                <table className="w-full text-left text-xs border-collapse min-w-[1950px]">
                  <thead className="sticky top-0 z-30 shadow-md">
                    {/* Header Group Row (Inmovilizada al hacer scroll) */}
                    <tr className="text-white text-xs font-bold divide-x divide-slate-300/30">
                      <th colSpan={4} className="sticky top-0 z-30 p-2.5 bg-[#1a3560] text-left">
                        INFORMACIÓN BÁSICA DEL INSUMO
                      </th>
                      <th colSpan={2} className="sticky top-0 z-30 p-2.5 bg-[#23457a] text-center">
                        PRESUPUESTO BASE
                      </th>
                      <th colSpan={2} className="sticky top-0 z-30 p-2.5 bg-[#2b5699] text-center">
                        PROYECCIÓN BASE
                      </th>
                      <th colSpan={2} className="sticky top-0 z-30 p-2.5 bg-[#1d4ed8] text-center" title="Dato importado del presupuesto de la obra. Valor fijo no editable">
                        ASEGURADO (IMPORTADO BD · NO EDITABLE)
                      </th>
                      <th colSpan={2} className="sticky top-0 z-30 p-2.5 bg-[#334155] text-center">
                        SALDO POR CONTRATAR
                      </th>
                      <th colSpan={2} className="sticky top-0 z-30 p-2.5 bg-[#047857] text-center">
                        SOLICITADO
                      </th>
                      <th colSpan={2} className="sticky top-0 z-30 p-2.5 bg-[#0f172a] text-center">
                        PROYECCIÓN FINAL
                      </th>
                      <th colSpan={2} className="sticky top-0 z-30 p-2.5 bg-[#7c2d12] text-center">
                        DIFERENCIAS
                      </th>
                      <th rowSpan={2} className="sticky top-0 z-30 p-2.5 bg-slate-800 text-left w-[260px] min-w-[240px]">
                        SOPORTE / BAJA
                      </th>
                      <th rowSpan={2} className="sticky top-0 z-30 p-2.5 bg-slate-800 text-center w-[45px]"></th>
                    </tr>

                    {/* Sub-Header Columns Row (Inmovilizada debajo de la fila principal) */}
                    <tr className="bg-slate-100 text-slate-700 font-bold border-b border-slate-300 text-[11px]">
                      <th className="sticky top-[37px] z-20 bg-slate-100 p-2.5 border-r border-slate-200 w-[460px] min-w-[420px]">Descripción del Insumo</th>
                      <th className="sticky top-[37px] z-20 bg-slate-100 p-2 border-r border-slate-200 text-center w-[65px]">Tipo</th>
                      <th className="sticky top-[37px] z-20 bg-slate-100 p-2 border-r border-slate-200 text-center w-[75px]">Código</th>
                      <th className="sticky top-[37px] z-20 bg-slate-100 p-2 border-r border-slate-200 text-center w-[50px]">UM</th>

                      <th className="sticky top-[37px] z-20 bg-slate-100 p-2 border-r border-slate-200 text-right w-[70px]">Cant.</th>
                      <th className="sticky top-[37px] z-20 bg-slate-100 p-2 border-r border-slate-200 text-right w-[95px]">Valor</th>

                      <th className="sticky top-[37px] z-20 bg-slate-100 p-2 border-r border-slate-200 text-right w-[70px]">Cant.</th>
                      <th className="sticky top-[37px] z-20 bg-slate-100 p-2 border-r border-slate-200 text-right w-[95px]">Valor</th>

                      <th className="sticky top-[37px] z-20 p-2 border-r border-slate-200 text-right w-[75px] bg-blue-50 text-blue-900">
                        Cant.
                      </th>
                      <th className="sticky top-[37px] z-20 p-2 border-r border-slate-200 text-right w-[100px] bg-blue-50 text-blue-900">
                        Valor
                      </th>

                      <th className="sticky top-[37px] z-20 bg-slate-100 p-2 border-r border-slate-200 text-right w-[70px]">Cant.</th>
                      <th className="sticky top-[37px] z-20 bg-slate-100 p-2 border-r border-slate-200 text-right w-[95px]">Valor</th>

                      <th className="sticky top-[37px] z-20 p-2 border-r border-slate-200 text-right w-[75px] bg-emerald-50 text-emerald-950">
                        Cant.
                      </th>
                      <th className="sticky top-[37px] z-20 p-2 border-r border-slate-200 text-right w-[100px] bg-emerald-50 text-emerald-950">
                        Valor
                      </th>

                      <th className="sticky top-[37px] z-20 bg-slate-100 p-2 border-r border-slate-200 text-right w-[70px]">Cant.</th>
                      <th className="sticky top-[37px] z-20 bg-slate-100 p-2 border-r border-slate-200 text-right w-[95px]">Valor</th>

                      <th className="sticky top-[37px] z-20 bg-slate-100 p-2 border-r border-slate-200 text-right w-[70px]">Cant.</th>
                      <th className="sticky top-[37px] z-20 bg-slate-100 p-2 border-r border-slate-200 text-right w-[95px]">Valor</th>
                    </tr>
                  </thead>

                  <tbody>
                    {/* Chapter Header & Subtotal Row */}
                    <tr className="bg-[#0f2340] text-white font-bold text-xs border-b border-blue-950">
                      <td colSpan={4} className="p-2.5">
                        <div className="flex items-center gap-2">
                          <span className="px-2 py-0.5 rounded bg-blue-700/60 text-[10px] uppercase tracking-wider font-extrabold text-blue-100">
                            Capítulo
                          </span>
                          <span>{selectedCap ? selectedCap.nombre : 'Capítulo sin seleccionar'}</span>
                        </div>
                      </td>
                      <td className="p-2 text-right font-mono">{fmtQty(capPresCant)}</td>
                      <td className="p-2 text-right font-mono">{fmtMoney(capPresVal)}</td>
                      <td className="p-2 text-right font-mono">{fmtQty(capProyCant)}</td>
                      <td className="p-2 text-right font-mono text-blue-200">{fmtMoney(capProyVal)}</td>
                      <td className="p-2 text-right font-mono text-blue-200">{fmtQty(capAsegCant)}</td>
                      <td className="p-2 text-right font-mono text-blue-200">{fmtMoney(capAsegVal)}</td>
                      <td className="p-2 text-right font-mono text-slate-300">{fmtQty(capSaldoCant)}</td>
                      <td className="p-2 text-right font-mono text-slate-300">{fmtMoney(capSaldoVal)}</td>
                      <td className="p-2 text-right font-mono text-emerald-300 font-bold">{fmtQty(capSolCant)}</td>
                      <td className="p-2 text-right font-mono text-emerald-300 font-bold">{fmtMoney(capSolVal)}</td>
                      <td className="p-2 text-right font-mono text-white">{fmtQty(capFinCant)}</td>
                      <td className="p-2 text-right font-mono text-white">{fmtMoney(capFinVal)}</td>
                      <td className={`p-2 text-right font-mono font-bold ${
                        capDiffVal < 0 ? 'text-red-400' : capDiffVal > 0 ? 'text-amber-300' : 'text-slate-400'
                      }`}>
                        {fmtQty(capDiffCant)}
                      </td>
                      <td className={`p-2 text-right font-mono font-bold ${
                        capDiffVal < 0 ? 'text-red-400' : capDiffVal > 0 ? 'text-amber-300' : 'text-slate-400'
                      }`}>
                        {fmtMoney(capDiffVal)}
                      </td>
                      <td colSpan={2} className="p-2 text-center text-[10px] text-blue-200 font-normal">
                        Subtotal consolidado capítulo
                      </td>
                    </tr>

                    {/* Notice if no chapter selected */}
                    {!isCapSelected && (
                      <tr>
                        <td colSpan={20} className="p-8 text-center text-xs text-slate-400 bg-slate-50">
                          Selecciona primero un capítulo en la cabecera para ver y armar los ítems de este paquete.
                        </td>
                      </tr>
                    )}

                    {/* Notice if chapter selected but no item blocks yet */}
                    {isCapSelected && pkg.itemBlocks.length === 0 && (
                      <tr>
                        <td colSpan={20} className="p-6 text-center text-xs text-slate-500 bg-blue-50/20">
                          <p className="font-semibold text-slate-700">No has agregado bloques de ítem a este paquete.</p>
                          <p className="text-[11px] text-slate-500 mt-1">Haz clic en el botón inferior "+ Agregar bloque de ítem" para comenzar.</p>
                        </td>
                      </tr>
                    )}

                    {/* Item Blocks */}
                    {pkg.itemBlocks.map(ib => {
                      const selectedItem = (selectedCap && ib.itemIndex !== '')
                        ? selectedCap.items[ib.itemIndex]
                        : null;

                      // Requirement 3 & 5: Calculate exact subtotals for this item block
                      let itmPresCant = 0;
                      let itmPresVal = 0;
                      let itmProyCant = 0;
                      let itmProyVal = 0;
                      let itmAsegCant = 0;
                      let itmAsegVal = 0;
                      let itmSaldoCant = 0;
                      let itmSaldoVal = 0;
                      let itmSolCant = 0;
                      let itmSolVal = 0;
                      let itmFinCant = 0;
                      let itmFinVal = 0;
                      let itmDiffCant = 0;
                      let itmDiffVal = 0;

                      ib.insumos.forEach(r => {
                        const isNoPresupuestado = Boolean(r.manual || r.solicitadoInclusion);
                        const effPresCant = isNoPresupuestado ? 0 : r.presCant;
                        const effPresVal = isNoPresupuestado ? 0 : r.presVal;
                        const effProyCant = isNoPresupuestado ? 0 : r.proyCant;
                        const effProyVal = isNoPresupuestado ? 0 : r.proyVal;
                        const unitMayor = isNoPresupuestado ? (Number(r.unitario) || 0) : getUnitarioMayor(r);
                        const isProyCero = isNoPresupuestado || (Number(effProyVal) || 0) <= 0 || (Number(effProyCant) || 0) <= 0;
                        const mayorCant = isProyCero ? 0 : Math.max(effPresCant, effProyCant);
                        const mayorVal = isProyCero
                          ? 0
                          : Math.max(effPresVal, effProyVal) > 0
                          ? Math.max(effPresVal, effProyVal)
                          : (mayorCant * unitMayor);
                        const sC = isProyCero ? 0 : Math.max(0, mayorCant - (r.aseguradoCant || 0));
                        const sV = sC * unitMayor;
                        const solV = (r.solCant || 0) * unitMayor;

                        // 1. Proyección Final SIEMPRE es ASEGURADO + SOLICITADO
                        const fC = (r.aseguradoCant || 0) + (r.solCant || 0);
                        const fV = fC * unitMayor;

                        // 2. Diferencia bruta = mayor valor entre presupuesto y proyectado inicial - proyección final
                        const diffC_bruta = mayorCant - fC;
                        const diffV_bruta = mayorVal - fV;

                        const isOvercost = diffV_bruta < -0.01;
                        const isSaving = diffV_bruta > 0.01;

                        let dC: number;
                        let dV: number;

                        if (isOvercost) {
                          dC = diffC_bruta;
                          dV = diffV_bruta;
                        } else if (isSaving) {
                          if (r.darDeBaja === true) {
                            dC = diffC_bruta;
                            dV = diffV_bruta;
                          } else if (r.darDeBaja === false) {
                            dC = 0;
                            dV = 0;
                          } else {
                            dC = diffC_bruta;
                            dV = diffV_bruta;
                          }
                        } else {
                          dC = 0;
                          dV = 0;
                        }

                        itmPresCant += effPresCant;
                        itmPresVal += effPresVal;
                        itmProyCant += effProyCant;
                        itmProyVal += effProyVal;
                        itmAsegCant += r.aseguradoCant;
                        itmAsegVal += r.aseguradoVal;
                        itmSaldoCant += sC;
                        itmSaldoVal += sV;
                        itmSolCant += r.solCant;
                        itmSolVal += solV;
                        itmFinCant += fC;
                        itmFinVal += fV;
                        itmDiffCant += dC;
                        itmDiffVal += dV;
                      });

                      // Insumos already used by other rows in this item block (Requirement 2 duplicate prevention)
                      const allChosenNamesInBlock = new Set(
                        ib.insumos.filter(r => !r.manual && r.nombre).map(r => r.nombre)
                      );
                      const totalAvailableInsumos = selectedItem?.insumos.length || 0;
                      const allInsumosAdded = totalAvailableInsumos > 0 && allChosenNamesInBlock.size >= totalAvailableInsumos;

                      return (
                        <React.Fragment key={ib.id}>
                          {/* Item band row (Requirement 3: Subtotal of Item shown across all columns) */}
                          <tr className="bg-[#1e4976] text-white font-bold text-xs border-b border-slate-300">
                            <td colSpan={4} className="p-2">
                              <div className="flex items-center gap-2">
                                <span className="px-1.5 py-0.5 rounded bg-blue-900 text-[10px] uppercase tracking-wider font-extrabold text-blue-200">
                                  Ítem
                                </span>
                                <select
                                  value={ib.itemIndex}
                                  onChange={e => handleItemSelectChange(pkg.id, ib.id, e.target.value)}
                                  className="w-full bg-white text-slate-800 px-2.5 py-1 rounded text-xs font-bold focus:outline-none focus:ring-2 focus:ring-blue-400 cursor-pointer"
                                >
                                  <option value="">
                                    — 2. Selecciona ítem ({availableItems.length} disponibles) —
                                  </option>
                                  {availableItems.map(({ item, originalIndex }) => (
                                    <option key={`item-opt-${originalIndex}-${item.nombre}`} value={originalIndex}>
                                      {item.nombre}
                                    </option>
                                  ))}
                                </select>
                              </div>
                            </td>
                            {/* Presupuesto Cant/Val */}
                            <td className="p-2 text-right font-mono">{fmtQty(itmPresCant)}</td>
                            <td className="p-2 text-right font-mono">{fmtMoney(itmPresVal)}</td>

                            {/* Proyección Cant/Val */}
                            <td className="p-2 text-right font-mono">{fmtQty(itmProyCant)}</td>
                            <td className="p-2 text-right font-mono text-blue-200">{fmtMoney(itmProyVal)}</td>

                            {/* Asegurado Cant/Val (Requirement 4) */}
                            <td className="p-2 text-right font-mono text-blue-200">{fmtQty(itmAsegCant)}</td>
                            <td className="p-2 text-right font-mono text-blue-200">{fmtMoney(itmAsegVal)}</td>

                            {/* Saldo Cant/Val */}
                            <td className="p-2 text-right font-mono text-slate-300">{fmtQty(itmSaldoCant)}</td>
                            <td className="p-2 text-right font-mono text-slate-300">{fmtMoney(itmSaldoVal)}</td>

                            {/* Solicitado Cant/Val */}
                            <td className="p-2 text-right font-mono text-emerald-300 font-bold">{fmtQty(itmSolCant)}</td>
                            <td className="p-2 text-right font-mono text-emerald-300 font-bold">{fmtMoney(itmSolVal)}</td>

                            {/* Proy. Final Cant/Val */}
                            <td className="p-2 text-right font-mono text-white">{fmtQty(itmFinCant)}</td>
                            <td className="p-2 text-right font-mono text-white">{fmtMoney(itmFinVal)}</td>

                            {/* Diferencias Cant/Val */}
                            <td className={`p-2 text-right font-mono font-bold ${
                              itmDiffVal < -0.01 ? 'text-red-400' : itmDiffVal > 0.01 ? 'text-emerald-300' : 'text-slate-300'
                            }`}>
                              {fmtQty(itmDiffCant)}
                            </td>
                            <td className={`p-2 text-right font-mono font-bold ${
                              itmDiffVal < -0.01 ? 'text-red-400' : itmDiffVal > 0.01 ? 'text-emerald-300' : 'text-slate-300'
                            }`}>
                              {itmDiffVal > 0.01 ? `+${fmtMoney(itmDiffVal)}` : fmtMoney(itmDiffVal)}
                            </td>

                            <td className="p-2 text-[10px] text-blue-200 font-semibold text-center">
                              Subtotal ítem
                            </td>

                            <td className="p-2 text-center">
                              <button
                                type="button"
                                onClick={() => removeItemBlock(pkg.id, ib.id)}
                                className="text-white hover:text-red-200 transition-colors p-1"
                                title="Eliminar ítem"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </td>
                          </tr>

                          {/* Insumos of this item */}
                          {ib.insumos.map((row, rIdx) => {
                            const isNoPresupuestado = Boolean(row.manual || row.solicitadoInclusion);
                            const effPresCant = isNoPresupuestado ? 0 : row.presCant;
                            const effPresVal = isNoPresupuestado ? 0 : row.presVal;
                            const effProyCant = isNoPresupuestado ? 0 : row.proyCant;
                            const effProyVal = isNoPresupuestado ? 0 : row.proyVal;
                            const unitMayor = isNoPresupuestado ? (Number(row.unitario) || 0) : getUnitarioMayor(row);
                            const isProyCero = isNoPresupuestado || (Number(effProyVal) || 0) <= 0 || (Number(effProyCant) || 0) <= 0;
                            const mayorCant = isProyCero ? 0 : Math.max(effPresCant, effProyCant);
                            const mayorVal = isProyCero
                              ? 0
                              : Math.max(effPresVal, effProyVal) > 0
                              ? Math.max(effPresVal, effProyVal)
                              : (mayorCant * unitMayor);
                            const saldoC = isProyCero ? 0 : Math.max(0, mayorCant - (row.aseguradoCant || 0));
                            const saldoV = saldoC * unitMayor;
                            const solV = (row.solCant || 0) * unitMayor;

                            // 1. Proyección Final SIEMPRE es ASEGURADO + SOLICITADO
                            const finC = (row.aseguradoCant || 0) + (row.solCant || 0);
                            const finV = finC * unitMayor;

                            // 2. Diferencia bruta = mayor valor entre presupuesto y proyectado inicial - proyección final
                            const diffC_bruta = mayorCant - finC;
                            const diffV_bruta = mayorVal - finV;

                            const isOvercost = diffV_bruta < -0.01;
                            const isSaving = diffV_bruta > 0.01;

                            let diffC: number;
                            let diffV: number;

                            if (isOvercost) {
                              diffC = diffC_bruta;
                              diffV = diffV_bruta;
                            } else if (isSaving) {
                              if (row.darDeBaja === true) {
                                diffC = diffC_bruta;
                                diffV = diffV_bruta;
                              } else if (row.darDeBaja === false) {
                                diffC = 0;
                                diffV = 0;
                              } else {
                                diffC = diffC_bruta;
                                diffV = diffV_bruta;
                              }
                            } else {
                              diffC = 0;
                              diffV = 0;
                            }

                            // Requirement 2: Exclude already chosen insumos from this row's dropdown!
                            const otherChosenNames = new Set(
                              ib.insumos
                                .filter(other => other.id !== row.id && !other.manual && other.nombre)
                                .map(other => other.nombre)
                            );

                            const availableInsumosForThisRow = (selectedItem?.insumos || [])
                              .map((ins, originalIdx) => ({ ins, originalIdx }))
                              .filter(({ ins }) => ins.nombre === row.nombre || !otherChosenNames.has(ins.nombre));

                            return (
                              <tr
                                key={row.id}
                                className={`border-b border-slate-200 hover:bg-slate-50/90 transition-colors ${
                                  isOvercost ? 'bg-red-50/40' : isSaving ? 'bg-amber-50/30' : ''
                                }`}
                              >
                                {/* Insumo description with duplicate-filtered dropdown (Requirement 2 & 4: widened and readable) */}
                                <td className="p-2.5 border-r border-slate-200 w-[460px] min-w-[420px]">
                                  {row.manual ? (
                                    <div className="space-y-1.5">
                                      <div className="flex items-center gap-1.5">
                                        <span className="px-1.5 py-0.5 rounded text-[10px] font-extrabold shrink-0 bg-amber-100 text-amber-900 border border-amber-300">
                                          No Presupuestado
                                        </span>
                                        <input
                                          type="text"
                                          value={row.nombre}
                                          placeholder="Nombre del insumo no presupuestado..."
                                          onChange={e => handleRowChange(pkg.id, ib.id, row.id, 'nombre', e.target.value)}
                                          className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg text-xs font-bold text-slate-800 focus:ring-2 focus:ring-blue-600 focus:outline-none"
                                        />
                                        <button
                                          type="button"
                                          onClick={() => removeInsumoRow(pkg.id, ib.id, row.id)}
                                          className="px-2 py-1 bg-red-50 hover:bg-red-100 text-red-700 hover:text-red-800 border border-red-200 rounded-md text-[10.5px] font-bold flex items-center gap-1 transition-all cursor-pointer shrink-0 shadow-2xs"
                                          title="Eliminar este insumo no presupuestado de la proyección"
                                        >
                                          <Trash2 className="w-3.5 h-3.5 text-red-600" />
                                          <span>Eliminar</span>
                                        </button>
                                      </div>
                                      <div className="flex items-center justify-between gap-2 text-[10.5px]">
                                        <div className="flex items-center gap-1.5">
                                          <span className="font-bold text-slate-600">Vr. Unitario ($):</span>
                                          <input
                                            type="number"
                                            step="any"
                                            value={row.unitario || ''}
                                            onChange={e => handleRowChange(pkg.id, ib.id, row.id, 'unitario', e.target.value)}
                                            placeholder="0"
                                            className="w-28 px-2 py-0.5 bg-white border border-slate-300 rounded font-mono font-bold text-slate-900 text-[11px]"
                                          />
                                        </div>
                                        {row.justificacionInclusion && (
                                          <span className="text-[10px] text-amber-900 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded truncate max-w-[220px]" title={row.justificacionInclusion}>
                                            <strong>Motivo:</strong> {row.justificacionInclusion}
                                          </span>
                                        )}
                                      </div>
                                    </div>
                                  ) : (
                                    <div className="space-y-1">
                                      <div className="flex items-center gap-1.5">
                                        <span className="text-[10px] font-mono text-slate-400 shrink-0 font-bold">
                                          {rIdx + 1}.
                                        </span>
                                        <select
                                          value={
                                            selectedItem?.insumos.findIndex(ins => ins.nombre === row.nombre) ?? ''
                                          }
                                          onChange={e => handleInsumoSelect(pkg.id, ib.id, row.id, e.target.value)}
                                          title={row.nombre || 'Seleccionar insumo dependiente'}
                                          className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg text-xs font-medium text-slate-800 focus:ring-2 focus:ring-blue-600 focus:outline-none cursor-pointer"
                                        >
                                          <option value="">— Seleccionar insumo dependiente —</option>
                                          {availableInsumosForThisRow.map(({ ins, originalIdx }) => (
                                            <option key={ins.nombre} value={originalIdx} title={ins.nombre}>
                                              {ins.nombre}
                                            </option>
                                          ))}
                                        </select>
                                      </div>
                                      {row.nombre && (
                                        <div
                                          className="text-[11px] text-slate-700 font-medium px-1 leading-snug line-clamp-2"
                                          title={row.nombre}
                                        >
                                          {row.nombre}
                                        </div>
                                      )}
                                    </div>
                                  )}
                                </td>

                                {/* Tipo */}
                                <td className="p-1 border-r border-slate-200 text-center font-mono text-[10px] text-slate-600">
                                  {row.tipo || '—'}
                                </td>

                                {/* Código */}
                                <td className="p-1 border-r border-slate-200 text-center font-mono text-[10px] text-slate-600">
                                  {row.codigo || '—'}
                                </td>

                                {/* UM */}
                                <td className="p-1 border-r border-slate-200 text-center font-mono text-[10px] text-slate-600">
                                  {row.manual ? (
                                    <input
                                      type="text"
                                      value={row.um}
                                      onChange={e => handleRowChange(pkg.id, ib.id, row.id, 'um', e.target.value)}
                                      className="w-10 text-center px-1 py-0.5 border rounded text-[10px]"
                                    />
                                  ) : (
                                    row.um || '—'
                                  )}
                                </td>

                                {/* Presupuesto Cant/Val (Siempre 0 para insumos no presupuestados) */}
                                <td className="p-1.5 border-r border-slate-200 text-right font-mono text-slate-600">
                                  {fmtQty(effPresCant)}
                                </td>
                                <td className="p-1.5 border-r border-slate-200 text-right font-mono text-slate-700">
                                  {fmtMoney(effPresVal)}
                                </td>

                                {/* Proyección Cant/Val (Siempre 0 para insumos no presupuestados) */}
                                <td className="p-1.5 border-r border-slate-200 text-right font-mono text-slate-600">
                                  {fmtQty(effProyCant)}
                                </td>
                                <td className="p-1.5 border-r border-slate-200 text-right font-mono text-blue-900 font-semibold">
                                  {fmtMoney(effProyVal)}
                                </td>

                                {/* Asegurado Cant/Val (Importado del presupuesto - No editable) */}
                                <td className="p-1.5 border-r border-slate-200 bg-blue-50/40 text-right font-mono text-blue-950 font-bold" title="Cantidad asegurada (importada del presupuesto, dato contractual no editable)">
                                  {fmtQty(row.aseguradoCant || 0)}
                                </td>
                                <td className="p-1.5 border-r border-slate-200 text-right font-mono text-blue-900 font-bold bg-blue-50/30" title="Valor asegurado (importado del presupuesto, dato contractual no editable)">
                                  {fmtMoney(row.aseguradoVal || 0)}
                                </td>

                                {/* Saldo por Contratar Cant/Val */}
                                <td className="p-1.5 border-r border-slate-200 text-right font-mono text-slate-600">
                                  {fmtQty(saldoC)}
                                </td>
                                <td className="p-1.5 border-r border-slate-200 text-right font-mono text-slate-700">
                                  {fmtMoney(saldoV)}
                                </td>

                                {/* Solicitado Cant/Val */}
                                <td className="p-1 border-r border-slate-200 bg-emerald-50/50 text-right">
                                  {flowStatus === 'draft' ? (
                                    <input
                                      type="number"
                                      step="any"
                                      value={row.solCant || ''}
                                      onChange={e => handleRowChange(pkg.id, ib.id, row.id, 'solCant', e.target.value)}
                                      placeholder="0"
                                      className="w-16 px-1.5 py-1 text-right bg-white border border-emerald-400 rounded text-xs font-bold text-emerald-950 font-mono focus:ring-1 focus:ring-emerald-600 focus:outline-none [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                                    />
                                  ) : (
                                    <span className="font-mono text-xs font-bold text-emerald-950 px-1.5 py-1 block">
                                      {fmtQty(row.solCant || 0)}
                                    </span>
                                  )}
                                </td>
                                <td className="p-1.5 border-r border-slate-200 text-right font-mono text-emerald-900 font-bold bg-emerald-50/40">
                                  {fmtMoney(solV)}
                                </td>

                                {/* Proyección Final Cant/Val */}
                                <td className="p-1.5 border-r border-slate-200 text-right font-mono text-slate-800 font-semibold">
                                  {fmtQty(finC)}
                                </td>
                                <td className="p-1.5 border-r border-slate-200 text-right font-mono text-slate-800 font-semibold">
                                  {fmtMoney(finV)}
                                </td>

                                {/* Diferencias Cant/Val */}
                                <td className={`p-1.5 border-r border-slate-200 text-right font-mono font-bold ${
                                  diffC < -0.001 ? 'text-red-600' : diffC > 0.001 ? 'text-emerald-700' : 'text-slate-400'
                                }`}>
                                  {fmtQty(diffC)}
                                </td>
                                <td className={`p-1.5 border-r border-slate-200 text-right font-mono font-bold ${
                                  diffV < -0.01 ? 'text-red-600' : diffV > 0.01 ? 'text-emerald-700' : isSaving && row.darDeBaja === false ? 'text-slate-500' : 'text-slate-400'
                                }`}>
                                  <div>{diffV > 0.01 ? `+${fmtMoney(diffV)}` : fmtMoney(diffV)}</div>
                                  {isNoPresupuestado && (
                                    <span className="block text-[8.5px] font-sans font-extrabold text-red-700">
                                      Sobrecosto (Insumo Adicional)
                                    </span>
                                  )}
                                  {isSaving && row.darDeBaja === true && (
                                    <span className="block text-[8.5px] font-sans font-bold text-emerald-700">
                                      Baja autorizada
                                    </span>
                                  )}
                                  {isSaving && row.darDeBaja === false && (
                                    <span className="block text-[8.5px] font-sans font-normal text-slate-500">
                                      No dado de baja ($0.00)
                                    </span>
                                  )}
                                  {isSaving && row.darDeBaja === undefined && (
                                    <span className="block text-[8.5px] font-sans font-normal text-amber-700">
                                      Pendiente decisión Control
                                    </span>
                                  )}
                                </td>

                                {/* Soporte / Baja column */}
                                <td className="p-2 border-r border-slate-200 text-[11px] space-y-2">
                                  {/* Si es un insumo NO presupuestado: requiere aprobación del Coordinador de Control (Álvaro Verjel Ortiz) */}
                                  {isNoPresupuestado && (
                                    <div className="p-2 rounded-lg bg-amber-50 border border-amber-300 space-y-1.5">
                                      <div className="text-[10px] font-black text-amber-950 flex items-center justify-between">
                                        <span>Aprobación Coordinador Control:</span>
                                        <span className="text-[9px] font-mono text-amber-800">Álvaro Verjel</span>
                                      </div>
                                      <div className="grid grid-cols-2 gap-1">
                                        <button
                                          type="button"
                                          onClick={() => handleRowChange(pkg.id, ib.id, row.id, 'aprobadoInclusionControl', true)}
                                          className={`px-2 py-1 rounded text-[9.5px] font-bold transition-all cursor-pointer flex items-center justify-center gap-1 ${
                                            row.aprobadoInclusionControl === true
                                              ? 'bg-emerald-600 text-white shadow-2xs ring-1 ring-emerald-400'
                                              : 'bg-white text-slate-700 border border-slate-300 hover:bg-emerald-50 hover:text-emerald-800'
                                          }`}
                                          title="Coordinador de Control aprueba incluir este insumo adicional en el requerimiento"
                                        >
                                          <Check className="w-3 h-3 shrink-0" />
                                          Aprobar
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => handleRowChange(pkg.id, ib.id, row.id, 'aprobadoInclusionControl', false)}
                                          className={`px-2 py-1 rounded text-[9.5px] font-bold transition-all cursor-pointer flex items-center justify-center gap-1 ${
                                            row.aprobadoInclusionControl === false
                                              ? 'bg-red-600 text-white shadow-2xs ring-1 ring-red-400'
                                              : 'bg-white text-slate-700 border border-slate-300 hover:bg-red-50 hover:text-red-800'
                                          }`}
                                          title="Coordinador de Control rechaza incluir este insumo adicional en el requerimiento"
                                        >
                                          <X className="w-3 h-3 shrink-0" />
                                          Rechazar
                                        </button>
                                      </div>
                                      {row.aprobadoInclusionControl === true ? (
                                        <div className="text-[9.5px] font-bold text-emerald-800 bg-emerald-100/80 px-1.5 py-0.5 rounded">
                                          ✓ Aprobado por Control (Incluido en Req.)
                                        </div>
                                      ) : row.aprobadoInclusionControl === false ? (
                                        <div className="text-[9.5px] font-bold text-red-800 bg-red-100/80 px-1.5 py-0.5 rounded">
                                          ✕ Rechazado por Control (Excluido de Req.)
                                        </div>
                                      ) : (
                                        <div className="text-[9.5px] font-bold text-amber-800 bg-amber-100/80 px-1.5 py-0.5 rounded">
                                          ⏳ Pendiente aprobación Coordinador Control
                                        </div>
                                      )}
                                    </div>
                                  )}

                                  {isOvercost ? (
                                    <div className="space-y-1.5 p-1.5 bg-red-50/80 border border-red-200 rounded-lg">
                                      <div className="flex items-center gap-1 text-[10px] font-bold text-red-800">
                                        <AlertTriangle className="w-3.5 h-3.5 text-red-600 shrink-0" />
                                        <span>Sobrecosto: {fmtMoney(diffV)}</span>
                                      </div>
                                      <p className="text-[9.5px] text-red-700 leading-tight">
                                        Se activan los botones para adjuntar soportes obligatorios:
                                      </p>
                                      <div className="flex flex-col gap-1">
                                        <label className={`inline-flex items-center justify-between gap-1 px-2 py-1 rounded border text-[10px] font-semibold cursor-pointer transition-all shadow-xs ${
                                          row.memoriaAttached
                                            ? 'bg-emerald-50 text-emerald-700 border-emerald-400 font-bold'
                                            : 'bg-white text-slate-700 border-red-300 hover:bg-red-50 hover:border-red-400'
                                        }`}>
                                          <div className="flex items-center gap-1">
                                            <Paperclip className="w-3 h-3 text-red-500" />
                                            <span>{row.memoriaAttached ? 'Memoria de cálculo adjunta' : 'Adjuntar Memoria de cálculo'}</span>
                                          </div>
                                          {row.memoriaAttached ? <Check className="w-3 h-3 text-emerald-600" /> : <span className="text-[9px] text-red-600 font-bold">*Requerido</span>}
                                          <input
                                            type="file"
                                            className="hidden"
                                            onChange={e => handleFileUpload(pkg.id, ib.id, row.id, 'memoria', e.target.files?.[0])}
                                          />
                                        </label>

                                        <label className={`inline-flex items-center justify-between gap-1 px-2 py-1 rounded border text-[10px] font-semibold cursor-pointer transition-all shadow-xs ${
                                          row.justificacionAttached
                                            ? 'bg-emerald-50 text-emerald-700 border-emerald-400 font-bold'
                                            : 'bg-white text-slate-700 border-red-300 hover:bg-red-50 hover:border-red-400'
                                        }`}>
                                          <div className="flex items-center gap-1">
                                            <Paperclip className="w-3 h-3 text-red-500" />
                                            <span>{row.justificacionAttached ? 'Justificación técnica adjunta' : 'Adjuntar Justificación técnica'}</span>
                                          </div>
                                          {row.justificacionAttached ? <Check className="w-3 h-3 text-emerald-600" /> : <span className="text-[9px] text-red-600 font-bold">*Requerido</span>}
                                          <input
                                            type="file"
                                            className="hidden"
                                            onChange={e => handleFileUpload(pkg.id, ib.id, row.id, 'justificacion', e.target.files?.[0])}
                                          />
                                        </label>
                                      </div>
                                    </div>
                                  ) : isSaving ? (
                                    flowStatus === 'draft' ? (
                                      <div className="p-2 rounded-lg bg-emerald-50/70 border border-emerald-200 space-y-1">
                                        <div className="flex items-center gap-1 text-[10px] font-bold text-emerald-900">
                                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                                          <span>Saldo presupuestal: +{fmtMoney(diffV_bruta)}</span>
                                        </div>
                                        <p className="text-[9.5px] text-slate-600 leading-tight">
                                          {row.darDeBaja === true
                                            ? '✓ Baja pre-autorizada (+ ' + fmtMoney(diffV_bruta) + ')'
                                            : row.darDeBaja === false
                                            ? '✕ Conservado en presupuesto ($0.00 baja)'
                                            : 'Pendiente: Tras enviar la solicitud, el usuario de Control de Obra definirá si se da de baja este saldo.'}
                                        </p>
                                      </div>
                                    ) : flowStatus === 'sent' ? (
                                      <div className="p-2.5 rounded-xl bg-blue-50/90 border border-blue-200 space-y-2 shadow-xs">
                                        <div className="flex items-center justify-between text-[10.5px]">
                                          <span className="font-bold text-slate-800">Saldo presupuestal:</span>
                                          <span className="font-mono font-black text-emerald-700">+{fmtMoney(diffV_bruta)}</span>
                                        </div>
                                        <p className="text-[10px] font-bold text-[#1a3560] leading-tight">
                                          Decisión de Control: ¿Aprobar dar de baja del presupuesto?
                                        </p>
                                        <div className="grid grid-cols-2 gap-1.5 pt-0.5">
                                          <button
                                            type="button"
                                            onClick={() => handleRowChange(pkg.id, ib.id, row.id, 'darDeBaja', true)}
                                            className={`px-2 py-1.5 rounded-lg text-[10px] font-bold transition-all cursor-pointer flex items-center justify-center gap-1 text-center ${
                                              row.darDeBaja === true
                                                ? 'bg-emerald-600 text-white shadow-xs ring-2 ring-emerald-400'
                                                : 'bg-white text-slate-700 border border-slate-300 hover:bg-emerald-50 hover:text-emerald-800 hover:border-emerald-300'
                                            }`}
                                            title="Control aprueba dar de baja este ahorro del presupuesto"
                                          >
                                            <Check className="w-3 h-3 shrink-0" />
                                            Aprobar baja
                                          </button>
                                          <button
                                            type="button"
                                            onClick={() => handleRowChange(pkg.id, ib.id, row.id, 'darDeBaja', false)}
                                            className={`px-2 py-1.5 rounded-lg text-[10px] font-bold transition-all cursor-pointer flex items-center justify-center gap-1 text-center ${
                                              row.darDeBaja === false
                                                ? 'bg-slate-700 text-white shadow-xs ring-2 ring-slate-400'
                                                : 'bg-white text-slate-700 border border-slate-300 hover:bg-slate-100'
                                            }`}
                                            title="Control decide conservar los recursos en el presupuesto (No dar de baja)"
                                          >
                                            <X className="w-3 h-3 shrink-0" />
                                            Conservar ppt
                                          </button>
                                        </div>
                                        {row.darDeBaja === true && (
                                          <div className="text-[9.5px] font-bold text-emerald-800 bg-emerald-100/80 px-2 py-1 rounded flex items-center gap-1">
                                            <CheckCircle2 className="w-3 h-3 shrink-0 text-emerald-600" />
                                            <span>Aprobado por Control: Se da de baja (+{fmtMoney(diffV_bruta)})</span>
                                          </div>
                                        )}
                                        {row.darDeBaja === false && (
                                          <div className="text-[9.5px] font-bold text-slate-700 bg-slate-200/80 px-2 py-1 rounded flex items-center gap-1">
                                            <Info className="w-3 h-3 shrink-0 text-slate-500" />
                                            <span>Decisión Control: Conservado en presupuesto ($0.00 baja)</span>
                                          </div>
                                        )}
                                        {row.darDeBaja === undefined && (
                                          <div className="text-[9.5px] font-bold text-amber-800 bg-amber-100/90 px-2 py-1 rounded flex items-center gap-1 animate-pulse">
                                            <AlertCircle className="w-3 h-3 shrink-0 text-amber-700" />
                                            <span>* Control debe definir esta baja para autorizar</span>
                                          </div>
                                        )}
                                      </div>
                                    ) : (
                                      <div className="p-2 rounded-lg bg-slate-50 border border-slate-200 space-y-1">
                                        <div className="flex items-center justify-between text-[10px]">
                                          <span className="font-semibold text-slate-600">Saldo presupuestal:</span>
                                          <span className="font-mono font-bold text-slate-800">+{fmtMoney(diffV_bruta)}</span>
                                        </div>
                                        {row.darDeBaja === true ? (
                                          <div className="text-[9.5px] font-bold text-emerald-800 bg-emerald-100/70 px-2 py-0.5 rounded flex items-center gap-1">
                                            <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                                            <span>Baja autorizada por Control (+{fmtMoney(diffV_bruta)})</span>
                                          </div>
                                        ) : (
                                          <div className="text-[9.5px] font-bold text-slate-700 bg-slate-200/70 px-2 py-0.5 rounded flex items-center gap-1">
                                            <Info className="w-3 h-3 text-slate-500" />
                                            <span>Conservado en presupuesto ($0.00 baja)</span>
                                          </div>
                                        )}
                                      </div>
                                    )
                                  ) : (
                                    <span className="text-slate-400 text-[10px] italic">
                                      Sin diferencia ($0.00)
                                    </span>
                                  )}
                                </td>

                                {/* Remove row action */}
                                <td className="p-1 text-center">
                                  {(flowStatus === 'draft' || row.manual || row.solicitadoInclusion) ? (
                                    <button
                                      type="button"
                                      onClick={() => removeInsumoRow(pkg.id, ib.id, row.id)}
                                      className="p-1 text-slate-400 hover:text-red-600 rounded transition-colors cursor-pointer"
                                      title="Eliminar insumo de la lista"
                                    >
                                      <Trash2 className="w-3.5 h-3.5 text-red-500 hover:text-red-700" />
                                    </button>
                                  ) : (
                                    <span className="p-1 text-slate-300 block" title="Bloqueado: La solicitud ya fue enviada">
                                      <Lock className="w-3.5 h-3.5 mx-auto" />
                                    </span>
                                  )}
                                </td>
                              </tr>
                            );
                          })}

                          {/* Control row to add insumos to item */}
                          <tr className="bg-slate-50/70 border-b border-slate-200">
                            <td colSpan={20} className="p-2.5">
                              <div className="flex flex-wrap items-center gap-2.5">
                                <button
                                  type="button"
                                  onClick={() => addInsumoRow(pkg.id, ib.id, false)}
                                  disabled={ib.itemIndex === '' || allInsumosAdded}
                                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all border ${
                                    ib.itemIndex === '' || allInsumosAdded
                                      ? 'bg-slate-100 text-slate-400 border-slate-200 cursor-not-allowed'
                                      : 'bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border-emerald-300 cursor-pointer shadow-2xs'
                                  }`}
                                >
                                  <Plus className="w-3.5 h-3.5" />
                                  Agregar insumo del ítem
                                </button>

                                <button
                                  type="button"
                                  onClick={() => handleOpenMaestroModal(pkg.id, ib.id)}
                                  disabled={ib.itemIndex === ''}
                                  className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all border shadow-2xs cursor-pointer ${
                                    ib.itemIndex === ''
                                      ? 'bg-slate-100 text-slate-400 border-slate-200 cursor-not-allowed'
                                      : 'bg-gradient-to-r from-blue-900 to-[#1a3560] hover:from-blue-950 hover:to-blue-900 text-white border-blue-950 active:scale-95'
                                  }`}
                                  title="Consultar Catálogo/Informe de Insumos o importar archivo Excel para solicitar inclusión"
                                >
                                  <Search className="w-3.5 h-3.5 text-amber-300" />
                                  <span>Consultar Informe / Insumo no presupuestado</span>
                                  <span className="bg-amber-400 text-slate-950 text-[10px] font-black px-1.5 py-0.2 rounded-md">
                                    Catálogo
                                  </span>
                                </button>

                                <button
                                  type="button"
                                  onClick={() => addInsumoRow(pkg.id, ib.id, true)}
                                  disabled={ib.itemIndex === ''}
                                  className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-bold transition-all border ${
                                    ib.itemIndex === ''
                                      ? 'bg-slate-100 text-slate-400 border-slate-200 cursor-not-allowed'
                                      : 'bg-slate-100 hover:bg-slate-200 text-slate-700 border-slate-300 cursor-pointer shadow-2xs'
                                  }`}
                                  title="Agregar fila en blanco manual rápida"
                                >
                                  <Plus className="w-3.5 h-3.5" />
                                  + Fila manual libre
                                </button>

                                {ib.itemIndex === '' ? (
                                  <span className="text-[11px] text-amber-700 bg-amber-50 border border-amber-200 px-2 py-1 rounded flex items-center gap-1">
                                    <Lock className="w-3 h-3" />
                                    Selecciona primero un ítem para activar el listado de insumos.
                                  </span>
                                ) : allInsumosAdded ? (
                                  <span className="text-[11px] text-slate-500 bg-slate-100 border border-slate-200 px-2.5 py-1 rounded flex items-center gap-1 font-semibold">
                                    <FileCheck2 className="w-3 h-3 text-emerald-600" />
                                    Todos los insumos del ítem han sido agregados ({allChosenNamesInBlock.size}/{totalAvailableInsumos})
                                  </span>
                                ) : (
                                  <span className="text-[11px] text-slate-500">
                                    Insumos agregados: <strong className="text-slate-700">{allChosenNamesInBlock.size}</strong> de {totalAvailableInsumos}
                                  </span>
                                )}
                              </div>
                            </td>
                          </tr>
                        </React.Fragment>
                      );
                    })}
                  </tbody>

                  {/* Requirement 3 & 5: Package grand summary table footer */}
                  {pkg.itemBlocks.length > 0 && (
                    <tfoot>
                      <tr className="bg-slate-900 text-white font-black text-xs border-t-2 border-slate-700">
                        <td colSpan={4} className="p-3 text-left uppercase tracking-wider">
                          TOTAL CONSOLIDADO PAQUETE {pIndex + 1}
                        </td>
                        <td className="p-3 text-right font-mono">—</td>
                        <td className="p-3 text-right font-mono">{fmtMoney(capPresVal)}</td>
                        <td className="p-3 text-right font-mono">—</td>
                        <td className="p-3 text-right font-mono text-blue-200">{fmtMoney(capProyVal)}</td>
                        <td className="p-3 text-right font-mono text-blue-200">{fmtQty(capAsegCant)}</td>
                        <td className="p-3 text-right font-mono text-blue-200">{fmtMoney(capAsegVal)}</td>
                        <td className="p-3 text-right font-mono text-slate-300">{fmtQty(capSaldoCant)}</td>
                        <td className="p-3 text-right font-mono text-slate-300">{fmtMoney(capSaldoVal)}</td>
                        <td className="p-3 text-right font-mono text-emerald-300 font-bold">{fmtQty(capSolCant)}</td>
                        <td className="p-3 text-right font-mono text-emerald-300 font-bold">{fmtMoney(capSolVal)}</td>
                        <td className="p-3 text-right font-mono text-white">{fmtQty(capFinCant)}</td>
                        <td className="p-3 text-right font-mono text-white">{fmtMoney(capFinVal)}</td>
                        <td className={`p-3 text-right font-mono font-bold ${
                          capDiffVal < -0.01 ? 'text-red-400' : capDiffVal > 0.01 ? 'text-emerald-300' : 'text-slate-300'
                        }`}>
                          {fmtQty(capDiffCant)}
                        </td>
                        <td className={`p-3 text-right font-mono font-bold ${
                          capDiffVal < -0.01 ? 'text-red-400' : capDiffVal > 0.01 ? 'text-emerald-300' : 'text-slate-300'
                        }`}>
                          {capDiffVal > 0.01 ? `+${fmtMoney(capDiffVal)}` : fmtMoney(capDiffVal)}
                        </td>
                        <td colSpan={2} className="p-3 text-center text-[10px] text-slate-400 font-normal">
                          Balance final
                        </td>
                      </tr>
                    </tfoot>
                  )}
                </table>
              </div>

              {/* Add item button (Requirement 2: only active when chapter is chosen) */}
              <div className="flex items-center gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => addItemBlock(pkg.id)}
                  disabled={!isCapSelected}
                  className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold transition-all border ${
                    !isCapSelected
                      ? 'bg-slate-100 text-slate-400 border-slate-200 cursor-not-allowed opacity-70'
                      : 'bg-[#1a3560] hover:bg-[#0f2340] text-white border-transparent cursor-pointer active:scale-95 shadow-xs'
                  }`}
                >
                  <Plus className="w-4 h-4" />
                  Agregar bloque de ítem
                </button>

                {!isCapSelected && (
                  <span className="text-[11px] text-amber-700 bg-amber-50 border border-amber-200 px-2.5 py-1 rounded-lg flex items-center gap-1">
                    <Lock className="w-3 h-3" />
                    Selecciona primero el capítulo para activar el botón de ítems.
                  </span>
                )}
              </div>
            </div>
          );
        }))}

        {paquetes.length > 0 && (
          <button
            type="button"
            onClick={addPaquete}
            className="inline-flex items-center gap-2 px-5 py-2.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-300 rounded-xl text-xs font-bold transition-all shadow-xs cursor-pointer active:scale-95"
          >
            <Plus className="w-4 h-4" />
            Agregar nuevo paquete
          </button>
        )}
      </div>

      {/* Requirement 5: Totales de la Línea de Resumen Ejecutivo (concentrado en el requerimiento) */}
      <div className="bg-[#0f2340] rounded-2xl p-5 text-white shadow-md space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-blue-900/60">
          <div className="flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 animate-pulse"></span>
            <h3 className="text-sm font-black uppercase tracking-wider text-blue-100">
              Línea de Resumen Ejecutivo de Requerimiento
            </h3>
          </div>
          <span className="text-xs text-blue-300">
            {paquetes.length} paquete(s) · {uniqueChapters.size} capítulo(s) · {totalItemsCount} ítem(s) · {totalInsumosCount} insumo(s)
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-7 gap-2.5">
          <div className="bg-[#1a3560]/70 p-3 rounded-xl border border-blue-800/60 min-w-0 overflow-hidden flex flex-col justify-between">
            <span className="text-[10.5px] text-blue-300 font-bold uppercase tracking-wider truncate block" title="Presupuesto en Paquetes">
              Presupuesto
            </span>
            <div className="text-sm xl:text-xs 2xl:text-sm font-black text-white my-1 font-mono tracking-tight truncate block" title={fmtMoney(granPres)}>
              {fmtMoney(granPres)}
            </div>
            <span className="text-[9.5px] text-blue-300/80 truncate block">Insumos del paquete</span>
          </div>

          <div className="bg-[#1a3560]/70 p-3 rounded-xl border border-blue-800/60 min-w-0 overflow-hidden flex flex-col justify-between">
            <span className="text-[10.5px] text-blue-300 font-bold uppercase tracking-wider truncate block" title="Proyección Base">
              Proyección Base
            </span>
            <div className="text-sm xl:text-xs 2xl:text-sm font-black text-blue-200 my-1 font-mono tracking-tight truncate block" title={fmtMoney(granProy)}>
              {fmtMoney(granProy)}
            </div>
            <span className="text-[9.5px] text-blue-300/80 truncate block">Proyección vigente</span>
          </div>

          <div className="bg-blue-950/90 p-3 rounded-xl border border-blue-700 min-w-0 overflow-hidden flex flex-col justify-between">
            <span className="text-[10.5px] text-blue-300 font-bold uppercase tracking-wider truncate block" title="Asegurado (BD)">
              Asegurado (BD)
            </span>
            <div className="text-sm xl:text-xs 2xl:text-sm font-black text-blue-300 my-1 font-mono tracking-tight truncate block" title={fmtMoney(granAseg)}>
              {fmtMoney(granAseg)}
            </div>
            <span className="text-[9.5px] text-blue-400 truncate block">Importado (no editable)</span>
          </div>

          <div className="bg-[#1a3560]/70 p-3 rounded-xl border border-blue-800/60 min-w-0 overflow-hidden flex flex-col justify-between">
            <span className="text-[10.5px] text-slate-300 font-bold uppercase tracking-wider truncate block" title="Saldo x Contratar">
              Saldo x Contratar
            </span>
            <div className="text-sm xl:text-xs 2xl:text-sm font-black text-slate-200 my-1 font-mono tracking-tight truncate block" title={fmtMoney(granSaldo)}>
              {fmtMoney(granSaldo)}
            </div>
            <span className="text-[9.5px] text-slate-400 truncate block">Base - Asegurado</span>
          </div>

          <div className="bg-emerald-950/80 p-3 rounded-xl border border-emerald-700/80 min-w-0 overflow-hidden flex flex-col justify-between">
            <span className="text-[10.5px] text-emerald-300 font-bold uppercase tracking-wider truncate block" title="Total Solicitado">
              Total Solicitado
            </span>
            <div className="text-sm xl:text-xs 2xl:text-sm font-black text-emerald-400 my-1 font-mono tracking-tight truncate block" title={fmtMoney(granSol)}>
              {fmtMoney(granSol)}
            </div>
            <span className="text-[9.5px] text-emerald-300/80 truncate block">Requerido en paquete</span>
          </div>

          <div className="bg-[#1a3560]/70 p-3 rounded-xl border border-blue-800/60 min-w-0 overflow-hidden flex flex-col justify-between">
            <span className="text-[10.5px] text-blue-200 font-bold uppercase tracking-wider truncate block" title="Proyección Final">
              Proyección Final
            </span>
            <div className="text-sm xl:text-xs 2xl:text-sm font-black text-white my-1 font-mono tracking-tight truncate block" title={fmtMoney(granFin)}>
              {fmtMoney(granFin)}
            </div>
            <span className="text-[9.5px] text-blue-300/80 truncate block">
              Asegurado + Solicitado
            </span>
          </div>

          <div className={`p-3 rounded-xl border min-w-0 overflow-hidden flex flex-col justify-between ${
            granDiff < -0.01
              ? 'bg-red-950/80 border-red-700 text-red-200'
              : granDiff > 0.01
              ? 'bg-emerald-950/80 border-emerald-700 text-emerald-200'
              : 'bg-slate-800/70 border-slate-700 text-slate-200'
          }`}>
            <span className="text-[10.5px] font-bold uppercase tracking-wider truncate block" title="Diferencia Neta">
              Diferencia Neta
            </span>
            <div className="text-sm xl:text-xs 2xl:text-sm font-black my-1 font-mono tracking-tight truncate block" title={fmtMoney(granDiff)}>
              {granDiff > 0.01 ? `+${fmtMoney(granDiff)}` : fmtMoney(granDiff)}
            </div>
            <span className="text-[9.5px] truncate block">
              {granDiff < -0.01
                ? 'Sobrecosto total'
                : granAhorroDadoDeBaja > 0.01
                ? `Bajas autorizadas: +${fmtMoney(granAhorroDadoDeBaja)}`
                : granAhorroRetenido > 0.01
                ? `Retenido en ppt: ${fmtMoney(granAhorroRetenido)}`
                : granDiff > 0.01
                ? 'Ahorro / saldo disp.'
                : 'Equilibrado ($0.00)'}
            </span>
          </div>
        </div>
      </div>

      {/* Flow Action Buttons */}
      <div className="flex flex-wrap items-center gap-4 pt-3 border-t border-slate-200">
        {flowStatus === 'draft' && (
          <button
            type="button"
            onClick={handleSend}
            className="inline-flex items-center gap-2 px-6 py-3.5 rounded-xl text-xs font-bold bg-[#1a3560] hover:bg-[#0f2340] text-white active:scale-95 transition-all shadow-md cursor-pointer"
          >
            <Send className="w-4 h-4" />
            Enviar Solicitud a Control de Obra
          </button>
        )}

        {flowStatus === 'sent' && (
          <div className="flex flex-wrap items-center gap-3 w-full sm:w-auto">
            <button
              type="button"
              onClick={handleApprove}
              className={`inline-flex items-center gap-2 px-6 py-3.5 rounded-xl text-xs font-bold transition-all shadow-md cursor-pointer ${
                insumosAhorroPendientes === 0
                  ? 'bg-emerald-600 hover:bg-emerald-700 text-white active:scale-95 shadow-emerald-600/20'
                  : 'bg-emerald-800 text-emerald-100 hover:bg-emerald-700'
              }`}
              title={insumosAhorroPendientes > 0 ? `Quedan ${insumosAhorroPendientes} insumo(s) pendientes de definir baja` : 'Autorizar por completo el formulario'}
            >
              <ShieldCheck className="w-4 h-4" />
              Autorizar por completo el formulario (Control)
              {insumosAhorroPendientes > 0 && (
                <span className="ml-1.5 px-2 py-0.5 rounded-full text-[10px] bg-amber-400 text-slate-950 font-extrabold">
                  {insumosAhorroPendientes} pendientes
                </span>
              )}
            </button>

            {onResetFlowToDraft && (
              <button
                type="button"
                onClick={onResetFlowToDraft}
                className="inline-flex items-center gap-1.5 px-4 py-3 rounded-xl text-xs font-bold bg-white border border-slate-300 text-slate-700 hover:bg-slate-50 transition-all cursor-pointer"
                title="Regresar la solicitud a estado de borrador para edición"
              >
                <RotateCcw className="w-3.5 h-3.5 text-slate-500" />
                Reabrir para edición (Borrador)
              </button>
            )}

            <span className="text-xs text-slate-500 italic ml-2">
              {insumosAhorroPendientes === 0
                ? '✓ Bajas definidas por Control. Listo para autorizar.'
                : `* Control debe definir la baja en los ${insumosAhorroPendientes} insumo(s) con saldo.`}
            </span>
          </div>
        )}

        {flowStatus === 'approved' && (
          <div className="flex flex-wrap items-center gap-3 w-full">
            <div className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-100 text-emerald-900 border border-emerald-300 font-bold text-xs">
              <CheckCircle2 className="w-4 h-4 text-emerald-700" />
              Formulario Autorizado por Completo por Control
            </div>

            {onSendRequest && (
              <button
                type="button"
                onClick={onSendRequest}
                className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl text-xs font-bold bg-white border border-slate-300 text-slate-700 hover:bg-slate-50 transition-all cursor-pointer"
                title="Reabrir el formulario para nueva revisión de Control"
              >
                <RotateCcw className="w-3.5 h-3.5 text-slate-500" />
                Reabrir revisión de Control
              </button>
            )}

            {onOpenExportables && (
              <button
                type="button"
                onClick={activeRequerimiento?.contratacionStatus === 'approved' ? onOpenExportables : undefined}
                disabled={activeRequerimiento?.contratacionStatus !== 'approved'}
                className={`inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs font-black transition-all shadow-md ${
                  activeRequerimiento?.contratacionStatus === 'approved'
                    ? 'bg-gradient-to-r from-blue-700 to-indigo-700 hover:from-blue-800 hover:to-indigo-800 text-white cursor-pointer active:scale-95 ring-2 ring-blue-400/30'
                    : 'bg-slate-100 border border-slate-200 text-slate-400 cursor-not-allowed opacity-60'
                }`}
                title={
                  activeRequerimiento?.contratacionStatus === 'approved'
                    ? 'Generar paquete de exportables para proponentes (Términos de Referencia PDF y Plantilla Excel)'
                    : 'Los exportables para el proponente solo quedan activos luego de que el usuario revisor apruebe el requerimiento en el Paso 3'
                }
              >
                <PackageCheck className={`w-4 h-4 ${activeRequerimiento?.contratacionStatus === 'approved' ? 'text-emerald-300' : 'text-slate-400'}`} />
                Exportables para Proponente
                <span className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase tracking-wide ${
                  activeRequerimiento?.contratacionStatus === 'approved' ? 'bg-white/20 text-white' : 'bg-slate-200 text-slate-500'
                }`}>
                  PDF + Excel
                </span>
                {activeRequerimiento?.contratacionStatus !== 'approved' && (
                  <Lock className="w-3.5 h-3.5 ml-1 text-slate-400" />
                )}
              </button>
            )}
          </div>
        )}
      </div>

      {/* Modal de Catálogo / Informe Maestro de Insumos */}
      <InsumoMaestroModal
        isOpen={isMaestroModalOpen}
        onClose={() => setIsMaestroModalOpen(false)}
        targetItemNombre={activeTargetBlock?.itemNombre || ''}
        budget={budget}
        onSelectInsumo={handleSelectMaestroInsumo}
      />
    </div>
  );
};
