<script setup lang="ts">
import { computed, ref } from 'vue'
import { applyBg, bgStyle, dropBg, hasBg, MAX, visible } from '../lib/sheet-bg'
import PlayModal from './PlayModal.vue'

/** Imagen de fondo de un modelo, una página o un grupo. Cambia el modelo abierto; se envía al guardarlo. */
const p = defineProps<{ target: any; title: string; assetKey: string; preview?: string }>()
const emit = defineEmits<{ close: []; file: [File | null] }>()
const error = ref(''), has = computed(() => hasBg(p.target)), shown = computed(() => Math.round(visible(p.target)))
function choose(e: Event) {
  const box = e.target as HTMLInputElement, f = box.files?.[0]
  box.value = ''
  if (!f) return
  error.value = !f.type.startsWith('image/') ? 'Ese archivo no es una imagen.' : f.size > MAX ? 'La imagen pesa más de 3 MB.' : ''
  if (error.value) return
  emit('file', f); applyBg(p.target, visible(p.target), p.assetKey)
}
function remove() { emit('file', null); dropBg(p.target) }
</script>
<template>
  <PlayModal :title="title" @close="emit('close')">
    <div class="pre" :style="bgStyle(target, preview)"><strong>Fuerza</strong><span>14</span><strong>Descripción</strong><span>Así se leerá la ficha sobre la imagen.</span></div>
    <label class="f">Imagen<input class="field" type="file" accept="image/*" @change="choose" /><small>Hasta 3 MB. La web la reduce a 800 píxeles de ancho.</small></label>
    <template v-if="has">
      <label class="f">Cuánto se ve la imagen: {{ shown }} %<input type="range" min="0" max="100" step="5" :value="shown" @input="applyBg(target, Number(($event.target as HTMLInputElement).value))" /></label>
      <label class="c"><input type="checkbox" :checked="target.mosaico !== false" @change="target.mosaico = ($event.target as HTMLInputElement).checked" />Repetir hacia abajo si la ficha es más larga que la imagen</label>
      <p class="hint">Con el tema oscuro de la aplicación se tapa más, para que el texto se lea.</p>
    </template>
    <p v-if="error" class="note" role="alert">{{ error }}</p>
    <div class="row"><button class="btn main" @click="emit('close')">Hecho</button><button v-if="has" class="btn quiet" @click="remove">Quitar la imagen</button></div>
    <p class="hint">Se guarda al guardar el modelo.</p>
  </PlayModal>
</template>
<style scoped>.pre { display: grid; grid-template-columns: auto 1fr; gap: 10px 16px; min-height: 180px; align-content: start; padding: 18px; border: 1px solid var(--line); border-radius: 10px; margin-bottom: 14px } .f { margin-bottom: 12px } .row { margin-top: 14px }</style>
