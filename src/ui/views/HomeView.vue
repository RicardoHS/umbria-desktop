<script setup lang="ts">
import { computed, onMounted, onScopeDispose, ref } from 'vue'
import type { Turn } from '../../core/turns'
import { MOVES } from '../../core/turns'
import Cover from '../components/Cover.vue'
import Icon from '../components/Icon.vue'
import Outbox from '../components/Outbox.vue'
import { act, api, on } from '../lib/api'
import { gameMenu, sceneMenu } from '../lib/menus'
import { popup, type Items } from '../lib/menu'
import { text } from '../lib/sanitize'
import { attempt, open, openAside, state, toast, useCached, type Tab } from '../lib/store'
import { when } from '../lib/util'
import Shut from '../components/Shut.vue'

const p = defineProps<{ tab: Tab; active: boolean }>()
const moves = useCached(() => MOVES), turns = ref<Turn[]>([]), known = ref(false)
const load = async () => { turns.value = await api.turns(); state.turns = turns.value.length }
onMounted(async () => { await load(); await moves.load(); known.value = !!moves.data.value; load() })
for (const off of [on('turns', load), on(`kv:${MOVES}`, load)]) onScopeDispose(off)
const news = computed(() => state.games.filter((g) => g.unread)), quiet = computed(() => state.games.filter((g) => !g.unread))
const fresh = computed(() => news.value.flatMap((g) => g.news.map((n) => ({ g, n }))).sort((a, b) => (a.n.fecha < b.n.fecha ? 1 : -1)))
// «Al día» solo se dice cuando se ha comprobado todo: ni mientras se pregunta, ni sin conexión, ni si alguien espera.
const title = computed(() => (news.value.length ? 'Tienes mensajes nuevos' : turns.value.length ? 'Esperan tu respuesta' : state.synced && !state.offline && known.value && !moves.error.value ? 'Estás al día' : 'Tus partidas'))
const go = (x: any, e?: MouseEvent) => (e?.shiftKey ? openAside(x) : open(x, !!e && (e.ctrlKey || e.metaKey)))
const image = (id: number) => state.games.find((g) => g.id === id)?.image
const wait = (t: Turn) => (t.days ? `${t.days} ${t.days === 1 ? 'día' : 'días'} esperando` : 'Desde hoy')
async function snooze(t: Turn, days: number) { await attempt(api.snooze(t.id, days)); toast('Volverá a salir pasado ese tiempo, o si alguien escribe.') }
// Las ocultas solo se piden al abrir la lista: casi nunca hacen falta.
const HIDDEN = '/partidas/api/escenas-silenciadas', hidden = useCached<any>(() => HIDDEN, 60_000), listed = ref(false)
const showHidden = () => { listed.value = !listed.value; if (listed.value) hidden.load() }
async function hide(id: number, on: boolean) {
  if (!(await attempt(act('read.hideScene', id, on).then(() => true)))) return
  toast(on ? 'Ya no saldrá aquí ni en la web. Puedes recuperarla en «Escenas ocultas».' : 'Volverá a salir cuando esperen tu respuesta.')
  if (listed.value) { const d = await attempt(api.fresh(HIDDEN)); if (d) hidden.data.value = d }
  attempt(api.refreshTurns())
}
const options = (t: Turn): Items => [{ t: 'Escribir ahora', i: 'edit', run: () => open({ kind: 'scene', scene: t.id, game: t.game, title: t.title, q: 'write' }) }, { t: 'Recordármelo mañana', i: 'clock', run: () => snooze(t, 1) }, { t: 'Recordármelo en tres días', i: 'clock', run: () => snooze(t, 3) }, { t: 'Recordármelo en una semana', i: 'clock', run: () => snooze(t, 7) }, { t: 'Ocultar siempre de esta lista', i: 'hide', run: () => hide(t.id, true) }, '-', ...sceneMenu({ id: t.id, game: t.game, title: t.title })]
const check = () => { attempt(api.refreshNews()); attempt(api.refreshTurns()) }
</script>
<template>
  <div class="scroll"><div class="page">
    <div class="row top"><div class="grow"><h1>{{ title }}</h1><p class="soft">{{ state.offline ? 'Sin conexión: esto es lo último guardado.' : state.synced ? `Comprobado ${when(state.synced)}` : 'Comprobando novedades…' }}</p></div><button class="btn" @click="check">Comprobar ahora</button></div>

    <div v-if="fresh.length" class="new"><button v-for="{ g, n } in fresh" :key="n.id" v-menu="() => sceneMenu({ id: n.id, game: g.id, title: n.title })" class="nw" @click="go({ kind: 'scene', scene: n.id, game: g.id, title: n.title }, $event)" @auxclick.middle="open({ kind: 'scene', scene: n.id, game: g.id, title: n.title }, true)">
      <Cover :id="g.id" :image="g.image" :title="g.title" /><span class="grow"><span class="soft cut">{{ g.title }}</span><strong><Shut :id="n.id" />{{ n.title }}</strong><small class="soft">{{ when(n.fecha) }}</small></span><span class="badge">{{ n.cantidad }}</span></button></div>

    <template v-if="turns.length"><h2>Te toca escribir</h2>
      <div class="list tl"><div v-for="t in turns" :key="t.id" v-menu="() => options(t)"><button class="row grow" @click="go({ kind: 'scene', scene: t.id, game: t.game, title: t.title }, $event)"><Cover :id="t.game" :image="image(t.game) ?? t.image" :title="t.gameTitle" /><span class="grow"><strong class="cut"><Shut :id="t.id" />{{ t.title }}</strong><span class="soft cut">{{ t.gameTitle }} · Última respuesta: {{ t.last }}</span></span></button>
        <span class="wait" :class="{ late: t.late }" :title="t.limit ? `El ritmo de la partida es de ${t.limit} días` : ''">{{ wait(t) }}<small v-if="t.late">Fuera de plazo</small></span>
        <button class="btn" @click="open({ kind: 'scene', scene: t.id, game: t.game, title: t.title, q: 'write' })">Escribir</button><button class="ico" title="Más tarde" aria-label="Más tarde" @click="popup($event, options(t), true)"><Icon n="clock" /></button></div></div></template>

    <Outbox class="obx" />
    <template v-if="state.drafts.length"><h2>Borradores</h2>
      <div class="list"><button v-for="d in state.drafts" :key="d.key" @click="go({ kind: 'scene', scene: d.scene, game: d.game, title: d.title, q: `draft:${d.msg}` }, $event)"><Cover :id="d.game" :image="image(d.game)" :title="state.games.find((g) => g.id === d.game)?.title ?? d.title" /><span class="grow"><strong class="cut"><Shut :id="d.scene" />{{ d.title }}</strong><span class="soft cut">{{ text(d.data.html).slice(0, 160) || 'Sin texto' }}</span></span><span class="soft">{{ when(d.updated) }}</span></button></div></template>

    <template v-if="quiet.length"><h2>{{ news.length ? 'Las demás partidas' : 'Tus partidas' }}</h2>
      <div class="shelf"><button v-for="g in quiet" :key="g.id" v-menu="() => gameMenu(g)" class="gm" :class="{ paused: g.paused }" :title="g.title" @click="go({ kind: 'game', game: g.id, title: g.title }, $event)" @auxclick.middle="open({ kind: 'game', game: g.id, title: g.title }, true)"><Cover :id="g.id" :image="g.image" :title="g.title" /><strong>{{ g.title }}</strong><small class="soft">{{ g.role === 'director' ? 'La diriges' : g.role === 'vip' ? 'VIP' : 'Juegas' }}{{ g.paused ? ' · En pausa' : g.last ? ` · ${when(g.last)}` : '' }}</small></button></div></template>
    <div v-if="!state.games.length && state.synced" class="empty"><h2>Aún no participas en ninguna partida</h2>Encuentra una mesa abierta o empieza la tuya.<br /><button class="btn main" @click="open({ kind: 'finder', title: 'Buscar partida' })">Buscar partida</button></div>
    <p class="hid"><button class="btn quiet" :aria-expanded="listed" @click="showHidden"><Icon n="hide" />Escenas ocultas</button></p>
    <div v-if="listed"><p v-if="hidden.error.value" class="note">{{ hidden.error.value }}</p><p v-else-if="!hidden.data.value" class="soft">Cargando…</p><p v-else-if="!hidden.data.value.escenas?.length" class="soft">No has ocultado ninguna escena.</p>
      <div v-else class="list"><div v-for="x in hidden.data.value.escenas" :key="x.id"><button class="grow" @click="go({ kind: 'scene', scene: x.id, game: x.partida?.id, title: x.titulo }, $event)"><strong class="cut"><Shut :id="x.id" />{{ x.titulo || 'Escena no disponible' }}</strong><span class="soft cut">{{ x.partida?.titulo }}</span></button><button class="btn" @click="hide(x.id, false)">Volver a mostrar</button></div></div></div>
  </div></div>
