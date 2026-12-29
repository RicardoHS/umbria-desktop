<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import type { Scene } from '../../core/types'
import Icon from '../components/Icon.vue'
import Prose from '../components/Prose.vue'
import ReadAsk from '../components/ReadAsk.vue'
import ReadCover from '../components/ReadCover.vue'
import ReadDebate from '../components/ReadDebate.vue'
import ReadLeave from '../components/ReadLeave.vue'
import { api, shell } from '../lib/api'
import { gamePage } from '../lib/read'
import { usePage } from '../lib/readload'
import { attempt, open, saveLayout, state, toast, type Tab } from '../lib/store'
import { webUrl } from '../lib/weburl'
import Shut from '../components/Shut.vue'

const p = defineProps<{ tab: Tab; active: boolean }>()
const path = computed(() => `/partidas/${p.tab.ref}`)
const { data: g, error, loading, load } = usePage(() => path.value, () => 600_000, gamePage)
const id = computed(() => g.value?.id || Number(p.tab.ref) || 0), mine = computed(() => state.games.some((x) => x.id === id.value) || !!g.value?.leave?.can)
const scenes = ref<Scene[] | null>(null), peeking = ref(false)
let shown = ''
watch([path, () => p.active], async () => {
  if (!p.active || shown === path.value) return
  shown = path.value; scenes.value = null
  await load()
  if (!g.value) shown = ''
  else if (g.value.title && g.value.title !== p.tab.title) { p.tab.title = g.value.title; saveLayout() }
}, { immediate: true })
async function peek() { peeking.value = true; scenes.value = (await attempt(api.scenes(id.value))) ?? null; peeking.value = false }
// La web solo enseña el estado nuevo al recargar, y la copia guardada aún tiene el anterior.
const left = () => { load(true); api.refreshNews().catch(() => {}) }
const copy = async () => { try { await navigator.clipboard.writeText(webUrl(p.tab)); toast('Enlace copiado.') } catch { toast(`No se ha podido copiar. El enlace es ${webUrl(p.tab)}`, true) } }
</script>
<template>
  <div class="scroll"><div class="page">
    <div v-if="error" class="empty"><h2>No se ha podido abrir la ficha</h2>{{ error }}<br /><button class="btn" @click="load()">Reintentar</button> <button class="btn" @click="shell('external', webUrl(tab))">Abrir en el navegador</button></div>
    <p v-else-if="!g" class="empty">Cargando…</p>
    <div v-else class="gi">
      <aside><ReadCover :src="g.image" /><section v-for="f in g.facts" :key="f.title"><h2>{{ f.title }}</h2><dl><template v-for="[k, v] in f.rows" :key="k"><dt>{{ k }}</dt><dd>{{ v }}</dd></template></dl></section></aside>
      <div class="grow">
        <span class="chip on">{{ g.state }}</span><h1>{{ g.title }}</h1>
        <div class="do">
          <button v-if="mine" class="btn main" @click="open({ kind: 'game', game: id, title: g.title })">Entrar en la partida</button>
          <ReadAsk v-if="g.ask" :ask="g.ask" @sent="load(true)" />
          <ReadLeave v-if="g.leave" :id="id" :title="g.title" :leave="g.leave" @done="left" />
          <button class="btn quiet" @click="copy"><Icon n="link" />Copiar enlace</button><button class="btn quiet" :disabled="loading" @click="load(true)">{{ loading ? 'Cargando…' : 'Actualizar' }}</button>
        </div>
        <section v-for="t in g.texts" :key="t.title" class="tx"><h2>{{ t.title }}</h2><Prose :html="t.html" /></section>
        <p v-if="!g.texts.length" class="soft">La dirección no ha escrito una presentación.</p>
        <section v-if="!mine" class="tx"><h2>Escenas abiertas al público</h2>
          <button v-if="!scenes" class="btn" :disabled="peeking" @click="peek"><Icon n="eye" />{{ peeking ? 'Mirando…' : 'Ver si hay alguna' }}</button>
          <div v-else-if="scenes.length" class="list"><button v-for="s in scenes" :key="s.id" @click="open({ kind: 'scene', scene: s.id, game: id, title: s.title })"><Icon n="book" /><span class="grow cut"><Shut :id="s.id" />{{ s.title }}</span></button></div>
          <p v-else class="soft">Para leer esta partida hay que participar en ella o tener un pase VIP.</p></section>
        <ReadDebate v-if="g.debate" :key="g.debate" kind="partidas" :id="g.debate" />
      </div>
    </div>
  </div></div>
</template>
<style scoped>
.gi { display: flex; gap: 34px; align-items: flex-start } aside { width: 220px; flex: none } aside .cover { width: 100%; aspect-ratio: 3/4; border-radius: 12px } h1 { font: 650 28px/1.2 var(--read); margin: 8px 0 14px } h2 { font-size: 13px; color: var(--soft); margin-bottom: 8px }
aside section { margin-top: 20px } dl { margin: 0; display: grid; gap: 1px } dt { color: var(--soft); font-size: 12px } dd { margin: 0 0 7px; font-weight: 500 } .do { display: flex; flex-wrap: wrap; gap: 8px; align-items: center } .tx { margin-top: 28px }
</style>
