import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normalizeConfig, serializeV4, buildEditorView, applyOp, applyFormChange, headerButtons } from '../src/index.js';

const V4 = { card_id: 'sala', tvs: [{ name: 'Sala', entity: 'media_player.sala', platform: 'samsung' }], modes: ['menu', 'busqueda', 'audio'] };
const PIN = { type: 'sequence', steps: ['digit_0', 'digit_2', 'digit_4'], delay: 400 };
const THREE = {
  ...V4,
  buttons: {
    top_left: { icon: 'mdi:palette', action: 'script.modo_arte', label: 'Modo arte' },
    top_2: { icon: 'mdi:numeric', action: PIN },
    top_3: { action: 'script.luces_cine', color: '16, 185, 129' },
  },
};
const header = (config, tv = 0) => normalizeConfig(config).tvs[tv].settings.header;
const view = (config) => buildEditorView(config, { model: normalizeConfig(config), error: null });
const node = (nodes, key) => nodes.find((n) => n.key === key);
const items = (nodes) => nodes.flatMap((n) => [...(n.items ?? []), ...(n.actions ?? [])]);

test('normalize: top_2 y top_3 solo existen si se agregan; top_left siempre', () => {
  assert.deepEqual(header(V4).map((b) => b.id), ['top_left']);
  const h = header(THREE);
  assert.deepEqual(h.map((b) => b.id), ['top_left', 'top_2', 'top_3']);
  assert.equal(h[0].label, 'Modo arte');
  assert.deepEqual(h[1].action.steps.map((s) => s.key), ['digit_0', 'digit_2', 'digit_4'], 'la secuencia del PIN');
  assert.equal(h[2].icon, 'mdi:gesture-tap-button', 'ícono por defecto de un botón nuevo');
  assert.equal(h[2].color, 'rgb(16, 185, 129)');
  assert.equal(header({ ...V4, buttons: { top_2: 'script.x' } })[1].action.data.entity_id, 'script.x', 'atajo de texto');
  assert.deepEqual(header({ ...V4, buttons: { top_2: {} } })[1].action, null, 'recién agregado: sin acción');
});

test('vista: sin color con un solo botón; con varios, color fijo por posición o el elegido', () => {
  const one = headerButtons(header({ ...V4, buttons: { top_left: { action: 'script.modo_arte', color: '#123456' } } }));
  assert.deepEqual(one.map((b) => [b.hidden, b.color]), [[false, null]], 'solo uno: como hoy');
  const three = headerButtons(header(THREE));
  assert.deepEqual(three.map((b) => b.color), ['#7c4dff', '#f59e0b', 'rgb(16, 185, 129)']);
  assert.deepEqual(three.map((b) => b.label), ['Modo arte', 'Acción', 'script.luces_cine']);
});

test('vista: top_left que solo manda Salir se oculta, los extras se ven y toman su color', () => {
  const h = headerButtons(header({ ...V4, buttons: { top_2: { action: 'script.a' }, top_3: { action: 'script.b' } } }));
  assert.deepEqual(h.map((b) => [b.id, b.hidden]), [['top_left', true], ['top_2', false], ['top_3', false]]);
  assert.deepEqual(h.map((b) => b.color), [null, '#f59e0b', '#10b981'], 'el color va por posición, no por orden visible');
  const lone = headerButtons(header({ ...V4, buttons: { top_2: { action: 'script.a' } } }));
  assert.deepEqual(lone.map((b) => [b.hidden, b.color]), [[true, null], [false, null]], 'un solo botón visible: sin color');
  const empty = headerButtons(header({ ...V4, buttons: { top_2: {} } }));
  assert.equal(empty[1].hidden, true, 'sin acción no se dibuja');
});

test('Roku: los tres se ocultan y se avisa', () => {
  const roku = { ...THREE, tvs: [{ ...V4.tvs[0], companion: { media_entity: 'media_player.roku' } }] };
  assert.ok(headerButtons(header(roku), { hidden: true }).every((b) => b.hidden));
  assert.match(normalizeConfig(roku).warnings.join(), /botones extra del encabezado se ocultan/);
});

