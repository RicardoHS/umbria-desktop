<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { act } from '../lib/api'
import { doc, type Page } from '../lib/read'
import { useDraft } from '../lib/readload'
import { toast } from '../lib/store'
import Prose from './Prose.vue'

defineProps<{ page: Extract<Page, { kind: 'contact' }> }>()
const d = useDraft(() => 'read:contact', () => ({ email: '', asunto: '', texto: '', antispam: '' })), busy = ref(false), error = ref(''), done = ref(false)
onMounted(d.load)
async function save() {
  busy.value = true; error.value = ''
  try {
    const r = await act('read.contact', d.value.value), back = typeof r === 'string' ? doc(r) : null
    // La web contesta con una página: si vuelve a traer el formulario, no lo ha aceptado.
    if (back?.querySelector('form [name="antispam"]')) throw new Error(back.querySelector('.errorlist, .alert, .text-danger')?.textContent?.trim() || 'La web no ha aceptado el mensaje. Revisa la dirección de correo y la respuesta a la pregunta.')
    await d.clear(); done.value = true; toast('Mensaje enviado.')
  } catch (e: any) { error.value = e.message } finally { busy.value = false }
}
</script>
<template>
  <div class="in"><h1>Contacto</h1><Prose :html="page.html" class="body" />
    <p v-if="done" class="note" role="status">La administración ha recibido tu mensaje. <button class="btn quiet" @click="done = false">Escribir otro</button></p>
    <form v-else class="card" @submit.prevent="save" @input="d.touch">
      <label class="f">Tu correo<input v-model="d.value.value.email" class="field" type="email" required autocomplete="email" /></label>
      <label class="f">Asunto<input v-model="d.value.value.asunto" class="field" required maxlength="250" spellcheck="true" /></label>
      <label class="f">Mensaje<textarea v-model="d.value.value.texto" class="field" rows="8" required spellcheck="true" /></label>
      <label class="f">{{ page.question.replace(/^Pregunta anti-spam: /, '') }}<input v-model="d.value.value.antispam" class="field" required maxlength="30" /><small>La web lo pregunta para evitar correo basura.</small></label>
      <p v-if="error" class="bad" role="alert">{{ error }}</p><div><button class="btn main" :disabled="busy">{{ busy ? 'Enviando…' : 'Enviar' }}</button></div>
    </form>
  </div>
</template>
<style scoped>.in { max-width: 640px; margin: 0 auto } h1 { font-size: 22px; margin-bottom: 10px } .card { margin-top: 20px; gap: 14px } .body { font-size: 15.5px } .bad { color: var(--bad) }</style>