</template>
<style scoped>
.top { align-items: flex-start; margin-bottom: 18px } h1 { font: 700 27px/1.2 var(--read); margin-bottom: 4px } h2 { font-size: 15px; margin: 34px 0 0 } .cut { display: block } .grow { min-width: 0 }
.new { display: grid; grid-template-columns: repeat(auto-fill, minmax(320px, 1fr)); gap: 12px } .nw { display: flex; gap: 16px; align-items: center; padding: 12px 16px 12px 12px; border-radius: 14px; background: var(--raise); border: 1px solid var(--line) } .nw:hover { border-color: var(--accent) } .nw .cover { width: 66px; height: 84px; border-radius: 9px; font-size: 22px } .nw strong { display: block; font: 650 17px/1.3 var(--read); margin: 2px 0 } .nw .badge { height: 24px; min-width: 24px; line-height: 24px; border-radius: 12px; font-size: 13px }
.list .cover { width: 38px; height: 48px; border-radius: 7px; font-size: 13px } .tl .row { gap: 14px } .wait { text-align: right; white-space: nowrap; color: var(--soft) } .wait small { display: block } .late { color: var(--alert); font-weight: 600 }
.shelf { display: grid; grid-template-columns: repeat(auto-fill, minmax(138px, 1fr)); gap: 20px 18px; margin-top: 14px } .gm { display: grid; align-content: start; gap: 2px; min-width: 0 } .gm .cover { width: 100%; height: auto; aspect-ratio: 3 / 4; border-radius: 12px; font-size: 34px; margin-bottom: 8px; transition: translate .15s; box-shadow: 0 2px 10px #0002 } .gm:hover .cover { translate: 0 -3px } .gm strong { display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; line-height: 1.3 } .paused { opacity: .6 }
.hid { margin: 30px 0 0 -8px } .obx { margin-top: 28px; padding: 10px 16px; border: 1px solid var(--line); border-radius: 12px }
@container view (max-width: 620px) { .new { grid-template-columns: minmax(0, 1fr) } .wait { display: none } }
</style>
