<script setup lang="ts">
import { computed, onScopeDispose, reactive, ref, shallowRef, watch } from 'vue'
import type { EntryMessages } from '../../core/db'
import type { Hit } from '../../core/types'
import type { Entry } from '../../core/wiki'
import { api, on } from '../lib/api'
import { look } from '../lib/look'
import { shelf, star } from '../lib/reading'
import { attempt, open } from '../lib/store'
import { debounce, when } from '../lib/util'
import { folds, setFold } from '../lib/wiki'
import Face from './Face.vue'
import Icon from './Icon.vue'
import { lockText } from '../lib/closed'
import Shut from './Shut.vue'

/** Una sección de mensajes de la entrada: los que ha escrito o los que la nombran. Se busca en lo guardado en este equipo. */
const p = defineProps<{ entry: Entry; mode: 'by' | 'about'; title: string }>()
const STEP = 20, person = computed(() => p.entry.kind === 'pj' || p.entry.kind === 'pnj')
const f = reactive({ q: '', scene: 0, author: '', starred: false, order: 'new' as 'new' | 'old' }), limit = ref(STEP)
const data = shallowRef<EntryMessages | null>(null), folded = computed(() => folds[p.mode])
const stars = computed(() => new Set(shelf.stars.map((x) => x.message)))
const filtered = computed(() => !!(f.q.trim() || f.scene || f.author || f.starred))
let turn = 0
async function load() {
  const n = ++turn, e = p.entry
  const r = await api.entryMessages({
    game: e.game, mode: p.mode, names: [e.name, ...e.aliases], char: e.char, person: person.value, q: f.q, scene: f.scene || undefined, author: f.author || undefined,
    ids: f.starred ? [...stars.value] : undefined, order: f.order, limit: limit.value,
  }).catch(() => null)
  if (n === turn && r) data.value = r
}
const typed = debounce(load, 180), later = debounce(load, 1200)
watch(() => [p.entry.id, p.entry.char, p.entry.name, ...p.entry.aliases].join('|'), load, { immediate: true })
watch(() => f.q, () => { limit.value = STEP; typed() })
watch(() => [f.scene, f.author, f.starred, f.order], () => { limit.value = STEP; load() })
watch(limit, (n) => { if (n > STEP) load() })
watch(stars, () => { if (f.starred) load() })
onScopeDispose(on(`chronology:${p.entry.game}`, later)); onScopeDispose(() => { typed.cancel(); later.cancel(); turn++ })
const clear = () => Object.assign(f, { q: '', scene: 0, author: '', starred: false })
const go = (h: Hit, e: MouseEvent) => open({ kind: 'scene', scene: h.scene, game: h.game, title: h.sceneTitle || 'Escena', message: h.id }, e.ctrlKey || e.metaKey || e.button === 1)
const plain = (s: string) => s.replace(/[\x01\x02]/g, '')
const mark = (h: Hit) => attempt(star({ scene: h.scene, game: h.game, title: h.sceneTitle, message: h.id, author: h.author, at: Date.now(), excerpt: plain(h.snippet).slice(0, 115) }))
const parts = (s: string) => s.split(/(\x01[^\x02]*\x02)/).map((t) => ({ hit: t.startsWith('\x01'), t: plain(t) }))
</script>
<template>
  <section v-if="data && (data.total || filtered)" class="ms" :aria-label="title">
    <header><button class="t" :aria-expanded="!folded" @click="setFold(mode, !folded)"><Icon :n="folded ? 'next' : 'fold'" /><span class="cut">{{ title }}</span><em>{{ data.total.toLocaleString('es') }}</em></button>
      <div v-if="!folded" class="tools2">
        <label class="find"><Icon n="search" /><input v-model="f.q" type="search" :placeholder="mode === 'by' ? 'Buscar en lo que dice' : 'Buscar en estos mensajes'" :aria-label="`Buscar en ${title}`" /></label>
        <select v-if="data.scenes.length > 1 || f.scene" v-model="f.scene" class="field" aria-label="Escena"><option :value="0">Todas las escenas</option><option v-for="s in data.scenes" :key="s.id" :value="s.id">{{ lockText(s.id) }}{{ s.title || 'Escena' }} ({{ s.n }})</option></select>
        <select v-if="mode === 'about' && (data.authors.length > 1 || f.author)" v-model="f.author" class="field" aria-label="Quién lo dice"><option value="">Cualquiera</option><option v-for="a in data.authors" :key="a">{{ a }}</option></select>
        <button v-if="look.scene.bookmarks" class="ico" :class="{ on: f.starred }" title="Solo los que tienen estrella" aria-label="Solo los que tienen estrella" :aria-pressed="f.starred" @click="f.starred = !f.starred"><Icon n="star" /></button>
        <button class="btn quiet ord" :title="f.order === 'new' ? 'Primero los más recientes. Pulsa para invertir el orden.' : 'Primero los más antiguos. Pulsa para invertir el orden.'" @click="f.order = f.order === 'new' ? 'old' : 'new'"><Icon n="sort" :class="{ up: f.order === 'old' }" />{{ f.order === 'new' ? 'Recientes' : 'Antiguos' }}</button>
      </div>
    </header>
    <template v-if="!folded">
      <article v-for="h in data.hits" :key="h.id" class="m" :class="{ st: stars.has(h.id) }">
        <button class="to" @click="go(h, $event)" @auxclick.middle="go(h, $event)"><Face v-if="mode === 'about'" :src="h.face" :name="h.author" /><span class="tx"><small class="soft"><strong v-if="mode === 'about'">{{ h.author }}</strong><span class="cut"><Shut :id="h.scene" />{{ h.sceneTitle || 'Escena' }}</span><time>{{ when(h.ts) }}</time></small>
          <span class="prose small"><template v-for="(x, i) in parts(h.snippet)" :key="i"><mark v-if="x.hit">{{ x.t }}</mark><template v-else>{{ x.t }}</template></template></span></span></button>
        <button v-if="look.scene.bookmarks" class="ico star" :class="{ on: stars.has(h.id) }" :aria-pressed="stars.has(h.id)" :title="stars.has(h.id) ? 'Quitar la estrella' : 'Poner una estrella'" :aria-label="stars.has(h.id) ? 'Quitar la estrella' : 'Poner una estrella'" @click="mark(h)"><Icon n="star" /></button>
      </article>
      <p v-if="!data.hits.length" class="none soft">Nada con estos filtros. <button class="btn quiet" @click="clear">Quitar filtros</button></p>
      <button v-if="data.total > data.hits.length && data.hits.length < 500" class="btn quiet more" @click="limit = limit === STEP ? 60 : limit + 60">Ver más ({{ (data.total - data.hits.length).toLocaleString('es') }})</button>
    </template>
  </section>
