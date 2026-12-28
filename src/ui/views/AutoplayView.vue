<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, reactive, ref, watch } from 'vue'
import AutorolFrame from '../components/AutorolFrame.vue'
import Icon from '../components/Icon.vue'
import Prose from '../components/Prose.vue'
import { api } from '../lib/api'
import { change, onceActive, read } from '../lib/autorol'
import { abs, text } from '../lib/sanitize'
import { attempt, open, saveLayout, toast, type Tab } from '../lib/store'
import { look as appearance } from '../lib/look'
import { rankBy, debounce } from '../lib/util'

const p = defineProps<{ tab: Tab; active: boolean }>()
const id = Number(p.tab.ref), key = `autorol:play:${id}`
interface Step { scene: number; title: string; html: string; choice: string }
const info = ref<any>(null), frames = ref<any[]>([]), log = ref<Step[]>([]), error = ref(''), busy = ref(0), loading = ref(false), pending = ref(false)
const panel = ref<'' | 'log' | 'vars'>(''), look = ref(false), menu = ref(false), ask = ref<'' | 'restart' | 'back' | 'publish'>(''), old = ref<number>(-1), box = ref<HTMLElement>()
const vars = ref<any[]>([]), varError = ref(''), varFind = ref('')
const vFocus = { mounted: (e: HTMLElement) => e.focus() }
const read0 = { w: 720, face: 'read', justify: false, back: true }, prefs = reactive({ ...read0 }), size = ref(17)

const flat = (l: any[]): any[] => l.flatMap((f) => [f, ...flat(f.frames ?? [])])
const all = computed(() => flat(frames.value)), main = computed(() => all.value.find((f) => f.escena && !f.escena.control) ?? all.value[0]), debug = computed(() => panel.value === 'vars')
const options = computed(() => all.value.filter((f) => !f.escena?.control && (frames.value.length === 1 || Number(f.ancho))).flatMap((f) => (f.textos ?? []).flatMap((t: any) => (t.enlaces ?? []).filter((l: any) => l.activo).map((l: any) => ({ frame: f.id, link: l })))))
const keys = computed(() => new Map(options.value.slice(0, 9).map((o, i) => [`${o.frame}:${o.link.id}`, i + 1])))
const ended = computed(() => !!frames.value.length && !loading.value && !options.value.length), death = computed(() => all.value.some((f) => f.escena?.tipo === 'M'))
const game = computed(() => main.value?.partida_id ?? info.value?.partidaId), story = computed(() => info.value?.historia)
const canRestart = computed(() => !story.value?.multijugador || story.value?.puedeEditar)

const keep = () => { api.setPref(key, { info: info.value, frames: frames.value, log: log.value, at: Date.now() }).catch(() => {}) }
async function play(o: Record<string, unknown> = {}) {
  loading.value = true; error.value = ''
  try {
    const r = await change('play', id, o)
    if (r?.error || !Array.isArray(r?.frames)) throw new Error(r?.error || 'La web no ha devuelto la escena.')
    frames.value = r.frames; pending.value = false; keep()
    if (panel.value === 'vars') loadVars()
    return true
  } catch (e: any) { error.value = e.message; return false } finally { loading.value = false }
}
async function start() {
  const [saved, style, s] = await Promise.all([api.pref(key), api.pref('autorol:read'), api.pref('size')])
  Object.assign(prefs, style); size.value = s ?? 17
  if (saved) { info.value = saved.info; frames.value = saved.frames ?? []; log.value = saved.log ?? [] } // lo último leído, al instante
  if (!saved?.info || Date.now() - saved.at > 86_400_000) loadInfo()
  const scene = Number(p.tab.q) || 0
  if (scene) { p.tab.q = undefined; saveLayout(); await play({ scene }); return top() }
  await play({ quiet: true })
  if (!saved) await untouched()
}
async function loadInfo() {
  try { const r = await change('info', id); if (r.error || !r.historia) throw new Error(r.error || 'No se ha encontrado la historia.'); info.value = r; p.tab.title = r.historia.titulo; saveLayout(); keep() } catch (e: any) { if (!frames.value.length) error.value = e.message }
}
/**
 * La carga silenciosa no aplica las consecuencias de la escena. En una partida recién creada eso
 * dejaría sin sus valores iniciales a quien empieza: si todo sigue a cero, se carga como es debido.
 */
async function untouched() {
  if (!all.value.some((f) => (f.textos ?? []).some((t: any) => t.consecuencias?.length))) return
  const v = await read(`partida/get-variables-test/${game.value}`).catch(() => null)
  if (v?.variables?.length && v.variables.every((x: any) => !Number(x.valor) && !(typeof x.valor === 'string' && x.valor.trim() && x.valor !== '0'))) await play()
}
onceActive(p, start)
// Probar desde el editor reutiliza esta pestaña con otra escena de partida.
watch(() => p.tab.q, (q) => { const scene = Number(q); if (scene && !busy.value) { p.tab.q = undefined; saveLayout(); play({ scene }).then(top) } })

