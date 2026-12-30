<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, onScopeDispose, ref, watch } from 'vue'
import { canPost } from '../../core/scene-status'
import type { Overlap, Place } from '../../core/types'
import { api, on } from '../lib/api'
import { abs, text } from '../lib/sanitize'
import { beforeRefresh, toast } from '../lib/store'
import { clock, debounce, mod, when } from '../lib/util'
import DiceBuilder from './DiceBuilder.vue'
import Editor from './Editor.vue'
import Icon from './Icon.vue'
import MusicLibrary from './MusicLibrary.vue'
import OverlapPick from './Overlap.vue'
import Pending from './Pending.vue'
import Face from './Face.vue'
import PollForm from './PollForm.vue'
import SendLater from './SendLater.vue'

const p = defineProps<{ game: number; scene: number; msg: number; title: string; closed?: boolean; canWrite?: boolean }>()
const blocked = computed(() => !canPost(!!p.closed, p.canWrite, !!p.msg))
const emit = defineEmits<{ close: []; sent: [number] }>()
const key = `s${p.scene}:m${p.msg}`
const html = ref(''), notes = ref(''), from = ref(0), to = ref<number[]>([]), info = ref<any>(null), error = ref('')
const saved = ref(0), sending = ref(false), ready = ref(false), ed = ref<any>(), versions = ref<any[] | null>(null), rolls = ref<any[]>([])
const formula = ref('1d20'), reason = ref(''), hidden = ref(false), serverId = ref(p.msg), conflict = ref(''), polls = ref<any[]>([])
let dirty = false
/** Cadena de dirección: los mensajes se guardan ocultos hasta cerrarla. */
const chain = ref(false), hiddenCount = computed(() => Number(info.value?.cadena?.mensajes) || 0), overlap = ref<Overlap>()
const others = computed<{ nombre: string; inicio: number; secreto?: boolean }[]>(() => (p.msg ? [] : info.value?.escribiendo ?? []))
/** Herramientas del mensaje: de una en una, para que el texto no pierda su sitio. */
type Tool = 'dice' | 'notes' | 'music' | 'poll' | 'history' | 'later'
const TOOLS: { k: Tool; t: string; i: string }[] = [{ k: 'dice', t: 'Dados', i: 'dice' }, { k: 'notes', t: 'Notas', i: 'note' }, { k: 'music', t: 'Música', i: 'music' }, { k: 'poll', t: 'Encuesta', i: 'poll' }, { k: 'history', t: 'Historial', i: 'history' }]
const HEAD: Partial<Record<Tool, [string, string, string]>> = { dice: ['dice', 'Tirar dados', 'Tirar guarda el mensaje en la web.'], notes: ['note', 'Notas', 'Se envían con el mensaje aunque cierres el panel.'], music: ['music', 'Insertar música', ''], history: ['history', 'Versiones del borrador', 'Elige una para recuperarla.'], later: ['timer', 'Enviar más tarde', ''] }
const tool = ref<Tool | ''>(''), head = computed(() => tool.value && HEAD[tool.value]), poll = ref<any>(), edNotes = ref<any>()
const hasNotes = computed(() => !!text(notes.value) || /<(img|iframe|hr|table)\b/i.test(notes.value))
const count = (k: Tool) => k === 'dice' ? rolls.value.length : k === 'poll' ? polls.value.filter((x) => !x.deleted).length : k === 'notes' ? Number(hasNotes.value) : 0
async function use(k: Tool) {
  if (k === 'poll') { tool.value = ''; return poll.value?.add() }
  tool.value = tool.value === k ? '' : k
  if (tool.value === 'history') { versions.value = null; versions.value = await api.draftVersions(key) }
  if (tool.value === 'notes') { await nextTick(); edNotes.value?.focus() }
}
const cut = ref(false), offline = computed(() => !!info.value?.offline)
const words = computed(() => text(html.value).split(' ').filter(Boolean).length)

