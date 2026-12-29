<script setup lang="ts">
import { bgStyle, hasBg } from '../lib/sheet-bg'
import Icon from './Icon.vue'

/** Un grupo de la ficha, con su cabecera. Lo usan la ficha, la biblioteca y la vista previa de los modelos. */
withDefaults(defineProps<{ group: any; title?: boolean }>(), { title: true })
</script>
<template>
  <section class="shc" :class="{ bg: hasBg(group) }" :style="hasBg(group) ? bgStyle(group) : {}">
    <header v-if="title && group.titulo"><Icon :n="group.tipo === 'L' ? 'list' : group.tipo === 'F' ? 'cards' : 'sliders'" /><h3 class="grow">{{ group.titulo }}</h3><slot name="acts" /></header>
    <div class="in"><slot /></div>
  </section>
</template>
<style scoped>
.shc { border-radius: 12px; overflow: clip; background-color: color-mix(in srgb, var(--raise) 84%, transparent); box-shadow: 0 0 0 1px var(--line) }
header { display: flex; align-items: center; gap: 9px; min-height: 38px; padding: 4px 8px 4px 14px; background: light-dark(#6f5599, #46385f); color: #fff } h3 { font-size: 14px; font-weight: 600; overflow-wrap: anywhere } header svg { width: 16px; height: 16px; opacity: .85 }
header :deep(.btn), header :deep(.ico) { color: #ffffffd9; padding: 3px 8px } header :deep(.ico) { padding: 0; width: 28px; height: 28px } header :deep(:is(.btn, .ico):hover:not(:disabled)) { background: #ffffff26; color: #fff }
.in { padding: 10px 14px 12px }
</style>
