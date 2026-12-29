<script setup lang="ts">
import { computed, defineAsyncComponent, onMounted, ref, watch, type Component } from 'vue'
import WindowButtons from './components/WindowButtons.vue'
import { mac } from './lib/util'
import Icon from './components/Icon.vue'
import Lightbox from './components/Lightbox.vue'
import Menu from './components/Menu.vue'
import NewGame from './components/NewGame.vue'
import Rail from './components/Rail.vue'
import ReadControls from './components/ReadControls.vue'
import Report from './components/Report.vue'
import UpdateNotice from './components/UpdateNotice.vue'
import SceneForm from './components/SceneForm.vue'
import SearchBar from './components/SearchBar.vue'
import Side from './components/Side.vue'
import TabBar from './components/TabBar.vue'
import WikiCard from './components/WikiCard.vue'
import WikiForm from './components/WikiForm.vue'
import { api, on, shell } from './lib/api'
import { action } from '../core/shortcuts'
import { look, stepZoom } from './lib/look'
import { webUrl } from './lib/weburl'
import { activate, boot, close, follow, front, moveTab, open, openAside, paneTabs, refreshApp, reopen, saveLayout, split, state, step, tab, toast, unsplit, type Kind } from './lib/store'
import HomeView from './views/HomeView.vue'
import LoginView from './views/LoginView.vue'
import LockView from './views/LockView.vue'
import SceneView from './views/SceneView.vue'

const lazy = (f: () => Promise<any>) => defineAsyncComponent(f)
const VIEWS: Record<Kind, Component> = {
  home: HomeView, scene: SceneView, game: lazy(() => import('./views/GameView.vue')), search: lazy(() => import('./views/SearchView.vue')), inbox: lazy(() => import('./views/InboxView.vue')), forum: lazy(() => import('./views/ForumView.vue')),
  account: lazy(() => import('./views/AccountView.vue')), config: lazy(() => import('./views/ConfigView.vue')), sheets: lazy(() => import('./views/SheetsView.vue')), combat: lazy(() => import('./views/CombatView.vue')), decks: lazy(() => import('./views/DecksView.vue')), annex: lazy(() => import('./views/AnnexView.vue')), board: lazy(() => import('./views/BoardView.vue')), autorol: lazy(() => import('./views/AutorolView.vue')), autoplay: lazy(() => import('./views/AutoplayView.vue')), autoedit: lazy(() => import('./views/AutoeditView.vue')), read: lazy(() => import('./views/ReadView.vue')), user: lazy(() => import('./views/UserView.vue')), gameinfo: lazy(() => import('./views/GameInfoView.vue')),
  topic: lazy(() => import('./views/TopicView.vue')), finder: lazy(() => import('./views/FinderView.vue')), chat: lazy(() => import('./views/ChatView.vue')), web: lazy(() => import('./views/WebView.vue')), explore: lazy(() => import('./views/ExploreView.vue')), settings: lazy(() => import('./views/SettingsView.vue')), wiki: lazy(() => import('./views/WikiView.vue')), export: lazy(() => import('./views/ExportView.vue')),
}
// Las pestañas visitadas siguen vivas para volver al instante; solo las 10 más recientes, para no acumular memoria.
const seen = ref<string[]>([])
watch(() => state.active, (id, old) => { seen.value = [id, ...seen.value.filter((x) => x !== id)].slice(0, 10); if (old && !moving) { past.value.push(old); future.value = [] } moving = false }, { flush: 'post' })
// Siempre en el mismo orden: si al mover una pestaña cambiara de sitio en la página, una vista incrustada volvería a cargarse.
const mounted = computed(() => state.tabs.filter((t) => seen.value.includes(t.id) || front(t.id)).sort((a, b) => (a.id < b.id ? -1 : 1)))
const past = ref<string[]>([]), future = ref<string[]>([])
let moving = false
function travel(from: string[], to: string[]) { let id: string | undefined; while ((id = from.pop()) && !state.tabs.some((t) => t.id === id)); if (id && id !== state.active) { to.push(state.active); moving = true; activate(id) } }
const back = () => travel(past.value, future.value), forth = () => travel(future.value, past.value)

// ---------- dos lados ----------
const drag = ref(''), aim = ref<0 | 1 | null>(null)
const area = ref<HTMLElement>()
const place = (t: { pane?: 0 | 1 }) => (!split.value ? { inset: '0' } : t.pane ? { inset: `0 0 0 ${state.ratio * 100}%` } : { inset: `0 ${(1 - state.ratio) * 100}% 0 0` })
function land(n: 0 | 1) { const id = drag.value; drag.value = ''; aim.value = null; if (id) moveTab(id, n) }
/** Arrastrar un separador. `set` recibe la posición del puntero. */
function pull(e: PointerEvent, set: (x: number) => void) {
  const el = e.currentTarget as HTMLElement
  el.setPointerCapture(e.pointerId)
  const move = (v: PointerEvent) => set(v.clientX)
  el.addEventListener('pointermove', move)
  el.addEventListener('lostpointercapture', () => { el.removeEventListener('pointermove', move); saveLayout() }, { once: true })
}
const setRatio = (x: number) => { const r = area.value!.getBoundingClientRect(); state.ratio = Math.max(0.22, Math.min(0.78, (x - r.left) / r.width)) }
const toggleSplit = () => (split.value ? unsplit() : openAside({ kind: 'home', title: 'Inicio' }))