test('overrides: los botones se heredan uno por uno', () => {
  const cfg = {
    ...THREE,
    tvs: [
      { ...V4.tvs[0], overrides: { buttons: { top_2: { action: 'script.otro_pin' } } } },
      { name: 'Cuarto', entity: 'media_player.cuarto', overrides: { buttons: { top_3: null, back: { icon: 'mdi:arrow-left' } } } },
      { name: 'Bar', entity: 'media_player.bar', overrides: { buttons: { top_left: {} } } },
    ],
  };
  const [sala, cuarto, bar] = normalizeConfig(cfg).tvs.map((t) => t.settings);
  assert.equal(sala.header[0].label, 'Modo arte', 'hereda top_left global');
  assert.equal(sala.header[1].action.data.entity_id, 'script.otro_pin', 'cambia solo top_2');
  assert.equal(sala.header[2].action.data.entity_id, 'script.luces_cine', 'hereda top_3');
  assert.deepEqual(cuarto.header.map((b) => b.id), ['top_left', 'top_2'], 'null quita un extra en esa TV');
  assert.equal(cuarto.buttons.back.icon, 'mdi:arrow-left');
  assert.deepEqual(bar.buttons.top_left.action, { type: 'key', key: 'exit' }, '{} vuelve al predeterminado');
});

test('serializeV4: guarda los extras, sus etiquetas y colores; en overrides solo lo que cambia', () => {
  const out = serializeV4(THREE);
  assert.deepEqual(out.buttons.top_left, { icon: 'mdi:palette', action: 'script.modo_arte', label: 'Modo arte' });
  assert.deepEqual(out.buttons.top_2, { icon: 'mdi:numeric', action: { type: 'sequence', steps: ['digit_0', 'digit_2', 'digit_4'], delay: 400 } });
  assert.deepEqual(out.buttons.top_3, { action: 'script.luces_cine', color: 'rgb(16, 185, 129)' });
  assert.deepEqual(serializeV4({ ...V4, buttons: { top_2: {} } }).buttons, { top_2: {} }, 'un botón recién agregado no se pierde');
  assert.ok(!('buttons' in serializeV4(V4)));

  const cfg = { ...THREE, tvs: [{ ...V4.tvs[0], overrides: { buttons: { top_2: { action: 'script.otro_pin' }, top_3: null } } }] };
  const tv = serializeV4(cfg).tvs[0];
  assert.deepEqual(tv.overrides.buttons, { top_2: { action: 'script.otro_pin' }, top_3: null });
  assert.deepEqual(normalizeConfig(serializeV4(cfg)).tvs[0].settings, normalizeConfig(cfg).tvs[0].settings, 'ida y vuelta');
});

test('editor: "+ Botón del encabezado" agrega top_2 y top_3 y desaparece al llegar a 3', () => {
  const add = (cfg) => items(view(cfg)).find((i) => i.label === '+ Botón del encabezado');
  const one = applyOp(V4, add(V4).op);
  assert.deepEqual(one.buttons, { top_2: {} });
  const two = applyOp(one, add(one).op);
  assert.deepEqual(Object.keys(two.buttons), ['top_2', 'top_3']);
  assert.equal(add(two), undefined, 'máximo 3');
  const removed = applyOp(two, node(view(two), 'bt.top_2').actions[0].op);
  assert.deepEqual(Object.keys(removed.buttons), ['top_3']);
  assert.deepEqual(applyOp(removed, add(removed).op).buttons.top_2, {}, 'vuelve a ocupar el lugar libre');
});

test('editor: ícono, etiqueta, color y acción de un botón del encabezado', () => {
  const cfg = { ...V4, buttons: { top_2: {} } };
  const form = node(view(cfg), 'bt.top_2.i');
  assert.deepEqual(form.schema.map((f) => f.name), ['icon', 'label', 'color']);
  const filled = applyFormChange(cfg, form, { icon: 'mdi:numeric', label: 'PIN', color: '#ff0000' });
  assert.deepEqual(filled.buttons.top_2, { icon: 'mdi:numeric', label: 'PIN', color: '#ff0000' });
  const action = node(view(filled), 'bt.top_2.a');
  assert.ok(action, 'el mismo selector de acciones que los demás botones');
  const withPin = applyFormChange(filled, action, { type: 'sequence', delay: 400 });
  assert.equal(withPin.buttons.top_2.action.type, 'sequence');
  const topLeft = node(view({ ...V4, buttons: { top_left: { action: 'script.a' } } }), 'bt.top_left.i');
  assert.deepEqual(topLeft.schema.map((f) => f.name), ['icon', 'label', 'color', 'state_entity', 'icon_off'], 'top_left también tiene etiqueta, color y estado; los extras no');
});

const DOOR = { ...V4, buttons: { top_left: { icon: 'mdi:bell-ring', icon_off: 'mdi:bell-off', state_entity: 'automation.timbre_sala', label: 'Aviso del timbre' } } };
const st = (state, attributes = {}) => ({ 'automation.timbre_sala': { entity_id: 'automation.timbre_sala', state, attributes } });

