<script setup lang="ts">
import { computed, onScopeDispose, ref, watch } from 'vue'
import type { Scene } from '../../core/types'
import { api, on } from '../lib/api'
import { drop as popdown } from '../lib/menu'
import { gameMenu, sceneMenu, wikiItems } from '../lib/menus'
import { canBeside, showEntry } from '../lib/wiki'
import { attempt, front, game, open, state, tab, toast, unread } from '../lib/store'
import { arrange, byStatus, type Order } from '../lib/timeline'
import { useIndexing } from '../lib/indexing'
import { shelf } from '../lib/reading'
import { look } from '../lib/look'
import { rankBy, when } from '../lib/util'
import Cover from './Cover.vue'
import Icon from './Icon.vue'

const scenes = ref<Scene[]>([]), filter = ref(''), order = ref<Order>('manual'), error = ref(''), drag = ref(0), over = ref(0), busy = ref(false)
const { status, progress, failed, busy: indexing, download } = useIndexing(() => [state.game])
const onlyFavorites = ref(false)
const favorite = (id: number) => look.scene.favorites && shelf.favorites.includes(id)
const pinned = (id: number) => look.scene.favorites && shelf.pinned.includes(id)
const folded = ref<string[]>([])
function toggle(key: string) {
  folded.value = folded.value.includes(key) ? folded.value.filter(k => k !== key) : [...folded.value, key]
  api.setPref(`foldedScenes:${state.game}`, folded.value)
}
let off = () => {}
// Las partidas públicas ajenas no están en la lista propia; su nombre lo sabe la pestaña.
const title = computed(() => game.value?.title ?? state.tabs.find((t) => t.kind === 'game' && t.game === state.game)?.title ?? 'Partida')
const gm = computed(() => game.value?.role === 'director')
watch(() => state.game, async (id) => {
  off(); onlyFavorites.value = false; scenes.value = []; folded.value = []; error.value = ''; filter.value = ''
  if (!id) return
  const refresh = async () => { const list = await api.localScenes(id); if (state.game === id) scenes.value = list }
  off = on(`scenes:${id}`, refresh)
  const [sort, hidden] = await Promise.all([api.pref(`order:${id}`), api.pref(`foldedScenes:${id}`), refresh()])
  if (state.game !== id) return
  order.value = sort ?? 'manual'
  folded.value = Array.isArray(hidden) ? hidden : []
  try { const s = await api.scenes(id); if (state.game === id) scenes.value = s } catch (e: any) { if (state.game === id && !scenes.value.length) error.value = e.message }
}, { immediate: true })
onScopeDispose(() => off())
const setOrder = (o: Order) => { order.value = o; api.setPref(`order:${state.game}`, o) }
const groups = computed(() => {
  const q = filter.value.trim()
  const source = onlyFavorites.value && look.scene.favorites ? scenes.value.filter(s => favorite(s.id)) : scenes.value
  const items = q ? rankBy(source, q, s => s.title, s => s.meta.chapter ?? '', s => unread(s.id) ? 8 : 0, look.scene.approximate) : source
  const rest = items.filter(s => !pinned(s.id))
  const list = [{ key: 'pinned', label: 'Fijadas', scenes: items.filter(s => pinned(s.id)) },
    ...look.scene.groupScenes ? byStatus(rest) : [{ key: '', label: '', scenes: rest }]]
  return list.filter(g => g.scenes.length).map(g => ({
    ...g, folded: !q && folded.value.includes(g.key),
    chapters: q ? [{ name: '', scenes: g.scenes }] : arrange(g.scenes, order.value),
    news: g.scenes.reduce((n, s) => n + unread(s.id), 0),
  }))
})
const go = (s: Scene, e?: MouseEvent) => open({ kind: 'scene', scene: s.id, game: s.game, title: s.title }, !!e && (e.ctrlKey || e.metaKey || e.button === 1))

