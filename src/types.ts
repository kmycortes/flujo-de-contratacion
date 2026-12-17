export interface ObraItem {
  etapa: string;
  proyecto: string;
  nombre: string;
  cod: string;
}

export interface MacroProyecto {
  codigo: string;
  nombre: string;
  items: ObraItem[];
}

export interface ObraSeleccionada {
  macro: string;
  nombreObra: string;
  etapa: string;
  codigo: string;
}

export interface Insumo {
  nombre: string;
  tipo: string;
  codigo: string;
  um: string;
  presCant: number;
  presVal: number;
  proyCant: number;
  proyVal: number;
  unitario: number;
  aseguradoCant?: number;
  aseguradoVal?: number;
  contratadoCant?: number;
  contratadoVal?: number;
  compradoCant?: number;
  compradoVal?: number;
  invertidoCant?: number;
  invertidoVal?: number;
  consumidoCant?: number;
  consumidoVal?: number;
  porConsumirCant?: number;
  porConsumirVal?: number;
}

export interface Item {
  nombre: string;
  structCode: string;
  structText: string;
  presCant: number;
  presVal: number;
  proyCant: number;
  proyVal: number;
  aseguradoCant?: number;
  aseguradoVal?: number;
  consumidoCant?: number;
  consumidoVal?: number;
  porConsumirCant?: number;
  porConsumirVal?: number;
  insumos: Insumo[];
}

export interface Capitulo {
  nombre: string;
  structCode: string;
  structText: string;
  presCant: number;
  presVal: number;
  proyCant: number;
  proyVal: number;
  aseguradoCant?: number;
  aseguradoVal?: number;
  consumidoCant?: number;
  consumidoVal?: number;
  porConsumirCant?: number;
  porConsumirVal?: number;
  items: Item[];
}

export interface BudgetMeta {
  fecha?: string;
  totalCapPres?: number;
  itemCount?: number;
  insumoCount?: number;
  fileName?: string;
  obraCodigo?: string;
  obraNombre?: string;
  macro?: string;
  etapa?: string;
  fechaCarga?: string;
}

export interface BudgetObraSummary {
  obraCodigo: string;
  obraNombre: string;
  macro: string;
  etapa: string;
  fileName: string;
  fecha?: string;
  fechaCarga: string;
  capitulosCount: number;
  itemCount: number;
  insumoCount: number;
  totalCapPres: number;
}

export interface Budget {
  capitulos: Capitulo[];
  meta: BudgetMeta;
}

export interface InsumoMaestro {
  id: string;
  codigo: string;
  nombre: string;
  tipo: string;
  um: string;
  precioRef: number;
  categoria?: string;
  especificacion?: string;
}

export interface InsumoRowState {
  id: string;
  manual: boolean;
  nombre: string;
  tipo: string;
  codigo: string;
  um: string;
  presCant: number;
  presVal: number;
  proyCant: number;
  proyVal: number;
  aseguradoCant: number;
  aseguradoVal: number;
  consumidoCant?: number;
  consumidoVal?: number;
  porConsumirCant?: number;
  porConsumirVal?: number;
  contratadoCant?: number;
  contratadoVal?: number;
  compradoCant?: number;
  compradoVal?: number;
  solCant: number;
  solVal: number;
  unitario: number;
  memoriaAttached?: boolean;
  memoriaFileName?: string;
  justificacionAttached?: boolean;
  justificacionFileName?: string;
  darDeBaja?: boolean;
  solicitadoInclusion?: boolean;
  justificacionInclusion?: string;
  aprobadoInclusionControl?: boolean;
  precioReferencia?: number;
}

export interface ItemBlockState {
  id: string;
  itemIndex: number | '';
  insumos: InsumoRowState[];
}

export interface PaqueteState {
  id: string;
  capIndex: number | '';
  itemBlocks: ItemBlockState[];
}

export interface EdtDetalle {
  codigoEdt: string;
  descripcion: string;
  categoria: string;
  alcance: string;
  condicionesGenerales: string;
  procesoConstructivo: string;
  materialesEquipos: string;
  criteriosAceptacion: string;
  hse: string;
  score?: number;
}

export interface EdtRow {
  id: string;
  capitulo: string;
  capCode: string;
  itemNombre: string;
  itemCode: string;
  nombre: string;
  tipo: string;
  codigo: string;
  um: string;
  presCant: number;
  presVal: number;
  proyCant: number;
  proyVal: number;
  aseguradoCant?: number;
  saldoCant?: number;
  solCant: number;
  solVal: number;
  edtCode: string;
  edtDetalle: EdtDetalle | null;
  fechaInicio: string;
  fechaFin: string;
}

export interface PlanoItem {
  id: string;
  name: string;
  size?: number;
  uploadedAt: string;
}