test('top_left con state_entity: sin acción propia, la acción es homeassistant.toggle de esa entidad', () => {
  const [b] = header(DOOR);
  assert.equal(b.stateEntity, 'automation.timbre_sala');
  assert.equal(b.iconOff, 'mdi:bell-off');
  assert.deepEqual(b.action, { type: 'service', service: 'homeassistant.toggle', data: { entity_id: 'automation.timbre_sala' } });
  const own = header({ ...V4, buttons: { top_left: { ...DOOR.buttons.top_left, action: 'script.otro' } } })[0];
  assert.equal(own.action.data.entity_id, 'script.otro', 'una acción propia se respeta');
  const bad = normalizeConfig({ ...V4, buttons: { top_left: { state_entity: 'no es entidad' } } });
  assert.equal(bad.tvs[0].settings.header[0].stateEntity, undefined);
  assert.ok(bad.warnings.some((w) => w.includes('state_entity')), 'avisa si el entity_id no es válido');
});

test('top_left con state_entity: color si está on, gris con icon_off si está off, deshabilitado si no está disponible', () => {
  const on = headerButtons(header(DOOR), { states: st('on') })[0];
  assert.equal(on.state, 'on');
  assert.equal(on.color, '#7c4dff', 'activo: toma su color aunque sea el único botón arriba');
  assert.equal(on.icon, 'mdi:bell-ring');
  assert.equal(on.title, 'Aviso del timbre: activo');
  const off = headerButtons(header(DOOR), { states: st('off') })[0];
  assert.deepEqual([off.state, off.color, off.icon], ['off', null, 'mdi:bell-off']);
  const missing = headerButtons(header(DOOR), { states: {} })[0];
  assert.deepEqual([missing.state, missing.color], ['unavailable', null]);
  const own = headerButtons(header({ ...V4, buttons: { top_left: { ...DOOR.buttons.top_left, color: '#ec4899' } } }), { states: st('on') })[0];
  assert.equal(own.color, '#ec4899', 'respeta el color propio');
  const named = headerButtons(header({ ...V4, buttons: { top_left: { state_entity: 'automation.timbre_sala' } } }), { states: st('on', { friendly_name: 'Timbre sala' }) })[0];
  assert.equal(named.label, 'Timbre sala', 'sin etiqueta usa el nombre de la entidad');
  assert.ok(headerButtons(header(DOOR), { hidden: true, states: st('on') })[0].hidden, 'con Roku se oculta igual que antes');
});

test('top_left con state_entity: ida y vuelta por serializeV4 y el editor lo guarda', () => {
  const out = serializeV4(DOOR);
  assert.deepEqual(out.buttons.top_left, DOOR.buttons.top_left);
  const form = node(view({ ...V4, buttons: { top_left: {} } }), 'bt.top_left.i');
  const filled = applyFormChange({ ...V4, buttons: { top_left: {} } }, form, { ...form.data, state_entity: 'automation.timbre_sala' });
  assert.deepEqual(filled.buttons.top_left, { state_entity: 'automation.timbre_sala' });
  const action = node(view(filled), 'bt.top_left.a');
  assert.match(JSON.stringify(action), /activar o desactivar la entidad/, 'la acción predeterminada lo dice');
});

test('editor por TV: un extra global se hereda, se puede personalizar o quitar solo en esa TV', () => {
  const cfg = { ...V4, buttons: { top_2: { action: 'script.a' } }, tvs: [{ ...V4.tvs[0], overrides: { buttons: {} } }] };
  const row = node(view(cfg), 'tv0.ov.bt.top_2');
  assert.match(row.text, /como en la config global/);
  const hidden = applyOp(cfg, row.actions.find((a) => a.label === '✕').op);
  assert.equal(hidden.tvs[0].overrides.buttons.top_2, null);
  assert.deepEqual(normalizeConfig(hidden).tvs[0].settings.header.map((b) => b.id), ['top_left']);
  const back = node(view(hidden), 'tv0.ov.bt.top_2');
  assert.match(back.text, /oculto en esta TV/);
  const reset = applyOp(hidden, back.actions[0].op);
  assert.equal(reset.tvs[0].overrides?.buttons?.top_2, undefined, 'Restablecer vuelve a heredar');
  assert.deepEqual(normalizeConfig(reset).tvs[0].settings.header.map((b) => b.id), ['top_left', 'top_2']);
});
