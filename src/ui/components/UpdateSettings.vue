<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { api, shell } from '../lib/api'
import { attempt, state } from '../lib/store'
import { when } from '../lib/util'

defineProps<{ version?: string }>()
const u = computed(() => state.update)
const mode = ref('auto'), manualInstall = computed(() => u.value?.manualInstall ?? window.desktop.platform === 'darwin')
onMounted(async () => { mode.value = await api.pref('updates') ?? 'auto' })
async function change(e: Event) {
  const value = (e.target as HTMLSelectElement).value
  if (await attempt(api.setPref('updates', value).then(() => true))) mode.value = value
}
const status = computed(() => {
  const s = u.value
  if (!s || s.state === 'off') return 'Esta copia no tiene un canal de actualizaciones activo.'
  if (s.state === 'idle') return s.at ? `Versión al día. Última comprobación ${when(s.at)}.` : 'Sin comprobar en esta sesión.'
  if (s.state === 'checking') return 'Buscando nuevas versiones…'
  if (s.state === 'available') return `Versión ${s.version} disponible.`
  if (s.state === 'downloading') return `Descargando ${s.version} · ${s.percent ?? 0} %`
  if (s.state === 'ready') return `La versión ${s.version} se instalará al salir de la aplicación.`
  return s.message
})
const action = (name: string) => attempt(shell('update', name))
</script>
<template>
  <section aria-label="Actualizaciones">
    <h2>Actualizaciones</h2>
    <div class="list">
      <label class="mode"><span>Al encontrar una nueva versión</span>
        <select class="field" :value="mode" @change="change">
          <option value="auto">{{ manualInstall ? 'Avisarme' : 'Descargar automáticamente' }}</option>
          <option v-if="!manualInstall || mode === 'ask'" value="ask">Avisarme antes de descargar</option>
          <option value="manual">Solo comprobar manualmente</option>
        </select>
      </label>
      <div class="mode">
        <span class="grow">Umbría Desktop {{ version || u?.current }}<br /><small class="hint" role="status">{{ status }}</small></span>
        <template v-if="u && u.state !== 'off'">
          <button v-if="u.state === 'available'" class="btn" @click="action('download')">{{ manualInstall ? 'Abrir descargas' : 'Descargar' }}</button>
          <button v-else-if="u.state === 'ready'" class="btn main" @click="action('install')">Reiniciar y actualizar</button>
          <button v-else class="btn" :disabled="u.state === 'checking' || u.state === 'downloading'" @click="action('check')">Comprobar ahora</button>
        </template>
      </div>
    </div>
    <p v-if="u && u.state !== 'off'" class="hint">
      <template v-if="mode === 'manual'">Solo se buscarán versiones al pulsar «Comprobar ahora».</template>
      <template v-else-if="manualInstall">Se comprueba al abrir la aplicación y cada seis horas. En Mac recibirás un aviso y la descarga se abrirá en el navegador.</template>
      <template v-else>Se comprueba al abrir la aplicación y cada seis horas. {{ mode === 'ask' ? 'Recibirás un aviso abajo a la derecha para decidir si descargas la actualización.' : 'Las versiones descargadas se instalan al salir. Puedes reiniciar antes desde el aviso.' }}</template>
    </p>
  </section>
</template>
<style scoped>
h2 { font-size: 15px; margin: 24px 0 8px } .mode { display: flex; align-items: center; flex-wrap: wrap; justify-content: space-between; gap: 10px } .mode select { max-width: 100% } .mode .grow { flex-basis: 210px } p { margin-top: 8px }
</style>
