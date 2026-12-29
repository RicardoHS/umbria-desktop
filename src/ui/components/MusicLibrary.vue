<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue'
import { act, api, on as subscribe } from '../lib/api'
import { clock, nextTrack, trackMark, youtubeId } from '../lib/play-annex'
import { attempt, open, state, toast, useCached } from '../lib/store'
import { debounce } from '../lib/util'
import Icon from './Icon.vue'
import PlayAsk from './PlayAsk.vue'

/** Música de la partida con su reproductor: ficheros en `<audio>` y YouTube en su versión sin rastreo. Con `pick`, sirve para insertar una pista en un mensaje. */
const p = withDefaults(defineProps<{ game: number; active?: boolean; pick?: boolean }>(), { active: true })
const emit = defineEmits<{ insert: [string] }>()
const player = computed(() => {
  const role = state.games.find(g => g.id === p.game)?.role
  return role === 'jugador' || role === 'vip'
})
const lib = useCached(() => player.value ? null : `/musica/api/partida/${p.game}/biblioteca`, 300_000)
const lists = ref<any[]>([]), gm = computed(() => !!lib.data.value?.dirige), shown = ref(0), busy = ref(false)
watch(lib.data, (d) => { lists.value = JSON.parse(JSON.stringify(d?.playlists ?? [])); if (!lists.value.some((l) => l.id === shown.value)) shown.value = lists.value[0]?.id ?? 0 })
watch(() => [p.active, p.game, player.value], () => { if (p.active) lib.load() }, { immediate: true })
const shared = ref<Awaited<ReturnType<typeof api.sharedMusic>>>([])
watch([() => p.active, () => p.game, player, lib.error, lib.data], (_, __, cleanup) => {
  shared.value = []
  if (!p.active || (!player.value && !lib.error.value && !lib.data.value) || lists.value.some(l => l.pistas?.length)) return
  let stale = false
  const refresh = async () => {
    const tracks = await api.sharedMusic(p.game).catch(() => [])
    if (!stale) shared.value = tracks
  }
  const queue = debounce(refresh, 400)
  const off = subscribe('chronology:' + p.game, queue)
  cleanup(() => { stale = true; off(); queue.cancel() })
  refresh()
}, { immediate: true })
async function publicTrack(id: number, add = false) {
  const result = await attempt(api.fresh(`/musica/api/pista/${id}`))
  if (!result?.pista) return
  const t = { ...result.pista, id }
  if (add) emit('insert', trackMark(t))
  else play(-1, t)
}
const cur = computed(() => lists.value.find((l) => l.id === shown.value))
async function run<T>(f: () => Promise<T>) { if (busy.value) return; busy.value = true; try { return await attempt(f()) } finally { busy.value = false } }
const call = (k: string, ...a: unknown[]) => act(`play.${k}`, p.game, ...a)

