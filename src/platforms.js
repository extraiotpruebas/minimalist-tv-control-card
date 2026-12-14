import { INPUTS } from './actions/inputs.js';
import { has } from './util.js';

class UnsupportedActionError extends Error {
  constructor(platformId, what) {
    super(`La plataforma "${platformId}" no soporta: ${what}`);
    this.name = 'UnsupportedActionError';
  }
}

const PLATFORMS = {
  lg: {
    id: 'lg',
    label: 'LG webOS',
    integration: 'webostv',
    supportsCommands: true,
    sendCode(hass, device, code) {
      return hass.callService('webostv', 'button', { entity_id: device.entity, button: code });
    },
    sendCommand(hass, device, command, payload) {
      const data = { entity_id: device.entity, command };
      if (payload && Object.keys(payload).length) data.payload = payload;
      return hass.callService('webostv', 'command', data);
    },
    selectInput(hass, device, input) {
      const target = INPUTS[input]?.lg;
      if (!target) return Promise.reject(new UnsupportedActionError(this.id, `entrada "${input}"`));
      return target.app
        ? this.sendCommand(hass, device, 'system.launcher/launch', { id: target.app })
        : this.sendCommand(hass, device, 'tv/switchInput', { inputId: target.inputId });
    },
    showMessage(hass, device, message) {
      return this.sendCommand(hass, device, 'system.notifications/createToast', { message });
    },
    openUrl(hass, device, url) {
      return this.sendCommand(hass, device, 'system.launcher/open', { target: url });
    },
    typeText(hass, device, text) {
      return this.sendCommand(hass, device, 'com.webos.service.ime/insertText', { text, replace: 0 });
    },
    deleteText(hass, device) {
      return this.sendCommand(hass, device, 'com.webos.service.ime/deleteCharacters', { count: 1 });
    },
    sendEnter(hass, device) {
      return this.sendCommand(hass, device, 'com.webos.service.ime/sendEnterKey');
    },
  },

  samsung: {
    id: 'samsung',
    label: 'Samsung (SamsungTV Smart)',
    integration: 'samsungtv_smart',
    supportsCommands: false,
    sendCode(hass, device, code) {
      return hass.callService('media_player', 'play_media', {
        entity_id: device.entity,
        media_content_type: 'send_key',
        media_content_id: code,
      });
    },
    selectInput(hass, device, input) {
      const code = INPUTS[input]?.samsung;
      if (!code) return Promise.reject(new UnsupportedActionError(this.id, `entrada "${input}"`));
      return this.sendCode(hass, device, code);
    },
  },

  roku: {
    id: 'roku',
    label: 'Roku',
    integration: 'roku',
    supportsCommands: false,
    sendCode(hass, device, code) {
      return hass.callService('remote', 'send_command', { entity_id: device.remote, command: code });
    },
    typeText(hass, device, text) {
      return this.sendCode(hass, device, `Lit_${text}`);
    },
    deleteText(hass, device) {
      return this.sendCode(hass, device, 'backspace');
    },
    sendEnter(hass, device) {
      return this.sendCode(hass, device, 'enter');
    },
    searchText(hass, device, keyword) {
      return hass.callService('roku', 'search', { entity_id: device.entity, keyword });
    },
  },

  // LG por RS-232: el servicio lgtv-mqtt habla con la TV por el puerto serie y la integración
  // lgtv_mqtt de HA crea un media_player y un remote en el mismo dispositivo
  // (https://github.com/ExtraIoT/LG-RS232-ESP-Control). La tarjeta solo llama a esas entidades.
  lg_rs232: {
    id: 'lg_rs232',
    label: 'LG por RS-232 (lgtv-mqtt)',
    integration: 'lgtv_mqtt',
    supportsCommands: false,
    // Cada tecla pasa por el puerto serie (~9600 baud) y el servicio las atiende en fila: si la
    // tarjeta repitiera una flecha cada 250 ms se encolarían y el cursor seguiría al soltar.
    supportsHold: false,
    sendCode(hass, device, code) {
      if (code === LG_RS232_MUTE) {
        // El servicio no tiene tecla de silencio: se alterna con el estado del media_player.
        const muted = hass.states?.[device.entity]?.attributes?.is_volume_muted === true;
        return hass.callService('media_player', 'volume_mute', { entity_id: device.entity, is_volume_muted: !muted });
      }
      const remote = device.remote || remoteOfTv(hass.entities, device.entity, this.integration);
      if (!remote) {
        return Promise.reject(new Error(`No encontré el remote de ${device.entity}: revisa que la integración lgtv_mqtt esté configurada.`));
      }
      return hass.callService('remote', 'send_command', { entity_id: remote, command: code });
    },
    selectInput(hass, device, input) {
      const source = INPUTS[input]?.lg_rs232;
      if (!source) return Promise.reject(new UnsupportedActionError(this.id, `entrada "${input}"`));
      return this.selectSource(hass, device, source);
    },
  },
};

