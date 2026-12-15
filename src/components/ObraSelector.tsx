import React, { useState, useEffect } from 'react';
import { OBRAS_DATA } from '../data/obras';
import { ObraSeleccionada, BudgetObraSummary } from '../types';
import { normalizeObraKey } from '../utils/budgetStorage';
import { Building2, Check, CheckCircle2 } from 'lucide-react';

interface Props {
  obra: ObraSeleccionada | null;
  onSaveObra: (obra: ObraSeleccionada) => void;
  budgetSummaries?: Record<string, BudgetObraSummary>;
}

export const ObraSelector: React.FC<Props> = ({ obra, onSaveObra, budgetSummaries = {} }) => {
  const [macroIdx, setMacroIdx] = useState<string>(() => {
    if (!obra) return '';
    const found = OBRAS_DATA.findIndex(o =>
      obra.macro.startsWith(o.codigo) || o.items.some(it => it.cod === obra.codigo)
    );
    return found >= 0 ? String(found) : '';
  });

  const [nombreIdx, setNombreIdx] = useState<string>(() => {
    if (!obra) return '';
    const foundM = OBRAS_DATA.findIndex(o =>
      obra.macro.startsWith(o.codigo) || o.items.some(it => it.cod === obra.codigo)
    );
    if (foundM < 0) return '';
    const found = OBRAS_DATA[foundM].items.findIndex(it => it.cod === obra.codigo);
    return found >= 0 ? String(found) : '';
  });

  useEffect(() => {
    if (!obra) {
      setMacroIdx('');
      setNombreIdx('');
      return;
    }
    const foundM = OBRAS_DATA.findIndex(
      o => o.items.some(it => it.cod === obra.codigo) || obra.macro.startsWith(o.codigo)
    );
    if (foundM >= 0) {
      setMacroIdx(String(foundM));
      const foundIt = OBRAS_DATA[foundM].items.findIndex(it => it.cod === obra.codigo);
      setNombreIdx(foundIt >= 0 ? String(foundIt) : '');
    }
  }, [obra?.codigo, obra?.macro]);

  const [savedSuccess, setSavedSuccess] = useState(false);

  const selectedMacro = macroIdx !== '' ? OBRAS_DATA[Number(macroIdx)] : null;
  const selectedItem = (selectedMacro && nombreIdx !== '') ? selectedMacro.items[Number(nombreIdx)] : null;

  const handleMacroChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const val = e.target.value;
    setMacroIdx(val);
    setNombreIdx('');
  };

  const handleNombreChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    setNombreIdx(e.target.value);
  };

  const handleSave = () => {
    if (!selectedMacro || !selectedItem) {
      alert('Por favor selecciona el macroproyecto y el nombre específico de la obra.');
      return;
    }
    const newObra: ObraSeleccionada = {
      macro: `${selectedMacro.codigo} - ${selectedMacro.nombre}`,
      nombreObra: selectedItem.nombre,
      etapa: selectedItem.etapa,
      codigo: selectedItem.cod
    };
    onSaveObra(newObra);
    setSavedSuccess(true);
    setTimeout(() => setSavedSuccess(false), 3000);
  };

  return (
    <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm mb-8 transition-all hover:border-slate-300">
      <div className="flex items-center gap-3 mb-1">
        <div className="p-2 rounded-lg bg-blue-50 text-blue-800">
          <Building2 className="w-5 h-5" />
        </div>
        <div>
          <h3 className="text-base font-bold text-slate-800">Datos de la obra</h3>
          <p className="text-xs text-slate-500">
            Selecciona el macroproyecto y luego el nombre específico; la etapa y el código compuesto se completan automáticamente.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mt-4">
        <div>
          <label className="block text-xs font-semibold text-slate-600 mb-1.5 uppercase tracking-wider">
            Macroproyecto
          </label>
          <select
            value={macroIdx}
            onChange={handleMacroChange}
            className="w-full px-3 py-2.5 bg-slate-50 hover:bg-white focus:bg-white border border-slate-200 rounded-lg text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-600 transition-all cursor-pointer font-medium"
          >
            <option value="">— Selecciona macroproyecto —</option>
            {OBRAS_DATA.map((o, idx) => (
              <option key={o.codigo} value={idx}>
                {o.codigo} - {o.nombre}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-600 mb-1.5 uppercase tracking-wider">
            Nombre
          </label>
          <select
            value={nombreIdx}
            onChange={handleNombreChange}
            disabled={macroIdx === ''}
            className={`w-full px-3 py-2.5 border border-slate-200 rounded-lg text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-600 transition-all font-medium ${
              macroIdx === '' ? 'bg-slate-100 text-slate-400 cursor-not-allowed' : 'bg-slate-50 hover:bg-white focus:bg-white cursor-pointer'
            }`}
          >
            <option value="">
              {macroIdx === '' ? '— Primero elige macroproyecto —' : '— Selecciona nombre —'}
            </option>
            {selectedMacro?.items.map((it, idx) => {
              const hasBud = Boolean(budgetSummaries[normalizeObraKey(it.cod)]);
              return (
                <option key={it.cod} value={idx}>
                  {it.nombre} ({it.cod}){hasBud ? ' · ✓ Con presupuesto' : ''}
                </option>
              );
            })}
          </select>
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-600 mb-1.5 uppercase tracking-wider">
            Etapa
          </label>
          <input
            type="text"
            readOnly
            value={selectedItem ? selectedItem.etapa : (obra?.etapa || '—')}
            placeholder="—"
            className="w-full px-3 py-2.5 bg-slate-100 border border-slate-200 rounded-lg text-sm text-slate-700 font-semibold cursor-default"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-600 mb-1.5 uppercase tracking-wider">
            Código compuesto
          </label>
          <input
            type="text"
            readOnly
            value={selectedItem ? selectedItem.cod : (obra?.codigo || '—')}
            placeholder="—"
            className="w-full px-3 py-2.5 bg-slate-100 border border-slate-200 rounded-lg text-sm text-blue-900 font-bold tracking-wide cursor-default"
          />
        </div>
      </div>

      <div className="flex items-center gap-4 mt-5 pt-4 border-t border-slate-100">
        <button
          type="button"
          onClick={handleSave}
          disabled={!selectedMacro || !selectedItem}
          className={`inline-flex items-center gap-2 px-5 py-2.5 rounded-lg text-xs font-bold transition-all shadow-sm ${
            selectedMacro && selectedItem
              ? 'bg-[#1a3560] hover:bg-[#0f2340] text-white active:scale-95 cursor-pointer'
              : 'bg-slate-200 text-slate-400 cursor-not-allowed'
          }`}
        >
          <Check className="w-4 h-4" />
          Guardar datos de la obra
        </button>

        {savedSuccess && (
          <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 bg-emerald-50 px-3 py-1.5 rounded-full border border-emerald-200 animate-fade-in">
            <CheckCircle2 className="w-4 h-4" />
            Datos de la obra guardados correctamente
          </div>
        )}

        {obra && !savedSuccess && (
          <span className="text-xs text-slate-500">
            Obra activa: <strong className="text-slate-700">{obra.macro} / {obra.nombreObra}</strong> ({obra.codigo})
          </span>
        )}
      </div>
    </div>
  );
};
