# Guía de configuración desde cero

Esta guía es para quien arma la tarjeta en una casa nueva. El README tiene la
[Referencia](../README.md#referencia) completa, organizada por opción. Aquí lo mismo está
organizado **por lugar de la tarjeta** y **por marca de TV**, para responder rápido "¿qué
le puedo poner a este botón?" y "¿esto funciona en esta TV?".

Para que Claude Code te guíe paso a paso, usa la skill **`tv-control-card`**. Está en el
repo de la integración `extraiot_tv_control_card`, en `.claude/skills/`, y en el repo de
skills del equipo. Descubre las TVs con el MCP de Home Assistant, arma el YAML y lo
valida con la misma lógica de la tarjeta.

---

## 1. Antes de empezar: qué necesita cada TV

| Marca | Integración en HA | Entidades que usa la tarjeta | `platform` |
|---|---|---|---|
| LG webOS | **LG webOS TV** (`webostv`) | `media_player.*` | `lg` |
| Samsung | **SamsungTV Smart** (`samsungtv_smart`, HACS). La integración oficial `samsungtv` no sirve: la tarjeta no puede mandarle las teclas y el editor lo avisa | `media_player.*` | `samsung` |
| LG por RS-232 (p. ej. CreateBoard) | **lgtv_mqtt** (servicio `lgtv-mqtt`, repo LG-RS232-ESP-Control). Teclas: flechas, OK, atrás, salir, inicio, menú, info, entrada, volumen y silencio; entradas HDMI 1–3 (OPS y Android con `source`); sin commands, mensajes ni texto | `media_player.*` (el `remote.*` del mismo dispositivo se encuentra solo) | `lg_rs232` |
| Roku conectado a una TV | **Roku** (`roku`) | `media_player.*` **y** `remote.*` del Roku | va en `companion` de la TV |
| YouTube en la pantalla (opcional) | **Extra IOT YouTube TV** (`extraiot_youtube_tv`) o YouTube on TV | `media_player.*` de YouTube | se detecta solo o con `youtube_entity` |

Revisa en cada `media_player` de TV:

- El atributo **`source_list`**: son los nombres que acepta `select_source`. Los botones
  de streaming buscan ahí el nombre de la app (sin distinguir mayúsculas).
- En LG, que el **encendido** (Wake on LAN) esté configurado en la integración webOS. Sin
  eso la TV no enciende desde HA.
- Los íconos `phu:` (Disney+, Prime Video, Max…) necesitan **Custom Brand Icons** (HACS).

La tarjeta llega a las casas con la integración **Extra IOT TV Control Card**. Después de
instalarla y reiniciar, hay que **agregarla** en Ajustes → Dispositivos y servicios.

---

## 2. Paso a paso

1. **Una TV, lo mínimo.** Con esto ya funciona todo lo predeterminado:

   ```yaml
   type: custom:tv-control-card
   tvs:
     - name: Sala
       entity: media_player.tv_sala
       platform: lg
   ```

   En el editor visual, el campo **Mostrar** de cada TV filtra el selector de entidad:
   **General** (todas las TVs: LG y Samsung), **Samsung**, **LG**, o **Cualquier
   media_player** si la TV no viene de esas integraciones. Al elegir la entidad, la
   **Marca** (`platform`) se llena sola. "Mostrar" no se guarda en el YAML. Los Rokus no
   aparecen aquí: se eligen en "+ Roku conectado", cuyos campos solo muestran entidades
   de la integración Roku.

2. **Más TVs.** Agrega más elementos a `tvs`. Al tocar el nombre se elige la TV, y la
   tarjeta recuerda la elección de cada usuario. Si hay **varias tarjetas con las mismas
   TVs**, pon un `card_id` distinto en cada una.
3. **Roku.** Si una TV tiene un Roku, ponlo en esa TV como `companion` (necesita las dos
   entidades del Roku). Aparece el selector **TV | Roku** en el encabezado.
4. **Aspecto.** `style` (`relieve`, `halo`, `cristal`), `theme` (`dark`, `light`,
   `auto`) y, si quieres, una `palette`.
5. **Los 4 botones de streaming.** Elige del catálogo (`netflix`, `disney`, `YouTube`,
   `hdmi2`…). Revisa que el nombre esté en la `source_list` de la TV.
6. **Los 3 modos de la fila.** Elige entre los fijos (`menu`, `busqueda`, `audio`,
   `fuentes`, `info`, `text`) y hasta 3 personalizados (`custom1`…`custom3`).
7. **Botones.** Cambia los que haga falta (`buttons`). Agrega botones al encabezado si se
   necesitan: un script, un PIN o el aviso del timbre.
8. **Diferencias entre TVs.** Lo que solo cambia en una TV va en su `overrides`.
9. **Valida.** Abre el editor visual (si algo no se entiende, sale un aviso arriba) o usa
   el validador de la skill.

---

## 3. Mapa de la tarjeta

```
┌──────────────────────────────────────────────┐
│ Sala ▾          [top_3][top_2][top_left] [⏻] │  ← encabezado: buttons.top_left / top_2 / top_3 / power
│ ┌──────────────────────────────────────────┐ │
│ │  Pantalla (lo que suena, YouTube)        │ │  ← media_thumbnail, media_backdrop, youtube_entity
│ └──────────────────────────────────────────┘ │
│  [app 1] [app 2] [app 3] [app 4]             │  ← streaming (siempre 4)
│                 ▲                            │
│             ◀  OK  ▶                         │  ← touchpad: default_pad o el modo activo; OK = buttons.center
│                 ▼                            │
│  [modo 1] [modo 2] [modo 3]                  │  ← modes (siempre 3) + custom_modes
│  [back] [home] [exit] [menu]                 │  ← buttons.back / home / exit / menu
└──────────────────────────────────────────────┘
```

---

## 4. Qué se puede poner en cada lugar

| Lugar | Clave en el YAML | Campos | Acción | Notas |
|---|---|---|---|---|
| Botón del encabezado | `buttons.top_left` | `icon`, `action`, `label`, `color`, **`state_entity`**, **`icon_off`** | Cualquiera | Oculto si solo manda Salir (el default). Con `state_entity` muestra el estado de una entidad. Con Roku lo reemplaza el selector TV \| Roku. |
| Botones extra del encabezado | `buttons.top_2`, `buttons.top_3` | `icon`, `action`, `label`, `color` | Cualquiera | No existen hasta agregarlos. **No** aceptan `state_entity`. Con Roku se ocultan. |
| Encender / apagar | `buttons.power` | `icon`, `action` | Cualquiera | Una acción propia reemplaza el encendido **y** el apagado. |
| Centro del touchpad (OK) | `buttons.center` | `icon`, `action` | Cualquiera | Con la TV apagada siempre es **Encender** y no se puede cambiar. |
| Fila de abajo | `buttons.back`, `home`, `exit`, `menu` | `icon`, `action` | Cualquiera | `action: numpad` abre el teclado numérico. |
| Touchpad sin modo | `default_pad.up/down/left/right` | `icon`, `action` | Cualquiera | Solo las **flechas** (`up`, `down`, `left`, `right`) se repiten al mantener presionado. |
| Modo personalizado | `custom_modes.custom1..3` | `label`, `icon`, y `up/down/left/right` con `icon` y `action` | Cualquiera | El modo solo aparece si su id está en `modes`. |
| Modos fijos | `modes: [...]` | solo el id | — | Su contenido no se edita. Para otro contenido, usa un `customN`. |
| Streaming | `streaming[0..3]` | `source`, `icon`, `accent`, `action`, `palette` | Cualquiera (reemplaza "abrir la app") | Sin `action`: enciende la TV si hace falta, abre la app y espera la confirmación. |
| TV | `tvs[i]` | `name`, `entity`, `platform`, `companion`, `youtube_entity`, `overrides` | — | `overrides` acepta `modes`, `custom_modes`, `default_pad`, `streaming`, `buttons` y `palette`. |
| Roku de una TV | `tvs[i].companion` | `media_entity`, `remote_entity`, `palette` | — | — |

**Dentro de una secuencia** (`sequence`) un paso `numpad` se omite. El editor visual solo
ofrece pasos simples (tecla, código, command, mensaje, página, entrada, fuente, script,
servicio).

**Herencia en `overrides`.** Cada categoría reemplaza completa a la global, salvo
`buttons`, que se hereda **botón por botón**: `top_2: null` quita ese botón en esa TV y
`{}` lo devuelve al predeterminado.

---

## 5. Tipos de acción y en qué marca funcionan

| Acción | Cómo se escribe | LG | Samsung | Roku (modo Roku) |
|---|---|---|---|---|
| Tecla | `vol_up`, `{type: key, key: guide}` | ✓ | ✓ | solo si el Roku la tiene (ver tabla de teclas del README); si no, va a la TV |
| Código crudo | `{type: button, button: KEY_HDMI}` | ✓ | ✓ | ✓ (va a la TV) |
| Entrada por puerto | `input:hdmi2`, `input:tv` | ✓ | ✓ | siempre a la TV |
| Fuente por nombre | `{type: source, source: PlayStation}` | ✓ | ✓ | a la TV |
| Script o escena | `script.x`, `scene.x` | ✓ | ✓ | ✓ (es de HA) |
| Servicio de HA | `{type: service, service: light.toggle, data: {...}}` | ✓ | ✓ | ✓ |
| Command de LG | `{type: command, command: ..., payload: {...}}` | ✓ | ✗ | a la TV |
| Mensaje en pantalla | `toast:Texto` | ✓ | ✗ | a la TV (LG) |
| Abrir página | `url:http://...` | ✓ | ✗ | a la TV (LG) |
| Secuencia | `[digit_1, digit_2, enter]` o `{type: sequence, steps, delay}` | ✓ | ✓ | va al Roku solo si **todos** los pasos van al Roku |
| Por marca | `{type: platform, by: {lg: ..., samsung: ..., roku: ..., default: ...}}` | ✓ | ✓ | usa `by.roku` si existe |
| Teclado numérico | `numpad` | ✓ | ✓ | ✓ |
| Texto (modo `text`) | panel del modo | solo campos nativos de la TV | ✗ | ✓ también en Netflix; lupa con `roku.search` |

Reglas del modo Roku:

- Al Roku van solo las teclas que el Roku tiene (menos volumen y silencio) y las acciones
  `platform` con variante `roku`. Todo lo demás va a la TV.
- En los modos `audio`, `fuentes` e `info` todo va a la TV.

Los **modos fijos** y su contenido:

| Modo | ↑ | ← | → | ↓ | Marcas |
|---|---|---|---|---|---|
| `menu` | Inicio | Menú | Salir | Atrás | todas |
| `busqueda` | Canal + | Menú de fuentes | Guía | Canal − | todas |
| `audio` | Vol + | Silenciar | — | Vol − | todas (siempre a la TV) |
| `fuentes` | HDMI 1 | HDMI 2 | HDMI 3 | HDMI 4 | LG y Samsung |
| `info` | Guía | Info | Apps recientes / Mis apps | Ajustes rápidos / Herramientas | LG / Samsung |
| `text` | panel para escribir | | | | LG (campos nativos) y Roku |

---

## 6. Recetas

**PIN en un botón del encabezado**

```yaml
buttons:
  top_2:
    icon: mdi:numeric
    label: PIN
    action: { type: sequence, steps: [digit_0, digit_2, digit_4, enter], delay: 400 }
```

**Aviso del timbre con la cámara en una TV LG**

1. go2rtc como add-on, con la cámara en `/config/go2rtc.yaml` (ver
   [Mostrar una cámara en la TV](../README.md#mostrar-una-cámara-en-la-tv-lg)).
2. El blueprint `blueprints/automation/extraiot/timbre_camara_lg.yaml` del repo de la
   integración `extraiot_tv_control_card`: cópialo a
   `/config/blueprints/automation/extraiot/`, recarga las automatizaciones y crea **una
   automatización por TV** con él.
3. En la tarjeta, el botón del encabezado de esa TV activa o desactiva su automatización
   y muestra si está activa:

   ```yaml
   tvs:
     - name: Cocina
       entity: media_player.tv_cocina
       platform: lg
       overrides:
         buttons:
           top_left:
             icon: mdi:bell-ring
             icon_off: mdi:bell-off
             state_entity: automation.timbre_camara_cocina
             label: Aviso del timbre
   ```

**Botón de streaming que abre una consola por HDMI**

```yaml
streaming:
  - source: netflix
  - source: YouTube
  - source: disney
  - source: hdmi2
    icon: mdi:sony-playstation
    accent: '#0070d1'
```

**Un modo para el amplificador**

```yaml
modes: [menu, audio, custom1]
custom_modes:
  custom1:
    label: Ampli
    icon: mdi:speaker
    up:    { icon: mdi:volume-plus,  action: script.ampli_subir }
    down:  { icon: mdi:volume-minus, action: script.ampli_bajar }
    left:  { icon: mdi:volume-off,   action: script.ampli_mute }
    right: { icon: mdi:power,        action: script.ampli_power }
```

**Una acción distinta por marca** (útil en la config global con TVs mezcladas)

```yaml
buttons:
  home:
    action: { type: platform, by: { lg: input:hdmi1, samsung: input:hdmi3, default: home } }
```

---

## 7. Errores frecuentes

- **El botón del encabezado no aparece.** `top_left` se oculta si solo manda Salir.
  Ponle una acción o un `state_entity`. Con un Roku en esa TV, su lugar lo ocupa el
  selector TV | Roku.
- **"No se pudo confirmar el cambio a…"**: el nombre de la app no está en la
  `source_list` de la TV. Usa el nombre exacto o, para HDMI, `input:hdmiN`.
- **Una tecla muestra "no soporta"**: esa marca no tiene esa tecla. Revisa la tabla de
  teclas del README.
- **Un cambio en `overrides` borró otros modos o apps de esa TV**: `modes`, `streaming`,
  `custom_modes` y `default_pad` se reemplazan completos. Copia la lista entera.
- **Algo del YAML no hace efecto**: el editor visual muestra los avisos arriba y la
  consola del navegador también (`[tv-control-card] …`).
