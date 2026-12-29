<script setup lang="ts">
import { hint } from '../lib/look'
import { computed, nextTick, onScopeDispose, ref, shallowRef, watch } from 'vue'
import type { Hit, Msg } from '../../core/types'
import { api, shell } from '../lib/api'
import { popup } from '../lib/menu'
import { gameMenu, sceneMenu, wikiItems } from '../lib/menus'
import { attempt, open, openAside, openUrl, refreshApp, reopen, saveLayout, state, tab, toast, unread, unsplit, split, type Tab } from '../lib/store'
import { look, stepZoom } from '../lib/look'
import { debounce, rankBy, mod, when } from '../lib/util'
import { WEB } from '../lib/web'
import Cover from './Cover.vue'
import Face from './Face.vue'
import Icon from './Icon.vue'
import Prose from './Prose.vue'
import Shut from './Shut.vue'

/** Siempre a la vista. Salta a partidas y escenas, busca dentro de los mensajes guardados y enseña el texto antes de abrirlo. Todo sale de la copia local: escribir aquí no pide nada a la web. */
type Place = Omit<Tab, 'id'>
interface Item { t: string; s?: string; i: string; k?: string; w?: number; place?: Place; hit?: Hit; run?: () => void }
const q = ref(''), sel = ref(0), input = ref<HTMLInputElement>(), list = ref<HTMLElement>(), box = ref<HTMLElement>(), scenes = shallowRef<Item[]>([]), hits = shallowRef<Hit[]>([]), here = ref(false), more = ref(false)
const only = computed(() => q.value.startsWith('>')), text = computed(() => (only.value ? q.value.slice(1) : q.value).trim())
const scope = computed(() => state.games.find((g) => g.id === state.game))

const go = (kind: any, title: string, x = {}) => () => open({ kind, title, ...x })
const actions = computed<Item[]>(() => [
  ...(tab.value?.kind === 'scene' ? [{ t: 'Buscar en esta escena', i: 'search', k: hint('find'), run: () => { dispatchEvent(new Event('find')) } }, { t: 'Escribir en esta escena', i: 'edit', k: hint('compose'), run: () => { dispatchEvent(new Event('compose')) } }] : []),
  ...(state.game ? [
    { t: 'Descargar la partida para buscar en ella', i: 'down', run: () => { attempt(api.indexGame(state.game)); toast('Descargando en segundo plano…') } },
    { t: 'Chat de la partida', i: 'chat', run: go('chat', 'Chat', { game: state.game }) }, ...(wikiItems(state.game, 'Enciclopedia de la partida') as Item[]),
    { t: 'Configurar la partida', i: 'gear', run: go('config', 'Configurar partida', { game: state.game }) }, { t: 'Anexos y música', i: 'image', run: go('annex', 'Anexos', { game: state.game }) }, { t: 'Barajas de la partida', i: 'cards', run: go('decks', 'Barajas', { game: state.game }) },
    { t: 'Exportar la partida a EPUB o PDF', i: 'down', run: go('export', 'Exportar', { game: state.game }) },
  ] : []),
  { t: 'Inicio', i: 'home', run: go('home', 'Inicio') }, { t: 'Mensajes privados', i: 'mail', run: go('inbox', 'Mensajes') }, { t: 'Foro', i: 'forum', run: go('forum', 'Foro') },
  { t: 'Buscar partida para jugar', i: 'compass', run: go('finder', 'Buscar partida') }, { t: 'Nueva partida', i: 'plus', run: () => { state.newGame = true } },
  { t: 'Refrescar la aplicación', i: 'clock', k: 'F5 · ' + hint('refresh'), run: refreshApp },
  { t: 'Comprobar novedades ahora', i: 'clock', run: () => { attempt(api.refreshNews().then(() => toast('Todo al día.'))) } }, { t: 'Reabrir la última pestaña cerrada', i: 'back', k: hint('reopen'), run: reopen },
  { t: split.value ? 'Juntar los dos lados' : 'Partir la ventana en dos', i: 'split', k: hint('split'), run: () => (split.value ? unsplit() : tab.value && openAside({ kind: 'home', title: 'Inicio' })) },
  { t: 'Agrandar la aplicación', i: 'plus', k: `${mod} +`, run: () => stepZoom(1) }, { t: 'Reducir la aplicación', i: 'text', k: `${mod} −`, run: () => stepZoom(-1) },
  { t: 'Mostrar u ocultar escenas', i: 'side', k: hint('side'), run: () => { state.side = !state.side; saveLayout() } }, { t: 'Mostrar u ocultar fichas', i: 'panel', k: hint('panel'), run: () => { state.panel = !state.panel; saveLayout() } },
  { t: 'Área privada', i: 'user', run: go('account', 'Área privada') }, { t: 'Bloquear la aplicación', i: 'lock', run: async () => { if ((await shell('vault')).mode === 'pass') shell('lock'); else { toast('Antes tienes que poner una contraseña.'); open({ kind: 'settings', title: 'Ajustes' }) } } }, { t: 'Buscar una versión nueva', i: 'down', run: () => { shell('update', 'check'); open({ kind: 'settings', title: 'Ajustes' }) } },
  { t: 'Tema claro', i: 'eye', run: () => shell('theme', 'light') }, { t: 'Tema oscuro', i: 'eye', run: () => shell('theme', 'dark') }, { t: 'Informar de un error', i: 'bug', run: () => { state.report = true } }, { t: 'Ajustes', i: 'gear', run: go('settings', 'Ajustes') },
  ...WEB.flatMap((g) => g.l).map((x) => ({ t: x.t, s: x.d, i: 'grid', run: () => { openUrl(x.u, x.t) } })),
])
const games = computed<Item[]>(() => state.games.map((g) => ({ t: g.title, s: 'Partida', i: 'book', w: 40, place: { kind: 'game', game: g.id, title: g.title } })))
const rank = (l: Item[]) => rankBy(l, text.value, x => x.t, x => x.s ?? '', x =>
  (x.w ? 10 : 0) + (x.place?.game && x.place.game === state.game ? 6 : 0) +
  (x.place?.scene && state.tabs.some(t => t.scene === x.place!.scene) ? 4 : 0), look.scene.approximate)
