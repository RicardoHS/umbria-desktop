<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { shell } from '../lib/api'
import { attempt, state } from '../lib/store'
import Icon from './Icon.vue'

const u = computed(() => state.update)
const hidden = ref(''), retry = ref(false)
const id = computed(() => (u.value?.state === 'ready' ? 'ready:' : 'new:') + u.value?.version)
const visible = computed(() => u.value && hidden.value !== id.value && (
  ['available', 'downloading', 'ready'].includes(u.value.state) || (retry.value && u.value.state === 'error')
))
watch(() => u.value?.state, (value, previous) => {
  if (value === 'downloading' || value === 'ready') hidden.value = ''
  if (value === 'error' && (previous === 'downloading' || previous === 'ready')) {
    hidden.value = ''
    retry.value = true
  }
  if (value === 'idle' || value === 'ready') retry.value = false
})
const action = (name: string) => attempt(shell('update', name))
</script>
<template>
  <section v-if="u && visible" class="update-notice" aria-label="Actualización de Umbría">
    <div class="row">
      <Icon n="down" />
      <strong class="grow">{{ u.state === 'ready' ? 'Actualización lista' : u.state === 'downloading' ? 'Descargando actualización' : u.state === 'error' ? 'Error de actualización' : 'Nueva versión disponible' }}</strong>
      <button class="ico" aria-label="Ocultar aviso de actualización" title="Ocultar aviso" @click="hidden = id"><Icon n="x" /></button>
    </div>
    <p v-if="u.state === 'error'">{{ u.message }}</p>
    <p v-else>Umbría Desktop {{ u.version }}<template v-if="u.state === 'ready'"> se instalará al salir de la aplicación.</template></p>
    <div v-if="u.state === 'downloading'" class="row progress"><progress :value="u.percent ?? 0" max="100" aria-label="Descarga de la actualización" />{{ u.percent ?? 0 }} %</div>
    <div v-else class="row actions">
      <button class="btn quiet" @click="hidden = id">Más tarde</button>
      <button v-if="u.state === 'available'" class="btn main" @click="action('download')">{{ u.manualInstall ? 'Abrir descargas' : 'Descargar actualización' }}</button>
      <button v-else-if="u.state === 'ready'" class="btn main" @click="action('install')">Reiniciar y actualizar</button>
      <button v-else class="btn main" @click="action('check')">Reintentar</button>
    </div>
  </section>
</template>
<style scoped>
.update-notice { width: min(358px, 92vw); margin-left: auto; padding: 12px 15px 15px; background: var(--raise); color: var(--text); border: 1px solid var(--line); box-shadow: var(--shadow); border-radius: 12px; pointer-events: auto }
.update-notice .row > svg { color: var(--accent) } p { color: var(--soft); margin: 4px 0 12px; line-height: 1.5 }
.actions { justify-content: flex-end; flex-wrap: wrap }
.progress { font-variant-numeric: tabular-nums } progress { flex: 1; height: 7px; accent-color: var(--accent) }
</style>
