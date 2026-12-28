<script setup lang="ts">
import { computed, onMounted, onScopeDispose, ref } from 'vue'
import { on, shell } from '../lib/api'
import { mac } from '../lib/util'
import Icon from './Icon.vue'

defineProps<{ standalone?: boolean }>()
const state = ref({ maximized: false, fullscreen: false })
const restore = computed(() => state.value.maximized || state.value.fullscreen)
const label = computed(() => state.value.fullscreen ? 'Salir de pantalla completa' : restore.value ? 'Restaurar ventana' : 'Maximizar ventana')
onScopeDispose(on('windowState', s => { state.value = s }))
onMounted(async () => { if (!mac) state.value = await shell('window') ?? state.value })
</script>
<template>
  <div v-if="!mac" class="window-buttons" :class="{ standalone }" role="group" aria-label="Ventana">
    <button aria-label="Minimizar ventana" title="Minimizar ventana" @click="shell('window', 'minimize')"><Icon n="minimize" /></button>
    <button :aria-label="label" :title="label" @click="shell('window', 'toggle')"><Icon :n="restore ? 'restore' : 'maximize'" /></button>
    <button class="close" aria-label="Cerrar ventana" title="Cerrar ventana" @click="shell('window', 'close')"><Icon n="x" /></button>
  </div>
</template>
<style scoped>
.window-buttons { display: flex; flex: none; align-items: stretch; margin-left: 8px; height: 100%; padding-left: 8px; position: relative; -webkit-app-region: drag }
.window-buttons::before { content: ''; position: absolute; left: 0; top: 14px; bottom: 14px; border-left: 1px solid var(--line) }
.standalone { position: fixed; inset: 0 0 auto; justify-content: flex-end; height: 44px; margin: 0; z-index: 20 }
.standalone::before { display: none }
button { display: grid; place-items: center; width: 42px; color: var(--text); -webkit-app-region: no-drag }
button:hover { background: var(--hover) }
button:focus-visible { outline-offset: -3px }
.close:hover { color: white; background: #c42b37 }
button svg { width: 16px; height: 16px; stroke-width: 1.6 }
@media (max-width: 760px) { button { width: 32px } .window-buttons { margin-left: 2px; padding-left: 2px } }
</style>
