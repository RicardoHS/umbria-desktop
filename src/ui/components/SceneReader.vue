<script setup lang="ts">
import { computed, nextTick, onMounted, onScopeDispose, ref, shallowRef, watch } from 'vue'
import type { PageData } from '../../core/types'
import { api } from '../lib/api'
import { hint, look } from '../lib/look'
import { locate, sceneMap, type Position } from '../lib/scene-map'
import { place, record } from '../lib/reading'
import { attempt, beforeRefresh, state, toast } from '../lib/store'
import { action } from '../../core/shortcuts'
import Icon from './Icon.vue'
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
async function jump(to: Position, back = false) {
  if (p.busy || !ready.value) return
  measure()
  const from = current.value
  if (!await p.visit(to)) return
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
onScopeDispose(() => { window.removeEventListener('keydown', shortcuts); cancelAnimationFrame(frame) })
watch(() => p.active, (active) => { if (!active) dialog.value?.close() })
</script>

<template>
  <div class="reader" :style="{ '--scene-leading': look.scene.lineHeight }" :class="{ 'no-faces': !look.scene.readers }">
    <SceneMinimap v-if="ready && look.scene.minimap !== 'off'" :map="map" :start="start" :end="end" :busy="busy"
      :fresh="fresh && map.position(fresh)" :saved="look.scene.navigation && mark ? map.position(mark) : undefined" @jump="jump" />
    <slot :map="map" />
  </div>
  <div v-if="ready && look.scene.navigation" class="navigator" role="group" aria-label="Navegar por la escena">
    <button v-if="history.length" :disabled="busy" title="Volver al punto anterior" aria-label="Volver al punto anterior" @click="jump(history.at(-1)!, true)"><Icon n="back" /><span>Volver</span></button>
    <button class="where" :disabled="busy" :title="look.scene.shortcuts ? `Ir a un mensaje o página (${hint('jump')})` : 'Ir a un mensaje o página'" aria-label="Ir a un mensaje o página" @click="ask">
      <span>Mensaje</span> {{ number.toLocaleString('es') }} / {{ map.total.toLocaleString('es') }} <Icon n="next" />
    </button>
    <span class="space" />
    <button v-if="pending" class="fresh" :disabled="busy" title="Ir a los nuevos mensajes" @click="$emit('latest')">{{ pending }} <span>{{ pending === 1 ? 'nuevo' : 'nuevos' }}</span></button>
    <button v-else-if="fresh" class="fresh" :disabled="busy" title="Ir al primer mensaje nuevo" aria-label="Ir al primer mensaje nuevo" @click="jump(fresh)">Nuevos</button>
    <button v-if="mark" :disabled="busy" title="Volver al punto guardado" aria-label="Volver al punto guardado" @click="jump(mark)"><Icon n="mark" /><span>Retomar</span></button>
    <button v-else :disabled="busy" title="Guardar mi punto de lectura en este equipo" aria-label="Guardar punto de lectura" @click="remember()"><Icon n="mark" /></button>
    <button :disabled="busy" title="Ir al último mensaje" aria-label="Ir al último mensaje" @click="jump(map.target(1))"><Icon n="down" /><span>Final</span></button>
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
.navigator { display: flex; align-items: center; padding: 3px 9px; gap: 2px; min-height: 34px; border-top: 1px solid var(--line); background: var(--main); font-size: 12px; color: var(--soft); container-type: inline-size; flex: none }
.navigator button { display: inline-flex; align-items: center; gap: 4px; padding: 4px 7px; border-radius: 6px; white-space: nowrap; min-height: 26px; justify-content: center }
.navigator button:hover { color: var(--text); background: var(--hover) }
.navigator .where { font-variant-numeric: tabular-nums }
.navigator .space { flex: 1 } .navigator svg { width: 15px; height: 15px } .navigator .fresh { color: var(--alert); font-weight: 600 }
.go { padding: 0; border: 1px solid var(--line); border-radius: 15px; color: var(--text); background: var(--main); width: min(358px, 94vw); box-shadow: var(--shadow) }
.go::backdrop { background: #0006 }
.go form { padding: 16px 18px; display: grid; gap: 13px }
.go h2 { font-size: 17px }
.go .seg { justify-self: start }
.go .save { justify-content: space-between; border-top: 1px solid var(--line); padding-top: 10px }
.go input { min-width: 0; width: 6em; font-variant-numeric: tabular-nums }
@container (max-width: 465px) { .navigator button span { display: none } .navigator button { padding-inline: 5px } }
@container (max-width: 270px) { .navigator button { padding-inline: 3px } .navigator .fresh { display: none } }
</style>
