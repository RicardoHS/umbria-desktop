<script setup lang="ts">
import { computed, reactive, ref, useTemplateRef, watch } from 'vue'
import BoardAdd from '../components/BoardAdd.vue'
import BoardCards from '../components/BoardCards.vue'
import BoardCanvas, { type Tool } from '../components/BoardCanvas.vue'
import BoardConfig from '../components/BoardConfig.vue'
import BoardFigure from '../components/BoardFigure.vue'
import BoardIcon from '../components/BoardIcon.vue'
import BoardList from '../components/BoardList.vue'
import BoardMarks from '../components/BoardMarks.vue'
import BoardMusic from '../components/BoardMusic.vue'
import BoardRolls from '../components/BoardRolls.vue'
import BoardTurn from '../components/BoardTurn.vue'
import Icon from '../components/Icon.vue'
import { mark, type Cell, type Shape, type Template } from '../lib/board'
import { useBoard } from '../lib/board-store'
import { openWeb, toast, type Tab } from '../lib/store'

const p = defineProps<{ tab: Tab; active: boolean }>()
const map = useTemplateRef<InstanceType<typeof BoardCanvas>>('map'), root = ref<HTMLElement>()
const tune = useTemplateRef<InstanceType<typeof BoardMusic>>('tune'), playing = ref(false), host = ref<HTMLElement | null>(null)
const bump = ref(0), news = ref(false)
const s = useBoard(p, {
  ping: (x, y) => map.value?.ping(x, y), measure: (w, i, f) => map.value?.measure(w, i, f), look: (z, l, t) => map.value?.look(z, l, t), music: (e) => tune.value?.apply(e),
  rolls: () => { if (panel.value && side.value === 'rolls') bump.value++; else news.value = true },
})
const { board, gm, sel, one, marked, at, turns } = s
const panel = ref(false), side = ref<'fig' | 'turn' | 'rolls' | 'marks' | 'boards' | 'cards' | 'music'>('turn'), sheet = ref(false)
watch(root, (el) => { panel.value = (el?.clientWidth ?? 0) > 860 }, { once: true })

// ---------- herramientas ----------
type Mode = 'hand' | 'measure' | 'draw' | 'fog' | 'place' | 'add' | 'card'
const mode = ref<Mode>('hand'), pen = reactive({ shape: 'libre' as Shape | 'borrar', color: '#ff0000', width: 5, fill: false }), veil = reactive({ mode: 'descubrir' as 'descubrir' | 'cubrir', shape: 'cuadrado' as 'cuadrado' | 'circulo', w: 3, h: 3, snap: true }), template = ref<Template | null>(null), deal = ref<{ pile: number; card: number; name: string } | null>(null)
const canDraw = computed(() => gm.value || (!!board.value?.participante && !s.locked.value))
const whole = (v: unknown) => Math.min(200, Math.max(1, Math.floor(Number(v)) || 1))
const tool = computed<Tool>(() => {
  if (mode.value === 'measure' || mode.value === 'add') return { kind: mode.value }
  if (mode.value === 'draw' && canDraw.value) return pen.shape === 'borrar' ? { kind: 'erase' } : { kind: 'draw', shape: pen.shape, color: pen.color, width: pen.width, fill: pen.fill }
  if (mode.value === 'fog' && s.fog.value?.activa) return { kind: 'fog', paint: { mode: veil.mode, shape: veil.shape, w: whole(veil.w), h: whole(veil.shape === 'circulo' ? veil.w : veil.h), snap: veil.snap } }
  if (mode.value === 'place' && template.value) return { kind: 'place', template: mark({ ...template.value, id: 0, tam: 1, giro: 0, opacidad: 1, visible: true, permiso: true, fijo: false, posX: 0, posY: 0 }) }
  if (mode.value === 'card' && deal.value) return { kind: 'card' }
  return { kind: 'hand' }
})
const use = (m: Mode) => { mode.value = mode.value === m ? 'hand' : m; if (mode.value !== 'place') template.value = null; if (mode.value !== 'card') deal.value = null }
const TOOLS = computed(() => ([
  ['hand', 'hand', 'Mover y elegir (V)', true], ['measure', 'ruler', 'Medir distancias (M)', true], ['draw', 'pen', canDraw.value ? 'Dibujar (D)' : 'Dirección tiene bloqueado el dibujo', !!board.value?.participante || gm.value], ['fog', 'fog', 'Niebla (N)', gm.value], ['add', 'addfig', 'Añadir figuras (A): haz clic en una casilla', gm.value && !!board.value?.combate_id],
] as [Mode, string, string, boolean][]).filter((t) => t[3]))
const SHAPES: [Shape | 'borrar', string, string][] = [['libre', 'free', 'A mano alzada'], ['linea', 'line', 'Línea'], ['flecha', 'arrow', 'Flecha'], ['circulo', 'circle', 'Círculo'], ['cuadrado', 'square', 'Cuadrado'], ['borrar', 'erase', 'Borrar']]
function show(k: typeof side.value) { side.value = k; panel.value = true; if (k === 'rolls') news.value = false }
function place(t: Template | null) { template.value = t; deal.value = null; mode.value = t ? 'place' : 'hand' }
function hold(pile: number, card: number, name: string) { const off = deal.value?.pile === pile && deal.value.card === card; template.value = null; deal.value = off ? null : { pile, card, name }; mode.value = off ? 'hand' : 'card' }
/** Los dos botones de arriba abren y cierran su apartado. */
const flip = (k: 'cards' | 'music') => { if (panel.value && side.value === k) panel.value = false; else show(k) }

