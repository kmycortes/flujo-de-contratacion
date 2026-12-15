import React, { useMemo, useRef, useState } from 'react';
import { OBRAS_DATA } from '../data/obras';
import { Budget, BudgetObraSummary, ObraSeleccionada } from '../types';
import { fmtMoney, parseExcelBudget } from '../utils/excelParser';
import { normalizeObraKey } from '../utils/budgetStorage';
import {
  FileSpreadsheet,
  CheckCircle2,
  AlertTriangle,
  UploadCloud,
  Search,
  Trash2,
  Building2
} from 'lucide-react';

interface Props {
  activeObra: ObraSeleccionada | null;
  budgetSummaries: Record<string, BudgetObraSummary>;
  onSelectObra: (obra: ObraSeleccionada) => void;
  onBudgetLoadedForObra: (budget: Budget, targetObra: ObraSeleccionada) => void | Promise<void>;
  onDeleteBudgetForObra: (obraCodigo: string) => void;
}

interface FrenteRow {
  codigo: string;
  macroCodigo: string;
  macroLabel: string;
  nombre: string;
  etapa: string;
  summary: BudgetObraSummary | null;
  isActive: boolean;
}

export const CuadroPresupuestosFrentes: React.FC<Props> = ({
  activeObra,
  budgetSummaries,
  onSelectObra,
  onBudgetLoadedForObra,
  onDeleteBudgetForObra
}) => {
  const activeKey = normalizeObraKey(activeObra?.codigo);
  const [macroFilter, setMacroFilter] = useState<string>('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'ASSIGNED' | 'MISSING'>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [uploadingCode, setUploadingCode] = useState<string | null>(null);
  const [uploadFeedback, setUploadFeedback] = useState<{ type: 'ok' | 'err'; msg: string } | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const targetObraRef = useRef<ObraSeleccionada | null>(null);

  // Construir inventario completo de TODOS los frentes del catálogo maestro OBRAS_DATA
  const allFrentes = useMemo<FrenteRow[]>(() => {
    const rows: FrenteRow[] = [];
    const seen = new Set<string>();

    OBRAS_DATA.forEach(macro => {
      const macroLabel = `${macro.codigo} - ${macro.nombre}`;
      macro.items.forEach(item => {
        const key = normalizeObraKey(item.cod);
        seen.add(key);
        rows.push({
          codigo: item.cod,
          macroCodigo: macro.codigo,
          macroLabel,
          nombre: item.nombre,
          etapa: item.etapa,
          summary: budgetSummaries[key] || null,
          isActive: key === activeKey
        });
      });
    });

    // Incluir cualquier presupuesto guardado cuyo código no estuviera en OBRAS_DATA
    (Object.values(budgetSummaries) as BudgetObraSummary[]).forEach(s => {
      const key = normalizeObraKey(s.obraCodigo);
      if (!seen.has(key)) {
        rows.push({
          codigo: s.obraCodigo,
          macroCodigo: s.macro.split('-')[0]?.trim() || 'OTRO',
          macroLabel: s.macro || 'Otros',
          nombre: s.obraNombre,
          etapa: s.etapa || '',
          summary: s,
          isActive: key === activeKey
        });
      }
    });

    // Ordenar: 1) Obra activa, 2) Frentes con presupuesto asignado, 3) Resto por código
    rows.sort((a, b) => {
      if (a.isActive !== b.isActive) return a.isActive ? -1 : 1;
      const aHas = a.summary ? 1 : 0;
      const bHas = b.summary ? 1 : 0;
      if (aHas !== bHas) return bHas - aHas;
      return a.codigo.localeCompare(b.codigo);
    });

    return rows;
  }, [budgetSummaries, activeKey]);

  const stats = useMemo(() => {
    const total = allFrentes.length;
    const assigned = allFrentes.filter(r => r.summary !== null).length;
    const missing = total - assigned;
    const totalValue = allFrentes.reduce((acc, r) => acc + (r.summary?.totalCapPres || 0), 0);
    return { total, assigned, missing, totalValue };
  }, [allFrentes]);

  const filteredRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return allFrentes.filter(r => {
      if (macroFilter !== 'ALL' && r.macroCodigo !== macroFilter) return false;
      if (statusFilter === 'ASSIGNED' && !r.summary) return false;
      if (statusFilter === 'MISSING' && r.summary) return false;
      if (q) {
        const hay = `${r.codigo} ${r.nombre} ${r.macroLabel} ${r.etapa} ${r.summary?.fileName || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [allFrentes, macroFilter, statusFilter, searchQuery]);

  const triggerUploadForRow = (row: FrenteRow) => {
    targetObraRef.current = {
      macro: row.macroLabel,
      nombreObra: row.nombre,
      etapa: row.etapa,
      codigo: row.codigo
    };
    setUploadFeedback(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
      fileInputRef.current.click();
    }
  };

  const handleRowFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    const target = targetObraRef.current;
    e.target.value = '';
    if (!file || !target) return;

    setUploadingCode(target.codigo);
    setUploadFeedback(null);
    try {
      const parsed = await parseExcelBudget(file);
      await onBudgetLoadedForObra(parsed, target);
      setUploadFeedback({
        type: 'ok',
        msg: `Presupuesto "${file.name}" asignado únicamente a ${target.nombreObra} (${target.codigo}). Los presupuestos de los demás frentes permanecen intactos.`
      });
    } catch (err: unknown) {
      setUploadFeedback({
        type: 'err',
        msg: err instanceof Error ? err.message : 'Error al procesar el archivo Excel.'
      });
    } finally {
      setUploadingCode(null);
      targetObraRef.current = null;
    }
  };

  return (
    <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
      {/* Hidden input para cargar Excel directamente a cualquier fila sin afectar otros frentes */}
      <input
        ref={fileInputRef}
        type="file"
        accept=".xlsx,.xls,.csv"
        onChange={handleRowFileChange}
        className="hidden"
      />

      {/* Encabezado y KPIs */}
      <div className="px-5 py-4 border-b border-slate-200 bg-slate-50/80 space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-black uppercase tracking-wide text-[#1a3560] flex items-center gap-2">
              <FileSpreadsheet className="w-4 h-4 text-blue-600" />
              Cuadro de Frentes y Presupuestos Asignados
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Cada frente conserva su propio archivo de presupuesto de manera independiente. Los frentes sin archivo muestran <strong>$0</strong> y alerta <strong>Sin presupuesto asignado</strong>.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-100 text-emerald-900 border border-emerald-300 font-black">
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700" />
              {stats.assigned} Con Presupuesto
            </span>
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-100 text-amber-900 border border-amber-300 font-black">
              <AlertTriangle className="w-3.5 h-3.5 text-amber-700" />
              {stats.missing} Sin Presupuesto ($0)
            </span>
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-slate-100 text-slate-700 border border-slate-200 font-bold">
              <Building2 className="w-3.5 h-3.5" />
              Total: {stats.total} Frentes
            </span>
          </div>
        </div>

        {/* Barra de Filtros */}
        <div className="flex flex-wrap items-center gap-2.5 pt-1">
          <div className="relative flex-1 min-w-[210px]">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              placeholder="Buscar frente, código (ej: Isla Laguna, Kala 2, BE3-110)..."
              className="w-full pl-8 pr-3 py-1.5 bg-white border border-slate-300 rounded-lg text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>

          <select
            value={macroFilter}
            onChange={e => setMacroFilter(e.target.value)}
            className="px-3 py-1.5 bg-white border border-slate-300 rounded-lg text-xs font-semibold text-slate-800 cursor-pointer"
          >
            <option value="ALL">Todos los Macroproyectos</option>
            {OBRAS_DATA.map(m => (
              <option key={m.codigo} value={m.codigo}>
                {m.codigo} - {m.nombre}
              </option>
            ))}
          </select>

          <div className="inline-flex rounded-lg border border-slate-300 overflow-hidden bg-white text-[11px] font-bold">
            <button
              type="button"
              onClick={() => setStatusFilter('ALL')}
              className={`px-2.5 py-1.5 cursor-pointer ${
                statusFilter === 'ALL' ? 'bg-[#1a3560] text-white' : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              Todos ({stats.total})
            </button>
            <button
              type="button"
              onClick={() => setStatusFilter('ASSIGNED')}
              className={`px-2.5 py-1.5 border-l border-slate-200 cursor-pointer ${
                statusFilter === 'ASSIGNED' ? 'bg-emerald-600 text-white' : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              Con Ppto ({stats.assigned})
            </button>
            <button
              type="button"
              onClick={() => setStatusFilter('MISSING')}
              className={`px-2.5 py-1.5 border-l border-slate-200 cursor-pointer ${
                statusFilter === 'MISSING' ? 'bg-amber-600 text-white' : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              Sin Ppto ({stats.missing})
            </button>
          </div>
        </div>

        {uploadFeedback && (
          <div
            className={`p-3 rounded-xl border text-xs font-bold flex items-center justify-between gap-2 ${
              uploadFeedback.type === 'ok'
                ? 'bg-emerald-50 border-emerald-300 text-emerald-900'
                : 'bg-red-50 border-red-200 text-red-700'
            }`}
          >
            <span>{uploadFeedback.msg}</span>
            <button
              type="button"
              onClick={() => setUploadFeedback(null)}
              className="px-1.5 font-black cursor-pointer"
            >
              ✕
            </button>
          </div>
        )}
      </div>

      {/* Tabla de Frentes */}
      <div className="overflow-x-auto max-h-[460px]">
        <table className="w-full text-left text-xs border-collapse">
          <thead className="sticky top-0 z-10 bg-[#1a3560] text-white text-[10.5px] uppercase">
            <tr>
              <th className="py-2.5 px-3 font-bold whitespace-nowrap">Código</th>
              <th className="py-2.5 px-3 font-bold whitespace-nowrap">Macroproyecto</th>
              <th className="py-2.5 px-3 font-bold whitespace-nowrap">Frente / Obra</th>
              <th className="py-2.5 px-3 font-bold whitespace-nowrap">Archivo Presupuesto Asignado</th>
              <th className="py-2.5 px-3 font-bold text-center whitespace-nowrap">Cap. / Insumos</th>
              <th className="py-2.5 px-3 font-bold text-right whitespace-nowrap">Presupuesto Asignado</th>
              <th className="py-2.5 px-3 font-bold text-center whitespace-nowrap">Estado</th>
              <th className="py-2.5 px-3 font-bold text-right whitespace-nowrap">Acciones</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {filteredRows.length === 0 ? (
              <tr>
                <td colSpan={8} className="py-8 text-center text-slate-400">
                  No se encontraron frentes con el filtro seleccionado.
                </td>
              </tr>
            ) : (
              filteredRows.map(row => {
                const hasBudget = row.summary !== null;
                const isUploading = uploadingCode === row.codigo;
                return (
                  <tr
                    key={row.codigo}
                    className={
                      row.isActive
                        ? hasBudget
                          ? 'bg-emerald-50/70'
                          : 'bg-amber-50/70'
                        : hasBudget
                        ? 'bg-emerald-50/20 hover:bg-emerald-50/40'
                        : 'hover:bg-slate-50'
                    }
                  >
                    <td className="py-2.5 px-3 font-mono font-black text-[#1a3560] whitespace-nowrap">
                      {row.codigo}
                    </td>
                    <td className="py-2.5 px-3 text-slate-600 whitespace-nowrap">
                      {row.macroLabel}
                    </td>
                    <td className="py-2.5 px-3 whitespace-nowrap">
                      <div className="flex items-center gap-1.5">
                        <span className="font-bold text-slate-900">{row.nombre}</span>
                        {row.isActive && (
                          <span className="px-1.5 py-0.5 rounded bg-[#1a3560] text-amber-300 text-[9px] font-black uppercase">
                            ACTIVA
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="py-2.5 px-3 max-w-[230px] truncate">
                      {hasBudget ? (
                        <span className="font-semibold text-slate-800" title={row.summary!.fileName}>
                          📄 {row.summary!.fileName}
                        </span>
                      ) : (
                        <span className="text-amber-700 italic font-medium">
                          — Sin archivo asignado —
                        </span>
                      )}
                    </td>
                    <td className="py-2.5 px-3 text-center font-mono whitespace-nowrap">
                      {hasBudget ? (
                        <span className="font-semibold text-slate-800">
                          {row.summary!.capitulosCount} / {row.summary!.insumoCount}
                        </span>
                      ) : (
                        <span className="text-slate-400">0 / 0</span>
                      )}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono font-black whitespace-nowrap">
                      {hasBudget ? (
                        <span className="text-emerald-700">
                          {fmtMoney(row.summary!.totalCapPres)}
                        </span>
                      ) : (
                        <span className="text-amber-700">{fmtMoney(0)}</span>
                      )}
                    </td>
                    <td className="py-2.5 px-3 text-center whitespace-nowrap">
                      {hasBudget ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-black bg-emerald-100 text-emerald-800 border border-emerald-300">
                          <CheckCircle2 className="w-3 h-3" />
                          Asignado
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-black bg-amber-100 text-amber-900 border border-amber-300">
                          <AlertTriangle className="w-3 h-3" />
                          Sin presupuesto
                        </span>
                      )}
                    </td>
                    <td className="py-2.5 px-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        {!row.isActive && (
                          <button
                            type="button"
                            onClick={() =>
                              onSelectObra({
                                macro: row.macroLabel,
                                nombreObra: row.nombre,
                                etapa: row.etapa,
                                codigo: row.codigo
                              })
                            }
                            className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 text-[11px] font-bold cursor-pointer"
                            title={`Activar ${row.nombre} (${row.codigo})`}
                          >
                            Activar
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={isUploading}
                          onClick={() => triggerUploadForRow(row)}
                          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer ${
                            hasBudget
                              ? 'bg-blue-50 hover:bg-blue-100 text-[#1a3560] border border-blue-200'
                              : 'bg-[#1a3560] hover:bg-[#0f2340] text-white'
                          }`}
                          title={`Cargar Excel de presupuesto únicamente para ${row.nombre} (${row.codigo})`}
                        >
                          <UploadCloud className="w-3 h-3" />
                          {isUploading ? 'Cargando...' : hasBudget ? 'Reemplazar' : 'Cargar Excel'}
                        </button>
                        {hasBudget && (
                          <button
                            type="button"
                            onClick={() => {
                              if (
                                confirm(
                                  `¿Deseas quitar el presupuesto asignado a "${row.nombre}" (${row.codigo})? Los presupuestos de los demás frentes no se verán afectados.`
                                )
                              ) {
                                onDeleteBudgetForObra(row.codigo);
                              }
                            }}
                            className="p-1 rounded-lg bg-red-50 hover:bg-red-100 text-red-600 cursor-pointer"
                            title="Eliminar presupuesto solo de este frente"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};
