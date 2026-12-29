<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import type { Hit } from '../../core/types'
import ServerSearch from '../components/ServerSearch.vue'
import Face from '../components/Face.vue'
import Icon from '../components/Icon.vue'
import { keep, shelf, type Filter } from '../lib/reading'
import { look } from '../lib/look'
import { api } from '../lib/api'
import { useIndexing } from '../lib/indexing'
import { copy, placeItems } from '../lib/menus'
import { SITE } from '../lib/route'
import { attempt, open, openAside, state, type Tab } from '../lib/store'
import { debounce, when } from '../lib/util'
import { lockText } from '../lib/closed'
import Shut from '../components/Shut.vue'

const p = defineProps<{ tab: Tab; active: boolean }>()
const web = ref<HTMLElement>()
function showWebSearch() {
  web.value?.focus({ preventScroll: true })
  web.value?.scrollIntoView({ block: 'start' })
}
const who = /^author:(.+)$/.exec(String(p.tab.ref ?? ''))?.[1] ?? ''
const q = ref(p.tab.q ?? ''), game = ref(p.tab.game ?? 0), scene = ref(p.tab.scene ?? 0), author = ref(who), from = ref(''), to = ref(''), order = ref<'rank' | 'new' | 'old'>('rank'), hits = ref<Hit[]>([]), ms = ref(0), authors = ref<string[]>([]), scenes = ref<{ id: number; title: string }[]>([]), input = ref<HTMLInputElement>(), done = ref(false), more = ref(false), total = ref(0)
const args = (offset = 0) => ({ q: q.value, approximate: look.scene.approximate, game: game.value || undefined, scene: scene.value || undefined, author: author.value || undefined, from: from.value ? Date.parse(from.value) : undefined, to: to.value ? Date.parse(to.value) + 86_399_999 : undefined, order: order.value, offset, limit: 60 })
// Con un personaje, una escena o una fecha elegidos no hace falta escribir nada: se listan todos sus mensajes.
const ready = computed(() => q.value.trim().length > 1 || !!author.value || !!scene.value || !!from.value || !!to.value)
let n = 0
const run = debounce(async () => {
  const k = n
  p.tab.q = q.value
  if (!ready.value) { hits.value = []; done.value = false; return }
  const r = await attempt(api.search(args()))
  if (k !== n || !r) return
  hits.value = r.hits; ms.value = r.ms; done.value = true; more.value = r.hits.length === 60
}, 60)
const pending = ref(false)
watch([q, game, scene, author, from, to, order, () => look.scene.approximate], () => {
  n++; pending.value = false; done.value = more.value = false; hits.value = []; run()
})
const lists = async (g: number) => {
  const [people, list] = await Promise.all([api.authors(g || undefined), g ? api.localScenes(g) : []])
  if (game.value === g) { authors.value = people; scenes.value = list }
}
watch(game, (g) => { author.value = ''; scene.value = 0; lists(g) }, { flush: 'sync' })
const naming = ref(false), name = ref('')
function saveFilter() {
  const title = name.value.trim()
  if (!title || !ready.value) return
  const row: Filter = { name: title, q: q.value, game: game.value, scene: scene.value, author: author.value, from: from.value, to: to.value, order: order.value }
  attempt(keep('filters', [row, ...shelf.filters.filter(f => f.name !== title)]))
  naming.value = false
}
function recall(f: Filter) {
  game.value = f.game
  scene.value = f.scene
  author.value = f.author
  q.value = f.q
  from.value = f.from
  to.value = f.to
  order.value = f.order
  naming.value = false
}
watch(() => p.active, (a) => { if (a && state.active === p.tab.id) setTimeout(() => input.value?.focus()) })
onMounted(async () => { lists(game.value); input.value?.focus(); total.value = (await api.stats())!.messages; if (ready.value) run() })
const next = async () => {
  if (pending.value) return
  pending.value = true
  const k = n
  const r = await attempt(api.search(args(hits.value.length)))
  if (k !== n) return
  pending.value = false
  if (r) { hits.value.push(...r.hits); more.value = r.hits.length === 60 }
}
const parts = (s: string) => s.split(/(\x01[^\x02]*\x02)/).map((t) => ({ hit: t.startsWith('\x01'), t: t.replace(/[\x01\x02]/g, '') }))
const place = (h: Hit) => ({ kind: 'scene' as const, scene: h.scene, game: h.game, title: h.sceneTitle, message: h.id })
const go = (h: Hit, e: MouseEvent) => (e.shiftKey ? openAside(place(h)) : open(place(h), e.ctrlKey || e.metaKey))
const { busy, failed, status, download } = useIndexing(() => game.value ? [game.value] : state.games.map((g) => g.id))
watch(busy, async (running) => {
  if (running) return
  total.value = (await api.stats())!.messages
  lists(game.value)
  if (ready.value) run()
})
</script>
<template>
  <div class="scroll"><div class="page">
    <div class="big"><Icon n="search" /><input ref="input" v-model="q" placeholder='Busca en los mensajes, o entre comillas para una frase: "la puerta roja"' aria-label="Buscar en los mensajes" /></div>
    <div class="row" style="margin: 12px 0; flex-wrap: wrap">
      <select v-model="game" class="field" aria-label="Partida" style="max-width: 220px"><option :value="0">Todas las partidas</option><option v-for="g in state.games" :key="g.id" :value="g.id">{{ g.title }}</option></select>
      <select v-if="scenes.length" v-model="scene" class="field" aria-label="Escena" style="max-width: 200px"><option :value="0">Todas las escenas</option><option v-for="s in scenes" :key="s.id" :value="s.id">{{ lockText(s.id) }}{{ s.title }}</option></select>
      <select v-model="author" class="field" aria-label="Personaje" style="max-width: 200px"><option value="">Cualquier personaje</option><option v-if="author && !authors.includes(author)">{{ author }}</option><option v-for="a in authors" :key="a">{{ a }}</option></select>
      <label class="c soft">Desde<input v-model="from" type="date" class="field" /></label><label class="c soft">hasta<input v-model="to" type="date" class="field" /></label>
      <select v-model="order" class="field" aria-label="Orden"><option value="rank">Lo más parecido primero</option><option value="new">Lo más nuevo primero</option><option value="old">Lo más antiguo primero</option></select>
      <button v-if="game && hits.length" type="button" class="btn quiet" @click="showWebSearch">Ir a la búsqueda web</button>
    </div>
    <div v-if="look.scene.savedSearches" class="row saved">
      <button v-if="!naming" class="btn quiet" :disabled="!ready" @click="name = q.trim().slice(0, 60) || author; naming = true"><Icon n="star" />Guardar búsqueda</button>
      <form v-else class="row" @submit.prevent="saveFilter" @keydown.esc="naming = false">
        <input v-model="name" class="field" placeholder="Nombre del filtro" aria-label="Nombre del filtro" maxlength="60" />
        <button class="btn" :disabled="!name.trim() || !ready">{{ shelf.filters.some(f => f.name === name.trim()) ? 'Reemplazar' : 'Guardar' }}</button>
        <button type="button" class="ico" aria-label="Cancelar" @click="naming = false"><Icon n="x" /></button>
      </form>
      <span v-for="f in shelf.filters" :key="f.name" class="chip"><button class="cut" @click="recall(f)">{{ f.name }}</button>
        <button class="ico" :aria-label="'Eliminar filtro ' + f.name" @click="attempt(keep('filters', shelf.filters.filter(x => x.name !== f.name)))"><Icon n="x" /></button>
      </span>
    </div>
    <p v-if="done && hits.length" class="hint" aria-live="polite">{{ hits.length }}{{ more ? ' o más' : '' }} {{ hits.length === 1 ? 'resultado' : 'resultados' }} en {{ ms < 1 ? 'menos de 1' : Math.round(ms) }} ms</p>
    <div v-if="hits.length" class="hits"><button v-for="h in hits" :key="h.id" v-menu="() => [...placeItems(place(h)), '-', { t: 'Copiar enlace al mensaje', i: 'link', run: () => copy(`${SITE}/partidas/mensaje/${h.id}`) }, { t: `Solo lo que dice ${h.author}`, i: 'user', run: () => { author = h.author } }]" @click="go(h, $event)" @auxclick.middle="open(place(h), true)">
      <Face :src="h.face" :name="h.author" /><span class="grow"><span class="row"><strong class="cut">{{ h.author }}</strong><small v-if="h.similar" class="chip">Similar</small><span class="soft cut grow"><Shut :id="h.scene" />{{ h.sceneTitle }}{{ game ? '' : ` · ${h.gameTitle}` }}</span><span class="soft">{{ when(h.ts) }}</span></span><span class="prose small"><template v-for="(x, i) in parts(h.snippet)" :key="i"><mark v-if="x.hit">{{ x.t }}</mark><template v-else>{{ x.t }}</template></template></span></span></button></div>
    <button v-if="more" class="btn" style="margin-top: 12px" @click="next" :disabled="pending">Ver más</button>
    <p v-if="status && (look.scene.indexProgress || failed.length)" role="status" class="hint">{{ status }} <button v-if="failed.length && !busy" class="btn quiet" @click="download(true)">Reintentar solo las fallidas</button></p>
    <div v-if="!hits.length" class="empty"><h2>{{ done ? 'Sin resultados en este equipo' : 'Buscador' }}</h2>{{ total }} mensajes guardados. Se busca solo en lo que ya se ha descargado.<br /><button class="btn" :disabled="busy || (!game && !state.games.length)" @click="download()">{{ busy ? 'Descargando…' : game ? 'Descargar esta partida entera' : 'Descargar todas mis partidas' }}</button></div>
    <div v-if="game" ref="web" tabindex="-1">
      <ServerSearch :game="game" :q="q" />
    </div>
  </div></div>
</template>
<style scoped>
.saved { flex-wrap: wrap; margin-bottom: 12px }
.saved .chip { max-width: 240px; padding: 0 0 0 10px }
.saved .chip button:hover { color: var(--accent) }
.big { display: flex; align-items: center; gap: 12px; padding: 0 16px; border: 1px solid var(--line); border-radius: 12px; background: var(--raise) } .big:focus-within { border-color: var(--accent); box-shadow: 0 0 0 3px var(--tint) } .big input { flex: 1; min-width: 0; border: 0; background: none; outline: none; padding: 13px 0; font-size: 17px } .big svg { color: var(--soft) }
.hits { margin-top: 10px; display: grid; grid-template-columns: minmax(0, 1fr); gap: 2px } .hits > button { display: flex; gap: 14px; padding: 12px; margin: 0 -12px; border-radius: 12px; align-items: flex-start; min-width: 0 } .hits > button:hover { background: var(--hover) } .hits .face { width: 52px; height: 59px; border-radius: 10px; font-size: 17px } .hits .prose { display: block; margin-top: 2px } mark { border-radius: 3px; font-weight: 600 } .grow { min-width: 0 }
</style>