export type FlowStatus = 'draft' | 'sent' | 'approved' | 'legalizado';

export type AppView = 'tablero' | 'portada' | 'cargar' | 'requerimiento' | 'edt' | 'comparativo' | 'comite' | 'minuta';

export type TipoMinuta = 'INSTALACION' | 'OBRA_CIVIL' | 'SUMINISTRO' | 'SUMINISTRO_INSTALACION';

export type TipoContratacionLicitacion = 'MANO DE OBRA' | 'SUM+INST' | 'TODO COSTO';

export interface MinutaChecklistDocument {
  id: string;
  key: 'contrato_firmado' | 'propuesta_proponente' | 'polizas_soporte_pago' | 'comparativo_firmado' | 'terminos_anexos';
  titulo: string;
  descripcion: string;
  fileName?: string;
  fileSize?: number;
  uploadedAt?: string;
  dataUrl?: string;
  cargado: boolean;
  origenAutomatico?: string;
  documentosIncluidos?: string[];
}

export interface MinutaPolizaConfig {
  id: string;
  nombre: string;
  porcentajeTexto: string;
  porcentajeNum: number;
  vigenciaTexto: string;
  activa: boolean;
}

export interface MinutaContractState {
  tipoMinuta: TipoMinuta;
  numeroContrato: string;              // e.g. 'BVTO – 116-002'
  // Datos del Contratista (campos resaltados en amarillo en CUADRO RESUMEN y FIRMAS)
  contratistaSociedad: string;         // Razón Social (del proponente adjudicado)
  contratistaNit: string;              // NIT (del proponente adjudicado)
  representanteLegalNombre: string;    // Nombre del Representante Legal
  representanteLegalCedula: string;    // Cédula de ciudadanía No. XXX
  contratistaDireccion: string;        // Domicilio contractual (Cláusula 33: EL CONTRATISTA en: XXX)
  contratistaEmail?: string;
  contratistaTelefono?: string;
  // Fechas y Valor en Cuadro Resumen
  fechaInicio: string;                 // FECHA INICIO
  fechaFinal: string;                  // FECHA FINAL (Última fecha ítems + 45 días calendario liquidación)
  fechaFinEjecucionItems?: string;     // Última fecha real de ejecución de ítems antes de sumar +45 días
  // Cláusula Primera: Objeto y Parágrafo Quinto: Alcance
  objetoContrato: string;              // CLÁUSULA PRIMERA: OBJETO “ “
  alcanceContrato: string;             // PARÁGRAFO QUINTO: ALCANCE- “ “
  // Cláusula Tercera: Valor y Desglose
  valorTotalNumero: number;            // $ XXXXXXXX
  valorTotalLetras: string;            // XXXXXXXXX PESOS M/CTE
  costoDirecto: number;
  administracionPct: number;
  administracionVal: number;
  imprevistosPct: number;
  imprevistosVal: number;
  utilidadPct: number;
  utilidadVal: number;
  ivaUtilidadPct: number;
  ivaUtilidadVal: number;
  subtotalSuministro: number;
  subtotalInstalacion?: number;
  ivaSuministroPct?: number;
  ivaSuministroVal?: number;
  ivaPlenoPct: number;
  ivaPlenoVal: number;
  // Cláusula Cuarta: Forma de Pago
  anticipoPorcentajeNum: number;       // 5% o 30%
  anticipoPorcentajeLetras: string;    // CINCO POR CIENTO (05%) / TREINTA POR CIENTO (30 %)
  cortesPorcentajeNum: number;         // 85% o 70%
  cortesPorcentajeLetras: string;      // OCHENTA Y CINCO POR CIENTO (85%) / SETENTA POR CIENTO (70 %)
  diasCortesObra: number;              // 21 días
  retencionGarantiaPct: number;        // 10%
  condicionPagoEspecial?: string;
  // Cláusula Séptima: Garantías / Pólizas
  polizas: MinutaPolizaConfig[];
  // Cláusula Trigésima Cuarta: Fecha de firma
  diaFirma: string;                    // Dado en Cartagena, el día XX
  mesFirma: string;                    // de XX
  anioFirma: string;                   // del 2026
  // Estados de emisión y revisión por el Coordinador de Contratación
  estadoMinuta: 'edicion' | 'preliminar_emitida' | 'lista_para_firma' | 'legalizado';
  fechaPreliminar?: string;
  fechaListaFirma?: string;
  fechaLegalizacion?: string;
  observacionesCoordinador?: string;
  // Checklist excluyente de 5 documentos
  checklist: MinutaChecklistDocument[];
}

export interface AprobacionJuntaState {
  enviado: boolean;
  fechaEnvio?: string;
  correosJunta: string[];
  archivosSeleccionados: string[];
  archivosAdicionales?: string[];
  actividadAJ: string;
  notas?: string;
}

