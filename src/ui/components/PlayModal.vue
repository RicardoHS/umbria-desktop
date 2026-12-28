<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import Icon from './Icon.vue'

/** Ventana sobre la vista. No se cierra al pulsar fuera: dentro se escribe y no debe perderse por un clic. */
defineProps<{ title: string; wide?: boolean }>()
const emit = defineEmits<{ close: [] }>()
const el = ref<HTMLElement>(), before = document.activeElement as HTMLElement | null
onMounted(() => (el.value!.querySelector<HTMLElement>('input:not([type=checkbox]):not([type=file]), textarea, select') ?? el.value!).focus())
onBeforeUnmount(() => before?.focus?.())
function tab(e: KeyboardEvent) {
  const f = [...el.value!.querySelectorAll<HTMLElement>('button, input, select, textarea, [contenteditable], a[href]')].filter((x) => !(x as HTMLButtonElement).disabled && x.offsetParent)
  const to = e.shiftKey ? f[0] : f.at(-1)
  if (document.activeElement === to) { e.preventDefault(); (e.shiftKey ? f.at(-1) : f[0])?.focus() }
}
</script>
<template>
  <Teleport to="body"><div class="veil" @keydown.esc.stop="emit('close')" @keydown.tab="tab">
    <section ref="el" class="modal" :class="{ wide }" role="dialog" aria-modal="true" :aria-label="title" tabindex="-1">
      <div class="row top"><h2 class="grow">{{ title }}</h2><button type="button" class="ico" title="Cerrar" aria-label="Cerrar" @click="emit('close')"><Icon n="x" /></button></div>
      <slot />
    </section>
  </div></Teleport>
</template>
<style scoped>.veil { padding-top: 7vh } .modal { max-height: 86vh; outline: none } .wide { width: min(1000px, 94vw) } .top { margin-bottom: 14px } .top h2 { margin: 0 }</style>
