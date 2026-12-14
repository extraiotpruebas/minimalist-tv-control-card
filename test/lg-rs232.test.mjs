// Plataforma lg_rs232: LG por RS-232 a través de la integración lgtv_mqtt
// (https://github.com/ExtraIoT/LG-RS232-ESP-Control, custom_components/lgtv_mqtt).
// Esa integración crea un media_player y un remote en el mismo dispositivo; el remote
// acepta: up, down, left, right, ok, back, exit, menu, home, input, info, vol_up, vol_down, wake.
import assert from 'node:assert/strict';
import test from 'node:test';

import { KEYS } from '../src/actions/keys.js';
import { parseAction } from '../src/actions/parse.js';
import { powerOnFailedMessage } from '../src/card/logic.js';
import { normalizeConfig } from '../src/config/normalize.js';
import { DEVICE_FILTERS, TV_PLATFORM_OPTIONS, entityFilterFor } from '../src/editor/catalogs.js';
import { executeAction } from '../src/execute.js';
import {
  TV_PLATFORM_IDS,
  UnsupportedActionError,
  findTvEntities,
  getPlatform,
  platformOfEntity,
  platformSupportsHold,
} from '../src/platforms.js';
import { createFakeHass } from './helpers.mjs';

const TV = { platform: 'lg_rs232', entity: 'media_player.pantalla' };
const ENTITIES = {
  'media_player.pantalla': { entity_id: 'media_player.pantalla', platform: 'lgtv_mqtt', device_id: 'dev1' },
  'remote.pantalla_control_remoto': { entity_id: 'remote.pantalla_control_remoto', platform: 'lgtv_mqtt', device_id: 'dev1' },
  // entidades MQTT del servicio en el mismo dispositivo: no son el remote
  'switch.pantalla_encendida': { entity_id: 'switch.pantalla_encendida', platform: 'mqtt', device_id: 'dev1' },
  // otra pantalla con la misma integración
  'media_player.sala': { entity_id: 'media_player.sala', platform: 'lgtv_mqtt', device_id: 'dev2' },
  'remote.sala_control_remoto': { entity_id: 'remote.sala_control_remoto', platform: 'lgtv_mqtt', device_id: 'dev2' },
  'media_player.lg_webos': { entity_id: 'media_player.lg_webos', platform: 'webostv', device_id: 'dev3' },
};
// el servicio solo tiene estas teclas (lgproto.classic.IR_KEYS)
const SERVICE_KEYS = new Set(['up', 'down', 'left', 'right', 'ok', 'back', 'exit', 'menu', 'home', 'input', 'info', 'vol_up', 'vol_down']);

function hassWith(states = {}) {
  const hass = createFakeHass({ states });
  hass.entities = ENTITIES;
  return hass;
}

test('lg_rs232: es una plataforma de TV ligada a la integración lgtv_mqtt', () => {
  const p = getPlatform('lg_rs232');
  assert.equal(p.integration, 'lgtv_mqtt');
  assert.equal(p.supportsCommands, false);
  assert.ok(TV_PLATFORM_IDS.includes('lg_rs232'));
  assert.equal(platformOfEntity(ENTITIES, 'media_player.pantalla'), 'lg_rs232');
  assert.deepEqual(findTvEntities(ENTITIES).map((t) => t.entity), ['media_player.lg_webos', 'media_player.pantalla', 'media_player.sala']);
});

test('lg_rs232: las teclas van al remote del mismo dispositivo, con los nombres del servicio', async () => {
  const hass = hassWith();
  for (const key of ['up', 'down', 'left', 'right', 'enter', 'back', 'exit', 'home', 'menu', 'info', 'input_menu', 'vol_up', 'vol_down']) {
    await executeAction(hass, parseAction(key), TV);
  }
  assert.ok(hass.calls.every((c) => c.domain === 'remote' && c.service === 'send_command'));
  assert.ok(hass.calls.every((c) => c.data.entity_id === 'remote.pantalla_control_remoto'));
  assert.deepEqual(hass.calls.map((c) => c.data.command),
    ['up', 'down', 'left', 'right', 'ok', 'back', 'exit', 'home', 'menu', 'info', 'input', 'vol_up', 'vol_down']);
});

test('lg_rs232: cada código de tecla existe en el servicio (salvo mute, que va por el media_player)', () => {
  for (const [key, def] of Object.entries(KEYS)) {
    const code = def.lg_rs232;
    if (!code || key === 'mute') continue;
    assert.ok(SERVICE_KEYS.has(code), `${key}: "${code}" no es una tecla del servicio lgtv-mqtt`);
  }
});

test('lg_rs232: otra pantalla usa su propio remote', async () => {
  const hass = hassWith();
  await executeAction(hass, parseAction('up'), { platform: 'lg_rs232', entity: 'media_player.sala' });
  assert.equal(hass.calls[0].data.entity_id, 'remote.sala_control_remoto');
});