// En ventanas estrechas la lista de escenas no cabe al lado: sale por encima cuando se pide.
const small = matchMedia('(max-width: 860px)'), narrow = ref(small.matches), peek = ref(false)
small.addEventListener('change', () => { narrow.value = small.matches; peek.value = false })
watch(() => state.active, () => { peek.value = false })
const side = computed(() => (narrow.value ? peek.value : state.side))
const toggleSide = () => { if (narrow.value) peek.value = !peek.value; else { state.side = !state.side; saveLayout() } }

function key(e: KeyboardEvent) {
  if (e.defaultPrevented || e.isComposing) return
  const cmd = action(e, look.bindings)
  if (cmd === 'refresh') {
    e.preventDefault()
    if (!e.repeat) refreshApp()
    return
  }
  if (!state.user) return
  const m = e.ctrlKey || e.metaKey, k = e.key.toLowerCase()
  const go = (f: () => void) => { e.preventDefault(); f() }
  if (e.key === 'Tab' && e.ctrlKey) return go(() => step(e.shiftKey ? -1 : 1))
  if (e.altKey && !m && e.key === 'ArrowLeft') return go(back)
  if (e.altKey && !m && e.key === 'ArrowRight') return go(forth)
  if (cmd) {
    const typing = (e.target as HTMLElement)?.isContentEditable
    if (typing && (k === 'b' || k === 'k') && !e.shiftKey) return
    if (cmd === 'jump') return // Lo recibe la escena activa, fuera del editor.
    e.preventDefault()
    if (e.repeat) return
    switch (cmd) {
      case 'palette': state.palette = e.shiftKey || !state.palette; return
      case 'search': open({ kind: 'search', title: 'Buscar' }); return
      case 'compose': dispatchEvent(new Event('compose')); return
      case 'find': {
        if (document.querySelector('.veil, dialog[open]')) return
        if (tab.value?.kind === 'scene') return void dispatchEvent(new Event('find'))
        // Fuera de una escena, el buscador de lo que se esté viendo.
        const all = [...document.querySelectorAll<HTMLInputElement>('.view input[type=search], .view input[placeholder^=Buscar]')].filter((x) => x.offsetParent)
        const field = all.find((x) => x.closest('.view')!.contains(document.activeElement)) ?? all[0]
        if (field) { field.focus(); field.select() } else state.palette = true
        return
      }
      case 'close': close(); return
      case 'reopen': reopen(); return
      case 'side': toggleSide(); return
      case 'panel': state.panel = !state.panel; saveLayout(); return
      case 'split': toggleSplit(); return
    }
  }
  if (!m || e.altKey) return
  if (k === '+' || k === '=') return go(() => stepZoom(1))
  if (k === '-') return go(() => stepZoom(-1))
  if (k === '0') return go(() => stepZoom(0))
  if (/^[1-9]$/.test(k)) go(() => { const l = paneTabs(state.pane), t = k === '9' ? l.at(-1) : l[+k - 1]; if (t) activate(t.id) })
}
/** Ningún enlace saca de la aplicación por accidente: los de Umbría abren pestaña y los demás, el navegador. */
function link(e: MouseEvent) {
  const a = (e.target as HTMLElement).closest?.('a[href]') as HTMLAnchorElement | null, raw = a?.getAttribute('href') ?? ''
  if (!a || e.defaultPrevented || raw.startsWith('#') || a.closest('[contenteditable]')) return
  e.preventDefault()
  follow(a.href.startsWith('app:') ? raw : a.href, a.textContent?.trim(), e.shiftKey ? 'aside' : e.ctrlKey || e.metaKey || e.button === 1 ? 'back' : 'here')
}
addEventListener('click', link); addEventListener('auxclick', (e) => { if (e.button === 1) link(e) })
// Con el foco en una página incrustada, los atajos llegan desde el proceso principal.
on('key', (k) => { dispatchEvent(new KeyboardEvent('keydown', { ...k, bubbles: true, cancelable: true })) })

// Solo la partida en primer plano, incluso si se llega directamente por una escena.
watch(() => state.ready && state.user && look.scene.autoIndex && !state.offline &&
  (tab.value?.kind === 'game' || tab.value?.kind === 'scene') ? tab.value.game : undefined,
  (game, _, cleanup) => {
    if (!game) return
    const id = setTimeout(() => api.indexGame(game, false, true).catch(() => { if (tab.value?.game === game) toast('No se pudo iniciar el índice. Puedes reintentarlo desde Inicio de la partida.', true) }), 650)
    cleanup(() => clearTimeout(id))
  })

