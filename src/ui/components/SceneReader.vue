<script setup lang="ts">
import { computed, nextTick, onMounted, onScopeDispose, ref, shallowRef, watch } from 'vue'
import type { PageData } from '../../core/types'
import { api } from '../lib/api'
import { hint, look } from '../lib/look'
import { locate, sceneMap, type Position } from '../lib/scene-map'
import { place, record } from '../lib/reading'
import { byApp } from '../lib/scene-anchor'
import { attempt, beforeRefresh, state, toast } from '../lib/store'
import { action } from '../../core/shortcuts'
import Icon from './Icon.vue'
import SceneFind from './SceneFind.vue'
import SceneMinimap from './SceneMinimap.vue'

const p = defineProps<{
  pages: PageData[]; box?: HTMLElement; scene: number; active: boolean; focused: boolean; busy: boolean
  pending: number; firstNew: number; visit: (point: Position) => Promise<boolean>
}>()
defineEmits<{ latest: [] }>()
const map = computed(() => sceneMap(p.pages))
const enabled = computed(() => look.scene.history || look.scene.navigation || look.scene.minimap !== 'off' || look.scene.shortcuts)
const ready = computed(() => !!map.value.steps.length && enabled.value)
const start = ref(0), end = ref(1), current = shallowRef<Position>()
const history = ref<Position[]>([]), mark = ref<Position>(), fresh = ref<Position>()
const key = `reading:${p.scene}`
const number = computed(() => Math.min(map.value.total, Math.floor(start.value * map.value.total + 0.00001) + 1))
const dialog = ref<HTMLDialogElement>(), field = ref<HTMLInputElement>(), input = ref<number>(1)
const unit = ref<'message' | 'page'>('message')
const max = computed(() => unit.value === 'message' ? map.value.total : map.value.count)

