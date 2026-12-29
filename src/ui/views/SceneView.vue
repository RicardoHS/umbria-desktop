<script setup lang="ts">
import { computed, nextTick, onMounted, onScopeDispose, ref, shallowRef, watch } from 'vue'
import type { Msg, PageData } from '../../core/types'
import Aside from '../components/Aside.vue'
import Composer from '../components/Composer.vue'
import Icon from '../components/Icon.vue'
import Message from '../components/Message.vue'
import Outbox from '../components/Outbox.vue'
import Prose from '../components/Prose.vue'
import SceneReader from '../components/SceneReader.vue'
import { hint, look } from '../lib/look'
import { useSceneJumps } from '../lib/scene-jumps'
import WidthGrip from '../components/WidthGrip.vue'
import { api, on } from '../lib/api'
import { clean } from '../lib/sanitize'
import { messageMenu, sceneMenu } from '../lib/menus'
import { drop } from '../lib/menu'
import { attempt, saveLayout, state, toast, type Tab } from '../lib/store'
import { debounce } from '../lib/util'
import { beside } from '../lib/wiki'

const p = defineProps<{ tab: Tab; active: boolean }>()
/** Páginas cargadas, en orden. El desplazamiento las va añadiendo por arriba y por abajo. */
const pages = shallowRef<PageData[]>([]), error = ref(''), loading = ref(false), box = ref<HTMLElement>(), composer = ref<any>()
const editing = ref<number | null>(null), sheet = ref(0), hit = ref(0), firstNew = ref(0), sel = ref<number[]>([]), dest = ref(0), scenes = ref<any[]>([]), confirm = ref(0)
const last = computed(() => pages.value.at(-1)), first = computed(() => pages.value[0]), info = computed(() => last.value)
const msgs = computed(() => pages.value.flatMap((x) => x.messages)), gameId = computed(() => info.value?.game ?? p.tab.game ?? 0)
// En un lado estrecho las fichas no caben junto al texto: salen por encima y solo cuando se piden.
const root = ref<HTMLElement>(), wide = ref(true), over = ref(false), panel = computed(() => (wide.value ? state.panel : over.value))
const toPanel = (v: boolean) => { if (wide.value) { state.panel = v; saveLayout() } else over.value = v }
const entry = ref<{ id: string; turn: number }>()
watch(() => beside.turn, (turn) => { if (beside.tab === p.tab.id) { entry.value = { id: beside.id, turn }; toPanel(true) } })
const ro = new ResizeObserver(([e]) => { if (!e.contentRect.width) return; wide.value = e.contentRect.width >= 900; fill() })
onMounted(() => ro.observe(root.value!)); onScopeDispose(() => ro.disconnect())
const gm = computed(() => state.games.find((g) => g.id === gameId.value)?.role === 'director')
const meta = computed(() => scenes.value.find((s) => s.id === p.tab.scene))
const positions = shallowRef<{ partial: boolean; numbers: Record<number, number> }>()
let sequence = 0
const refreshNumbers = debounce(async () => {
  const turn = ++sequence
  if (!p.active || !gameId.value || !look.scene.gameNumber || !pages.value.length) return
  const result = await api.gamePositions(gameId.value, p.tab.scene!).catch(() => undefined)
  if (turn === sequence) positions.value = result
}, 120)
watch([gameId, () => p.active, () => look.scene.gameNumber], ([game, active, show], _, cleanup) => {
  if (!game || !active || !show) return
  const off = on(`chronology:${game}`, refreshNumbers)
  cleanup(() => { off(); refreshNumbers.cancel(); sequence++; positions.value = undefined })
  refreshNumbers()
}, { immediate: true })
watch([pages, scenes], () => refreshNumbers())
onScopeDispose(() => refreshNumbers.cancel())
const closed = computed(() => meta.value?.finished ?? info.value?.finished ?? false)
const offStatus = on(`sceneStatus:${p.tab.scene}`, (s: { finished?: boolean; canWrite: boolean }) => {
  pages.value = pages.value.map((x) => ({ ...x, finished: s.finished ?? x.finished, canWrite: s.canWrite }))
})
onScopeDispose(offStatus)

