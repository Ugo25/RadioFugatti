export {
  RADIO_CONFIG,
  TEXTOS,
  apiConectada,
  formatearTiempo,
  formatearRestante,
  type Cancion,
  type Silencio,
} from "./radio-config";
export { pedirSenal, obtenerOyentes } from "./radio-senal";
export { pedirLetra } from "./radio-letras";
export { useRadio } from "./radio-hook";
export { useOyentes, useLetra } from "./radio-hooks-consulta";
