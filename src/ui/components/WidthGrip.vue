<script setup lang="ts">
import { look, setLook } from '../lib/look'

/** Borde de la columna de lectura: se arrastra para ensancharla o estrecharla. La columna está centrada, así que crece por los dos lados. */
function down(e: PointerEvent) {
  const el = e.currentTarget as HTMLElement, from = el.parentElement!.offsetWidth, x = e.clientX
  el.setPointerCapture(e.pointerId)
  const move = (v: PointerEvent) => setLook({ width: Math.round(Math.max(480, Math.min(2000, from + (v.clientX - x) * 2)) / 10) * 10 })
  el.addEventListener('pointermove', move)
  el.addEventListener('lostpointercapture', () => el.removeEventListener('pointermove', move), { once: true })
}
const key = (e: KeyboardEvent) => { const d = { ArrowLeft: -40, ArrowRight: 40 }[e.key]; if (d) { e.preventDefault(); setLook({ width: Math.max(480, Math.min(2000, (look.width || 1400) + d)) }) } }
</script>
<template><div class="grip" role="separator" aria-orientation="vertical" aria-label="Ancho de la columna de lectura" tabindex="0" title="Arrastra para cambiar el ancho. Doble clic: el de siempre" @pointerdown.prevent="down" @dblclick="setLook({ width: 860 })" @keydown="key" /></template>
<style scoped>.grip { position: absolute; top: 0; bottom: 0; right: 2px; width: 12px; cursor: ew-resize; touch-action: none } .grip::after { content: ''; position: absolute; inset: 0 5px; border-radius: 2px } .grip:hover::after, .grip:active::after, .grip:focus-visible::after { background: var(--accent); opacity: .5 } .grip:focus-visible { outline: none }</style>