async function init() {
  const draft = await api.draft(key)
  if (draft) { ({ html: html.value, notes: notes.value } = draft.data); from.value = draft.data.from ?? 0; to.value = draft.data.to ?? []; serverId.value = draft.data.serverId || p.msg; rolls.value = draft.data.rolls ?? []; chain.value = !!draft.data.chain; polls.value = draft.data.polls ?? []; saved.value = draft.updated }
  if (hasNotes.value) tool.value = 'notes'
  ready.value = true
  try {
    const i = await getInfo()
    info.value = i; opened = Date.now()
    if (!p.msg && i.cadena?.permitida) { if (draft?.data.chain === undefined) chain.value = hiddenCount.value > 0 } else chain.value = false
    if (!draft?.data.polls) polls.value = i.encuestas ?? []
    const cur = i.emisores.find((e: any) => e.selected) ?? i.emisores[0]
    if (!draft) {
      from.value = cur?.id ?? 0
      to.value = i.destinatarios.filter((d: any) => d.selected).map((d: any) => d.personaje.id)
      if (p.msg) { html.value = i.mensaje?.texto ?? ''; notes.value = i.mensaje?.notas ?? ''; if (hasNotes.value) tool.value = 'notes' }
    } else {
      if (!i.emisores.some((e: any) => e.id === from.value)) from.value = cur?.id ?? 0
      // Alguien cambió el mensaje en el servidor mientras había un borrador.
      if (p.msg && draft.data.base !== undefined && draft.data.base !== i.mensaje?.texto) conflict.value = i.mensaje?.texto ?? ''
    }
    base = i.mensaje?.texto
  } catch (e: any) { error.value = `${e.message} Puedes seguir escribiendo: se guarda en este equipo.` }
  setTimeout(() => ed.value?.focus(), 30)
}
let base: string | undefined
// ---------- aviso de escritura ----------
/** La web enseña a los demás quién empezó antes. Se avisa al escribir, no por tener el editor abierto, y se deja de avisar tras un rato sin tocar nada. */
const IDLE = 300_000
let opened = 0, touched = 0, beat: any
const tell = () => { if (Date.now() - touched > IDLE) return hush(); api.writing(p.scene, { start: info.value.inicio, from: from.value, to: [...to.value] }).catch(() => {}) }
const retell = debounce(() => { if (beat) tell() }, 1500)
function hush() { retell.cancel(); if (!beat) return; clearInterval(beat); beat = undefined; api.writing(p.scene, null).catch(() => {}) }
async function typing() {
  const first = !touched
  touched = Date.now()
  if (beat || p.msg || offline.value || blocked.value || !info.value?.inicio) return
  beat = setInterval(tell, 60_000)
  // Con el editor abierto desde hace rato, se empieza a escribir ahora: ni la hora ni quién escribe son los de entonces.
  if (first && touched - opened > 60_000 && !saved.value) await renewInfo()
  if (beat) tell()
}
async function getInfo() {
  const i = await api.composeInfo(p.scene, serverId.value || undefined)
  // Un mensaje guardado solo para tirar dados se lee como edición, y ahí la web no habla de la cadena ni de quién escribe.
  if (!p.msg && serverId.value) { const n = await api.composeInfo(p.scene); return { ...i, cadena: n.cadena, inicio: n.inicio, escribiendo: n.escribiendo } }
  return i
}
async function renewInfo() { const i = await getInfo().catch(() => null); if (i) { info.value = i; opened = Date.now() } }
watch([html, notes], () => { if (ready.value && !sending.value) typing() })
watch([from, to], () => retell())
async function persist() {
  save.cancel()
  if (!dirty || !ready.value) return
  dirty = false
  if (!text(html.value) && !hasNotes.value && !html.value.includes('<img') && !rolls.value.length && !polls.value.length && serverId.value === p.msg) { if (!p.msg) await api.dropDraft(key); saved.value = 0; return }
  try { saved.value = await api.putDraft({ key, game: p.game, scene: p.scene, msg: p.msg, title: p.title, data: { html: html.value, notes: notes.value, from: from.value, to: to.value, base, serverId: serverId.value, rolls: rolls.value, polls: polls.value, chain: chain.value } }) } catch (e: any) { dirty = true; error.value = `No se ha podido guardar el borrador: ${e.message}` }
}
const save = debounce(persist, 400)
watch([html, notes, from, to, rolls, polls, chain], () => { if (ready.value) { dirty = true; save() } }, { deep: true, flush: 'sync' })
beforeRefresh(async () => {
  if (sending.value) throw new Error('Espera a que termine el envío antes de recargar.')
  await persist()
  if (dirty) throw new Error(error.value || 'No se pudo guardar el borrador.')
})
const flush = () => { persist() }
onMounted(() => { init(); addEventListener('blur', flush); addEventListener('beforeunload', flush) })
onBeforeUnmount(() => { hush(); flush(); removeEventListener('blur', flush); removeEventListener('beforeunload', flush) })