const snap = (choice: string): Step => ({ scene: main.value?.escena?.id ?? 0, title: main.value?.escena?.titulo ?? '', choice, html: all.value.flatMap((f) => (f.textos ?? []).filter((t: any) => t.contenido && t.online !== false).map((t: any) => t.contenido)).join('\n').slice(0, 60_000) })
async function follow(frame: number, link: any) {
  if (busy.value || loading.value) return
  busy.value = link.id; error.value = ''
  try {
    const step = snap(text(link.texto))
    await change('follow', frame, link.id)
    log.value = [...log.value, step].slice(-60); pending.value = true
    if (await play()) await top()
  } catch (e: any) { toast(e.message, true) } finally { busy.value = 0 }
}
const retry = () => (pending.value ? play().then((ok) => { if (ok) top() }) : frames.value.length ? play({ quiet: true }) : (loadInfo(), play({ quiet: true })))
async function restart() { ask.value = ''; if (await play({ restart: true })) { log.value = []; keep(); top() } }
async function goBack(i: number) {
  ask.value = ''; old.value = -1
  const s = log.value[i]
  if (s?.scene && (await play({ scene: s.scene }))) { log.value = log.value.slice(0, i); keep(); top() }
}
const target = ref(0), askBack = (i: number) => { target.value = i; ask.value = 'back' }
async function publish() { ask.value = ''; const r = await attempt(change('publish', game.value)); if (r) toast(r.mensaje || 'Publicado.') }
const top = async () => { await nextTick(); box.value?.scrollTo({ top: 0 }); box.value?.focus({ preventScroll: true }) }

async function loadVars() { varError.value = ''; try { vars.value = (await read(`partida/get-variables-test/${game.value}`)).variables ?? [] } catch (e: any) { varError.value = e.message } }
const show = (v: 'log' | 'vars') => { panel.value = panel.value === v ? '' : v; menu.value = false; if (panel.value === 'vars') loadVars() }
const shown = computed(() => rankBy(vars.value, varFind.value, v => v.nombre || v.variable, v => v.variable, undefined, appearance.scene.approximate))
async function setVar(v: any, e: Event) { const el = e.target as HTMLInputElement, was = v.valor; if (el.value === String(was ?? '')) return; if (await attempt(change('setVariable', game.value, v.variable, el.value).then(() => true))) { v.valor = el.value; play({ quiet: true }) } else el.value = String(was ?? '') }

