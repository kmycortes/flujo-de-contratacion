import { RequerimientoRecord, PaqueteState, EdtRow } from '../types';
import { SAMPLE_BUDGET } from './sampleBudget';
import { EDT_CATALOGO } from './edtCatalogo';

export function pad3(num: number): string {
  return String(num).padStart(3, '0');
}

export function generateConsecutivoCodigo(obraCodigo: string, num: number): string {
  const cleanCode = (obraCodigo || 'OBRA').trim().toUpperCase();
  return `${cleanCode}-${pad3(num)}`;
}

export function formatCodigoCompleto(consecutivoCodigo: string, nombre: string): string {
  return `${consecutivoCodigo} - ${nombre.trim()}`;
}

export function getNextConsecutivoForObra(
  records: RequerimientoRecord[],
  obraCodigo: string
): number {
  const obraRecords = records.filter(
    r => r.obraCodigo.trim().toUpperCase() === obraCodigo.trim().toUpperCase()
  );
  if (obraRecords.length === 0) return 1;
  const maxSeq = Math.max(...obraRecords.map(r => r.consecutivoNumero || 0), 0);
  return maxSeq + 1;
}

// Sin requerimientos quemados ni ficticios: el tablero inicia limpio para trabajar con la obra real.
export const INITIAL_REQUERIMIENTOS: RequerimientoRecord[] = [];
