import React, { useState } from 'react';
import { EdtDetalle } from '../types';
import { EDT_CATALOGO } from '../data/edtCatalogo';
import { normalizeKey } from '../utils/excelParser';
import { BookOpen, Search, X, Check, Layers } from 'lucide-react';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  insumoNombre: string;
  onSelect: (edt: EdtDetalle) => void;
}

export const CatalogModal: React.FC<Props> = ({
  isOpen,
  onClose,
  insumoNombre,
  onSelect
}) => {
  const [search, setSearch] = useState('');
  const [selectedCat, setSelectedCat] = useState<string>('all');
  const [selectedItem, setSelectedItem] = useState<EdtDetalle | null>(null);

  if (!isOpen) return null;

  const categories = Array.from(new Set(EDT_CATALOGO.map(c => c.categoria)));

  const filtered = EDT_CATALOGO.filter(c => {
    const q = normalizeKey(search);
    const matchesSearch = !q ||
      normalizeKey(c.codigoEdt).includes(q) ||
      normalizeKey(c.descripcion).includes(q) ||
      normalizeKey(c.categoria).includes(q) ||
      normalizeKey(c.alcance).includes(q);

    const matchesCat = selectedCat === 'all' || c.categoria === selectedCat;
    return matchesSearch && matchesCat;
  });

  const handleConfirm = () => {
    if (selectedItem) {
      onSelect(selectedItem);
      onClose();
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-fade-in">
      <div className="bg-white rounded-2xl max-w-3xl w-full max-h-[90vh] flex flex-col shadow-2xl border border-slate-200 overflow-hidden">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between bg-slate-50/50">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-lg bg-blue-100/60 text-[#1a3560]">
              <BookOpen className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-800">Catálogo técnico de códigos EDT</h3>
              <p className="text-xs text-slate-500">
                Seleccionando para: <span className="font-semibold text-slate-700">"{insumoNombre}"</span>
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

        {/* Search & filters */}
        <div className="p-6 border-b border-slate-100 space-y-3 bg-white">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={e => setSearch(e.target.value)}
              placeholder="Buscar por código (ej. CON-020), nombre, categoría o especificación..."
              className="w-full pl-10 pr-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600 transition-all placeholder:text-slate-400 font-medium"
            />
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 text-xs">
            <button
              onClick={() => setSelectedCat('all')}
              className={`px-3 py-1 rounded-full font-semibold transition-all whitespace-nowrap ${
                selectedCat === 'all'
                  ? 'bg-[#1a3560] text-white shadow-xs'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              Todas ({EDT_CATALOGO.length})
            </button>
            {categories.map(cat => (
              <button
                key={cat}
                onClick={() => setSelectedCat(cat)}
                className={`px-3 py-1 rounded-full font-semibold transition-all whitespace-nowrap ${
                  selectedCat === cat
                    ? 'bg-[#1a3560] text-white shadow-xs'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
        </div>

        {/* Catalog List */}
        <div className="p-6 overflow-y-auto space-y-2.5 flex-1 bg-slate-50/40">
          {filtered.length === 0 ? (
            <div className="text-center py-12 text-slate-400">
              <Layers className="w-8 h-8 mx-auto mb-2 opacity-50" />
              <p className="text-xs font-semibold">No se encontraron códigos con ese criterio de búsqueda.</p>
            </div>
          ) : (
            filtered.map(item => {
              const isSelected = selectedItem?.codigoEdt === item.codigoEdt;
              return (
                <div
                  key={item.codigoEdt}
                  onClick={() => setSelectedItem(item)}
                  className={`p-4 rounded-xl border transition-all cursor-pointer bg-white ${
                    isSelected
                      ? 'border-emerald-500 bg-emerald-50/40 shadow-xs ring-2 ring-emerald-500/20'
                      : 'border-slate-200 hover:border-blue-300 hover:shadow-xs'
                  }`}
                >
                  <div className="flex items-start justify-between gap-3 mb-1.5">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-black px-2.5 py-1 rounded-md bg-[#1a3560] text-white tracking-wider">
                        {item.codigoEdt}
                      </span>
                      <span className="text-xs font-bold text-slate-600 bg-slate-100 px-2.5 py-0.5 rounded-md">
                        {item.categoria}
                      </span>
                    </div>
                  </div>

                  <h4 className="text-sm font-bold text-slate-800 mb-1">
                    {item.descripcion}
                  </h4>

                  <p className="text-xs text-slate-500 line-clamp-2">
                    <strong className="text-slate-600">Alcance:</strong> {item.alcance}
                  </p>
                </div>
              );
            })
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-slate-100 flex items-center justify-between bg-slate-50/50">
          <span className="text-xs text-slate-500">
            {selectedItem ? (
              <span>Seleccionado: <strong className="text-slate-800">{selectedItem.codigoEdt}</strong> - {selectedItem.descripcion}</span>
            ) : (
              'Selecciona un ítem de la lista para continuar'
            )}
          </span>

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
              disabled={!selectedItem}
              onClick={handleConfirm}
              className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-bold transition-all shadow-xs ${
                selectedItem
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
