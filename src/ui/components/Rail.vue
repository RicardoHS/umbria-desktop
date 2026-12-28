<script setup lang="ts">
import { computed } from 'vue'
import { gameMenu, placeMenu } from '../lib/menus'
import { open, state, tab, type Kind } from '../lib/store'
import Cover from './Cover.vue'
import Icon from './Icon.vue'

const services: { k: Kind; t: string; i: string }[] = [
  { k: 'home', t: 'Inicio', i: 'home' }, { k: 'inbox', t: 'Mensajes', i: 'mail' }, { k: 'search', t: 'Buscar', i: 'search' },
  { k: 'forum', t: 'Foro', i: 'forum' }, { k: 'chat', t: 'Chat general', i: 'chat' }, { k: 'finder', t: 'Buscar partida', i: 'compass' }, { k: 'autorol', t: 'Autorol', i: 'book' }, { k: 'explore', t: 'Todo Umbría', i: 'grid' },
]
const groups = computed(() => [
  { t: 'Dirijo', l: state.games.filter((g) => g.role === 'director') },
  { t: 'Juego', l: state.games.filter((g) => g.role === 'jugador') },
  { t: 'VIP', l: state.games.filter((g) => g.role === 'vip') },
].filter((g) => g.l.length))
const isOn = (k: Kind) => tab.value?.kind === k && !tab.value.game
</script>
<template>
  <nav class="rail" aria-label="Servicios y partidas">
    <button v-for="s in services" :key="s.k" class="r" :class="{ on: isOn(s.k) }" :title="s.t" :aria-label="s.t" v-menu="() => placeMenu({ kind: s.k, title: s.t })" @click="open({ kind: s.k, title: s.t }, $event.ctrlKey)" @auxclick.middle="open({ kind: s.k, title: s.t }, true)">
      <Icon :n="s.i" /><span v-if="s.k === 'inbox' && state.pm" class="badge">{{ state.pm }}</span><span v-if="s.k === 'home' && state.turns" class="badge calm" :title="`${state.turns} escenas esperan tu respuesta`">{{ state.turns }}</span>
    </button>
    <template v-for="g in groups" :key="g.t">
      <hr /><span class="cap">{{ g.t }}</span>
      <button v-for="x in g.l" :key="x.id" class="r g" :class="{ on: state.game === x.id && !!tab?.game, paused: x.paused }" :title="x.title" :aria-label="`${x.title}${x.unread ? `, ${x.unread} sin leer` : ''}`" v-menu="() => gameMenu(x)" @click="open({ kind: 'game', game: x.id, title: x.title }, $event.ctrlKey)" @auxclick.middle="open({ kind: 'game', game: x.id, title: x.title }, true)">
        <Cover :id="x.id" :image="x.image" :title="x.title" />
        <span v-if="x.unread" class="badge">{{ x.unread > 99 ? '99+' : x.unread }}</span>
      </button>
    </template>
    <hr />
    <button class="r" title="Nueva partida" aria-label="Nueva partida" @click="state.newGame = true"><Icon n="plus" /></button>
    <span class="low" /><button class="r" title="Informar de un error" aria-label="Informar de un error" @click="state.report = true"><Icon n="bug" /></button>
    <button class="r" title="Área privada" aria-label="Área privada" :class="{ on: isOn('account') }" @click="open({ kind: 'account', title: 'Área privada' })"><Icon n="user" /></button>
    <button class="r" title="Ajustes" aria-label="Ajustes" :class="{ on: isOn('settings') }" @click="open({ kind: 'settings', title: 'Ajustes' })"><Icon n="gear" /></button>
    <button v-if="state.update?.current" class="version" :title="`Umbría Desktop ${state.update.current} · Actualizaciones`" :aria-label="`Versión ${state.update.current}, ver actualizaciones`" @click="open({ kind: 'settings', title: 'Ajustes', q: 'updates' })">v{{ state.update.current }}</button>
  </nav>
</template>
<style scoped>
.rail { padding-bottom: 0 }
.version { text-align: center; position: sticky; bottom: 0; flex: none; width: 100%; padding: 5px 1px 9px; font-size: 11px; font-variant-numeric: tabular-nums; background: var(--bg); color: var(--soft); overflow-wrap: anywhere; z-index: 1 }
.version:hover { color: var(--accent); text-decoration: underline }
</style>
