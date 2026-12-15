import React from 'react';
import { EdtDetalle } from '../types';
import { FileText, X, ShieldAlert, CheckSquare, Wrench, Hammer, Compass, AlertCircle } from 'lucide-react';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  insumoNombre: string;
  edtDetalle: EdtDetalle | null;
}

export const AnexoModal: React.FC<Props> = ({
  isOpen,
  onClose,
  insumoNombre,
  edtDetalle
}) => {
  if (!isOpen || !edtDetalle) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-fade-in">
      <div className="bg-white rounded-2xl max-w-3xl w-full max-h-[90vh] flex flex-col shadow-2xl border border-slate-200 overflow-hidden">
        {/* Top Header */}
        <div className="bg-[#1a3560] text-white px-6 py-5 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-white/10 text-white">
              <FileText className="w-6 h-6" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-xs font-black bg-white text-[#1a3560] px-2.5 py-0.5 rounded-md uppercase tracking-wider">
                  {edtDetalle.codigoEdt}
                </span>
                <span className="text-xs text-blue-200 font-semibold uppercase tracking-wider">
                  {edtDetalle.categoria}
                </span>
              </div>
              <h3 className="text-base font-bold text-white mt-1">
                Anexo Técnico de Especificaciones
              </h3>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-1.5 text-white/70 hover:text-white rounded-lg hover:bg-white/10 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content Body */}
        <div className="p-6 overflow-y-auto space-y-5 flex-1 text-slate-700 text-sm">
          {/* Insumo info */}
          <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 flex items-start gap-3">
            <AlertCircle className="w-5 h-5 text-blue-600 mt-0.5 shrink-0" />
            <div>
              <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">Insumo del requerimiento:</span>
              <p className="font-bold text-slate-800 text-base">{insumoNombre}</p>
              <p className="text-xs text-slate-500 mt-0.5">{edtDetalle.descripcion}</p>
            </div>
          </div>

          {/* Alcance */}
          <div className="space-y-1.5">
            <div className="flex items-center gap-2 text-xs font-bold text-[#1a3560] uppercase tracking-wider">
              <Compass className="w-4 h-4 text-blue-600" />
              1. Alcance
            </div>
            <p className="text-slate-700 bg-white p-3 rounded-lg border border-slate-100 text-xs leading-relaxed">
              {edtDetalle.alcance}
            </p>
          </div>

          {/* Condiciones Generales */}
          <div className="space-y-1.5">
            <div className="flex items-center gap-2 text-xs font-bold text-[#1a3560] uppercase tracking-wider">
              <CheckSquare className="w-4 h-4 text-blue-600" />
              2. Condiciones Generales
            </div>
            <p className="text-slate-700 bg-white p-3 rounded-lg border border-slate-100 text-xs leading-relaxed">
              {edtDetalle.condicionesGenerales}
            </p>
          </div>

          {/* Proceso Constructivo */}
          <div className="space-y-1.5">
            <div className="flex items-center gap-2 text-xs font-bold text-[#1a3560] uppercase tracking-wider">
              <Hammer className="w-4 h-4 text-blue-600" />
              3. Proceso Constructivo
            </div>
            <p className="text-slate-700 bg-white p-3 rounded-lg border border-slate-100 text-xs leading-relaxed">
              {edtDetalle.procesoConstructivo}
            </p>
          </div>

          {/* Materiales y Equipos */}
          <div className="space-y-1.5">
            <div className="flex items-center gap-2 text-xs font-bold text-[#1a3560] uppercase tracking-wider">
              <Wrench className="w-4 h-4 text-blue-600" />
              4. Materiales y Equipos
            </div>
            <p className="text-slate-700 bg-white p-3 rounded-lg border border-slate-100 text-xs leading-relaxed">
              {edtDetalle.materialesEquipos}
            </p>
          </div>

          {/* Criterios de Aceptación */}
          <div className="space-y-1.5">
            <div className="flex items-center gap-2 text-xs font-bold text-[#1a3560] uppercase tracking-wider">
              <CheckSquare className="w-4 h-4 text-emerald-600" />
              5. Criterios de Aceptación
            </div>
            <p className="text-slate-700 bg-emerald-50/50 p-3 rounded-lg border border-emerald-200 text-xs leading-relaxed">
              {edtDetalle.criteriosAceptacion}
            </p>
          </div>

          {/* HSE */}
          <div className="space-y-1.5">
            <div className="flex items-center gap-2 text-xs font-bold text-amber-700 uppercase tracking-wider">
              <ShieldAlert className="w-4 h-4 text-amber-600" />
              6. Seguridad y Salud en el Trabajo (HSE)
            </div>
            <p className="text-slate-700 bg-amber-50/50 p-3 rounded-lg border border-amber-200 text-xs leading-relaxed">
              {edtDetalle.hse}
            </p>
          </div>
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-slate-100 flex items-center justify-end bg-slate-50/80">
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2.5 bg-[#1a3560] hover:bg-[#0f2340] text-white rounded-lg text-xs font-bold transition-all shadow-xs cursor-pointer active:scale-95"
          >
            Cerrar anexo
          </button>
        </div>
      </div>
    </div>
  );
};
