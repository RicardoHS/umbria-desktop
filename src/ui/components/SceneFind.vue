<script setup lang="ts">
import { computed, nextTick, onScopeDispose, ref, shallowRef, watch } from 'vue'
import { spots } from '../../core/find'
import type { PageData } from '../../core/types'
import { api, on } from '../lib/api'
import type { Position } from '../lib/scene-map'
import { attempt, toast } from '../lib/store'
import { debounce } from '../lib/util'
import Icon from './Icon.vue'

/** Buscar en la escena abierta, como en un navegador pero también en los mensajes guardados que no están a la vista. */
const p = defineProps<{ scene: number; pages: PageData[]; box?: HTMLElement; total: number; from?: Position; focused: boolean; turn: number; visit: (to: Position) => Promise<boolean> }>()
const emit = defineEmits<{ close: [] }>()
const q = ref(''), input = ref<HTMLInputElement>(), found = shallowRef<{ hits: { id: number; page: number; idx: number }[]; stored: number }>({ hits: [], stored: 0 }), i = ref(-1), there = ref(false), asked = ref('')
const hits = computed(() => found.value.hits), missing = computed(() => Math.max(0, p.total - found.value.stored)), game = computed(() => p.pages[0]?.game ?? 0)
const loaded = computed(() => new Set(p.pages.flatMap((x) => x.messages.map((m) => m.id))))

let run = 0
async function search(keep = false) {
  const n = ++run, text = q.value, was = hits.value[i.value]?.id
  const r = text.trim() ? await api.findInScene(p.scene, text).catch(() => null) : { hits: [], stored: found.value.stored }
  if (n !== run || !r) return
  found.value = r; asked.value = text
  if (keep && was) { i.value = r.hits.findIndex((h) => h.id === was); if (i.value >= 0) return }
  // Se empieza por lo que se está leyendo y se sigue hacia delante.
  const at = p.from, next = at ? r.hits.findIndex((h) => h.page > at.page || (h.page === at.page && h.idx >= at.index)) : 0
  i.value = r.hits.length ? Math.max(0, next) : -1
  there.value = false
  // Mientras se escribe no se pide nada a la web: a otra página solo se va con Intro.
  if (i.value >= 0 && loaded.value.has(r.hits[i.value].id)) await go()
}
const typed = debounce(() => search(), 160), again = debounce(() => search(true), 900)
watch(q, typed)
async function go() {
  const h = hits.value[i.value]
  if (!h || !await p.visit({ id: h.id, page: h.page, index: h.idx, fraction: 0 })) return
  there.value = true
  await nextTick()
  const r = paint(), b = p.box
  if (!r || !b) return
  const a = r.getBoundingClientRect(), o = b.getBoundingClientRect()
  if (a.height && (a.top < o.top + 60 || a.bottom > o.bottom - 90)) b.scrollTop += a.top - o.top - b.clientHeight * 0.35
}
async function step(d: 1 | -1) {
  if (asked.value !== q.value) { typed.cancel(); await search(); if (there.value) return }
  if (!hits.value.length) return
  if (there.value) i.value = (i.value + d + hits.value.length) % hits.value.length
  await go()
}
/** Señala las coincidencias sin tocar el texto de los mensajes. Devuelve la primera del mensaje elegido. */
function paint(): Range | undefined {
  const all: Range[] = [], now: Range[] = [], chosen = hits.value[i.value]?.id
  if (p.focused && asked.value.trim()) for (const h of hits.value) {
    if (!loaded.value.has(h.id)) continue
    const root = p.box?.querySelector(`#m${h.id} .prose`)
    if (!root) continue
    const nodes: Text[] = [], starts: number[] = []
    let text = ''
    for (const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT); w.nextNode();) { nodes.push(w.currentNode as Text); starts.push(text.length); text += (w.currentNode as Text).data }
    const place = (x: number) => { let k = starts.length - 1; while (k > 0 && starts[k] > x) k--; return [nodes[k], x - starts[k]] as const }
    for (const [a, z] of spots(text, asked.value)) {
      const r = new Range(), [end, last] = place(z - 1)
      r.setStart(...place(a)); r.setEnd(end, last + 1)
      ;(h.id === chosen ? now : all).push(r)
    }
  }
  CSS.highlights.set('find', new Highlight(...all)); CSS.highlights.set('find-now', new Highlight(...now))
  return now[0]
}
watch([hits, i, () => p.pages, () => p.focused], () => paint(), { flush: 'post' })
watch(() => p.turn, async () => { await nextTick(); const s = String(getSelection() ?? '').trim(); if (s && s.length < 80 && !s.includes('\n')) q.value = s; input.value?.focus(); input.value?.select() }, { immediate: true })
onScopeDispose(on(`scene:${p.scene}`, again)); onScopeDispose(on(`chronology:${game.value}`, again))
onScopeDispose(() => { run++; typed.cancel(); again.cancel(); if (p.focused) { CSS.highlights.delete('find'); CSS.highlights.delete('find-now') } })
function save() { attempt(api.indexGame(game.value)); toast('Descargando la partida en segundo plano…') }
</script>
<template>
  <div class="find" role="search" aria-label="Buscar en la escena" @keydown.esc.stop.prevent="emit('close')">
    <div class="line"><Icon n="search" /><input ref="input" v-model="q" placeholder="Buscar en la escena" aria-label="Buscar en la escena" spellcheck="false" @keydown.enter.prevent="step($event.shiftKey ? -1 : 1)" @keydown.down.prevent="step(1)" @keydown.up.prevent="step(-1)" />
      <span class="n soft" role="status" title="Mensajes con lo que buscas">{{ !asked.trim() ? '' : hits.length ? `${i + 1} de ${hits.length.toLocaleString('es')}` : 'Nada' }}</span>
      <button class="ico" :disabled="!hits.length" title="Anterior (Mayús + Intro)" aria-label="Coincidencia anterior" @click="step(-1)"><Icon n="fold" class="up" /></button><button class="ico" :disabled="!hits.length" title="Siguiente (Intro)" aria-label="Coincidencia siguiente" @click="step(1)"><Icon n="fold" /></button><button class="ico" title="Cerrar (Esc)" aria-label="Cerrar la búsqueda" @click="emit('close')"><Icon n="x" /></button></div>
    <p v-if="hits.length && !there" class="soft">Está en otra página. Pulsa Intro para ir.</p>
    <p v-if="asked.trim() && missing" class="soft">{{ missing === 1 ? 'Falta 1 mensaje' : `Faltan ${missing.toLocaleString('es')} mensajes` }} por guardar en este equipo. <button class="lk" @click="save">Descargar la partida</button></p>
  </div>
</template>
<style scoped>
.find { position: absolute; top: 10px; right: calc(var(--bar, 0px) + 14px); z-index: 7; width: min(390px, calc(100% - 28px)); padding: 5px; border: 1px solid var(--line); border-radius: 12px; background: var(--raise); box-shadow: var(--shadow) }
.line { display: flex; align-items: center; gap: 2px } .line > svg { width: 16px; height: 16px; margin: 0 7px; color: var(--faint) } input { flex: 1; min-width: 0; border: 0; outline: 0; background: none; padding: 6px 0 } .n { font-size: 12.5px; font-variant-numeric: tabular-nums; white-space: nowrap; padding: 0 6px } .up { transform: rotate(180deg) }
p { font-size: 12.5px; padding: 3px 9px 5px } .lk { color: var(--accent); font-weight: 500 } .lk:hover { text-decoration: underline }
</style>
