import React, { useState, useMemo } from 'react';
import {
  RequerimientoRecord,
  ObraSeleccionada,
  Budget,
  FlowStatus,
  AppView,
  TipoContratacionLicitacion
} from '../types';
import { OBRAS_DATA } from '../data/obras';
import {
  generateConsecutivoCodigo,
  getNextConsecutivoForObra,
  formatCodigoCompleto
} from '../data/seedRequerimientos';
import { fmtMoney } from '../utils/excelParser';
import {
  LayoutDashboard,
  Search,
  Filter,
  Plus,
  ArrowUpDown,
  Building2,
  Calendar,
  User,
  Clock,
  CheckCircle2,
  AlertTriangle,
  ChevronRight,
  ExternalLink,
  Copy,
  Trash2,
  Edit3,
  Layers,
  Sparkles,
  TrendingDown,
  TrendingUp,
  FileSpreadsheet,
  CheckCheck,
  Send,
  SlidersHorizontal,
  X,
  RefreshCw,
  FolderOpen,
  PackageCheck,
  Scale,
  FileSignature,
  Award
} from 'lucide-react';

interface Props {
  requerimientos: RequerimientoRecord[];
  activeRequerimientoId: string | null;
  onSelectRequerimiento: (req: RequerimientoRecord, targetView?: 'proyeccion' | 'edt' | 'comparativo' | 'comite' | 'minuta') => void;
  onCreateRequerimiento: (newReq: RequerimientoRecord) => void;
  onUpdateRequerimiento: (updatedReq: RequerimientoRecord) => void;
  onDeleteRequerimiento: (reqId: string) => void;
  onDuplicateRequerimiento: (req: RequerimientoRecord) => void;
  onNavigate: (view: AppView) => void;
  onOpenExportables?: (req: RequerimientoRecord) => void;
}

