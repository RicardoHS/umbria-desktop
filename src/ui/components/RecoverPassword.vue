<script setup lang="ts">
import { ref } from 'vue'
import PlayModal from './PlayModal.vue'
import { shell } from '../lib/api'

/** Pide el correo para elegir una contraseña nueva. La nueva se escribe en la página que abre ese correo. */
const p = defineProps<{ who?: string }>()
defineEmits<{ close: [] }>()
const who = ref(p.who ?? ''), busy = ref(false), error = ref(''), done = ref('')
async function go() {
  if (busy.value || !who.value.trim()) return
  busy.value = true; error.value = ''
  try { done.value = await shell('recover', who.value.trim()) } catch (e: any) { error.value = e.message } finally { busy.value = false }
}
</script>
<template>
  <PlayModal title="Recuperar la contraseña" @close="$emit('close')">
    <template v-if="done"><p role="status">{{ done }}</p><p class="hint">El enlace del correo abre la web para elegir la contraseña nueva. Después, vuelve aquí y entra con ella.</p>
      <div class="row end"><button class="btn quiet" @click="done = ''">Pedirlo otra vez</button><button class="btn main" @click="$emit('close')">Entendido</button></div></template>
    <form v-else @submit.prevent="go">
      <label class="f">Usuario o correo<input v-model="who" class="field" required maxlength="250" autocomplete="username" spellcheck="false" /></label>
      <p class="hint">Comunidad Umbría te enviará un enlace para elegir una contraseña nueva.</p>
      <p v-if="error" class="note" role="alert">{{ error }}</p>
      <div class="row end"><button type="button" class="btn quiet" @click="$emit('close')">Cancelar</button><button class="btn main" :disabled="busy || !who.trim()">{{ busy ? 'Enviando…' : 'Enviar el enlace' }}</button></div>
    </form>
  </PlayModal>
</template>
<style scoped>form { display: grid; gap: 12px } .end { justify-content: flex-end; margin-top: 12px }</style>
