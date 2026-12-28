<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import ConfigRequest from '../components/ConfigRequest.vue'
import Editor from '../components/Editor.vue'
import Icon from '../components/Icon.vue'
import Post from '../components/Post.vue'
import Prose from '../components/Prose.vue'
import WidthGrip from '../components/WidthGrip.vue'
import { api, shell } from '../lib/api'
import type { Items } from '../lib/menu'
import { copy } from '../lib/menus'
import { SITE } from '../lib/route'
import { text } from '../lib/sanitize'
import { attempt, beforeRefresh, openUrl, state, toast, useCached, type Tab } from '../lib/store'
import { debounce, when } from '../lib/util'

const box = ref('entrada'), at = ref(0), html = ref(''), writing = ref(false), subject = ref(''), to = ref<any[]>([]), find = ref(''), found = ref<any[]>([]), busy = ref(false)
const list = useCached(() => `/mensajeria/api/bandeja?carpeta=${box.value}&pagina=1`), conv = useCached(() => (at.value ? `/mensajeria/api/conversacion/${at.value}` : null), 0)
onMounted(list.load)
const pick = async (id: number) => { await keep(); at.value = id; writing.value = false; conv.data.value = null; html.value = (await api.pref(`pm:${id}`)) ?? ''; await conv.load(); if (conv.data.value?.no_leidos) api.readPm(id).then(() => list.load()).catch(() => {}) }
const compose = async () => { await keep(); at.value = 0; writing.value = true; html.value = (await api.pref('pm:0')) ?? '' }
const store = (k: number, v: string) => api.setPref(`pm:${k}`, v), later = debounce(store, 400)
beforeRefresh(later.flush)
const keep = async () => { later.cancel(); if (at.value || writing.value) await store(at.value, html.value) }
const p = defineProps<{ tab: Tab }>()
// Otras vistas piden escribir a alguien con `to=<id>&name=<nombre>`.
watch(() => p.tab.q, async (q) => {
  const s = new URLSearchParams(q ?? ''), id = Number(s.get('to'))
  if (!id) return
  p.tab.q = undefined
  await compose()
  to.value = [{ id, username: s.get('name') ?? '' }]
}, { immediate: true, flush: 'post' })
const look = debounce(async () => { found.value = find.value.trim().length < 3 ? [] : (await attempt(api.fresh(`/usuarios/buscar-usuarios/${encodeURIComponent(find.value.trim())}`))) ?? [] }, 250)
const others = (c: any) => c.participantes.filter((x: any) => x.id !== state.user?.id), names = (c: any) => others(c).map((x: any) => x.nombre).join(', ') || 'Tú'
const options = (c: any): Items => [
  { t: 'Abrir', i: 'next', run: () => pick(c.id) }, { t: 'Escribir otro mensaje a esta persona', i: 'edit', off: others(c).length !== 1, run: async () => { await compose(); to.value = others(c).map((x: any) => ({ id: x.id, username: x.nombre })) } },
  '-', { t: 'Copiar el asunto', i: 'copy', run: () => copy(c.asunto ?? '', 'Asunto copiado.') }, { t: 'Abrir en el navegador', i: 'out', run: () => shell('external', `${SITE}/mensajeria`) },
]
const canSend = computed(() => !!text(html.value) && !busy.value && (writing.value ? to.value.length && subject.value.trim() : true))
async function send() {
  if (!canSend.value) return
  busy.value = true
  const r = await attempt(writing.value ? api.sendPm(subject.value.trim(), to.value.map((u) => u.id), html.value) : api.replyPm(at.value, others(conv.data.value).map((x: any) => x.id), html.value, conv.data.value.mensajes.at(-1)?.id))
  busy.value = false
  if (!r) return
  later.cancel(); await store(at.value, ''); html.value = ''; toast('Mensaje enviado.')
  if (writing.value) { writing.value = false; to.value = []; subject.value = ''; box.value = 'enviados'; list.load() } else conv.data.value = await api.fresh(`/mensajeria/api/conversacion/${at.value}`)
}
</script>
<template>
  <div class="pm">
    <div class="col">
      <div class="bar"><select v-model="box" class="field grow" aria-label="Carpeta" @change="list.load()"><option value="entrada">Entrada</option><option value="enviados">Enviados</option><option value="archivados">Archivados</option><option value="papelera">Papelera</option></select><button class="ico" title="Nuevo mensaje" @click="compose"><Icon n="edit" /></button></div>
      <div class="scroll"><p v-if="list.error.value" class="empty">{{ list.error.value }}</p>
        <button v-for="c in list.data.value?.conversaciones ?? []" :key="c.id" v-menu="() => options(c)" class="cv" :class="{ on: at === c.id }" @click="pick(c.id)"><span class="row"><strong class="grow cut">{{ names(c) }}</strong><span v-if="c.no_leidos" class="badge">{{ c.no_leidos }}</span><small v-else class="soft">{{ when(c.fecha_actividad) }}</small></span><span class="cut">{{ c.asunto }}</span><span class="cut soft">{{ c.extracto }}</span></button>
        <p v-if="list.data.value && !list.data.value.conversaciones.length" class="empty">Esta carpeta está vacía.</p></div>
    </div>
    <div v-if="writing" class="thread"><div class="scroll"><div class="page"><h1>Nuevo mensaje</h1>
      <div style="display: grid; gap: 12px; margin-top: 14px">
        <label class="f">Para<div class="chips"><button v-for="u in to" :key="u.id" type="button" class="chip on" @click="to = to.filter((x) => x !== u)">{{ u.username }} ×</button><input v-model="find" class="field" style="flex: 1; min-width: 180px" placeholder="Nombre de usuario" @input="look" /></div></label>
        <div v-if="found.length" class="chips"><button v-for="u in found.slice(0, 8)" :key="u.id" class="chip" @click="to.some((x) => x.id === u.id) || to.push(u); find = ''; found = []">{{ u.username }}</button></div>
        <label class="f">Asunto<input v-model="subject" class="field" maxlength="150" spellcheck="true" /></label>
        <Editor v-model="html" compact label="Mensaje" @submit="send" @update:model-value="later(0, html)" /><div><button class="btn main" :disabled="!canSend" @click="send">Enviar</button></div>
      </div></div></div></div>
    <div v-else-if="at" class="thread">
      <div class="bar"><h1 class="cut grow">{{ conv.data.value?.asunto }}</h1><button class="btn quiet" @click="openUrl(`/mensajeria/?conversacion=${at}&_web=1`, 'Mensajería')">Más opciones</button></div>
      <div class="scroll"><p v-if="conv.error.value" class="empty">{{ conv.error.value }}</p><div class="msgs"><WidthGrip /><Post v-for="m in conv.data.value?.mensajes ?? []" :key="m.id" :src="m.autor.avatar" :name="m.autor.nombre" :at="m.fecha"><Prose :html="m.texto" /><ConfigRequest v-if="m.peticion" :message="m.id" :request="m.peticion" /><p v-if="m.adjuntos?.length" class="note">Tiene adjuntos. <a href="#" @click.prevent="openUrl(`/mensajeria/?conversacion=${at}&_web=1`, 'Mensajería')">Abrir en la web</a></p></Post></div></div>
      <div class="composer"><div class="in"><Editor v-model="html" compact placeholder="Responder…" @submit="send" @update:model-value="later(at, html)" /><div><button class="btn main" :disabled="!canSend" @click="send">Responder</button></div></div></div>
    </div>
    <div v-else class="empty"><h2>Mensajes privados</h2>Elige una conversación o escribe una nueva.</div>
  </div>
</template>
<style scoped>.pm { display: grid; grid-template-columns: 300px minmax(0, 1fr); flex: 1; min-height: 0 } .col { border-right: 1px solid var(--line); display: flex; flex-direction: column; min-height: 0 } .cv { display: grid; gap: 1px; padding: 10px 14px; width: 100%; border-bottom: 1px solid var(--line) } .cv:hover { background: var(--hover) } .cv.on { background: var(--tint) }</style>
