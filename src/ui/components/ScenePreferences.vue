<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { api, shell } from '../lib/api'
import { attempt, saveLayout, state } from '../lib/store'
import { look, LOOK, setLook, stepZoom, zoom } from '../lib/look'
import ShortcutSettings from './ShortcutSettings.vue'
import Icon from './Icon.vue'

const scene = look.scene
const theme = ref('system')
const sections = ['Interfaz', 'Partida', 'Mensajes', 'Minimapa y saltos', 'Atajos'] as const
const section = ref<typeof sections[number]>('Interfaz')
onMounted(async () => { theme.value = await api.pref('theme') || 'system' })
function setTheme(value: string) {
  theme.value = value
  attempt(shell('theme', value))
}
function setWidth(e: Event) {
  const width = Number((e.target as HTMLInputElement).value)
  setLook({ width: width >= 2000 ? 0 : width })
}
function reset() {
  setTheme('system')
  setLook(LOOK)
  Object.assign(state, { side: true, panel: true, sideWidth: 256, asideWidth: 340 })
  saveLayout()
}
const panels = [['sideWidth', 'Ancho de la lista de escenas', 190, 460], ['asideWidth', 'Ancho del panel derecho', 260, 480]] as const
const faces = [['s', 'Pequeños'], ['m', 'Medianos'], ['l', 'Grandes']] as const
const gameOptions = new Set(['approximate', 'groupScenes', 'autoIndex', 'indexProgress', 'history', 'bookmarks', 'favorites', 'savedSearches', 'autoWiki', 'portraits'])
const readOptions = new Set(['readers', 'widthGrip', 'dates', 'postNumber', 'gameNumber', 'bigFace'])