async function drop(target: Scene) {
  const id = drag.value
  drag.value = over.value = 0
  if (!id || id === target.id || busy.value) return
  // Se coloca justo antes de la escena sobre la que se suelta.
  const list = scenes.value.filter((s) => s.id !== id), i = list.findIndex((s) => s.id === target.id)
  busy.value = true
  await attempt(api.moveScene(state.game, id, list[i - 1]?.id ?? 0).then(() => toast('Orden guardado para toda la partida.')))
  busy.value = false
}
</script>
<template>
  <aside class="side" aria-label="Partida">
    <template v-if="game || state.game">
      <header>
        <button v-menu="() => gameMenu({ id: state.game, title })" class="gh" @click="open({ kind: 'game', game: state.game, title })"><Cover :id="state.game" :image="game?.image" :title="title" /><h2>{{ title }}<small v-if="game">{{ game.paused ? 'En pausa' : gm ? 'La diriges tú' : game.role === 'vip' ? 'La sigues como VIP' : 'Juegas en ella' }}</small></h2></button>
        <div class="row" style="margin: 10px 0 8px; gap: 2px">
          <button class="ico" title="Chat de la partida" aria-label="Chat de la partida" @click="open({ kind: 'chat', game: state.game, title: `Chat · ${title}` })"><Icon n="chat" /></button>
          <button class="ico" title="Tableros" aria-label="Tableros" @click="open({ kind: 'game', game: state.game, title, q: 'boards' })"><Icon n="map" /></button>
          <button v-menu="() => wikiItems(state.game)" class="ico" :title="canBeside(state.game) ? 'Enciclopedia, al lado de la escena' : 'Enciclopedia'" aria-label="Enciclopedia" @click="showEntry(state.game, undefined, $event.ctrlKey || $event.metaKey ? 'tab' : 'auto')" @auxclick.middle="showEntry(state.game, undefined, 'tab', true)"><Icon n="wiki" /></button>
          <button class="ico" title="Buscar en la partida" aria-label="Buscar en la partida" @click="open({ kind: 'search', game: state.game, title: `Buscar · ${title}` })"><Icon n="search" /></button>
          <span class="grow" />
          <button v-if="gm" class="ico" title="Nueva escena" aria-label="Nueva escena" @click="state.sceneForm = { game: state.game, id: 0 }"><Icon n="plus" /></button>
          <button class="ico" title="Más opciones" aria-label="Más opciones" @click="popdown($event, gameMenu({ id: state.game, title }))"><Icon n="more" /></button>
        </div>
        <div class="seg" role="group" aria-label="Orden de las escenas">
          <button v-for="[k, t, h] in ([['manual', 'Director', 'El orden que ha puesto el director'], ['story', 'Historia', 'Cronología dentro de la ficción'], ['activity', 'Reciente', 'Lo último escrito, arriba']] as const)" :key="k" :class="{ on: order === k }" :title="h" :aria-pressed="order === k" @click="setOrder(k)">{{ t }}</button>
        </div>
        <input v-if="scenes.length > 5 || filter" v-model="filter" class="field" style="margin-top: 8px" placeholder="Filtrar escenas" aria-label="Filtrar escenas" />
        <div v-if="look.scene.favorites || (look.scene.indexProgress && progress.total)" class="row extras">
          <button v-if="look.scene.favorites" class="ico" title="Solo favoritas · Añádelas en el menú de cada escena" aria-label="Solo favoritas" :aria-pressed="onlyFavorites" :class="{ on: onlyFavorites }" @click="onlyFavorites = !onlyFavorites"><Icon n="star" /></button>
          <div v-if="look.scene.indexProgress && progress.total" class="grow row" :title="status">
            <progress :value="progress.done" :max="progress.total" :aria-label="status" />
            <small>{{ progress.done }}/{{ progress.total }}</small>
            <button v-if="failed.length && !indexing" class="ico" aria-label="Reintentar descarga" title="Reintentar descarga" @click="download(true)"><Icon n="down" /></button>
          </div>
        </div>
      </header>
      <div class="scroll">
        <p v-if="error" class="empty">{{ error }}</p>
        <p v-else-if="!scenes.length" class="empty">Aún no hay escenas que puedas ver.</p>
        <p v-else-if="!groups.length" class="empty">Ninguna escena coincide.</p>
        <section v-for="group in groups" :key="group.key">
          <button v-if="group.key" class="group" :disabled="!!filter.trim()" :aria-expanded="!group.folded"
            :title="group.key === 'unknown' ? 'El estado se comprueba al abrir o descargar las escenas.' : undefined" @click="toggle(group.key)">
            <Icon n="next" /><span class="grow">{{ group.label }}</span><span v-if="group.news && group.folded" class="badge">{{ group.news }}</span>{{ group.scenes.length }}
          </button>
          <div v-if="!group.folded"><div v-for="(c, i) in group.chapters" :key="i">
          <h3 v-if="c.name" class="chap">{{ c.name }}</h3>
          <button v-for="s in c.scenes" :key="s.id" class="sc" :class="{ on: tab?.scene === s.id, open: state.tabs.some((t) => t.scene === s.id && front(t.id)), new: unread(s.id), over: over === s.id, drag: drag === s.id }" :style="{ '--c': s.meta.color }" :draggable="gm && !pinned(s.id) && !onlyFavorites && order === 'manual' && !filter.trim()"
            :title="s.title + (s.finished === undefined ? ' · Estado sin confirmar' : s.finished ? ' · Cerrada' : ' · Abierta')" @click="go(s, $event)" @auxclick.middle="go(s, $event)" v-menu="() => sceneMenu(s)"
            @dragstart="drag = s.id" @dragend="drag = over = 0" @dragover.prevent="over = s.id" @drop.prevent="!pinned(s.id) && drop(s)">
            <span v-if="s.finished" role="img" aria-label="Escena cerrada" class="closed"><Icon n="lock" /></span><small v-else-if="s.finished === undefined" aria-label="Estado sin confirmar">?</small><span v-else class="dot" /><Icon v-if="favorite(s.id)" class="fav" n="star" /><span class="grow cut">{{ s.title }}</span>
            <span v-if="unread(s.id)" class="badge">{{ unread(s.id) }}</span>
            <small v-else>{{ order === 'story' && s.meta.date ? s.meta.date.slice(0, 14) : when(s.last) }}</small>
          </button>
          </div></div>
        </section>
      </div>
    </template>
    <template v-else><header><h2>Tus partidas</h2></header><div class="scroll"><button v-for="g in state.games" :key="g.id" v-menu="() => gameMenu(g)" class="sc gl" :class="{ new: g.unread }" @click="open({ kind: 'game', game: g.id, title: g.title }, $event.ctrlKey)"><Cover :id="g.id" :image="g.image" :title="g.title" /><span class="grow cut">{{ g.title }}</span><span v-if="g.unread" class="badge">{{ g.unread }}</span></button><p v-if="!state.games.length" class="empty">Aún no participas en ninguna partida.</p></div></template>
  </aside>
</template>
<style scoped>
.extras { margin-top: 5px; font-variant-numeric: tabular-nums; color: var(--soft) }
.extras progress { flex: 1; width: 0; height: 6px; accent-color: var(--accent) }
.fav, .extras .on svg { color: var(--accent); fill: currentColor; width: 15px }
.group { display: flex; align-items: center; gap: 7px; color: var(--text); font-weight: 600; width: 100%; padding: 8px; border-radius: 7px; font-size: 13px; margin-top: 5px }
.group:hover:enabled { background: var(--hover) }
.group:disabled { opacity: 1 }
.group svg { width: 14px; height: 14px; color: var(--soft) }
.group[aria-expanded="true"] svg { transform: rotate(90deg) }
.closed { color: var(--soft); display: inline-flex; flex: none } .closed svg { width: 14px; height: 14px } .gl { gap: 12px } .gl .cover { width: 36px; height: 46px; border-radius: 7px; font-size: 13px }</style>