function put(d: PageData | null) {
  if (!d) return
  const rest = pages.value.filter((x) => x.page !== d.page && x.page <= d.pages)
  pages.value = [...rest, d].sort((a, b) => a.page - b.page)
  if (d.title && (p.tab.title !== d.title || p.tab.game !== d.game)) { p.tab.title = d.title; p.tab.game = d.game; saveLayout() }
}
const at = (id: number) => box.value?.querySelector<HTMLElement>(`#m${id}`)
async function show(id: number, flash = false, fraction = 0) {
  await nextTick()
  if (fraction) return visit({ id, fraction, page: 1, index: 0 })
  at(id)?.scrollIntoView({ block: 'start' })
  // content-visibility estima alturas: se corrige cuando el navegador ya ha medido.
  requestAnimationFrame(() => at(id)?.scrollIntoView({ block: 'start' }))
  if (flash) { hit.value = id; setTimeout(() => { hit.value = 0 }, 2300) }
}
const bottom = async () => { await nextTick(); const b = box.value; if (b) { b.scrollTop = b.scrollHeight; requestAnimationFrame(() => { b.scrollTop = b.scrollHeight }) } }

const reading = () => p.active && document.visibilityState === 'visible' && document.hasFocus()
const { jumping, visit } = useSceneJumps(p.tab.scene!, pages, box, loading, reading, hit)
const pending = computed(() => state.games.flatMap((g) => g.news).find((n) => n.id === p.tab.scene)?.cantidad ?? 0)
const day = new Intl.DateTimeFormat('es', { dateStyle: 'long' })
const dates = computed(() => {
  const starts = new Map<number, string>()
  if (!look.scene.dates) return starts
  let previous = ''
  for (const m of msgs.value) {
    if (!m.fecha) continue
    const label = day.format(m.fecha * 1000)
    if (previous !== label) starts.set(m.id, label)
    previous = label
  }
  return starts
})
async function load(): Promise<void> {
  if (loading.value || jumping.value || !reading()) return
  loading.value = true
  const scene = p.tab.scene!, want = p.tab.message, fraction = p.tab.fraction, hadNew = state.games.some((g) => g.news.some((n) => n.id === scene))
  error.value = ''
  try {
    const local = await api.cachedPage(scene, undefined, want)
    if (!reading()) return
    if (local && !pages.value.length) { put(local); want ? show(want, true, fraction) : bottom() }
    const d = await api.openPage(scene, undefined, want)
    if ((local && d.page !== local.page) || (first.value && last.value && (d.page > last.value.page + 1 || d.page < first.value.page - 1))) pages.value = []
    const fresh = d.messages.find((m: Msg) => !m.leido)
    firstNew.value = fresh?.id ?? 0
    put(d)
    // Con novedades se empieza por la primera; si no, no se mueve lo que ya se estaba leyendo.
    if (want) {
      if (!d.messages.some(m => m.id === want)) toast('El mensaje guardado ya no está disponible.', true)
      else if (!local || local.page !== d.page) show(want, true, fraction)
    } else if (fresh && hadNew) show(fresh.id)
    else if (!local) { if (d.page < d.pages && reading()) { pages.value = []; put(await api.openPage(scene, d.pages)) } bottom() }
  } catch (e: any) { error.value = pages.value.length ? '' : e.message; if (pages.value.length) state.offline = e.message } finally { loading.value = false }
  fill()
  if (p.tab.message === want) { p.tab.message = undefined; p.tab.fraction = undefined }
  else if (p.tab.message) return load()
  if (gameId.value) scenes.value = await api.localScenes(gameId.value)
}
async function more(d: -1 | 1) {
  const edge = d < 0 ? first.value : last.value
  if (!edge || loading.value || jumping.value || !reading()) return
  const n = edge.page + d
  if (n < 1 || n > last.value!.pages) return
  loading.value = true
  const b = box.value!, before = b.scrollHeight - b.scrollTop
  const keep = async (x: PageData | null) => { put(x); if (d < 0) { await nextTick(); b.scrollTop = b.scrollHeight - before } }
  try {
    const local = await api.cachedPage(p.tab.scene!, n)
    if (!reading()) return
    if (local) await keep(local)
    const settled = local && n < local.pages && Date.now() - local.ts < 86_400_000 && local.messages.every((m) => m.leido)
    if (!settled && reading()) {
      const result = await api.openPage(p.tab.scene!, n)
      if (local) put(result)
      else await keep(result)
    }
    fill()
  } catch (e: any) { toast(e.message, true) }
  finally { loading.value = false }
}
/** Trae lo de antes y lo de después sin que haya que pedirlo: también si lo cargado no llena la ventana y no hay nada que desplazar. */
const AHEAD = 1200
const scroll = () => { const b = box.value; if (!look.scene.autoLoad || jumping.value || !b || !b.clientHeight || loading.value) return; if (b.scrollTop < AHEAD && first.value && first.value.page > 1) more(-1); else if (b.scrollHeight - b.scrollTop - b.clientHeight < AHEAD && last.value && last.value.page < last.value.pages) more(1) }
const fill = () => requestAnimationFrame(() => requestAnimationFrame(scroll))
watch(() => look.scene.autoLoad, (v) => { if (v) fill() })
const refresh = async () => { for (const x of pages.value) {
  const r = await api.cachedPage(p.tab.scene!, x.page)
  if (pages.value.includes(x)) put(r)
} const end = last.value && (await api.cachedPage(p.tab.scene!)); if (end && last.value && end.page === last.value.page + 1) put(end) }

