<script setup lang="ts">
import { reactive, ref } from 'vue'
import { shell } from '../lib/api'
import PlayModal from './PlayModal.vue'

const emit = defineEmits<{ close: [user?: string] }>()
const form = reactive({ user: '', email: '', terms: false, rules: false })
const busy = ref(false), error = ref(''), done = ref('')
async function send() {
  if (busy.value || done.value) return
  busy.value = true; error.value = ''
  try { done.value = await shell('register', form) }
  catch (e: any) { error.value = e.message }
  finally { busy.value = false }
}
</script>
<template>
  <PlayModal title="Crear una cuenta en Comunidad Umbría" @close="!busy && emit('close', done)">
    <template v-if="done">
      <p role="status">Cuenta creada. Revisa tu correo para obtener la contraseña inicial.</p>
      <button class="btn main" @click="emit('close', done)">Volver al inicio de sesión</button>
    </template>
    <form v-else @submit.prevent="send">
      <label class="f">Usuario<input v-model.trim="form.user" required autocomplete="username" class="field" placeholder="Sin espacios" /></label>
      <label class="f">Correo electrónico<input v-model.trim="form.email" type="email" required autocomplete="email" class="field" /></label>
      <p class="hint">Umbría enviará la contraseña inicial a este correo.</p>
      <label class="c"><input v-model="form.terms" type="checkbox" required /><span>Acepto las <a href="#" @click.prevent="shell('external', 'https://www.comunidadumbria.com/umbria/legal')">condiciones del servicio</a>.</span></label>
      <label class="c"><input v-model="form.rules" type="checkbox" required /><span>Entiendo y acepto las <a href="#" @click.prevent="shell('external', 'https://www.comunidadumbria.com/umbria/normas')">normas de comportamiento</a>.</span></label>
      <p v-if="error" class="note" role="alert">{{ error }}</p>
      <div class="row end"><button type="button" class="btn quiet" :disabled="busy" @click="emit('close')">Cancelar</button>
        <button class="btn main" :disabled="busy || !form.terms || !form.rules || !form.user || !form.email">{{ busy ? 'Enviando…' : 'Confirmar alta' }}</button>
      </div>
    </form>
  </PlayModal>
</template>
<style scoped>
form { display: grid; gap: 12px }
</style>
