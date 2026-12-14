import { KEYS, TV_ONLY_KEYS } from '../actions/keys.js';
import { HEADER_BUTTONS, HEADER_COLORS, SOURCES } from '../config/catalogs.js';
import { has } from '../util.js';

function tvStatus(stateObj) {
  if (!stateObj || stateObj.state === 'unavailable' || stateObj.state === 'unknown') return 'unavailable';
  return stateObj.state === 'off' || stateObj.state === 'standby' ? 'off' : 'on';
}

class StateWaiters {
  constructor() {
    this._pending = new Set();
  }

  wait(hass, entityId, predicate, timeoutMs) {
    const test = (h) => {
      const st = h?.states?.[entityId];
      try {
        return !!st && !!predicate(st);
      } catch {
        return false;
      }
    };
    if (test(hass)) return Promise.resolve(true);

    return new Promise((resolve) => {
      const waiter = {
        test,
        finish: (ok) => {
          clearTimeout(waiter.timer);
          this._pending.delete(waiter);
          resolve(ok);
        },
      };
      waiter.timer = setTimeout(() => waiter.finish(false), timeoutMs);
      this._pending.add(waiter);
    });
  }

  check(hass) {
    for (const waiter of [...this._pending]) {
      if (waiter.test(hass)) waiter.finish(true);
    }
  }

  cancelAll() {
    for (const waiter of [...this._pending]) waiter.finish(false);
  }

  get size() {
    return this._pending.size;
  }
}

const storage = {
  get(key) {
    try { return globalThis.localStorage?.getItem(key) ?? null; } catch { return null; }
  },
  set(key, value) {
    try { globalThis.localStorage?.setItem(key, String(value)); } catch { }
  },
};

const TIMING = Object.freeze({
  holdDelay: 400,
  holdInterval: 250,
  holdMaxRepeats: 40,
  powerOn: 20000,
  powerOff: 10000,
  sourceConfirm: 6000,
});
const SOURCE_ATTEMPTS = 2;
const CENTER_GUARD_MS = 800;
const ROKU_ACCENT = '#6f1ab1';

const TV_MODES = new Set(['audio', 'fuentes', 'info']);

function routeAction(action, { tv, rokuMode, mode }) {
  const tvDevice = { platform: tv.platform, entity: tv.entity };
  const companion = tv.companion;
  if (!action || !rokuMode || !companion?.remote || TV_MODES.has(mode)) return tvDevice;
  const companionDevice = { platform: companion.platform, entity: companion.entity, remote: companion.remote };
  if (action.type === 'text') return companionDevice;
  if (action.type === 'platform') return has(action.by, companion.platform) ? companionDevice : tvDevice;
  if (action.type === 'sequence') {
    const ctx = { tv, rokuMode, mode };
    return action.steps.every((step) => routeAction(step, ctx).entity === companion.entity) ? companionDevice : tvDevice;
  }
  if (action.type === 'key' && !TV_ONLY_KEYS.has(action.key) && KEYS[action.key][companion.platform]) return companionDevice;
  return tvDevice;
}

const normSource = (s) => String(s ?? '').trim().toLowerCase();

function sourceMatches(stateObj, candidates, preferAppName = false) {
  const attrs = stateObj?.attributes ?? {};
  const current = normSource(preferAppName ? (attrs.app_name || attrs.source) : attrs.source);
  return current !== '' && candidates.some((c) => normSource(c) === current);
}

function resolveSourceName(stateObj, candidates) {
  const list = stateObj?.attributes?.source_list;
  if (Array.isArray(list)) {
    for (const candidate of candidates) {
      const match = list.find((s) => normSource(s) === normSource(candidate));
      if (match) return match;
    }
  }
  return candidates[0];
}

const YT_ACTIVE = new Set(['playing', 'paused', 'buffering']);
const YT_ID = /^[\w-]{11}$/;

function nowPlaying(stateObj) {
  if (!stateObj || !YT_ACTIVE.has(stateObj.state)) return null;
  const a = stateObj.attributes ?? {};
  const title = a.title ?? a.media_title;
  if (!title) return null;
  const videoId = a.video_id ?? a.media_content_id ?? null;
  const num = (v) => (Number.isFinite(Number(v)) && v !== null && v !== '' ? Number(v) : null);
  const at = Date.parse(a.position_updated_at ?? a.media_position_updated_at ?? '');
  return {
    state: stateObj.state,
    title: String(title),
    channel: a.channel ?? a.media_artist ?? '',
    videoId,
    picture: YT_ID.test(videoId ?? '') ? `https://i.ytimg.com/vi/${videoId}/mqdefault.jpg` : (a.thumbnail ?? a.entity_picture ?? null),
    duration: num(a.duration ?? a.media_duration),
    position: num(a.position ?? a.media_position),
    positionAt: Number.isFinite(at) ? at : null,
    ad: a.ad_playing === true,
  };
}

function playbackPosition(media, nowMs) {
  if (!media || media.position === null) return null;
  let pos = media.position;
  if (media.state === 'playing' && media.positionAt !== null) pos += Math.max(0, nowMs - media.positionAt) / 1000;
  return media.duration ? Math.min(pos, media.duration) : pos;
}

