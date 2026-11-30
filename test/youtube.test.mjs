import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  nowPlaying, playbackPosition, findYoutubeEntity, formatTime, describeNow, normalizeConfig, serializeV4, buildEditorView, applyOp, applyFormChange,
} from '../src/index.js';

const YT_ON_TV = {
  state: 'playing',
  attributes: {
    media_title: 'Never Gonna Give You Up', media_artist: 'Rick Astley', media_content_id: 'dQw4w9WgXcQ',
    media_content_type: 'video', media_duration: 213, media_position: 30, media_position_updated_at: '2026-11-30T10:00:00+00:00',
    entity_picture: 'https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg',
  },
};
const OWN_SENSOR = {
  state: 'paused',
  attributes: {
    title: 'Never Gonna Give You Up', channel: 'Rick Astley', video_id: 'dQw4w9WgXcQ',
    duration: 213, position: 90, position_updated_at: '2026-11-30T10:00:00+00:00', ad_playing: false,
  },
};

test('nowPlaying: lee el media_player de YouTube on TV y el sensor propio igual', () => {
  const a = nowPlaying(YT_ON_TV);
  const b = nowPlaying(OWN_SENSOR);
  for (const m of [a, b]) {
    assert.equal(m.title, 'Never Gonna Give You Up');
    assert.equal(m.channel, 'Rick Astley');
    assert.equal(m.picture, 'https://i.ytimg.com/vi/dQw4w9WgXcQ/mqdefault.jpg', 'miniatura 16:9 sin franjas');
    assert.equal(m.duration, 213);
  }
  assert.deepEqual([a.state, a.position], ['playing', 30]);
  assert.deepEqual([b.state, b.position], ['paused', 90]);
});

test('nowPlaying: sin video activo o sin título → null', () => {
  for (const state of ['off', 'idle', 'unavailable', 'unknown']) assert.equal(nowPlaying({ ...YT_ON_TV, state }), null, state);
  assert.equal(nowPlaying({ state: 'playing', attributes: { media_content_id: 'dQw4w9WgXcQ' } }), null, 'el título llega por oEmbed: sin él no se muestra');
  assert.equal(nowPlaying(undefined), null);
});

test('nowPlaying: sin videoId válido usa la imagen que dé la entidad; sin duración aún → null', () => {
  const m = nowPlaying({ state: 'buffering', attributes: { media_title: 'X', entity_picture: '/api/media_player_proxy/media_player.yt?token=t' } });
  assert.equal(m.picture, '/api/media_player_proxy/media_player.yt?token=t');
  assert.equal(m.duration, null);
  assert.equal(m.position, null);
});

test('playbackPosition: extrapola solo mientras reproduce y no pasa de la duración', () => {
  const t0 = Date.parse('2026-11-30T10:00:00+00:00');
  const playing = nowPlaying(YT_ON_TV);
  assert.equal(playbackPosition(playing, t0 + 10_000), 40);
  assert.equal(playbackPosition(playing, t0 + 999_000), 213);
  assert.equal(playbackPosition(nowPlaying(OWN_SENSOR), t0 + 10_000), 90, 'en pausa no avanza');
  assert.equal(playbackPosition(null, t0), null);
});

test('findYoutubeEntity: el sensor propio colgado del mismo dispositivo que la TV', () => {
  const entities = {
    'media_player.sala': { entity_id: 'media_player.sala', device_id: 'dev1', platform: 'webostv' },
    'sensor.sala_youtube': { entity_id: 'sensor.sala_youtube', device_id: 'dev1', platform: 'extraiot_youtube_tv' },
    'sensor.otra_youtube': { entity_id: 'sensor.otra_youtube', device_id: 'dev2', platform: 'extraiot_youtube_tv' },
    'sensor.sala_otro': { entity_id: 'sensor.sala_otro', device_id: 'dev1', platform: 'webostv' },
  };
  assert.equal(findYoutubeEntity(entities, 'media_player.sala'), 'sensor.sala_youtube');
  assert.equal(findYoutubeEntity(entities, 'media_player.cuarto'), null, 'TV sin registro');
  assert.equal(findYoutubeEntity(undefined, 'media_player.sala'), null, 'hass sin entities (versión vieja o pruebas)');
});

const slots = [{ source: { id: 'YouTube' }, icon: 'mdi:youtube', accent: null }];
const now = (o) => describeNow({ status: 'on', busy: null, roku: false, hasCompanion: false, tvState: { state: 'on', attributes: { source: 'YouTube' } }, rokuState: null, streaming: slots, ...o });

test('describeNow: con YouTube en la TV y un video activo, muestra el video', () => {
  const n = now({ youtube: nowPlaying(YT_ON_TV) });
  assert.deepEqual([n.title, n.sub, n.sourceId], ['Never Gonna Give You Up', 'Rick Astley', 'YouTube']);
  assert.equal(n.media.picture, 'https://i.ytimg.com/vi/dQw4w9WgXcQ/mqdefault.jpg');
});