export interface RequerimientoRecord {
  id: string;
  obraCodigo: string;
  obraNombre: string;
  macroProyecto: string;
  consecutivoNumero: number;
  consecutivoCodigo: string; // e.g., 'K118-001'
  nombre: string;           // e.g., 'Cimentación y Acero Estructural'
  codigoCompleto: string;    // e.g., 'K118-001 - Cimentación y Acero Estructural'
  objetoContrato?: string;   // Objeto formal del contrato (Obligatorio)
  alcance?: string;          // Alcance detallado del contrato (Obligatorio)
  tipoContratacion?: TipoContratacionLicitacion; // 'MANO DE OBRA' | 'SUM+INST' | 'TODO COSTO'
  descripcion?: string;
  solicitante: string;
  fechaCreacion: string;
  fechaActualizacion: string;
  flowStatus: FlowStatus;
  contratacionStatus?: 'draft' | 'sent' | 'approved' | 'legalizado';
  paquetes: PaqueteState[];
  edtRows: EdtRow[];
  planos: PlanoItem[];
  totalSolicitado: number;
  totalProyeccionFinal: number;
  totalSobrecosto: number;
  totalAhorro: number;
  insumosCount: number;
  capitulosNombres: string[];
  fechaInicioMin?: string;
  fechaFinMax?: string;
  terminoReferenciaEspecialidadId?: string | null;
  terminoReferenciaNombreArchivo?: string;
  actividadNegociacionId?: string | null;
  requiereAprobacionJunta?: boolean;
  aprobacionJunta?: AprobacionJuntaState;
  cuadroComparativo?: CuadroComparativoState;
  minutaContrato?: MinutaContractState;
  formularioWeb?: FormularioWebLinkState;
}

export interface FormularioWebLinkState {
  token: string;
  activo: boolean;
  fechaCreacion: string;
  fechaLimite?: string;
  urlPublica?: string;
  ultimoSync?: string;
  ofertasImportadasIds?: string[];
}

export interface WebFormConfig {
  scriptUrl: string;
  publicFormBaseUrl: string;
  adminKey: string;
}

export interface WebFormPublicInsumo {
  key: string;
  nombre: string;
  um: string;
  solCant: number;
}

export interface WebFormPublicItem {
  codigo: string;
  nombre: string;
  insumos: WebFormPublicInsumo[];
}

export interface WebFormPublicCapitulo {
  codigo: string;
  nombre: string;
  items: WebFormPublicItem[];
}

/**
 * STRICTLY SANITIZED public payload for contractors.
 * Must NEVER contain budgets, internal prices, reference prices, saldos, or admin keys.
 */
export interface WebFormInvitationPayload {
  version: 1;
  token: string;
  reqId: string;
  consecutivoCodigo: string;
  reqNombre: string;
  obraNombre: string;
  obraCodigo: string;
  etapa: string;
  frente: string;
  tipoContratacion: TipoContratacionLicitacion;
  objetoContrato?: string;
  alcance?: string;
  fechaLimite?: string;
  createdAt: string;
  apiUrl?: string;
  capitulos: WebFormPublicCapitulo[];
}

export interface WebFormSubmissionPayload {
  submissionId: string;
  receiptCode: string;
  token: string;
  reqId: string;
  consecutivoCodigo: string;
  submittedAt: string;
  tipoContrato: TipoContratacionLicitacion;
  nombre: string;
  nit: string;
  representanteLegalNombre: string;
  representanteLegalCedula: string;
  emailNotificacion: string;
  direccionRepresentanteLegal: string;
  telefonoRepresentanteLegal: string;
  contactoNombre: string;
  telefonoContacto: string;
  correoContacto?: string;
  ciudad: string;
  aPct: number;
  iPct: number;
  uPct: number;
  ivaUtilPct: number;
  ivaPlenoPct: number;
  ivaSumPct: number;
  cotizaciones: Record<string, number>;
  cotizacionesInstalacion: Record<string, number>;
  vigenciaOferta: string;
  tiempoEntrega: string;
  mantenimiento: string;
  garantia: string;
  descargueMaterial: string;
  formaPago: string;
  tieneCanjeEnCurso: string;
  comprometeVincularCanje: string;
  observacionesOferta: string;
  propuestaPdf?: {
    nombre: string;
    size: number;
    dataUrl: string;
  } | null;
}

export interface ProponenteDocumento {
  id: string;
  nombre: string;
  fecha: string;
  size?: number;
  tipo?: 'propuesta_economica' | 'manual' | 'especificacion_tecnica' | 'otro';
  dataUrl?: string;
}

