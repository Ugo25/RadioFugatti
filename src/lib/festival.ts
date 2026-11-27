export const FESTIVAL = {
  nombre: "Fugatti",
  titulo: "¿Te Gusta la Música?",
  subtitulo: "5º Aniversario de Fugatti Propaganda",
  edicion: "Edición 2026",
  fase: "Fase 1",

  fechas: "5 DIC 2026",
  fechaCorta: "5 DIC",
  fechaISO: "2026-12-05T19:00:00",

  lugar: "Escuela de Canto en Mazatlán",
  direccion: "Av. Camarón Sábalo 337, Planta Alta, Zona Dorada, Mazatlán",
  ciudad: "Mazatlán, Sinaloa",

  instagram: "https://www.instagram.com/fugattipropaganda/",
  instagramArroba: "@fugattipropaganda",
  instagramDM: "https://ig.me/m/fugattipropaganda",
  instagramCartel: "https://www.instagram.com/p/Df0Ds3mp04M/",

  tiktok: "https://www.tiktok.com/@fugattipropaganda",
  tiktokArroba: "@fugattipropaganda",

  urlBoletos: "https://ig.me/m/fugattipropaganda",

  etiquetaBoletos: "Boletos por DM",

  sitioUrl: "",
  urlCartel: "",
} as const;

export const LOGO_POR_DEFECTO = "/fugatti-logo.png";

export const CARTEL: { nombre: string; nivel: "titular" | "artista" }[] = [
  { nombre: "PROTEA", nivel: "titular" },
  { nombre: "MAR DE JAPÓN", nivel: "titular" },
  { nombre: "TRAPPED BY PRETTY EYES", nivel: "artista" },
  { nombre: "AIKE SYNDICATE", nivel: "artista" },
];

export const CARTEL_IMAGEN = "/fugatti-flyer.jpg";

export const SOBRE = {
  parrafos: [
    "Fugatti Propaganda celebra su tercer aniversario con ¿Te Gusta la Música?: una noche de bandas locales y nacionales en la Escuela de Canto en Mazatlán.",
    "Preventa $50 · día del evento $100. Consigue tus entradas por DM a @fugattipropaganda.",
  ],
  boletos: "Preventa $50 · DM",
} as const;

export const MENSAJE_SIN_EVENTO = "Próxima edición pronto";

export function mensajeCompartirDe(
  festival: Pick<
    FestivalDatos,
    | "mensajeCompartir"
    | "titulo"
    | "subtitulo"
    | "fechas"
    | "lugar"
    | "ciudad"
    | "sobreBoletos"
    | "modoEvento"
  >,
): string {
  if (festival.mensajeCompartir.trim()) return festival.mensajeCompartir.trim();
  if (festival.modoEvento === "sin-evento") return "";
  const partes: string[] = [];
  const titulo = `${festival.titulo} ${festival.subtitulo}`.trim();
  if (titulo) partes.push(titulo);
  const donde = [festival.lugar, festival.ciudad].filter(Boolean).join(", ");
  const cuandoYDonde = [festival.fechas, donde].filter(Boolean).join(" · ");
  if (cuandoYDonde) partes.push(cuandoYDonde);
  if (festival.sobreBoletos) partes.push(festival.sobreBoletos);
  return partes.length ? `${partes.join(". ")}.` : "";
}

export function sitioActual(): string {
  if (FESTIVAL.sitioUrl) return FESTIVAL.sitioUrl;
  if (typeof window !== "undefined") return window.location.origin;
  return "";
}

export type ModoEvento = "evento" | "sin-evento" | "oculto";

export const BOTONES_RADIO: { id: BotonRadioId; etiqueta: string }[] = [
  { id: "letra", etiqueta: "Ver la letra" },
  { id: "cartel", etiqueta: "Ver el cartel" },
  { id: "sobre", etiqueta: "Sobre la radio" },
];

export type BotonRadioId = "letra" | "cartel" | "sobre";

export type FestivalDatos = {
  nombre: string;
  titulo: string;
  subtitulo: string;
  edicion: string;
  fase: string;
  fechas: string;
  fechaISO: string;
  lugar: string;
  direccion: string;
  ciudad: string;

  urlBoletos: string;
  etiquetaBoletos: string;
  logoUrl: string;

  logoHeaderUrl?: string;
  cartelUrl: string;
  sobreParrafos: string[];
  sobreBoletos: string;

  textoBoletos: string;
  mensajeCompartir: string;
  mensajeSinEvento: string;
  colorAcento: string;
  sitioUrl: string;

  urlCartel: string;
  cartelLista: { nombre: string; nivel: "titular" | "artista" }[];

  modoEvento?: ModoEvento;

  botonesOcultos?: BotonRadioId[];

  zonaHoraria?: string;
};

export const FESTIVAL_DEFECTO: FestivalDatos = {
  nombre: "Fugatti",

  zonaHoraria: "",
  titulo: "¿Te Gusta la Música?",
  subtitulo: "3º Aniversario de Fugatti Propaganda",
  edicion: "Edición 2026",
  fase: "Fase 1",
  fechas: "5 DIC 2026",
  fechaISO: "2026-12-05T19:00:00",
  lugar: "Escuela de Canto en Mazatlán",
  direccion: "Av. Camarón Sábalo 337, Planta Alta, Mazatlán",
  ciudad: "Mazatlán, Sinaloa",
  urlBoletos: "https://ig.me/m/fugattipropaganda",
  etiquetaBoletos: "Boletos por DM",
  logoUrl: "/fugatti-logo.png",

  logoHeaderUrl: "",
  cartelUrl: "/fugatti-flyer.jpg",
  sobreParrafos: [
    "Fugatti Propaganda celebra su tercer aniversario con ¿Te Gusta la Música?: una noche de bandas locales y nacionales en la Escuela de Canto en Mazatlán.",
    "Preventa $50 · día del evento $100. Consigue tus entradas por DM a @fugattipropaganda.",
  ],
  sobreBoletos: "Preventa $50 · DM",
  textoBoletos: "Consigue tus entradas por DM a @fugattipropaganda",
  mensajeCompartir: "",
  mensajeSinEvento: "Próximo evento pronto",
  colorAcento: "",
  sitioUrl: "",
  urlCartel: "",
  cartelLista: [
    { nombre: "PROTEA", nivel: "titular" },
    { nombre: "MAR DE JAPÓN", nivel: "titular" },
    { nombre: "TRAPPED BY PRETTY EYES", nivel: "artista" },
    { nombre: "AIKE SYNDICATE", nivel: "artista" },
  ],
};