const places = computed(() => [...games.value, ...scenes.value].filter(x => !here.value || !state.game || x.place?.game === state.game))
const recent = computed<Item[]>(() => [...state.tabs].filter((t) => t.id !== state.active).sort((a, b) => (b.at ?? 0) - (a.at ?? 0)).slice(0, 5).map((t) => ({ t: t.title, s: 'Abierta', i: 'back', place: t })))
const groups = computed(() => {
  const g: { t: string; l: Item[] }[] = []
  if (!text.value) {
    if (!only.value) g.push({ t: 'Con mensajes nuevos', l: scenes.value.filter((s) => s.w).slice(0, 6) }, { t: 'Pestañas abiertas', l: recent.value }, { t: 'Partidas', l: games.value.slice(0, 8) })
    g.push({ t: 'Acciones', l: actions.value.slice(0, only.value ? 60 : 8) })
  } else {
    if (!only.value) g.push({ t: 'Ir a', l: rank(places.value).slice(0, 7) }, { t: 'En los mensajes', l: hits.value.map((h) => ({ t: h.author, s: h.sceneTitle, i: 'quote', hit: h, place: { kind: 'scene', scene: h.scene, game: h.game, title: h.sceneTitle, message: h.id } })) })
    g.push({ t: 'Acciones', l: rank(actions.value).slice(0, only.value ? 40 : 5) })
  }
  return g.filter((x) => x.l.length)
})
const flat = computed(() => groups.value.flatMap((g) => g.l)), at = computed(() => flat.value[sel.value])
let turn = 0
const find = debounce(async () => { const n = turn, r = only.value || text.value.length < 2 ? null : await api.search({ q: text.value, approximate: look.scene.approximate, game: here.value ? state.game || undefined : undefined, limit: 30 }).catch(() => null); if (n === turn) { hits.value = r?.hits.slice(0, 29) ?? []; more.value = (r?.hits.length ?? 0) > 29 } }, 70)
watch([q, here, () => state.game, () => look.scene.approximate], () => {
  turn++; sel.value = 0; hits.value = []; more.value = false; view.value = null
  if (state.palette) find()
})
watch(() => state.palette, async (v) => {
  if (!v) { turn++; find.cancel(); input.value?.blur(); return }
  find()
  await nextTick(); input.value?.focus(); input.value?.select()
  scenes.value = (await api.allScenes()).map((s: any) => ({ t: s.title, s: s.gameTitle, i: 'edit', w: unread(s.id) ? 60 : 0, place: { kind: 'scene', scene: s.id, game: s.game, title: s.title } }))
})