const args = (rolling: boolean) => ({
  game: p.game, scene: p.scene, msg: serverId.value || undefined, html: html.value, notes: notes.value, from: from.value, to: to.value,
  tags: info.value?.etiquetas ?? [], boards: info.value?.tableros ?? [], polls: polls.value, rolling, draft: key,
  provisional: !p.msg && !!serverId.value, chain: chain.value, seen: hiddenCount.value, start: info.value?.inicio,
})
const blank = () => !text(html.value) && !html.value.includes('<img') && !rolls.value.length && !polls.value.some((x) => !x.deleted)
/** Sin conexión, o para otra hora: el mensaje pasa del borrador a la cola y sale solo. */
async function enqueue(at = 0) {
  hush()
  if (blocked.value || sending.value || blank()) return
  if (!info.value) return toast('Todavía no se sabe a quién va dirigido. El borrador está guardado.', true)
  sending.value = true
  await persist()
  try { await api.queue(args(false), p.title, at); dirty = false; ready.value = false; toast(at ? `Saldrá ${new Intl.DateTimeFormat('es', { dateStyle: 'medium', timeStyle: 'short' }).format(at)}.` : 'Sin conexión. Saldrá solo en cuanto vuelva.'); emit('close') } catch (e: any) { error.value = e.message } finally { sending.value = false }
}
async function send(place?: Place) {
  if (blocked.value || sending.value || blank()) return
  if (!info.value) return toast('Sin conexión no se puede enviar. El borrador está guardado.', true)
  if (offline.value) return enqueue()
  sending.value = true; error.value = ''
  await persist()
  try {
    const r = await api.post({ ...args(false), place })
    if (typeof r !== 'number') { overlap.value = r; return }
    const closing = !chain.value && hiddenCount.value > 0
    dirty = false; ready.value = false; overlap.value = undefined
    toast(p.msg ? 'Mensaje actualizado.' : chain.value ? 'Añadido a la cadena. Los jugadores aún no lo ven.' : closing ? 'Cadena publicada.' : 'Mensaje enviado.')
    emit('sent', r)
    if (chain.value) await next(); else emit('close')
  } catch (e: any) {
    error.value = e.message; cut.value = e.status === undefined; overlap.value = undefined
    if (e.status === 409) { await renewInfo(); chain.value = hiddenCount.value > 0 }
  } finally { sending.value = false }
}
/** Con la cadena activada el editor se queda abierto y en blanco para el siguiente. */
async function next() {
  hush(); touched = 0
  html.value = notes.value = reason.value = ''; rolls.value = []; polls.value = []; serverId.value = 0; saved.value = 0; tool.value = ''
  await renewInfo()
  await nextTick(); ready.value = true
  setTimeout(() => ed.value?.focus(), 30)
}
/** El mensaje tiene que existir en la web para poder unirle tiradas. Se guarda sin publicar. */
async function keep() {
  if (!serverId.value) {
    serverId.value = await api.send(args(true))
    // El mensaje ya existe en la web: si algo falla desde aquí, el borrador tiene que saber cuál es para no crear otro.
    dirty = true; await persist()
    // Las encuestas nuevas ya tienen número: sin él se crearían otra vez al enviar.
    if (polls.value.length) polls.value = (await api.composeInfo(p.scene, serverId.value)).encuestas ?? []
  }
  return serverId.value
}
/** Tiradas del tablero que pasan a este mensaje, con el resultado que ya tenían. */
const taken = (l: any[]) => rolls.value.push(...l.map((t) => (t.oculta ? { secret: true, dados: [], text: 'Tirada oculta del tablero.' } : { total: t.resumen?.total ?? '?', dados: (t.resumen?.grupos ?? []).flatMap((g: any) => (g.dados ?? []).map((d: any) => ({ resultado: d.valor }))), text: `${t.motivo || 'Tirada'} (${t.tablero})` })))
/** Como en la web, tirar guarda antes el mensaje para que la tirada quede unida a él y no se pueda repetir en secreto. */
async function roll(secret = hidden.value) {
  if (blocked.value || sending.value) return
  sending.value = true; error.value = ''
  try {
    await keep()
    const r = await api.roll(serverId.value, from.value, formula.value.trim(), reason.value, secret)
    const part = r.resultados?.[0]?.resultados?.[0], t = part?.tiradas?.[0]
    // Una tirada oculta solo la ve dirección, tampoco quien la hace.
    if ((part?.oculta ?? secret) && !part?.es_director) rolls.value.push({ secret: true, dados: [], text: 'Tirada oculta. El resultado solo lo ve dirección.' })
    else rolls.value.push({ total: t?.total ?? '?', dados: t?.dados ?? [], text: `${reason.value || 'Tirada'} (${formula.value})` })
  } catch (e: any) { error.value = e.message } finally { sending.value = false }
}
const toggle = (id: number) => { to.value = to.value.includes(id) ? to.value.filter((x) => x !== id) : [...to.value, id] }
const mine = computed(() => { const e = info.value?.emisores?.find((x: any) => x.id === from.value); return e && { name: e.name, image: e.image ?? pics.value[e.id] } })
const pics = ref<Record<number, string>>({})
api.cached(`/partidas/api/get-pjs-cinta/${p.game}`, 3_600_000).then((r) => { pics.value = Object.fromEntries((r.data ?? []).map((c: any) => [c.id, c.imagen])) }).catch(() => {})
const all = computed(() => info.value?.destinatarios?.length && info.value.destinatarios.every((d: any) => to.value.includes(d.personaje.id)))
const everyone = () => { to.value = all.value ? [] : info.value.destinatarios.map((d: any) => d.personaje.id) }
async function discard() {
  if (serverId.value && !p.msg) { if (rolls.value.length) return toast('Este mensaje ya tiene tiradas: no se puede descartar, solo enviar.', true); await api.deleteMessage(p.scene, serverId.value).catch(() => {}) }
  ready.value = false; dirty = false
  await api.dropDraft(key); toast('Borrador descartado. Sigue en el historial.'); emit('close')
}
const insert = (h: string) => { html.value = `${html.value}${h}<p><br></p>`; ed.value?.focus() }
/** Deja una tirada lista en el constructor: tirar guarda el mensaje, así que lo confirma el usuario. */
const prepare = (r: { formula: string; motivo: string }) => { formula.value = r.formula; reason.value = r.motivo; tool.value = 'dice' }
// El mismo borrador, cambiado en otro equipo: se toma si aquí no se está escribiendo; lo de aquí queda en el historial.
onScopeDispose(on(`draft:${key}`, async () => {
  if (dirty || sending.value) return
  const d = await api.draft(key)
  if (!d) { if (!p.msg) { ready.value = false; emit('close') } return }
  ready.value = false
  html.value = d.data.html; notes.value = d.data.notes ?? ''; saved.value = d.updated
  ready.value = true
}))
defineExpose({ insert, prepare })
</script>
<template>
  <section class="composer" :aria-label="msg ? 'Editar mensaje' : 'Nuevo mensaje'">
    <div class="in">
      <p v-if="closed || blocked" class="row closed" role="status"><Icon :n="closed ? 'lock' : 'eye'" /><strong>{{ closed ? 'Escena cerrada' : 'Solo lectura' }}</strong>
        <span>{{ blocked ? 'El borrador se conserva en este equipo. No puedes enviar mensajes nuevos.' : msg ? 'Estás editando un mensaje anterior.' : 'Tienes permiso para escribir.' }}</span>
      </p>
      <div class="row" style="flex-wrap: wrap; margin-bottom: 4px">
        <Face v-if="info?.emisores?.length" class="me" :src="mine?.image" :name="mine?.name ?? ''" /><select v-if="info?.emisores?.length" v-model="from" class="field" aria-label="Escribir como"><option v-for="e in info.emisores" :key="e.id" :value="e.id">{{ e.name }}</option></select>
        <div v-if="info?.destinatarios?.length" class="chips" role="group" aria-label="Destinatarios">
          <button type="button" class="chip" :class="{ on: all }" @click="everyone">Todos</button>
          <button v-for="d in info.destinatarios" :key="d.id" type="button" class="chip" :class="{ on: to.includes(d.personaje.id) }" :aria-pressed="to.includes(d.personaje.id)" @click="toggle(d.personaje.id)"><Face :src="d.personaje.image" :name="d.personaje.name" />{{ d.personaje.name }}</button>
        </div>
        <span v-if="info?.destinatarios?.length && !to.length" class="hint">Solo lo leerá dirección</span>
        <span class="grow" />
        <button class="ico" title="Cerrar y conservar el borrador" @click="$emit('close')"><Icon n="x" /></button>
      </div>
      <p v-if="error" class="note" role="alert" style="margin: 0 0 6px; color: var(--bad)">{{ error }} <button v-if="cut && info && !blocked" class="btn" @click="enqueue()">Dejarlo en cola</button></p>
      <p v-if="offline && !blocked" class="note" style="margin: 0 0 6px">Sin conexión. Puedes escribir y enviarlo: saldrá solo cuando vuelva.</p>
      <p v-if="conflict" class="note" style="margin: 0 0 6px">El mensaje ha cambiado en la web desde que empezaste este borrador. <button class="btn" @click="html = conflict; conflict = ''">Usar la versión de la web</button> <button class="btn quiet" @click="conflict = ''">Seguir con la mía</button></p>
      <p v-if="others.length" class="tell" role="status"><Icon n="edit" /><span><strong>{{ others.length === 1 ? 'Ha' : 'Han' }} empezado a escribir antes que tú:</strong> <template v-for="(o, i) in others" :key="i">{{ i ? ', ' : '' }}{{ o.nombre }}, {{ clock(o.inicio * 1000) }}{{ o.secreto ? ' (mensaje secreto)' : '' }}</template></span></p>
      <p v-if="chain || hiddenCount" class="tell" role="status"><Icon n="stack" /><span v-if="chain"><strong>Cadena activada{{ hiddenCount ? `: ${hiddenCount} ${hiddenCount === 1 ? 'mensaje oculto' : 'mensajes ocultos'}` : '' }}.</strong> Los jugadores no verán nada hasta que la publiques.</span><span v-else><strong>Al enviar se publicará la cadena</strong> de {{ hiddenCount === 1 ? 'un mensaje oculto' : `${hiddenCount} mensajes ocultos` }} junto con este, con un único aviso.</span></p>
      <OverlapPick v-if="overlap" :overlap="overlap" :many="hiddenCount > 0" :busy="sending" @pick="send" @cancel="overlap = undefined" />
      <Editor v-if="ready" ref="ed" v-model="html" placeholder="Escribe tu mensaje…" @submit="send()" />
      <div v-for="(r, i) in rolls" :key="i" class="roll tone-dice added"><Icon n="dice" /><b v-if="r.secret"><Icon n="lock" /></b><b v-else>{{ r.total }}</b><span class="grow">{{ r.text }}</span><span v-for="(d, j) in r.dados" :key="j" class="d">{{ d.resultado }}</span></div>
      <Pending v-if="info && !offline && !blocked" :scene="scene" :busy="sending" :more="tool === 'dice'" :save="keep" @taken="taken" />
      <PollForm v-if="info" ref="poll" v-model="polls" />
      <div class="kit" role="group" aria-label="Añadir al mensaje">
        <button v-for="x in TOOLS" :key="x.k" type="button" class="kt" :class="[`tone-${x.k}`, { on: tool === x.k }]" :title="x.k === 'notes' && hasNotes ? 'Notas · Se enviarán con el mensaje' : x.t" :aria-label="x.t" :aria-expanded="x.k === 'poll' ? undefined : tool === x.k" :disabled="x.k === 'poll' && !info" @click="use(x.k)"><Icon :n="x.i" /><span>{{ x.t }}</span><em v-if="count(x.k)">{{ x.k === 'notes' ? '•' : count(x.k) }}</em></button>
        <button v-if="info?.cadena?.permitida && !msg" type="button" class="kt" :class="{ on: chain }" title="Guardar varios mensajes ocultos y publicarlos juntos" aria-label="Cadena de mensajes" :aria-pressed="chain" @click="chain = !chain"><Icon n="stack" /><span>Cadena</span><em v-if="hiddenCount">{{ hiddenCount }}</em></button>
      </div>
      <section v-if="head" class="panel" :class="`tone-${tool}`" :aria-label="head[1]">
        <header><Icon :n="head[0]" /><strong>{{ head[1] }}</strong><span class="grow cut soft">{{ head[2] }}</span><button type="button" class="ico" title="Cerrar" :aria-label="`Cerrar ${head[1].toLowerCase()}`" @click="tool = ''"><Icon n="x" /></button></header>
        <div class="body">
          <DiceBuilder v-if="tool === 'dice'" v-model:hidden="hidden" :game="game" :formula="formula" :motivo="reason" :busy="sending || !info || blocked" @use="(x) => { formula = x.formula; reason = x.motivo; roll(x.hidden) }"><label class="c"><input v-model="hidden" type="checkbox" />Oculta</label></DiceBuilder>
          <Editor v-else-if="tool === 'notes'" ref="edNotes" v-model="notes" compact placeholder="Notas fuera del relato" label="Notas" @submit="send()" />
          <MusicLibrary v-else-if="tool === 'music'" :game="game" pick @insert="insert" />
          <SendLater v-else-if="tool === 'later' && !blocked" @pick="enqueue" @close="tool = ''" />
          <template v-else-if="tool === 'history'">
            <p v-if="!versions" class="soft">Cargando…</p><p v-else-if="!versions.length" class="soft">Todavía no hay versiones anteriores.</p>
            <div v-else class="list"><button v-for="v in versions" :key="v.ts" @click="html = v.data.html; notes = v.data.notes ?? ''; tool = ''"><span class="soft when">{{ when(v.ts) }}</span><span class="cut grow">{{ text(v.data.html).slice(0, 140) }}</span></button></div>
          </template>
        </div>
      </section>
      <div class="row foot">
        <span class="duo"><button class="btn main" :disabled="sending || blocked" @click="send()"><Icon :n="msg ? 'check' : offline ? 'clock' : 'send'" />{{ sending ? 'Enviando…' : offline ? 'Dejar en cola' : msg ? 'Guardar cambios' : chain ? 'Añadir a la cadena' : hiddenCount ? 'Publicar la cadena' : 'Enviar' }}</button><button class="btn main" title="Enviar más tarde" aria-label="Enviar más tarde" :aria-expanded="tool === 'later'" :disabled="sending || !info || blocked" @click="use('later')"><Icon n="timer" /></button></span><kbd>{{ mod }} ↵</kbd>
        <span class="soft grow cut" aria-live="polite">{{ words }} {{ words === 1 ? 'palabra' : 'palabras' }}<template v-if="saved"> · Borrador guardado</template></span>
        <button class="btn quiet danger" @click="discard"><Icon n="trash" />Descartar</button>
      </div>
    </div>
  </section>