// Solo registra la pestaña en la que se está leyendo, incluso con la vista partida.
let timer: ReturnType<typeof setTimeout> | undefined
let pendingPlace: ReturnType<typeof place> | undefined
function flush() {
  clearTimeout(timer)
  const row = pendingPlace
  pendingPlace = undefined
  if (row && look.scene.history) return attempt(record(row))
}
beforeRefresh(flush)
onScopeDispose(flush)
watch(() => [p.active, p.focused, look.scene.history] as const, ([active, focused]) => {
  if (!active || !focused || !look.scene.history) flush()
  else schedule()
})
watch(() => [current.value?.id, p.focused, p.active, p.busy, look.scene.history, Math.round((current.value?.fraction ?? 0) * 100)] as const, ([id, focused, active, busy, enabled]) => {
  const page = p.pages[0], msg = id && map.value.byId.get(id)?.message
  if (!enabled || !focused || !active || busy || !msg || !page || document.hidden) return
  if (pendingPlace?.message === id) pendingPlace.fraction = current.value?.fraction
  else pendingPlace = place(p.scene, page.game, page.title, msg, current.value?.fraction)
  clearTimeout(timer)
  timer = setTimeout(flush, 450)
})
let frame = 0
function measure() {
  const b = p.box
  if (!p.active || !ready.value || !b?.clientHeight) return
  const rect = b.getBoundingClientRect()
  const bounds = (id: number) => b.querySelector<HTMLElement>(`#m${id}`)?.getBoundingClientRect()
  const top = locate(map.value.steps, rect.top + 0.6, bounds)
  const bottom = locate(map.value.steps, rect.bottom, bounds)
  if (!top || !bottom) return
  if (top.fraction < .01) top.fraction = 0
  current.value = top
  start.value = map.value.position(top)
  end.value = map.value.position(bottom)
}
function schedule() {
  if (frame) return
  frame = requestAnimationFrame(() => { frame = 0; measure() })
}
watch(() => [p.box, p.active, ready.value] as const, ([b, active, visible], _, cleanup) => {
  if (!b || !active || !visible) return
  const observer = new ResizeObserver(schedule)
  observer.observe(b)
  if (b.firstElementChild) observer.observe(b.firstElementChild)
  b.addEventListener('scroll', schedule, { passive: true })
  b.addEventListener('load', schedule, true)
  schedule()
  cleanup(() => {
    observer.disconnect()
    b.removeEventListener('scroll', schedule)
    b.removeEventListener('load', schedule, true)
  })
}, { flush: 'post', immediate: true })
watch([map, () => p.firstNew], () => {
  const found = map.value.byId.get(p.firstNew)
  if (found) fresh.value = { page: found.page, index: found.index, id: p.firstNew, fraction: 0 }
  else if (!p.firstNew) fresh.value = undefined
  schedule()
}, { immediate: true, flush: 'post' })
onMounted(async () => {
  const saved = await api.pref(key).catch(() => null)
  if (saved?.id && saved.page > 0) mark.value = saved
})
const navigable = computed(() => ready.value && look.scene.navigation)
/** La barra flota sobre el texto: se aparta al volver atrás y sale al avanzar, al llegar al final o tras un salto. */
const shown = ref(true), gutter = ref(0)
let lastTop = 0, lastHeight = 0, turn = 0
function follow() {
  const b = p.box!
  if (!b.clientHeight) return
  const top = b.scrollTop, height = b.scrollHeight, moved = top - lastTop
  // Si cambia la altura no se ha desplazado nadie: se han medido mensajes o se han cargado otros.
  const still = height === lastHeight
  lastTop = top; lastHeight = height; gutter.value = b.offsetWidth - b.clientWidth
  if (height - top - b.clientHeight < 60 || p.busy) { shown.value = true; turn = 0 }
  else if (still && moved && !byApp(b)) steer(moved)
}
function steer(d: number) {
  turn = Math.sign(d) === Math.sign(turn) ? turn + d : d
  if (Math.abs(turn) > 12) shown.value = turn > 0
}
const wheel = (e: WheelEvent) => { if (!e.ctrlKey && !(e.deltaY < 0 && !p.box?.scrollTop)) steer(e.deltaY) }
watch(() => p.box, (b, _, cleanup) => {
  if (!b) return
  const size = new ResizeObserver(follow)
  size.observe(b); if (b.firstElementChild) size.observe(b.firstElementChild)
  b.addEventListener('scroll', follow, { passive: true }); b.addEventListener('wheel', wheel, { passive: true })
  cleanup(() => { size.disconnect(); b.removeEventListener('scroll', follow); b.removeEventListener('wheel', wheel) })
}, { flush: 'post', immediate: true })
watch(() => p.pending, (n, old) => { if (n > old) shown.value = true })
async function jump(to: Position, back = false) {
  if (p.busy || !ready.value) return
  measure()
  const from = current.value
  if (!await p.visit(to)) return
  shown.value = true
  if (back) history.value.pop()
  else if (from && look.scene.navigation) {
    history.value.push(from)
    if (history.value.length > 10) history.value.shift()
  }
  schedule()
}
async function remember(clear = false) {
  measure()
  const point = clear ? undefined : current.value
  if (!point && !clear) return
  if (!await attempt(api.setPref(key, point ?? null).then(() => true))) return
  mark.value = point
  toast(clear ? 'Punto de lectura eliminado.' : 'Punto de lectura guardado en este equipo.')
}
function choose(next: 'page' | 'message') {
  unit.value = next
  input.value = next === 'page' ? current.value?.page || 1 : number.value
  nextTick(() => field.value?.select())
}
function ask() {
  if (!ready.value || p.busy) return
  dialog.value?.showModal()
  choose('message')
}
function go() {
  if (!Number.isInteger(input.value) || input.value < 1 || input.value > max.value) return
  dialog.value?.close()
  const ordinal = (input.value - 1) * (unit.value === 'page' ? map.value.size : 1)
  jump(map.value.target((ordinal + 1e-8) / map.value.total))
}
function shortcuts(e: KeyboardEvent) {
  if (!p.active || !p.focused || !ready.value || !look.scene.shortcuts || state.palette || e.defaultPrevented || e.isComposing || e.repeat) return
  if ((e.target as HTMLElement)?.closest?.('input,textarea,select,[contenteditable=true],dialog,.modal') || document.querySelector('dialog[open],.veil')) return
  if (action(e, look.bindings) === 'jump') {
    e.preventDefault()
    ask()
  }
}
onMounted(() => window.addEventListener('keydown', shortcuts))
// Cada pulsación del atajo vuelve al campo, aunque ya estuviera abierto.
const finding = ref(0), find = () => { if (p.active && p.focused) finding.value++ }
addEventListener('find', find)
onScopeDispose(() => removeEventListener('find', find))
const unfind = () => { finding.value = 0; p.box?.focus({ preventScroll: true }) }
onScopeDispose(() => { window.removeEventListener('keydown', shortcuts); cancelAnimationFrame(frame) })
watch(() => p.active, (active) => { if (!active) dialog.value?.close() })
</script>

