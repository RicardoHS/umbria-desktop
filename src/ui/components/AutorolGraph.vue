<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, shallowRef, watch } from 'vue'
import { markColor, STATES, type Graph } from '../lib/autorol'
import { layout, NODE, type Dir, type Layout } from '../lib/autorolGraph'
import Icon from './Icon.vue'

/**
 * Esquema de la historia. El dibujo solo se rehace si cambian las escenas o los enlaces; moverse y acercarse
 * cambia una única transformación, fuera de Vue, y por eso sigue siendo fluido con cientos de escenas.
 */
const p = defineProps<{ graph: Graph; at: number; dim?: Set<number> | null; target?: boolean }>()
const emit = defineEmits<{ pick: [number]; open: [number] }>()
const dir = ref<Dir>('TB'), labels = ref(true), view = ref<HTMLElement>(), stage = ref<HTMLElement>(), pct = ref(100)
const key = computed(() => p.graph.escenas.map((e) => e.id).join() + '|' + p.graph.enlaces.map((l) => `${l.id}.${l.a}.${l.b}`).join() + dir.value)
const g = shallowRef<Layout>(layout(p.graph.escenas, p.graph.enlaces, p.graph.inicio, dir.value))
const scenes = computed(() => new Map(p.graph.escenas.map((e) => [e.id, e]))), texts = computed(() => new Map(p.graph.enlaces.map((l) => [l.id, l])))
const cut = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1)}…` : s)
const near = computed(() => { const s = new Set<number>([p.at]); for (const l of p.graph.enlaces) { if (l.a === p.at && l.b) s.add(l.b); if (l.b === p.at) s.add(l.a) } return s })
/** Los textos van junto a la escena del otro extremo: en el centro se pisarían los de una misma bifurcación. */
const tags = computed(() => g.value.edges.filter((e) => e.a === p.at || e.b === p.at).map((e) => {
  const out = e.a === p.at, n = g.value.nodes.get(out ? e.b : e.a)!, l = texts.value.get(e.id), s = `${l?.reglas?.length ? '? ' : ''}${cut(l?.texto || 'Continuar', 24)}`, d = out ? -1 : 1
  return e.back || e.a === e.b ? { id: e.id, s, x: e.mx, y: e.my, on: 'middle' } : dir.value === 'TB' ? { id: e.id, s, x: n.x, y: n.y + d * (NODE.h / 2 + 15) + 4, on: 'middle' } : { id: e.id, s, x: n.x + d * (NODE.w / 2 + 14), y: n.y - 6, on: out ? 'end' : 'start' }
}))
const PAD = 40, start = computed(() => new Set(p.graph.inicio)), loose = computed(() => { const o = new Set<number>(); for (const l of p.graph.enlaces) if (l.b == null) o.add(l.a); return o })

let z = 1, x = 0, y = 0, frame = 0, held: { px: number; py: number; x: number; y: number; moved: boolean } | null = null, idle: any
function paint() {
  if (frame) return
  frame = requestAnimationFrame(() => {
    frame = 0
    const s = stage.value
    if (!s) return
    s.style.transform = `translate(${x}px, ${y}px) scale(${z})`
    s.style.willChange = 'transform'
    // Al parar se vuelve a dibujar nítido.
    clearTimeout(idle); idle = setTimeout(() => { s.style.willChange = ''; pct.value = Math.round(z * 100) }, 160)
  })
}
function zoom(f: number, cx?: number, cy?: number) {
  const r = view.value!.getBoundingClientRect(), a = cx ?? r.width / 2, b = cy ?? r.height / 2, n = Math.min(2.5, Math.max(0.03, z * f))
  x = a - ((a - x) * n) / z; y = b - ((b - y) * n) / z; z = n; paint()
}
function wheel(e: WheelEvent) {
  const r = view.value!.getBoundingClientRect()
  if (e.ctrlKey || e.metaKey || Math.abs(e.deltaY) >= 60 && !e.deltaX && !e.shiftKey) zoom(Math.exp(-Math.max(-120, Math.min(120, e.deltaY)) / 420), e.clientX - r.left, e.clientY - r.top)
  else { x -= e.shiftKey ? e.deltaY : e.deltaX; y -= e.shiftKey ? 0 : e.deltaY; paint() }
}
function down(e: PointerEvent) { if (e.button > 1) return; held = { px: e.clientX, py: e.clientY, x, y, moved: false } }
function move(e: PointerEvent) {
  if (!held) return
  const dx = e.clientX - held.px, dy = e.clientY - held.py
  // El puntero se captura solo al arrastrar: si no, el clic no llegaría a la escena.
  if (!held.moved && Math.hypot(dx, dy) > 4) { held.moved = true; view.value!.setPointerCapture(e.pointerId) }
  if (held.moved) { x = held.x + dx; y = held.y + dy; paint() }
}
let dragged = false
const up = () => { dragged = !!held?.moved; held = null; setTimeout(() => { dragged = false }) }
function fit() {
  const r = view.value?.getBoundingClientRect()
  if (!r?.width) return
  z = Math.min(1.1, Math.max(0.03, Math.min(r.width / (g.value.w + PAD * 2), (r.height - 96) / (g.value.h + PAD * 2))))
  x = (r.width - (g.value.w + PAD * 2) * z) / 2; y = 52 + (r.height - 96 - (g.value.h + PAD * 2) * z) / 2; paint()
}
function focus(id = p.at, min = 0.75) {
  const n = g.value.nodes.get(id), r = view.value?.getBoundingClientRect()
  if (!n || !r?.width) return
  z = Math.max(z, min); x = r.width / 2 - (n.x + PAD) * z; y = r.height / 2 - (n.y + PAD) * z; paint()
}
function pick(id: number) { if (!dragged) emit('pick', id) }
/** Con las flechas se va a la escena más cercana en esa dirección. */
function keydown(e: KeyboardEvent) {
  if (e.key === '+' || e.key === '-') return zoom(e.key === '+' ? 1.2 : 1 / 1.2)
  if (e.key === '0') return fit()
  if (e.key === 'Enter' && p.at) return emit('open', p.at)
  const d = ({ ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] } as Record<string, number[]>)[e.key], n = g.value.nodes.get(p.at) ?? [...g.value.nodes.values()][0]
  if (!d || !n) return
  e.preventDefault()
  let best = 0, cost = Infinity
  for (const m of g.value.nodes.values()) { const ax = m.x - n.x, ay = m.y - n.y, on = ax * d[0] + ay * d[1], off = Math.abs(ax * d[1]) + Math.abs(ay * d[0]); if (on > 8 && on + off * 1.5 < cost) { cost = on + off * 1.5; best = m.id } }
  if (best) { emit('pick', best); focus(best, z) }
}
watch(key, (_, o) => { g.value = layout(p.graph.escenas, p.graph.enlaces, p.graph.inicio, dir.value); if (o && !o.endsWith(dir.value)) requestAnimationFrame(fit) })
let ro: ResizeObserver, first = true
onMounted(() => { ro = new ResizeObserver(() => { if (first && view.value?.clientWidth) { first = false; fit(); if (z < 0.3 && p.at) focus(p.at, 0.6) } }); ro.observe(view.value!) })
onUnmounted(() => { ro.disconnect(); cancelAnimationFrame(frame); clearTimeout(idle) })
defineExpose({ focus, fit })
</script>
<template>
  <div class="gw">
    <div ref="view" class="gv" :class="{ target }" tabindex="0" role="application" aria-label="Esquema de escenas. Flechas para moverte, Intro para abrir, más y menos para acercar." @wheel.prevent="wheel" @pointerdown="down" @pointermove="move" @pointerup="up" @pointercancel="up" @keydown="keydown">
      <div ref="stage" class="stage"><svg :width="g.w + PAD * 2" :height="g.h + PAD * 2" :viewBox="`${-PAD} ${-PAD} ${g.w + PAD * 2} ${g.h + PAD * 2}`">
        <defs><marker id="autorol-tip" viewBox="0 0 8 8" refX="7" refY="4" markerUnits="userSpaceOnUse" markerWidth="10" markerHeight="10" orient="auto-start-reverse"><path d="M0 0L8 4L0 8z" fill="context-stroke" /></marker></defs>
        <path v-for="e in g.edges" :key="e.id" v-memo="[e, e.a === at || e.b === at, dim]" class="e" :class="{ back: e.back, on: e.a === at, from: e.b === at && e.a !== at, dim: dim && !(dim.has(e.a) && dim.has(e.b)) }" :d="e.d" marker-end="url(#autorol-tip)" />
        <g v-for="n in g.nodes.values()" :key="n.id" v-memo="[n, scenes.get(n.id), at === n.id, near.has(n.id), dim, loose.has(n.id)]" class="n" :class="[`s${scenes.get(n.id)?.estado}`, { on: at === n.id, near: near.has(n.id), dim: dim && !dim.has(n.id), start: start.has(n.id) }]" :transform="`translate(${n.x - NODE.w / 2} ${n.y - NODE.h / 2})`" @click="pick(n.id)" @dblclick="emit('open', n.id)">
          <title>{{ scenes.get(n.id)?.codigo }} {{ scenes.get(n.id)?.titulo }}{{ scenes.get(n.id)?.reglas?.length ? `\nCambia: ${scenes.get(n.id)!.reglas!.join(', ')}` : '' }}</title>
          <rect :width="NODE.w" :height="NODE.h" rx="9" /><rect class="st" width="4" :height="NODE.h - 16" x="6" y="8" rx="2" />
          <text x="18" y="19" class="c">{{ scenes.get(n.id)?.codigo }}{{ start.has(n.id) ? ' · inicio' : '' }}{{ 'MF'.includes(scenes.get(n.id)?.tipo ?? '-') ? ' · final' : '' }}{{ loose.has(n.id) ? ' · salida especial' : '' }}</text><text x="18" y="35" class="t">{{ cut(scenes.get(n.id)?.titulo ?? '', 22) }}</text>
          <circle v-if="scenes.get(n.id)?.marcador" :cx="NODE.w - 13" cy="14" r="5" :style="{ fill: markColor(scenes.get(n.id)?.marcador) }" />
        </g>
        <template v-if="labels"><text v-for="t in tags" :key="t.id" class="l" :x="t.x" :y="t.y" :text-anchor="t.on">{{ t.s }}</text></template>
      </svg></div>
    </div>
    <div class="gt"><button class="ico" title="Alejar (−)" aria-label="Alejar" @click="zoom(1 / 1.25)">−</button><span class="soft" style="width: 42px; text-align: center">{{ pct }} %</span><button class="ico" title="Acercar (+)" aria-label="Acercar" @click="zoom(1.25)"><Icon n="plus" /></button><button class="btn quiet" title="Ver todo (0)" @click="fit">Ver todo</button><button v-if="at" class="btn quiet" @click="focus()">Centrar escena</button><button class="btn quiet" @click="dir = dir === 'TB' ? 'LR' : 'TB'">{{ dir === 'TB' ? 'En horizontal' : 'En vertical' }}</button><label class="c soft"><input v-model="labels" type="checkbox" />Textos</label></div>
    <div class="gl soft"><span v-for="[k, t] in STATES" :key="k"><i :class="`s${k}`" />{{ t }}</span><span><i class="bk" />Vuelve atrás</span></div>
  </div>
</template>
<style scoped>
.gw { position: relative; flex: 1; min-height: 0; min-width: 0; overflow: hidden } .gv { position: absolute; inset: 0; cursor: grab; touch-action: none; user-select: none; outline-offset: -2px } .gv:active { cursor: grabbing } .gv.target { cursor: crosshair } .stage { position: absolute; left: 0; top: 0; transform-origin: 0 0 } svg { display: block; overflow: visible }
.sE { --s: light-dark(#c27a1a, #eab25e) } .sB { --s: light-dark(#7a55c0, #b79af0) } .sR { --s: light-dark(#2380b8, #6fc0ee) } .sL { --s: light-dark(#23844f, #74d09d) }
.n { cursor: pointer } .n rect { fill: var(--raise); stroke: var(--line); stroke-width: 1.3 } .n .st { fill: var(--s); stroke: none } .n text { fill: var(--text); font: 600 12.5px var(--ui) } .n .c { fill: var(--soft); font: 500 10.5px var(--ui) } .n:hover rect:first-of-type { stroke: var(--faint) } .n.start rect:first-of-type { stroke: var(--text) } .n.near rect:first-of-type { stroke: var(--accent) } .n.on rect:first-of-type { stroke: var(--accent); stroke-width: 3 } .dim { opacity: .18 }
.e { fill: none; stroke: light-dark(#a9a1b6, #5d586b); stroke-width: 1.4 } .e.back { stroke-dasharray: 5 4 } .e.on { stroke: var(--accent); stroke-width: 2.4 } .e.from { stroke: var(--text); stroke-width: 1.8 }
.l { font: 500 11.5px var(--ui); fill: var(--text); paint-order: stroke; stroke: var(--main); stroke-width: 5px; stroke-linejoin: round; pointer-events: none }
.gt, .gl { position: absolute; left: 12px; display: flex; align-items: center; background: var(--raise); border: 1px solid var(--line); border-radius: 9px; padding: 2px 6px } .gt { top: 12px } .gt .c { padding: 0 8px; font-size: 13px } .gl { bottom: 12px; gap: 12px; padding: 5px 10px; font-size: 12px } .gl i { display: inline-block; width: 9px; height: 9px; border-radius: 3px; background: var(--s); margin-right: 5px } .gl .bk { width: 16px; height: 0; border-radius: 0; background: none; border-top: 2px dashed var(--faint); vertical-align: middle }
</style>
