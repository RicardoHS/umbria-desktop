<script setup lang="ts">
import { computed, onMounted, onScopeDispose, ref } from 'vue'
import { plain } from '../../core/html'
import { look } from '../lib/look'
import { clamp, outlines, type Position, type SceneMap } from '../lib/scene-map'
import { when } from '../lib/util'
import Icon from './Icon.vue'

const p = defineProps<{
  map: SceneMap; start: number; end: number; fresh?: number; saved?: number; busy: boolean
}>()
const emit = defineEmits<{ jump: [target: Position] }>()
const track = ref<HTMLElement>(), height = ref(300), hover = ref<number>(), drag = ref<number>()
const marks = computed(() => outlines(p.map, height.value, look.scene.mapColors))
// Solo rotulamos páginas sin cargar. El coste depende de la altura, no del historial.
const ticks = computed(() => {
  const { count, size, total, byOrdinal } = p.map
  const labels: { page: number; at: number }[] = []
  if (look.scene.minimap !== 'detail' || height.value < 60) return labels
  const stride = Math.max(1, Math.ceil(count * 54 / height.value))
  for (let first = 0; first < count; first += stride) {
    const start = first * size
    const at = (start + Math.min(size, total - start) / 2) / total
    if (!byOrdinal.has(start) && at * height.value > 9 && (1 - at) * height.value > 9) labels.push({ page: first + 1, at })
  }
  return labels
})
const top = computed(() => clamp(p.start, 0, Math.max(0, 1 - 12 / height.value)))
const size = computed(() => Math.min(1 - top.value, Math.max(12 / height.value, p.end - top.value)))
const ordinal = (fraction: number) => clamp(1 + Math.floor(fraction * p.map.total + 1e-8), 1, p.map.total)
const preview = computed(() => {
  if (hover.value === undefined || !look.scene.mapPreview) return
  const n = ordinal(hover.value), hit = p.map.byOrdinal.get(n - 1)
  const m = hit?.message
  return { n, page: p.map.target(hover.value).page, name: m?.emisor?.nombre,
    time: m && when(m.fecha * 1000), text: m && plain(m.texto || '').slice(0, 160) }
})
const pct = (n: number) => `${100 * n}%`
let observer: ResizeObserver
onMounted(() => {
  observer = new ResizeObserver(([entry]) => { if (entry.contentRect.height) height.value = Math.max(1, Math.round(entry.contentRect.height)) })
  observer.observe(track.value!)
})
onScopeDispose(() => observer?.disconnect())

function move(e: PointerEvent) {
  if (drag.value !== undefined && drag.value !== e.pointerId) return
  const rect = track.value!.getBoundingClientRect()
  hover.value = clamp((e.clientY - rect.top) / rect.height)
}
function down(e: PointerEvent) {
  if (e.button !== 0 || !e.isPrimary || p.busy) return
  track.value!.setPointerCapture(e.pointerId)
  drag.value = e.pointerId
  move(e)
}
function release(e: PointerEvent) {
  if (drag.value !== e.pointerId) return
  move(e)
  const target = p.map.target(hover.value!)
  cancel()
  emit('jump', target)
}
function cancel() { drag.value = hover.value = undefined }
function key(e: KeyboardEvent) {
  const pos = ordinal(p.start) - 1
  const offset: Record<string, number> = {
    ArrowDown: 1, ArrowUp: -1, ArrowRight: 1, ArrowLeft: -1,
    PageDown: p.map.size, PageUp: -p.map.size, Home: -pos, End: p.map.total - pos,
  }
  if (!Object.hasOwn(offset, e.key) || e.altKey || e.ctrlKey || e.metaKey) return
  e.preventDefault()
  if (!p.busy) emit('jump', p.map.target((pos + offset[e.key] + 1e-8) / p.map.total))
}
</script>

