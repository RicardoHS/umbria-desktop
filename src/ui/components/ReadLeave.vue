<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import type { Leave } from '../lib/read'
import { send, useDraft } from '../lib/readload'
import { toast } from '../lib/store'

const p = defineProps<{ id: number; title: string; leave: Leave }>(), emit = defineEmits<{ done: [] }>()
const asking = ref(false), busy = ref(false), d = useDraft(() => `read:leave:${p.id}`, () => ({ reason: '', never: false }))
onMounted(d.load)
const what = computed(() => (p.leave.keeps ? 'Como has escrito en ella, seguirás en la lista de participantes con el estado «Abandono».' : 'Dejarás de figurar en la lista de participantes.'))
const notice = computed(() => (!p.leave.warns ? 'La partida no tiene director, así que no se enviará ningún aviso.' : d.value.value.reason.trim() ? 'La dirección recibirá un mensaje privado tuyo con este motivo.' : 'Si lo dejas en blanco, la web avisará a la dirección por ti.'))
async function go() {
  busy.value = true
  const ok = await send('leave', p.id, d.value.value.reason.trim(), d.value.value.never)
  busy.value = false
  if (ok) { asking.value = false; await d.clear(); toast('Has abandonado la partida.'); emit('done') }
}
async function allow(user?: { id: number; username: string }) {
  busy.value = true
  const ok = await send('allow', p.id, user?.id ?? 0)
  busy.value = false
  if (ok) { toast(user ? `La dirección ya puede volver a añadir a ${user.username}.` : 'Ya te pueden volver a reclutar.'); emit('done') }
}
</script>
<template>
  <button v-if="leave.can" class="btn danger" @click="asking = true">Abandonar partida</button>
  <p v-if="leave.marked" class="note row"><span class="grow">Pediste que no te vuelvan a reclutar para esta partida.</span><button class="btn" :disabled="busy" @click="allow()">Permitir que me recluten</button></p>
  <div v-if="leave.others.length" class="note"><strong>No quieren volver a esta partida</strong><p v-for="u in leave.others" :key="u.id" class="row"><span class="grow">{{ u.username }}</span><button class="btn quiet" :disabled="busy" @click="allow(u)">Permitir</button></p></div>
  <div v-if="asking" class="veil" @mousedown.self="asking = false" @keydown.esc="asking = false"><div class="modal" role="dialog" aria-modal="true" aria-label="Abandonar partida"><h2>Abandonar partida</h2>
    <form @submit.prevent="go"><p>Vas a abandonar <strong>{{ title }}</strong>. {{ what }}</p>
      <label class="f">Motivo, si quieres darlo<textarea v-model="d.value.value.reason" class="field" rows="4" :maxlength="leave.max" spellcheck="true" @input="d.touch" /><small>{{ notice }}</small></label>
      <label class="c"><input v-model="d.value.value.never" type="checkbox" @change="d.touch" />No quiero que me vuelvan a reclutar para esta partida</label>
      <div class="row"><button class="btn danger" :disabled="busy">{{ busy ? 'Abandonando…' : 'Abandonar partida' }}</button><button type="button" class="btn quiet" @click="asking = false">Cancelar</button></div></form></div></div>
</template>
