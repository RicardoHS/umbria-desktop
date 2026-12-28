<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, onScopeDispose, ref, watch } from 'vue'
import { canPost } from '../../core/scene-status'
import { api, on } from '../lib/api'
import { abs, text } from '../lib/sanitize'
import { beforeRefresh, toast } from '../lib/store'
import { debounce, mod, when } from '../lib/util'
import DiceBuilder from './DiceBuilder.vue'
import Editor from './Editor.vue'
import Icon from './Icon.vue'
import MusicLibrary from './MusicLibrary.vue'
import Face from './Face.vue'
import PollForm from './PollForm.vue'
import SendLater from './SendLater.vue'

const p = defineProps<{ game: number; scene: number; msg: number; title: string; closed?: boolean; canWrite?: boolean }>()
const blocked = computed(() => !canPost(!!p.closed, p.canWrite, !!p.msg))
const emit = defineEmits<{ close: []; sent: [number] }>()
const key = `s${p.scene}:m${p.msg}`
const html = ref(''), notes = ref(''), showNotes = ref(false), from = ref(0), to = ref<number[]>([]), info = ref<any>(null), error = ref('')
const saved = ref(0), sending = ref(false), ready = ref(false), ed = ref<any>(), versions = ref<any[] | null>(null), dice = ref(false), rolls = ref<any[]>([])
const formula = ref('1d20'), reason = ref(''), hidden = ref(false), serverId = ref(p.msg), conflict = ref(''), polls = ref<any[]>([]), music = ref(false)
let dirty = false
const later = ref(false), cut = ref(false), offline = computed(() => !!info.value?.offline)
const words = computed(() => text(html.value).split(' ').filter(Boolean).length)

