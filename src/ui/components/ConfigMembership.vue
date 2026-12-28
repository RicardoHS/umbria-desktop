<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { act, api } from '../lib/api'
import { page, prop } from '../lib/game'
import { state, toast } from '../lib/store'
import Editor from './Editor.vue'

/** Pedir plaza o pase, abandonar y dejar que te vuelvan a invitar. Vale para cualquier partida, participes o no. */
const p = defineProps<{ game: number; /** Página de la partida ya descargada, para no pedirla otra vez. */ html?: string }>()
const leave = ref<any>(null), join = ref<any>(null), ready = ref(false), error = ref(''), fail = ref(''), busy = ref(false)
const leaving = ref(false), reason = ref(''), never = ref(false), asking = ref<any>(null), text = ref('')
async function load(again = false) {
  error.value = ''
  try {
    const doc = page((!again && p.html) || (await api.html(`/partidas/${p.game}`, 0)))
    leave.value = prop<any>(doc, 'abandonar-partida', 'datos', null); join.value = prop<any>(doc, 'pedir-partida', 'datos', null); ready.value = true
  } catch (e: any) { error.value = e.message }
}
onMounted(() => load())
async function run(f: () => Promise<any>, done: string) {
  if (busy.value) return
  busy.value = true; fail.value = ''
  try { await f(); toast(done); return true } catch (e: any) { fail.value = e.message } finally { busy.value = false }
}
const go = async () => { if (await run(() => act('game.leave', p.game, reason.value, never.value), 'Has abandonado la partida.')) { leaving.value = false; await load(true); api.refreshNews().catch(() => {}) } }
const send = async () => { const b = asking.value; if (await run(() => act('game.apply', p.game, b.tipo, b.asunto, text.value), 'Petición enviada. Te avisarán cuando la dirección responda.')) { b.pendiente = true; asking.value = null } }
const allow = async (u?: any) => { if (await run(() => act('game.allowRecruit', p.game, u?.id), 'Ya te pueden volver a invitar.')) await load(true) }
</script>
<template>
  <p v-if="error" class="note" role="alert">{{ error }} <button class="btn quiet" @click="load(true)">Reintentar</button></p>
  <p v-else-if="!ready" class="empty" role="status">Cargando…</p>
  <template v-else>
    <div v-if="join?.botones?.length && !asking" class="row wrap"><template v-for="b in join.botones" :key="b.tipo"><button class="btn" :class="{ main: b.tipo === 'plaza' }" :disabled="b.pendiente || !!b.motivo" @click="asking = b; text = b.texto; fail = ''">{{ b.pendiente ? 'Petición enviada' : b.etiqueta }}</button><span v-if="b.motivo" class="hint">{{ b.motivo }}</span></template></div>
    <form v-if="asking" class="box" @submit.prevent="send"><h2>{{ asking.etiqueta }}</h2><p class="hint">Se envía como mensaje privado a {{ join.destinatarios.map((x: any) => x.username).join(', ') || 'la dirección' }}.</p>
      <div><Editor v-model="text" compact label="Mensaje para la dirección" @submit="send" /></div>
      <p v-if="fail" class="note" role="alert">{{ fail }}</p><div class="row"><button class="btn main" :disabled="busy">{{ busy ? 'Enviando…' : 'Enviar petición' }}</button><button type="button" class="btn quiet" @click="asking = null">Cancelar</button></div></form>
    <div v-if="leave?.marcado" class="note row"><span class="grow">Pediste que no te vuelvan a invitar a esta partida.</span><button class="btn" :disabled="busy" @click="allow()">Permitir que me inviten</button></div>
    <section v-if="leave?.marcados?.length" class="box"><h2>No quieren volver a esta partida</h2><div v-for="u in leave.marcados" :key="u.id" class="row"><span class="grow">{{ u.username }}</span><button class="btn quiet" :disabled="busy" @click="allow(u)">Permitir que se le invite</button></div></section>
    <template v-if="leave?.abandonar">
      <button v-if="!leaving" class="btn danger" @click="leaving = true; fail = ''">Abandonar partida…</button>
      <form v-else class="box" @submit.prevent="go"><h2>Abandonar «{{ leave.titulo || state.games.find((x) => x.id === game)?.title }}»</h2>
        <p>{{ leave.conserva ? 'Como has escrito en ella, seguirás en la lista de participantes con el estado «Abandono».' : 'Dejarás de figurar en la lista de participantes.' }}</p>
        <label class="f">Motivo (opcional)<textarea v-model="reason" class="field" :maxlength="leave.largo_motivo" spellcheck="true" lang="es" /><small>{{ !leave.avisa ? 'La partida no tiene dirección, así que no se avisará a nadie.' : reason.trim() ? 'La dirección recibirá un mensaje privado tuyo con este motivo.' : 'Si lo dejas en blanco, la web avisará a la dirección.' }}</small></label>
        <label class="c"><input v-model="never" type="checkbox" />No quiero que me vuelvan a invitar a esta partida</label>
        <p v-if="fail" class="note" role="alert">{{ fail }}</p>
        <div class="row"><button class="btn danger" :disabled="busy">{{ busy ? 'Un momento…' : 'Abandonar partida' }}</button><button type="button" class="btn quiet" @click="leaving = false">Seguir en ella</button></div></form>
    </template>
    <p v-if="fail && !leaving && !asking" class="note" role="alert">{{ fail }}</p>
    <p v-if="!leave?.abandonar && !leave?.marcado && !join?.botones?.length" class="hint">Ahora mismo no hay nada que puedas pedir ni cambiar en esta partida.</p>
  </template>
</template>
<style scoped>.box { display: grid; gap: 12px; border: 1px solid var(--line); border-radius: 10px; padding: 14px 16px; margin-top: 14px } h2 { font-size: 15px } .wrap { flex-wrap: wrap; margin-bottom: 14px }</style>