test('lg_rs232: un remote indicado a mano tiene prioridad', async () => {
  const hass = hassWith();
  await executeAction(hass, parseAction('up'), { ...TV, remote: 'remote.otro' });
  assert.equal(hass.calls[0].data.entity_id, 'remote.otro');
});

test('lg_rs232: sin remote en el registro se rechaza sin llamar a HA', async () => {
  const hass = createFakeHass();
  hass.entities = { 'media_player.pantalla': ENTITIES['media_player.pantalla'] };
  await assert.rejects(executeAction(hass, parseAction('up'), TV), /remote/);
  assert.equal(hass.calls.length, 0);
});

test('lg_rs232: silencio alterna con media_player.volume_mute según el estado', async () => {
  const muted = hassWith({ 'media_player.pantalla': { state: 'on', attributes: { is_volume_muted: true } } });
  await executeAction(muted, parseAction('mute'), TV);
  const unmuted = hassWith({ 'media_player.pantalla': { state: 'on', attributes: { is_volume_muted: false } } });
  await executeAction(unmuted, parseAction('mute'), TV);
  assert.deepEqual([...muted.calls, ...unmuted.calls], [
    { domain: 'media_player', service: 'volume_mute', data: { entity_id: 'media_player.pantalla', is_volume_muted: false } },
    { domain: 'media_player', service: 'volume_mute', data: { entity_id: 'media_player.pantalla', is_volume_muted: true } },
  ]);
});

test('lg_rs232: entradas HDMI por select_source con el nombre del servicio', async () => {
  const hass = hassWith();
  await executeAction(hass, parseAction('input:hdmi1'), TV);
  await executeAction(hass, parseAction('input:hdmi3'), TV);
  await executeAction(hass, parseAction('source:Android'), TV);
  assert.deepEqual(hass.calls, [
    { domain: 'media_player', service: 'select_source', data: { entity_id: 'media_player.pantalla', source: 'HDMI 1' } },
    { domain: 'media_player', service: 'select_source', data: { entity_id: 'media_player.pantalla', source: 'HDMI 3' } },
    { domain: 'media_player', service: 'select_source', data: { entity_id: 'media_player.pantalla', source: 'Android' } },
  ]);
});

test('lg_rs232: lo que la TV no tiene se rechaza sin llamar a HA', async () => {
  const hass = hassWith();
  for (const raw of ['input:hdmi4', 'input:tv', 'ch_up', 'play', 'red', 'digit_1', 'command:tv/switchInput',
    { type: 'toast', message: 'hola' }, { type: 'text', text: 'abc' }]) {
    await assert.rejects(executeAction(hass, parseAction(raw), TV), UnsupportedActionError, JSON.stringify(raw));
  }
  assert.equal(hass.calls.length, 0);
});

test('lg_rs232: encender y apagar por el media_player', async () => {
  const hass = hassWith();
  await getPlatform('lg_rs232').turnOn(hass, TV);
  await getPlatform('lg_rs232').turnOff(hass, TV);
  assert.deepEqual(hass.calls.map((c) => `${c.domain}.${c.service}`), ['media_player.turn_on', 'media_player.turn_off']);
});

test('lg_rs232: sin repetición al mantener presionado (el RS-232 encolaría teclas)', () => {
  assert.equal(platformSupportsHold('lg_rs232'), false);
  for (const id of ['lg', 'samsung', 'roku']) assert.equal(platformSupportsHold(id), true);
});

test('lg_rs232: aviso propio si la TV no confirma el encendido', () => {
  assert.match(powerOnFailedMessage('lg_rs232'), /lgtv-mqtt/);
  assert.match(powerOnFailedMessage('lg'), /Wake on LAN/);
  assert.equal(powerOnFailedMessage('samsung'), 'La TV no confirmó el encendido.');
});

test('lg_rs232: el YAML acepta platform lg_rs232 (y no lo confunde con LG webOS)', () => {
  for (const value of ['lg_rs232', 'LG RS-232', 'lgtv_mqtt']) {
    const model = normalizeConfig({ card_id: 'x', tvs: [{ name: 'Pantalla', entity: 'media_player.pantalla', platform: value }] });
    assert.equal(model.tvs[0].platform, 'lg_rs232', value);
    assert.deepEqual(model.warnings, [], value);
  }
});

test('lg_rs232: aparece en el editor (marca y filtro de entidades)', () => {
  assert.ok(TV_PLATFORM_OPTIONS.some((o) => o.value === 'lg_rs232'));
  assert.deepEqual(DEVICE_FILTERS.lg_rs232.platforms, ['lg_rs232']);
  assert.deepEqual(entityFilterFor('lg_rs232'), [{ domain: 'media_player', integration: 'lgtv_mqtt' }]);
  assert.ok(entityFilterFor('general').some((f) => f.integration === 'lgtv_mqtt'));
});