</template>
<style scoped>
.ms { margin-top: 18px; border-top: 1px solid var(--line) }
header { position: sticky; top: 0; z-index: 2; background: var(--main); padding: 8px 0 6px; display: grid; gap: 6px }
.t { display: flex; align-items: center; gap: 8px; min-height: 32px; font-size: 15px; font-weight: 600; width: 100%; min-width: 0 } .t svg { width: 15px; height: 15px; color: var(--soft) } .t:hover { color: var(--accent) }
.t em { font: 600 11.5px/18px var(--ui); padding: 0 7px; border-radius: 9px; background: var(--tint); color: var(--accent); font-variant-numeric: tabular-nums }
.tools2 { display: flex; flex-wrap: wrap; gap: 6px; align-items: center } .tools2 .field { padding: 5px 8px; font-size: 13px; max-width: 210px; min-width: 0; flex: 1 1 110px }
.find { display: flex; align-items: center; gap: 6px; flex: 1 1 150px; min-width: 0; padding: 0 10px; border: 1px solid var(--line); border-radius: 7px; background: var(--raise) } .find:focus-within { border-color: var(--accent) } .find svg { width: 15px; height: 15px; color: var(--faint) } .find input { flex: 1; min-width: 0; border: 0; background: none; outline: none; padding: 5px 0; font-size: 13px }
.ord { padding: 5px 9px; font-size: 13px } .ord svg { width: 14px; height: 14px } .up { transform: scaleY(-1) }
.m { display: flex; align-items: flex-start; border-radius: 10px; margin: 0 -10px } .m:hover { background: var(--hover) } .m { position: relative } .m + .m::before { content: ''; position: absolute; inset: 0 10px auto; height: 1px; background: var(--line) }
.to { display: flex; gap: 12px; flex: 1; min-width: 0; padding: 11px 4px 11px 10px } .to .face { width: 36px; height: 41px; border-radius: 8px; font-size: 12px } .tx { min-width: 0; flex: 1 }
.tx small { display: flex; gap: 8px; font-size: 12px; margin-bottom: 3px } .tx small strong { color: var(--text); font-weight: 600; white-space: nowrap } .tx time { white-space: nowrap; margin-left: auto }
.prose { display: -webkit-box; -webkit-line-clamp: 4; -webkit-box-orient: vertical; overflow: hidden; line-height: 1.5 } mark { border-radius: 3px; font-weight: 600 }
.star { margin: 7px 6px 0 0; opacity: 0; flex: none } .m:hover .star, .star:focus-visible, .star.on { opacity: 1 } .on.star, .tools2 .ico.on { background: none; color: light-dark(#a66a00, #f0c35e) } .star.on :deep(path), .tools2 .ico.on :deep(path) { fill: currentColor } .st { background: light-dark(#fbf3df66, #3a311c44) }
.none { padding: 12px 0 } .more { margin: 6px auto; display: flex }
</style>