<template>
  <nav class="scene-map" :class="{ compact: look.scene.minimap === 'compact' }" aria-label="Minimapa de la escena">
    <button class="cap" :disabled="busy" title="Ir al inicio de la escena" aria-label="Ir al inicio de la escena" @click="emit('jump', map.target(0))"><Icon n="down" style="transform: rotate(180deg)" /></button>
    <div ref="track" class="track" :class="{ drag: drag !== undefined }" tabindex="0" role="slider" aria-orientation="vertical"
      aria-label="Posición en la escena" :aria-valuemin="1" :aria-valuemax="map.total" :aria-valuenow="ordinal(start)"
      :aria-valuetext="`Mensaje ${ordinal(start)} de ${map.total}`" :aria-disabled="busy"
      @keydown="key" @pointerdown="down" @pointermove="move" @pointerup="release"
      @pointerleave="drag === undefined && cancel()" @pointercancel="cancel" @lostpointercapture="cancel">
      <svg :viewBox="`0 0 52 ${height}`" preserveAspectRatio="none" aria-hidden="true">
        <path v-for="line in marks" :key="line.color" :class="'ink' + line.color" :d="line.d" />
      </svg>
      <span v-for="tick in ticks" :key="tick.page" aria-hidden="true" class="tick" :style="{ top: pct(tick.at) }">P. {{ tick.page }}</span>
      <span class="window" :style="{ top: pct(top), height: pct(size) }" />
      <span v-if="fresh !== undefined" class="new" :style="{ top: pct(fresh) }" />
      <span v-if="saved !== undefined" class="saved" :style="{ top: pct(saved) }" />
      <span v-if="hover !== undefined" class="cursor" :style="{ top: pct(hover) }" />
      <div v-if="preview && hover !== undefined" class="peek" :style="{ top: pct(hover), transform: `translateY(-${pct(hover)})` }" aria-hidden="true">
        <div class="row"><strong class="cut">Mensaje {{ preview.n.toLocaleString('es') }}</strong><span class="soft">Pág. {{ preview.page }}</span></div>
        <div v-if="preview.name" class="row"><b class="cut">{{ preview.name }}</b><time class="soft">{{ preview.time }}</time></div>
        <p v-if="preview.text">{{ preview.text }}</p>
      </div>
    </div>
    <button class="cap" :disabled="busy" title="Ir al final de la escena" aria-label="Ir al final de la escena" @click="emit('jump', map.target(1))"><Icon n="down" /></button>
  </nav>
</template>

<style scoped>
.scene-map { display: flex; flex-direction: column; width: 56px; padding: 3px 4px; background: var(--side); border-right: 1px solid var(--line); flex: none; user-select: none; z-index: 2 }
.scene-map.compact { width: 30px }
.cap { display: grid; place-items: center; height: 29px; color: var(--soft); border-radius: 6px; flex: none }
.cap:hover { color: var(--accent); background: var(--tint) }
.cap svg { width: 15px; height: 15px }
.track { position: relative; flex: 1; cursor: crosshair; touch-action: none; margin-block: 4px; border-radius: 5px; background: repeating-linear-gradient(to bottom,var(--line) 0 1px,transparent 1px 5px) center / 58% 100% no-repeat }
.tick { transform: translateY(-50%); inset-inline: 0; background: var(--side); color: var(--soft); text-align: center; font-size: 10px; font-variant-numeric: tabular-nums; line-height: 18px; overflow: hidden; white-space: nowrap }
.track.drag { cursor: grabbing }
.track > * { pointer-events: none; position: absolute }
.track svg { inset: 0; width: 100%; height: 100%; stroke: var(--soft); stroke-width: 1.65; stroke-linecap: round; opacity: .8 }
.ink1 { stroke: var(--accent) } .ink2 { stroke: var(--good) } .ink3 { stroke: light-dark(#34789a, #70badd) } .ink4 { stroke: light-dark(#ae567c, #e997b8) }
.window { inset-inline: -1px; border: 1px solid var(--accent); border-left-width: 3px; border-radius: 4px; background: var(--tint) }
.new, .cursor { inset-inline: -2px; height: 2px; background: var(--alert) }
.saved { left: -3px; height: 10px; width: 10px; transform: translateY(-50%); background: var(--accent); clip-path: polygon(0 0,100% 50%,0 100%) }
.cursor { background: var(--text); height: 1px }
.peek { left: calc(100% + 10px); width: min(250px, 72cqw); padding: 10px 12px; color: var(--text); background: var(--raise); border: 1px solid var(--line); border-radius: 9px; font-size: 12px; box-shadow: var(--shadow) }
.peek .row { justify-content: space-between } .peek .row + .row { margin-top: 6px } .peek .soft { white-space: nowrap }
.peek p { margin-top: 4px; overflow-wrap: anywhere; display: -webkit-box; -webkit-line-clamp: 3; -webkit-box-orient: vertical; overflow: hidden }
@container (max-width: 550px) { .scene-map { width: 29px } .tick { display: none } }
@container (height < 180px) { .cap, .peek p { display: none } }
</style>