/** Vista previa de lo elegido: el mensaje con el anterior y el siguiente, o lo último de una escena. */
const view = shallowRef<{ key: string; place?: Place; title: string; sub: string; msgs: Msg[]; hit?: number; desc?: string; news?: { id: number; title: string; cantidad: number }[] } | null>(null)
const peek = debounce(async (x?: Item) => {
  const p = x?.place, key = `${x?.hit?.id ?? ''}:${p?.scene ?? ''}:${p?.game ?? ''}`
  if (!p || (p.kind !== 'scene' && p.kind !== 'game')) { view.value = null; return }
  const sub = state.games.find((g) => g.id === p.game)?.title ?? x.hit?.gameTitle ?? ''
  if (p.kind === 'game') { const g = state.games.find((y) => y.id === p.game); view.value = { key, place: p, title: p.title, sub: g?.role === 'director' ? 'Diriges esta partida' : 'Juegas en esta partida', msgs: [], news: g?.news ?? [] }; return }
  const [page, all] = await Promise.all([api.cachedPage(p.scene!, undefined, x.hit?.id), p.game ? api.localScenes(p.game) : []]), s = all.find((y) => y.id === p.scene), i = x.hit ? page?.messages.findIndex((m) => m.id === x.hit!.id) ?? -1 : -1
  if (at.value !== x) return
  view.value = { key, place: p, title: p.title, sub, hit: x.hit?.id, desc: s?.meta.summary || s?.desc, msgs: (i >= 0 ? page!.messages.slice(Math.max(0, i - 1), i + 2) : page?.messages.slice(-2)) ?? [] }
  await nextTick()
  box.value?.querySelector('.pv .now')?.scrollIntoView({ block: 'center' })
}, 60)
watch([at, () => state.palette], () => { if (state.palette) peek(at.value) })

