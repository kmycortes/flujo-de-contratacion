import React from 'react';
import { ObraSeleccionada, Budget, BudgetObraSummary, FlowStatus, AppView } from '../types';
import { ObraSelector } from './ObraSelector';
import { CuadroPresupuestosFrentes } from './CuadroPresupuestosFrentes';
import { fmtMoney } from '../utils/excelParser';
import { normalizeObraKey } from '../utils/budgetStorage';
import {
  FileSpreadsheet,
  CheckCircle2,
  AlertTriangle,
  UploadCloud,
  Building2,
  ArrowRight
} from 'lucide-react';

interface Props {
  obra: ObraSeleccionada | null;
  onSaveObra: (obra: ObraSeleccionada) => void;
  budget: Budget | null;
  budgetSummaries: Record<string, BudgetObraSummary>;
  onBudgetLoadedForObra: (budget: Budget, targetObra: ObraSeleccionada) => void | Promise<void>;
  onDeleteBudgetForObra: (obraCodigo: string) => void;
  flowStatus: FlowStatus;
  onNavigate: (view: AppView) => void;
}

export const PortadaView: React.FC<Props> = ({
  obra,
  onSaveObra,
  budget,
  budgetSummaries,
  onBudgetLoadedForObra,
  onDeleteBudgetForObra,
  onNavigate
}) => {
  const activeKey = normalizeObraKey(obra?.codigo);
  const activeSummary = activeKey ? budgetSummaries[activeKey] : undefined;
  const budgetLoaded = !!(budget && budget.capitulos.length > 0);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6 animate-fade-in">
      {/* Clean Page Title */}
      <div className="pb-4 border-b border-slate-200">
        <h2 className="text-xl font-black text-[#1a3560] tracking-tight">
          Selección de Obra / Proyecto y Presupuestos por Frente
        </h2>
        <p className="text-xs text-slate-500 mt-0.5">
          Selecciona el macroproyecto y frente activo del catálogo maestro oficial de AED Constructores. Cada frente mantiene su propio archivo de presupuesto de manera independiente.
        </p>
      </div>

      {/* Obra Configuration Card */}
      <ObraSelector
        obra={obra}
        onSaveObra={onSaveObra}
        budgetSummaries={budgetSummaries}
      />

      {/* Cuadro de Estado del Presupuesto de la Obra Activa */}
      <div
        className={`rounded-2xl border-2 p-5 shadow-xs transition-all ${
          !obra
            ? 'bg-slate-50 border-slate-200'
            : budgetLoaded
            ? 'bg-emerald-50/70 border-emerald-300'
            : 'bg-amber-50/80 border-amber-300'
        }`}
      >
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <div
              className={`p-2.5 rounded-xl shrink-0 ${
                !obra
                  ? 'bg-slate-200 text-slate-600'
                  : budgetLoaded
                  ? 'bg-emerald-100 text-emerald-700'
                  : 'bg-amber-100 text-amber-800'
              }`}
            >
              {!obra ? (
                <Building2 className="w-6 h-6" />
              ) : budgetLoaded ? (
                <CheckCircle2 className="w-6 h-6" />
              ) : (
                <AlertTriangle className="w-6 h-6" />
              )}
            </div>

            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[11px] font-black uppercase tracking-wider text-slate-500">
                  Estado de Presupuesto de la Obra Activa
                </span>
                {!obra ? (
                  <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black bg-slate-200 text-slate-700 uppercase">
                    Sin obra seleccionada
                  </span>
                ) : budgetLoaded ? (
                  <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black bg-emerald-600 text-white uppercase">
                    ✓ Presupuesto Asignado
                  </span>
                ) : (
                  <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black bg-amber-500 text-white uppercase">
                    ! Sin Presupuesto Asignado ($0)
                  </span>
                )}
              </div>

              {!obra ? (
                <p className="text-xs text-slate-600">
                  Elige un macroproyecto y frente arriba (o actívalo directamente en el cuadro inferior) para trabajar con su presupuesto.
                </p>
              ) : budgetLoaded ? (
                <div className="space-y-1">
                  <p className="text-sm font-black text-emerald-950">
                    {obra.nombreObra}{' '}
                    <span className="font-mono text-xs text-emerald-800">
                      ({obra.codigo} · {obra.etapa})
                    </span>
                  </p>
                  <p className="text-xs text-emerald-900">
                    Archivo asignado:{' '}
                    <strong>{budget.meta.fileName || activeSummary?.fileName || 'Presupuesto.xlsx'}</strong>
                    {' · '}
                    <strong>{budget.capitulos.length}</strong> capítulos ·{' '}
                    <strong>{budget.meta.insumoCount || activeSummary?.insumoCount || 0}</strong> insumos ·{' '}
                    Valor Presupuestado:{' '}
                    <strong className="font-mono">
                      {fmtMoney(
                        budget.meta.totalCapPres ||
                          activeSummary?.totalCapPres ||
                          budget.capitulos.reduce((acc, c) => acc + c.presVal, 0)
                      )}
                    </strong>
                  </p>
                </div>
              ) : (
                <div className="space-y-1">
                  <p className="text-sm font-black text-amber-950">
                    {obra.nombreObra}{' '}
                    <span className="font-mono text-xs text-amber-800">
                      ({obra.codigo} · {obra.etapa})
                    </span>
                  </p>
                  <p className="text-xs text-amber-900">
                    Valor presupuestado actual: <strong className="font-mono">{fmtMoney(0)}</strong>. Este frente aún no tiene archivo de presupuesto asignado (no hereda presupuestos de otros frentes).
                  </p>
                </div>
              )}
            </div>
          </div>

          {obra && (
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {budgetLoaded ? (
                <>
                  <button
                    type="button"
                    onClick={() => onNavigate('cargar')}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white hover:bg-emerald-100 text-emerald-900 border border-emerald-300 text-xs font-bold cursor-pointer transition-all"
                  >
                    <FileSpreadsheet className="w-4 h-4" />
                    Ver Detalle de Presupuesto
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigate('requerimiento')}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#1a3560] hover:bg-[#0f2340] text-white text-xs font-bold cursor-pointer transition-all shadow-xs"
                  >
                    Ir a 2. Solicitud
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={() => onNavigate('cargar')}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-black cursor-pointer transition-all shadow-sm"
                >
                  <UploadCloud className="w-4 h-4" />
                  Cargar Presupuesto para {obra.nombreObra}
                </button>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Cuadro Maestro Completo de TODOS los Frentes y sus Presupuestos Asignados */}
      <CuadroPresupuestosFrentes
        activeObra={obra}
        budgetSummaries={budgetSummaries}
        onSelectObra={onSaveObra}
        onBudgetLoadedForObra={onBudgetLoadedForObra}
        onDeleteBudgetForObra={onDeleteBudgetForObra}
      />
    </div>
  );
};
