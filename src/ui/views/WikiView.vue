<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import type { Hit } from '../../core/types'
import { KINDS, type Entry, type WikiKind } from '../../core/wiki'
import { related } from '../../core/wiki-links'
import Cover from '../components/Cover.vue'
import Face from '../components/Face.vue'
import Icon from '../components/Icon.vue'
import WikiLink from '../components/WikiLink.vue'
import { api } from '../lib/api'
import { popup, type Items } from '../lib/menu'
import { attempt, open, state, toast, type Tab } from '../lib/store'
import { look } from '../lib/look'
import { rankBy, when } from '../lib/util'
import { auto, book, dissociate, hideSuggestions, suggested } from '../lib/wiki'

/** Lo que se sabe de una partida: personajes, lugares, pistas… enlazado con los mensajes donde aparece. Vive en este equipo y no se envía a la web. */
const p = defineProps<{ tab: Tab; active: boolean; compact?: boolean }>()
const game = computed(() => p.tab.game!), q = ref(''), kind = ref<WikiKind | ''>(''), at = ref(p.tab.q ?? ''), hits = ref<Hit[]>([]), sure = ref('')
const library = computed(() => book(game.value, true))
const entries = computed(() => library.value?.entries ?? []), one = computed(() => entries.value.find((e) => e.id === at.value))
watch(() => p.tab.q, (v) => { if (v) { at.value = v; p.tab.q = undefined } }, { immediate: true })
const groups = computed(() => (Object.keys(KINDS) as WikiKind[]).filter(k => !kind.value || kind.value === k).map(k => {
  const list = entries.value.filter(e => e.kind === k).sort((a, b) => Number(!!a.solved) - Number(!!b.solved) || Number(suggested(a)) - Number(suggested(b)) || (b.mentions ?? 0) - (a.mentions ?? 0) || a.name.localeCompare(b.name, 'es'))
  return { k, t: KINDS[k], l: rankBy(list, q.value, e => e.name, e => e.aliases.join(' ') + ' ' + e.text, undefined, look.scene.approximate) }
}).filter(g => g.l.length))
const expand = () => open({ kind: 'wiki', game: game.value, title: 'Enciclopedia', q: at.value || undefined })
// Dónde aparece. Una mención del nombre y de un alias cuenta una sola vez.
watch(one, async (e, _, cleanup) => {
  hits.value = []; sure.value = ''
  if (!e) return
  let stale = false
  cleanup(() => { stale = true })
  const names = [...new Set([e.name, ...e.aliases])].slice(0, 6)
  const results = await Promise.all(names.map(name => api.search({ q: '"' + name.replaceAll('"', ' ') + '"', game: game.value, order: 'new', limit: 40 }).then(r => r.hits, () => [])))
  if (!stale) hits.value = [...new Map(results.flat().map(h => [h.id, h])).values()].sort((a, b) => b.ts - a.ts).slice(0, 40)
}, { immediate: true })
const linking = ref<Entry | null>(null), links = computed(() => one.value ? related(one.value, entries.value) : [])
const dismiss = async (e: Entry) => { await attempt(hideSuggestions(game.value, e.id)); at.value = '' }
// Al cancelar no se guarda una copia vacía ni se pierden sugerencias.
function edit(e: Entry) {
  state.entry = auto(e) ? {
    game: game.value, seed: e,
    onSaved: saved => {
      at.value = saved.id
      if (suggested(e) && saved.name !== e.name) attempt(hideSuggestions(game.value, e.id))
    },
  } : { game: game.value, id: e.id }
}
async function drop(e: Entry) { if (sure.value !== e.id) { sure.value = e.id; return } await attempt(api.dropEntry(e.id)); at.value = ''; toast('Entrada borrada.') }
const goto = (r: { scene: number; msg: number }, bg = false) => open({ kind: 'scene', scene: r.scene, game: game.value, title: 'Escena', message: r.msg }, bg)
const options = (e: Entry): Items => [{ t: 'Editar', i: 'edit', run: () => edit(e) }, { t: 'Asociar…', i: 'link', run: () => { linking.value = e } }, { t: 'Buscar en los mensajes', i: 'search', run: () => open({ kind: 'search', game: game.value, title: `Buscar · ${e.name}`, q: `"${e.name}"` }) }, !auto(e) && { t: 'Borrar…', i: 'trash', danger: true, run: () => { at.value = e.id; sure.value = e.id } }]
const marks = (s: string) => s.split(/(\x01[^\x02]*\x02)/).map((t) => ({ hit: t.startsWith('\x01'), t: t.replace(/[\x01\x02]/g, '') }))
</script>
<template>
  <div class="wiki" :class="{ one, compact }">
    <div class="ix"><div class="bar"><input v-model="q" class="field" placeholder="Buscar en la enciclopedia" aria-label="Buscar en la enciclopedia" /><button class="btn main" @click="state.entry = { game, kind: kind === 'pnj' || kind === 'pj' ? kind : undefined }"><Icon n="plus" />{{ kind === 'pnj' ? 'Nuevo PNJ' : 'Apuntar' }}</button><button v-if="compact" class="ico" title="Abrir enciclopedia en pestaña" aria-label="Abrir enciclopedia en pestaña" @click="expand"><Icon n="out" /></button></div>
      <div class="chips" style="padding: 10px 16px 0"><button class="chip" :class="{ on: !kind }" @click="kind = ''">Todo</button><button v-for="(t, k) in KINDS" :key="k" class="chip" :class="{ on: kind === k }" @click="kind = kind === k ? '' : k">{{ t }}<template v-if="k === 'pnj'"> · {{ entries.filter(e => e.kind === 'pnj').length }}</template></button></div>
      <div class="scroll" style="padding: 0 12px 20px">
        <p v-if="look.scene.autoWiki && (library?.hidden.length || entries.some(suggested))" class="hint auto-description">Las sugerencias se extraen de los mensajes guardados. Puedes editarlas u ocultarlas.
          <button v-if="library?.hidden.length" class="btn quiet" @click="attempt(hideSuggestions(game))">Recuperar ocultas ({{ library.hidden.length }})</button>
        </p>
        <section v-for="g in groups" :key="g.k"><h3 class="chap">{{ g.t }}</h3><div class="tiles"><button v-for="e in g.l" :key="e.id" class="tile" :class="{ on: at === e.id, solved: e.solved }" @click="at = e.id" @contextmenu="popup($event, options(e))"><Cover :image="e.image" :title="e.name" /><span><strong>{{ e.name }}</strong><small class="soft">{{ e.solved ? 'Resuelta' : e.text.slice(0, 70) || (suggested(e) ? (e.mentions ? 'Sugerencia · ' + e.mentions + ' mensajes' : 'PNJ de los mensajes') : auto(e) ? 'De la partida' : '') }}</small></span></button></div></section>
        <p v-if="!groups.length" class="empty"><template v-if="q || kind">Nada con ese filtro.</template><template v-else><h2>Una enciclopedia de tu partida</h2>Apunta lugares, pistas o personajes. Desde cualquier mensaje, con el botón derecho, queda enlazado a donde lo leíste.</template></p>
      </div></div>
    <article v-if="one" class="scroll en"><div class="hd"><button class="ico bk" title="Volver a la lista" aria-label="Volver a la lista" @click="at = ''"><Icon n="back" /></button><button :disabled="!one.image" @click="state.image = one.image!"><Cover :image="one.image" :title="one.name" /></button><div class="grow"><h1>{{ one.name }}</h1><p class="soft">{{ KINDS[one.kind] }}{{ one.aliases.length ? ` · ${one.aliases.join(', ')}` : '' }}{{ one.solved ? ' · Resuelta' : '' }}</p></div>
        <button v-if="compact" class="ico" title="Abrir en pestaña" aria-label="Abrir en pestaña" @click="expand"><Icon n="out" /></button><button class="btn" @click="edit(one)"><Icon n="edit" />Editar</button><button class="btn" title="Con otro nombre de lo mismo o con algo relacionado" @click="linking = one"><Icon n="link" />Asociar</button><button v-if="!auto(one)" class="btn quiet danger" @click="drop(one)">{{ sure === one.id ? 'Pulsa otra vez para borrar' : 'Borrar' }}</button></div>
      <div v-if="suggested(one)" class="row soft suggestion"><span class="grow">Sugerencia automática{{ one.mentions ? ' · ' + one.mentions + ' mensajes' : '' }}</span><button class="btn quiet" @click="dismiss(one)">Ocultar</button></div>
      <p v-if="one.text" class="prose tx">{{ one.text }}</p><p v-else-if="!suggested(one)" class="hint">Aún no has escrito nada aquí.</p>
      <template v-if="links.length"><h2>Relacionado con</h2><div class="rels"><span v-for="r in links" :key="r.id" class="rel"><button class="to" @click="at = r.id"><Cover :image="r.image" :title="r.name" /><span><strong>{{ r.name }}</strong><small class="soft">{{ KINDS[r.kind] }}</small></span></button><button class="ico" :title="`Quitar la relación con ${r.name}`" :aria-label="`Quitar la relación con ${r.name}`" @click="attempt(dissociate(one, r, entries))"><Icon n="x" /></button></span></div></template>
      <template v-if="one.refs.length"><h2>Lo que apuntaste</h2><button v-for="r in one.refs" :key="r.msg" class="rf" @click="goto(r, $event.ctrlKey)"><span class="prose small">{{ r.quote ? `«${r.quote}»` : 'Ir al mensaje' }}</span><small class="soft">{{ r.who }}</small></button></template>
      <template v-if="hits.length"><h2>Dónde aparece</h2><button v-for="h in hits" :key="h.id" class="rf hit" @click="goto({ scene: h.scene, msg: h.id }, $event.ctrlKey)"><Face :src="h.face" :name="h.author" /><span><small class="soft">{{ h.author }} en {{ h.sceneTitle }} · {{ when(h.ts) }}</small><span class="prose small"><template v-for="(m, i) in marks(h.snippet)" :key="i"><mark v-if="m.hit">{{ m.t }}</mark><template v-else>{{ m.t }}</template></template></span></span></button></template>
    </article>
    <WikiLink v-if="linking" :key="linking.id" :from="linking" :entries="entries" @close="linking = null" @done="at = $event; linking = null" />
  </div>
