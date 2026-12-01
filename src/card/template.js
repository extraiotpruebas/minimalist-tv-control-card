import { html, nothing } from 'lit';
import { classMap } from 'lit/directives/class-map.js';
import { repeat } from 'lit/directives/repeat.js';
import { styleMap } from 'lit/directives/style-map.js';
import { KEYS } from '../actions/keys.js';
import { NUMPAD_DIGITS } from '../config/catalogs.js';

const icon = (name) => name ?? nothing;

function bottomKey(v, id) {
  const b = v.bottom[id];
  return html`<button type="button" class="key" data-act="bottom" data-id=${id} aria-label=${KEYS[id].label}
    aria-expanded=${b.expanded ?? nothing} ?disabled=${v.locked}><ha-icon icon=${icon(b.icon)}></ha-icon></button>`;
}

function padButton(v, dir) {
  const p = v.pad[dir];
  return html`<button type="button" class=${classMap({ dir: true, [dir]: true, empty: p.empty })} data-act="pad" data-dir=${dir}
    aria-label=${KEYS[dir].label} aria-expanded=${p.expanded ?? nothing} ?disabled=${v.locked}><ha-icon icon=${icon(p.icon)}></ha-icon></button>`;
}

function screenTemplate(v) {
  const m = v.media;
  const sub = m?.thumb && v.now.sub
    ? html`<ha-icon class="sub-ico" icon=${icon(v.now.icon)}></ha-icon><span class="sub-text">${v.now.sub}</span>`
    : v.now.sub || nothing;
  return html`<div class="glass ${classMap({ media: !!m, 'has-backdrop': !!m?.backdrop })}" data-ref="glass">
    ${m?.backdrop ? html`<div class="backdrop" aria-hidden="true"><i style=${styleMap({ backgroundImage: `url("${m.backdrop}")` })}></i></div>` : nothing}
    ${m?.thumb
      ? html`<div class="thumb" data-ref="thumb"><img alt="" src=${m.thumb} data-pic=${m.key}>${m.paused ? html`<span class="thumb-state"><ha-icon icon="mdi:pause"></ha-icon></span>` : nothing}${m.ad ? html`<span class="badge">Anuncio</span>` : nothing}</div>`
      : html`<ha-icon class="now-icon" data-ref="nowIcon" icon=${icon(v.now.icon)}></ha-icon>`}
    <div class="now-text">
      <div class="now-title" data-ref="state">${v.now.title}</div>
      <div class="now-sub" data-ref="nowSub">${sub}</div>
    </div>
    ${m?.time ? html`<div class="progress" data-ref="progress" aria-hidden="true">${m.progress !== null
      ? html`<div class="bar"><i style=${styleMap({ '--p': `${m.progress}%` })}></i></div>`
      : html`<span></span>`}<span class="time">${m.time}</span></div>` : nothing}
  </div>`;
}

