import React, { useState } from 'react';
import { EdtDetalle } from '../types';
import { EDT_CATALOGO } from '../data/edtCatalogo';
import { Search, Sparkles, BookOpen, X, Check } from 'lucide-react';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  insumoNombre: string;
  onSelect: (edt: EdtDetalle) => void;
  onOpenFullCatalog: () => void;
}

function scoreMatch(query: string, text: string): number {
  const q = String(query || '').toLowerCase();
  const t = String(text || '').toLowerCase();
  const qWords = q.split(/[\s,.\-_/]+/).filter(w => w.length > 2);
  if (qWords.length === 0) return 0;
  let hits = 0;
  qWords.forEach(w => {
    if (t.includes(w)) hits++;
  });
  return hits / qWords.length;
}

export const EdtModal: React.FC<Props> = ({
  isOpen,
  onClose,
  insumoNombre,
  onSelect,
  onOpenFullCatalog
}) => {
  const [selectedMatch, setSelectedMatch] = useState<EdtDetalle | null>(null);

  if (!isOpen) return null;

  const matches: EdtDetalle[] = EDT_CATALOGO.map(c => ({
    ...c,
    score: scoreMatch(insumoNombre, `${c.descripcion} ${c.categoria}`)
  }))
    .filter(c => (c.score || 0) > 0)
    .sort((a, b) => (b.score || 0) - (a.score || 0))
    .slice(0, 5);

  const handleConfirm = () => {
    if (selectedMatch) {
      onSelect(selectedMatch);
      onClose();
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-fade-in">
      <div className="bg-white rounded-2xl max-w-2xl w-full max-h-[90vh] flex flex-col shadow-2xl border border-slate-200 overflow-hidden">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between bg-slate-50/50">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-lg bg-blue-100/60 text-[#1a3560]">
              <Search className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-800">Buscar código EDT sugerido</h3>
              <p className="text-xs text-slate-500">
                Coincidencias recomendadas para: <span className="font-semibold text-slate-700">"{insumoNombre}"</span>
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-600 rounded-lg hover:bg-slate-100 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content */}
        <div className="p-6 overflow-y-auto space-y-3 flex-1">
          {matches.length === 0 ? (
            <div className="text-center py-8 px-4 bg-slate-50 rounded-xl border border-dashed border-slate-200">
              <Sparkles className="w-8 h-8 text-amber-500 mx-auto mb-2 opacity-80" />
              <h4 className="text-sm font-bold text-slate-700">Sin coincidencia automática</h4>
              <p className="text-xs text-slate-500 max-w-md mx-auto mt-1 mb-4">
                No encontramos una coincidencia directa para este insumo en las palabras clave principales. Puedes abrir el catálogo técnico completo para elegirlo manualmente.
              </p>
              <button
                onClick={onOpenFullCatalog}
                className="inline-flex items-center gap-2 px-4 py-2 bg-[#2f7ac2] hover:bg-[#1f5c96] text-white rounded-lg text-xs font-bold transition-all shadow-xs cursor-pointer"
              >
                <BookOpen className="w-4 h-4" />
                Explorar catálogo técnico completo
              </button>
            </div>
          ) : (
            <>
              <div className="flex items-center justify-between text-xs text-slate-500 font-medium px-1">
                <span>Coincidencias encontradas ({matches.length})</span>
                <span className="text-[11px] text-slate-400">Selecciona el código correspondiente</span>
              </div>

              {matches.map(m => {
                const isSelected = selectedMatch?.codigoEdt === m.codigoEdt;
                const matchPct = Math.round((m.score || 0) * 100);
                return (
                  <div
                    key={m.codigoEdt}
                    onClick={() => setSelectedMatch(m)}
                    className={`p-4 rounded-xl border transition-all cursor-pointer ${
                      isSelected
                        ? 'border-emerald-500 bg-emerald-50/50 shadow-xs ring-2 ring-emerald-500/20'
                        : 'border-slate-200 hover:border-blue-400 hover:bg-blue-50/20'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-3 mb-1.5">
                      <span className="text-xs font-black px-2.5 py-1 rounded-md bg-[#1a3560] text-white tracking-wider">
                        {m.codigoEdt}
                      </span>
                      <span className="text-[11px] font-bold text-emerald-700 bg-emerald-100/70 px-2 py-0.5 rounded-full">
                        {matchPct}% afinidad
                      </span>
                    </div>
                    <div className="text-sm font-semibold text-slate-800 mb-1">
                      {m.descripcion}
                    </div>
                    <div className="flex items-center gap-2 text-xs text-slate-500">
                      <span className="px-2 py-0.5 rounded bg-slate-100 font-medium text-slate-600">
                        {m.categoria}
                      </span>
                      <span className="truncate max-w-sm text-slate-400 text-[11px]">
                        {m.alcance}
                      </span>
                    </div>
                  </div>
                );
              })}
            </>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-slate-100 flex items-center justify-between bg-slate-50/50">
          <button
            type="button"
            onClick={onOpenFullCatalog}
            className="inline-flex items-center gap-2 text-xs font-bold text-blue-700 hover:text-blue-900 transition-colors cursor-pointer"
          >
            <BookOpen className="w-4 h-4" />
            Ver catálogo completo
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 border border-slate-300 hover:bg-slate-100 text-slate-700 rounded-lg text-xs font-bold transition-all cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="button"
              disabled={!selectedMatch}
              onClick={handleConfirm}
              className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-bold transition-all shadow-xs ${
                selectedMatch
                  ? 'bg-[#1a3560] hover:bg-[#0f2340] text-white cursor-pointer active:scale-95'
                  : 'bg-slate-200 text-slate-400 cursor-not-allowed'
              }`}
            >
              <Check className="w-4 h-4" />
              Usar este código
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