const savePrefs = debounce(() => { api.setPref('autorol:read', { ...prefs }) }, 400), saveSize = debounce(() => { api.setPref('size', size.value) }, 400)
watch(prefs, savePrefs)
const setSize = () => { size.value = Number(size.value); document.documentElement.style.setProperty('--size', `${size.value}px`); saveSize() }
function press(e: KeyboardEvent) {
  if (!p.active || e.ctrlKey || e.metaKey || e.altKey || (e.target as HTMLElement).closest?.('input, textarea, select, [contenteditable]')) return
  if (e.key === 'Escape') { look.value = menu.value = false; ask.value = ''; return }
  if (ask.value || document.querySelector('.veil')) return
  const o = /^[1-9]$/.test(e.key) && options.value[Number(e.key) - 1]
  if (o) { e.preventDefault(); follow(o.frame, o.link) }
}
onMounted(() => addEventListener('keydown', press)); onUnmounted(() => removeEventListener('keydown', press))
const FACES: [string, string][] = [['read', 'Con serifa'], ['ui', 'Sin serifa']], WIDTHS: [number, string][] = [[600, 'Estrecho'], [720, 'Medio'], [920, 'Ancho']]
</script>
<template>
  <div class="bar">
    <button class="ico" title="Todas las historias" aria-label="Todas las historias" @click="open({ kind: 'autorol', title: 'Autorol' })"><Icon n="book" /></button>
    <h1 class="cut grow">{{ story?.titulo ?? tab.title }}</h1>
    <button v-if="log.length" class="btn quiet" title="Volver a la escena anterior" :disabled="!!busy || loading" @click="askBack(log.length - 1)"><Icon n="back" />Volver</button>
    <button class="btn quiet" :aria-pressed="panel === 'log'" @click="show('log')"><Icon n="clock" />Recorrido</button>
    <button class="ico" :class="{ on: look }" title="Ajustes de lectura" aria-label="Ajustes de lectura" :aria-expanded="look" @click="look = !look; menu = false"><Icon n="eye" /></button>
    <button class="ico" :class="{ on: menu }" title="Más opciones" aria-label="Más opciones" :aria-expanded="menu" @click="menu = !menu; look = false"><Icon n="list" /></button>
    <div v-if="look" class="pop">
      <label class="f">Tamaño del texto<input v-model="size" type="range" min="14" max="23" @input="setSize" /></label>
      <div class="f"><span>Ancho</span><div class="seg"><button v-for="[v, t] in WIDTHS" :key="v" :class="{ on: prefs.w === v }" @click="prefs.w = v">{{ t }}</button></div></div>
      <div class="f"><span>Letra</span><div class="seg"><button v-for="[v, t] in FACES" :key="v" :class="{ on: prefs.face === v }" @click="prefs.face = v">{{ t }}</button></div></div>
      <label class="c"><input v-model="prefs.justify" type="checkbox" />Texto justificado</label>
      <label v-if="story?.fondo" class="c"><input v-model="prefs.back" type="checkbox" />Imagen de fondo de la historia</label>
    </div>
    <div v-if="menu" class="pop acts" @click="menu = false">
      <button v-if="canRestart" class="btn quiet" @click="ask = 'restart'">Empezar de nuevo</button>
      <button class="btn quiet" @click="open({ kind: 'autorol', title: 'Autorol', ref: `/autorol/detalle/${id}` })">Ver la ficha de la historia</button>
      <button class="btn quiet" @click="show('vars')">{{ debug ? 'Ocultar variables' : 'Ver variables (desvela la trama)' }}</button>
      <button v-if="story?.partidasRPE?.includes(info?.partidaId)" class="btn quiet" @click="ask = 'publish'">Publicar el relato de la partida</button>
      <button v-if="story?.puedeEditar" class="btn quiet" @click="open({ kind: 'autoedit', ref: id, title: story.titulo })">Editar la historia</button>
    </div>
  </div>
  <div class="read" :style="prefs.back && story?.fondo ? { backgroundImage: `linear-gradient(color-mix(in srgb, var(--main) 90%, transparent) 0 0), url(${JSON.stringify(abs(story.fondo))})` } : {}">
    <div ref="box" class="scroll body" tabindex="-1" :style="{ '--face': prefs.face === 'ui' ? 'var(--ui)' : 'var(--read)' }">
      <div class="prog" :class="{ go: loading || busy }" role="progressbar" aria-label="Cargando la escena" />
      <main class="col" :class="{ wide: frames.length > 1, justify: prefs.justify }" :style="{ maxWidth: `${frames.length > 1 ? 1200 : prefs.w}px` }" aria-live="polite" :aria-busy="loading">
        <header v-if="!log.length && story && frames.length" class="cover"><img v-if="story.portada && !story.portada.includes('sin_portada')" :src="abs(story.portada)" alt="" /><div><h2>{{ story.titulo }}</h2><p class="soft">{{ story.autores?.map((a: any) => a.username).join(', ') }}</p></div></header>
        <div v-if="error" class="note err" role="alert"><p>{{ error }}</p><button class="btn" :disabled="loading" @click="retry">Reintentar</button></div>
        <p v-if="!frames.length && loading" class="empty">Abriendo la historia…</p>
        <p v-else-if="!frames.length && !error" class="empty">Esta historia todavía no tiene ninguna escena que mostrar.</p>
        <div :key="main?.escena?.id" class="scene-in" :class="{ frames: frames.length > 1 }"><AutorolFrame v-for="f in frames" :key="f.id" :frame="f" :solo="frames.length === 1" :debug="debug" :busy="busy" :keys="keys" @follow="follow" /></div>
        <footer v-if="ended && !error" class="end"><h2>{{ death ? 'Has muerto' : 'Fin' }}</h2><p class="soft">{{ log.length ? `Has pasado por ${log.length + 1} escenas.` : 'Aquí no hay más opciones.' }}</p><div class="row"><button v-if="canRestart" class="btn main" :disabled="loading" @click="restart">Empezar de nuevo</button><button v-if="log.length" class="btn" :disabled="loading" @click="askBack(log.length - 1)">Volver a la escena anterior</button></div></footer>
      </main>
    </div>
    <aside v-if="panel" class="aside">
      <div class="bar"><h1 class="grow">{{ panel === 'log' ? 'Recorrido' : 'Variables' }}</h1><button class="ico" title="Cerrar panel" aria-label="Cerrar panel" @click="panel = ''"><Icon n="x" /></button></div>
      <div v-if="panel === 'log'" class="scroll"><p v-if="!log.length" class="empty">Aquí verás las escenas por las que pases, para releerlas o volver a ellas.</p>
        <div v-for="(s, i) in log" :key="i" class="st"><button class="sc" :aria-expanded="old === i" @click="old = old === i ? -1 : i"><span class="grow"><strong class="cut" style="display: block">{{ s.title }}</strong><small>Elegiste: {{ s.choice || 'continuar' }}</small></span></button><template v-if="old === i"><Prose class="old" :html="s.html" /><button class="btn" :disabled="loading" @click="askBack(i)">Volver a esta escena</button></template></div>
        <p v-if="log.length" class="hint" style="padding: 8px">El recorrido se guarda en este equipo; la partida, en la web.</p></div>
      <div v-else class="scroll"><input v-model="varFind" class="field" placeholder="Buscar variable" aria-label="Buscar variable" /><p v-if="varError" class="note" role="alert">{{ varError }}</p><p v-else-if="!vars.length" class="empty">Esta partida no usa variables.</p>
        <label v-for="v in shown" :key="v.variable" class="c var"><span class="grow cut" :title="v.variable">{{ v.nombre || v.variable }}</span><input class="field" :value="v.valor" :aria-label="`Valor de ${v.nombre || v.variable}`" @change="setVar(v, $event)" /></label></div>
    </aside>
  </div>
  <div v-if="ask" class="veil" @click.self="ask = ''" @keydown.esc="ask = ''"><div class="modal" role="alertdialog" aria-modal="true" style="width: min(460px, 92vw)">
    <template v-if="ask === 'restart'"><h2>¿Empezar de nuevo?</h2><p>Se perderá la partida actual, con sus decisiones y variables.</p></template>
    <template v-else-if="ask === 'publish'"><h2>¿Publicar el relato?</h2><p>Lo que has jugado será visible para otras personas en la web.</p></template>
    <template v-else><h2>¿Volver a «{{ log[target]?.title }}»?</h2><p>La web no deshace lo que ya haya cambiado en la partida: si esta historia lleva la cuenta de objetos o puntos, pueden quedar repetidos.</p></template>
    <div class="row" style="margin-top: 18px; justify-content: flex-end"><button class="btn quiet" @click="ask = ''">Cancelar</button><button v-focus class="btn main" @click="ask === 'restart' ? restart() : ask === 'publish' ? publish() : goBack(target)">{{ ask === 'restart' ? 'Empezar de nuevo' : ask === 'publish' ? 'Publicar' : 'Volver' }}</button></div></div></div>