const LG_RS232_MUTE = 'mute';

// El remote que la misma integración creó en el dispositivo de la TV (registro de entidades de HA).
function remoteOfTv(entities, entityId, integration) {
  const deviceId = entities?.[entityId]?.device_id;
  if (!deviceId) return null;
  return Object.values(entities).find((e) => e?.device_id === deviceId && e.platform === integration
    && typeof e.entity_id === 'string' && e.entity_id.startsWith('remote.'))?.entity_id ?? null;
}

const PLATFORM_DEFAULTS = {
  selectSource(hass, device, source) {
    return hass.callService('media_player', 'select_source', { entity_id: device.entity, source });
  },
  turnOn(hass, device) {
    return hass.callService('media_player', 'turn_on', { entity_id: device.entity });
  },
  turnOff(hass, device) {
    return hass.callService('media_player', 'turn_off', { entity_id: device.entity });
  },
  sendCommand() {
    return Promise.reject(new UnsupportedActionError(this.id, 'commands'));
  },
  selectInput(hass, device, input) {
    return Promise.reject(new UnsupportedActionError(this.id, `entrada "${input}"`));
  },
  showMessage() {
    return Promise.reject(new UnsupportedActionError(this.id, 'mensaje en pantalla'));
  },
  openUrl() {
    return Promise.reject(new UnsupportedActionError(this.id, 'abrir una página'));
  },
  typeText() {
    return Promise.reject(new UnsupportedActionError(this.id, 'escribir texto'));
  },
  deleteText() {
    return Promise.reject(new UnsupportedActionError(this.id, 'escribir texto'));
  },
  sendEnter() {
    return Promise.reject(new UnsupportedActionError(this.id, 'escribir texto'));
  },
  searchText() {
    return Promise.reject(new UnsupportedActionError(this.id, 'buscar'));
  },
};
for (const platform of Object.values(PLATFORMS)) {
  Object.setPrototypeOf(platform, PLATFORM_DEFAULTS);
}

function getPlatform(id) {
  return has(PLATFORMS, id) ? PLATFORMS[id] : null;
}

const TV_PLATFORM_IDS = ['lg', 'samsung', 'lg_rs232'];

function platformSupportsHold(id) {
  return getPlatform(id)?.supportsHold !== false;
}

function platformFromIntegration(integration) {
  if (!integration) return null;
  return Object.values(PLATFORMS).find((p) => p.integration === integration)?.id ?? null;
}

function platformOfEntity(entities, entityId) {
  return platformFromIntegration(entities?.[entityId]?.platform);
}

function findTvEntities(entities, platforms = TV_PLATFORM_IDS) {
  return Object.values(entities ?? {})
    .filter((e) => typeof e?.entity_id === 'string' && e.entity_id.startsWith('media_player.') && !e.hidden)
    .map((e) => ({ entity: e.entity_id, platform: platformFromIntegration(e.platform) }))
    .filter((e) => platforms.includes(e.platform))
    .sort((a, b) => a.entity.localeCompare(b.entity));
}

export { PLATFORMS, TV_PLATFORM_IDS, UnsupportedActionError, findTvEntities, getPlatform, platformFromIntegration, platformOfEntity, platformSupportsHold };
