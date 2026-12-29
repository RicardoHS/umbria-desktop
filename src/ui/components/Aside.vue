<script setup lang="ts">
import { computed, defineAsyncComponent, onScopeDispose, reactive, ref, watch } from 'vue'
import { api, on } from '../lib/api'
import Face from './Face.vue'
import { attempt, beforeRefresh, open, saveLayout, state, useCached, type Tab } from '../lib/store'
import { summarize } from '../lib/ai'
import { copy } from '../lib/menus'
import type { Items } from '../lib/menu'
import { SITE } from '../lib/route'
import { characterKind } from '../../core/wiki'
import { debounce } from '../lib/util'
import { entryOf } from '../lib/wiki'
import CharacterForm from './CharacterForm.vue'
import CombatPanel from './CombatPanel.vue'
import Icon from './Icon.vue'
import Sheet from './Sheet.vue'

const WikiView = defineAsyncComponent(() => import('../views/WikiView.vue'))

const p = defineProps<{ game: number; scene?: number; title: string; active: boolean; /** Entrada que se pide ver en la enciclopedia. */ entry?: { id: string; turn: number } }>()
const sheet = defineModel<number>('sheet', { default: 0 }), creating = ref(false)
defineEmits<{ roll: [{ formula: string; motivo: string }] }>()
let start: { id: number; x: number; width: number } | undefined
function resize(width: number) {
  state.asideWidth = Math.max(260, Math.min(480, Math.round(width)))
  saveLayout()
}
function grab(e: PointerEvent) {
  if (e.button !== 0 || !e.isPrimary) return
  const grip = e.currentTarget as HTMLElement
  grip.setPointerCapture(e.pointerId)
  start = { id: e.pointerId, x: e.clientX, width: grip.parentElement!.getBoundingClientRect().width }
}
function move(e: PointerEvent) {
  if (start?.id === e.pointerId) resize(start.width + start.x - e.clientX)
}
const at = ref<'pj' | 'wiki' | 'notes' | 'fight' | 'ai'>('pj')
const wikiTab = computed<Tab>(() => reactive({ id: 'wiki-side-' + p.game, kind: 'wiki', title: 'Enciclopedia', game: p.game }))
watch(() => p.entry?.turn, (n) => { if (n) { at.value = 'wiki'; wikiTab.value.q = p.entry!.id || undefined } }, { immediate: true })
const list = useCached(() => `/partidas/api/get-pjs-cinta/${p.game}`)
const note = ref(''), noteKey = computed(() => `notes:${p.game}`), out = ref(''), busy = ref(false)
watch(() => p.game, async () => { sheet.value = 0; list.load(); note.value = (await api.pref(noteKey.value)) ?? '' }, { immediate: true })
watch(sheet, (v) => { if (v) at.value = 'pj' })
const gm = computed(() => state.games.find((g) => g.id === p.game)?.role === 'director')
// Otra pestaña, o tu otro equipo, puede cambiar la misma nota. Mientras se escribe aquí no se toca.
const area = ref<HTMLElement>()
onScopeDispose(on('pref', (x) => { if (x.k === noteKey.value && document.activeElement !== area.value) note.value = x.v ?? '' }))
const who = (c: any): Items => [
  { t: 'Ver la ficha', i: 'user', run: () => { sheet.value = c.id } },
  { t: `Buscar lo que dice ${c.nombre}`, i: 'search', run: () => open({ kind: 'search', game: p.game, ref: `author:${c.nombre}`, title: `Buscar · ${c.nombre}` }) },
  { t: 'Ver en la enciclopedia', i: 'wiki', run: () => { at.value = 'wiki'; wikiTab.value.q = entryOf(p.game, c.id, c.nombre)?.id ?? 'pj-' + c.id } },
  { t: 'Apuntar en la enciclopedia', i: 'edit', run: () => { state.entry = { game: p.game, name: c.nombre, char: c.id, kind: characterKind(c) } } },
  gm.value && c.jugadores?.length === 1 && c.jugadores[0].id && { t: `Escribir a ${c.jugadores[0].nombre}`, i: 'mail', run: () => open({ kind: 'inbox', title: 'Mensajes', q: `to=${c.jugadores[0].id}&name=${encodeURIComponent(c.jugadores[0].nombre)}` }) },
  '-', { t: 'Copiar enlace', i: 'link', run: () => copy(`${SITE}/personajes/${c.id}`) },
]
const save = debounce((k: string, v: string) => api.setPref(k, v), 400)
beforeRefresh(save.flush)
const pjs = computed(() => [...(list.data.value ?? [])].sort((a: any, b: any) => Number(!!b.asignado_usuario) - Number(!!a.asignado_usuario) || Number(!!b.jugadores?.length) - Number(!!a.jugadores?.length) || a.nombre.localeCompare(b.nombre)))
async function ai(whole: boolean) {
  busy.value = true; out.value = ''
  const list = whole ? (await api.localScenes(p.game)).filter((s) => s.kind === 'J') : [{ id: p.scene!, title: p.title }]
  await attempt(summarize(list, (t) => { out.value += t }))
  busy.value = false
}
</script>
<template>
  <aside class="aside" aria-label="Fichas, enciclopedia y notas">
    <div class="split aside-grip" role="separator" aria-orientation="vertical" aria-label="Ancho del panel derecho"
      tabindex="0" aria-valuemin="260" aria-valuemax="480" :aria-valuenow="state.asideWidth"
      title="Arrastra para cambiar el ancho. Doble clic para restablecerlo."
      @pointerdown.prevent="grab" @pointermove="move" @lostpointercapture="start = undefined" @dblclick="resize(340)"
      @keydown.left.stop.prevent="resize(state.asideWidth + 10)" @keydown.right.stop.prevent="resize(state.asideWidth - 10)"
      @keydown.home.prevent="resize(260)" @keydown.end.prevent="resize(480)" />
    <div class="bar panel-tabs"><div class="seg grow"><button v-for="[k, t] in ([['pj', 'Personajes'], ['wiki', 'Enciclopedia'], ['notes', 'Notas'], ['fight', 'Combate'], ['ai', 'Resumen']] as const)" :key="k" :class="{ on: at === k }" @click="at = k" :aria-pressed="at === k">{{ t }}</button></div></div>
    <WikiView v-if="at === 'wiki'" :key="game" :tab="wikiTab" :active="active" compact />
    <div v-else class="scroll">
      <template v-if="at === 'pj'">
        <Sheet v-if="sheet && scene" :id="sheet" :game="game" @close="sheet = 0" @roll="$emit('roll', $event)" /><Sheet v-else-if="sheet" :id="sheet" :game="game" @close="sheet = 0" />
        <template v-else>
          <p v-if="list.error.value" class="note">{{ list.error.value }}</p>
          <button v-for="c in pjs" :key="c.id" v-menu="() => who(c)" class="sc" style="color: var(--text)" @click="sheet = c.id"><Face class="av s" :src="c.imagen" :name="c.nombre" /><span class="grow cut">{{ c.nombre }}<small style="display: block">{{ c.jugadores?.map((j: any) => j.nombre).join(', ') || c.rol }}</small></span></button>
          <p v-if="list.data.value && !pjs.length" class="empty">Esta partida aún no tiene personajes visibles.</p>
          <button v-if="gm" class="btn" style="margin-top: 10px" @click="creating = true"><Icon n="plus" />Crear personaje</button><CharacterForm v-if="creating" :game="game" @close="creating = false" @saved="list.load()" />
        </template>
      </template>
      <template v-else-if="at === 'notes'"><p class="hint" style="margin-bottom: 8px">Notas privadas de esta partida. Se guardan cifradas en este equipo; en Ajustes puedes llevarlas a los demás.</p><textarea ref="area" v-model="note" class="field" style="min-height: 60vh" spellcheck="true" lang="es" aria-label="Notas privadas" @input="save(noteKey, note)" /></template>
      <CombatPanel v-else-if="at === 'fight'" compact :game="game" :scene="scene" :active="active" @sheet="sheet = $event" />
      <template v-else>
        <p class="hint">Resume con el modelo que tengas configurado lo que ya está guardado en este equipo. El texto solo se envía a esa dirección.</p>
        <div class="row" style="margin: 10px 0"><button class="btn main" :disabled="busy || !scene" @click="ai(false)"><Icon n="spark" />{{ busy ? 'Resumiendo…' : 'Escena' }}</button><button class="btn" :disabled="busy" @click="ai(true)">Partida entera</button><button class="btn quiet" @click="open({ kind: 'settings', title: 'Ajustes' })">Configurar</button></div>
        <div v-if="out" class="prose" style="font-size: 14.5px; white-space: pre-wrap">{{ out }}</div>
      </template>
    </div>
  </aside>
</template>
<style scoped>
.sc .face { width: 30px; height: 34px; font-size: 11px }
.aside-grip { left: -6px; width: 11px }
.aside-grip::after { left: 5px }
.aside-grip:is(:focus-visible, :hover, :active)::after { left: 4px; background: var(--accent); width: 3px }
.aside-grip::before { content: ''; position: absolute; top: calc(50% - 18px); left: 3px; width: 5px; height: 36px; border-radius: 4px; background: var(--faint) }
.aside .panel-tabs { height: auto; padding: 8px; flex: none }
.panel-tabs .seg { display: grid; grid-template-columns: repeat(6, minmax(0, 1fr)); gap: 2px }
.panel-tabs button { grid-column: span 2; padding-inline: 1px; min-height: 26px }
.panel-tabs button:nth-child(-n+2) { grid-column: span 3 }
</style>
