// xlsxStub.ts - Lightweight stub for standalone single-file distribution
// Provides read and write proxies for window.XLSX

const getXLSX = () => {
  if (typeof window !== 'undefined' && (window as any).XLSX) {
    return (window as any).XLSX;
  }
  return null;
};

export function read(...args: any[]): any {
  const x = getXLSX();
  if (x) return x.read(...args);
  throw new Error('XLSX no está disponible en la versión descargada');
}

export function write(...args: any[]): any {
  const x = getXLSX();
  if (x) return x.write(...args);
  throw new Error('XLSX no está disponible en la versión descargada');
}

export function writeFile(...args: any[]): any {
  const x = getXLSX();
  if (x) return x.writeFile(...args);
  throw new Error('XLSX no está disponible en la versión descargada');
}

export const utils: any = {
  sheet_to_json: (...args: any[]): any[] => {
    const x = getXLSX();
    return x ? x.utils.sheet_to_json(...args) : [];
  },
  book_new: (...args: any[]): any => {
    const x = getXLSX();
    return x ? x.utils.book_new(...args) : { SheetNames: [], Sheets: {} };
  },
  aoa_to_sheet: (...args: any[]): any => {
    const x = getXLSX();
    return x ? x.utils.aoa_to_sheet(...args) : {};
  },
  book_append_sheet: (...args: any[]): any => {
    const x = getXLSX();
    return x ? x.utils.book_append_sheet(...args) : null;
  }
};

const stub = { read, write, writeFile, utils };
export default stub;
