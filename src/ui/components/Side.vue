<script setup lang="ts">
import { computed, onScopeDispose, ref, watch } from 'vue'
import type { Scene } from '../../core/types'
import { api, on } from '../lib/api'
import { drop as popdown } from '../lib/menu'
import { gameMenu, sceneMenu } from '../lib/menus'
import { attempt, front, game, open, state, tab, toast, unread } from '../lib/store'
import { arrange, type Order } from '../lib/timeline'
import { fold, when } from '../lib/util'
import Cover from './Cover.vue'
import Icon from './Icon.vue'

const scenes = ref<Scene[]>([]), filter = ref(''), order = ref<Order>('manual'), error = ref(''), drag = ref(0), over = ref(0), busy = ref(false)
let off = () => {}
// Las partidas públicas ajenas no están en la lista propia; su nombre lo sabe la pestaña.
const title = computed(() => game.value?.title ?? state.tabs.find((t) => t.kind === 'game' && t.game === state.game)?.title ?? 'Partida')
const gm = computed(() => game.value?.role === 'director')
watch(() => state.game, async (id) => {
  off(); scenes.value = []; error.value = ''; filter.value = ''
  if (!id) return
  off = on(`scenes:${id}`, async () => { if (state.game === id) scenes.value = await api.localScenes(id) })
  order.value = (await api.pref(`order:${id}`)) ?? 'manual'
  scenes.value = await api.localScenes(id)
  try { const s = await api.scenes(id); if (state.game === id) scenes.value = s } catch (e: any) { if (!scenes.value.length) error.value = e.message }
}, { immediate: true })
onScopeDispose(() => off())
const setOrder = (o: Order) => { order.value = o; api.setPref(`order:${state.game}`, o) }
const chapters = computed(() => arrange(scenes.value.filter((s) => fold(s.title).includes(fold(filter.value))), order.value))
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
          <button class="ico" title="Enciclopedia" aria-label="Enciclopedia" @click="open({ kind: 'wiki', game: state.game, title: `Enciclopedia · ${title}` })"><Icon n="wiki" /></button>
          <button class="ico" title="Buscar en la partida" aria-label="Buscar en la partida" @click="open({ kind: 'search', game: state.game, title: `Buscar · ${title}` })"><Icon n="search" /></button>
          <span class="grow" />
          <button v-if="gm" class="ico" title="Nueva escena" aria-label="Nueva escena" @click="state.sceneForm = { game: state.game, id: 0 }"><Icon n="plus" /></button>
          <button class="ico" title="Más opciones" aria-label="Más opciones" @click="popdown($event, gameMenu({ id: state.game, title }))"><Icon n="more" /></button>
        </div>
        <div class="seg" role="group" aria-label="Orden de las escenas">
          <button v-for="[k, t, h] in ([['manual', 'Director', 'El orden que ha puesto el director'], ['story', 'Historia', 'Cronología dentro de la ficción'], ['activity', 'Reciente', 'Lo último escrito, arriba']] as const)" :key="k" :class="{ on: order === k }" :title="h" :aria-pressed="order === k" @click="setOrder(k)">{{ t }}</button>
        </div>
        <input v-if="scenes.length > 12" v-model="filter" class="field" style="margin-top: 8px" placeholder="Filtrar escenas" aria-label="Filtrar escenas" />
      </header>
      <div class="scroll">
        <p v-if="error" class="empty">{{ error }}</p>
        <p v-else-if="!scenes.length" class="empty">Aún no hay escenas que puedas ver.</p>
        <section v-for="(c, i) in chapters" :key="i">
          <h3 v-if="c.name" class="chap">{{ c.name }}</h3>
          <button v-for="s in c.scenes" :key="s.id" class="sc" :class="{ on: tab?.scene === s.id, open: state.tabs.some((t) => t.scene === s.id && front(t.id)), new: unread(s.id), over: over === s.id, drag: drag === s.id }" :style="{ '--c': s.meta.color }" :draggable="gm && order === 'manual'"
            :title="s.title" @click="go(s, $event)" @auxclick.middle="go(s, $event)" v-menu="() => sceneMenu(s)"
            @dragstart="drag = s.id" @dragend="drag = over = 0" @dragover.prevent="over = s.id" @drop.prevent="drop(s)">
            <span class="dot" /><span class="grow cut">{{ s.title }}</span>
            <span v-if="unread(s.id)" class="badge">{{ unread(s.id) }}</span>
            <small v-else>{{ order === 'story' && s.meta.date ? s.meta.date.slice(0, 14) : when(s.last) }}</small>
          </button>
        </section>
      </div>
    </template>
    <template v-else><header><h2>Tus partidas</h2></header><div class="scroll"><button v-for="g in state.games" :key="g.id" v-menu="() => gameMenu(g)" class="sc gl" :class="{ new: g.unread }" @click="open({ kind: 'game', game: g.id, title: g.title }, $event.ctrlKey)"><Cover :id="g.id" :image="g.image" :title="g.title" /><span class="grow cut">{{ g.title }}</span><span v-if="g.unread" class="badge">{{ g.unread }}</span></button><p v-if="!state.games.length" class="empty">Aún no participas en ninguna partida.</p></div></template>
  </aside>
</template>
<style scoped>.gl { gap: 12px } .gl .cover { width: 36px; height: 46px; border-radius: 7px; font-size: 13px }</style>
