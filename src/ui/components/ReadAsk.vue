<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import type { Ask } from '../lib/read'
import { send, useDraft } from '../lib/readload'
import { text } from '../lib/sanitize'
import { toast } from '../lib/store'
import Editor from './Editor.vue'
import Icon from './Icon.vue'

/** Pedir plaza o pase VIP: es un mensaje privado a la dirección, que la persona puede cambiar antes de enviarlo. */
const p = defineProps<{ ask: Ask }>(), emit = defineEmits<{ sent: [] }>()
const list = ref(p.ask.options.map((o) => ({ ...o }))), at = ref(''), busy = ref(false), o = computed(() => list.value.find((x) => x.type === at.value))
watch(() => p.ask, (a) => { list.value = a.options.map((x) => ({ ...x })) })
const d = useDraft(() => `read:ask:${p.ask.id}`, () => ({ type: '', subject: '', html: '' }))
onMounted(d.load)
function start(type: string) {
  at.value = type
  if (d.value.value.type !== type) d.value.value = { type, subject: o.value!.subject, html: o.value!.html }
}
async function go() {
  if (busy.value || !o.value || !text(d.value.value.html) || !d.value.value.subject.trim()) return
  busy.value = true
  const ok = await send('ask', p.ask.id, at.value, d.value.value.subject.trim(), d.value.value.html)
  busy.value = false
  if (!ok) return
  // Quien ya ha pedido plaza no necesita además un pase para mirar.
  o.value.pending = true; if (at.value === 'plaza') list.value = [o.value]
  at.value = ''; await d.clear(); toast('Petición enviada. Te avisaremos cuando la dirección responda.'); emit('sent')
}
</script>
<template>
  <div class="row" style="flex-wrap: wrap"><button v-for="x in list" :key="x.type" class="btn" :class="{ main: x.type === 'plaza' && !x.pending && !x.reason }" :disabled="x.pending || !!x.reason" @click="start(x.type)"><Icon v-if="x.pending || x.type === 'vip'" :n="x.pending ? 'check' : 'eye'" />{{ x.pending ? (x.type === 'vip' ? 'Pase VIP pedido' : 'Plaza pedida') : x.label }}</button></div>
  <p v-for="x in list.filter((y) => y.reason)" :key="`r${x.type}`" class="hint">{{ x.reason }}</p>
  <div v-if="o" class="veil" @mousedown.self="at = ''" @keydown.esc="at = ''"><div class="modal" role="dialog" aria-modal="true" :aria-label="o.label"><h2>{{ o.label }}</h2>
    <form @submit.prevent="go"><p class="soft">Se envía como mensaje privado a {{ ask.to.join(', ') || 'la dirección' }}.</p>
      <label class="f">Asunto<input v-model="d.value.value.subject" class="field" maxlength="200" required spellcheck="true" @input="d.touch" /></label>
      <div><Editor v-model="d.value.value.html" compact label="Mensaje" @submit="go" @update:model-value="d.touch()" /><p class="hint">Preséntate y cuenta qué personaje te gustaría llevar.</p></div>
      <div class="row"><button class="btn main" :disabled="busy || !text(d.value.value.html) || !d.value.value.subject.trim()">{{ busy ? 'Enviando…' : 'Enviar petición' }}</button><button type="button" class="btn quiet" @click="at = ''">Cerrar</button></div></form></div></div>
</template>
