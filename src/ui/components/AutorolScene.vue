<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref } from 'vue'
import { api } from '../lib/api'
import { autosave, change, KINDS, MARKS, mergeSaved, read, STATES, type Link, type Open, type Scene, type Text } from '../lib/autorol'
import { clean, text } from '../lib/sanitize'
import { attempt, toast } from '../lib/store'
import { debounce, when } from '../lib/util'
import AutorolControls from './AutorolControls.vue'
import AutorolLink from './AutorolLink.vue'
import Editor from './Editor.vue'
import Icon from './Icon.vue'

const p = defineProps<{ id: number; st: Open }>()
const emit = defineEmits<{ go: [number]; play: [number]; status: [string, string] }>()
const s = ref<Scene | null>(null), error = ref(''), busy = ref(false), editing = ref(-1), draft = ref<any>(null), ask = ref<{ title: string; body: string; ok: string; run: () => Promise<unknown> } | null>(null), more = ref(false), names = ref<HTMLInputElement>()
const story = computed(() => p.st.story.value), graph = computed(() => p.st.graph.value), draftKey = `autorol:draft:${p.id}`
let base = ''

// ---- cargar, guardar y no perder nada
/** Lo que se puede perder si falla la red o se cierra la aplicación. */
const gist = (x: Scene) => ({ titulo: x.titulo, codigo: x.codigo, estado: x.estado, tipo: x.tipo, seccion: x.seccion, seccionManual: x.seccionManual, control: x.control, escenarioId: x.escenarioId, etiquetas: x.etiquetas, textos: x.textos.map((t) => ({ id: t.id, texto: t.texto })) })
const saver = autosave(async () => {
  const cur = s.value
  if (!cur) return
  const sent: Scene = JSON.parse(JSON.stringify(cur))
  for (const t of sent.textos) t.enlaces = t.enlaces.filter((l) => l.id) // un enlace a medio escribir se guarda aparte
  const r = await change('saveScene', p.st.id, sent)
  if (r?.error || !r?.escena?.id || !Array.isArray(r.escena.textos)) throw new Error(r?.error || 'La web no ha confirmado los cambios.')
  mergeSaved(cur, sent, r.escena); base = JSON.stringify(gist(cur)); p.st.sync(cur)
  if (JSON.stringify(gist(sent)) === JSON.stringify(gist(cur))) { stash.cancel(); api.setPref(draftKey, null) }
})
const stash = debounce(() => { if (s.value) api.setPref(draftKey, { at: Date.now(), ...gist(s.value) }) }, 500)
const touch = () => { saver.touch(); stash() }
async function load() {
  error.value = ''
  try {
    const r = await read(`escena/load/${p.id}`)
    s.value = { ...r.escena, etiquetas: r.escena.etiquetas ?? [] }; base = JSON.stringify(gist(s.value!)); editing.value = -1
    const d = await api.pref(draftKey)
    draft.value = d && JSON.stringify({ ...d, at: undefined }) !== base ? d : null
  } catch (e: any) { error.value = e.message }
}
load()
function recover() {
  const { at: _, textos, ...d } = draft.value, x = s.value!
  Object.assign(x, d)
  for (const t of textos) { const o = t.id ? x.textos.find((y) => y.id === t.id) : null; if (o) o.texto = t.texto; else x.textos.push({ id: 0, texto: t.texto, enlaces: [], condiciones: [], consecuencias: [], online: true, exportable: true }) }
  typed.value = new Set(); draft.value = null; version.value++; touch()
}
const discard = () => { draft.value = null; api.setPref(draftKey, null) }
onBeforeUnmount(() => { if (saver.s.state !== 'saved') { stash.cancel(); if (s.value) api.setPref(draftKey, { at: Date.now(), ...gist(s.value) }); saver.flush() } })
/** Antes de salir de la escena o de cambiar su estructura, lo escrito tiene que estar en la web. */
async function settle() { if (await saver.flush()) return true; toast(saver.s.error || 'Todavía hay cambios sin guardar.', true); return false }
defineExpose({ settle, drop: () => { saver.clear(); stash.cancel(); api.setPref(draftKey, null) }, keep: () => touch() })
/** Cambios de estructura: se guarda lo pendiente, se pide el cambio y se vuelve a leer la escena. */
async function struct(run: () => Promise<any>, graphToo = false) {
  ask.value = null
  if (busy.value || !(await settle())) return
  busy.value = true
  try { const r = await run(); await load(); if (s.value) p.st.sync(s.value); if (graphToo) await p.st.reload(); return r ?? true } catch (e: any) { toast(e.message, true) } finally { busy.value = false }
}

