<script setup lang="ts">
import { computed } from 'vue'
import { build, render } from '../lib/media'
import { playMark } from '../lib/play-track'
import { book, card, mark } from '../lib/wiki'
import { attempt, state } from '../lib/store'

/** Texto escrito por otra persona: siempre limpio, con imágenes ampliables, reproductores y enlaces que abren pestañas. */
const p = defineProps<{ html?: string; game?: number }>()
const plain = computed(() => render(p.html ?? '', state.media)), out = computed(() => { const b = p.game ? book(p.game) : undefined; return b ? mark(plain.value, b) : plain.value })
let wait: any
function hover(e: MouseEvent) {
  const t = (e.target as HTMLElement).closest<HTMLElement>('[data-wk]')
  clearTimeout(wait)
  if (!t) return
  wait = setTimeout(() => { const r = t.getBoundingClientRect(); Object.assign(card, { id: t.dataset.wk!, game: p.game!, x: r.left, y: r.top }) }, 260)
}
const leave = () => { clearTimeout(wait); setTimeout(() => { if (!document.querySelector('[data-wk-card]:hover')) card.id = '' }, 180) }
function click(e: MouseEvent) {
  // Quien escribe no puede poner botones (los quita el filtro), así que estos son siempre nuestros.
  const t = e.target as HTMLElement, hold = t.closest<HTMLElement>('button.hold')
  if (hold) { e.preventDefault(); return hold.replaceWith(build(hold.dataset.load!, hold.dataset.src!, Number(hold.dataset.h ?? 0))) }
  const track = t.closest<HTMLElement>('.umbria-pista[data-pista]')
  if (track) return void attempt(playMark(track))
  if (t.closest('a')) return // los enlaces los atiende App: lo de Umbría se queda dentro
  if (t.tagName === 'IMG') { e.stopPropagation(); state.image = (t as HTMLImageElement).src }
}
</script>
<template><div class="prose" lang="es" @click="click" @mouseover="hover" @mouseout="leave" v-html="out" /></template>
<style scoped>:deep(.wk) { border-bottom: 1px dotted var(--accent); cursor: help } :deep(.umbria-pista) { cursor: pointer; padding: 2px 10px; border: 1px solid var(--line); border-radius: 20px; background: var(--raise); font: 13px var(--ui) } :deep(.umbria-pista:hover) { border-color: var(--accent) } :deep(audio) { width: 100%; margin: 6px 0 }</style>