</template>
<style scoped>
.auto-description { margin: 12px 4px }
.bar .btn { flex: none } .bar .field { min-width: 0 }
.rels { display: flex; flex-wrap: wrap; gap: 8px }
.rel { display: flex; align-items: center; border: 1px solid var(--line); border-radius: 12px; padding: 4px; min-width: 0; max-width: 100% }
.rel .to { display: flex; gap: 10px; align-items: center; min-width: 0; padding-right: 6px; text-align: left }
.rel .to:hover strong { color: var(--accent) }
.rel .cover { width: 34px; height: 39px; border-radius: 8px; font-size: 13px; flex: none }
.rel .to span:last-child { min-width: 0 }
.rel strong, .rel small { display: block; overflow: hidden; text-overflow: ellipsis; white-space: nowrap }
.suggestion { margin-top: 12px; padding: 6px 12px; border-radius: 8px; background: var(--tint) }
.wiki { display: grid; grid-template: minmax(0, 1fr) / minmax(0, 1fr); flex: 1; min-height: 0 } .wiki.one { grid-template-columns: minmax(280px, 1fr) minmax(0, 1.7fr) } .ix { display: flex; flex-direction: column; min-height: 0; min-width: 0 } .one .ix { border-right: 1px solid var(--line) } .tiles { display: grid; grid-template-columns: repeat(auto-fill, minmax(220px, 1fr)); gap: 4px } .one .tiles { grid-template-columns: minmax(0, 1fr) }
.tile { display: flex; gap: 12px; align-items: center; padding: 8px; border-radius: 12px; min-width: 0 } .tile:hover { background: var(--hover) } .tile.on { background: var(--tint) } .tile .cover { width: 52px; height: 59px; border-radius: 10px; font-size: 17px } .tile span:last-child { min-width: 0 } .tile strong, .tile small { display: block; overflow: hidden; text-overflow: ellipsis; white-space: nowrap } .solved { opacity: .6 }
.en { padding: 26px 30px 50px } .hd { display: flex; gap: 18px; align-items: center; flex-wrap: wrap } .hd .cover { width: 116px; height: 132px; border-radius: 14px; font-size: 38px } .hd h1 { font: 700 26px/1.2 var(--read) } .bk { display: none } .tx { white-space: pre-wrap; margin: 20px 0 } h2 { font-size: 15px; margin: 26px 0 8px } .rf { display: block; width: 100%; padding: 10px 12px; margin: 0 -12px; border-radius: 10px } .rf:hover { background: var(--hover) } .rf .prose { display: block } .hit { display: flex; gap: 12px } .hit .face { width: 40px; height: 46px; border-radius: 9px; font-size: 13px } mark { border-radius: 3px; font-weight: 600 }
@container view (max-width: 760px) { .wiki.one { grid-template-columns: minmax(0, 1fr) } .one .ix { display: none } .bk { display: inline-grid } .en { padding: 18px } }
.wiki.compact.one, .compact .tiles { grid-template-columns: minmax(0, 1fr) }
.compact.one .ix { display: none }
.compact .bk { display: inline-grid }
.compact .bar { flex-wrap: wrap; padding: 8px }
.compact .bar input { flex: 1 0 100%; min-width: 0 }
.compact .bar button:last-child { margin-left: auto }
.compact .hd { gap: 8px; overflow-wrap: anywhere }
.compact .hd .cover { width: 52px; height: 62px; font-size: 17px }
.compact .hd h1 { font-size: 19px }
.compact .hd .grow { min-width: 90px }
.compact .hit { margin: 0; padding: 8px 0; overflow-wrap: anywhere }
</style>