// ---- textos. El editor normaliza el HTML al perder el foco: sin una pulsación real no se toca lo que escribió el autor.
const typed = ref(new Set<Text>()), version = ref(0), box = ref<HTMLElement>()
const write = (t: Text, v: string) => { if (typed.value.has(t) && t.texto !== v) { t.texto = v; touch() } }
async function addText() { s.value!.textos.push({ id: 0, texto: '', enlaces: [], condiciones: [], consecuencias: [], online: true, exportable: true }); await nextTick(); box.value?.querySelectorAll<HTMLElement>('.tx .edit')[s.value!.textos.length - 1]?.focus() }
function dropText(t: Text, i: number) {
  if (!t.id && saver.s.state !== 'saving') { s.value!.textos.splice(i, 1); touch(); return }
  if (t.id) ask.value = { title: `¿Borrar el texto ${i + 1}?`, body: t.enlaces.length ? `También se borran sus ${t.enlaces.length} enlaces.` : 'No se puede recuperar.', ok: 'Borrar texto', run: () => struct(() => change('removeText', t.id)) }
}
const split = (t: Text) => { ask.value = { title: '¿Convertir este texto en una escena?', body: 'Pasa a una escena nueva con sus enlaces.', ok: 'Convertir', run: () => struct(() => change('textToScene', t.id), true) } }

// ---- enlaces
const start = (t: Text) => { t.enlaces.push({ id: 0, historiaId: p.st.id, texto: '', instanciaTextoId: t.id, destino: { id: 0, tipo: 'N' }, frame: story.value?.frames?.[0]?.codigo ?? '', ancho: 12, siempreVisible: false, test: false, condiciones: [], consecuencias: [], nuevo: true }); editing.value = 0 }
async function newLink(t: Text) { if (editing.value === 0) return; if (t.id || (touch(), await settle())) start(t) }
const linkSaved = (t: Text, i: number, l: Link) => { t.enlaces[i] = l; editing.value = -1; p.st.sync(s.value!) }
const linkClose = (t: Text, i: number) => { if (!t.enlaces[i].id) t.enlaces.splice(i, 1); editing.value = -1 }
const dropLink = (t: Text, l: Link, i: number) => { ask.value = { title: '¿Borrar este enlace?', body: 'La escena a la que lleva no se borra.', ok: 'Borrar enlace', run: async () => { ask.value = null; if (await attempt(change('removeLink', l.id).then(() => true))) { t.enlaces.splice(i, 1); p.st.sync(s.value!) } } } }
async function moveLink(t: Text, i: number, d: number) { busy.value = true; if (await attempt(change('moveLink', t.enlaces[i].id, d).then(() => true))) t.enlaces.splice(i + d, 0, ...t.enlaces.splice(i, 1)); busy.value = false }