// ---------- lo que pide el tablero ----------
const adding = ref<{ at: { x: number; y: number } | null } | null>(null), config = ref(false), ask = ref(false)
function select(ids: number[]) { s.pick(ids); ask.value = false; if (ids.length && panel.value) side.value = 'fig' }
function click(x: number, y: number) { if (mode.value === 'add') { adding.value = { at: { x, y } }; mode.value = 'hand' } else if (deal.value) { const d = deal.value; deal.value = null; mode.value = 'hand'; s.placeCard(d.pile, d.card, x, y) } else if (template.value) s.place(template.value, x, y) }
function pickMark(id: number) { marked.value = id; if (id && panel.value) side.value = 'marks' }
function pickCard(id: number) { s.held.value = id; if (id && panel.value) side.value = 'cards' }
function detail(id: number) { s.pick([id]); show('fig'); if (one.value?.puede_ver_ficha) setTimeout(() => { sheet.value = true }) }
function find(id: number) { const f = s.figs.value.find((x) => x.id === id), b = board.value; if (!f || !b || s.veiled(f)) return; const x = f.posX + (b.grid_ancho * f.tam) / 2, y = f.posY + (b.grid_alto * f.tam) / 2; map.value?.show(x, y); map.value?.ping(x, y) }
const chosen = computed(() => s.figs.value.filter((f) => sel.value.includes(f.id) && f.permiso))
async function remove() { ask.value = false; await s.remove(chosen.value) }
const me = () => board.value!.usuario_id
function measured(ini: Cell, fin: Cell) { map.value?.measure(me(), ini, fin); s.live.send({ evento: 'medir-distancia', usuario_id: me(), ini, fin }) }
function unmeasure() { map.value?.measure(me(), null); s.live.send({ evento: 'medir-distancia-borrar', usuario_id: me() }) }
function cancel() { if (mode.value !== 'hand') { mode.value = 'hand'; template.value = deal.value = null } else { s.pick([]); marked.value = s.held.value = 0; unmeasure() } ask.value = false }
const sync = () => { s.live.send({ evento: 'sincronizar-jugadores', ...map.value!.view() }); toast('Los demás ven ahora lo mismo que tú.') }
const step = (d: number) => { const n = turns.value[turns.value.indexOf(at.value) + d]; if (n !== undefined) s.goTurn(n) }
function keys(e: KeyboardEvent) {
  if (e.ctrlKey || e.metaKey || e.altKey || (e.target as HTMLElement).closest('input, textarea, select, [contenteditable], .veil')) return
  const m = ({ v: 'hand', m: 'measure', d: 'draw', n: 'fog', a: 'add' } as Record<string, Mode>)[e.key.toLowerCase()]
  if (m && TOOLS.value.some((t) => t[0] === m)) { e.preventDefault(); if (m === 'hand') { mode.value = 'hand'; template.value = deal.value = null } else use(m) }
}
watch(one, (f) => { if (!f && side.value === 'fig' && !sel.value.length) side.value = 'turn' })
const SIDES = [['fig', 'Figura'], ['turn', 'Turno'], ['rolls', 'Tiradas'], ['marks', 'Marcas'], ['boards', 'Tableros']] as const
</script>
<template>
  <div v-if="!board" class="empty"><template v-if="s.error.value"><h2>No se puede abrir el tablero</h2>{{ s.error.value }}<br /><button class="btn" @click="s.load(true)">Reintentar</button> <button class="btn quiet" @click="openWeb(`/tableros3/mostrar/${s.id}`, tab.title)">Abrir en la web</button></template><template v-else>Cargando el tablero…</template></div>
  <div v-else ref="root" class="wrap" @keydown="keys">
    <div class="bar">
      <h1 class="cut">{{ board.titulo }}</h1><span v-if="s.busy.value" class="soft">Actualizando…</span><span class="grow" />
      <div v-if="turns.length" class="row turn"><button class="ico" title="Turno anterior" aria-label="Turno anterior" :disabled="turns[0] === at" @click="step(-1)"><Icon n="back" /></button><button class="btn quiet" title="Ver el turno" @click="show('turn')">Turno {{ at }}<span v-if="turns.length > 1" class="soft"> de {{ turns.at(-1) }}</span></button><button class="ico" title="Turno siguiente" aria-label="Turno siguiente" :disabled="turns.at(-1) === at" @click="step(1)"><Icon n="next" /></button></div>
      <span class="grow" />
      <button class="ico" title="Alejar (−)" aria-label="Alejar" @click="map?.by(1 / 1.25)"><BoardIcon n="minus" /></button><button class="btn quiet z" title="Ver a tamaño real" @click="map?.by(1 / (map?.zoom ?? 1))">{{ Math.round((map?.zoom ?? 1) * 100) }} %</button><button class="ico" title="Acercar (+)" aria-label="Acercar" @click="map?.by(1.25)"><Icon n="plus" /></button><button class="ico" title="Ver el tablero entero (0)" aria-label="Ver el tablero entero" @click="map?.fit()"><BoardIcon n="fit" /></button>
      <button v-if="gm && s.up.value" class="ico" title="Mostrar a los demás lo mismo que ves tú" aria-label="Mostrar a los demás lo mismo que ves tú" @click="sync"><BoardIcon n="users" /></button>
      <button class="ico" title="Volver a cargar" aria-label="Volver a cargar" :disabled="s.busy.value" @click="s.load(true)"><Icon n="clock" /></button><button v-if="board.partida_id" class="ico" :class="{ on: panel && side === 'cards' }" title="Cartas" aria-label="Cartas" :aria-pressed="panel && side === 'cards'" @click="flip('cards')"><Icon n="cards" /></button><button class="ico" :class="{ on: panel && side === 'music' }" :title="playing ? 'Música: hay algo sonando' : 'Música'" :aria-label="playing ? 'Música: hay algo sonando' : 'Música'" :aria-pressed="panel && side === 'music'" @click="flip('music')"><Icon n="music" /><span v-if="playing" class="dot" /></button>
      <button class="ico" :class="{ on: panel }" title="Panel lateral" aria-label="Panel lateral" :aria-pressed="panel" @click="panel = !panel"><Icon n="panel" /></button>
    </div>
    <div class="body">
      <div class="stage">
        <BoardCanvas ref="map" :board="board" :figs="s.figs.value" :marks="s.marks.value" :strokes="s.strokes.value" :fog="s.fog.value" :pending="s.pending.value" :tool="tool" :sel="sel" :mark="marked" :cards="s.cards.value" :card-w="s.cardW.value" :card="s.held.value" :active="active" @card="pickCard" @move-card="s.moveCard"
          @select="select" @mark="pickMark" @open="detail" @move="s.move" @moving="(id, x, y) => s.live.send({ evento: 'figura-move', figura_id: id, posX: x, posY: y })" @move-mark="(id, x, y) => { const m = s.marks.value.find((q) => q.id === id); if (m) { s.live.send({ evento: 'marcador-move', marcador_id: id, posX: x, posY: y }); s.setMark(m, { posX: x, posY: y }, false) } }" @moving-mark="(id, x, y) => s.live.send({ evento: 'marcador-move', marcador_id: id, posX: x, posY: y })"
          @stroke="s.addStroke" @erase="s.erase" @paint="s.paint" @place="click" @measure="measured" @unmeasure="unmeasure" @ping="(x, y) => s.live.send({ evento: 'emitir-punto', x, y })" @cancel="cancel" @remove="chosen.length && (ask = true)" />
        <div class="dock tools" role="toolbar" aria-label="Herramientas" aria-orientation="vertical"><button v-for="[k, i, t] in TOOLS" :key="k" class="ico" :class="{ on: mode === k }" :title="t" :aria-label="t" :aria-pressed="mode === k" @click="k === 'hand' ? ((mode = 'hand'), (template = null), (deal = null)) : use(k)"><BoardIcon :n="i" /></button><button class="ico" :class="{ on: mode === 'place' }" title="Marcadores" aria-label="Marcadores" @click="show('marks')"><BoardIcon n="pin" /></button><button v-if="gm" class="ico" title="Configurar el tablero" aria-label="Configurar el tablero" @click="config = true"><Icon n="gear" /></button></div>

        <div v-if="mode === 'draw'" class="dock opts" role="group" aria-label="Opciones de dibujo">
          <span v-if="!canDraw">Dirección tiene bloqueado el dibujo.</span>
          <template v-else><button v-for="[k, i, t] in SHAPES" :key="k" class="ico" :class="{ on: pen.shape === k }" :title="t" :aria-label="t" :aria-pressed="pen.shape === k" @click="pen.shape = k"><BoardIcon :n="i" /></button><template v-if="pen.shape !== 'borrar'"><input v-model="pen.color" type="color" aria-label="Color" title="Color" /><label class="row" title="Grosor"><input v-model.number="pen.width" type="range" min="1" max="10" aria-label="Grosor" style="width: 80px" />{{ pen.width }}</label><label v-if="pen.shape === 'circulo' || pen.shape === 'cuadrado'" class="c"><input v-model="pen.fill" type="checkbox" />Relleno</label></template></template>
          <button v-if="gm" class="btn" :title="s.locked.value ? 'Ahora solo dibuja dirección' : 'Ahora pueden dibujar todos'" :aria-pressed="!s.locked.value" @click="s.lock(!s.locked.value)"><BoardIcon :n="s.locked.value ? 'lock' : 'unlock'" />{{ s.locked.value ? 'Permitir a los jugadores' : 'Bloquear a los jugadores' }}</button>
        </div>
        <div v-else-if="mode === 'fog' && gm" class="dock opts" role="group" aria-label="Opciones de niebla">
          <label class="c"><input type="checkbox" :checked="!!s.fog.value?.activa" :disabled="!s.fog.value" @click.prevent="s.setFog(!s.fog.value?.activa)" />Niebla en este turno</label>
          <template v-if="s.fog.value?.activa"><div class="seg"><button v-for="[k, t] in ([['descubrir', 'Descubrir'], ['cubrir', 'Cubrir']] as const)" :key="k" :class="{ on: veil.mode === k }" @click="veil.mode = k">{{ t }}</button></div><button class="ico" :class="{ on: veil.shape === 'cuadrado' }" title="Pincel cuadrado" aria-label="Pincel cuadrado" @click="veil.shape = 'cuadrado'"><BoardIcon n="square" /></button><button class="ico" :class="{ on: veil.shape === 'circulo' }" title="Pincel redondo" aria-label="Pincel redondo" @click="veil.shape = 'circulo'"><BoardIcon n="circle" /></button><label class="row">{{ veil.shape === 'circulo' ? 'Diámetro' : 'Ancho' }}<input v-model.number="veil.w" type="number" min="1" class="field" /></label><label v-if="veil.shape === 'cuadrado'" class="row">Alto<input v-model.number="veil.h" type="number" min="1" class="field" /></label><label class="c"><input v-model="veil.snap" type="checkbox" />Por casillas</label></template><span v-else class="soft">Al activarla se tapa todo el tablero.</span>
        </div>
        <div v-else-if="mode === 'measure'" class="dock opts">Arrastra de una casilla a otra.</div><div v-else-if="mode === 'add'" class="dock opts">Haz clic en la casilla donde quieras las figuras.<button class="btn" @click="adding = { at: null }; mode = 'hand'">Sin elegir casilla</button></div><div v-else-if="template" class="dock opts">Haz clic para colocar «{{ template.descripcion }}».<button class="btn" @click="place(null)">Terminar</button></div><div v-else-if="deal" class="dock opts">Haz clic donde quieras poner «{{ deal.name }}».<button class="btn" @click="cancel">Cancelar</button></div>

        <div v-if="ask && chosen.length" class="dock ask" role="alertdialog" aria-label="Confirmar">¿Quitar del tablero {{ chosen.length === 1 ? chosen[0].descripcionCompleta : `${chosen.length} figuras` }}?<button class="btn danger" @vue:mounted="$event.el.focus()" @click="remove" @keydown.esc="ask = false">Quitar</button><button class="btn quiet" @click="ask = false">Cancelar</button></div>
        <!-- Siempre montada: la música no se corta al mirar otra cosa. -->
        <BoardMusic ref="tune" :s="s" :host="host" :active="active" @news="playing = $event" />
      </div>
      <aside v-if="panel" class="aside" aria-label="Panel del tablero">
        <div class="bar"><div class="seg grow"><button v-for="[k, t] in SIDES" :key="k" :class="{ on: side === k }" :aria-pressed="side === k" @click="show(k)">{{ t }}<span v-if="k === 'rolls' && news" class="dot" title="Hay tiradas nuevas" /></button></div></div>
        <div class="scroll">
          <template v-if="side === 'fig'"><BoardFigure v-if="one" v-model:sheet="sheet" :s="s" :f="one" @remove="ask = true" @show="find" /><template v-else-if="sel.length"><strong>{{ sel.length }} figuras elegidas</strong><p class="hint" style="margin: 8px 0">Arrastra una para moverlas todas, o usa las flechas.</p><button v-if="chosen.length" class="btn danger" @click="ask = true"><Icon n="trash" />Quitar del tablero</button></template><p v-else class="empty">Elige una figura para ver sus datos. Con Mayúsculas y arrastrando eliges varias.</p></template>
          <BoardTurn v-else-if="side === 'turn'" :s="s" @show="find" @add="adding = { at: null }" />
          <BoardRolls v-else-if="side === 'rolls'" :s="s" :bump="bump" :active="active" />
          <BoardMarks v-else-if="side === 'marks'" :s="s" :placing="template?.id ?? 0" @place="place" />
          <BoardCards v-else-if="side === 'cards'" :s="s" :active="active && panel" :placing="deal ? `${deal.pile}_${deal.card}` : ''" @place="hold" />
          <BoardList v-else-if="side === 'boards'" :s="s" :tab="tab" @config="config = true" />
          <div v-else ref="host" />
        </div>
      </aside>
    </div>
    <BoardAdd v-if="adding" :s="s" :at="adding.at" @close="adding = null" />
    <BoardConfig v-if="config" :game="board.partida_id" :board="board" @close="config = false" @saved="config = false; s.readBoard(true); s.live.send({ evento: 'sincronizar' })" />
  </div>