const modes = [['detail', 'Detallado'], ['compact', 'Compacto'], ['off', 'Oculto']] as const
const options = [
  ['autoIndex', 'Indexar la partida al abrirla', 'Descarga en segundo plano los mensajes de todas las escenas visibles y recupera el marcador de lectura.'],
  ['indexProgress', 'Progreso de descarga', 'Muestra cuántas escenas se han indexado en la partida.'],
  ['history', 'Recordar dónde leo', 'Guarda el último mensaje visible por escena en este equipo. Puedes borrar el historial en el inicio de la partida.'],
  ['bookmarks', 'Marcadores personales', 'Marca mensajes con la estrella y consúltalos en el inicio de la partida.'],
  ['favorites', 'Escenas favoritas y fijadas', 'Usa el menú de una escena para destacarla o fijarla arriba en tu lista.'],
  ['savedSearches', 'Búsquedas guardadas', 'Conserva tus filtros de búsqueda en este equipo.'],
  ['autoWiki', 'Completar la enciclopedia', 'Detecta PNJ, lugares, objetos, grupos, pistas y términos en los mensajes guardados.'],
  ['portraits', 'Comparar retratos de personajes', 'Relaciona posibles alias por la ilustración del personaje. La comparación se hace en este equipo.'],
  ['groupScenes', 'Separar escenas abiertas y cerradas', 'Puedes plegar cada grupo en la lista de escenas de la partida.'],
  ['approximate', 'Búsqueda aproximada', 'Admite erratas en títulos y mensajes. Usa comillas para una frase exacta.'],
  ['mapPreview', 'Vista previa al señalar', 'Muestra un extracto si el mensaje ya está cargado.'],
  ['mapColors', 'Distinguir autores por color', ''],
  ['navigation', 'Barra de navegación y punto de lectura', 'Permite volver tras un salto y guardar dónde te quedaste.'],
  ['hold', 'Mantener mi posición al llegar mensajes', 'Si estás leyendo hacia atrás, verás un aviso para saltar a los nuevos.'],
  ['shortcuts', 'Atajo para ir a un mensaje o página', 'Funciona fuera del editor. Configúralo en Atajos.'],
  ['autoLoad', 'Cargar páginas al desplazarme', 'Si lo desactivas, podrás pedir las páginas con los botones del hilo.'],
  ['dates', 'Separar los mensajes por día', ''],
  ['postNumber', 'Número del mensaje en la escena', ''],
  ['gameNumber', 'Número del mensaje en la partida', 'Sale al pasar el ratón por el número de la escena. Con una copia incompleta, ≥ indica el mínimo conocido.'],
  ['readers', 'Retratos de los destinatarios', ''],
  ['bigFace', 'Ampliar el retrato al señalarlo', 'Enseña la ilustración a más tamaño junto al mensaje.'],
  ['widthGrip', 'Arrastrar el margen para cambiar el ancho', ''],
] as const
const disabled = (key: string) => key === 'portraits' ? !scene.autoWiki : key.startsWith('map') ? scene.minimap === 'off' : key === 'gameNumber' ? !scene.postNumber : key === 'hold' && !scene.navigation
</script>
<template>
  <section class="scene-settings" aria-label="Aspecto y navegación">
    <div class="topline">
      <h2>Aspecto y navegación</h2>
      <button class="btn quiet" title="Restaurar aspecto y navegación sin borrar los puntos de lectura" @click="reset">Restaurar valores</button>
    </div>
    <div class="seg sections" role="group" aria-label="Opciones de aspecto y navegación">
      <button v-for="name in sections" :key="name" type="button" :aria-pressed="section === name" :class="{ on: section === name }" @click="section = name">{{ name }}</button>
    </div>
    <ShortcutSettings v-if="section === 'Atajos'" />
    <div v-else-if="section !== 'Partida'" class="sample" aria-label="Vista previa de una escena">
      <div v-if="scene.minimap !== 'off'" class="rail-sample" :class="{ small: scene.minimap === 'compact', colors: scene.mapColors }">
        <i v-for="i in 10" :key="i" />
      </div>
      <div class="sample-thread">
        <div v-if="scene.dates" class="divider">14 de octubre</div>
        <div class="sample-message" :class="{ grip: scene.widthGrip }">
          <div class="actor">EL</div>
          <div><strong>Elia</strong> <small v-if="scene.postNumber" class="soft">#32</small><span v-if="scene.readers" class="heads"><b>R</b><b>A</b></span>
            <p :style="{ lineHeight: scene.lineHeight }">Al cruzar el puente, la luz del faro se apagó. Alguien nos esperaba en la orilla.</p></div>
        </div>
        <div v-if="scene.navigation" class="sample-nav">Mensaje 32 / 96<span /><Icon n="mark" /><Icon n="down" /></div>
      </div>
    </div>
    <div v-if="section !== 'Atajos'" class="preferences">
      <template v-if="section === 'Interfaz'">
        <label class="option"><span>Tema</span><select :value="theme" class="field" @change="setTheme(($event.target as HTMLSelectElement).value)">
          <option value="system">Como el sistema</option><option value="light">Claro</option><option value="dark">Oscuro</option>
        </select></label>
        <div class="option"><span>Tamaño de la aplicación<small>Pulsa el porcentaje para volver al ajuste automático.</small></span>
          <div class="row"><button class="ico" aria-label="Reducir interfaz" @click="stepZoom(-1)">−</button>
            <button type="button" class="btn" title="Usar el tamaño automático" @click="stepZoom(0)">{{ look.zoom ? '' : 'Auto · ' }}{{ Math.round(zoom.now * 100) }} %</button>
            <button class="ico" aria-label="Ampliar interfaz" @click="stepZoom(1)">+</button>
          </div>
        </div>
        <label class="option"><span>Mostrar la lista lateral de escenas</span><input v-model="state.side" type="checkbox" @change="saveLayout" /></label>
        <label class="option"><span>Mostrar fichas y notas junto a los mensajes<small>En paneles estrechos se abren encima del texto.</small></span><input v-model="state.panel" type="checkbox" @change="saveLayout" /></label>
        <label v-for="[key, label, min, maxWidth] in panels" :key="key" class="option"><span>{{ label }}</span><span class="row">
          <input v-model.number="state[key]" type="range" :min="min" :max="maxWidth" @input="saveLayout" /><output>{{ state[key] }} px</output>
        </span></label>
      </template>
      <template v-if="section === 'Mensajes'">
        <div class="option"><span>Tipo de letra</span><div class="seg">
          <button :class="{ on: look.font === 'serif' }" :aria-pressed="look.font === 'serif'" @click="setLook({ font: 'serif' })">De libro</button>
          <button :class="{ on: look.font === 'sans' }" :aria-pressed="look.font === 'sans'" @click="setLook({ font: 'sans' })">De pantalla</button>
        </div></div>
        <label class="option"><span>Tamaño del texto de lectura</span><span class="row">
          <input type="range" min="13" max="28" :value="look.size" @input="setLook({ size: Number(($event.target as HTMLInputElement).value) })" /><output>{{ look.size }} px</output>
        </span></label>
        <label class="option"><span>Ancho de los mensajes</span><span class="row">
          <input type="range" min="480" max="2000" step="10" :value="look.width || 2000" @input="setWidth" /><output>{{ look.width ? look.width + ' px' : 'Todo' }}</output>
        </span></label>
        <div class="option"><span>Retratos de los personajes</span><div class="seg"><button v-for="[k, name] in faces" :key="k" :class="{ on: look.face === k }" :aria-pressed="look.face === k" @click="setLook({ face: k })">{{ name }}</button></div></div>
      </template>
      <div v-if="section === 'Minimapa y saltos'" class="option"><span>Minimapa a la izquierda</span>
        <div class="seg" role="group" aria-label="Minimapa a la izquierda"><button v-for="[value, label] in modes" :key="value" type="button" :aria-pressed="scene.minimap === value" :class="{ on: scene.minimap === value }" @click="setLook({ scene: { minimap: value } })">{{ label }}</button></div>
      </div>
      <label v-if="section === 'Mensajes'" class="option"><span>Interlineado del mensaje</span>
        <span class="row"><input type="range" min="1.25" max="2.1" step="0.05" :value="scene.lineHeight" @input="setLook({ scene: { lineHeight: Number(($event.target as HTMLInputElement).value) } })" /><output>{{ scene.lineHeight.toLocaleString('es', { minimumFractionDigits: 2 }) }}</output></span>
      </label>
      <label v-for="[key, label, note] in options" v-show="section === (gameOptions.has(key) ? 'Partida' : readOptions.has(key) ? 'Mensajes' : 'Minimapa y saltos')" :key="key" class="option" :class="{ inactive: disabled(key) }">
        <span>{{ label }}<small v-if="note">{{ note }}</small></span>
        <input type="checkbox" :aria-label="label" :disabled="disabled(key)" :checked="scene[key]" @change="setLook({ scene: { [key]: !scene[key] } })" />
      </label>
    </div>
  </section>