let off = on(`scene:${p.tab.scene}`, refresh), offS = () => {}
watch(gameId, (g) => { offS(); if (g) offS = on(`scenes:${g}`, async () => { scenes.value = await api.localScenes(g) }) }, { immediate: true })
// Una pestaña restaurada con la ventana oculta no debe marcar mensajes como leídos.
function visible() {
  if (!reading() || loading.value || jumping.value) return
  const m = p.tab.message
  if (m && at(m)) { show(m, true, p.tab.fraction); p.tab.message = undefined; p.tab.fraction = undefined; return }
  if (m) pages.value = []
  if (m || !pages.value.length) return void load()
  if (!pending.value) return
  const b = box.value
  if (look.scene.hold && look.scene.navigation && b && last.value && (last.value.page < last.value.pages || b.scrollHeight - b.clientHeight - b.scrollTop > 100)) return
  load()
}
addEventListener('focus', visible)
document.addEventListener('visibilitychange', visible)
onScopeDispose(() => {
  removeEventListener('focus', visible)
  document.removeEventListener('visibilitychange', visible)
})
const compose = () => { if (state.active === p.tab.id && info.value?.canWrite) editing.value = 0 }
addEventListener('compose', compose)
onScopeDispose(() => { off(); offS(); removeEventListener('compose', compose) })
watch(() => p.tab.q, (q, previous) => {
  if (q === 'write') { p.tab.q = undefined; editing.value = 0; return }
  const match = /^draft:(\d+)$/.exec(q ?? '')
  if (match) {
    p.tab.q = undefined
    const id = Number(match[1])
    if (state.drafts.some((d) => d.scene === p.tab.scene && d.msg === id)) {
      if (id) p.tab.message = id
      edit(id)
    }
  } else if (previous === undefined && state.drafts.some((d) => d.scene === p.tab.scene && !d.msg)) editing.value = 0
}, { immediate: true })

