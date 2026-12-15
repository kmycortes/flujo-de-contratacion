import React from 'react';
import { ObraSeleccionada, AppView } from '../types';
import { FileSpreadsheet, Send, ClipboardList, LayoutDashboard, Scale, FileSignature, Users, Building2 } from 'lucide-react';

interface Props {
  currentView: AppView;
  onNavigate: (view: AppView) => void;
  obra?: ObraSeleccionada | null;
  budgetLoaded: boolean;
  reqApproved: boolean;
  totalRequerimientosCount?: number;
}

export const Navbar: React.FC<Props> = ({
  currentView,
  onNavigate,
  obra,
  budgetLoaded,
  reqApproved,
  totalRequerimientosCount = 0,
}) => {
  return (
    <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-md border-b border-slate-200">
      <div className="max-w-[1700px] mx-auto px-3 sm:px-6">
        <div className="flex items-center justify-between h-16 gap-3">
          {/* Logo & title */}
          <div
            className="flex items-center gap-2.5 cursor-pointer group shrink-0"
            onClick={() => onNavigate('tablero')}
          >
            <div className="w-9 h-9 rounded-xl bg-white border border-slate-200 p-1 flex items-center justify-center shadow-xs group-hover:border-blue-300 transition-colors">
              <img
                src="/aed-logo.png"
                alt="AED Constructores"
                className="w-full h-full object-contain"
              />
            </div>
            <div className="leading-tight">
              <h1 className="text-xs sm:text-sm font-black text-[#1a3560] tracking-tight whitespace-nowrap">
                FLUJO DE CONTRATACIÓN
              </h1>
              <p className="text-[10px] text-slate-500 hidden md:block">
                AED Constructores
              </p>
            </div>
          </div>

          {/* Single centralized navigation bar for all modules */}
          <nav className="flex items-center gap-1 overflow-x-auto py-1">
            <button
              type="button"
              onClick={() => onNavigate('tablero')}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-bold transition-all whitespace-nowrap cursor-pointer ${
                currentView === 'tablero'
                  ? 'bg-amber-50 text-amber-900 ring-1 ring-amber-300 shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
              }`}
            >
              <LayoutDashboard className="w-3.5 h-3.5 text-amber-600" />
              Tablero
              {totalRequerimientosCount > 0 && (
                <span className="px-1.5 py-0.2 rounded-full text-[9px] bg-amber-200 text-amber-900 font-extrabold">
                  {totalRequerimientosCount}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => onNavigate('portada')}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-bold transition-all whitespace-nowrap cursor-pointer ${
                currentView === 'portada'
                  ? 'bg-blue-50 text-[#1a3560] ring-1 ring-blue-200 shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
              }`}
            >
              <Building2 className="w-3.5 h-3.5 text-slate-500" />
              Obras
            </button>

            <button
              type="button"
              onClick={() => onNavigate('cargar')}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-bold transition-all whitespace-nowrap cursor-pointer ${
                currentView === 'cargar'
                  ? 'bg-blue-50 text-[#1a3560] ring-1 ring-blue-200 shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
              }`}
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              1. Presupuesto
            </button>

            <button
              type="button"
              onClick={() => onNavigate('requerimiento')}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-bold transition-all whitespace-nowrap cursor-pointer ${
                currentView === 'requerimiento'
                  ? 'bg-blue-50 text-[#1a3560] ring-1 ring-blue-200 shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
              }`}
            >
              <Send className="w-3.5 h-3.5" />
              2. Solicitud
              {budgetLoaded && (
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
              )}
            </button>

            <button
              type="button"
              onClick={() => onNavigate('edt')}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-bold transition-all whitespace-nowrap cursor-pointer ${
                currentView === 'edt'
                  ? 'bg-blue-50 text-[#1a3560] ring-1 ring-blue-200 shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
              }`}
            >
              <ClipboardList className="w-3.5 h-3.5" />
              3. Requerimiento
              {reqApproved && (
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
              )}
            </button>

            <button
              type="button"
              onClick={() => onNavigate('comparativo')}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-bold transition-all whitespace-nowrap cursor-pointer ${
                currentView === 'comparativo'
                  ? 'bg-blue-50 text-[#1a3560] ring-1 ring-blue-200 shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
              }`}
              title="Paso 4: Cuadro Comparativo de Ofertas y Selección de Proponentes"
            >
              <Scale className="w-3.5 h-3.5 text-blue-600" />
              4. Comparativo
            </button>

            <button
              type="button"
              onClick={() => onNavigate('comite')}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-bold transition-all whitespace-nowrap cursor-pointer ${
                currentView === 'comite'
                  ? 'bg-amber-50 text-amber-900 ring-1 ring-amber-300 shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
              }`}
              title="Paso 5: Comité de Contratación por Semana (Todos los Jueves)"
            >
              <Users className="w-3.5 h-3.5 text-amber-600" />
              5. Comité
            </button>

            <button
              type="button"
              onClick={() => onNavigate('minuta')}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-bold transition-all whitespace-nowrap cursor-pointer ${
                currentView === 'minuta'
                  ? 'bg-blue-50 text-[#1a3560] ring-1 ring-blue-200 shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
              }`}
              title="Paso 6: Elaboración de Minuta y Checklist Excluyente de Legalización"
            >
              <FileSignature className="w-3.5 h-3.5 text-emerald-600" />
              6. Minuta
            </button>
          </nav>

          {/* Cuadro compacto permanente del estado de presupuesto de la obra activa */}
          <button
            type="button"
            onClick={() => onNavigate(obra ? 'cargar' : 'portada')}
            className={`hidden xl:inline-flex items-center gap-2 px-2.5 py-1.5 rounded-xl border text-[11px] font-bold transition-all shrink-0 cursor-pointer ${
              !obra
                ? 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100'
                : budgetLoaded
                ? 'bg-emerald-50 border-emerald-200 text-emerald-900 hover:bg-emerald-100'
                : 'bg-amber-50 border-amber-300 text-amber-900 hover:bg-amber-100'
            }`}
            title={
              !obra
                ? 'Sin obra activa seleccionada — clic para seleccionar obra'
                : budgetLoaded
                ? `Obra activa ${obra.nombreObra} (${obra.codigo}) tiene presupuesto asignado`
                : `Obra activa ${obra.nombreObra} (${obra.codigo}) NO tiene presupuesto asignado — clic para cargar`
            }
          >
            <span
              className={`w-2 h-2 rounded-full shrink-0 ${
                !obra ? 'bg-slate-400' : budgetLoaded ? 'bg-emerald-500' : 'bg-amber-500'
              }`}
            />
            {obra ? (
              <span className="max-w-[210px] truncate">
                <span className="font-mono font-black">{obra.codigo}</span> · {obra.nombreObra}
              </span>
            ) : (
              <span>Sin obra activa</span>
            )}
            {obra && (
              <span
                className={`px-1.5 py-0.5 rounded text-[9.5px] font-black uppercase ${
                  budgetLoaded ? 'bg-emerald-600 text-white' : 'bg-amber-500 text-white'
                }`}
              >
                {budgetLoaded ? 'Ppto OK' : 'Sin Ppto'}
              </span>
            )}
          </button>
        </div>
      </div>
    </header>
  );
};

