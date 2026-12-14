import { INPUTS } from '../actions/inputs.js';
import { KEYS } from '../actions/keys.js';
import { SOURCES } from '../config/catalogs.js';
import { PLATFORMS, TV_PLATFORM_IDS, platformOfEntity } from '../platforms.js';

const ACTION_UI_TYPES = {
  default: 'Predeterminada',
  none: 'Ninguna',
  key: 'Tecla',
  input: 'Entrada (HDMI / antena)',
  source: 'Fuente por nombre (select_source)',
  script: 'Script o escena',
  service: 'Servicio de HA',
  command: 'Command LG (webOS)',
  toast: 'Mensaje en pantalla (solo LG)',
  url: 'Abrir una página en la TV (solo LG)',
  button: 'Botón crudo (código)',
  sequence: 'Secuencia de pasos (p. ej. un PIN)',
  numpad: 'Abrir teclado numérico',
  platform: 'Distinta por marca',
};
const ALL_ACTION_TYPES = ['key', 'input', 'source', 'script', 'service', 'command', 'toast', 'url', 'button', 'sequence', 'numpad', 'platform'];
const STEP_ACTION_TYPES = ['key', 'button', 'command', 'toast', 'url', 'input', 'source', 'script', 'service'];
const BRAND_ACTION_TYPES = ['key', 'input', 'source', 'script', 'service', 'command', 'toast', 'url', 'button', 'sequence'];
const BRANDS = [['lg', 'LG'], ['samsung', 'Samsung'], ['roku', 'Roku'], ['lg_rs232', 'LG RS-232'], ['default', 'Otras marcas']];

const PLATFORM_NAMES = { lg: 'LG', samsung: 'Samsung', roku: 'Roku', lg_rs232: 'LG RS-232' };
const KEY_OPTIONS = Object.entries(KEYS).map(([id, def]) => {
  const brands = ['lg', 'samsung', 'roku', 'lg_rs232'].filter((p) => def[p]).map((p) => PLATFORM_NAMES[p]);
  return { value: id, label: `${def.label} (${id}) · ${brands.join(', ') || 'ninguna'}` };
});

const LG_COMMANDS = [
  { value: 'system.launcher/launch', label: 'Abrir app · payload: { id: "netflix" }' },
  { value: 'tv/switchInput', label: 'Cambiar entrada · payload: { inputId: "HDMI_1" }' },
  { value: 'com.webos.service.tvpower/power/turnOffScreen', label: 'Apagar la pantalla (el audio sigue)' },
  { value: 'com.webos.service.tvpower/power/turnOnScreen', label: 'Encender la pantalla' },
  { value: 'system.notifications/createToast', label: 'Mostrar un mensaje · payload: { message: "Hola" }' },
  { value: 'media.controls/play', label: 'Play' },
  { value: 'media.controls/pause', label: 'Pausa' },
  { value: 'media.controls/stop', label: 'Stop' },
  { value: 'media.controls/rewind', label: 'Rebobinar' },
  { value: 'media.controls/fastForward', label: 'Avance rápido' },
  { value: 'com.webos.service.ime/insertText', label: 'Escribir texto · payload: { text: "abc", replace: 0 }' },
  { value: 'system.launcher/open', label: 'Abrir URL en el navegador · payload: { target: "https://…" }' },
];

const INPUT_OPTIONS = Object.entries(INPUTS).map(([id, def]) => ({ value: id, label: def.label }));
const SOURCE_OPTIONS = SOURCES.map((s) => ({ value: s.id, label: s.service ? s.name : `${s.name} (solo por Roku)` }));
const STYLE_OPTIONS = [
  { value: 'relieve', label: 'Relieve (predeterminado)' },
  { value: 'halo', label: 'Halo' },
  { value: 'cristal', label: 'Cristal' },
];
const THEME_OPTIONS = [
  { value: 'dark', label: 'Oscuro (predeterminado)' },
  { value: 'light', label: 'Claro' },
  { value: 'auto', label: 'Automático (sigue a HA)' },
];
const TV_PLATFORM_OPTIONS = [
  { value: 'lg', label: 'LG (webOS)' },
  { value: 'samsung', label: 'Samsung' },
  { value: 'lg_rs232', label: 'LG por RS-232 (lgtv-mqtt)' },
];

const DEVICE_FILTERS = {
  general: { label: 'General (todas las TVs)', platforms: TV_PLATFORM_IDS },
  samsung: { label: 'Samsung', platforms: ['samsung'] },
  lg: { label: 'LG', platforms: ['lg'] },
  lg_rs232: { label: 'LG por RS-232 (lgtv-mqtt)', platforms: ['lg_rs232'] },
  todos: { label: 'Cualquier media_player (sin filtro)', platforms: null },
};
const DEVICE_FILTER_OPTIONS = Object.entries(DEVICE_FILTERS).map(([value, f]) => ({ value, label: f.label }));

const UNSUPPORTED_TV_INTEGRATIONS = {
  samsungtv: 'es una Samsung con la integración oficial de HA (samsungtv). La tarjeta manda las teclas con SamsungTV Smart (HACS): instálala para esta TV y elige su entidad.',
};

function entityFilterFor(key) {
  const platforms = (DEVICE_FILTERS[key] ?? DEVICE_FILTERS.general).platforms;
  if (!platforms) return { domain: 'media_player' };
  return platforms.map((id) => ({ domain: 'media_player', integration: PLATFORMS[id].integration }));
}

function defaultDeviceFilter(entities, entity) {
  if (!entity) return 'general';
  const platform = platformOfEntity(entities, entity);
  if (platform && Object.hasOwn(DEVICE_FILTERS, platform)) return platform;
  return entities?.[entity] ? 'todos' : 'general';
}
const DIRECTION_LABELS = { up: 'Arriba', left: 'Izquierda', right: 'Derecha', down: 'Abajo' };
const BUTTON_LABELS = {
  top_left: 'Botón del encabezado',
  top_2: 'Botón del encabezado 2',
  top_3: 'Botón del encabezado 3',
  power: 'Encender / apagar',
  center: 'Centro del touchpad (OK)',
  back: 'Atrás',
  home: 'Inicio',
  exit: 'Salir',
  menu: 'Menú',
};
const DEFAULT_MODES = ['menu', 'busqueda', 'audio'];

export { ACTION_UI_TYPES, ALL_ACTION_TYPES, BRANDS, BRAND_ACTION_TYPES, BUTTON_LABELS, DEFAULT_MODES, DEVICE_FILTERS, DEVICE_FILTER_OPTIONS, DIRECTION_LABELS, defaultDeviceFilter, entityFilterFor, INPUT_OPTIONS, KEY_OPTIONS, LG_COMMANDS, SOURCE_OPTIONS, STEP_ACTION_TYPES, STYLE_OPTIONS, THEME_OPTIONS, TV_PLATFORM_OPTIONS, UNSUPPORTED_TV_INTEGRATIONS };
