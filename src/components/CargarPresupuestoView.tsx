import React, { useState, useRef } from 'react';
import { Budget, BudgetObraSummary, ObraSeleccionada, AppView } from '../types';
import { parseExcelBudget, fmtMoney, fmtQty } from '../utils/excelParser';
import { CuadroPresupuestosFrentes } from './CuadroPresupuestosFrentes';
import {
  UploadCloud,
  FileSpreadsheet,
  CheckCircle2,
  AlertTriangle,
  Building,
  ArrowRight
} from 'lucide-react';

interface Props {
  obra: ObraSeleccionada | null;
  budget: Budget | null;
  budgetSummaries: Record<string, BudgetObraSummary>;
  onSelectObra: (obra: ObraSeleccionada) => void;
  onDeleteBudgetForObra: (obraCodigo: string) => void;
  onBudgetLoaded: (budget: Budget, targetObraOverride?: ObraSeleccionada) => void | Promise<void>;
  onNavigate: (view: AppView) => void;
}

export const CargarPresupuestoView: React.FC<Props> = ({
  obra,
  budget,
  budgetSummaries,
  onSelectObra,
  onDeleteBudgetForObra,
  onBudgetLoaded,
  onNavigate
}) => {
  const [isDragging, setIsDragging] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successNotice, setSuccessNotice] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const hasBudgetForActiveObra = !!(budget && budget.capitulos.length > 0);

  const processFile = async (file: File) => {
    if (!obra || !obra.codigo) {
      setErrorMsg('Primero debes seleccionar y guardar la obra activa en la pestaña "Obras" para asociar el presupuesto a ese frente.');
      return;
    }
    setErrorMsg(null);
    setSuccessNotice(null);
    setLoading(true);
    try {
      const parsed = await parseExcelBudget(file);
      await onBudgetLoaded(parsed, obra);
      setSuccessNotice(
        `Presupuesto "${file.name}" asignado exclusivamente a ${obra.nombreObra} (${obra.codigo}) con ${parsed.capitulos.length} capítulos. Los presupuestos de los demás frentes permanecen intactos.`
      );
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Error al procesar el archivo Excel.';
      setErrorMsg(msg);
    } finally {
      setLoading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    if (obra) setIsDragging(true);
  };

  const handleDragLeave = () => {
    setIsDragging(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    if (!obra) {
      setErrorMsg('Selecciona primero la obra activa en la pestaña "Obras" antes de cargar un presupuesto.');
      return;
    }
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      processFile(e.dataTransfer.files[0]);
    }
  };

  const handleFileInput = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      processFile(e.target.files[0]);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6 animate-fade-in">
      {/* Top Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-200">
        <div className="flex items-center gap-3">
          <div className="p-2.5 rounded-xl bg-blue-50 text-[#1a3560] border border-blue-100">
            <FileSpreadsheet className="w-6 h-6" />
          </div>
          <div>
            <h2 className="text-xl font-black text-[#1a3560]">
              Gestión y Carga de Presupuestos por Frente / Obra
            </h2>
            <p className="text-xs text-slate-500">
              Cada frente trabaja con su propio archivo de presupuesto sin sobrescribir ni borrar los presupuestos de los demás frentes.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => onNavigate('portada')}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold cursor-pointer transition-all"
        >
          <Building className="w-4 h-4" />
          Cambiar Obra Activa
        </button>
      </div>

      {/* Cuadro de Estado del Presupuesto de la Obra Activa */}
      {obra ? (
        <div
          className={`rounded-2xl border-2 p-5 shadow-xs transition-all ${
            hasBudgetForActiveObra
              ? 'bg-emerald-50/80 border-emerald-300'
              : 'bg-amber-50/90 border-amber-300'
          }`}
        >
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <div
                className={`p-2 rounded-xl shrink-0 ${
                  hasBudgetForActiveObra
                    ? 'bg-emerald-100 text-emerald-700'
                    : 'bg-amber-100 text-amber-800'
                }`}
              >
                {hasBudgetForActiveObra ? (
                  <CheckCircle2 className="w-6 h-6" />
                ) : (
                  <AlertTriangle className="w-6 h-6" />
                )}
              </div>
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[11px] font-black uppercase tracking-wider text-slate-600">
                    Frente Activo:
                  </span>
                  <strong className="text-sm font-black text-slate-900">
                    {obra.nombreObra}
                  </strong>
                  <span className="text-blue-900 font-mono text-xs font-bold">
                    ({obra.codigo} · {obra.etapa})
                  </span>
                  {hasBudgetForActiveObra ? (
                    <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black bg-emerald-600 text-white uppercase">
                      ✓ Presupuesto Asignado
                    </span>
                  ) : (
                    <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black bg-amber-600 text-white uppercase">
                      ! Sin Presupuesto Asignado ($0)
                    </span>
                  )}
                </div>

                {hasBudgetForActiveObra ? (
                  <p className="text-xs text-emerald-900">
                    Archivo asignado a este frente: <strong>{budget.meta.fileName || 'Presupuesto.xlsx'}</strong> ·{' '}
                    <strong>{budget.capitulos.length}</strong> capítulos ·{' '}
                    <strong>{budget.meta.insumoCount || 0}</strong> insumos.
                  </p>
                ) : (
                  <p className="text-xs text-amber-950">
                    Valor presupuestado actual: <strong className="font-mono">{fmtMoney(0)}</strong>. El frente <strong>{obra.nombreObra} ({obra.codigo})</strong> aún no tiene un archivo de presupuesto asignado. Sube su Excel abajo (los demás frentes no se modificarán).
                  </p>
                )}
              </div>
            </div>

            {hasBudgetForActiveObra && (
              <button
                type="button"
                onClick={() => onNavigate('requerimiento')}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#1a3560] hover:bg-[#0f2340] text-white text-xs font-bold cursor-pointer shrink-0 shadow-xs"
              >
                Ir a 2. Solicitud
                <ArrowRight className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>
      ) : (
        <div className="bg-amber-50 border-2 border-amber-300 rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-amber-950">
          <div className="flex items-center gap-2.5">
            <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0" />
            <span>
              <strong>No hay ningún frente activo seleccionado.</strong> Selecciona una obra en el cuadro inferior o en la pestaña <strong>Obras</strong>.
            </span>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('portada')}
            className="px-4 py-2 rounded-xl bg-[#1a3560] hover:bg-[#0f2340] text-white text-xs font-bold cursor-pointer shrink-0"
          >
            Ir a Obras
          </button>
        </div>
      )}

      {/* Upload Dropzone exclusivamente para el frente activo */}
      <div
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        className={`relative border-2 border-dashed rounded-2xl p-8 text-center transition-all bg-white ${
          !obra
            ? 'border-slate-200 bg-slate-50/70 opacity-75'
            : isDragging
            ? 'border-blue-500 bg-blue-50/40 shadow-md'
            : 'border-slate-300 hover:border-slate-400'
        }`}
      >
        <input
          ref={fileInputRef}
          type="file"
          accept=".xlsx,.xls,.csv"
          onChange={handleFileInput}
          className="hidden"
        />

        <div className="max-w-xl mx-auto space-y-3">
          <div className="w-12 h-12 rounded-2xl bg-blue-50 text-[#1a3560] flex items-center justify-center mx-auto border border-blue-100/80">
            <UploadCloud className="w-6 h-6" />
          </div>

          <h3 className="text-base font-bold text-slate-800">
            {obra
              ? `Cargar archivo Excel únicamente para ${obra.nombreObra} (${obra.codigo})`
              : 'Selecciona un frente primero para habilitar la carga'}
          </h3>

          <p className="text-xs text-slate-500 leading-relaxed">
            Este archivo quedará asignado <strong>exclusivamente al frente activo</strong>, manteniendo intactos los presupuestos que ya tengan cargados los demás frentes (como Isla Laguna u otros proyectos).
          </p>

          <div className="pt-1 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={loading || !obra}
              className={`inline-flex items-center gap-2 px-6 py-2.5 rounded-xl text-xs font-bold transition-all shadow-sm ${
                obra && !loading
                  ? 'bg-[#1a3560] hover:bg-[#0f2340] text-white active:scale-95 cursor-pointer'
                  : 'bg-slate-200 text-slate-400 cursor-not-allowed'
              }`}
            >
              <FileSpreadsheet className="w-4 h-4" />
              {loading
                ? 'Procesando archivo...'
                : obra
                ? hasBudgetForActiveObra
                  ? `Actualizar Excel de ${obra.codigo} (.xlsx)`
                  : `Cargar Excel para ${obra.codigo} (.xlsx)`
                : 'Selecciona una obra primero'}
            </button>
          </div>
        </div>
      </div>

      {/* Feedback banners */}
      {successNotice && (
        <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-300 text-emerald-900 flex items-center justify-between gap-3 text-xs font-bold animate-fade-in">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
            <span>{successNotice}</span>
          </div>
          <button
            type="button"
            onClick={() => setSuccessNotice(null)}
            className="text-emerald-700 hover:text-emerald-950 font-black px-2 cursor-pointer"
          >
            ✕
          </button>
        </div>
      )}

      {errorMsg && (
        <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-red-700 flex items-start gap-3 text-xs animate-fade-in">
          <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5 text-red-600" />
          <div>
            <h4 className="font-bold">Error en la lectura del archivo</h4>
            <p className="mt-0.5">{errorMsg}</p>
          </div>
        </div>
      )}

      {/* Cuadro Maestro Completo de TODOS los Frentes y sus Presupuestos Asignados */}
      <CuadroPresupuestosFrentes
        activeObra={obra}
        budgetSummaries={budgetSummaries}
        onSelectObra={onSelectObra}
        onBudgetLoadedForObra={onBudgetLoaded}
        onDeleteBudgetForObra={onDeleteBudgetForObra}
      />

      {/* Summary and Preview ONLY for the active obra's budget */}
      {hasBudgetForActiveObra && budget && (
        <div className="space-y-6 animate-fade-in">
          {/* Summary Metric Cards */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Capítulos
              </span>
              <div className="text-2xl font-black text-[#1a3560] mt-1">
                {budget.capitulos.length}
              </div>
              <span className="text-[11px] text-slate-400">Estructura general</span>
            </div>

            <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Ítems de obra
              </span>
              <div className="text-2xl font-black text-[#1a3560] mt-1">
                {budget.meta.itemCount || 0}
              </div>
              <span className="text-[11px] text-slate-400">Bloques constructivos</span>
            </div>

            <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Insumos totales
              </span>
              <div className="text-2xl font-black text-[#1a3560] mt-1">
                {budget.meta.insumoCount || 0}
              </div>
              <span className="text-[11px] text-slate-400">Materiales y subcontratos</span>
            </div>

            <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Presupuesto Oficial (Capítulos)
              </span>
              <div className="text-2xl font-black text-emerald-700 mt-1 font-mono">
                {fmtMoney(budget.meta.totalCapPres || budget.capitulos.reduce((acc, c) => acc + c.presVal, 0))}
              </div>
              <span className="text-[11px] text-slate-400">Suma estricta de capítulos</span>
            </div>
          </div>

          {/* Hierarchical Preview Table */}
          <div className="bg-white border border-slate-200 rounded-2xl shadow-xs overflow-hidden">
            <div className="p-4 border-b border-slate-100 bg-slate-50/70 flex items-center justify-between">
              <h4 className="text-xs font-bold text-slate-700 uppercase tracking-wider">
                Vista previa jerárquica del presupuesto — {obra?.nombreObra} ({obra?.codigo})
              </h4>
              <span className="text-[11px] text-slate-500">
                Archivo: {budget.meta.fileName || 'Presupuesto.xlsx'}
              </span>
            </div>

            <div className="overflow-x-auto max-h-[460px]">
              <table className="w-full text-left text-xs border-collapse">
                <thead className="sticky top-0 z-10 bg-[#1a3560] text-white">
                  <tr>
                    <th className="py-2.5 px-3 font-bold whitespace-nowrap">Capítulo</th>
                    <th className="py-2.5 px-3 font-bold whitespace-nowrap">Ítem</th>
                    <th className="py-2.5 px-3 font-bold whitespace-nowrap">Insumo</th>
                    <th className="py-2.5 px-3 font-bold whitespace-nowrap">Tipo</th>
                    <th className="py-2.5 px-3 font-bold whitespace-nowrap">Código</th>
                    <th className="py-2.5 px-3 font-bold whitespace-nowrap">UM</th>
                    <th className="py-2.5 px-3 font-bold text-right whitespace-nowrap">Presup. Cant.</th>
                    <th className="py-2.5 px-3 font-bold text-right whitespace-nowrap">Presup. Valor</th>
                    <th className="py-2.5 px-3 font-bold text-right whitespace-nowrap">Proy. Cant.</th>
                    <th className="py-2.5 px-3 font-bold text-right whitespace-nowrap">Proy. Valor</th>
                    <th className="py-2.5 px-3 font-bold text-right whitespace-nowrap">Aseg. Cant.</th>
                    <th className="py-2.5 px-3 font-bold text-right whitespace-nowrap">Aseg. Valor</th>
                    <th className="py-2.5 px-3 font-bold text-right whitespace-nowrap">Cons. Cant.</th>
                    <th className="py-2.5 px-3 font-bold text-right whitespace-nowrap">Cons. Valor</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-slate-700">
                  {budget.capitulos.map((cap, cIdx) =>
                    cap.items.map((it, itIdx) =>
                      it.insumos.map((ins, idx) => (
                        <tr key={`cap-${cIdx}-it-${itIdx}-ins-${idx}`} className="hover:bg-slate-50/80 transition-colors">
                          <td className="py-2 px-3 font-semibold text-slate-800 whitespace-nowrap max-w-[180px] truncate">
                            {cap.nombre}
                          </td>
                          <td className="py-2 px-3 text-slate-700 whitespace-nowrap max-w-[180px] truncate">
                            {it.nombre}
                          </td>
                          <td className="py-2 px-3 font-medium text-slate-900 whitespace-nowrap max-w-[260px] truncate">
                            {ins.nombre}
                          </td>
                          <td className="py-2 px-3 text-slate-500 whitespace-nowrap">
                            <span className="px-1.5 py-0.5 rounded bg-slate-100 font-mono text-[10px]">
                              {ins.tipo || '—'}
                            </span>
                          </td>
                          <td className="py-2 px-3 font-mono text-[11px] text-slate-600 whitespace-nowrap">
                            {ins.codigo || '—'}
                          </td>
                          <td className="py-2 px-3 font-mono text-[11px] text-slate-600 whitespace-nowrap">
                            {ins.um || '—'}
                          </td>
                          <td className="py-2 px-3 text-right font-mono text-slate-700 whitespace-nowrap">
                            {fmtQty(ins.presCant)}
                          </td>
                          <td className="py-2 px-3 text-right font-mono text-slate-800 font-semibold whitespace-nowrap">
                            {fmtMoney(ins.presVal)}
                          </td>
                          <td className="py-2 px-3 text-right font-mono text-slate-700 whitespace-nowrap">
                            {fmtQty(ins.proyCant)}
                          </td>
                          <td className="py-2 px-3 text-right font-mono text-blue-900 font-semibold whitespace-nowrap">
                            {fmtMoney(ins.proyVal)}
                          </td>
                          <td className="py-2 px-3 text-right font-mono text-indigo-700 whitespace-nowrap">
                            {fmtQty(ins.aseguradoCant || 0)}
                          </td>
                          <td className="py-2 px-3 text-right font-mono text-indigo-900 font-semibold whitespace-nowrap">
                            {fmtMoney(ins.aseguradoVal || 0)}
                          </td>
                          <td className="py-2 px-3 text-right font-mono text-amber-700 whitespace-nowrap">
                            {fmtQty(ins.consumidoCant || 0)}
                          </td>
                          <td className="py-2 px-3 text-right font-mono text-amber-900 font-semibold whitespace-nowrap">
                            {fmtMoney(ins.consumidoVal || 0)}
                          </td>
                        </tr>
                      ))
                    )
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
