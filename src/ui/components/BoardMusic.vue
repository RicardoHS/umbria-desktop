<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { act, api } from '../lib/api'
import { after, position, same, state as asState, type MusicState } from '../lib/board-music'
import type { BoardStore } from '../lib/board-store'
import { clock } from '../lib/play-annex'
import { attempt, open, useCached } from '../lib/store'
import Icon from './Icon.vue'

/** Suena lo que ha puesto dirección en este tablero, a la vez para todos. Sigue sonando con el panel cerrado. */
const p = defineProps<{ s: BoardStore; /** Hueco del panel donde van los mandos, mientras está abierto. */ host: HTMLElement | null; active: boolean }>()
const emit = defineEmits<{ news: [on: boolean] }>()
const id = p.s.id, path = `/musica/api/tablero/${id}/estado`
const now = ref<MusicState | null>(null), listen = ref(false), vol = ref(80), pos = ref(0), len = ref(0), fail = ref(''), busy = ref(false)
const audio = ref<HTMLAudioElement>(), frame = ref<HTMLIFrameElement>(), start = ref(0)
const track = computed(() => now.value?.pista ?? null), yt = computed(() => track.value?.tipo === 'youtube'), video = computed(() => (/^[\w-]{11}$/.test(track.value?.youtube_id ?? '') ? track.value!.youtube_id! : ''))
const YT = 'https://www.youtube-nocookie.com'
const tell = (func: string, ...args: unknown[]) => frame.value?.contentWindow?.postMessage(JSON.stringify({ event: 'command', func, args }), YT)
let advanced = false, last = 0

function apply(d: any) {
  const s = asState(d)
  if (!s) return
  const old = now.value, again = same(old, s)
  now.value = s; advanced = false; last = Date.now()
  emit('news', !!s.pista && !s.pausada && !listen.value)
  if (again) return
  fail.value = ''
  if (old?.pista?.id !== s.pista?.id) { len.value = s.pista?.duracion_ms ?? 0; start.value = Math.floor(position(s) / 1000) }
  pos.value = position(s)
  nextTick(sync)
}
/** Pone el reproductor donde toca. Al empezar a cargar todavía no puede: se repite cuando avisa de que está listo. */
function sync() {
  const s = now.value
  if (!s?.pista || !listen.value) return
  const at = position(s) / 1000
  if (yt.value) { tell('setVolume', vol.value); if (Math.abs(pos.value / 1000 - at) > 1.5 || !s.pausada) tell('seekTo', at, true); tell(s.pausada ? 'pauseVideo' : 'playVideo'); return }
  const a = audio.value
  if (!a) return
  a.volume = vol.value / 100
  if (a.readyState && Math.abs(a.currentTime - at) > 1.5) a.currentTime = Number.isFinite(a.duration) ? Math.min(at, a.duration) : at
  if (s.pausada) a.pause(); else a.play().catch((e) => { if (e?.name !== 'AbortError') fail.value = 'No se puede reproducir esta pista.' })
}
const read = async (bg = false) => { last = Date.now(); try { apply((await api.fresh(path, bg)).estado) } catch (e: any) { if (!now.value) fail.value = e.message } }
defineExpose({ apply, toggle: () => hear(!listen.value) })
async function hear(on: boolean) { listen.value = on; api.setPref('boardMusic', on).catch(() => {}); emit('news', !on && !!track.value && !now.value!.pausada); await nextTick(); if (on) { if (Date.now() - last > 20_000) await read(); start.value = Math.floor((now.value ? position(now.value) : 0) / 1000); await nextTick(); sync() } }
onMounted(async () => { listen.value = !!(await api.pref('boardMusic').catch(() => false)); const v = Number((await api.pref('boardVolume').catch(() => null)) ?? 80); if (v >= 0 && v <= 100) vol.value = v; await read() })
let saving: any
watch(vol, (v) => { if (audio.value) audio.value.volume = v / 100; tell('setVolume', v); clearTimeout(saving); saving = setTimeout(() => api.setPref('boardVolume', v).catch(() => {}), 500) })
watch(() => p.active, (a) => { if (a && Date.now() - last > 20_000) read(true) })
watch(() => p.s.up.value, (v) => { if (v && Date.now() - last > 10_000) read(true) })
// Sin conexión en directo nadie avisa de los cambios: se pregunta una vez por minuto, y solo si se está escuchando o mirando.
const timer = setInterval(() => {
  if (!p.s.up.value && document.visibilityState === 'visible' && (p.active || (listen.value && track.value)) && Date.now() - last > 60_000) read(true)
  if (now.value && !now.value.pausada && !listen.value) pos.value = position(now.value)
}, 1000)

// ---------- fin de pista ----------
function ended() {
  const s = now.value
  if (!s?.pista || s.pausada || advanced) return
  advanced = true
  const next = after(s)
  if (p.s.gm.value && next) control(next, next === 'play' ? s.pista.id : undefined)
}
function heard(e: MessageEvent) {
  if (e.origin !== YT || !frame.value || e.source !== frame.value.contentWindow || typeof e.data !== 'string') return
  let d: any
  try { d = JSON.parse(e.data) } catch { return }
  if (d.event === 'onReady') sync()
  if (d.event === 'onError') fail.value = 'YouTube no permite reproducir este vídeo aquí.'
  if (d.event !== 'infoDelivery' && d.event !== 'initialDelivery') return
  if (typeof d.info?.currentTime === 'number') pos.value = d.info.currentTime * 1000
  if (typeof d.info?.duration === 'number' && d.info.duration) len.value = d.info.duration * 1000
  if (d.info?.playerState === 0) ended()
}
addEventListener('message', heard)
onBeforeUnmount(() => { removeEventListener('message', heard); clearInterval(timer); clearTimeout(saving) })
const hello = () => { frame.value?.contentWindow?.postMessage(JSON.stringify({ event: 'listening', id: 1 }), YT); setTimeout(sync, 400) }