// ---- datos de la escena
async function mark(c: string) {
  const x = s.value!
  if (await attempt(change(c ? 'mark' : 'unmark', p.id, c, !!x.marcador).then(() => true))) { x.marcador = c ? { color: c } : false; p.st.sync(x) }
}
const tag = ref(''), addTag = async (v: string) => {
  const t = v.trim(), x = s.value!
  tag.value = ''
  if (!t || x.etiquetas.includes(t)) return
  if (!graph.value?.etiquetas.some((e) => e.descripcion === t)) { if (!(await attempt(change('saveTag', p.st.id, { descripcion: t }).then(() => true)))) { tag.value = t; return } await p.st.reload().catch(() => {}) }
  x.etiquetas.push(t); touch()
}
const target = (l: Link) => (l.destino.tipo === 'E' ? p.st.byId.value.get(Number(l.destino.id)) : null)
const special = (l: Link) => ({ G: 'Último punto de guardado', R: 'Último punto de retorno', X: 'Esta misma escena' } as Record<string, string>)[l.destino.tipo] ?? 'Sin destino'
const go = async (id: number) => { if (await settle()) emit('go', id) }
</script>
<template>
  <p v-if="error" class="empty">{{ error }}<br /><button class="btn" @click="load">Reintentar</button></p>
  <p v-else-if="!s" class="empty">Cargando la escena…</p>
  <div v-else ref="box" class="scroll" :inert="busy || undefined"><div class="ed">
    <div v-if="draft" class="note row"><span class="grow">Hay cambios de esta escena que no llegaron a guardarse ({{ when(draft.at) }}).</span><button class="btn" @click="recover">Recuperarlos</button><button class="btn quiet" @click="discard">Descartar</button></div>
    <div v-if="saver.s.state === 'error'" class="note row bad" role="alert"><span class="grow">No se ha podido guardar: {{ saver.s.error }}<br />Lo escrito se conserva en este equipo.</span><button class="btn" @click="saver.touch(); saver.flush()">Reintentar</button></div>
    <div class="row hd"><input ref="names" v-model="s.titulo" class="title grow" aria-label="Título de la escena" placeholder="Título de la escena" spellcheck="true" @input="touch" /><span class="soft st" aria-live="polite">{{ { saved: saver.s.at ? 'Guardado' : '', dirty: 'Sin guardar', saving: 'Guardando…', error: 'Sin guardar' }[saver.s.state] }}</span><button class="btn" title="Jugar desde esta escena" @click="settle().then((ok) => ok && emit('play', id))">Probar desde aquí</button></div>
    <div class="row meta"><label>Estado<select v-model="s.estado" class="field" @change="touch"><option v-for="[k, t] in STATES" :key="k" :value="k">{{ t }}</option></select></label><label>Escenario<select v-model="s.escenarioId" class="field" @change="touch"><option value="">Ninguno</option><option v-for="c in graph?.capitulos ?? []" :key="c.id" :value="c.id">{{ c.titulo }}</option></select></label><label>Tipo<select v-model="s.tipo" class="field" @change="touch"><option v-for="[k, t] in KINDS" :key="k" :value="k">{{ t }}</option></select></label>
      <label>Código<input v-model="s.codigo" class="field" style="width: 84px" @input="touch" /></label><button class="btn quiet" :aria-expanded="more" @click="more = !more">{{ more ? 'Menos' : 'Más' }}</button></div>
    <div class="chips tags"><span v-for="t in s.etiquetas" :key="t" class="chip on">{{ t }}<button :aria-label="`Quitar la etiqueta ${t}`" @click="s.etiquetas = s.etiquetas.filter((x) => x !== t); touch()">×</button></span><input v-model="tag" class="tagin" list="autorol-tags" placeholder="+ etiqueta" aria-label="Añadir etiqueta" @change="addTag(tag)" @keydown.enter.prevent="addTag(tag)" /><datalist id="autorol-tags"><option v-for="t in graph?.etiquetas ?? []" :key="t.id" :value="t.descripcion" /></datalist></div>
    <div v-if="more" class="note more"><div class="row"><span>Marcador</span><button v-for="[k, t, c] in MARKS" :key="k" class="dot" :class="{ on: s.marcador && s.marcador.color === k }" :style="{ background: c }" :title="t" :aria-label="`Marcador ${t.toLowerCase()}`" @click="mark(k)" /><button v-if="s.marcador" class="btn quiet" @click="mark('')">Quitar</button></div>
      <label class="c"><input v-model="s.control" type="checkbox" @change="touch" />Escena de control: aplica cambios, pero no enseña decisiones</label>
      <div class="row"><label class="c">Sección<input v-model.number="s.seccion" class="field" type="number" min="0" style="width: 90px" @input="touch" /></label><label class="c"><input v-model="s.seccionManual" type="checkbox" @change="touch" />Número fijo al exportar</label></div>
      <div><strong>Llegan desde</strong><p v-if="!s.origenes.length" class="soft">Ninguna escena lleva todavía a esta.</p><button v-for="o in s.origenes" :key="o.enlaceId" class="sc" @click="go(o.escenaId)"><span class="cut"><span class="soft">{{ o.escenaCodigo }}</span> {{ o.escenaTitulo }} · <span class="soft">{{ text(o.enlaceTexto) }}</span></span></button></div></div>

    <section v-for="(t, i) in s.textos" :key="`${version}-${i}`" class="tx" :class="{ many: s.textos.length > 1 }">
      <div class="row th"><strong v-if="s.textos.length > 1" class="grow">Texto {{ i + 1 }}</strong><span v-else class="grow" />
        <template v-if="story?.librojuego"><label class="c soft"><input v-model="t.exportable" type="checkbox" @change="touch" />En papel</label><label class="c soft"><input v-model="t.online" type="checkbox" @change="touch" />En línea</label></template>
        <template v-if="s.textos.length > 1"><button v-if="t.id" class="ico" title="Subir texto" aria-label="Subir texto" :disabled="!i" @click="struct(() => change('moveText', t.id, -1))">↑</button><button v-if="t.id" class="ico" title="Bajar texto" aria-label="Bajar texto" :disabled="i === s.textos.length - 1" @click="struct(() => change('moveText', t.id, 1))">↓</button><button v-if="t.id" class="ico" title="Convertir en una escena" aria-label="Convertir en una escena" @click="split(t)"><Icon n="out" /></button><button class="ico" title="Borrar texto" aria-label="Borrar texto" @click="dropText(t, i)"><Icon n="trash" /></button></template></div>
      <div @input.capture="typed.add(t)"><Editor :model-value="t.texto" placeholder="Qué ocurre en esta escena…" :label="`Texto ${i + 1}`" @update:model-value="write(t, $event)" @submit="saver.flush()" /></div>
      <template v-if="t.id"><AutorolControls :key="`c${t.id}`" :owner="t" kind="COND" :st="st" what="Este texto" /><AutorolControls :key="`k${t.id}`" :owner="t" kind="CONS" :st="st" what="Este texto" style="margin-top: 5px" /></template>
      <div class="lks"><template v-for="(l, j) in t.enlaces" :key="l.id"><AutorolLink v-if="editing === l.id" :link="l" :st="st" :scene="id" @saved="linkSaved(t, j, $event)" @close="linkClose(t, j)" />
        <div v-else class="lkr"><div class="row"><Icon n="next" style="width: 14px; color: var(--accent)" /><button class="grow lt" title="Modificar enlace" @click="editing = l.id" v-html="clean(l.texto) || 'Continuar'" /><button v-if="target(l)" class="btn quiet dst" :title="`Ir a ${target(l)!.titulo}`" @click="go(target(l)!.id)"><span class="cut">{{ target(l)!.codigo }} {{ target(l)!.titulo }}</span><Icon n="next" style="width: 13px" /></button><span v-else class="soft dst">{{ special(l) }}</span>
          <button class="ico" title="Subir enlace" aria-label="Subir enlace" :disabled="!j" @click="moveLink(t, j, -1)">↑</button><button class="ico" title="Bajar enlace" aria-label="Bajar enlace" :disabled="j === t.enlaces.length - 1" @click="moveLink(t, j, 1)">↓</button><button class="ico" title="Borrar enlace" aria-label="Borrar enlace" @click="dropLink(t, l, j)"><Icon n="trash" /></button></div>
          <div class="lc"><AutorolControls :owner="l" kind="COND" :st="st" what="Este enlace" /><AutorolControls :owner="l" kind="CONS" :st="st" what="Este enlace" /></div></div></template>
        <button v-if="editing < 0" class="btn" @click="newLink(t)"><Icon n="plus" />Añadir decisión</button></div>
    </section>
    <button class="btn quiet" @click="addText"><Icon n="plus" />Añadir otro texto</button><span class="hint"> Varios textos permiten enseñar cada uno solo si se cumplen sus condiciones.</span>
  </div></div>
  <div v-if="ask" class="veil" @click.self="ask = null" @keydown.esc="ask = null"><div class="modal" role="alertdialog" aria-modal="true" style="width: min(440px, 92vw)"><h2>{{ ask.title }}</h2><p>{{ ask.body }}</p><div class="row" style="margin-top: 18px; justify-content: flex-end"><button class="btn quiet" @click="ask = null">Cancelar</button><button class="btn danger" @click="ask.run()">{{ ask.ok }}</button></div></div></div>
