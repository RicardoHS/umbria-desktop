<script setup lang="ts">
import { onScopeDispose, ref } from 'vue'
import { look, setLook, stepZoom, zoom } from '../lib/look'
import Icon from './Icon.vue'

/** Lo que más se ajusta mientras se lee, a un clic desde cualquier vista. Lo demás está en Ajustes. */
const open = ref(false), box = ref<HTMLElement>()
const away = (e: Event) => { if (open.value && !box.value?.contains(e.target as Node)) open.value = false }
addEventListener('pointerdown', away, true); onScopeDispose(() => removeEventListener('pointerdown', away, true))
const pct = (n: number) => `${Math.round(n * 100)} %`
</script>
<template>
  <div ref="box" class="rc" @keydown.esc="open = false">
    <button class="ico" :class="{ on: open }" title="Tamaño y ancho del texto" aria-label="Tamaño y ancho del texto" :aria-expanded="open" @click="open = !open"><Icon n="text" /></button>
    <div v-if="open" class="pop">
      <label>Ancho de los mensajes<output>{{ look.width ? `${look.width} px` : 'Todo' }}</output><input type="range" min="480" max="2000" step="20" :value="look.width || 2000" @input="setLook({ width: Number(($event.target as HTMLInputElement).value) >= 2000 ? 0 : Number(($event.target as HTMLInputElement).value) })" /></label>
      <label>Tamaño del texto<output>{{ look.size }} px</output><input type="range" min="13" max="28" :value="look.size" @input="setLook({ size: Number(($event.target as HTMLInputElement).value) })" /></label>
      <div class="ln">Retratos<div class="seg"><button v-for="[k, t] in ([['s', 'Pequeños'], ['m', 'Medianos'], ['l', 'Grandes']] as const)" :key="k" :class="{ on: look.face === k }" :aria-pressed="look.face === k" @click="setLook({ face: k })">{{ t }}</button></div></div>
      <div class="ln">Letra<div class="seg"><button :class="{ on: look.font === 'serif' }" style="font-family: 'Literata Variable'" @click="setLook({ font: 'serif' })">De libro</button><button :class="{ on: look.font === 'sans' }" @click="setLook({ font: 'sans' })">De pantalla</button></div></div>
      <div class="ln">Toda la aplicación<div class="row"><button class="ico" title="Más pequeña (Ctrl −)" @click="stepZoom(-1)">−</button><button class="btn quiet" title="Según la pantalla (Ctrl 0)" @click="stepZoom(0)">{{ look.zoom ? pct(zoom.now) : `Auto · ${pct(zoom.now)}` }}</button><button class="ico" title="Más grande (Ctrl +)" @click="stepZoom(1)">+</button></div></div>
    </div>
  </div>
</template>
<style scoped>.rc { position: relative } .pop { position: absolute; right: 0; top: calc(100% + 6px); z-index: 45; width: 330px; padding: 16px; display: grid; gap: 14px; background: var(--raise); border: 1px solid var(--line); border-radius: 12px; box-shadow: var(--shadow) } label { display: grid; grid-template-columns: 1fr auto; gap: 4px; font-weight: 500 } label input { grid-column: 1 / -1; width: 100% } output { color: var(--soft); font-weight: 400; font-variant-numeric: tabular-nums } .ln { display: flex; align-items: center; justify-content: space-between; gap: 10px; font-weight: 500 } .ln .seg button { padding-inline: 9px }</style>