// ---------- reproductor ----------
const now = ref<{ list: number; track: any } | null>(null), on = ref(false), pos = ref(0), len = ref(0), fail = ref(''), vol = ref(80), audio = ref<HTMLAudioElement>(), frame = ref<HTMLIFrameElement>()
const direct = ref(false)
/** El audio necesita la sesión: lo sirve la propia aplicación. Si no puede, se prueba la dirección de la web. */
const src = computed(() => (now.value ? (direct.value ? `https://www.comunidadumbria.com/musica/api/pista/${now.value.track.id}/audio` : `app://umbria/_audio/${now.value.track.id}`) : ''))
const yt = computed(() => (now.value?.track.tipo === 'youtube' ? `https://www.youtube-nocookie.com/embed/${encodeURIComponent(now.value.track.youtube_id)}?autoplay=1&enablejsapi=1&rel=0&playsinline=1` : ''))
const tell = (func: string, ...args: unknown[]) => frame.value?.contentWindow?.postMessage(JSON.stringify({ event: 'command', func, args }), 'https://www.youtube-nocookie.com')
async function play(list: number, track: any) {
  if (now.value?.track.id === track.id && !fail.value) return toggle()
  fail.value = ''; pos.value = 0; len.value = track.duracion_ms ?? 0; direct.value = false
  now.value = null; await nextTick(); now.value = { list, track }; on.value = true
}
function toggle() { if (!now.value) return; if (yt.value) tell(on.value ? 'pauseVideo' : 'playVideo'); else if (audio.value) { if (on.value) audio.value.pause(); else audio.value.play().catch(() => {}) } }
const stop = () => { now.value = null; on.value = false }
function ended() {
  const l = lists.value.find((x) => x.id === now.value?.list), n = l && nextTrack(l, now.value!.track.id)
  on.value = false
  if (n) { fail.value = ' '; play(l.id, n) }
}
const step = (d: number) => { const l = lists.value.find((x) => x.id === now.value?.list), i = l?.pistas.findIndex((x: any) => x.id === now.value!.track.id) ?? -1, t = l?.pistas[i + d]; if (t) play(l.id, t) }
function broken() { if (!direct.value) { direct.value = true; return } fail.value = 'No se puede reproducir esta pista.'; on.value = false }
watch(vol, (v) => { if (audio.value) audio.value.volume = v / 100; tell('setVolume', v) })
// El reproductor de YouTube avisa de su estado con mensajes; sin ellos no se sabría cuándo pasar a la siguiente.
function heard(e: MessageEvent) {
  if (e.origin !== 'https://www.youtube-nocookie.com' || e.source !== frame.value?.contentWindow || typeof e.data !== 'string') return
  let d: any
  try { d = JSON.parse(e.data) } catch { return }
  if (d.event === 'onError') { fail.value = 'YouTube no permite reproducir este vídeo aquí.'; on.value = false }
  const i = d.info
  if (d.event !== 'infoDelivery' && d.event !== 'initialDelivery') return
  if (typeof i?.currentTime === 'number') pos.value = i.currentTime * 1000
  if (typeof i?.duration === 'number' && i.duration) len.value = i.duration * 1000
  if (i?.playerState === 1) on.value = true
  if (i?.playerState === 2) on.value = false
  if (i?.playerState === 0 && on.value) ended()
}
addEventListener('message', heard)
onBeforeUnmount(() => removeEventListener('message', heard))
const hello = () => { frame.value?.contentWindow?.postMessage(JSON.stringify({ event: 'listening', id: 1 }), 'https://www.youtube-nocookie.com'); tell('setVolume', vol.value) }

