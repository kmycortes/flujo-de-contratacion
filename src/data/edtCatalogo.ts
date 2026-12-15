import { EdtDetalle } from '../types';

export const EDT_CATALOGO: EdtDetalle[] = [
  {
    codigoEdt: "PRE-001",
    descripcion: "Cerramiento provisional de obra con lámina y estructura metálica",
    categoria: "Preliminares",
    alcance: "Instalación de cerramiento perimetral temporal para delimitar el área de obra.",
    condicionesGenerales: "Debe cumplir altura mínima normativa y señalización visible.",
    procesoConstructivo: "Hincado de parales, fijación de láminas, anclajes y remates.",
    materialesEquipos: "Lámina galvanizada, perfiles metálicos, tornillería, herramienta menor.",
    criteriosAceptacion: "Verticalidad, estabilidad ante viento y continuidad sin vanos.",
    hse: "Uso de EPP, señalización nocturna y anclaje verificado por supervisor SST."
  },
  {
    codigoEdt: "PRE-002",
    descripcion: "Contenedor tipo container 20 pies para bodega temporal de obra",
    categoria: "Preliminares",
    alcance: "Suministro e instalación de contenedor metálico 20 pies para almacenamiento temporal.",
    condicionesGenerales: "Superficie nivelada, acceso vehicular y drenaje adecuado.",
    procesoConstructivo: "Transporte, izaje, nivelación sobre dados de apoyo y anclaje.",
    materialesEquipos: "Contenedor 20 pies, dados de concreto o madera, grúa o montacargas.",
    criteriosAceptacion: "Nivelación horizontal, cerramiento hermético y acceso funcional.",
    hse: "Señalización de maniobra de izaje y bloqueo de área durante montaje."
  },
  {
    codigoEdt: "CIM-010",
    descripcion: "Excavación mecánica para cimentación en material común",
    categoria: "Cimentación",
    alcance: "Excavación de las zanjas y áreas requeridas para las cimentaciones proyectadas.",
    condicionesGenerales: "Verificación de niveles topográficos y estudio de suelos previo.",
    procesoConstructivo: "Trazado, excavación mecánica, perfilado manual y retiro de material sobrante.",
    materialesEquipos: "Retroexcavadora, volqueta, equipo topográfico.",
    criteriosAceptacion: "Cotas y dimensiones según planos estructurales, taludes estables.",
    hse: "Entibado si aplica, señalización de zanjas y control de acceso."
  },
  {
    codigoEdt: "CON-020",
    descripcion: "Suministro y vaciado de concreto para elementos estructurales",
    categoria: "Concretos",
    alcance: "Fabricación, transporte y vaciado de concreto para elementos estructurales indicados en planos.",
    condicionesGenerales: "Resistencia según diseño estructural, formaleta aprobada previamente.",
    procesoConstructivo: "Armado de formaleta, colocación de acero, vaciado, vibrado y curado.",
    materialesEquipos: "Concreto premezclado, vibrador, formaleta metálica o madera.",
    criteriosAceptacion: "Resistencia a compresión según ensayo de cilindros, acabado sin segregaciones.",
    hse: "Uso de EPP, control de caída en vaciados en altura, señalización de área de bombeo."
  },
  {
    codigoEdt: "MAM-030",
    descripcion: "Mampostería en bloque de arcilla o concreto para muros divisorios",
    categoria: "Mampostería",
    alcance: "Construcción de muros divisorios en mampostería según especificaciones de diseño.",
    condicionesGenerales: "Verificación de aplomado, hiladas y refuerzos según norma sismo resistente.",
    procesoConstructivo: "Trazado de muros, pega de unidades, colocación de refuerzos horizontales.",
    materialesEquipos: "Bloque de arcilla o concreto, mortero de pega, refuerzo horizontal.",
    criteriosAceptacion: "Verticalidad, alineación de hiladas y resistencia del mortero.",
    hse: "Uso de EPP y andamios certificados para trabajo en altura."
  },
  {
    codigoEdt: "ACA-040",
    descripcion: "Instalación de redes hidrosanitarias en PVC",
    categoria: "Instalaciones hidrosanitarias",
    alcance: "Instalación de tuberías de suministro y desagüe según diseño hidrosanitario.",
    condicionesGenerales: "Pendientes mínimas normativas y pruebas de hermeticidad.",
    procesoConstructivo: "Trazado de rutas, corte y unión de tubería, fijación y pruebas de presión.",
    materialesEquipos: "Tubería PVC, accesorios, pegante, equipo de presión para pruebas.",
    criteriosAceptacion: "Pruebas de hermeticidad aprobadas y pendientes correctas.",
    hse: "Ventilación en espacios confinados y manejo adecuado de solventes."
  },
  {
    codigoEdt: "ACA-041",
    descripcion: "Instalación de redes eléctricas y tablero de distribución",
    categoria: "Instalaciones eléctricas",
    alcance: "Instalación de acometidas, circuitos ramales y tableros de distribución.",
    condicionesGenerales: "Cumplimiento del RETIE y diseño eléctrico aprobado.",
    procesoConstructivo: "Tendido de tubería conduit, cableado, conexión de tableros y pruebas.",
    materialesEquipos: "Cable THHN, tubería EMT/PVC, tableros, breakers.",
    criteriosAceptacion: "Pruebas de continuidad, aislamiento y polaridad correctas.",
    hse: "Bloqueo y etiquetado (LOTO) antes de pruebas energizadas."
  },
  {
    codigoEdt: "ACB-050",
    descripcion: "Enchape en piso y muro con porcelanato",
    categoria: "Acabados",
    alcance: "Instalación de enchape cerámico o porcelanato en pisos y muros según especificación.",
    condicionesGenerales: "Superficie nivelada, fraguado curado y juntas uniformes.",
    procesoConstructivo: "Nivelación de base, pega con mortero adhesivo, fraguado de juntas.",
    materialesEquipos: "Porcelanato, mortero adhesivo, fraguante, niveladores.",
    criteriosAceptacion: "Nivelación, alineación de juntas y ausencia de piezas sueltas.",
    hse: "Uso de EPP para manejo de herramientas de corte."
  },
  {
    codigoEdt: "ACB-051",
    descripcion: "Pintura tipo vinilo en muros interiores",
    categoria: "Acabados",
    alcance: "Aplicación de pintura vinilo en muros interiores previamente estucados.",
    condicionesGenerales: "Superficie seca, estucada y lijada antes de la aplicación.",
    procesoConstructivo: "Limpieza, aplicación de primer o sellador, dos manos de pintura.",
    materialesEquipos: "Pintura vinilo, rodillos, brochas, sellador.",
    criteriosAceptacion: "Uniformidad de color, sin manchas ni escurrimientos.",
    hse: "Ventilación adecuada y uso de mascarilla para vapores orgánicos."
  },
  {
    codigoEdt: "CUB-060",
    descripcion: "Impermeabilización de cubierta con manto asfáltico",
    categoria: "Cubiertas",
    alcance: "Aplicación de sistema de impermeabilización sobre losa de cubierta.",
    condicionesGenerales: "Superficie limpia, seca y con pendientes hacia desagües.",
    procesoConstructivo: "Limpieza de superficie, imprimante, instalación de manto por soplete.",
    materialesEquipos: "Manto asfáltico, imprimante asfáltico, soplete de gas.",
    criteriosAceptacion: "Prueba de inundación sin filtraciones y traslapos correctos.",
    hse: "Manejo seguro de soplete y extintor disponible en el área."
  }
];
