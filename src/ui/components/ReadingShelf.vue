<script setup lang="ts">
import { computed, ref } from 'vue'
import type { Scene } from '../../core/types'
import { look } from '../lib/look'
import { keep, shelf, star, type Place } from '../lib/reading'
import { attempt, open } from '../lib/store'
import { when } from '../lib/util'
import Icon from './Icon.vue'
import Shut from './Shut.vue'

const props = defineProps<{ game: number; scenes: Scene[] }>()
const recent = computed(() => look.scene.history ? shelf.recent.filter(x => x.game === props.game) : [])
const stars = computed(() => look.scene.bookmarks ? shelf.stars.filter(x => x.game === props.game) : [])
const section = ref<'recent' | 'stars' | ''>('')
const toggle = (key: 'recent' | 'stars') => { section.value = section.value === key ? '' : key }
const rows = computed(() => section.value === 'stars' ? stars.value : recent.value)
const title = (row: Place) => props.scenes.find(s => s.id === row.scene)?.title ?? row.title
function go(row: Place) {
  open({ kind: 'scene', title: title(row), scene: row.scene, game: row.game, message: row.message, fraction: row.fraction })
}
const confirming = ref(false)
function clear() {
  if (!confirming.value) { confirming.value = true; return }
  confirming.value = false
  attempt(keep('recent', shelf.recent.filter(x => x.game !== props.game)))
}
</script>
<template>
  <div v-if="recent.length || stars.length" class="shelf">
    <div class="row heading">
      <button v-if="recent.length" class="btn quiet grow" @click="go(recent[0])"><Icon n="next" /><strong>Continuar</strong><span class="cut"><Shut :id="recent[0].scene" />{{ title(recent[0]) }}</span></button>
      <button v-if="recent.length" class="btn quiet" :aria-expanded="section === 'recent'" @click="toggle('recent')"><Icon n="clock" />Historial</button>
      <button v-if="stars.length" class="btn quiet" :aria-expanded="section === 'stars'" @click="toggle('stars')"><Icon n="star" />Marcadores · {{ stars.length }}</button>
    </div>
    <div v-if="section && rows.length" class="entries">
      <div v-for="r in rows" :key="r.message" class="row">
        <button class="row grow item" @click="go(r)"><span class="grow cut"><Shut :id="r.scene" />{{ title(r) }} · {{ r.author }}<small v-if="r.excerpt" class="soft cut excerpt">{{ r.excerpt }}</small></span><small>{{ when(r.at) }}</small></button>
        <button v-if="section === 'stars'" class="ico" aria-label="Quitar marcador personal" title="Quitar marcador personal" @click="attempt(star(r))"><Icon n="x" /></button>
      </div>
      <button v-if="section === 'recent'" class="btn quiet" @click="clear" @blur="confirming = false">{{ confirming ? 'Confirmar borrado' : 'Borrar historial de esta partida' }}</button>
    </div>
  </div>
</template>
<style scoped>
.shelf { margin: 12px 0; border: 1px solid var(--line); border-radius: 12px; padding: 6px }
.heading { flex-wrap: wrap }
.heading button:first-child { justify-content: flex-start }
.heading strong, button[aria-expanded=true] { color: var(--accent) }
.entries { max-height: 255px; overflow: auto; margin: 6px; border-top: 1px solid var(--line) }
.item { padding: 10px 6px; text-align: left; border-radius: 6px }
.excerpt { display: block; margin-top: 3px }
.item:hover { background: var(--hover) }
.grow { min-width: 0 }
</style>
