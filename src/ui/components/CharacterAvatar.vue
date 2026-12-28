<script lang="ts">
import type { AvatarData } from '../../core/actions/game'
/** Sin archivo solo cambia el encuadre de la imagen que ya tiene el personaje. */
export interface AvatarChoice { look: AvatarData; file: File | null; preview: string }
/** La web solo puede volver a recortar las imágenes que ella misma guardó como avatar. */
export const canReframe = (image?: string | null) => /\/static\/user\/+(?:imagenes\/)?partidas\/pjs\//.test(image ?? '')
</script>
<script setup lang="ts">
import { computed, onScopeDispose, reactive, ref } from 'vue'
import { frame } from '../lib/game'
import { abs } from '../lib/sanitize'

const p = defineProps<{ image?: string }>()
const emit = defineEmits<{ done: [c: AvatarChoice]; cancel: [] }>()
const file = ref<File | null>(null), url = ref(canReframe(p.image) ? abs(p.image) : ''), error = ref(''), border = ref(5), color = ref('#000000')
const c = reactive({ w: 0, h: 0, round: true, zoom: 1, x: 0, y: 0 }), box = computed(() => frame(c))
let made = ''
onScopeDispose(() => made && URL.revokeObjectURL(made))
function choose(f?: File) {
  if (!f) return
  if (!f.type.startsWith('image/')) { error.value = 'Elige un archivo de imagen.'; return }
  if (made) URL.revokeObjectURL(made)
  file.value = f; url.value = made = URL.createObjectURL(f); error.value = ''
  Object.assign(c, { w: 0, h: 0, zoom: 1, x: 0, y: 0 })
}
const loaded = (e: Event) => { const i = e.target as HTMLImageElement; c.w = i.naturalWidth; c.h = i.naturalHeight }
let drag: null | { x: number; y: number; ox: number; oy: number } = null
const down = (e: PointerEvent) => { drag = { x: e.clientX, y: e.clientY, ox: box.value.x, oy: box.value.y }; (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId) }
const drags = (e: PointerEvent) => { if (drag) { c.x = drag.ox + e.clientX - drag.x; c.y = drag.oy + e.clientY - drag.y; settle() } }
/** Se guarda la posición ya limitada, para que al volver no haya un tramo muerto. */
const settle = () => { const b = box.value; c.x = b.x; c.y = b.y }
function nudge(e: KeyboardEvent) {
  const d = ({ ArrowLeft: [-5, 0], ArrowRight: [5, 0], ArrowUp: [0, -5], ArrowDown: [0, 5] } as Record<string, number[]>)[e.key]
  if (d) { e.preventDefault(); c.x = box.value.x + d[0]; c.y = box.value.y + d[1]; settle() }
}
/** Miniatura del resultado para el formulario; el recorte bueno lo hace la web. */
function preview() {
  const b = box.value, k = document.createElement('canvas'), r = b.crop, x = k.getContext('2d')
  k.width = Math.round(b.fw); k.height = Math.round(b.fh)
  try { x!.drawImage(img.value!, r.x * c.w, r.y * c.h, r.ancho * c.w, r.alto * c.h, 0, 0, k.width, k.height); return k.toDataURL('image/png') } catch { return url.value }
}
const img = ref<HTMLImageElement>()
function done() {
  if (!c.w) { error.value = 'Elige una imagen o espera a que termine de cargar.'; return }
  const r = box.value.crop, b = Math.round(Number(border.value))
  if (!(b >= 0 && b <= 50)) { error.value = 'El grosor del borde va de 0 a 50.'; return }
  if (b && 2 * b >= Math.floor(Math.min(c.w * r.ancho, c.h * r.alto))) { error.value = 'El borde es demasiado grueso para esta imagen.'; return }
  emit('done', { look: { round: c.round, border: b, color: color.value, crop: r }, file: file.value, preview: preview() })
}
</script>
<template>
  <div class="ava" @drop.prevent="choose($event.dataTransfer?.files[0])" @dragover.prevent>
    <div class="stage" :class="{ has: url }">
      <div v-if="url" class="frame" tabindex="0" role="img" aria-label="Encuadre: arrastra o usa las flechas para mover la imagen" :style="{ width: `${box.fw}px`, height: `${box.fh}px`, borderRadius: c.round ? '50%' : '8px' }" @pointerdown="down" @pointermove="drags" @pointerup="drag = null" @pointercancel="drag = null" @keydown="nudge">
        <img ref="img" :src="url" alt="" draggable="false" :style="{ width: `${box.w}px`, height: `${box.h}px`, transform: `translate(calc(-50% + ${box.x}px), calc(-50% + ${box.y}px))` }" @load="loaded" @error="error = 'No se ha podido cargar la imagen.'" />
        <span class="ring" :style="{ borderRadius: c.round ? '50%' : '8px', border: `${border || 0}px solid ${color}` }" /></div>
      <p v-else class="soft">Arrastra aquí una imagen o elígela de tu equipo.</p>
    </div>
    <div class="opts"><label class="btn">Elegir imagen<input type="file" accept="image/*" class="hide" @change="choose(($event.target as HTMLInputElement).files?.[0]); ($event.target as HTMLInputElement).value = ''" /></label>
      <label class="f">Ampliar<input v-model.number="c.zoom" type="range" min="1" max="4" step="0.05" :disabled="!c.w" @input="settle" /></label>
      <label class="c"><input v-model="c.round" type="checkbox" @change="settle" />Redondo</label>
      <div class="row"><label class="f">Borde<input v-model.number="border" class="field" type="number" min="0" max="50" style="width: 80px" /></label><label class="f">Color<input v-model="color" type="color" /></label></div>
      <p v-if="error" class="note" role="alert">{{ error }}</p>
      <div class="row"><button type="button" class="btn main" :disabled="!url" @click="done">Usar este avatar</button><button type="button" class="btn quiet" @click="emit('cancel')">Cancelar</button></div></div>
  </div>
</template>
<style scoped>
.ava { display: flex; flex-wrap: wrap; gap: 18px } .stage { width: 252px; min-height: 252px; display: grid; place-items: center; border-radius: 10px; background: var(--hover); text-align: center; padding: 16px } .opts { flex: 1; min-width: 200px; display: grid; gap: 12px; align-content: start; justify-items: start }
.frame { position: relative; overflow: hidden; cursor: grab; touch-action: none } .frame img { position: absolute; left: 50%; top: 50%; max-width: none; user-select: none } .ring { position: absolute; inset: 0; pointer-events: none } .hide { position: absolute; width: 1px; height: 1px; opacity: 0 } input[type=color] { width: 44px; height: 32px; padding: 2px; border: 1px solid var(--line); border-radius: 7px; background: var(--raise) }
</style>