</template>
<style scoped>.tell { display: flex; gap: 8px; margin: 0 0 6px; padding: 7px 10px; border-radius: 8px; background: var(--tint); font-size: 13px; flex: none } .tell svg { width: 16px; height: 18px; color: var(--accent); flex: none } .closed { color: var(--soft); margin: 0 0 8px; padding: 7px 10px; background: var(--tint); border-radius: 6px; flex-wrap: wrap; font-size: 13px } .closed svg { width: 15px; height: 15px } .duo { display: flex } .duo .btn:first-child { border-radius: 7px 0 0 7px } .duo .btn:last-child { border-radius: 0 7px 7px 0; padding: 6px 8px; border-left-color: color-mix(in srgb, var(--on-accent) 30%, transparent) } .duo svg { width: 16px } .me { width: 34px; height: 38px; border-radius: 8px; font-size: 12px } .chip .face { width: 20px; height: 20px; border-radius: 50%; margin-left: -5px; font-size: 8px }
.in > :deep(.ed) { min-height: 136px; flex-shrink: 20 }
.added { margin: 0 0 6px; background: var(--wash) } .added > svg { color: var(--accent); margin-left: 6px }
.kit { display: flex; flex-wrap: wrap; gap: 4px; margin: 2px 0 8px; flex: none }
.kt { display: inline-flex; align-items: center; gap: 7px; padding: 5px 11px 5px 8px; border: 1px solid transparent; border-radius: 8px; font-weight: 500; color: var(--soft) }
.kt svg { color: var(--accent) } .kt:hover:not(:disabled) { background: var(--wash); color: var(--text) } .kt.on { background: var(--wash, var(--tint)); border-color: var(--edge, var(--accent)); color: var(--text) } .kt:disabled { opacity: .5 }
.kt em { font: 600 11px/17px var(--ui); min-width: 17px; padding: 0 4px; text-align: center; border-radius: 9px; background: var(--accent); color: var(--on-accent) }
.panel { display: flex; flex-direction: column; flex: 0 1 auto; min-height: 120px; max-height: 38vh; margin-bottom: 10px; border: 1px solid var(--edge); border-radius: 10px; background: var(--wash); overflow: hidden }
.panel header { display: flex; align-items: center; gap: 8px; padding: 6px 6px 6px 12px; flex: none } .panel header > svg { color: var(--accent) } .panel header .soft { font-size: 12.5px }
.panel .body { padding: 2px 12px 12px; overflow: auto; min-height: 0 } .panel .list { margin: 0; background: var(--raise) } .panel :deep(.ed) { margin: 0 } .when { width: 90px }
.foot { flex: none }
@container view (max-width: 560px) { .kt { padding: 5px 9px } .kt span, .foot kbd, .panel header .soft { display: none } }
</style>