</template>
<style scoped>
.wrap { display: flex; flex-direction: column; flex: 1; min-height: 0 } .body { flex: 1; display: grid; grid-template-columns: minmax(0, 1fr) auto; min-height: 0 } .stage { position: relative; background: var(--bg); min-width: 0 } .aside { width: 330px; background: var(--main) } .aside .bar { padding: 8px } .aside .seg button { padding-inline: 3px }
.z { min-width: 62px; justify-content: center; font-variant-numeric: tabular-nums } .turn { gap: 0 }
.dock { position: absolute; background: var(--raise); border: 1px solid var(--line); border-radius: 10px; box-shadow: 0 4px 14px #0003; display: flex; align-items: center; gap: 4px; padding: 5px } .tools { left: 10px; top: 10px; flex-direction: column } .opts { left: 60px; top: 10px; right: 10px; width: fit-content; max-width: calc(100% - 70px); flex-wrap: wrap; gap: 8px; padding: 6px 10px } .opts .field { width: 58px; padding: 4px 6px } .opts input[type='color'] { width: 30px; height: 26px; padding: 0; border: 0; background: none } .ask { left: 50%; bottom: 18px; transform: translateX(-50%); padding: 10px 14px; gap: 10px }
.dot { display: inline-block; width: 7px; height: 7px; border-radius: 50%; background: var(--alert); margin-left: 4px }
</style>
