import React, { useState, useEffect, useRef } from 'react';
import { InsumoMaestro, Budget } from '../types';
import { getAllInsumosMaestro, parseInsumosExcelFile } from '../data/maestroInsumos';
import { getXLSX, fmtMoney } from '../utils/excelParser';
import {
  Search,
  X,
  Plus,
  Upload,
  CheckCircle2,
  AlertCircle,
  FileSpreadsheet,
  PackagePlus,
  Layers,
  Wrench,
  Users,
  HardHat,
  Filter
} from 'lucide-react';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  targetItemNombre?: string;
  budget?: Budget | null;
  onSelectInsumo: (selection: {
    nombre: string;
    codigo: string;
    tipo: string;
    um: string;
    unitario: number;
    solCant: number;
    justificacion: string;
  }) => void;
}

export const InsumoMaestroModal: React.FC<Props> = ({
  isOpen,
  onClose,
  targetItemNombre = '',
  budget,
  onSelectInsumo
}) => {
  const [insumos, setInsumos] = useState<InsumoMaestro[]>([]);
  const [search, setSearch] = useState('');
  const [filterTipo, setFilterTipo] = useState<string>('all');
  const [selectedInsumo, setSelectedInsumo] = useState<InsumoMaestro | null>(null);
  
  // Form fields for inclusion
  const [solCant, setSolCant] = useState<number | ''>('');
  const [unitario, setUnitario] = useState<number | ''>('');
  const [justificacion, setJustificacion] = useState('');
  
  // Custom manual entry if not found
  const [showCustomEntry, setShowCustomEntry] = useState(false);
  const [customNombre, setCustomNombre] = useState('');
  const [customCodigo, setCustomCodigo] = useState('');
  const [customTipo, setCustomTipo] = useState('MATERIALES');
  const [customUm, setCustomUm] = useState('UN');
  const [customPrecio, setCustomPrecio] = useState<number | ''>('');

  const [uploadMsg, setUploadMsg] = useState<{ text: string; success: boolean } | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (isOpen) {
      setInsumos(getAllInsumosMaestro(budget));
      setSelectedInsumo(null);
      setSolCant('');
      setUnitario('');
      setJustificacion('');
      setShowCustomEntry(false);
      setUploadMsg(null);
    }
  }, [isOpen, budget]);

  if (!isOpen) return null;

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setIsUploading(true);
    setUploadMsg(null);
    try {
      const xlsxLib = await getXLSX();
      const newItems = await parseInsumosExcelFile(file, xlsxLib);
      if (newItems.length > 0) {
        setInsumos(getAllInsumosMaestro(budget));
        setUploadMsg({
          text: `✓ Se importaron con éxito ${newItems.length} insumos desde "${file.name}". Ya están listos para consultar.`,
          success: true
        });
      } else {
        setUploadMsg({
          text: `⚠️ No se detectaron filas válidas de insumos en "${file.name}". Verifica el formato.`,
          success: false
        });
      }
    } catch (err: any) {
      setUploadMsg({
        text: `❌ Error al procesar archivo: ${err?.message || err}`,
        success: false
      });
    } finally {
      setIsUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const filtered = insumos.filter(ins => {
    const q = search.trim().toLowerCase();
    const matchesSearch = !q ||
      ins.nombre.toLowerCase().includes(q) ||
      ins.codigo.toLowerCase().includes(q) ||
      (ins.categoria && ins.categoria.toLowerCase().includes(q));

    const matchesTipo = filterTipo === 'all' || ins.tipo === filterTipo;
    return matchesSearch && matchesTipo;
  });

  const handleSelectPreloaded = (ins: InsumoMaestro) => {
    setSelectedInsumo(ins);
    setShowCustomEntry(false);
    setUnitario(ins.precioRef || 0);
  };

  const handleConfirmInclusion = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedInsumo && !showCustomEntry) return;

    const cant = Number(solCant);
    if (!cant || cant <= 0) {
      alert('Ingresa una cantidad solicitada válida mayor a cero.');
      return;
    }

    if (!justificacion.trim()) {
      alert('Debes diligenciar la Justificación Técnica de por qué se requiere incluir este insumo fuera de presupuesto.');
      return;
    }

    if (showCustomEntry) {
      if (!customNombre.trim()) {
        alert('Debes ingresar el nombre del insumo.');
        return;
      }
      onSelectInsumo({
        nombre: customNombre.trim(),
        codigo: customCodigo.trim() || 'MANUAL',
        tipo: customTipo,
        um: customUm.trim().toUpperCase() || 'UN',
        unitario: Number(customPrecio) || 0,
        solCant: cant,
        justificacion: justificacion.trim()
      });
    } else if (selectedInsumo) {
      onSelectInsumo({
        nombre: selectedInsumo.nombre,
        codigo: selectedInsumo.codigo,
        tipo: selectedInsumo.tipo,
        um: selectedInsumo.um,
        unitario: Number(unitario) || selectedInsumo.precioRef || 0,
        solCant: cant,
        justificacion: justificacion.trim()
      });
    }

    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/60 backdrop-blur-xs animate-fade-in">
      <div className="bg-white rounded-2xl max-w-4xl w-full max-h-[92vh] flex flex-col shadow-2xl border border-slate-200 overflow-hidden">
        
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between bg-slate-50/70">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-gradient-to-br from-blue-900 to-[#1a3560] text-white shadow-xs">
              <PackagePlus className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-black text-slate-800 tracking-tight flex items-center gap-2">
                Catálogo e Informe de Insumos
                <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-blue-100 text-blue-900">
                  {insumos.length} insumos
                </span>
              </h3>
              <p className="text-xs text-slate-500">
                Consulta el listado maestro para solicitar la inclusión de un insumo no presupuestado en: <strong className="text-slate-700">{targetItemNombre || 'Ítem actual'}</strong>
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg hover:bg-slate-100 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Upload banner & notification */}
        <div className="px-6 py-3 bg-blue-50/60 border-b border-blue-100 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2">
            <FileSpreadsheet className="w-4 h-4 text-blue-800 shrink-0" />
            <span className="text-slate-700 font-medium">
              ¿Tienes un archivo Excel o CSV de <strong>Informe de Insumos</strong>? Puedes cargarlo para sincronizarlo al instante:
            </span>
          </div>

          <div className="flex items-center gap-2">
            <input
              type="file"
              ref={fileInputRef}
              onChange={handleFileUpload}
              accept=".xlsx, .xls, .csv"
              className="hidden"
            />
            <button
              type="button"
              disabled={isUploading}
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-blue-900 hover:bg-blue-800 text-white rounded-lg font-bold text-xs shadow-2xs transition-all cursor-pointer active:scale-95 disabled:opacity-50"
            >
              <Upload className="w-3.5 h-3.5" />
              {isUploading ? 'Procesando archivo...' : 'Cargar Informe de Insumos (.xlsx)'}
            </button>
          </div>
        </div>

        {uploadMsg && (
          <div className={`px-6 py-2 text-xs font-bold border-b ${
            uploadMsg.success ? 'bg-emerald-50 text-emerald-800 border-emerald-200' : 'bg-red-50 text-red-800 border-red-200'
          }`}>
            {uploadMsg.text}
          </div>
        )}

        {/* Body Container: Left List, Right Selection & Inclusion form */}
        <div className="flex-1 overflow-hidden grid grid-cols-1 md:grid-cols-12 min-h-0">
          
          {/* Left: Search & Insumos List (7 cols) */}
          <div className="md:col-span-7 flex flex-col border-r border-slate-200 overflow-hidden bg-slate-50/30">
            {/* Search and Filters */}
            <div className="p-4 border-b border-slate-200 space-y-2.5 bg-white">
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={search}
                  onChange={e => setSearch(e.target.value)}
                  placeholder="Buscar por código (MAT-001), descripción, material..."
                  className="w-full pl-9 pr-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600 transition-all font-medium placeholder:text-slate-400"
                />
              </div>

              {/* Filter Pills */}
              <div className="flex items-center gap-1.5 overflow-x-auto pb-1 text-[11px]">
                {[
                  { id: 'all', label: 'Todos' },
                  { id: 'MATERIALES', label: 'Materiales' },
                  { id: 'MANO DE OBRA', label: 'Mano de Obra' },
                  { id: 'EQUIPOS', label: 'Equipos' },
                  { id: 'SUBCONTRATOS', label: 'Subcontratos' }
                ].map(cat => (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setFilterTipo(cat.id)}
                    className={`px-2.5 py-1 rounded-lg font-bold transition-all whitespace-nowrap cursor-pointer ${
                      filterTipo === cat.id
                        ? 'bg-[#1a3560] text-white shadow-2xs'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    {cat.label}
                  </button>
                ))}
              </div>
            </div>

            {/* List */}
            <div className="flex-1 overflow-y-auto p-3 space-y-1.5 divide-y divide-slate-100">
              {filtered.length === 0 ? (
                <div className="p-8 text-center text-xs text-slate-500 space-y-2">
                  <p>No se encontraron insumos que coincidan con la búsqueda.</p>
                  <button
                    type="button"
                    onClick={() => setShowCustomEntry(true)}
                    className="text-blue-700 hover:underline font-bold"
                  >
                    + Diligenciar insumo manual personalizado
                  </button>
                </div>
              ) : (
                filtered.map(ins => {
                  const isSelected = selectedInsumo?.id === ins.id && !showCustomEntry;
                  return (
                    <div
                      key={ins.id}
                      onClick={() => handleSelectPreloaded(ins)}
                      className={`p-3 rounded-xl transition-all cursor-pointer border ${
                        isSelected
                          ? 'bg-blue-50/80 border-blue-400 shadow-xs ring-1 ring-blue-300'
                          : 'bg-white hover:bg-slate-50 border-slate-200 hover:border-slate-300'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-mono text-[10px] font-bold text-slate-500 bg-slate-100 px-1.5 py-0.5 rounded">
                              {ins.codigo}
                            </span>
                            <span className={`text-[10px] font-extrabold px-1.5 py-0.5 rounded ${
                              ins.tipo === 'MATERIALES' ? 'bg-blue-100 text-blue-800' :
                              ins.tipo === 'MANO DE OBRA' ? 'bg-amber-100 text-amber-800' :
                              ins.tipo === 'EQUIPOS' ? 'bg-purple-100 text-purple-800' :
                              'bg-emerald-100 text-emerald-800'
                            }`}>
                              {ins.tipo}
                            </span>
                            <span className="text-[10px] font-bold text-slate-400">
                              UM: {ins.um}
                            </span>
                          </div>
                          <p className="text-xs font-bold text-slate-900 mt-1 leading-snug">
                            {ins.nombre}
                          </p>
                        </div>

                        <div className="text-right shrink-0">
                          <span className="block font-mono text-xs font-black text-slate-800">
                            {fmtMoney(ins.precioRef)}
                          </span>
                          <span className="text-[9.5px] text-slate-400">Precio Ref.</span>
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            {/* Bottom button for custom entry */}
            <div className="p-3 border-t border-slate-200 bg-white">
              <button
                type="button"
                onClick={() => {
                  setSelectedInsumo(null);
                  setShowCustomEntry(true);
                  setSolCant('');
                  setUnitario('');
                  setJustificacion('');
                }}
                className={`w-full py-2 px-3 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                  showCustomEntry
                    ? 'bg-amber-50 text-amber-900 border-amber-300 ring-2 ring-amber-300'
                    : 'bg-slate-50 hover:bg-slate-100 text-slate-700 border-slate-200'
                }`}
              >
                <Plus className="w-3.5 h-3.5" />
                ¿El insumo no está en la lista? Ingresar insumo manual desde cero
              </button>
            </div>
          </div>

          {/* Right: Inclusion Form (5 cols) */}
          <div className="md:col-span-5 p-5 flex flex-col justify-between overflow-y-auto bg-white">
            {selectedInsumo || showCustomEntry ? (
              <form onSubmit={handleConfirmInclusion} className="space-y-4">
                <div className="pb-3 border-b border-slate-200">
                  <span className="text-[10.5px] font-extrabold uppercase tracking-wider text-blue-900 block mb-1">
                    Solicitud de Inclusión Presupuestal
                  </span>
                  <h4 className="text-sm font-black text-slate-900">
                    {showCustomEntry ? 'Nuevo Insumo Manual' : selectedInsumo?.nombre}
                  </h4>
                  {!showCustomEntry && selectedInsumo && (
                    <div className="flex items-center gap-2 mt-1 text-xs text-slate-500 font-mono">
                      <span>{selectedInsumo.codigo}</span>
                      <span>•</span>
                      <span>UM: {selectedInsumo.um}</span>
                      <span>•</span>
                      <span>Ref: {fmtMoney(selectedInsumo.precioRef)}</span>
                    </div>
                  )}
                </div>

                {/* If custom entry form */}
                {showCustomEntry && (
                  <div className="space-y-2.5 p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs">
                    <div>
                      <label className="block text-[11px] font-bold text-slate-700 mb-1">
                        Nombre completo del insumo:
                      </label>
                      <input
                        type="text"
                        required
                        value={customNombre}
                        onChange={e => setCustomNombre(e.target.value)}
                        placeholder="Ej: Pintura epóxica alto tráfico..."
                        className="w-full px-2.5 py-1.5 bg-white border border-slate-300 rounded-lg text-xs font-medium focus:ring-2 focus:ring-blue-600 focus:outline-none"
                      />
                    </div>

                    <div className="grid grid-cols-3 gap-2">
                      <div>
                        <label className="block text-[10px] font-bold text-slate-600 mb-1">Código:</label>
                        <input
                          type="text"
                          value={customCodigo}
                          onChange={e => setCustomCodigo(e.target.value)}
                          placeholder="OPCIONAL"
                          className="w-full px-2 py-1 bg-white border border-slate-300 rounded text-xs font-mono"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] font-bold text-slate-600 mb-1">Tipo:</label>
                        <select
                          value={customTipo}
                          onChange={e => setCustomTipo(e.target.value)}
                          className="w-full px-2 py-1 bg-white border border-slate-300 rounded text-xs"
                        >
                          <option value="MATERIALES">Materiales</option>
                          <option value="MANO DE OBRA">Mano de Obra</option>
                          <option value="EQUIPOS">Equipos</option>
                          <option value="SUBCONTRATOS">Subcontratos</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-[10px] font-bold text-slate-600 mb-1">Unidad (UM):</label>
                        <input
                          type="text"
                          value={customUm}
                          onChange={e => setCustomUm(e.target.value)}
                          placeholder="M3, KG, UN..."
                          className="w-full px-2 py-1 bg-white border border-slate-300 rounded text-xs text-center font-mono uppercase"
                        />
                      </div>
                    </div>
                  </div>
                )}

                {/* Quantities & Price */}
                <div className="grid grid-cols-2 gap-3 text-xs">
                  <div>
                    <label className="block font-bold text-slate-800 mb-1">
                      Cantidad a Solicitar: <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="number"
                      step="any"
                      required
                      min="0.01"
                      value={solCant}
                      onChange={e => setSolCant(e.target.value === '' ? '' : Number(e.target.value))}
                      placeholder="0.00"
                      className="w-full px-3 py-2 bg-emerald-50/50 border border-emerald-400 rounded-xl text-xs font-mono font-bold text-emerald-950 focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block font-bold text-slate-800 mb-1">
                      Precio Unitario Estimado:
                    </label>
                    <input
                      type="number"
                      step="any"
                      value={showCustomEntry ? customPrecio : unitario}
                      onChange={e => {
                        const val = e.target.value === '' ? '' : Number(e.target.value);
                        if (showCustomEntry) setCustomPrecio(val);
                        else setUnitario(val);
                      }}
                      placeholder="0.00"
                      className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs font-mono font-bold text-slate-900 focus:ring-2 focus:ring-blue-600 focus:outline-none"
                    />
                  </div>
                </div>

                {/* Total projected */}
                <div className="p-3 rounded-xl bg-blue-50/80 border border-blue-200 flex items-center justify-between">
                  <span className="text-xs font-bold text-blue-900">Total Proyectado Solicitado:</span>
                  <span className="font-mono text-sm font-black text-blue-950">
                    {fmtMoney((Number(solCant) || 0) * (Number(showCustomEntry ? customPrecio : unitario) || 0))}
                  </span>
                </div>

                {/* Justification Field (Requirement for budget inclusion) */}
                <div>
                  <label className="block text-xs font-bold text-slate-800 mb-1">
                    Justificación Técnica de Inclusión en Presupuesto: <span className="text-red-500">*</span>
                  </label>
                  <textarea
                    rows={3}
                    required
                    value={justificacion}
                    onChange={e => setJustificacion(e.target.value)}
                    placeholder="Describe por qué se requiere este insumo que no estaba contemplado en el presupuesto base..."
                    className="w-full p-2.5 bg-slate-50 border border-slate-300 rounded-xl text-xs text-slate-800 focus:bg-white focus:ring-2 focus:ring-blue-600 focus:outline-none leading-relaxed"
                  />
                  <p className="text-[10px] text-slate-500 mt-1">
                    * Este insumo quedará marcado como <strong>Inclusión Solicitada</strong> para validación por Control de Proyectos.
                  </p>
                </div>

                <div className="pt-2 flex items-center gap-2">
                  <button
                    type="submit"
                    className="flex-1 py-2.5 px-4 bg-[#1a3560] hover:bg-blue-950 text-white font-bold text-xs rounded-xl shadow-xs transition-all cursor-pointer active:scale-95 flex items-center justify-center gap-1.5"
                  >
                    <Plus className="w-4 h-4" />
                    Solicitar e Incluir en Proyección
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedInsumo(null);
                      setShowCustomEntry(false);
                    }}
                    className="py-2.5 px-3 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs rounded-xl transition-all cursor-pointer"
                  >
                    Cancelar
                  </button>
                </div>
              </form>
            ) : (
              <div className="h-full flex flex-col items-center justify-center text-center p-6 text-slate-400 space-y-3">
                <div className="p-4 rounded-2xl bg-slate-100 text-slate-400">
                  <PackagePlus className="w-8 h-8" />
                </div>
                <h5 className="font-bold text-slate-700 text-sm">Ningún insumo seleccionado</h5>
                <p className="text-xs text-slate-500 max-w-xs leading-relaxed">
                  Selecciona un insumo de la lista izquierda o haz clic en "Cargar Informe" para importar tu archivo Excel.
                </p>
              </div>
            )}
          </div>
        </div>

        {/* Footer info */}
        <div className="px-6 py-2.5 bg-slate-100/80 border-t border-slate-200 flex items-center justify-between text-[11px] text-slate-500">
          <span>AED Constructores · Sistema de Gestión Contractual</span>
          <span className="font-semibold text-slate-600">Catálogo sincronizado y persistido localmente</span>
        </div>

      </div>
    </div>
  );
};

