import { RequerimientoRecord, ObraSeleccionada, Budget, EdtDetalle, TipoContratacionLicitacion } from '../types';
import { getXLSX } from './excelParser';
import { EDT_CATALOGO } from '../data/edtCatalogo';
import { generateLicitacionExcelBlob, resolveTipoContratacion } from './excelGenerator';
import { resolveObraMetaFromReq } from './projectLogosData';

export interface PlantillaLicitacionMeta {
  tipo: TipoContratacionLicitacion;
  etiqueta: string;
  archivoPlantilla: string;
  fileSlug: string;
  descripcion: string;
}

export const PLANTILLAS_LICITACION_CATALOG: Record<TipoContratacionLicitacion, PlantillaLicitacionMeta> = {
  'TODO COSTO': {
    tipo: 'TODO COSTO',
    etiqueta: 'Todo Costo',
    archivoPlantilla: 'PLANTILLA_LICITACION - TODO COSTO.xlsx',
    fileSlug: 'TODO_COSTO',
    descripcion: 'Oferta integral (suministro + mano de obra) con AIU, IVA/Utilidad, IVA Pleno, Información Contratista y Condiciones Comerciales.'
  },
  'MANO DE OBRA': {
    tipo: 'MANO DE OBRA',
    etiqueta: 'Mano de Obra',
    archivoPlantilla: 'PLANTILLA_LICITACION - MANO DE OBRA.xlsx',
    fileSlug: 'MANO_DE_OBRA',
    descripcion: 'Oferta exclusiva de Mano de Obra con AIU, IVA/Utilidad, IVA Pleno, Información Contratista y Condiciones Comerciales.'
  },
  'SUM+INST': {
    tipo: 'SUM+INST',
    etiqueta: 'Suministro e Instalación (SUM+INST)',
    archivoPlantilla: 'PLANTILLA_LICITACION - SUM+INST.xlsx',
    fileSlug: 'SUM+INST',
    descripcion: 'Oferta discriminada en 2 bloques: SUMINISTRO (IVA 19%) e INSTALACIÓN (AIU + IVA/Utilidad), Información Contratista y Condiciones Comerciales.'
  }
};

export function getPlantillaLicitacionMeta(tipo?: TipoContratacionLicitacion): PlantillaLicitacionMeta {
  if (tipo && PLANTILLAS_LICITACION_CATALOG[tipo]) {
    return PLANTILLAS_LICITACION_CATALOG[tipo];
  }
  return PLANTILLAS_LICITACION_CATALOG['TODO COSTO'];
}

export interface LicitacionInsumo {
  nombre: string;
  tipo?: string;
  codigo?: string;
  um: string;
  solCant: number;
  presCant: number;
  presVal: number;
  presUnit: number;
  proyCant: number;
  proyVal: number;
  proyUnit: number;
  aseguradoCant: number;
  saldoCant: number;
  solVal: number;
}

export interface LicitacionItem {
  codigo: string;
  nombre: string;
  capitulo: string;
  capCode: string;
  edtDetalle: EdtDetalle;
  insumos: LicitacionInsumo[];
}

export interface LicitacionCapitulo {
  codigo: string;
  nombre: string;
  items: LicitacionItem[];
}