export interface ProponenteData {
  id: string;
  nombre: string;
  nit: string;
  tipoContrato: string;
  contactoNombre?: string;
  emailNotificacion?: string;
  telefonoContacto?: string;
  representanteLegalNombre?: string;
  representanteLegalCedula?: string;
  direccionRepresentanteLegal?: string;
  telefonoRepresentanteLegal?: string;
  ciudad?: string;
  propuestaEconomica?: ProponenteDocumento | null;
  documentosAdicionales?: ProponenteDocumento[];
  aPct: number;
  iPct: number;
  uPct: number;
  ivaUtilPct: number;
  ivaPlenoPct: number;
  ivaSumPct?: number;
  cotizaciones: Record<string, number>;
  cotizacionesInstalacion?: Record<string, number>;
  vigenciaOferta?: string;
  tiempoEntrega?: string;
  mantenimiento?: string;
  garantia?: string;
  descargueMaterial?: string;
  formaPago?: string;
  tieneCanjeEnCurso?: string;
  comprometeVincularCanje?: string;
  observacionesOferta?: string;
  condicionesEspeciales?: string;
  origenOferta?: 'formulario_web' | 'excel' | 'manual';
  webSubmissionId?: string;
  webSubmittedAt?: string;
  webReceiptCode?: string;
}

export interface FirmaItem {
  orden: number;
  cargo: string;
  nombre: string;
  opcionesNombres?: string[];
  firmado: boolean;
  fechaFirma?: string;
  tokenFirma?: string;
}

export interface AdjudicacionState {
  proponenteId: string;
  fechaAdjudicacion: string;
  observaciones?: string;
  firmas: FirmaItem[];
  notificadoJacqueline: boolean;
  fechaNotificacionJacqueline?: string;
}

export interface ComiteObservacionPrevia {
  id: string;
  autorCargo: string;
  autorNombre: string;
  autorEmail: string;
  texto: string;
  fecha: string;
}

export interface ComiteAsignacion {
  semanaKey: string;         // e.g. '2026-W47'
  anio: number;              // e.g. 2026
  semanaNumero: number;      // 1..53
  fechaJueves: string;       // 'YYYY-MM-DD'
  fechaJuevesTexto: string;  // e.g. 'Jueves 19 de noviembre de 2026'
  estado: 'stand_by' | 'adjudicado' | 'no_adjudicado';
  bloqueadoStandBy: boolean; // true cuando está en 'stand_by' o 'adjudicado'; false cuando es 'no_adjudicado' (vuelve a ser editable)
  fechaAsignacion: string;
  asignadoPor: string;       // 'Mayra Marmolejo (mmarmolejo@aed.com.co)'
  notificadoPreComite: boolean;
  fechaNotificacionPreComite?: string;
  observacionesPrevias: ComiteObservacionPrevia[];
  decisionComite?: 'pendiente' | 'adjudicado' | 'no_adjudicado';
  proponenteAdjudicadoId?: string;
  proponenteAdjudicadoNombre?: string;
  presupuestoBase?: number;
  valorAdjudicado?: number;
  tieneSobrecosto?: boolean;
  diferenciaValor?: number;
  observacionDecision?: string;
  fechaDecision?: string;
}

export interface ComiteHistorialItem {
  semanaKey: string;
  anio: number;
  semanaNumero: number;
  fechaJueves: string;
  fechaJuevesTexto: string;
  decision: 'adjudicado' | 'no_adjudicado';
  proponenteAdjudicadoId?: string;
  proponenteAdjudicadoNombre?: string;
  presupuestoBase: number;
  valorAdjudicado: number;
  tieneSobrecosto: boolean;
  diferenciaValor: number;
  observacionDecision: string;
  fechaDecision: string;
}

export interface ComiteFirmaParticipante {
  orden: number;
  cargo: string;
  nombre: string;
  email: string;
  opciones?: Array<{ nombre: string; email: string }>;
  firmado: boolean;
  fechaFirma?: string;
  tokenFirma?: string;
}

export interface ComiteActaSemanaState {
  semanaKey: string;
  anio: number;
  semanaNumero: number;
  fechaJueves: string;
  fechaJuevesTexto: string;
  cerrado: boolean;
  fechaCierre?: string;
  enviadoFirmas: boolean;
  fechaEnvioFirmas?: string;
  observacionesGenerales?: string;
  firmas: ComiteFirmaParticipante[];
}

export interface PrecioReferenciaData {
  contratoReferencia: string;
  frenteTrabajoReferencia: string;
  precios: Record<string, number>;
}

export interface CuadroComparativoState {
  proponentes: ProponenteData[];
  precioReferencia?: PrecioReferenciaData;
  fecha?: string;
  modalidad?: string;
  notas?: string;
  adjudicacion?: AdjudicacionState;
  comiteAsignacion?: ComiteAsignacion;
  comiteHistorial?: ComiteHistorialItem[];
}