watch(() => [p.active, p.tab.message, state.games], visible, { immediate: true })
async function edit(id: number) { if (editing.value === id) return; editing.value = null; await nextTick(); editing.value = id }
async function remove(m: Msg) {
  if (confirm.value !== m.id) { confirm.value = m.id; toast('Pulsa otra vez en borrar para confirmarlo.'); setTimeout(() => { if (confirm.value === m.id) confirm.value = 0 }, 4000); return }
  if ((await attempt(api.deleteMessage(p.tab.scene!, m.id).then(() => true)))) toast('Mensaje borrado.')
}
async function sent(id: number) { await refresh(); const e = await api.cachedPage(p.tab.scene!, undefined, id); put(e); show(id) }
const roll = async (r: { formula: string; motivo: string }) => { if (!info.value?.canWrite) return toast('No puedes escribir en esta escena.', true); editing.value ??= 0; await nextTick(); composer.value?.prepare(r) }
const quote = async (m: Msg) => { editing.value ??= 0; await nextTick(); setTimeout(() => composer.value?.insert(`<blockquote class="cita"><p><strong>${clean(m.emisor.nombre)}</strong></p>${clean(m.texto)}</blockquote>`), 150) }
function select(m: Msg, e: MouseEvent) {
  const ids = msgs.value.map((x) => x.id)
  if (e.shiftKey && sel.value.length) { const [a, b] = [ids.indexOf(sel.value.at(-1)!), ids.indexOf(m.id)].sort((x, y) => x - y); sel.value = [...new Set([...sel.value, ...ids.slice(a, b + 1)])] } else sel.value = sel.value.includes(m.id) ? sel.value.filter((x) => x !== m.id) : [...sel.value, m.id]
}
async function transfer(a: 'mover' | 'copiar') {
  const n = sel.value.length
  if (await attempt(api.transfer(p.tab.scene!, a, dest.value, sel.value))) { toast(`${n} mensajes ${a === 'mover' ? 'movidos' : 'copiados'}.`); sel.value = [] }
}
const options = (m: Msg) => messageMenu(m, {
  tab: p.tab, game: gameId.value, manage: !!info.value?.canManage, write: !!info.value?.canWrite, quote: () => quote(m), edit: () => edit(m.id), remove: () => remove(m), sheet: (id) => { sheet.value = id; toPanel(true) },
  select: () => { sel.value = sel.value.includes(m.id) ? sel.value.filter((x) => x !== m.id) : [...sel.value, m.id] },
})
</script>
<template>
  <div ref="root" class="scene" :class="{ slim: !wide }" :style="{ '--aw': `${state.asideWidth}px` }">
    <div class="thread">
      <div class="bar">
        <h1 class="cut" :title="tab.title">{{ tab.title }}</h1><span v-if="meta?.meta.date" class="chip"><Icon n="clock" style="width: 13px" />{{ meta.meta.date }}</span>
        <span v-if="closed" class="chip scene-closed"><Icon n="lock" />Cerrada</span><span v-else-if="info && info.finished === undefined && meta?.finished === undefined" class="soft">Estado sin confirmar</span><span class="grow" /><span v-if="info" class="soft count">{{ info.total }} {{ info.total === 1 ? 'mensaje' : 'mensajes' }}</span>
        <button v-if="gm" class="ico" title="Editar escena" aria-label="Editar escena" @click="state.sceneForm = { game: gameId, id: tab.scene! }"><Icon n="edit" /></button>
        <button class="ico" title="Más opciones" aria-label="Más opciones" @click="drop($event, sceneMenu({ id: tab.scene!, game: gameId, title: tab.title }, true))"><Icon n="more" /></button>
        <button class="ico" :class="{ on: panel }" title="Fichas, notas y combate" aria-label="Fichas, notas y combate" :aria-pressed="panel" @click="toPanel(!panel)"><Icon n="panel" /></button>
      </div>
      <SceneReader :pages="pages" :box="box" :scene="tab.scene!" :active="active" :focused="state.active === tab.id"
        :first-new="firstNew" :busy="loading || jumping" :visit="visit" :pending="pending" @latest="load">
      <template #default="{ map }">
      <div ref="box" class="scroll" tabindex="-1" @scroll.passive="scroll">
        <div v-if="error" class="empty"><h2>No se ha podido abrir la escena</h2>{{ error }}<br /><button class="btn" @click="load">Reintentar</button></div>
        <div v-else class="msgs"><WidthGrip v-if="look.scene.widthGrip" />
          <details v-if="first?.page === 1 && meta?.desc" class="note" open><summary class="soft">Sobre esta escena</summary><Prose style="margin-top: 6px; font-size: 15px" :html="meta.desc" /><p v-if="meta.meta.summary" style="margin-top: 8px"><strong>Resumen: </strong>{{ meta.meta.summary }}</p></details>
          <button v-else-if="first && first.page > 1" class="btn quiet page-more" :disabled="loading || jumping" @click="more(-1)">Mensajes anteriores</button>
          <template v-for="m in msgs" :key="m.id">
            <div v-if="dates.has(m.id)" class="day">{{ dates.get(m.id) }}</div>
            <div v-if="m.id === firstNew" class="newline">Nuevos</div>
            <Message :can-quote="!!info?.canWrite || !!editing" :m="m" :scene="tab.scene!" :title="tab.title" :position="(map.byId.get(m.id)?.ordinal ?? 0) + 1" :positions="positions" :game="gameId" :manage="!!info?.canManage" :selected="sel.includes(m.id)" :selecting="sel.length > 0" :hit="hit === m.id" :options="() => options(m)" @edit="edit(m.id)" @remove="remove(m)" @quote="quote(m)" @select="select(m, $event)" @sheet="(id) => { sheet = id; toPanel(true) }" />
          </template>
          <button v-if="last && last.page < last.pages" class="btn quiet page-more" :disabled="loading || jumping" @click="more(1)">Mensajes siguientes</button>
          <p v-if="info && !msgs.length" class="empty">Todavía no hay mensajes.<template v-if="info.canWrite"> Escribe tú el primero.</template></p>
        </div>
      </div>
      </template>
      <template v-if="info && !sel.length && editing === null" #write>
        <button v-if="info.canWrite" class="say" @click="editing = 0"><span class="cut">{{ closed ? 'Escena cerrada · Puedes escribir' : 'Escribe tu mensaje…' }}</span><kbd>{{ hint('compose') }}</kbd></button>
        <span v-else class="say shut" role="status" :title="closed ? undefined : 'No tienes permiso para escribir en esta escena'"><Icon :n="closed ? 'lock' : 'eye'" /><span class="cut">{{ closed ? 'Escena cerrada · Solo lectura' : 'Solo lectura' }}</span></span>
      </template>
      <template #below>
        <Outbox :scene="tab.scene!" />
        <div v-if="sel.length" class="composer"><div class="in row" style="flex-direction: row; flex-wrap: wrap">
          <strong>{{ sel.length }} seleccionados</strong><select v-model="dest" class="field grow" aria-label="Escena de destino"><option :value="0" disabled>Escena de destino</option><option v-for="s in scenes.filter((x) => x.id !== tab.scene)" :key="s.id" :value="s.id">{{ s.title }}</option></select>
          <button class="btn main" :disabled="!dest" @click="transfer('mover')">Mover</button><button class="btn" :disabled="!dest" @click="transfer('copiar')">Copiar</button><button class="btn quiet" @click="sel = []">Cancelar</button>
        </div></div>
        <Composer v-else-if="editing !== null" :key="editing" ref="composer" :game="gameId" :scene="tab.scene!" :msg="editing" :title="tab.title" :closed="closed" :can-write="info?.canWrite" @close="editing = null" @sent="sent" />
      </template>
      </SceneReader>
    </div>
    <Aside v-if="panel && gameId" v-model:sheet="sheet" @roll="roll" :game="gameId" :scene="tab.scene" :title="tab.title" :active="active" :entry="entry" />
  </div>
</template>
<style scoped>
.scene.slim .thread > .bar .scene-closed { display: inline-flex }
.scene-closed { color: var(--soft); flex-shrink: 0 }
.scene-closed svg { width: 15px; height: 15px }
.msgs { padding-bottom: 84px }
.composer { padding-right: var(--bar, 0) }
.scroll { outline: none }
.say { display: flex; align-items: center; gap: 8px; width: 100%; min-height: 34px; padding: 4px 12px; border-radius: 8px; color: var(--soft); font-size: 14px } .say .cut { flex: 1 } button.say { background: var(--main); box-shadow: inset 0 0 0 1px var(--line); cursor: text } button.say:hover { box-shadow: inset 0 0 0 1px var(--accent); color: var(--text) } .shut { justify-content: center } .shut .cut { flex: none } .shut svg { width: 15px; height: 15px }
.page-more { display: flex; margin: 4px auto }
.day { display: flex; align-items: center; justify-content: center; color: var(--soft); gap: 12px; margin-block: 10px 4px; font-size: 12px; font-weight: 500 }
.day::before, .day::after { content: ""; height: 1px; background: var(--line); flex: 1 }
</style>
