<script setup lang="ts">
import { ref } from 'vue'
import { SITE } from '../lib/route'
import { shell } from '../lib/api'
import { state } from '../lib/store'
import PlayModal from './PlayModal.vue'

const emit = defineEmits<{ close: [] }>()
const page = SITE + '/usuarios/baja'
const reviewing = ref(false), loading = ref(true), failed = ref(false)
const drafts = state.drafts.length
// Este trámite nunca se guarda entre las pestañas restauradas. Solo Umbría recoge la confirmación final.
function failure(e: Event) {
  const err = e as Event & { isMainFrame: boolean; errorCode: number }
  if (err.isMainFrame && err.errorCode !== -3) { failed.value = true; loading.value = false }
}
</script>
<template>
  <PlayModal title="Baja de la cuenta" :wide="reviewing" @close="emit('close')">
    <template v-if="!reviewing">
      <p>Vas a consultar la baja de <strong>{{ state.user?.name }}</strong> en Comunidad Umbría. Si solo quieres salir de este equipo, puedes cerrar sesión desde Ajustes.</p>
      <p v-if="drafts" class="note">Tienes {{ drafts }} {{ drafts === 1 ? 'borrador guardado' : 'borradores guardados' }}. Guarda lo que quieras conservar antes de continuar.</p>
      <p class="hint">Comprueba qué ocurre con las partidas y los mensajes antes de confirmar la baja en el formulario de Umbría.</p>
      <div class="row end"><button class="btn quiet" @click="emit('close')">Cancelar</button>
        <button class="btn" @click="reviewing = true">Revisar la baja en Umbría</button>
      </div>
    </template>
    <template v-else>
      <p v-if="loading" role="status">Abriendo el formulario de Umbría…</p>
      <p v-if="failed" role="alert">No se ha podido abrir el formulario.</p>
      <webview v-else partition="persist:umbria" :src="page" @did-finish-load="loading = false" @did-fail-load="failure" />
      <div class="row end"><button v-if="failed" class="btn quiet" @click="shell('external', page)">Abrir en el navegador</button>
        <button class="btn" @click="emit('close')">Cerrar formulario</button>
      </div>
    </template>
  </PlayModal>
</template>
<style scoped>
webview { height: 60vh; margin-bottom: 12px; border: 1px solid var(--line); border-radius: 8px }
</style>