// ---------- edición ----------
const name = ref<{ id: number; title: string } | null>(null), add = ref<{ title: string; url: string } | null>(null), files = ref<{ rows: any[]; page: number; pages: number; q: string } | null>(null), error = ref('')
const saveList = () => run(async () => {
  const n = name.value!, t = n.title.trim()
  if (n.id) { await call('nameList', n.id, t); lists.value.find((l) => l.id === n.id).titulo = t } else { const r = await call('newList', t); lists.value.push({ pistas: [], ...r.playlist }); shown.value = r.playlist.id }
  name.value = null
})
const killList = (l: any) => run(async () => { await call('delList', l.id); lists.value = lists.value.filter((x) => x !== l); shown.value = lists.value[0]?.id ?? 0; if (now.value?.list === l.id) stop() })
const mode = (l: any) => run(async () => { const m = l.modo === 'secuencial' ? 'manual' : 'secuencial'; await call('listMode', l.id, m); l.modo = m })
const loop = (l: any) => run(async () => { await call('listLoop', l.id, !l.repetir); l.repetir = !l.repetir })
async function addTrack(t: any) {
  busy.value = true; error.value = ''
  try { const r = await call('newTrack', cur.value.id, t); cur.value.pistas.push(r.pista); add.value = null; files.value = null } catch (e: any) { error.value = e.message } finally { busy.value = false }
}
function addYt() { const id = youtubeId(add.value!.url); if (!id) { error.value = 'No reconozco ese vídeo. Pega su dirección de YouTube.'; return } addTrack({ title: add.value!.title.trim() || 'Pista', youtube: id }) }
const own = computed(() => (files.value?.rows ?? []).filter((x) => x.tipo === 'fichero' && /^(mp3|ogg|wav|m4a)$/i.test(x.formato ?? x.nombre?.split('.').pop() ?? '')))
async function browse(page = 1, q = files.value?.q ?? '') {
  error.value = ''
  try { const r = await api.fresh(`/ficheros/api/gestor?pagina=${page}&todos=1${q ? `&buscar=${encodeURIComponent(q)}` : ''}`); files.value = { rows: r.filas ?? [], page: r.pagina ?? page, pages: r.paginas ?? 1, q } } catch (e: any) { error.value = e.message }
}
const killTrack = (t: any) => run(async () => { await call('delTrack', t.id); cur.value.pistas = cur.value.pistas.filter((x: any) => x.id !== t.id); if (now.value?.track.id === t.id) stop() })
const flag = (t: any, k: 'repetir' | 'publica') => run(async () => { await call(k === 'repetir' ? 'trackLoop' : 'trackPublic', t.id, !t[k]); t[k] = !t[k] })
const toList = (t: any, e: Event) => { const to = Number((e.target as HTMLSelectElement).value); if (to) run(async () => { await call('moveTrack', t.id, to); cur.value.pistas = cur.value.pistas.filter((x: any) => x.id !== t.id); lists.value.find((l) => l.id === to).pistas.push(t) }) }
// Subir una pista varios puestos son varias pulsaciones y un solo guardado.
const saveOrder = debounce((id: number, ids: number[]) => { attempt(call('orderTracks', id, ids)) }, 800)
function shift(i: number, to: number) { const l = cur.value, [t] = l.pistas.splice(i, 1); l.pistas.splice(to, 0, t); saveOrder(l.id, l.pistas.map((x: any) => x.id)) }
/** En un mensaje solo suenan las pistas públicas. */
const insert = (t: any) => run(async () => { if (!t.publica && gm.value) { await call('trackPublic', t.id, true); t.publica = true; toast('La pista ahora es pública para que puedan oírla.') } emit('insert', trackMark(t)) })
let from = -1
</script>
<template>
  <div class="mu">
    <p v-if="player" class="hint">Solo dirección gestiona la biblioteca. Puedes escuchar las pistas públicas compartidas en los mensajes de la partida.</p>
    <p v-else-if="lib.error.value && !lib.data.value" class="note" role="status">{{ lib.error.value }}<br /><button class="btn" @click="lib.load()">Reintentar</button></p>
    <p v-else-if="!lib.data.value" class="soft">Cargando música…</p>
    <template v-else>
      <div class="row wrap"><div class="chips"><button v-for="l in lists" :key="l.id" class="chip" :class="{ on: l.id === shown }" @click="shown = l.id">{{ l.titulo }} <small>{{ l.pistas.length }}</small></button></div><button v-if="gm && !name" class="btn" @click="name = { id: 0, title: '' }"><Icon n="plus" />Lista</button>
        <form v-if="name" class="row" @submit.prevent="saveList"><input v-model="name.title" class="field" maxlength="200" placeholder="Nombre de la lista" aria-label="Nombre de la lista" required /><button class="btn main" :disabled="busy">Guardar</button><button type="button" class="btn quiet" @click="name = null">Cancelar</button></form></div>
      <template v-if="cur">
        <div v-if="gm" class="row wrap opts"><button class="btn quiet" @click="name = { id: cur.id, title: cur.titulo }"><Icon n="edit" />Nombre</button><label class="c"><input type="checkbox" :checked="cur.modo === 'secuencial'" :disabled="busy" @change="mode(cur)" />Seguir con la siguiente</label><label class="c"><input type="checkbox" :checked="cur.repetir" :disabled="busy" @change="loop(cur)" />Repetir la lista</label><span class="grow" /><PlayAsk quiet icon="trash" label="Borrar lista" ask="¿Borrar la lista y sus pistas?" yes="Borrar" :disabled="busy" @yes="killList(cur)" /></div>
        <div v-if="cur.pistas.length" class="list"><div v-for="(t, i) in (cur.pistas as any[])" :key="t.id" :class="{ now: now?.track.id === t.id }" :draggable="gm" @dragstart="from = i" @dragover.prevent @drop.prevent="from >= 0 && from !== i && shift(from, i); from = -1">
          <button class="ico pl" :title="now?.track.id === t.id && on ? 'Pausa' : 'Reproducir'" :aria-label="`${now?.track.id === t.id && on ? 'Pausar' : 'Reproducir'} ${t.titulo}`" @click="play(cur.id, t)"><Icon :n="now?.track.id === t.id && on ? 'pause' : 'play'" /></button>
          <span class="grow cut">{{ t.titulo }}</span><span class="soft">{{ t.tipo === 'youtube' ? 'YouTube' : clock(t.duracion_ms) }}</span>
          <button v-if="pick" class="btn" :disabled="busy" @click="insert(t)">Insertar</button>
          <template v-else-if="gm"><button class="chip" :class="{ on: t.publica }" :aria-pressed="t.publica" title="Las pistas públicas se pueden oír desde un mensaje" :disabled="busy" @click="flag(t, 'publica')">Pública</button><button class="chip" :class="{ on: t.repetir }" :aria-pressed="t.repetir" title="Vuelve a empezar al terminar" :disabled="busy" @click="flag(t, 'repetir')">En bucle</button>
            <button class="ico" title="Subir" :aria-label="`Subir ${t.titulo}`" :disabled="!i" @click="shift(i, i - 1)">↑</button><button class="ico" title="Bajar" :aria-label="`Bajar ${t.titulo}`" :disabled="i === cur.pistas.length - 1" @click="shift(i, i + 1)">↓</button>
            <select v-if="lists.length > 1" class="field mv" aria-label="Mover a otra lista" value="" @change="toList(t, $event)"><option value="">Mover…</option><option v-for="l in lists.filter((x) => x.id !== cur.id)" :key="l.id" :value="l.id">{{ l.titulo }}</option></select><PlayAsk icon-only label="Borrar pista" yes="Borrar" ask="¿Borrar?" :disabled="busy" @yes="killTrack(t)" /></template></div></div>
        <p v-else class="empty">Esta lista está vacía.</p>
        <template v-if="gm && !pick"><button v-if="!add" class="btn" style="margin-top: 12px" @click="add = { title: '', url: '' }; error = ''"><Icon n="plus" />Pista</button>
          <form v-else class="card" style="margin-top: 12px" @submit.prevent="addYt"><label class="f">Vídeo de YouTube<input v-model="add.url" class="field" placeholder="https://www.youtube.com/watch?v=…" required /></label><label class="f">Título<input v-model="add.title" class="field" maxlength="200" /></label>
            <div class="row wrap"><button class="btn main" :disabled="busy">Añadir</button><button type="button" class="btn" @click="browse()">Elegir de mis ficheros</button><button type="button" class="btn quiet" @click="add = null; files = null">Cancelar</button></div>
            <template v-if="files"><div class="row"><input class="field grow" type="search" placeholder="Buscar en mis ficheros" aria-label="Buscar en mis ficheros" :value="files.q" @keydown.enter.prevent="browse(1, ($event.target as HTMLInputElement).value.trim())" /></div><div v-if="own.length" class="list" style="margin: 0"><button v-for="x in own" :key="x.id" type="button" :disabled="busy" @click="addTrack({ title: add.title.trim() || x.titulo || x.nombre, file: x.id })"><span class="grow cut">{{ x.titulo || x.nombre }}</span><span class="soft">{{ x.ruta_carpeta }}</span></button></div><p v-else class="soft">No hay audio en esta página de tus ficheros.</p>
              <div v-if="files.pages > 1" class="row"><button type="button" class="btn" :disabled="files.page < 2" @click="browse(files.page - 1)">Anterior</button><span class="soft">{{ files.page }} de {{ files.pages }}</span><button type="button" class="btn" :disabled="files.page >= files.pages" @click="browse(files.page + 1)">Siguiente</button></div></template>
            <p v-if="error" class="note" role="alert" style="margin: 0">{{ error }}</p></form></template>
      </template>
      <p v-else-if="!shared.length" class="empty">{{ gm ? 'Crea una lista para poner música a la partida.' : 'Esta partida no tiene música.' }}</p>
    </template>
    <p v-if="player && !shared.length" class="empty">Todavía no hay pistas compartidas en los mensajes descargados.<br />
      <button class="btn quiet" @click="open({ kind: 'game', game, title: state.games.find(g => g.id === game)?.title ?? 'Partida' })">Ir al inicio de la partida</button></p>
    <div v-if="shared.length" class="list">
      <h3 class="chap">Compartidas en los mensajes</h3>
      <div v-for="track in shared" :key="track.id" class="row wrap">
        <button class="btn quiet grow" @click="publicTrack(track.id)"><Icon :n="now?.track.id === track.id && on ? 'pause' : 'play'" />{{ track.titulo }}</button>
        <button v-if="pick" class="btn" @click="publicTrack(track.id, true)">Insertar</button>
        <button v-else class="btn" @click="open({ kind: 'scene', title: 'Escena', game, scene: track.scene, message: track.msg })">Ver mensaje</button>
      </div>
    </div>
    <section v-if="now" class="player" aria-label="Reproductor">
        <iframe v-if="yt" ref="frame" :key="now.track.id" :src="yt" title="Reproductor de YouTube" allow="autoplay; encrypted-media" sandbox="allow-scripts allow-same-origin allow-presentation" referrerpolicy="strict-origin-when-cross-origin" @load="hello" />
        <audio v-else ref="audio" :key="`${now.track.id}${direct}`" :src="src" autoplay @loadedmetadata="audio!.volume = vol / 100; len = audio!.duration * 1000" @timeupdate="pos = audio!.currentTime * 1000" @play="on = true" @pause="on = false" @ended="ended" @error="broken" />
        <div class="grow"><strong class="cut">{{ now.track.titulo }}</strong><p v-if="fail.trim()" class="soft" role="alert">{{ fail }}</p>
          <div class="row"><button class="ico" title="Anterior" aria-label="Pista anterior" @click="step(-1)"><Icon n="back" /></button><button class="ico" :title="on ? 'Pausa' : 'Reproducir'" :aria-label="on ? 'Pausar' : 'Reproducir'" @click="toggle"><Icon :n="on ? 'pause' : 'play'" /></button><button class="ico" title="Siguiente" aria-label="Pista siguiente" @click="step(1)"><Icon n="next" /></button>
            <span class="soft tm">{{ clock(pos) || '0:00' }}</span><input v-if="!yt" class="grow" type="range" min="0" :max="len || 1" :value="pos" aria-label="Posición" @input="audio!.currentTime = Number(($event.target as HTMLInputElement).value) / 1000" /><span v-else class="grow" /><span class="soft tm">{{ clock(len) }}</span><input v-model.number="vol" type="range" min="0" max="100" style="width: 80px" aria-label="Volumen" title="Volumen" /></div></div>
        <button class="ico" title="Parar" aria-label="Parar" @click="stop"><Icon n="x" /></button>
    </section>
  </div>
</template>
<style scoped>
.wrap { flex-wrap: wrap } .opts { margin-top: 12px } .list > div { padding: 6px 10px; gap: 8px } .list .now { background: var(--tint) } .pl { font-size: 12px; color: var(--accent) } .mv { width: 96px; padding: 4px 6px } .list .chip { padding: 1px 8px }
.player { position: sticky; bottom: 0; margin-top: 18px; display: flex; gap: 14px; align-items: center; padding: 10px 14px; border: 1px solid var(--line); border-radius: 12px; background: var(--raise); box-shadow: var(--shadow) } iframe { width: 220px; height: 124px; border: 0; border-radius: 8px; flex: none } .tm { font-variant-numeric: tabular-nums; font-size: 12px } input[type='range'] { accent-color: var(--accent); min-width: 0 }
</style>