test('describeNow: sin video, con otra fuente o en el Roku, se comporta como antes', () => {
  assert.deepEqual([now({}).title, now({}).media], ['YouTube', null]);
  const netflix = now({ tvState: { state: 'on', attributes: { source: 'Netflix' } }, youtube: nowPlaying(YT_ON_TV) });
  assert.deepEqual([netflix.title, netflix.media], ['Netflix', null], 'la fuente de la TV manda');
  const roku = now({ roku: true, hasCompanion: true, rokuState: { state: 'on', attributes: { app_name: 'YouTube' } }, youtube: nowPlaying(YT_ON_TV) });
  assert.deepEqual([roku.title, roku.media], ['YouTube', null], 'YouTube del Roku no es el de la TV');
  assert.equal(now({ status: 'off', youtube: nowPlaying(YT_ON_TV) }).media, null);
});

const V4 = { card_id: 'sala', tvs: [{ name: 'Sala', entity: 'media_player.lg', platform: 'lg' }], modes: ['menu', 'busqueda', 'audio'] };

test('youtube_entity: se normaliza, no se vuelve override y sobrevive a serializeV4', () => {
  const raw = { ...V4, tvs: [{ ...V4.tvs[0], youtube_entity: ' media_player.yt_sala ' }] };
  const model = normalizeConfig(raw);
  assert.equal(model.tvs[0].youtube, 'media_player.yt_sala');
  assert.deepEqual(model.tvs[0].settings, normalizeConfig(V4).tvs[0].settings, 'no se trata como override');
  assert.equal(serializeV4(raw).tvs[0].youtube_entity, 'media_player.yt_sala');
  assert.equal(normalizeConfig({ ...V4, tvs: [{ ...V4.tvs[0], youtube_entity: '' }] }).tvs[0].youtube, null);
  assert.equal('youtube_entity' in serializeV4(V4).tvs[0], false);
});

test('editor: "+ Entidad de YouTube" abre el campo; vaciarlo o ✕ lo quita', () => {
  const view = (config) => buildEditorView(config, { model: normalizeConfig(config), error: null });
  const labels = (nodes) => nodes.flatMap((n) => [...(n.items ?? []), ...(n.actions ?? [])].map((i) => i));
  const add = labels(view(V4)).find((i) => i.label === '+ Entidad de YouTube');
  assert.ok(add);
  const opened = applyOp(V4, add.op);
  const form = view(opened).find((n) => n.key === 'tv0.yt.f');
  assert.ok(form, 'aparece el formulario');
  const filled = applyFormChange(opened, form, { youtube_entity: 'media_player.yt_sala' });
  assert.equal(filled.tvs[0].youtube_entity, 'media_player.yt_sala');
  const cleared = applyFormChange(filled, view(filled).find((n) => n.key === 'tv0.yt.f'), { youtube_entity: '' });
  assert.equal('youtube_entity' in cleared.tvs[0], false);
  const close = labels(view(filled)).find((i) => i.title === 'Quitar: detectarla sola');
  assert.equal('youtube_entity' in applyOp(filled, close.op).tvs[0], false);
});

test('media_thumbnail / media_backdrop: por defecto A (miniatura sí, fondo no) y solo se escriben si cambian', () => {
  assert.deepEqual(normalizeConfig(V4).media, { thumbnail: true, backdrop: false });
  const b = { ...V4, media_backdrop: true };
  assert.deepEqual(normalizeConfig(b).media, { thumbnail: true, backdrop: true });
  assert.deepEqual(normalizeConfig({ ...V4, media_thumbnail: false }).media, { thumbnail: false, backdrop: false });
  assert.deepEqual(normalizeConfig({ ...V4, media_thumbnail: 'no' }).media.thumbnail, true, 'un valor que no es booleano no apaga nada');
  assert.equal('media_thumbnail' in serializeV4(V4), false);
  assert.equal('media_backdrop' in serializeV4(V4), false);
  assert.equal(serializeV4(b).media_backdrop, true);
  assert.equal(serializeV4({ ...V4, media_thumbnail: false }).media_thumbnail, false);
});

test('editor: los dos interruptores viven en General y volver al valor por defecto borra la clave', () => {
  const view = (config) => buildEditorView(config, { model: normalizeConfig(config), error: null });
  const general = view(V4).find((n) => n.key === 'general.f');
  assert.deepEqual([general.data.media_thumbnail, general.data.media_backdrop], [true, false]);
  const on = applyFormChange(V4, general, { ...general.data, media_backdrop: true });
  assert.equal(on.media_backdrop, true);
  const off = applyFormChange(on, view(on).find((n) => n.key === 'general.f'), { ...general.data, media_backdrop: false });
  assert.equal('media_backdrop' in off, false);
});

test('formatTime: m:ss y h:mm:ss', () => {
  assert.equal(formatTime(0), '0:00');
  assert.equal(formatTime(84.9), '1:24');
  assert.equal(formatTime(3725), '1:02:05');
  assert.equal(formatTime(-3), '0:00');
});