async function init() {
  const draft = await api.draft(key)
  if (draft) { ({ html: html.value, notes: notes.value } = draft.data); from.value = draft.data.from ?? 0; to.value = draft.data.to ?? []; serverId.value = draft.data.serverId || p.msg; rolls.value = draft.data.rolls ?? []; polls.value = draft.data.polls ?? []; saved.value = draft.updated }
  showNotes.value = !!notes.value
  ready.value = true
  try {
    const i = await api.composeInfo(p.scene, serverId.value || undefined)
    info.value = i
    if (!draft?.data.polls) polls.value = i.encuestas ?? []
    const cur = i.emisores.find((e: any) => e.selected) ?? i.emisores[0]
    if (!draft) {
      from.value = cur?.id ?? 0
      to.value = i.destinatarios.filter((d: any) => d.selected).map((d: any) => d.personaje.id)
      if (p.msg) { html.value = i.mensaje?.texto ?? ''; notes.value = i.mensaje?.notas ?? ''; showNotes.value = !!notes.value }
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
async function persist() {
  save.cancel()
  if (!dirty || !ready.value) return
  dirty = false
  if (!text(html.value) && !text(notes.value) && !html.value.includes('<img') && !rolls.value.length && !polls.value.length && serverId.value === p.msg) { if (!p.msg) await api.dropDraft(key); saved.value = 0; return }
  try { saved.value = await api.putDraft({ key, game: p.game, scene: p.scene, msg: p.msg, title: p.title, data: { html: html.value, notes: notes.value, from: from.value, to: to.value, base, serverId: serverId.value, rolls: rolls.value, polls: polls.value } }) } catch (e: any) { dirty = true; error.value = `No se ha podido guardar el borrador: ${e.message}` }
}
const save = debounce(persist, 400)
watch([html, notes, from, to, rolls, polls], () => { if (ready.value) { dirty = true; save() } }, { deep: true, flush: 'sync' })
beforeRefresh(async () => {
  if (sending.value) throw new Error('Espera a que termine el envío antes de recargar.')
  await persist()
  if (dirty) throw new Error(error.value || 'No se pudo guardar el borrador.')
})
const flush = () => { persist() }
onMounted(() => { init(); addEventListener('blur', flush); addEventListener('beforeunload', flush) })
onBeforeUnmount(() => { flush(); removeEventListener('blur', flush); removeEventListener('beforeunload', flush) })

const args = (rolling: boolean) => ({
  game: p.game, scene: p.scene, msg: serverId.value || undefined, html: html.value, notes: showNotes.value ? notes.value : '', from: from.value, to: to.value,
  tags: info.value?.etiquetas ?? [], boards: info.value?.tableros ?? [], polls: polls.value, rolling, draft: key,
})
const blank = () => !text(html.value) && !html.value.includes('<img') && !rolls.value.length && !polls.value.some((x) => !x.deleted)
/** Sin conexión, o para otra hora: el mensaje pasa del borrador a la cola y sale solo. */
async function enqueue(at = 0) {
  if (blocked.value || sending.value || blank()) return
  if (!info.value) return toast('Todavía no se sabe a quién va dirigido. El borrador está guardado.', true)
  sending.value = true
  await persist()
  try { await api.queue(args(false), p.title, at); dirty = false; ready.value = false; toast(at ? `Saldrá ${new Intl.DateTimeFormat('es', { dateStyle: 'medium', timeStyle: 'short' }).format(at)}.` : 'Sin conexión. Saldrá solo en cuanto vuelva.'); emit('close') } catch (e: any) { error.value = e.message } finally { sending.value = false }
}
async function send() {
  if (blocked.value || sending.value || blank()) return
  if (!info.value) return toast('Sin conexión no se puede enviar. El borrador está guardado.', true)
  if (offline.value) return enqueue()
  sending.value = true; error.value = ''
  await persist()
  try { const id = await api.send(args(false)); dirty = false; ready.value = false; toast(p.msg ? 'Mensaje actualizado.' : 'Mensaje enviado.'); emit('sent', id); emit('close') } catch (e: any) { error.value = e.message; cut.value = e.status === undefined } finally { sending.value = false }
}
/** Como en la web, tirar guarda antes el mensaje para que la tirada quede unida a él y no se pueda repetir en secreto. */
async function roll() {
  if (blocked.value || sending.value) return
  sending.value = true; error.value = ''
  try {
    if (!serverId.value) {
      serverId.value = await api.send(args(true))
      // El mensaje ya existe en la web: si algo falla desde aquí, el borrador tiene que saber cuál es para no crear otro.
      dirty = true; await persist()
      // Las encuestas nuevas ya tienen número: sin él se crearían otra vez al enviar.
      if (polls.value.length) polls.value = (await api.composeInfo(p.scene, serverId.value)).encuestas ?? []
    }
    const r = await api.roll(serverId.value, from.value, formula.value.trim(), reason.value, hidden.value)
    const t = r.resultados?.[0]?.resultados?.[0]?.tiradas?.[0]
    rolls.value.push({ total: t?.total ?? '?', dados: t?.dados ?? [], text: `${reason.value || 'Tirada'} (${formula.value})` })
  } catch (e: any) { error.value = e.message } finally { sending.value = false }
}
const toggle = (id: number) => { to.value = to.value.includes(id) ? to.value.filter((x) => x !== id) : [...to.value, id] }
const mine = computed(() => { const e = info.value?.emisores?.find((x: any) => x.id === from.value); return e && { name: e.name, image: e.image ?? pics.value[e.id] } })
const pics = ref<Record<number, string>>({})
api.cached(`/partidas/api/get-pjs-cinta/${p.game}`, 3_600_000).then((r) => { pics.value = Object.fromEntries((r.data ?? []).map((c: any) => [c.id, c.imagen])) }).catch(() => {})
const all = computed(() => info.value?.destinatarios?.length && info.value.destinatarios.every((d: any) => to.value.includes(d.personaje.id)))
const everyone = () => { to.value = all.value ? [] : info.value.destinatarios.map((d: any) => d.personaje.id) }
async function history() { versions.value = versions.value ? null : await api.draftVersions(key) }
async function discard() {
  if (serverId.value && !p.msg) { if (rolls.value.length) return toast('Este mensaje ya tiene tiradas: no se puede descartar, solo enviar.', true); await api.deleteMessage(p.scene, serverId.value).catch(() => {}) }
  ready.value = false; dirty = false
  await api.dropDraft(key); toast('Borrador descartado. Sigue en el historial.'); emit('close')
}
const insert = (h: string) => { html.value = `${html.value}${h}<p><br></p>`; ed.value?.focus() }
/** Deja una tirada lista en el constructor: tirar guarda el mensaje, así que lo confirma el usuario. */
const prepare = (r: { formula: string; motivo: string }) => { formula.value = r.formula; reason.value = r.motivo; dice.value = true }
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
      <Editor v-if="ready" ref="ed" v-model="html" placeholder="Escribe tu mensaje…" @submit="send">
        <button type="button" class="btn quiet" :aria-expanded="dice" @click="dice = !dice"><Icon n="dice" />Dados</button>
        <button type="button" class="btn quiet" :aria-expanded="showNotes" @click="showNotes = !showNotes">Notas</button>
        <button type="button" class="btn quiet" :aria-expanded="music" @click="music = !music">Música</button>
      </Editor>
      <div v-if="showNotes"><Editor v-model="notes" compact placeholder="Notas fuera del relato" label="Notas" @submit="send" /></div>
      <div v-if="dice" class="extra"><DiceBuilder :formula="formula" :motivo="reason" :busy="sending || !info || blocked" @use="(x) => { formula = x.formula; reason = x.motivo; roll() }"><label class="c"><input v-model="hidden" type="checkbox" />Oculta</label></DiceBuilder><p class="hint">Tirar guarda el mensaje en la web.</p></div>
      <div v-if="music" class="extra"><MusicLibrary :game="game" pick @insert="insert" /></div>
      <PollForm v-if="info" ref="poll" v-model="polls" />
      <div v-for="(r, i) in rolls" :key="i" class="roll" style="margin: 0 0 6px"><Icon n="dice" /><b>{{ r.total }}</b><span class="grow">{{ r.text }}</span><span v-for="(d, j) in r.dados" :key="j" class="d">{{ d.resultado }}</span></div>
      <div v-if="versions" class="list" style="max-height: 170px; overflow: auto; margin: 0 0 8px">
        <p v-if="!versions.length" class="soft">Todavía no hay versiones anteriores.</p>
        <button v-for="v in versions" :key="v.ts" @click="html = v.data.html; notes = v.data.notes ?? ''; versions = null"><span class="soft" style="width: 90px">{{ when(v.ts) }}</span><span class="cut grow">{{ text(v.data.html).slice(0, 140) }}</span></button>
      </div>
      <SendLater v-if="later && !blocked" @pick="enqueue" @close="later = false" />
      <div class="row">
        <span class="duo"><button class="btn main" :disabled="sending || blocked" @click="send">{{ sending ? 'Enviando…' : offline ? 'Dejar en cola' : msg ? 'Guardar cambios' : 'Enviar' }}</button><button class="btn main" title="Enviar más tarde" aria-label="Enviar más tarde" :aria-expanded="later" :disabled="sending || !info || blocked" @click="later = !later"><Icon n="clock" /></button></span><kbd>{{ mod }} ↵</kbd>
        <span class="soft grow" aria-live="polite">{{ words }} palabras<template v-if="saved"> · Borrador guardado</template></span>
        <button class="btn quiet" @click="history">Historial</button><button class="btn quiet danger" @click="discard">Descartar</button>
      </div>
    </div>
  </section>
</template>
<style scoped>.closed { color: var(--soft); margin: 0 0 8px; padding: 7px 10px; background: var(--tint); border-radius: 6px; flex-wrap: wrap; font-size: 13px } .closed svg { width: 15px; height: 15px } .duo { display: flex } .duo .btn:first-child { border-radius: 7px 0 0 7px } .duo .btn:last-child { border-radius: 0 7px 7px 0; padding: 6px 8px; border-left-color: color-mix(in srgb, var(--on-accent) 30%, transparent) } .duo svg { width: 16px } .me { width: 34px; height: 38px; border-radius: 8px; font-size: 12px } .chip .face { width: 20px; height: 20px; border-radius: 50%; margin-left: -5px; font-size: 8px } .extra { max-height: 34vh; overflow: auto; margin-bottom: 8px; flex: 0 1 auto; min-height: 110px }</style>