export const TableroRequerimientosView: React.FC<Props> = ({
  requerimientos,
  activeRequerimientoId,
  onSelectRequerimiento,
  onCreateRequerimiento,
  onUpdateRequerimiento,
  onDeleteRequerimiento,
  onDuplicateRequerimiento,
  onNavigate,
  onOpenExportables
}) => {
  // Filter & Search states
  const [searchTerm, setSearchTerm] = useState('');
  const [filterObra, setFilterObra] = useState<string>('all');
  const [filterStatus, setFilterStatus] = useState<string>('all');
  const [sortBy, setSortBy] = useState<'fecha' | 'codigo' | 'monto' | 'nombre'>('fecha');
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('desc');
  const [viewMode, setViewMode] = useState<'table' | 'cards'>('table');

  // Modal State for New / Edit Requirement
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingReqId, setEditingReqId] = useState<string | null>(null);

  // Form State (obra siempre debe seleccionarse del listado maestro OBRAS_DATA)
  const [formObraCodigo, setFormObraCodigo] = useState<string>('');
  const [formObraNombre, setFormObraNombre] = useState<string>('');
  const [formMacroProyecto, setFormMacroProyecto] = useState<string>('');
  const [formNombre, setFormNombre] = useState<string>('');
  const [formObjetoContrato, setFormObjetoContrato] = useState<string>('');
  const [formAlcance, setFormAlcance] = useState<string>('');
  const [formTipoContratacion, setFormTipoContratacion] = useState<TipoContratacionLicitacion>('TODO COSTO');
  const [formSolicitante, setFormSolicitante] = useState<string>('');
  const [formDescripcion, setFormDescripcion] = useState<string>('');
  const [formStatus, setFormStatus] = useState<FlowStatus>('draft');

  // Compute available unique projects strictly from official master catalog OBRAS_DATA
  const availableProjects = useMemo(() => {
    const list: Array<{ codigo: string; nombre: string; macro: string; etapa: string }> = [];
    OBRAS_DATA.forEach(macro => {
      macro.items.forEach(item => {
        list.push({
          codigo: item.cod,
          nombre: `${macro.nombre} - ${item.nombre}`,
          macro: macro.nombre,
          etapa: item.etapa
        });
      });
    });
    return list;
  }, []);

  // Form validity: Obra del listado maestro, Nombre, Objeto de Contrato y Alcance son obligatorios
  const isObraValidaEnMaestro = useMemo(() => {
    return availableProjects.some(p => p.codigo === formObraCodigo);
  }, [availableProjects, formObraCodigo]);

  const isFormValid = useMemo(() => {
    return Boolean(
      isObraValidaEnMaestro &&
      formNombre.trim() &&
      formObjetoContrato.trim() &&
      formAlcance.trim()
    );
  }, [isObraValidaEnMaestro, formNombre, formObjetoContrato, formAlcance]);

  // Compute Next Consecutive for selected Obra
  const computedNextSeq = useMemo(() => {
    if (!formObraCodigo) return 1;
    if (editingReqId) {
      const existing = requerimientos.find(r => r.id === editingReqId);
      if (existing && existing.obraCodigo === formObraCodigo) {
        return existing.consecutivoNumero || 1;
      }
    }
    return getNextConsecutivoForObra(requerimientos, formObraCodigo);
  }, [requerimientos, formObraCodigo, editingReqId]);

  const computedConsecutivoCodigo = useMemo(() => {
    if (!formObraCodigo) return 'SIN-OBRA';
    return generateConsecutivoCodigo(formObraCodigo, computedNextSeq);
  }, [formObraCodigo, computedNextSeq]);

  const computedCodigoCompleto = useMemo(() => {
    return formatCodigoCompleto(computedConsecutivoCodigo, formNombre || 'Nuevo Requerimiento');
  }, [computedConsecutivoCodigo, formNombre]);

  // Handle Project Change in Modal (strictly from OBRAS_DATA master list)
  const handleSelectProjectInForm = (codigo: string) => {
    setFormObraCodigo(codigo);
    const found = availableProjects.find(p => p.codigo === codigo);
    if (found) {
      setFormObraNombre(found.nombre);
      setFormMacroProyecto(found.macro);
    } else {
      setFormObraNombre('');
      setFormMacroProyecto('');
    }
  };

  // Open Modal for New Requirement
  const handleOpenNewModal = (defaultObra?: string) => {
    setEditingReqId(null);
    const candidate = defaultObra || (filterObra !== 'all' ? filterObra : '');
    const validCandidate = availableProjects.some(p => p.codigo === candidate) ? candidate : '';
    handleSelectProjectInForm(validCandidate);
    setFormNombre('');
    setFormObjetoContrato('');
    setFormAlcance('');
    setFormTipoContratacion('TODO COSTO');
    setFormSolicitante('');
    setFormDescripcion('');
    setFormStatus('draft');
    setIsModalOpen(true);
  };

  // Open Modal to Edit Metadata
  const handleOpenEditModal = (req: RequerimientoRecord) => {
    setEditingReqId(req.id);
    const inMaster = availableProjects.find(p => p.codigo === req.obraCodigo);
    if (inMaster) {
      setFormObraCodigo(inMaster.codigo);
      setFormObraNombre(inMaster.nombre);
      setFormMacroProyecto(inMaster.macro);
    } else {
      // Si el requerimiento tenía una obra fuera del listado maestro, obligar a elegir una oficial
      setFormObraCodigo('');
      setFormObraNombre('');
      setFormMacroProyecto('');
    }
    setFormNombre(req.nombre);
    setFormObjetoContrato(req.objetoContrato || '');
    setFormAlcance(req.alcance || '');
    setFormTipoContratacion(req.tipoContratacion || 'TODO COSTO');
    setFormSolicitante(req.solicitante);
    setFormDescripcion(req.descripcion || '');
    setFormStatus(req.flowStatus);
    setIsModalOpen(true);
  };

  // Save Modal Form
  const handleSaveModal = (e: React.FormEvent) => {
    e.preventDefault();
    if (!isFormValid) {
      alert('Por favor complete los campos obligatorios: Proyecto / Obra del listado maestro, Nombre, Objeto del Contrato y Alcance.');
      return;
    }

    const nowStr = new Date().toISOString().split('T')[0];

    if (editingReqId) {
      // Edit existing
      const existing = requerimientos.find(r => r.id === editingReqId);
      if (existing) {
        const obraChanged = existing.obraCodigo !== formObraCodigo;
        const nextSeq = obraChanged ? getNextConsecutivoForObra(requerimientos, formObraCodigo) : existing.consecutivoNumero;
        const nextCode = obraChanged ? generateConsecutivoCodigo(formObraCodigo, nextSeq) : existing.consecutivoCodigo;
        const updated: RequerimientoRecord = {
          ...existing,
          obraCodigo: formObraCodigo,
          obraNombre: formObraNombre,
          macroProyecto: formMacroProyecto,
          consecutivoNumero: nextSeq,
          consecutivoCodigo: nextCode,
          nombre: formNombre.trim(),
          codigoCompleto: formatCodigoCompleto(nextCode, formNombre.trim()),
          objetoContrato: formObjetoContrato.trim(),
          alcance: formAlcance.trim(),
          tipoContratacion: formTipoContratacion,
          solicitante: formSolicitante.trim(),
          descripcion: formDescripcion.trim(),
          flowStatus: formStatus,
          fechaActualizacion: nowStr
        };
        onUpdateRequerimiento(updated);
      }
    } else {
      // Create new requirement with auto-consecutive
      const newSeq = getNextConsecutivoForObra(requerimientos, formObraCodigo);
      const newConCode = generateConsecutivoCodigo(formObraCodigo, newSeq);
      const newReq: RequerimientoRecord = {
        id: `req-${Date.now()}`,
        obraCodigo: formObraCodigo,
        obraNombre: formObraNombre,
        macroProyecto: formMacroProyecto,
        consecutivoNumero: newSeq,
        consecutivoCodigo: newConCode,
        nombre: formNombre.trim(),
        codigoCompleto: formatCodigoCompleto(newConCode, formNombre.trim()),
        objetoContrato: formObjetoContrato.trim(),
        alcance: formAlcance.trim(),
        tipoContratacion: formTipoContratacion,
        descripcion: formDescripcion.trim(),
        solicitante: formSolicitante.trim() || 'Ing. Residente de Obra',
        fechaCreacion: nowStr,
        fechaActualizacion: nowStr,
        flowStatus: formStatus,
        paquetes: [
          {
            id: `pkg-${Date.now()}`,
            capIndex: '',
            itemBlocks: []
          }
        ],
        edtRows: [],
        planos: [],
        totalSolicitado: 0,
        totalProyeccionFinal: 0,
        totalSobrecosto: 0,
        totalAhorro: 0,
        insumosCount: 0,
        capitulosNombres: []
      };

      onCreateRequerimiento(newReq);
      // Automatically load and open in Proyeccion builder
      onSelectRequerimiento(newReq, 'proyeccion');
    }

    setIsModalOpen(false);
  };

  // Filtered and sorted requirements
  const filteredRequerimientos = useMemo(() => {
    return (requerimientos || []).filter(req => {
      if (!req) return false;
      const reqObra = String(req.obraCodigo || '');
      // Obra filter
      if (filterObra !== 'all' && reqObra.toLowerCase() !== filterObra.toLowerCase()) {
        return false;
      }
      // Status filter
      if (filterStatus !== 'all' && (req.flowStatus || 'draft') !== filterStatus) {
        return false;
      }
      // Search term
      if (searchTerm.trim() !== '') {
        const term = searchTerm.toLowerCase();
        const matchesCode = String(req.consecutivoCodigo || '').toLowerCase().includes(term);
        const matchesName = String(req.nombre || '').toLowerCase().includes(term);
        const matchesFull = String(req.codigoCompleto || '').toLowerCase().includes(term);
        const matchesObra = String(req.obraNombre || '').toLowerCase().includes(term);
        const matchesSol = String(req.solicitante || '').toLowerCase().includes(term);
        const matchesCap = (req.capitulosNombres || []).some(c => String(c || '').toLowerCase().includes(term));
        if (!matchesCode && !matchesName && !matchesFull && !matchesObra && !matchesSol && !matchesCap) {
          return false;
        }
      }
      return true;
    }).sort((a, b) => {
      let comparison = 0;
      if (sortBy === 'fecha') {
        const tA = new Date(a.fechaActualizacion || a.fechaCreacion || 0).getTime() || 0;
        const tB = new Date(b.fechaActualizacion || b.fechaCreacion || 0).getTime() || 0;
        comparison = tA - tB;
      } else if (sortBy === 'codigo') {
        comparison = String(a.consecutivoCodigo || '').localeCompare(String(b.consecutivoCodigo || ''));
      } else if (sortBy === 'monto') {
        comparison = (a.totalSolicitado || 0) - (b.totalSolicitado || 0);
      } else if (sortBy === 'nombre') {
        comparison = String(a.nombre || '').localeCompare(String(b.nombre || ''));
      }
      return sortOrder === 'desc' ? -comparison : comparison;
    });
  }, [requerimientos, filterObra, filterStatus, searchTerm, sortBy, sortOrder]);

  // Overall Statistics
  const stats = useMemo(() => {
    const list = Array.isArray(requerimientos) ? requerimientos.filter(Boolean) : [];
    const totalCount = list.length;
    const draftCount = list.filter(r => (r.flowStatus || 'draft') === 'draft').length;
    const sentCount = list.filter(r => r.flowStatus === 'sent').length;
    const approvedCount = list.filter(r => r.flowStatus === 'approved').length;
    const totalMonto = list.reduce((acc, r) => acc + (r.totalSolicitado || 0), 0);
    const totalSobrecostos = list.reduce((acc, r) => acc + (r.totalSobrecosto || 0), 0);
    const totalAhorros = list.reduce((acc, r) => acc + (r.totalAhorro || 0), 0);

    const uniqueProjectsCount = new Set(list.map(r => r.obraCodigo || '')).size;

    return {
      totalCount,
      draftCount,
      sentCount,
      approvedCount,
      totalMonto,
      totalSobrecostos,
      totalAhorros,
      uniqueProjectsCount
    };
  }, [requerimientos]);

  // Distinct Project List in existing requirements for the filter dropdown
  const filterProjectOptions = useMemo(() => {
    const map = new Map<string, string>();
    (requerimientos || []).forEach(r => {
      if (r && r.obraCodigo && !map.has(r.obraCodigo)) {
        map.set(r.obraCodigo, `${r.obraCodigo} - ${r.obraNombre || r.obraCodigo}`);
      }
    });
    return Array.from(map.entries()).map(([code, label]) => ({ code, label }));
  }, [requerimientos]);

  return (
    <div className="space-y-6 animate-fadeIn pb-16">
      {/* Top Banner Header */}
      <div className="bg-gradient-to-r from-slate-900 via-[#1a3560] to-slate-900 rounded-2xl p-6 sm:p-8 text-white shadow-xl border border-slate-800">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="space-y-2 max-w-3xl">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-amber-500/20 text-amber-300 border border-amber-500/30 text-xs font-bold">
              <LayoutDashboard className="w-3.5 h-3.5" />
              Base de Datos & Repositorio de Requerimientos AED
            </div>
            <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-white">
              Tablero de Control de Requerimientos de Obra
            </h1>
            <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
              Gestión centralizada de compras y proyecciones por proyecto. Cada requerimiento cuenta con su <strong>consecutivo formal de 3 dígitos</strong> (<code className="bg-slate-800 text-amber-400 px-1.5 py-0.5 rounded font-mono text-xs">[Proyecto]-[000]</code>) y su denominación específica para auditoría, control de sobrecostos y trazabilidad presupuestal.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => handleOpenNewModal()}
              className="inline-flex items-center gap-2 px-5 py-3.5 bg-amber-500 hover:bg-amber-400 text-slate-950 rounded-xl text-xs font-black transition-all shadow-lg active:scale-95 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              + Nuevo Requerimiento
            </button>
          </div>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-6 gap-3 sm:gap-4">
        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs flex flex-col justify-between">
          <div className="flex items-center justify-between text-slate-500 mb-1">
            <span className="text-[11px] font-bold uppercase tracking-wider">Total Registrados</span>
            <Layers className="w-4 h-4 text-blue-600" />
          </div>
          <div>
            <div className="text-2xl font-black text-slate-900">{stats.totalCount}</div>
            <span className="text-[10px] text-slate-500 font-medium">en {stats.uniqueProjectsCount} proyectos</span>
          </div>
        </div>

        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs flex flex-col justify-between">
          <div className="flex items-center justify-between text-amber-700 mb-1">
            <span className="text-[11px] font-bold uppercase tracking-wider">Borradores</span>
            <Clock className="w-4 h-4 text-amber-500" />
          </div>
          <div>
            <div className="text-2xl font-black text-amber-600">{stats.draftCount}</div>
            <span className="text-[10px] text-slate-500 font-medium">En elaboración de obra</span>
          </div>
        </div>

        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs flex flex-col justify-between">
          <div className="flex items-center justify-between text-blue-700 mb-1">
            <span className="text-[11px] font-bold uppercase tracking-wider">Enviados</span>
            <Send className="w-4 h-4 text-blue-500" />
          </div>
          <div>
            <div className="text-2xl font-black text-blue-600">{stats.sentCount}</div>
            <span className="text-[10px] text-slate-500 font-medium">Pendiente de aprobación</span>
          </div>
        </div>

        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs flex flex-col justify-between">
          <div className="flex items-center justify-between text-emerald-700 mb-1">
            <span className="text-[11px] font-bold uppercase tracking-wider">Aprobados</span>
            <CheckCircle2 className="w-4 h-4 text-emerald-500" />
          </div>
          <div>
            <div className="text-2xl font-black text-emerald-600">{stats.approvedCount}</div>
            <span className="text-[10px] text-slate-500 font-medium">En proceso de compra</span>
          </div>
        </div>

        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs flex flex-col justify-between col-span-2 lg:col-span-2">
          <div className="flex items-center justify-between text-slate-500 mb-1">
            <span className="text-[11px] font-bold uppercase tracking-wider">Monto Total Solicitado</span>
            <FileSpreadsheet className="w-4 h-4 text-[#1a3560]" />
          </div>
          <div>
            <div className="text-xl sm:text-2xl font-black text-[#1a3560] font-mono">
              {fmtMoney(stats.totalMonto)}
            </div>
            <div className="flex items-center gap-2 mt-1">
              {stats.totalSobrecostos > 0 && (
                <span className="text-[10px] font-bold text-red-600 bg-red-50 px-1.5 py-0.5 rounded">
                  Sobrecostos: {fmtMoney(stats.totalSobrecostos)}
                </span>
              )}
              {stats.totalAhorros > 0 && (
                <span className="text-[10px] font-bold text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded">
                  Ahorros: {fmtMoney(stats.totalAhorros)}
                </span>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Interactive Controls & Filters */}
      <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-xs space-y-3">
        <div className="flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3">
          {/* Search Box */}
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchTerm}
              onChange={e => setSearchTerm(e.target.value)}
              placeholder="Buscar por código (ej. K118-001), nombre de requerimiento, solicitante, capítulo..."
              className="w-full pl-9 pr-8 py-2 border border-slate-200 rounded-lg text-xs font-medium placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#1a3560] focus:border-transparent"
            />
            {searchTerm && (
              <button
                type="button"
                onClick={() => setSearchTerm('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Project & Status Filters */}
          <div className="flex items-center gap-2 flex-wrap sm:flex-nowrap">
            {/* Obra Filter */}
            <div className="flex items-center gap-1.5 min-w-[200px]">
              <Building2 className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              <select
                value={filterObra}
                onChange={e => setFilterObra(e.target.value)}
                className="w-full text-xs font-medium border border-slate-200 rounded-lg px-2.5 py-2 bg-slate-50 focus:outline-none focus:ring-2 focus:ring-[#1a3560]"
              >
                <option value="all">Todas las Obras / Proyectos ({stats.totalCount})</option>
                {filterProjectOptions.map(p => (
                  <option key={p.code} value={p.code}>
                    {p.label}
                  </option>
                ))}
              </select>
            </div>

            {/* Status Filter */}
            <div className="flex items-center gap-1.5 min-w-[150px]">
              <Filter className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              <select
                value={filterStatus}
                onChange={e => setFilterStatus(e.target.value)}
                className="w-full text-xs font-medium border border-slate-200 rounded-lg px-2.5 py-2 bg-slate-50 focus:outline-none focus:ring-2 focus:ring-[#1a3560]"
              >
                <option value="all">Todos los Estados</option>
                <option value="draft">🟡 Borradores ({stats.draftCount})</option>
                <option value="sent">🔵 Enviados ({stats.sentCount})</option>
                <option value="approved">🟢 Aprobados ({stats.approvedCount})</option>
                <option value="legalizado">🏆 Legalizados</option>
              </select>
            </div>

            {/* Sort Filter */}
            <div className="flex items-center gap-1">
              <select
                value={sortBy}
                onChange={e => setSortBy(e.target.value as any)}
                className="text-xs font-medium border border-slate-200 rounded-lg px-2 py-2 bg-slate-50 focus:outline-none"
              >
                <option value="fecha">Fecha</option>
                <option value="codigo">Código</option>
                <option value="monto">Monto</option>
                <option value="nombre">Nombre</option>
              </select>
              <button
                type="button"
                onClick={() => setSortOrder(prev => (prev === 'asc' ? 'desc' : 'asc'))}
                className="p-2 border border-slate-200 rounded-lg bg-slate-50 hover:bg-slate-100 text-slate-600"
                title={sortOrder === 'asc' ? 'Orden Ascendente' : 'Orden Descendente'}
              >
                <ArrowUpDown className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* View Mode Toggle */}
            <div className="flex items-center border border-slate-200 rounded-lg p-0.5 bg-slate-50">
              <button
                type="button"
                onClick={() => setViewMode('table')}
                className={`px-2 py-1.5 text-xs font-bold rounded-md transition-colors ${
                  viewMode === 'table'
                    ? 'bg-white text-[#1a3560] shadow-xs'
                    : 'text-slate-500 hover:text-slate-900'
                }`}
              >
                Tabla
              </button>
              <button
                type="button"
                onClick={() => setViewMode('cards')}
                className={`px-2 py-1.5 text-xs font-bold rounded-md transition-colors ${
                  viewMode === 'cards'
                    ? 'bg-white text-[#1a3560] shadow-xs'
                    : 'text-slate-500 hover:text-slate-900'
                }`}
              >
                Tarjetas
              </button>
            </div>
          </div>
        </div>

        {/* Active Filters summary tag */}
        {(filterObra !== 'all' || filterStatus !== 'all' || searchTerm.trim() !== '') && (
          <div className="flex items-center gap-2 pt-2 border-t border-slate-100 text-xs text-slate-500">
            <span>Filtros activos:</span>
            {filterObra !== 'all' && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-blue-50 text-blue-700 font-medium">
                Obra: {filterObra}
                <button type="button" onClick={() => setFilterObra('all')}>×</button>
              </span>
            )}
            {filterStatus !== 'all' && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-50 text-amber-700 font-medium">
                Estado: {filterStatus}
                <button type="button" onClick={() => setFilterStatus('all')}>×</button>
              </span>
            )}
            {searchTerm.trim() !== '' && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-slate-100 text-slate-700 font-medium">
                Texto: &quot;{searchTerm}&quot;
                <button type="button" onClick={() => setSearchTerm('')}>×</button>
              </span>
            )}
            <button
              type="button"
              onClick={() => {
                setFilterObra('all');
                setFilterStatus('all');
                setSearchTerm('');
              }}
              className="text-xs font-bold text-red-600 hover:underline ml-auto cursor-pointer"
            >
              Limpiar filtros
            </button>
          </div>
        )}
      </div>

      {/* Main Results Table / Cards */}
      {filteredRequerimientos.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center space-y-4 shadow-xs">
          <div className="w-12 h-12 rounded-full bg-slate-100 text-slate-400 flex items-center justify-center mx-auto">
            <Search className="w-6 h-6" />
          </div>
          <div className="space-y-1">
            <h3 className="text-base font-bold text-slate-800">No se encontraron requerimientos</h3>
            <p className="text-xs text-slate-500 max-w-md mx-auto">
              No hay requerimientos que coincidan con los filtros seleccionados. Puedes ajustar los términos de búsqueda o crear uno nuevo.
            </p>
          </div>
          <div className="pt-2">
            <button
              type="button"
              onClick={() => handleOpenNewModal()}
              className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#1a3560] text-white rounded-xl text-xs font-bold hover:bg-[#0f2340] transition-all shadow-xs cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Crear nuevo requerimiento
            </button>
          </div>
        </div>
      ) : viewMode === 'table' ? (
        <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-xs">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#1a3560] text-white font-bold tracking-wider uppercase text-[10px]">
                <tr>
                  <th className="py-3 px-4">Consecutivo & Nombre</th>
                  <th className="py-3 px-4">Proyecto / Obra</th>
                  <th className="py-3 px-4">Fecha & Solicitante</th>
                  <th className="py-3 px-4 text-center">Insumos</th>
                  <th className="py-3 px-4 text-right">Monto Solicitado</th>
                  <th className="py-3 px-4 text-center">Estado Flujo</th>
                  <th className="py-3 px-4 text-right">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredRequerimientos.map((req) => {
                  const isActive = req.id === activeRequerimientoId;
                  return (
                    <tr
                      key={req.id}
                      className={`hover:bg-blue-50/50 transition-colors ${
                        isActive ? 'bg-amber-50/50 border-l-4 border-l-amber-500' : ''
                      }`}
                    >
                      {/* Consecutivo & Nombre */}
                      <td className="py-3.5 px-4">
                        <div className="flex items-start gap-2.5">
                          <span className="inline-block px-2.5 py-1 rounded bg-[#1a3560] text-amber-300 font-mono font-bold text-[11px] shrink-0 shadow-2xs">
                            {req.consecutivoCodigo}
                          </span>
                          <div>
                            <div className="font-bold text-slate-900 text-xs line-clamp-1">
                              {req.nombre}
                            </div>
                            {req.objetoContrato && (
                              <div className="text-[10.5px] text-blue-900 font-semibold line-clamp-1 mt-0.5" title={`Objeto: ${req.objetoContrato}`}>
                                <span className="font-bold text-blue-950 uppercase text-[9.5px]">Objeto:</span> {req.objetoContrato}
                              </div>
                            )}
                            {req.alcance && (
                              <div className="text-[10px] text-slate-500 line-clamp-1 mt-0.5" title={`Alcance: ${req.alcance}`}>
                                <span className="font-bold text-slate-700 uppercase text-[9px]">Alcance:</span> {req.alcance}
                              </div>
                            )}
                            {req.capitulosNombres && req.capitulosNombres.length > 0 && (
                              <div className="flex flex-wrap gap-1 mt-1">
                                {(req.capitulosNombres || []).map((cap, cIdx) => (
                                  <span key={cIdx} className="text-[9px] font-bold px-1.5 py-0.2 rounded bg-slate-100 text-slate-600">
                                    {cap}
                                  </span>
                                ))}
                              </div>
                            )}
                          </div>
                        </div>
                      </td>

                      {/* Proyecto / Obra */}
                      <td className="py-3.5 px-4">
                        <div className="font-bold text-slate-800 text-xs">
                          {req.obraNombre}
                        </div>
                        <div className="text-[10px] text-slate-500 font-medium">
                          Macro: {req.macroProyecto} • Cod: {req.obraCodigo}
                        </div>
                      </td>

                      {/* Fecha & Solicitante */}
                      <td className="py-3.5 px-4 text-slate-600">
                        <div className="flex items-center gap-1 text-[11px] font-medium">
                          <Calendar className="w-3 h-3 text-slate-400" />
                          {req.fechaCreacion}
                        </div>
                        <div className="flex items-center gap-1 text-[10px] text-slate-500 mt-0.5">
                          <User className="w-3 h-3 text-slate-400" />
                          {req.solicitante}
                        </div>
                      </td>

                      {/* Insumos Count */}
                      <td className="py-3.5 px-4 text-center">
                        <span className="inline-block px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 font-bold text-[10px]">
                          {req.insumosCount || (req.paquetes || []).reduce((acc, p) => acc + (p?.itemBlocks || []).reduce((iAcc, b) => iAcc + (b?.insumos || []).length, 0), 0)} insumos
                        </span>
                      </td>

                      {/* Monto Solicitado */}
                      <td className="py-3.5 px-4 text-right">
                        <div className="font-mono font-black text-slate-900 text-xs">
                          {fmtMoney(req.totalSolicitado)}
                        </div>
                        {req.totalSobrecosto > 0 && (
                          <div className="text-[10px] font-bold text-red-600">
                            Sobrecosto: +{fmtMoney(req.totalSobrecosto)}
                          </div>
                        )}
                        {req.totalAhorro > 0 && (
                          <div className="text-[10px] font-bold text-emerald-600">
                            Ahorro: -{fmtMoney(req.totalAhorro)}
                          </div>
                        )}
                      </td>

                      {/* Estado */}
                      <td className="py-3.5 px-4 text-center">
                        {(req.flowStatus === 'legalizado' || req.contratacionStatus === 'legalizado' || req.minutaContrato?.estadoMinuta === 'legalizado') ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-black bg-purple-100 text-purple-900 border border-purple-300">
                            <Award className="w-3 h-3 text-purple-700" />
                            Legalizado
                          </span>
                        ) : req.flowStatus === 'approved' ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-200">
                            <CheckCircle2 className="w-3 h-3" />
                            Aprobado
                          </span>
                        ) : req.flowStatus === 'sent' ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-bold bg-blue-100 text-blue-800 border border-blue-200">
                            <Send className="w-3 h-3" />
                            Enviado a Control
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800 border border-amber-200">
                            <Clock className="w-3 h-3" />
                            Borrador
                          </span>
                        )}
                      </td>

                      {/* Acciones */}
                      <td className="py-3.5 px-4 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          {(req.contratacionStatus === 'approved' || req.contratacionStatus === 'legalizado') && onOpenExportables && (
                            <button
                              type="button"
                              onClick={() => onOpenExportables(req)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg text-xs font-bold transition-all shadow-xs active:scale-95 cursor-pointer"
                              title="Exportables para proponentes (Términos de Referencia PDF y Plantilla Excel)"
                            >
                              <PackageCheck className="w-3.5 h-3.5" />
                              Exportables
                            </button>
                          )}

                          {(req.contratacionStatus === 'approved' || req.contratacionStatus === 'legalizado') && (
                            <button
                              type="button"
                              onClick={() => onSelectRequerimiento(req, 'comparativo')}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-[#002060] hover:bg-[#0f3d32] text-white rounded-lg text-xs font-bold transition-all shadow-xs active:scale-95 cursor-pointer"
                              title="Abrir Cuadro Comparativo de Ofertas y Proponentes (Paso 4)"
                            >
                              <Scale className="w-3.5 h-3.5 text-amber-300" />
                              Comparativo
                            </button>
                          )}

                          {(req.contratacionStatus === 'approved' || req.contratacionStatus === 'legalizado' || req.cuadroComparativo) && (
                            <button
                              type="button"
                              onClick={() => onSelectRequerimiento(req, 'comite')}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-amber-500 hover:bg-amber-400 text-slate-950 rounded-lg text-xs font-black transition-all shadow-xs active:scale-95 cursor-pointer"
                              title="Abrir en Comité de Contratación por Semana (Paso 5 - Todos los Jueves)"
                            >
                              <Award className="w-3.5 h-3.5 text-slate-950" />
                              Comité
                            </button>
                          )}

                          {(req.contratacionStatus === 'approved' || req.contratacionStatus === 'legalizado' || req.cuadroComparativo) && (
                            <button
                              type="button"
                              onClick={() => onSelectRequerimiento(req, 'minuta')}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-purple-800 hover:bg-purple-700 text-white rounded-lg text-xs font-bold transition-all shadow-xs active:scale-95 cursor-pointer"
                              title="Abrir Elaboración de Minuta y Checklist de Legalización (Paso 6)"
                            >
                              <FileSignature className="w-3.5 h-3.5 text-amber-300" />
                              Minuta
                            </button>
                          )}

                          <button
                            type="button"
                            onClick={() => onSelectRequerimiento(req, 'proyeccion')}
                            className="inline-flex items-center gap-1 px-3 py-1.5 bg-[#1a3560] hover:bg-[#0f2340] text-white rounded-lg text-xs font-bold transition-all shadow-xs active:scale-95 cursor-pointer"
                            title="Abrir y editar en el flujo de solicitud"
                          >
                            <FolderOpen className="w-3.5 h-3.5" />
                            Abrir
                          </button>

                          <button
                            type="button"
                            onClick={() => handleOpenEditModal(req)}
                            className="p-1.5 text-slate-500 hover:text-slate-800 hover:bg-slate-100 rounded-lg transition-colors"
                            title="Editar nombre y metadatos"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>

                          <button
                            type="button"
                            onClick={() => onDuplicateRequerimiento(req)}
                            className="p-1.5 text-slate-500 hover:text-slate-800 hover:bg-slate-100 rounded-lg transition-colors"
                            title="Duplicar requerimiento con nuevo consecutivo"
                          >
                            <Copy className="w-3.5 h-3.5" />
                          </button>

                          <button
                            type="button"
                            onClick={() => {
                              if (confirm(`¿Estás seguro de eliminar el requerimiento ${req.consecutivoCodigo} (${req.nombre})?`)) {
                                onDeleteRequerimiento(req.id);
                              }
                            }}
                            className="p-1.5 text-red-500 hover:text-red-700 hover:bg-red-50 rounded-lg transition-colors"
                            title="Eliminar requerimiento"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        /* Cards View */
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredRequerimientos.map((req) => {
            const isActive = req.id === activeRequerimientoId;
            return (
              <div
                key={req.id}
                className={`bg-white rounded-2xl border p-5 shadow-xs flex flex-col justify-between transition-all hover:shadow-md ${
                  isActive
                    ? 'border-amber-500 ring-2 ring-amber-400/20'
                    : 'border-slate-200 hover:border-slate-300'
                }`}
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-block px-2.5 py-1 rounded bg-[#1a3560] text-amber-300 font-mono font-black text-xs">
                      {req.consecutivoCodigo}
                    </span>
                    {(req.flowStatus === 'legalizado' || req.contratacionStatus === 'legalizado' || req.minutaContrato?.estadoMinuta === 'legalizado') ? (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-black bg-purple-100 text-purple-900">
                        <Award className="w-3 h-3" /> Legalizado
                      </span>
                    ) : req.flowStatus === 'approved' ? (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800">
                        <CheckCircle2 className="w-3 h-3" /> Aprobado
                      </span>
                    ) : req.flowStatus === 'sent' ? (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-100 text-blue-800">
                        <Send className="w-3 h-3" /> Enviado a Control
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800">
                        <Clock className="w-3 h-3" /> Borrador
                      </span>
                    )}
                  </div>

                  <div>
                    <h3 className="text-sm font-bold text-slate-900 line-clamp-2 leading-snug">
                      {req.nombre}
                    </h3>
                    {req.objetoContrato && (
                      <div className="mt-1.5 p-2 bg-blue-50/70 border border-blue-200/60 rounded-lg text-[11px] text-blue-950">
                        <span className="font-extrabold text-blue-900 uppercase text-[9.5px] block">Objeto del Contrato:</span>
                        <p className="line-clamp-2 mt-0.5 font-medium">{req.objetoContrato}</p>
                      </div>
                    )}
                    {req.alcance && (
                      <div className="mt-1 text-[10.5px] text-slate-600 line-clamp-2" title={req.alcance}>
                        <span className="font-bold text-purple-900 uppercase text-[9.5px]">Alcance: </span>
                        {req.alcance}
                      </div>
                    )}
                  </div>

                  <div className="bg-slate-50 p-2.5 rounded-xl border border-slate-100 space-y-1 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="text-slate-500 font-medium">Proyecto:</span>
                      <strong className="text-slate-800">{req.obraNombre}</strong>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-slate-500 font-medium">Solicitante:</span>
                      <span className="text-slate-700 truncate max-w-[150px]">{req.solicitante}</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-slate-500 font-medium">Fecha:</span>
                      <span className="text-slate-700">{req.fechaCreacion}</span>
                    </div>
                  </div>

                  <div className="pt-1 flex items-center justify-between">
                    <div>
                      <span className="text-[10px] text-slate-500 uppercase font-bold block">Total Solicitado</span>
                      <strong className="text-sm font-mono font-black text-[#1a3560]">
                        {fmtMoney(req.totalSolicitado)}
                      </strong>
                    </div>
                    {req.totalSobrecosto > 0 && (
                      <div className="text-right">
                        <span className="text-[10px] text-red-500 uppercase font-bold block">Sobrecosto</span>
                        <strong className="text-xs font-mono font-bold text-red-600">
                          +{fmtMoney(req.totalSobrecosto)}
                        </strong>
                      </div>
                    )}
                  </div>
                </div>

                <div className="pt-4 border-t border-slate-100 mt-4 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => handleOpenEditModal(req)}
                      className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg"
                      title="Editar metadatos"
                    >
                      <Edit3 className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDuplicateRequerimiento(req)}
                      className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg"
                      title="Duplicar"
                    >
                      <Copy className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (confirm(`¿Eliminar ${req.consecutivoCodigo}?`)) {
                          onDeleteRequerimiento(req.id);
                        }
                      }}
                      className="p-1.5 text-red-400 hover:text-red-700 hover:bg-red-50 rounded-lg"
                      title="Eliminar"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>

                  <div className="flex items-center gap-2">
                    {(req.contratacionStatus === 'approved') && onOpenExportables && (
                      <button
                        type="button"
                        onClick={() => onOpenExportables(req)}
                        className="inline-flex items-center gap-1.5 px-3 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-bold shadow-xs cursor-pointer active:scale-95"
                        title="Exportables para proponentes (Términos de Referencia PDF y Plantilla Excel)"
                      >
                        <PackageCheck className="w-3.5 h-3.5" />
                        Exportables
                      </button>
                    )}

                    {(req.contratacionStatus === 'approved' || req.contratacionStatus === 'legalizado') && (
                      <button
                        type="button"
                        onClick={() => onSelectRequerimiento(req, 'comparativo')}
                        className="inline-flex items-center gap-1.5 px-3 py-2 bg-[#002060] hover:bg-[#0f3d32] text-white rounded-xl text-xs font-bold shadow-xs cursor-pointer active:scale-95"
                        title="Abrir Cuadro Comparativo de Ofertas y Proponentes (Paso 4)"
                      >
                        <Scale className="w-3.5 h-3.5 text-amber-300" />
                        Comparativo
                      </button>
                    )}

                    {(req.contratacionStatus === 'approved' || req.contratacionStatus === 'legalizado' || req.cuadroComparativo) && (
                      <button
                        type="button"
                        onClick={() => onSelectRequerimiento(req, 'minuta')}
                        className="inline-flex items-center gap-1.5 px-3 py-2 bg-purple-800 hover:bg-purple-700 text-white rounded-xl text-xs font-bold shadow-xs cursor-pointer active:scale-95"
                        title="Abrir Elaboración de Minuta y Checklist de Legalización (Paso 5)"
                      >
                        <FileSignature className="w-3.5 h-3.5 text-amber-300" />
                        Minuta
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => onSelectRequerimiento(req, 'proyeccion')}
                      className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#1a3560] hover:bg-[#0f2340] text-white rounded-xl text-xs font-bold shadow-xs cursor-pointer active:scale-95"
                    >
                      <FolderOpen className="w-3.5 h-3.5" />
                      Abrir Flujo
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Modal: Create or Edit Requirement */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl max-w-xl w-full shadow-2xl border border-slate-200 overflow-hidden animate-scaleIn">
            <div className="bg-[#1a3560] p-5 text-white flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-amber-500/20 text-amber-300 flex items-center justify-center font-bold">
                  {editingReqId ? <Edit3 className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
                </div>
                <div>
                  <h3 className="text-base font-bold">
                    {editingReqId ? 'Editar Requerimiento' : 'Crear Nuevo Requerimiento'}
                  </h3>
                  <p className="text-[11px] text-slate-300">
                    Nomenclatura oficial: [Proyecto]-[000] - [Nombre]
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="text-slate-300 hover:text-white p-1 rounded-lg hover:bg-white/10"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveModal} className="p-6 space-y-4">
              {/* Generated Identification Preview */}
              <div className="bg-amber-50 border border-amber-200 rounded-xl p-3.5">
                <span className="text-[10px] font-bold uppercase tracking-wider text-amber-900 block mb-1">
                  Código y Denominación Oficial Generada:
                </span>
                <div className="text-xs sm:text-sm font-bold text-slate-900 font-mono flex items-center gap-2">
                  <span className="bg-[#1a3560] text-amber-300 px-2 py-0.5 rounded text-xs">
                    {computedConsecutivoCodigo}
                  </span>
                  <span className="truncate">
                    - {formNombre.trim() || '<Nombre del requerimiento>'}
                  </span>
                </div>
              </div>

              {/* Project Selection (strictly from official OBRAS_DATA master catalog, editable on create & edit) */}
              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
                  1. Seleccionar Proyecto / Obra (Listado Maestro): <span className="text-red-500">* (Obligatorio)</span>
                </label>
                <select
                  required
                  value={formObraCodigo}
                  onChange={e => handleSelectProjectInForm(e.target.value)}
                  className={`w-full text-xs font-medium border rounded-lg px-3 py-2.5 bg-white focus:outline-none focus:ring-2 focus:ring-[#1a3560] ${
                    !isObraValidaEnMaestro ? 'border-amber-400 bg-amber-50/40' : 'border-slate-300'
                  }`}
                >
                  <option value="">— Selecciona una obra del listado maestro —</option>
                  {OBRAS_DATA.map(macro => (
                    <optgroup key={macro.codigo} label={`${macro.nombre} (${macro.codigo})`}>
                      {macro.items.map(item => (
                        <option key={item.cod} value={item.cod}>
                          [{item.cod}] {macro.nombre} - {item.nombre} ({item.etapa})
                        </option>
                      ))}
                    </optgroup>
                  ))}
                </select>
                <p className="text-[10px] text-slate-500 mt-1">
                  El consecutivo numérico y el logo oficial de las plantillas de Excel se asignan automáticamente según la obra seleccionada del listado maestro.
                </p>
              </div>

              {/* Requirement Name */}
              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
                  2. Nombre del Requerimiento: <span className="text-red-500">* (Obligatorio)</span>
                </label>
                <input
                  type="text"
                  required
                  value={formNombre}
                  onChange={e => setFormNombre(e.target.value)}
                  placeholder="Ej: Cimentación Profunda y Concretos Estructurales"
                  className="w-full text-xs font-medium border border-slate-300 rounded-lg px-3 py-2.5 bg-white focus:outline-none focus:ring-2 focus:ring-[#1a3560]"
                />
              </div>

              {/* Objeto del Contrato (MANDATORY) */}
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-xs font-bold text-slate-700 uppercase">
                    3. Objeto del Contrato: <span className="text-red-500">* (Obligatorio)</span>
                  </label>
                  <span className="text-[10px] text-blue-700 font-bold bg-blue-50 px-2 py-0.5 rounded border border-blue-200">
                    Requerido para Términos y Minuta
                  </span>
                </div>
                <textarea
                  rows={2}
                  required
                  value={formObjetoContrato}
                  onChange={e => setFormObjetoContrato(e.target.value)}
                  placeholder="Definición jurídica del contrato. Ej: Contratar a todo costo el suministro, transporte y vaciado de concreto estructural y acero de refuerzo para la cimentación..."
                  className={`w-full text-xs font-medium border rounded-lg p-2.5 bg-white focus:outline-none focus:ring-2 focus:ring-[#1a3560] transition-colors ${
                    !formObjetoContrato.trim()
                      ? 'border-amber-400 bg-amber-50/30'
                      : 'border-slate-300'
                  }`}
                />
                <p className="text-[10px] text-slate-500 mt-0.5">
                  Este objeto contractual se heredará automáticamente en el Cuadro Comparativo, Términos de Referencia y la Minuta Oficial.
                </p>
              </div>

              {/* Alcance del Contrato (MANDATORY) */}
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-xs font-bold text-slate-700 uppercase">
                    4. Alcance del Contrato: <span className="text-red-500">* (Obligatorio)</span>
                  </label>
                  <span className="text-[10px] text-purple-700 font-bold bg-purple-50 px-2 py-0.5 rounded border border-purple-200">
                    Requerido para Proyección
                  </span>
                </div>
                <textarea
                  rows={3}
                  required
                  value={formAlcance}
                  onChange={e => setFormAlcance(e.target.value)}
                  placeholder="Límites, frentes de obra y actividades específicas comprendidas. Ej: Incluye excavaciones, descabece de pilotes, suministro de formaleta, colocación de acero y vaciado según planos vigentes..."
                  className={`w-full text-xs font-medium border rounded-lg p-2.5 bg-white focus:outline-none focus:ring-2 focus:ring-[#1a3560] transition-colors ${
                    !formAlcance.trim()
                      ? 'border-amber-400 bg-amber-50/30'
                      : 'border-slate-300'
                  }`}
                />
                <p className="text-[10px] text-slate-500 mt-0.5">
                  Delimita con precisión el alcance técnico y las responsabilidades del contratista.
                </p>
              </div>

              {/* Tipo de Contratación (Define automáticamente la Plantilla de Licitación) */}
              <div className="bg-blue-50/70 border border-blue-200 rounded-xl p-3.5 space-y-2">
                <div className="flex items-center justify-between">
                  <label className="block text-xs font-bold text-[#1a3560] uppercase">
                    5. Tipo de Contratación (Plantilla de Licitación): <span className="text-red-500">*</span>
                  </label>
                  <span className="text-[10px] text-emerald-800 font-bold bg-emerald-100 px-2 py-0.5 rounded border border-emerald-200">
                    Auto-selecciona Excel de Compras
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  {([
                    {
                      value: 'TODO COSTO' as TipoContratacionLicitacion,
                      title: 'TODO COSTO',
                      desc: 'PLANTILLA_LICITACION - TODO COSTO.xlsx'
                    },
                    {
                      value: 'MANO DE OBRA' as TipoContratacionLicitacion,
                      title: 'MANO DE OBRA',
                      desc: 'PLANTILLA_LICITACION - MANO DE OBRA.xlsx'
                    },
                    {
                      value: 'SUM+INST' as TipoContratacionLicitacion,
                      title: 'SUMINISTRO + INSTALACIÓN',
                      desc: 'PLANTILLA_LICITACION - SUM+INST.xlsx'
                    }
                  ]).map(opt => {
                    const active = formTipoContratacion === opt.value;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => setFormTipoContratacion(opt.value)}
                        className={`p-2.5 rounded-lg border text-left transition-all cursor-pointer ${
                          active
                            ? 'bg-[#1a3560] text-white border-[#1a3560] shadow-xs ring-2 ring-amber-400'
                            : 'bg-white text-slate-700 border-slate-300 hover:border-blue-400 hover:bg-blue-50/50'
                        }`}
                      >
                        <div className="text-[11px] font-black tracking-wide">{opt.title}</div>
                        <div className={`text-[9.5px] font-mono truncate mt-0.5 ${active ? 'text-amber-200' : 'text-slate-500'}`}>
                          {opt.desc}
                        </div>
                      </button>
                    );
                  })}
                </div>
                <p className="text-[10px] text-slate-600">
                  Al exportar los documentos para Compras, el aplicativo tomará automáticamente esta plantilla oficial y la diligenciará con los datos e insumos del requerimiento, lista para enviar al proveedor.
                </p>
              </div>

              {/* Solicitante y Estado */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
                    Solicitante / Ingeniero:
                  </label>
                  <input
                    type="text"
                    value={formSolicitante}
                    onChange={e => setFormSolicitante(e.target.value)}
                    placeholder="Ej: Ing. Residente de Obra"
                    className="w-full text-xs font-medium border border-slate-300 rounded-lg px-3 py-2 bg-white focus:outline-none focus:ring-2 focus:ring-[#1a3560]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
                    Estado Inicial:
                  </label>
                  <select
                    value={formStatus}
                    onChange={e => setFormStatus(e.target.value as FlowStatus)}
                    className="w-full text-xs font-medium border border-slate-300 rounded-lg px-3 py-2 bg-white focus:outline-none focus:ring-2 focus:ring-[#1a3560]"
                  >
                    <option value="draft">🟡 Borrador (En creación)</option>
                    <option value="sent">🔵 Enviado (En revisión)</option>
                    <option value="approved">🟢 Aprobado (Autorizado)</option>
                  </select>
                </div>
              </div>

              {/* Description (Optional notes) */}
              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
                  Observaciones Generales Complementarias:
                </label>
                <textarea
                  rows={2}
                  value={formDescripcion}
                  onChange={e => setFormDescripcion(e.target.value)}
                  placeholder="Notas adicionales o condiciones especiales de entrega..."
                  className="w-full text-xs font-medium border border-slate-300 rounded-lg p-2.5 bg-white focus:outline-none focus:ring-2 focus:ring-[#1a3560]"
                />
              </div>

              {/* Validation Warning Alert if invalid */}
              {!isFormValid && (
                <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl flex items-center gap-2 text-xs text-amber-900 animate-fade-in">
                  <span className="font-bold text-amber-700">⚠️ Requisitos pendientes para activar el botón:</span>
                  <div className="flex flex-wrap gap-1.5 font-bold text-[11px]">
                    {!isObraValidaEnMaestro && (
                      <span className="px-1.5 py-0.5 bg-red-100 text-red-800 rounded">Proyecto / Obra del Listado Maestro</span>
                    )}
                    {!formNombre.trim() && (
                      <span className="px-1.5 py-0.5 bg-red-100 text-red-800 rounded">Nombre</span>
                    )}
                    {!formObjetoContrato.trim() && (
                      <span className="px-1.5 py-0.5 bg-red-100 text-red-800 rounded">Objeto del Contrato</span>
                    )}
                    {!formAlcance.trim() && (
                      <span className="px-1.5 py-0.5 bg-red-100 text-red-800 rounded">Alcance del Contrato</span>
                    )}
                  </div>
                </div>
              )}

              {/* Footer Actions */}
              <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
                <div className="text-[11px] text-slate-500">
                  {isFormValid ? (
                    <span className="text-emerald-700 font-bold flex items-center gap-1">
                      ✓ Todos los campos obligatorios completos
                    </span>
                  ) : (
                    <span className="text-amber-700 font-semibold">
                      * Diligencie los campos obligatorios para activar
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setIsModalOpen(false)}
                    className="px-4 py-2 border border-slate-200 text-slate-700 rounded-xl text-xs font-bold hover:bg-slate-50 cursor-pointer"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    disabled={!isFormValid}
                    className={`px-5 py-2.5 rounded-xl text-xs font-black shadow-xs transition-all flex items-center gap-1.5 ${
                      isFormValid
                        ? 'bg-[#1a3560] hover:bg-[#0f2340] text-white cursor-pointer active:scale-95 shadow-blue-900/20'
                        : 'bg-slate-200 text-slate-400 cursor-not-allowed border border-slate-300'
                    }`}
                    title={!isFormValid ? 'Diligencie Nombre, Objeto de Contrato y Alcance para habilitar este botón' : ''}
                  >
                    {editingReqId ? 'Guardar Cambios' : 'Crear e Iniciar Proyección'}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