const locked = ref<{ mode: string; fault: string } | null>(null)
const slow = ref(false)
addEventListener('keydown', key)
onMounted(async () => { const t = setTimeout(() => { slow.value = true }, 2500), v = await shell('vault'); clearTimeout(t); slow.value = false; if (v.locked) { locked.value = v; return } await boot(); seen.value = [state.active] })
</script>
<template>
  <WindowButtons v-if="!state.ready || !state.user || locked" standalone />
  <p v-if="slow" class="empty" style="padding-top: 30vh">Esperando a que tu sistema deje abrir los datos guardados. Mira si te pide desbloquear el llavero.</p>
  <LockView v-else-if="locked" :fault="locked.fault" />
  <template v-else-if="state.ready">
    <LoginView v-if="!state.user" />
    <div v-else class="app" :class="{ noside: !state.side }" :style="{ '--sw': `${state.sideWidth}px` }">
      <Rail />
      <header class="topbar" :class="{ custom: !mac }">
        <button class="ico" :class="{ on: side }" title="Escenas de la partida (Ctrl B)" aria-label="Escenas de la partida" @click="toggleSide"><Icon n="side" /></button>
        <button class="ico" title="Atrás (Alt ←)" aria-label="Atrás" :disabled="!past.length" @click="back"><Icon n="back" /></button><button class="ico" title="Adelante (Alt →)" aria-label="Adelante" :disabled="!future.length" @click="forth"><Icon n="next" /></button>
        <span class="gap" /><SearchBar /><span class="gap" />
        <span v-if="state.offline" class="chip off" :title="state.offline">Sin conexión</span>
        <ReadControls />
        <button class="ico" :class="{ on: split }" :title="split ? 'Juntar los dos lados (Ctrl \\)' : 'Partir la ventana en dos (Ctrl \\)'" :aria-label="split ? 'Juntar los dos lados' : 'Partir la ventana en dos'" :aria-pressed="split" @click="toggleSplit"><Icon n="split" /></button>
        <button class="ico" title="Abrir esta página en el navegador" aria-label="Abrir esta página en el navegador" @click="shell('external', webUrl(tab))"><Icon n="out" /></button>
        <WindowButtons />
      </header>
      <Side v-if="side" :class="{ over: narrow }" /><div v-if="side && !narrow" class="split side-grip" role="separator" aria-orientation="vertical" title="Arrastra para cambiar el ancho" @pointerdown.prevent="pull($event, (x) => { state.sideWidth = Math.max(190, Math.min(460, x - 68)) })" @dblclick="state.sideWidth = 256; saveLayout()" />
      <main class="main">
        <div class="bars"><TabBar v-model:drag="drag" :pane="0" :style="{ flex: split ? `0 0 ${state.ratio * 100}%` : 1 }" /><TabBar v-if="split" v-model:drag="drag" :pane="1" style="flex: 1" /></div>
        <div ref="area" class="views">
          <div v-for="t in mounted" v-show="front(t.id)" :key="t.id" class="view" :style="place(t)" @pointerdown.capture="state.active !== t.id && activate(t.id)" @focusin="state.active !== t.id && front(t.id) && activate(t.id)"><component :is="VIEWS[t.kind]" :tab="t" :active="front(t.id)" /></div>
          <div v-if="split" class="split" role="separator" aria-orientation="vertical" title="Arrastra para repartir el espacio. Doble clic: mitad y mitad" :style="{ left: `calc(${state.ratio * 100}% - 4px)` }" @pointerdown.prevent="pull($event, setRatio)" @dblclick="state.ratio = .5; saveLayout()" />
          <div v-if="drag" class="land" @dragover.prevent @dragleave.self="aim = null"><div v-for="n in ([0, 1] as const)" :key="n" :class="{ aim: aim === n }" @dragenter.prevent="aim = n" @dragover.prevent="aim = n" @drop.prevent="land(n)"><span>{{ n ? 'Abrir a la derecha' : 'Abrir a la izquierda' }}</span></div></div>
        </div>
      </main>
      <Lightbox v-if="state.image" />
      <SceneForm v-if="state.sceneForm" v-bind="state.sceneForm" /><NewGame v-if="state.newGame" /><WikiForm v-if="state.entry" v-bind="state.entry" /><Report v-if="state.report" /><WikiCard /><Menu />
    </div>
  </template>
  <div class="toasts" aria-live="polite"><UpdateNotice v-if="state.ready" /><div v-for="t in state.toasts" :key="t.id" class="toast" :class="{ bad: t.bad }">{{ t.text }}</div></div>
</template>