<template>
  <div class="reader" :style="{ '--scene-leading': look.scene.lineHeight, '--bar': `${gutter}px` }" :class="{ 'no-faces': !look.scene.readers }">
    <SceneMinimap v-if="ready && look.scene.minimap !== 'off'" :map="map" :start="start" :end="end" :busy="busy"
      :fresh="fresh && map.position(fresh)" :saved="look.scene.navigation && mark ? map.position(mark) : undefined" @jump="jump" />
    <div class="lane">
      <div class="stage">
        <slot :map="map" />
        <SceneFind v-if="finding" :turn="finding" :scene="scene" :pages="pages" :box="box" :total="map.total" :from="current" :focused="active && focused" :visit="visit" @close="unfind" />
        <div v-if="navigable || $slots.write" class="dock" :class="{ away: !shown }"><div class="navigator" :class="{ bare: !$slots.write }" role="group" aria-label="Escribir y navegar por la escena">
          <template v-if="navigable">
            <button v-if="history.length" :disabled="busy" title="Volver al punto anterior" aria-label="Volver al punto anterior" @click="jump(history.at(-1)!, true)"><Icon n="back" /></button>
            <button class="where" :disabled="busy" :title="look.scene.shortcuts ? `Ir a un mensaje o página (${hint('jump')})` : 'Ir a un mensaje o página'" aria-label="Ir a un mensaje o página" @click="ask">{{ number.toLocaleString('es') }} / {{ map.total.toLocaleString('es') }}</button>
          </template>
          <div class="space"><slot name="write" /></div>
          <template v-if="navigable">
            <button v-if="pending" class="fresh" :disabled="busy" title="Ir a los nuevos mensajes" @click="$emit('latest')">{{ pending }} <span>{{ pending === 1 ? 'nuevo' : 'nuevos' }}</span></button>
            <button v-else-if="fresh" class="fresh" :disabled="busy" title="Ir al primer mensaje nuevo" aria-label="Ir al primer mensaje nuevo" @click="jump(fresh)">Nuevos</button>
            <button v-if="mark" :disabled="busy" title="Volver al punto guardado" aria-label="Volver al punto guardado" @click="jump(mark)"><Icon n="mark" /><span>Retomar</span></button>
            <button v-else :disabled="busy" title="Guardar mi punto de lectura en este equipo" aria-label="Guardar punto de lectura" @click="remember()"><Icon n="mark" /></button>
            <button :disabled="busy" title="Ir al último mensaje" aria-label="Ir al último mensaje" @click="jump(map.target(1))"><Icon n="down" /><span>Final</span></button>
          </template>
        </div></div>
      </div>
      <slot name="below" />
    </div>
  </div>
  <dialog ref="dialog" class="go" aria-label="Ir a un mensaje o página" @click.self="dialog?.close()">
    <form @submit.prevent="go">
      <header class="row"><h2 class="grow">Ir a un mensaje o página</h2><button class="ico" type="button" aria-label="Cerrar" @click="dialog?.close()"><Icon n="x" /></button></header>
      <div class="seg"><button v-for="k in (['message', 'page'] as const)" :key="k" type="button" :class="{ on: unit === k }" :aria-pressed="unit === k" @click="choose(k)">{{ k === 'message' ? 'Mensaje' : 'Página' }}</button></div>
      <div class="row"><input ref="field" v-model.number="input" type="number" step="1" min="1" :max="max" class="field grow" required :aria-label="unit === 'message' ? 'Número de mensaje' : 'Número de página'" />
        <span class="soft">de {{ max.toLocaleString('es') }}</span><button class="btn main">Ir</button></div>
      <div class="row"><button class="btn" type="button" @click="dialog?.close(); jump(map.target(0))">Inicio</button>
        <button class="btn" type="button" @click="dialog?.close(); jump(map.target(1))">Final</button></div>
      <div v-if="look.scene.navigation" class="row save"><button type="button" class="btn quiet" @click="dialog?.close(); remember()"><Icon n="mark" />{{ mark ? 'Actualizar punto de lectura' : 'Guardar punto de lectura' }}</button>
        <button v-if="mark" class="ico" type="button" title="Eliminar punto de lectura" aria-label="Eliminar punto de lectura" @click="remember(true)"><Icon n="trash" /></button></div>
    </form>
  </dialog>