</template>
<style scoped>
.scene-settings { container-type: inline-size; margin-top: 20px }
.topline, .option { display: flex; justify-content: space-between; align-items: center; gap: 12px }
.topline { margin-bottom: 8px } h2 { font-size: 16px }
.sections { margin-bottom: 14px; flex-wrap: wrap } .sections button { min-height: 32px }
.option .row { flex: none } .option output { text-align: right; white-space: nowrap }
.option { padding: 11px 2px; border-bottom: 1px solid var(--line); font-weight: 500 }
.option small { font-size: 12px; color: var(--soft); display: block; font-weight: 400; margin-top: 2px }
.option input[type=checkbox] { flex: none; width: 17px; height: 17px; cursor: pointer; accent-color: var(--accent) }
.option input[type=range] { width: min(29cqw, 190px); accent-color: var(--accent) }
.option output { color: var(--soft); min-width: 7ch; font-variant-numeric: tabular-nums }
.inactive { opacity: .55 }
.sample { display: flex; border-radius: 12px; overflow: hidden; border: 1px solid var(--line); background: var(--raise); user-select: none }
.rail-sample { position: relative; background: var(--side); width: 46px; padding: 10px 6px; flex: none; display: flex; flex-direction: column; justify-content: space-around; border-right: 1px solid var(--line) }
.rail-sample.small { width: 25px; padding-inline: 4px }
.rail-sample::after { content: ''; position: absolute; inset: 30% 3px 51%; border: 1px solid var(--accent); background: var(--tint); border-left-width: 3px; border-radius: 4px }
.rail-sample i { height: 2px; opacity: .7; width: 87%; background: currentColor; box-shadow: 0 3px 0 currentColor; color: var(--soft) }
.rail-sample i:nth-child(even) { width: 59% } .colors i:nth-child(3n) { color: var(--accent) } .colors i:nth-child(3n + 1) { color: var(--good) }
.sample-thread { flex: 1; min-width: 0 }
.divider { text-align: center; color: var(--soft); font-size: 12px; padding-top: 9px }
.sample-message { display: flex; gap: 16px; width: clamp(70%, calc(var(--w, 860px) * .68), 100%); margin: 12px auto; padding: 0 15px }
.sample-message.grip { border-right: 2px solid var(--line) }
.sample-message p { font: var(--size) var(--read); margin: 5px 0 }
.actor, .heads b { display: grid; place-items: center; background: var(--tint); color: var(--accent); font-weight: 600 }
.actor { flex: none; border-radius: 12px; width: min(var(--face), 14cqw); aspect-ratio: 1; align-self: flex-start }
.heads { display: inline-flex; margin-left: 12px } .heads b { width: 20px; height: 20px; border-radius: 50%; font-size: 10px } .heads b + b { color: var(--good) }
.sample-nav { padding: 7px 12px; display: flex; align-items: center; color: var(--soft); font-size: 12px; gap: 12px; border-top: 1px solid var(--line) }
.sample-nav span { flex: 1 } .sample-nav svg { width: 14px; height: 14px }
@container (max-width: 465px) { .option:has(.seg), .option:has(.row) { align-items: flex-start; flex-direction: column; gap: 6px } .option .seg { flex-wrap: wrap } .sample-message { width: 100%; padding-inline: 10px; gap: 8px } }
</style>
