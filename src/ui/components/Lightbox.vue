<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { shell } from '../lib/api'
import { state } from '../lib/store'
import Icon from './Icon.vue'

// Todas las imágenes de la pestaña, para pasar de una a otra.
const all = [...new Set([...document.querySelectorAll<HTMLImageElement>('.view:not([style*="none"]) .prose img')].map((i) => i.src))], at = computed(() => all.indexOf(state.image))
const zoom = ref(1), x = ref(0), y = ref(0)
let from: [number, number] | null = null
const fit = () => { zoom.value = 1; x.value = y.value = 0 }
const go = (d: number) => { if (all.length > 1) { state.image = all[(at.value + d + all.length) % all.length]; fit() } }
const close = () => { state.image = '' }
const wheel = (e: WheelEvent) => { zoom.value = Math.min(8, Math.max(1, zoom.value * (e.deltaY < 0 ? 1.15 : 1 / 1.15))); if (zoom.value === 1) fit() }
const down = (e: PointerEvent) => { from = [e.clientX - x.value, e.clientY - y.value]; (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId) }
const move = (e: PointerEvent) => { if (from && zoom.value > 1) { x.value = e.clientX - from[0]; y.value = e.clientY - from[1] } }
function key(e: KeyboardEvent) { const f = { Escape: close, ArrowLeft: () => go(-1), ArrowRight: () => go(1), '0': fit }[e.key]; if (f) { e.preventDefault(); e.stopPropagation(); f() } }
onMounted(() => addEventListener('keydown', key, true)); onUnmounted(() => removeEventListener('keydown', key, true))
</script>
<template>
  <div class="lb" role="dialog" aria-label="Imagen" @click.self="close" @wheel.prevent="wheel">
    <img :src="state.image" alt="" :style="{ transform: `translate(${x}px, ${y}px) scale(${zoom})`, cursor: zoom > 1 ? 'grab' : 'zoom-in' }" draggable="false" @dblclick="zoom > 1 ? fit() : (zoom = 2.5)" @pointerdown="down" @pointermove="move" @pointerup="from = null" />
    <div class="lbar"><template v-if="all.length > 1"><button class="ico" title="Anterior" @click="go(-1)"><Icon n="back" /></button><span>{{ at + 1 }} de {{ all.length }}</span><button class="ico" title="Siguiente" @click="go(1)"><Icon n="next" /></button></template>
      <button class="ico" title="Abrir en el navegador" @click="shell('external', state.image)"><Icon n="out" /></button><button class="ico" title="Cerrar" @click="close"><Icon n="x" /></button></div>
  </div>
</template>
<style scoped>
.lb { position: fixed; inset: 0; z-index: 70; background: #000d; display: grid; place-items: center; overflow: hidden } img { max-width: 92vw; max-height: 88vh; user-select: none }
.lbar { position: absolute; bottom: 16px; display: flex; align-items: center; gap: 6px; padding: 5px 10px; border-radius: 10px; background: #222d; color: #eee } .lbar .ico { color: #eee }
</style>