// ---------- dirección ----------
const lib = useCached<any>(() => (p.s.board.value?.partida_id ? `/musica/api/partida/${p.s.board.value.partida_id}/biblioteca` : null), 300_000)
watch(() => !!p.host && p.s.gm.value, (v) => { if (v && !lib.data.value) lib.load() }, { immediate: true })
const lists = computed<any[]>(() => (lib.data.value?.playlists ?? []).filter((l: any) => l.pistas?.length))
async function control(accion: string, pista?: number, ms?: number) {
  if (busy.value) return
  busy.value = true
  const r = await attempt(act('board.music', id, accion, pista, ms))
  busy.value = false
  if (r?.estado) apply(r.estado)
}
const flip = () => { const s = now.value!; control(s.pausada ? 'reanudar' : 'pausa', undefined, s.pausada ? s.posicion_ms : listen.value ? pos.value : position(s)) }
</script>
<template>
  <div class="bm">
    <template v-if="track && listen">
      <audio v-if="!yt" :key="track.id" ref="audio" :src="`app://umbria/_audio/${track.id}`" preload="auto" @loadedmetadata="len = Number.isFinite(audio!.duration) ? audio!.duration * 1000 : len; sync()" @timeupdate="pos = audio!.currentTime * 1000" @ended="ended" @error="fail = 'No se puede reproducir esta pista.'" />
      <!-- YouTube exige que su reproductor se vea: se queda pequeño en una esquina del tablero. -->
      <iframe v-else-if="video" :key="video" ref="frame" class="yt" :src="`${YT}/embed/${video}?autoplay=${now!.pausada ? 0 : 1}&enablejsapi=1&rel=0&playsinline=1&start=${start}`" title="Vídeo de YouTube" allow="autoplay; encrypted-media" referrerpolicy="strict-origin-when-cross-origin" @load="hello" />
    </template>
    <Teleport v-if="host" :to="host"><div class="ctrls">
      <template v-if="track">
        <strong style="display: block">{{ track.titulo || 'Pista' }}</strong><p class="soft">{{ now!.pausada ? 'En pausa' : 'Sonando' }}<template v-if="len"> · {{ clock(pos) || '0:00' }} de {{ clock(len) }}</template></p>
        <input v-if="s.gm.value && len" type="range" min="0" :max="len" :value="pos" :disabled="busy" aria-label="Posición" @change="control('seek', undefined, Number(($event.target as HTMLInputElement).value))" />
      </template>
      <p v-else class="soft">{{ s.gm.value ? 'Elige una pista para que suene a todos los que miran el tablero.' : 'Ahora no suena nada en este tablero.' }}</p>
      <div v-if="s.gm.value && track" class="row ctl"><button class="ico" title="Pista anterior" aria-label="Pista anterior" :disabled="busy" @click="control('anterior')"><Icon n="prev" /></button><button class="ico" :title="now!.pausada ? 'Seguir' : 'Pausar para todos'" :aria-label="now!.pausada ? 'Seguir' : 'Pausar para todos'" :disabled="busy" @click="flip"><Icon :n="now!.pausada ? 'play' : 'pause'" /></button><button class="ico" title="Pista siguiente" aria-label="Pista siguiente" :disabled="busy" @click="control('siguiente')"><Icon n="skip" /></button><button class="ico" title="Parar para todos" aria-label="Parar para todos" :disabled="busy" @click="control('stop')"><Icon n="stop" /></button></div>
      <label class="c" style="margin-top: 10px"><input type="checkbox" :checked="listen" @change="hear(($event.target as HTMLInputElement).checked)" />Escuchar la música en este equipo</label>
      <label v-if="listen" class="f">Volumen, solo para ti<input v-model.number="vol" type="range" min="0" max="100" /></label>
      <p v-if="fail" class="note" role="alert">{{ fail }}</p>
      <template v-if="s.gm.value">
        <p v-if="lib.error.value && !lib.data.value" class="note">{{ lib.error.value }}</p>
        <template v-else-if="lib.data.value"><section v-for="l in lists" :key="l.id"><h3>{{ l.titulo }}</h3><button v-for="t in l.pistas" :key="t.id" class="trk" :class="{ on: t.id === track?.id }" :disabled="busy" @click="control('play', t.id)"><Icon n="play" /><span class="grow cut">{{ t.titulo }}</span><small class="soft">{{ clock(t.duracion_ms) }}</small></button></section>
          <p v-if="!lists.length" class="hint">La partida no tiene música todavía.</p><button class="btn quiet" @click="open({ kind: 'annex', game: s.board.value!.partida_id, title: 'Anexos', q: 'music' })">Organizar la música</button></template>
        <p v-else class="soft">Cargando la música…</p>
      </template>
    </div></Teleport>
  </div>
</template>
<style scoped>input[type='range'] { width: 100% } .ctl { margin-top: 6px } h3 { font-size: 13px; margin: 16px 0 4px } .trk { display: flex; align-items: center; gap: 8px; width: 100%; padding: 6px 8px; border-radius: 8px; text-align: left } .trk:hover { background: var(--hover) } .trk.on { background: var(--tint) } .trk svg { width: 14px; height: 14px } .yt { position: absolute; right: 12px; bottom: 12px; width: 240px; aspect-ratio: 16/9; border: 0; border-radius: 8px; box-shadow: var(--shadow) }</style>