function cardTemplate(v) {
  return html`
<ha-card class="card ${classMap({ multi: v.multi })}" data-ref="card"
  data-style=${v.style} data-theme=${v.theme} data-status=${v.status} data-mode=${v.mode}
  data-roku=${String(v.roku)} data-busy=${String(v.busy)} data-numpad=${String(v.numpad)} data-text=${String(v.text)}
  style=${styleMap({ ...v.paletteStyle, '--tv-accent': v.accent ?? undefined, '--tv-glow': v.accent ?? undefined })}>
  <div class="body">
    <header class="head">
      <button type="button" class="tv-name" data-act="picker" data-ref="status" aria-haspopup="listbox" aria-expanded=${String(v.pickerOpen)}>
        <span data-ref="name">${v.name}</span><ha-icon class="chevron" icon="mdi:chevron-down"></ha-icon>
      </button>
      <div class="switch" data-ref="switch" role="group" aria-label="Controlar" ?hidden=${!v.hasCompanion}>
        <button type="button" data-act="target" data-id="tv" aria-pressed=${String(!v.roku)}>TV</button>
        <button type="button" data-act="target" data-id="roku" aria-pressed=${String(v.roku)}>Roku</button>
      </div>
      ${repeat(v.header, (b) => b.id, (b) => html`<button type="button" class="round ${classMap({ fx: !!b.color, 'state-off': !!b.state && b.state !== 'on' })}" data-act="header" data-id=${b.id}
        ?hidden=${b.hidden} ?disabled=${b.state === 'unavailable'} aria-label=${b.label} title=${b.title} aria-expanded=${b.expanded ?? nothing}
        aria-pressed=${b.state ? String(b.state === 'on') : nothing}
        style=${styleMap({ '--fx': b.color ?? undefined })}><ha-icon icon=${icon(b.icon)}></ha-icon></button>`)}
      <button type="button" class="round power" data-act="power" data-ref="power" aria-label="Encender o apagar"><ha-icon icon=${icon(v.powerIcon)}></ha-icon></button>
    </header>
    <div class="picker" data-ref="picker" role="listbox" ?hidden=${!v.pickerOpen}>${repeat(v.tvs, (tv) => tv.index, (tv) =>
      html`<button type="button" class="picker-item ${classMap({ active: tv.active })}" data-act="tv" data-index=${tv.index} role="option" aria-selected=${String(tv.active)}><ha-icon class="tv-ico" icon=${tv.icon}></ha-icon><span>${tv.name}</span><ha-icon class="check" icon="mdi:check"></ha-icon></button>`)}</div>
    <div class="screen" aria-live="polite">${screenTemplate(v)}</div>
    <section class="apps">${v.streaming.map((s) =>
      html`<button type="button" class="app ${classMap({ active: s.active, loading: s.loading })}" data-act="stream" data-index=${s.index} aria-label=${s.name}><ha-icon icon=${icon(s.icon)}></ha-icon></button>`)}</section>
    <section class="pad">
      ${padButton(v, 'up')}${padButton(v, 'left')}${padButton(v, 'right')}${padButton(v, 'down')}
      <button type="button" class="ok" data-act="center" data-ref="center" aria-label=${v.centerIsPower ? 'Encender' : 'OK'}>
        <span class="ok-face"><ha-icon data-ref="centerIcon" icon=${icon(v.centerIcon)}></ha-icon><span>OK</span></span>
        <span class="ok-power" aria-hidden="true"><ha-icon data-ref="centerPower" icon=${icon(v.centerPowerIcon)}></ha-icon></span>
      </button>
    </section>
    <section class="numpad" data-ref="numpad" role="group" aria-label="Teclado numérico">
      ${NUMPAD_DIGITS.map((d) => html`<button type="button" class="key num" data-act="digit" data-digit=${d}>${d}</button>`)}
      <button type="button" class="key num" data-act="numpad_close" aria-label="Cerrar teclado"><ha-icon icon="mdi:close"></ha-icon></button>
      <button type="button" class="key num" data-act="digit" data-digit="0">0</button>
      <button type="button" class="key num" data-act="numpad_ok" aria-label="OK"><ha-icon icon="mdi:keyboard-return"></ha-icon></button>
    </section>
    <section class="textpad" data-ref="textpad" role="group" aria-label="Escribir texto">
      <input class="text-input" data-ref="textInput" type="text" placeholder="Escribe aquí" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" enterkeyhint="send" aria-label="Texto para la TV">
      <div class="text-actions" data-search=${String(v.textSearch)}>
        <button type="button" class="key text-btn" data-act="text_send">Enviar</button>
        ${v.textSearch ? html`<button type="button" class="key text-btn" data-act="text_search" aria-label="Buscar en el Roku" title="Buscar en el Roku"><ha-icon icon="mdi:magnify"></ha-icon></button>` : nothing}
        <button type="button" class="key text-btn" data-act="text_delete" aria-label="Borrar un carácter"><ha-icon icon="mdi:backspace-outline"></ha-icon></button>
        <button type="button" class="key text-btn" data-act="text_enter" aria-label="Enter"><ha-icon icon="mdi:keyboard-return"></ha-icon></button>
      </div>
      <p class="text-note">${v.textNote}</p>
    </section>
    <nav class="modes" data-ref="modes" role="radiogroup" aria-label="Modo del touchpad">${repeat(v.modes, (m) => m.id, (m) =>
      html`<button type="button" class="mode" data-act="mode" data-id=${m.id} role="radio" aria-checked=${String(m.checked)} ?disabled=${v.locked}><ha-icon icon=${icon(m.icon)}></ha-icon><span>${m.label}</span></button>`)}</nav>
    <footer class="keys">
      ${bottomKey(v, 'back')}${bottomKey(v, 'home')}${bottomKey(v, 'exit')}${bottomKey(v, 'menu')}
    </footer>
    <div class="toast ${classMap({ show: v.toast.show })}" data-ref="toast" role="status" aria-live="polite">${v.toast.text}</div>
  </div>
</ha-card>`;
}

export { cardTemplate };