</template>
<style scoped>
.bar { position: relative } .pop { position: absolute; right: 14px; top: 100%; z-index: 20; background: var(--raise); border: 1px solid var(--line); border-radius: 12px; box-shadow: var(--shadow); padding: 14px; width: 270px; display: grid; gap: 12px } .pop.acts { padding: 6px; gap: 0 } .pop .f { display: grid; gap: 4px; font-weight: 500 } .pop input { accent-color: var(--accent) }
.read { flex: 1; min-height: 0; display: grid; grid-template-columns: minmax(0, 1fr) auto; background-size: cover; background-position: center } .body { outline: none; position: relative }
.col { margin: 0 auto; padding: 34px 28px 90px; width: 100% } .col :deep(.prose) { font-family: var(--face); line-height: 1.7 } .col.justify :deep(.prose) { text-align: justify; hyphens: auto }
.frames { display: grid; grid-template-columns: repeat(12, minmax(0, 1fr)); gap: 14px; align-items: start } .scene-in { animation: in .18s ease-out } @keyframes in { from { opacity: 0; transform: translateY(6px) } }
.cover { display: flex; gap: 18px; align-items: center; margin-bottom: 26px; padding-bottom: 20px; border-bottom: 1px solid var(--line) } .cover img { width: 84px; height: 112px; object-fit: cover; border-radius: 9px } .cover h2 { font-size: 22px; letter-spacing: -.01em }
.prog { position: sticky; top: 0; height: 2px; z-index: 5; margin-bottom: -2px } .prog.go { background: linear-gradient(90deg, transparent, var(--accent), transparent) 0 0/40% 100% no-repeat; animation: run 1s linear infinite } @keyframes run { from { background-position: -60% 0 } to { background-position: 160% 0 } }
.end { margin-top: 34px; padding-top: 22px; border-top: 1px solid var(--line); text-align: center } .end h2 { font: 600 22px var(--read) } .end .row { justify-content: center; margin-top: 14px } .err { display: flex; align-items: center; justify-content: space-between; gap: 12px; margin: 0 0 18px; border: 1px solid var(--bad) }
.st { border-bottom: 1px solid var(--line); padding: 4px 0 } .st .btn { margin: 0 8px 10px } .sc span { min-width: 0 } .sc small { white-space: normal } .old { font-size: 14px; padding: 6px 8px 12px } .var { padding: 5px 2px } .var .field { width: 90px } .aside { background: var(--main) }
</style>