// Helper to find or synthesize a complete EdtDetalle for an item
export function resolveEdtForItem(itemNombre: string, itemCode: string, existingEdt?: EdtDetalle | null): EdtDetalle {
  if (existingEdt && existingEdt.alcance && existingEdt.alcance.trim().length > 10) {
    return existingEdt;
  }

  const cleanName = itemNombre.toLowerCase();
  
  // 1. Direct match with EDT_CATALOGO
  const match = EDT_CATALOGO.find(cat => {
    const desc = cat.descripcion.toLowerCase();
    const catName = cat.categoria.toLowerCase();
    return cleanName.includes(catName) || desc.split(' ').some(w => w.length > 4 && cleanName.includes(w));
  });

  if (match) {
    return {
      ...match,
      descripcion: itemNombre
    };
  }

  // 2. Synthesize complete technical specifications based on discipline
  let categoria = 'Estructura y Obra Gris';
  let alcance = `Suministro de materiales, mano de obra especializada, equipos y herramientas para la ejecución conforme a planos del ítem ${itemNombre}.`;
  let condicionesGenerales = 'Verificación topográfica previa, aprobación de planos de taller y cumplimiento estricto de especificaciones técnicas y tolerancias.';
  let procesoConstructivo = '1. Replanteo y localización. 2. Preparación de superficies o armados. 3. Colocación, fundición o instalación según planos. 4. Control de calidad y curado/remate.';
  let materialesEquipos = 'Materiales certificados de primera calidad según ficha técnica del fabricante, equipo menor, herramientas de corte y elementos de fijación.';
  let criteriosAceptacion = 'Alineación geométrica, tolerancias dimensionales según NSR-10 / normas NTC aplicables y visto bueno de la interventoría.';
  let hse = 'Uso obligatorio de EPP completo (casco, gafas, guantes, botas dieléctricas/puntera), permisos de trabajo vigentes y señalización de área.';

  if (cleanName.includes('ciment') || cleanName.includes('excav') || cleanName.includes('suelo')) {
    categoria = 'Cimentación y Movimiento de Tierras';
    alcance = `Excavación, adecuación de terreno, cimentaciones y obras geotécnicas asociadas a ${itemNombre}.`;
    condicionesGenerales = 'Verificación de niveles con estudio de suelos, cotas de cimentación y condiciones climáticas favorables.';
    procesoConstructivo = 'Excavación mecánica/manual, perfilado de taludes, retiro de sobrantes a botadero autorizado, colocación de solados y armaduras.';
    materialesEquipos = 'Retroexcavadora, volqueta, vibrador, equipo topográfico y herramienta menor de perfilado.';
    criteriosAceptacion = 'Niveles topográficos de fondo de excavación, capacidad portante verificada y taludes estables sin sobre-excavación.';
    hse = 'Entibado perimetral si aplica, señalización y cerramiento de excavación abierta y control estricto de líneas de servicios.';
  } else if (cleanName.includes('concreto') || cleanName.includes('columna') || cleanName.includes('viga') || cleanName.includes('losa') || cleanName.includes('placa')) {
    categoria = 'Estructuras en Concreto';
    alcance = `Formaleta, armado de refuerzo y vaciado de concreto estructural para ${itemNombre}.`;
    condicionesGenerales = 'Diseño de mezcla aprobado, formaleta estanca y limpia, y verificación de recubrimientos mínimos según NSR-10.';
    procesoConstructivo = 'Armado de formaleta, posicionamiento de separadores y acero, vaciado continuo con vibrado adecuado y curado mínimo 7 días.';
    materialesEquipos = 'Concreto premezclado según resistencia f\'c de diseño, vibrador de aguja, formaleta metálica/fenólica y equipo de bombeo.';
    criteriosAceptacion = 'Toma de cilindros de concreto para ensayo a compresión (7, 14, 28 días), plomos y niveles dentro de tolerancias NSR-10.';
    hse = 'Protección contra caídas para vaciado en altura, arnés certificado, línea de vida y señalización de radio de giro de bomba de concreto.';
  } else if (cleanName.includes('acero') || cleanName.includes('refuerzo') || cleanName.includes('malla')) {
    categoria = 'Acero de Refuerzo';
    alcance = `Corte, figurado, transporte, colocación y amarre de acero de refuerzo para ${itemNombre}.`;
    condicionesGenerales = 'Acero limpio sin óxido perjudicial, grasa o pintura; cumplimiento estricto de cartillas de despiece estructural.';
    procesoConstructivo = 'Corte y doblado en frío según planos de despiece, amarre con alambre negro calibre 18 y colocación de distanciadores de concreto.';
    materialesEquipos = 'Varilla corrugada Fy=420 MPa certificada, cizalla, dobladora mecánica, alambre negro y herramienta de amarre.';
    criteriosAceptacion = 'Espaciamiento de estribos, diámetros, longitudes de traslapo y recubrimientos mínimos conforme a planos estructurales.';
    hse = 'Uso de guantes de carnaza, protección ocular contra proyecciones de alambre y manipulación ergonómica de cargas.';
  } else if (cleanName.includes('mampost') || cleanName.includes('bloque') || cleanName.includes('ladrillo') || cleanName.includes('muro')) {
    categoria = 'Mampostería y Muros';
    alcance = `Levantamiento de muros en bloque o ladrillo pegado con mortero para ${itemNombre}.`;
    condicionesGenerales = 'Trazado ortogonal verificado, unidades secas o humedecidas según tipo, mortero de dosificación aprobada.';
    procesoConstructivo = 'Trazado sobre losa, colocación de hilada guía, pega de unidades con junta uniforme de 10-12 mm, colocación de dovelas y columnetas.';
    materialesEquipos = 'Bloque estructural/divisorio, mortero de pega, nivel de mano, hilo guía, palustre y andamios certificados.';
    criteriosAceptacion = 'Verticalidad (plomo), alineación horizontal, trabazón de unidades y resistencia a compresión del mortero.';
    hse = 'Andamios multidireccionales certificados con rodapiés y barandillas para alturas superiores a 1.50 m.';
  } else if (cleanName.includes('hidro') || cleanName.includes('sanit') || cleanName.includes('pluv') || cleanName.includes('pvc') || cleanName.includes('tub')) {
    categoria = 'Instalaciones Hidrosanitarias';
    alcance = `Suministro e instalación de redes hidrosanitarias, de ventilación y aguas lluvias para ${itemNombre}.`;
    condicionesGenerales = 'Rutas coordinadas con diseño estructural y arquitectónico, pendientes mínimas normativas y tubería certificada NTC.';
    procesoConstructivo = 'Trazado de ejes, corte perpendicular, limpieza y biselado, unión con soldadura líquida PVC, anclaje con abrazaderas y pruebas.';
    materialesEquipos = 'Tubería y accesorios PVC presión / sanitario, limpiador, pegante PVC, abrazaderas isofónicas y equipo de prueba hidrostática.';
    criteriosAceptacion = 'Pruebas de presión hidrostática (100 psi por 24h) y pruebas de estanqueidad sin fugas en juntas ni uniones.';
    hse = 'Ventilación adecuada al aplicar solventes y limpiadores PVC, gafas de protección y guantes de nitrilo.';
  } else if (cleanName.includes('electr') || cleanName.includes('cable') || cleanName.includes('ilumin') || cleanName.includes('tablero')) {
    categoria = 'Instalaciones Eléctricas';
    alcance = `Canalizaciones, cableado y montaje de tableros/elementos eléctricos para ${itemNombre}.`;
    condicionesGenerales = 'Cumplimiento estricto del RETIE, código eléctrico NTC 2050 y planos eléctricos aprobados por interventoría.';
    procesoConstructivo = 'Tendido de ductos EMT/PVC, alambrado con sonda plástica, rotulado de circuitos, conexionado en tableros y pruebas de aislamiento.';
    materialesEquipos = 'Conductores de cobre THHN libres de halógenos, ductos conduit, conectores, tableros con barrajes certificados y telurómetro.';
    criteriosAceptacion = 'Pruebas de aislamiento (Megger), continuidad de circuitos, polaridad y balance de cargas según cuadro de cargas de diseño.';
    hse = 'Procedimiento de bloqueo y etiquetado (LOTO) en tableros principales y uso de herramienta con aislamiento certificado a 1000V.';
  } else if (cleanName.includes('piso') || cleanName.includes('enchape') || cleanName.includes('ceram') || cleanName.includes('acabado') || cleanName.includes('pintur')) {
    categoria = 'Acabados Arquitectónicos';
    alcance = `Preparación de base y aplicación/instalación de revestimientos y acabados para ${itemNombre}.`;
    condicionesGenerales = 'Superficies secas, plomadas, limpias de polvo y desmoldantes, con temperatura ambiente adecuada.';
    procesoConstructivo = 'Limpieza de base, aplicación de puente de adherencia/mortero adhesivo, colocación con crucetas/niveladores y fraguado final.';
    materialesEquipos = 'Material de recubrimiento cerámico/porcelanato/pintura, mortero adhesivo flexible, llana dentada, cortadora y espátulas.';
    criteriosAceptacion = 'Nivelación uniforme, planeidad superficial, alineación perfecta de juntas y ausencia de piezas con sonido a hueco.';
    hse = 'Uso de mascarilla contra polvo de corte cerámico/estuco y protección visual con monogafas.';
  }

  return {
    codigoEdt: `EDT-${(itemCode || 'ITM').replace(/[^a-zA-Z0-9]/g, '').slice(0, 7).toUpperCase()}`,
    descripcion: itemNombre,
    categoria,
    alcance,
    condicionesGenerales,
    procesoConstructivo,
    materialesEquipos,
    criteriosAceptacion,
    hse
  };
}