</template>

<style scoped>
.reader { display: flex; flex: 1; min-height: 0; min-width: 0; container-type: size; position: relative }
.reader :deep(.scroll) { min-width: 0 }
.reader :deep(.msg .prose:not(.small)) { line-height: var(--scene-leading) }
.reader.no-faces :deep(.msg .to button.mini) { display: none }
.lane, .stage { display: flex; flex-direction: column; flex: 1; min-width: 0; min-height: 0 } .stage { position: relative }
.dock { position: absolute; left: 0; right: var(--bar, 0); bottom: 0; z-index: 5; padding-bottom: 14px; pointer-events: none; transition: transform .22s ease, opacity .18s; container-type: inline-size }
.dock.away:not(:has(:focus-visible)) { transform: translateY(100%); opacity: 0 } .dock.away:not(:has(:focus-visible)) .navigator { pointer-events: none }
/* Mismos márgenes que los mensajes: la barra empieza y acaba donde empieza y acaba el texto. */
.navigator { display: flex; align-items: center; gap: 2px; margin: 0 max(32px, calc(50% - var(--w) / 2 + 32px)); padding: 5px; min-height: 46px; border: 1px solid var(--line); border-radius: 13px; background: color-mix(in srgb, var(--raise) 94%, transparent); backdrop-filter: blur(8px); box-shadow: var(--shadow); font-size: 12.5px; color: var(--soft); pointer-events: auto }
.navigator.bare { width: fit-content; margin-inline: auto }
.navigator > button { display: inline-flex; align-items: center; gap: 4px; padding: 4px 9px; border-radius: 8px; white-space: nowrap; min-height: 34px; justify-content: center; flex: none }
.navigator > button:hover { color: var(--text); background: var(--hover) }
.navigator .where { font-variant-numeric: tabular-nums }
.navigator .space { flex: 1; min-width: 0 } .bare .space { display: none } .navigator svg { width: 16px; height: 16px } .navigator .fresh { color: var(--alert); font-weight: 600 }
.go { padding: 0; border: 1px solid var(--line); border-radius: 15px; color: var(--text); background: var(--main); width: min(358px, 94vw); box-shadow: var(--shadow) }
.go::backdrop { background: #0006 }
.go form { padding: 16px 18px; display: grid; gap: 13px }
.go h2 { font-size: 17px }
.go .seg { justify-self: start }
.go .save { justify-content: space-between; border-top: 1px solid var(--line); padding-top: 10px }
.go input { min-width: 0; width: 6em; font-variant-numeric: tabular-nums }
@container view (max-width: 760px) { .navigator { margin-inline: 18px } }
@container (max-width: 640px) { .navigator > button span { display: none } .navigator > button { padding-inline: 7px } }
@container (max-width: 330px) { .navigator { margin-inline: 8px } .navigator > button { padding-inline: 5px } }
</style>
