<script setup lang="ts">
import { computed, nextTick, onScopeDispose, reactive, ref, watch } from 'vue'
import { chat, on } from '../lib/api'
import { abs, clean } from '../lib/sanitize'
import type { Tab } from '../lib/store'
import { when } from '../lib/util'

const p = defineProps<{ tab: Tab; active: boolean }>()
const channels = reactive(new Map<string, any>()), list = reactive(new Map<string, any>()), at = ref(''), line = ref(''), error = ref(''), live = ref(false), box = ref<HTMLElement>()
let touched = false
const chan = (m: any) => (typeof m.channel === 'object' ? m.channel?._id : m.channel)
const msgs = computed(() => [...list.values()].filter((m) => chan(m) === at.value).sort((a, b) => Date.parse(a.timestamp) - Date.parse(b.timestamp)))
const add = (c: any) => { if (c?._id) { channels.set(c._id, c); if (!at.value || (!touched && c.name === 'Off-topic')) at.value = c._id } }
const pick = (id: string) => { touched = true; at.value = id; down() }
const down = async () => { await nextTick(); box.value?.scrollTo(0, box.value.scrollHeight) }
const off = on('chat', ({ e, p: d }) => {
  if (!d || !p.active) return
  if (e === 'reconnect') return void connect()
  if (e === 'createChannel') add(d.created); else if (e === 'joinChannel') add(d); else if (e === 'updateChannel') add(d.updated)
  else if (e === 'addMessages') { d.forEach((m: any) => list.set(m._id, m)); down() }
  else if (e === 'createMessage' && d.created) { if (d.created.type === 2) error.value = d.created.content; else { list.set(d.created._id, d.created); down() } }
})
async function connect() {
  error.value = ''; live.value = false; channels.clear(); list.clear(); at.value = ''
  try { await chat('open', p.tab.game ?? null); live.value = true } catch (e: any) { error.value = e.message }
}
// Solo hay una conexión de chat a la vez: la de la pestaña que se está viendo.
watch(() => p.active, (a) => { if (a) connect(); else { live.value = false; chat('leave').catch(() => {}) } }, { immediate: true })
onScopeDispose(() => { off(); if (p.active) chat('leave').catch(() => {}) })
async function send() { const t = line.value.trim(); if (!t || !at.value) return; try { await chat('send', { channel: at.value, content: t }); line.value = '' } catch (e: any) { error.value = e.message } }
</script>
<template>
  <div class="bar"><h1 class="cut">{{ tab.title }}</h1><div class="chips grow"><button v-for="[id, c] in channels" :key="id" class="chip" :class="{ on: at === id }" @click="pick(id)"># {{ c.name.replace(/^#+/, '') }}</button></div><span class="soft">{{ live ? 'Conectado' : error ? '' : 'Conectando…' }}</span></div>
  <p v-if="error" class="note" style="margin: 12px 16px 0" role="alert">{{ error }} <button class="btn quiet" @click="connect">Volver a conectar</button></p>
  <div ref="box" class="scroll"><div class="msgs" style="max-width: 900px"><div v-for="m in msgs" :key="m._id" class="row" style="align-items: flex-start; padding: 6px 0"><img v-if="m.speaker?.avatar" class="av s" :src="abs(m.speaker.avatar)" alt="" /><div class="grow"><strong>{{ m.speaker?.alias ?? m.speaker?.username }}</strong> <small class="soft">{{ when(m.timestamp) }}</small><div style="overflow-wrap: anywhere" v-html="clean(m.content)" /></div></div><p v-if="live && !msgs.length" class="empty">No hay mensajes en este canal.</p></div></div>
  <div class="composer"><form class="in" @submit.prevent="send"><input v-model="line" class="field" :disabled="!live" spellcheck="true" lang="es" placeholder="Escribe un mensaje, o /roll 1d20+3 para tirar" aria-label="Mensaje" /></form></div>
</template>