// Extracts dynamic chapter, item and insumo hierarchy from an approved requirement
export function extractLicitacionData(req: RequerimientoRecord, budget: Budget | null): LicitacionCapitulo[] {
  const capMap = new Map<string, { codigo: string; nombre: string; itemMap: Map<string, LicitacionItem> }>();

  // Helper para buscar aseguradoCant desde paquetes o presupuesto en requerimientos ya guardados sin saldoCant
  const resolveAseguradoCant = (
    rowId: string | undefined,
    capCode: string,
    itemCode: string,
    insumoNombre: string
  ): number => {
    const cleanName = (insumoNombre || '').trim().toLowerCase();
    // 1. Buscar en req.paquetes por id o nombre
    if (req.paquetes && req.paquetes.length > 0) {
      for (const pkg of req.paquetes) {
        for (const ib of pkg.itemBlocks) {
          for (const r of ib.insumos) {
            if (rowId && r.id === rowId) {
              return Number(r.aseguradoCant) || 0;
            }
          }
        }
      }
      for (const pkg of req.paquetes) {
        for (const ib of pkg.itemBlocks) {
          for (const r of ib.insumos) {
            if ((r.nombre || '').trim().toLowerCase() === cleanName) {
              return Number(r.aseguradoCant) || 0;
            }
          }
        }
      }
    }
    // 2. Fallback: buscar en budget
    if (budget?.capitulos) {
      for (const c of budget.capitulos) {
        if (capCode && c.structCode && c.structCode !== capCode) continue;
        for (const it of c.items) {
          if (itemCode && it.structCode && it.structCode !== itemCode) continue;
          for (const ins of it.insumos) {
            if ((ins.nombre || '').trim().toLowerCase() === cleanName) {
              return Number(ins.aseguradoCant) || 0;
            }
          }
        }
      }
    }
    return 0;
  };

  // 1. Primary source: edtRows (consolidated approved rows)
  if (req.edtRows && req.edtRows.length > 0) {
    req.edtRows.forEach(row => {
      const capKey = (row.capCode || row.capitulo || '1').trim();
      if (!capMap.has(capKey)) {
        capMap.set(capKey, {
          codigo: row.capCode || '1',
          nombre: row.capitulo || 'CAPÍTULO GENERAL',
          itemMap: new Map<string, LicitacionItem>()
        });
      }
      const capObj = capMap.get(capKey)!;

      const itemKey = (row.itemCode || row.itemNombre || 'ITEM-1').trim();
      if (!capObj.itemMap.has(itemKey)) {
        const resolvedEdt = resolveEdtForItem(row.itemNombre || row.nombre, row.itemCode, row.edtDetalle);
        capObj.itemMap.set(itemKey, {
          codigo: row.itemCode || '1.1',
          nombre: row.itemNombre || row.nombre || 'Ítem de obra',
          capitulo: capObj.nombre,
          capCode: capObj.codigo,
          edtDetalle: resolvedEdt,
          insumos: []
        });
      }
      const itemObj = capObj.itemMap.get(itemKey)!;

      const presCant = Number(row.presCant) || 0;
      const presVal = Number(row.presVal) || 0;
      const presUnit = presCant > 0 ? presVal / presCant : 0;
      const proyCant = Number(row.proyCant) || 0;
      const proyVal = Number(row.proyVal) || 0;
      const proyUnit = proyCant > 0 ? proyVal / proyCant : 0;
      const solCantVal = Number(row.solCant) || 0;
      const solVal = Number(row.solVal) || 0;
      const aseguradoCant =
        row.aseguradoCant !== undefined
          ? Number(row.aseguradoCant) || 0
          : resolveAseguradoCant(row.id, capObj.codigo, itemObj.codigo, row.nombre);
      const isProyCero = proyVal <= 0 || proyCant <= 0;
      const mayorCant = isProyCero ? 0 : Math.max(presCant, proyCant);
      const saldoCant =
        row.saldoCant !== undefined
          ? Number(row.saldoCant) || 0
          : isProyCero
          ? 0
          : Math.max(0, mayorCant - aseguradoCant);

      itemObj.insumos.push({
        nombre: row.nombre,
        tipo: row.tipo,
        codigo: row.codigo,
        um: row.um || 'UND',
        solCant: solCantVal > 0 ? solCantVal : presCant,
        presCant,
        presVal,
        presUnit,
        proyCant,
        proyVal,
        proyUnit,
        aseguradoCant,
        saldoCant,
        solVal
      });
    });
  } else if (req.paquetes && req.paquetes.length > 0) {
    // 2. Fallback: Paquetes state
    req.paquetes.forEach(pkg => {
      if (pkg.capIndex === '') return;
      const budgetCap = budget?.capitulos[pkg.capIndex];
      const capCodigo = budgetCap?.structCode || String(Number(pkg.capIndex) + 1);
      const capNombre = budgetCap?.nombre || `Capítulo ${capCodigo}`;

      if (!capMap.has(capCodigo)) {
        capMap.set(capCodigo, {
          codigo: capCodigo,
          nombre: capNombre,
          itemMap: new Map<string, LicitacionItem>()
        });
      }
      const capObj = capMap.get(capCodigo)!;

      pkg.itemBlocks.forEach(ib => {
        const budgetItem = (ib.itemIndex !== '' && budgetCap) ? budgetCap.items[ib.itemIndex] : null;
        const itemCodigo = budgetItem?.structCode || '1.1';
        const itemNombre = budgetItem?.nombre || 'Ítem de Requerimiento';

        if (!capObj.itemMap.has(itemCodigo)) {
          const resolvedEdt = resolveEdtForItem(itemNombre, itemCodigo, null);
          capObj.itemMap.set(itemCodigo, {
            codigo: itemCodigo,
            nombre: itemNombre,
            capitulo: capObj.nombre,
            capCode: capObj.codigo,
            edtDetalle: resolvedEdt,
            insumos: []
          });
        }
        const itemObj = capObj.itemMap.get(itemCodigo)!;

        ib.insumos.forEach(ins => {
          const isNoPres = Boolean(ins.manual || ins.solicitadoInclusion);
          const presCant = isNoPres ? 0 : (Number(ins.presCant) || 0);
          const presVal = isNoPres ? 0 : (Number(ins.presVal) || 0);
          const presUnit = presCant > 0 ? presVal / presCant : 0;
          const proyCant = isNoPres ? 0 : (Number(ins.proyCant) || 0);
          const proyVal = isNoPres ? 0 : (Number(ins.proyVal) || 0);
          const proyUnit = proyCant > 0 ? proyVal / proyCant : 0;
          const aseguradoCant = Number(ins.aseguradoCant) || 0;
          const isProyCero = isNoPres || proyVal <= 0 || proyCant <= 0;
          const mayorCant = isProyCero ? 0 : Math.max(presCant, proyCant);
          const saldoCant = isProyCero ? 0 : Math.max(0, mayorCant - aseguradoCant);
          const solCantVal = Number(ins.solCant) || 0;
          const solVal = Number(ins.solVal) || 0;

          itemObj.insumos.push({
            nombre: ins.nombre,
            tipo: ins.tipo,
            codigo: ins.codigo,
            um: ins.um || 'UND',
            solCant: solCantVal > 0 ? solCantVal : presCant,
            presCant,
            presVal,
            presUnit,
            proyCant,
            proyVal,
            proyUnit,
            aseguradoCant,
            saldoCant,
            solVal
          });
        });
      });
    });
  }

  // Convert to clean array
  const result: LicitacionCapitulo[] = [];
  capMap.forEach(capObj => {
    const items: LicitacionItem[] = [];
    capObj.itemMap.forEach(item => {
      items.push(item);
    });
    if (items.length > 0) {
      result.push({
        codigo: capObj.codigo,
        nombre: capObj.nombre,
        items
      });
    }
  });

  return result;
}

// Generates and triggers browser download of the selected official Excel template filled with requirement data
export async function downloadLicitacionExcel(
  req: RequerimientoRecord,
  obra: ObraSeleccionada | null,
  budget: Budget | null
): Promise<void> {
  const blob = generateLicitacionExcelBlob(req, obra, budget);
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  const tipo = resolveTipoContratacion(req);
  const meta = getPlantillaLicitacionMeta(tipo);
  const safeReqCode = (req.consecutivoCodigo || 'REQ').replace(/[^a-zA-Z0-9_-]/g, '_');
  const resolvedObra = resolveObraMetaFromReq(req, obra);
  const obraNombre = resolvedObra.nombreObra || 'OBRA_AED';
  const safeObra = obraNombre.replace(/[^a-zA-Z0-9_-]/g, '_');
  a.download = `PLANTILLA_LICITACION_${meta.fileSlug}_${safeReqCode}_${safeObra}.xlsx`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
