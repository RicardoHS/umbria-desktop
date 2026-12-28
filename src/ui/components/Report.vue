<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { api, shell } from '../lib/api'
import { faults } from '../lib/faults'
import { copy } from '../lib/menus'
import { look, zoom } from '../lib/look'
import { split, state, tab, toast } from '../lib/store'

/** Informe de error. No se envía nada: se enseña entero, se puede recortar, y quien lo publica es el usuario desde su navegador. */
const title = ref(''), what = ref(''), about = ref<any>({}), stats = ref<any>(null), tech = ref(true)
onMounted(async () => { [about.value, stats.value] = await Promise.all([shell('about'), api.stats()]) })
const details = computed(() => [
  `Umbría Desktop ${about.value.version} · Electron ${about.value.electron} · ${about.value.system ?? about.value.platform}`,
  `Pantalla: ${about.value.screen ?? ''} · tamaño ${Math.round(zoom.now * 100)} %${look.zoom ? '' : ' (automático)'} · ventana ${innerWidth}×${innerHeight}${split.value ? ' · partida en dos' : ''}`,
  `Vista: ${tab.value?.kind ?? ''} · mensajes guardados: ${stats.value?.messages ?? '?'} · peticiones en la última hora: ${stats.value?.net?.hour ?? '?'} · ${state.offline ? 'sin conexión' : 'con conexión'}`,
  ...(faults.length ? ['', 'Últimos fallos:', ...faults.map((f) => `- ${f}`)] : []),
].join('\n'))
const body = computed(() => `${what.value.trim() || '(sin descripción)'}${tech.value ? `\n\n---\n\`\`\`\n${details.value}\n\`\`\`` : ''}`)
const close = () => { state.report = false }
async function publish() {
  // La dirección tiene un límite: si no cabe entero, se copia y se pega a mano.
  const url = `${about.value.issues}/new?title=${encodeURIComponent(title.value.trim())}&body=${encodeURIComponent(body.value)}`
  if (url.length > 7000) { await copy(body.value, 'Informe copiado: pégalo en la página que se ha abierto.'); shell('external', `${about.value.issues}/new?title=${encodeURIComponent(title.value.trim())}`) } else shell('external', url)
  toast('Se ha abierto en tu navegador. Allí puedes revisarlo y añadir capturas.'); close()
}
</script>
<template>
  <div class="veil" @mousedown.self="close" @keydown.esc="close"><div class="modal" role="dialog" aria-label="Informar de un error"><h2>Informar de un error</h2>
    <form @submit.prevent="publish">
      <label class="f">Qué ha pasado, en una línea<input v-model="title" class="field" required maxlength="120" autofocus placeholder="La escena se queda en blanco al volver" /></label>
      <label class="f">Cómo se repite<textarea v-model="what" class="field" rows="5" placeholder="Qué estabas haciendo, qué esperabas y qué salió" /></label>
      <label class="c"><input v-model="tech" type="checkbox" />Añadir estos datos técnicos</label>
      <pre v-if="tech">{{ details }}</pre>
      <p class="hint">No lleva tu nombre, tus mensajes ni los títulos de tus partidas. Se abre en GitHub, en tu navegador, y será público cuando lo publiques; hace falta una cuenta.</p>
      <div class="row"><button class="btn main" :disabled="!title.trim() || !about.issues">Abrir en GitHub</button><button type="button" class="btn" @click="copy(`${title}\n\n${body}`, 'Informe copiado.')">Copiar</button><button type="button" class="btn quiet" @click="close">Cancelar</button></div>
    </form></div></div>
</template>
<style scoped>pre { margin: 0; max-height: 170px; overflow: auto; padding: 10px 12px; border-radius: 8px; background: var(--hover); font-size: 12px; white-space: pre-wrap; overflow-wrap: anywhere }</style>
