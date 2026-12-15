// Maestro de Proveedores / Contratistas (persistido en localStorage)
// Se alimenta automáticamente desde las plantillas de licitación cargadas y ediciones en Comparativo/Minuta.
// Sirve como primera fuente de búsqueda (junto con la plantilla de licitación) para completar la minuta contractual.

export interface ProveedorMaestroRecord {
  nit: string;
  razonSocial: string;
  representanteLegalNombre?: string;
  representanteLegalCedula?: string;
  direccion?: string;
  ciudad?: string;
  telefono?: string;
  emailFirma?: string;
  contactoNombre?: string;
  telefonoContacto?: string;
  updatedAt: string;
}

const STORAGE_KEY = 'aed_maestro_proveedores_v1';

// Registros extraídos literalmente de las plantillas de licitación reales ubicadas en la carpeta del aplicativo
// (respaldo de búsqueda en caso de que el proponente haya sido cargado en el navegador antes de habilitar el Maestro).
const PROVEEDORES_PLANTILLAS_CARPETA: ProveedorMaestroRecord[] = [
  {
    nit: '900.123.456',
    razonSocial: 'CALCONSTRUCCIONES SAS',
    representanteLegalNombre: 'Andres Lugo',
    representanteLegalCedula: '1.123.456.789',
    direccion: 'Barranquilla',
    ciudad: 'Barranquilla',
    telefono: '3001234567',
    emailFirma: 'calconstruciones@gmail.com',
    contactoNombre: 'Andres Lugo',
    telefonoContacto: '3001234567',
    updatedAt: '2026-12-11T00:00:00.000Z'
  },
  {
    nit: '901.123.456',
    razonSocial: 'CONSTRUCCIONES CACL SAS',
    representanteLegalNombre: 'Carlos Contreras',
    representanteLegalCedula: '1.012.345.678',
    direccion: 'Cartagena',
    ciudad: 'Cartagena',
    telefono: '3011234567',
    emailFirma: 'construciones_cacl@gmail.com',
    contactoNombre: 'Carlos Contreras',
    telefonoContacto: '3011234567',
    updatedAt: '2026-12-11T00:00:00.000Z'
  },
  {
    nit: '902.123.456',
    razonSocial: 'KOKA INGENIERIA SAS',
    representanteLegalNombre: 'Calixto Corredor',
    representanteLegalCedula: '1.901.234.567',
    direccion: 'Santa marta',
    ciudad: 'Santa marta',
    telefono: '3021234567',
    emailFirma: 'koka_ingenieria@gmail.com',
    contactoNombre: 'Calixto Corredor',
    telefonoContacto: '3021234567',
    updatedAt: '2026-12-11T00:00:00.000Z'
  }
];

function normNit(nit?: string): string {
  return String(nit || '').replace(/[^0-9]/g, '').trim();
}

function normName(name?: string): string {
  return String(name || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function listProveedoresMaestro(): ProveedorMaestroRecord[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function matchInList(
  list: ProveedorMaestroRecord[],
  nNit: string,
  nName: string
): ProveedorMaestroRecord | null {
  if (nNit && nNit.length >= 6) {
    const byNit = list.find(p => normNit(p.nit) === nNit);
    if (byNit) return byNit;
  }
  if (nName && nName.length >= 3) {
    const byName = list.find(
      p =>
        normName(p.razonSocial) === nName ||
        normName(p.razonSocial).includes(nName) ||
        nName.includes(normName(p.razonSocial))
    );
    if (byName) return byName;
  }
  return null;
}

export function findProveedorMaestro(
  nit?: string,
  razonSocial?: string
): ProveedorMaestroRecord | null {
  const nNit = normNit(nit);
  const nName = normName(razonSocial);
  if (!nNit && !nName) return null;

  const fromStorage = matchInList(listProveedoresMaestro(), nNit, nName);
  const fromPlantillas = matchInList(PROVEEDORES_PLANTILLAS_CARPETA, nNit, nName);

  if (fromStorage && fromPlantillas) {
    const pick = (a?: string, b?: string) => (a && a.trim() ? a.trim() : b && b.trim() ? b.trim() : '');
    return {
      ...fromPlantillas,
      ...fromStorage,
      nit: pick(fromStorage.nit, fromPlantillas.nit),
      razonSocial: pick(fromStorage.razonSocial, fromPlantillas.razonSocial),
      representanteLegalNombre: pick(fromStorage.representanteLegalNombre, fromPlantillas.representanteLegalNombre),
      representanteLegalCedula: pick(fromStorage.representanteLegalCedula, fromPlantillas.representanteLegalCedula),
      direccion: pick(fromStorage.direccion, fromPlantillas.direccion),
      ciudad: pick(fromStorage.ciudad, fromPlantillas.ciudad),
      telefono: pick(fromStorage.telefono, fromPlantillas.telefono),
      emailFirma: pick(fromStorage.emailFirma, fromPlantillas.emailFirma),
      contactoNombre: pick(fromStorage.contactoNombre, fromPlantillas.contactoNombre),
      telefonoContacto: pick(fromStorage.telefonoContacto, fromPlantillas.telefonoContacto)
    };
  }
  return fromStorage || fromPlantillas || null;
}

export function upsertProveedorMaestro(
  partial: Partial<ProveedorMaestroRecord> & { nit?: string; razonSocial?: string }
): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  const nNit = normNit(partial.nit);
  const nName = normName(partial.razonSocial);
  if (!nNit && !nName) return;

  const all = listProveedoresMaestro();
  const idx = all.findIndex(
    p => (nNit && normNit(p.nit) === nNit) || (nName && normName(p.razonSocial) === nName)
  );

  const pick = (a?: string, b?: string) => (a && a.trim() ? a.trim() : b && b.trim() ? b.trim() : '');

  if (idx >= 0) {
    const existing = all[idx];
    all[idx] = {
      ...existing,
      nit: pick(partial.nit, existing.nit),
      razonSocial: pick(partial.razonSocial, existing.razonSocial),
      representanteLegalNombre: pick(partial.representanteLegalNombre, existing.representanteLegalNombre),
      representanteLegalCedula: pick(partial.representanteLegalCedula, existing.representanteLegalCedula),
      direccion: pick(partial.direccion, existing.direccion),
      ciudad: pick(partial.ciudad, existing.ciudad),
      telefono: pick(partial.telefono, existing.telefono),
      emailFirma: pick(partial.emailFirma, existing.emailFirma),
      contactoNombre: pick(partial.contactoNombre, existing.contactoNombre),
      telefonoContacto: pick(partial.telefonoContacto, existing.telefonoContacto),
      updatedAt: new Date().toISOString()
    };
  } else {
    all.push({
      nit: (partial.nit || '').trim(),
      razonSocial: (partial.razonSocial || '').trim(),
      representanteLegalNombre: (partial.representanteLegalNombre || '').trim(),
      representanteLegalCedula: (partial.representanteLegalCedula || '').trim(),
      direccion: (partial.direccion || '').trim(),
      ciudad: (partial.ciudad || '').trim(),
      telefono: (partial.telefono || '').trim(),
      emailFirma: (partial.emailFirma || '').trim(),
      contactoNombre: (partial.contactoNombre || '').trim(),
      telefonoContacto: (partial.telefonoContacto || '').trim(),
      updatedAt: new Date().toISOString()
    });
  }

  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(all));
  } catch {
    // Ignore storage quota errors
  }
}