function run(x: Item | undefined, how: 'here' | 'back' | 'aside' = 'here') {
  if (!x) return
  if (how !== 'back') state.palette = false
  if (x.place) { if (how === 'aside') openAside(x.place); else open(x.place, how === 'back') } else x.run?.()
}
const how = (e: KeyboardEvent | MouseEvent) => (e.shiftKey ? 'aside' : e.ctrlKey || e.metaKey ? 'back' : 'here')
const whole = () => { state.palette = false; open({ kind: 'search', title: 'Buscar', q: text.value, ...(here.value && state.game ? { game: state.game } : {}) }) }
function key(e: KeyboardEvent) {
  const d = { ArrowDown: 1, ArrowUp: -1, PageDown: 8, PageUp: -8 }[e.key]
  if (d) { e.preventDefault(); const n = flat.value.length || 1; sel.value = Math.abs(d) > 1 ? Math.max(0, Math.min(n - 1, sel.value + d)) : (sel.value + d + n) % n; nextTick(() => list.value?.querySelector('.on')?.scrollIntoView({ block: 'nearest' })) }
  else if (e.key === 'Enter') { e.preventDefault(); run(at.value, how(e)) }
  else if (e.key === 'Escape') { if (q.value) q.value = ''; else state.palette = false }
}
const away = (e: Event) => { if (state.palette && !box.value?.contains(e.target as Node) && !(e.target as HTMLElement).closest?.('.cm')) state.palette = false }
addEventListener('pointerdown', away, true); onScopeDispose(() => removeEventListener('pointerdown', away, true))
const marks = (s: string) => s.split(/(\x01[^\x02]*\x02)/).map((t) => ({ hit: t.startsWith('\x01'), t: t.replace(/[\x01\x02]/g, '') }))
const options = (e: MouseEvent, x: Item) => { const p = x.place; if (p?.kind === 'scene') popup(e, sceneMenu({ id: p.scene!, game: p.game!, title: p.title }), true); else if (p?.kind === 'game') popup(e, gameMenu({ id: p.game!, title: p.title }), true) }
</script>
<template>
  <div ref="box" class="sb" :class="{ open: state.palette }">
    <div class="in" @mousedown="state.palette = true"><Icon n="search" /><input ref="input" v-model="q" type="text" placeholder="Buscar escenas, partidas y mensajes" aria-label="Buscar en todo" role="combobox" :aria-expanded="state.palette" aria-controls="sb-list" autocomplete="off" spellcheck="false" @focus="state.palette = true" @keydown="key" />
      <button v-if="state.palette && scope" class="chip" :class="{ on: here }" :title="scope.title" :aria-pressed="here" @mousedown.prevent.stop="here = !here">Solo esta partida</button><button v-if="q" class="ico" title="Borrar" aria-label="Borrar" @mousedown.prevent.stop="q = ''"><Icon n="x" /></button><kbd v-else-if="!state.palette">{{ hint('palette') }}</kbd></div>
    <div v-if="state.palette" class="panel">
      <div class="cols">
        <div id="sb-list" ref="list" class="res" role="listbox">
          <template v-for="g in groups" :key="g.t"><h4>{{ g.t }}</h4>
            <button v-for="x in g.l" :key="`${x.t}${x.s}${x.hit?.id ?? x.place?.scene ?? ''}`" class="it" role="option" :aria-selected="x === at" :class="{ on: x === at, msg1: x.hit }" @mousemove="sel = flat.indexOf(x)" @click="run(x, how($event))" @auxclick.middle="run(x, 'back')" @contextmenu="options($event, x)">
              <Face v-if="x.hit" :src="x.hit.face" :name="x.t" /><Cover v-else-if="x.place?.game" :id="x.place.game" :image="state.games.find((y) => y.id === x.place!.game)?.image" :title="state.games.find((y) => y.id === x.place!.game)?.title ?? x.s ?? ''" /><span v-else class="cover ic"><Icon :n="x.i" /></span>
              <span v-if="x.hit" class="grow tx"><span class="cut"><strong>{{ x.t }}</strong> <span class="soft"><Shut :id="x.hit.scene" />{{ x.s }}{{ x.hit.similar ? ' · Similar' : '' }}</span></span><span class="sn"><template v-for="(m, i) in marks(x.hit.snippet)" :key="i"><mark v-if="m.hit">{{ m.t }}</mark><template v-else>{{ m.t }}</template></template></span></span>
              <span v-else class="grow tx cut"><Shut v-if="x.place?.kind === 'scene'" :id="x.place.scene" />{{ x.t }}<span v-if="x.s" class="soft sub">{{ x.s }}</span></span>
              <span v-if="!x.hit && x.place?.scene && unread(x.place.scene)" class="badge">{{ unread(x.place.scene) }}</span><small v-if="x.hit" class="soft">{{ when(x.hit.ts) }}</small><kbd v-if="x.k">{{ x.k }}</kbd>
            </button></template>
          <p v-if="!flat.length" class="empty">Nada con ese nombre en lo que ya está guardado en este equipo.</p>
          <button v-if="text.length > 1 && !only" class="it all" @click="whole"><Icon n="search" />{{ more ? 'Ver todos los resultados, con filtros' : 'Buscar con filtros de personaje y fecha' }}</button>
        </div>
        <div v-if="view" class="pv" :key="view.key">
          <header><strong><Shut v-if="view.place?.kind === 'scene'" :id="view.place.scene" />{{ view.title }}</strong><span class="soft">{{ view.sub }}</span></header>
          <div class="pvs">
            <template v-if="view.news"><button v-for="n in view.news" :key="n.id" class="sc new" @click="state.palette = false; open({ kind: 'scene', scene: n.id, game: view.place!.game, title: n.title })"><span class="grow cut"><Shut :id="n.id" />{{ n.title }}</span><span class="badge">{{ n.cantidad }}</span></button><p v-if="!view.news.length" class="soft">Sin mensajes nuevos.</p></template>
            <template v-else><Prose v-if="view.desc && !view.hit" class="soft small" style="margin-bottom: 14px" :html="view.desc" />
              <article v-for="m in view.msgs" :key="m.id" class="pm" :class="{ now: m.id === view.hit, dim: view.hit && m.id !== view.hit }"><Face :src="m.emisor.url" :name="m.emisor.nombre" /><div><strong>{{ m.emisor.nombre }}</strong> <small class="soft">{{ when(m.fecha * 1000) }}</small><Prose class="small" :html="m.texto" /></div></article>
              <p v-if="!view.msgs.length" class="soft">Esta escena todavía no está guardada en este equipo.</p></template>
          </div>
        </div>
      </div>
      <footer><span><kbd>↵</kbd> abrir</span><span><kbd>⇧ ↵</kbd> al otro lado</span><span><kbd>{{ mod }} ↵</kbd> en segundo plano</span><span><kbd>&gt;</kbd> solo acciones</span></footer>
    </div>
  </div>