function formatTime(seconds) {
  const s = Math.max(0, Math.floor(seconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const ss = String(s % 60).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${m}:${ss}`;
}

function findYoutubeEntity(entities, tvEntity) {
  const deviceId = entities?.[tvEntity]?.device_id;
  if (!deviceId) return null;
  for (const e of Object.values(entities)) {
    if (e.device_id === deviceId && e.platform === 'extraiot_youtube_tv' && e.entity_id.startsWith('sensor.')) return e.entity_id;
  }
  return null;
}

function describeNow({ status, busy, roku, hasCompanion, tvState, rokuState, streaming, youtube = null }) {
  const blank = { sub: '', accent: null, sourceId: null, media: null };
  if (busy) return { ...blank, title: busy, icon: 'mdi:television' };
  if (status === 'unavailable') return { ...blank, title: 'Sin conexión', sub: 'Revisa que la TV esté conectada a la red.', icon: 'mdi:wifi-off' };
  if (status === 'off') return { ...blank, title: 'Apagada', icon: 'mdi:television-off' };

  const sub = hasCompanion ? (roku ? 'En el Roku' : 'En la TV') : '';
  const source = roku
    ? SOURCES.find((s) => s.rokuSource && sourceMatches(rokuState, [s.rokuSource], true))
    : SOURCES.find((s) => s.service && sourceMatches(tvState, s.alternates ?? [s.service]));

  if (source) {
    const slot = streaming.find((sl) => sl.source.id === source.id);
    const media = !roku && source.id === 'YouTube' ? youtube : null;
    return {
      title: media ? media.title : source.name,
      sub: media ? media.channel : sub,
      media,
      icon: slot?.icon ?? source.icon,
      accent: slot?.accent ?? source.accent ?? (roku ? ROKU_ACCENT : null),
      sourceId: source.id,
    };
  }
  const attrs = (roku ? rokuState : tvState)?.attributes ?? {};
  const raw = roku ? (attrs.app_name || attrs.source) : attrs.source;
  return {
    title: raw || (roku ? 'Roku' : 'Encendida'),
    sub,
    icon: roku ? 'mdi:remote-tv' : /hdmi/i.test(raw ?? '') ? 'mdi:hdmi-port' : 'mdi:television-play',
    accent: roku ? ROKU_ACCENT : null,
    sourceId: null,
    media: null,
  };
}

function resolvePalette({ palettes, theme, roku, appRef, rokuRef, cardRef }) {
  const levels = [appRef, roku ? rokuRef : null, cardRef];
  for (const ref of levels) {
    const name = ref?.[theme];
    if (name && Object.hasOwn(palettes, name)) return palettes[name];
  }
  return null;
}

function paletteTokens(palette) {
  const t = {};
  if (!palette) return t;
  const { base, background, button, text, accent, on } = palette;
  const dark = base === 'dark';
  if (background) {
    t['--tv-surface'] = background;
    t['--tv-surface-top'] = `color-mix(in srgb, ${background} ${dark ? 95 : 55}%, #fff)`;
  }
  if (button) {
    t['--tv-raised'] = dark ? `color-mix(in srgb, ${button} 75%, transparent)` : button;
    t['--tv-raised-2'] = dark ? `color-mix(in srgb, ${button} 40%, transparent)` : `color-mix(in srgb, ${button} 80%, var(--tv-surface))`;
    t['--tv-thumb'] = button;
  }
  if (text) {
    t['--tv-ink'] = text;
    t['--tv-ink-2'] = `color-mix(in srgb, ${text} 64%, var(--tv-surface))`;
    t['--tv-line'] = `color-mix(in srgb, ${text} ${dark ? 10 : 13}%, transparent)`;
  }
  if (accent) {
    t['--tv-accent-default'] = accent;
    t['--tv-blob'] = `color-mix(in srgb, ${accent} 60%, ${dark ? '#000' : '#fff'})`;
  }
  if (on) t['--tv-on'] = on;
  return t;
}

function entityOnOff(stateObj) {
  if (!stateObj || stateObj.state === 'unavailable' || stateObj.state === 'unknown') return 'unavailable';
  return stateObj.state === 'on' ? 'on' : 'off';
}

const STATE_WORDS = { on: 'activo', off: 'desactivado', unavailable: 'no disponible' };

function headerButtons(header, { hidden = false, states = {} } = {}) {
  const plainExit = (b) => b.id === 'top_left' && b.action?.type === 'key' && b.action.key === 'exit';
  const visible = hidden ? [] : header.filter((b) => b.action && !plainExit(b));
  const colored = visible.length > 1;
  return header.map((b) => {
    const shown = visible.includes(b);
    const ownColor = b.color ?? HEADER_COLORS[HEADER_BUTTONS.indexOf(b.id)];
    const stateObj = b.stateEntity ? states?.[b.stateEntity] : null;
    const label = b.label ?? stateObj?.attributes?.friendly_name ?? (b.action?.type === 'service' ? b.action.data?.entity_id : 'Acción');
    const button = { id: b.id, hidden: !shown, icon: b.icon, label, title: label, color: shown && colored ? ownColor : null, state: null, action: b.action };
    if (!b.stateEntity) return button;
    const state = entityOnOff(stateObj);
    return {
      ...button,
      state,
      icon: state === 'on' ? b.icon : (b.iconOff ?? b.icon),
      title: `${label}: ${STATE_WORDS[state]}`,
      color: shown && state === 'on' ? ownColor : null,
    };
  });
}

const POWER_ON_HINTS = {
  lg: 'La TV no confirmó el encendido. En LG, revisa que el encendido (Wake on LAN) esté configurado en HA.',
  lg_rs232: 'La TV no confirmó el encendido. Revisa que el servicio lgtv-mqtt esté conectado a la TV y al broker MQTT.',
};

function powerOnFailedMessage(platform) {
  return has(POWER_ON_HINTS, platform) ? POWER_ON_HINTS[platform] : 'La TV no confirmó el encendido.';
}

export { CENTER_GUARD_MS, powerOnFailedMessage, headerButtons, SOURCE_ATTEMPTS, StateWaiters, TIMING, describeNow, findYoutubeEntity, formatTime, nowPlaying, paletteTokens, playbackPosition, resolvePalette, resolveSourceName, routeAction, sourceMatches, storage, tvStatus };