</template>
<style scoped>
.ed { max-width: 860px; margin: 0 auto; padding: 18px 24px 80px } .bad { border: 1px solid var(--bad) } .note { margin: 0 0 12px } .hd { gap: 12px } .title { border: 0; background: none; font: 600 21px var(--ui); letter-spacing: -.01em; padding: 4px 0; outline: none; border-bottom: 1px solid transparent } .title:focus { border-color: var(--accent) } .st { font-size: 12.5px; white-space: nowrap }
.meta { flex-wrap: wrap; margin: 8px 0; gap: 8px 12px } .meta label { display: flex; align-items: center; gap: 6px; color: var(--soft); font-size: 12.5px } .meta .field { padding: 4px 8px; color: var(--text); max-width: 170px } .tags { margin-bottom: 14px } .tagin { border: 1px dashed var(--line); border-radius: 20px; background: none; padding: 2px 10px; width: 110px; font-size: 12.5px } .more { display: grid; gap: 10px } .dot { width: 18px; height: 18px; border-radius: 50%; border: 2px solid transparent } .dot.on { outline: 2px solid var(--accent); outline-offset: 2px }
.tx { margin-bottom: 26px } .tx.many { border: 1px solid var(--line); border-radius: 12px; padding: 8px 14px 14px } .th { min-height: 24px } .tx :deep(.edit) { min-height: 150px; max-height: 62vh } .many :deep(.edit) { min-height: 90px } .many:not(:focus-within) :deep(.tools) { opacity: .35 }
.lks { display: grid; gap: 6px; margin-top: 14px } .lkr { border: 1px solid var(--line); border-radius: 10px; padding: 6px 8px 8px 12px; background: var(--raise) } .lt { font-weight: 500; overflow-wrap: anywhere } .lt :deep(p) { margin: 0 } .lt :deep(img) { max-height: 60px } .dst { max-width: 240px; min-width: 0 } .lc { display: grid; gap: 4px; padding-left: 22px } .lks > .btn { justify-self: start }
</style>