</template>
<style scoped>
.sb { position: relative; flex: 1 1 420px; max-width: 680px; min-width: 140px } .in { display: flex; align-items: center; gap: 8px; height: 34px; padding: 0 5px 0 11px; border-radius: 10px; background: var(--raise); border: 1px solid var(--line); cursor: text } .in > svg { width: 16px; color: var(--soft) } .in input { flex: 1; min-width: 0; border: 0; background: none; outline: none } .in input::placeholder { color: var(--faint) } .in .ico { width: 24px; height: 24px } .in kbd { margin-right: 4px } .in:hover { border-color: var(--faint) } .open .in { border-color: var(--accent); box-shadow: 0 0 0 3px var(--tint) } .in .chip { white-space: nowrap; padding: 1px 9px }
.panel { position: absolute; z-index: 40; top: calc(100% + 6px); left: 50%; translate: -50%; width: min(1040px, 94vw); background: var(--main); border: 1px solid var(--line); border-radius: 14px; box-shadow: var(--shadow); overflow: hidden } .cols { display: grid; grid-template-columns: minmax(0, 1fr); height: min(620px, 74vh) } .cols:has(.pv) { grid-template-columns: minmax(0, 1fr) minmax(0, 1.1fr) }
.res { overflow-y: auto; padding: 6px } h4 { margin: 0; padding: 10px 10px 4px; font-size: 12px; font-weight: 600; color: var(--soft) } .it { display: flex; align-items: center; gap: 10px; width: 100%; padding: 6px 10px; border-radius: 8px } .it.on { background: var(--tint) } .it .cover { width: 26px; height: 26px; border-radius: 7px; font-size: 11px } .ic { display: grid; place-items: center; background: var(--hover); color: var(--soft) } .ic svg { width: 16px } .it .face { width: 34px; height: 38px; border-radius: 8px; font-size: 12px } .sub { margin-left: 8px } .msg1 { align-items: flex-start } .tx { min-width: 0 } .tx .cut { display: block } .sn { display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; color: var(--soft) } mark { background: var(--tint); color: var(--text); border-radius: 3px; font-weight: 600 } .all { color: var(--accent); margin-top: 4px } .all svg { width: 16px; margin: 0 5px }
.pv { border-left: 1px solid var(--line); background: var(--side); display: flex; flex-direction: column; min-height: 0 } .pv header { padding: 12px 18px 10px; border-bottom: 1px solid var(--line); display: grid } .pvs { overflow-y: auto; padding: 16px 18px; flex: 1 } .pm { display: grid; grid-template-columns: 46px minmax(0, 1fr); gap: 12px; padding: 10px; margin: 0 -10px; border-radius: 10px } .pm :deep(.face) { width: 46px; height: 52px; border-radius: 9px } .pm.dim { opacity: .55 } .pm.now { background: var(--tint) }
footer { display: flex; gap: 18px; padding: 8px 16px; border-top: 1px solid var(--line); color: var(--soft); font-size: 12px }
@media (max-width: 900px) { .cols:has(.pv) { grid-template-columns: minmax(0, 1fr) } .pv { display: none } }
</style>
