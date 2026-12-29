<script setup lang="ts">
import { computed, onMounted, onScopeDispose, ref, shallowReactive, toRaw, watch } from 'vue'
import { act, api } from '../lib/api'
import { editable, fieldsOf, FIELD_TYPES, GROUP_TYPES, groupsOf, isTemp, modelPayload, modelProblems, move, newField, newGroup, newModel, newPage, removedFrom, usesOf } from '../lib/game'
import { bgKey, hasBg, loseFiles, targets, type Place } from '../lib/sheet-bg'
import { attempt, toast } from '../lib/store'
import { debounce } from '../lib/util'
import Editor from './Editor.vue'
import Icon from './Icon.vue'
import ModelVersions from './ModelVersions.vue'
import PlayModal from './PlayModal.vue'
import SheetBackground from './SheetBackground.vue'
import SheetFieldForm from './SheetFieldForm.vue'

/** Editor de un modelo de ficha: páginas, grupos y campos. Nada se envía hasta pulsar «Guardar». */
const p = defineProps<{ id: number }>()
const emit = defineEmits<{ close: []; saved: [id: number] }>()
const m = ref<any>(null), error = ref(''), busy = ref(false), dirty = ref(false), at = ref(0), open = ref<any>(null), systems = ref<any[]>([]), found = ref<any>(null), problems = ref<string[]>([])
let before: any = null
/** Un modelo nuevo recibe su número al guardarlo por primera vez. */
const real = ref(p.id)
const key = () => `sheet-model:${real.value}`
const keep = debounce(() => { if (dirty.value) api.setPref(key(), toRaw(m.value)).catch(() => {}) }, 900)
let quiet = true
const show = (x: any) => { quiet = true; before = structuredClone(x); m.value = x; dirty.value = false; setTimeout(() => { quiet = false }) }
watch(m, () => { if (!quiet) { dirty.value = true; problems.value = []; keep() } }, { deep: true })
onScopeDispose(() => keep.cancel())
async function load() {
  error.value = ''
  try {
    const kept = await api.pref(key())
    if (real.value) { const r = await api.fresh(`/api/fichas/modelo/get/${real.value}`); if (r.error || !r.modelo) throw new Error(r.error || 'No se puede abrir este modelo.'); show(editable(r.modelo)) } else show(newModel())
    if (kept) found.value = kept
    systems.value = (await attempt(api.cached('/reglamentos/get', 86_400_000)))?.data ?? []
  } catch (e: any) { error.value = e.message }
}
onMounted(load)
const forget = () => { found.value = null; api.setPref(key(), null).catch(() => {}) }
const recover = () => { m.value = found.value; found.value = null; at.value = 0; if (loseFiles(m.value)) toast('Las imágenes de fondo que elegiste no se guardan con el borrador: vuelve a elegirlas.', true) }

// ---------- Fondos ----------
const files = shallowReactive(new Map<string, { file: File; url: string }>()), bg = ref<{ key: string; title: string; t: any } | null>(null), role = ref('')
const paint = (place: Place, t: any, title: string) => { bg.value = { key: bgKey(place, t.id), title, t } }
function setFile(key: string, f: File | null) { const old = files.get(key); if (old) URL.revokeObjectURL(old.url); if (f) files.set(key, { file: f, url: URL.createObjectURL(f) }); else files.delete(key) }
onScopeDispose(() => files.forEach((x) => URL.revokeObjectURL(x.url)))

const now = computed(() => m.value?.paginas[at.value]), variables = computed(() => fieldsOf(m.value).filter((c) => c.campo && !['T'].includes(c.tipo)).map((c) => ({ v: c.campo, label: c.etiqueta || c.campo })))
const names = () => fieldsOf(m.value).map((c) => String(c.campo))
function addPage() { m.value.paginas.push(newPage(`Página ${m.value.paginas.length + 1}`)); at.value = m.value.paginas.length - 1 }
const addGroup = () => now.value.grupos.push(newGroup(now.value, `Grupo ${groupsOf(m.value).length + 1}`))
function addField(g: any) { const c = newField(`Campo ${g.campos.length + 1}`, names()); g.campos.push(c); open.value = c.id }
const shiftPage = (d: number) => { if (move(m.value.paginas, at.value, d)) at.value += d }

// ---------- Quitar ----------
const gone = ref<any>(null)
async function remove(what: string, fields: any[], run: () => void) {
  const saved = fields.filter((c) => !isTemp(c.id)).map((c) => c.id), uses = usesOf(m.value, fields)
  if (!saved.length && !uses.length && fields.length < 2) return run()
  gone.value = { what, uses, run, used: null as number | null }
  if (!saved.length) { gone.value.used = 0; return }
  // Un campo con datos en personajes no se puede borrar: la web rechazaría todo el guardado.
  const r = await attempt(api.fresh(`/api/fichas/modelo/valores-campos/${real.value}?ids=${saved.join(',')}`))
  if (gone.value) gone.value.used = r ? Object.values(r.campos ?? {}).reduce((a: number, n: any) => a + Number(n), 0) : 0
}
const dropPage = () => remove(`la página «${now.value.titulo}»`, now.value.grupos.flatMap((g: any) => g.campos), () => { m.value.paginas.splice(at.value, 1); at.value = Math.max(0, at.value - 1) })

// ---------- Arrastrar ----------
let drag: any = null
const canDrop = (g: any) => drag && (drag.g === g || (drag.g.tipo === 'C') === (g.tipo === 'C'))
function drop(g: any, before?: any) { if (canDrop(g) && drag.c !== before) { drag.g.campos.splice(drag.g.campos.indexOf(drag.c), 1); g.campos.splice(before ? g.campos.indexOf(before) : g.campos.length, 0, drag.c) } drag = null }

async function save() {
  if (busy.value) return
  problems.value = modelProblems(m.value)
  if (problems.value.length) return
  busy.value = true; error.value = ''
  try {
    const { basics, paginas } = modelPayload(toRaw(m.value))
    // Solo viajan los fondos de lo que sigue en el modelo.
    const send = targets(m.value).flatMap(({ t, key }) => (t.fondoArchivo === key && !t.eliminarFondo && files.has(key) ? [{ field: key, ...files.get(key)! }] : []))
    const data = await Promise.all(send.map(async (x) => new Uint8Array(await x.file.arrayBuffer())))
    const r = await act('game.saveModel', basics, paginas, removedFrom(before, toRaw(m.value)), send.map((x) => ({ field: x.field, name: x.file.name, type: x.file.type })), ...data)
    if (r?.mensaje || !(r?.id || real.value)) throw new Error(r?.mensaje || 'La web no ha confirmado que se haya guardado.')
    keep.cancel(); await api.setPref(key(), null)
    real.value = r.id || real.value; for (const k of [...files.keys()]) setFile(k, null); dirty.value = false; open.value = null
    toast('Modelo guardado.'); emit('saved', real.value)
    // Al guardar, la web pone número a lo nuevo: sin releerlo, el siguiente guardado lo duplicaría.
    m.value = null
    await load()
  } catch (e: any) { error.value = e.message } finally { busy.value = false }
}
</script>
<template>
  <div class="row head"><button class="ico" title="Volver a los modelos" aria-label="Volver a los modelos" @click="emit('close')"><Icon n="back" /></button><h2 class="grow cut">{{ m?.descripcion || 'Modelo de ficha' }}</h2><span v-if="dirty" class="soft">Sin guardar</span><button v-if="m" class="btn main" :disabled="busy || (!dirty && !!real) || role === 'antigua'" :title="role === 'antigua' ? 'No se puede cambiar mientras sus personajes pasan a otra versión' : ''" @click="save">{{ busy ? 'Guardando…' : 'Guardar' }}</button></div>
  <p v-if="error" class="note" role="alert">{{ error }} <button v-if="!m" class="btn quiet" @click="load">Reintentar</button></p>
  <p v-if="!m && !error" class="empty" role="status">Abriendo el modelo…</p>
  <div v-if="found" class="note row"><span class="grow">Hay cambios de este modelo que no llegaste a guardar.</span><button class="btn" @click="recover">Recuperarlos</button><button class="btn quiet" @click="forget">Descartar</button></div>
  <ul v-if="problems.length" class="note" role="alert"><li v-for="x in problems" :key="x">{{ x }}</li></ul>
  <template v-if="m">
    <details class="box" :open="!real"><summary>Datos del modelo</summary><div class="in">
      <div class="cols"><label class="f">Título<input v-model="m.descripcion" class="field" maxlength="250" /></label><label class="f">Versión<input v-model="m.version" class="field" maxlength="20" /></label><label class="f">Tirada de iniciativa<input v-model="m.iniciativa" class="field" spellcheck="false" placeholder="1d20 + {{destreza}}" /></label>
        <label class="f">Reglamento<select class="field" :value="m.reglamentos[0] ?? ''" @change="m.reglamentos = ($event.target as HTMLSelectElement).value ? [Number(($event.target as HTMLSelectElement).value), ...m.reglamentos.slice(1).filter((x: number) => x !== Number(($event.target as HTMLSelectElement).value))] : []"><option value="">Sin indicar</option><option v-for="s in systems" :key="s.id" :value="Number(s.id)">{{ s.titulo }}</option></select><small v-if="m.reglamentos.length > 1">Y {{ m.reglamentos.length - 1 }} más, que se conservan.</small></label></div>
      <label class="c"><input v-model="m.publica" type="checkbox" /><span>Público <span class="hint">· cualquiera puede verlo y usarlo. Una partida solo admite modelos públicos u oficiales.</span></span></label>
      <div><strong>Instrucciones</strong><Editor v-model="m.instrucciones" compact label="Instrucciones" /></div>
      <div><button class="btn" @click="paint('modelo', m, 'Fondo de la ficha')"><Icon n="image" />{{ hasBg(m) ? 'Cambiar la imagen de fondo' : 'Poner una imagen de fondo' }}</button></div></div></details>
    <details v-if="real" class="box" style="margin-top: 10px" :open="!!role"><summary>Versiones y personajes</summary><div class="in"><ModelVersions :id="real" :dirty="dirty" @role="role = $event" @changed="load" /></div></details>

    <div class="chips pgs" role="tablist"><button v-for="(x, i) in m.paginas" :key="x.id" class="chip" role="tab" :aria-selected="at === Number(i)" :class="{ on: at === Number(i) }" @click="at = Number(i)">{{ x.titulo || 'Sin nombre' }}</button><button class="btn quiet" @click="addPage"><Icon n="plus" />Página</button></div>
    <p v-if="!now" class="empty">El modelo no tiene páginas. Añade una para empezar.</p>
    <template v-else>
      <div class="row"><input v-model="now.titulo" class="field" style="max-width: 280px" aria-label="Nombre de la página" /><button class="btn quiet" :disabled="!at" @click="shiftPage(-1)">Antes</button><button class="btn quiet" :disabled="at === m.paginas.length - 1" @click="shiftPage(1)">Después</button><span class="grow" /><button class="btn quiet" @click="paint('pagina', now, `Fondo de «${now.titulo}»`)"><Icon n="image" />{{ hasBg(now) ? 'Cambiar fondo' : 'Fondo' }}</button><button class="btn quiet" @click="dropPage">Quitar página</button></div>
      <section v-for="(g, i) in now.grupos" :key="g.id" class="gr" @dragover="canDrop(g) && $event.preventDefault()" @drop="drop(g)">
        <div class="row wrap"><input v-model="g.titulo" class="field name" aria-label="Nombre del grupo" /><select v-model="g.tipo" class="field" aria-label="Tipo de grupo" :disabled="!isTemp(g.id)" :title="isTemp(g.id) ? '' : 'No se puede cambiar en un grupo ya guardado'"><option v-for="[k, t] in GROUP_TYPES" :key="k" :value="k">{{ t }}</option></select>
          <label class="c"><input v-model="g.mostrarTitulo" type="checkbox" />Título visible</label><label class="c"><input v-model="g.oculto" type="checkbox" />Oculto</label><label v-if="g.tipo !== 'C'" class="c" title="Los personajes con listas del mismo código pueden pasarse elementos">Código<input v-model="g.codigo" class="field code" maxlength="60" spellcheck="false" /></label><span class="grow" />
          <button class="btn quiet" @click="paint('grupo', g, `Fondo de «${g.titulo}»`)">{{ hasBg(g) ? 'Cambiar fondo' : 'Fondo' }}</button><button class="btn quiet" :disabled="!i" @click="move(now.grupos, Number(i), -1)">Subir</button><button class="btn quiet" :disabled="Number(i) === now.grupos.length - 1" @click="move(now.grupos, Number(i), 1)">Bajar</button><button class="btn quiet" @click="remove(`el grupo «${g.titulo}»`, g.campos, () => now.grupos.splice(now.grupos.indexOf(g), 1))">Quitar</button></div>
        <div v-for="(c, j) in g.campos" :key="c.id" class="fl" :class="{ on: open === c.id }" :draggable="open !== c.id" @dragstart="drag = { c, g }" @dragover="canDrop(g) && $event.preventDefault()" @drop.stop="drop(g, c)">
          <div class="row"><button class="grow row" :aria-expanded="open === c.id" @click="open = open === c.id ? null : c.id"><strong class="cut">{{ c.etiqueta || 'Sin nombre' }}</strong><span class="soft cut">{{ FIELD_TYPES.find(([k]) => k === c.tipo)?.[1] }}{{ c.tirada ? ' · con tirada' : '' }}{{ c.privado ? ' · privado' : '' }}</span></button>
            <button class="btn quiet" :disabled="!j" :aria-label="`Subir ${c.etiqueta}`" @click="move(g.campos, Number(j), -1)">Subir</button><button class="btn quiet" :disabled="Number(j) === g.campos.length - 1" :aria-label="`Bajar ${c.etiqueta}`" @click="move(g.campos, Number(j), 1)">Bajar</button><button class="ico" title="Quitar" :aria-label="`Quitar ${c.etiqueta}`" @click="remove(`el campo «${c.etiqueta}»`, [c], () => g.campos.splice(g.campos.indexOf(c), 1))"><Icon n="trash" /></button></div>
          <SheetFieldForm v-if="open === c.id" :field="c" :variables="variables" :used="names()" :list="g.tipo !== 'C'" /></div>
        <button class="btn quiet" style="margin-top: 6px" @click="addField(g)"><Icon n="plus" />Campo</button>
      </section>
      <button class="btn" style="margin-top: 14px" @click="addGroup"><Icon n="plus" />Añadir grupo</button>
    </template>
  </template>
  <SheetBackground v-if="bg" :target="bg.t" :title="bg.title" :asset-key="bg.key" :preview="files.get(bg.key)?.url" @file="setFile(bg!.key, $event)" @close="bg = null" />
  <PlayModal v-if="gone" :title="gone.used ? 'No se puede quitar' : 'Quitar del modelo'" @close="gone = null">
    <p v-if="gone.used === null" class="soft" role="status">Comprobando si hay personajes que lo usan…</p>
    <p v-else-if="gone.used">Hay {{ gone.used === 1 ? '1 dato guardado' : `${gone.used} datos guardados` }} de personajes en {{ gone.what }}. Puedes ocultar el grupo en su lugar.</p>
    <template v-else><p>¿Quitar {{ gone.what }}? Se borrará al guardar el modelo.</p><p v-if="gone.uses.length" class="note">Dejarán de funcionar: {{ gone.uses.join(', ') }}.</p></template>
    <div class="row" style="margin-top: 14px"><button v-if="gone.used === 0" class="btn danger" @click="gone.run(); gone = null">Quitar</button><button class="btn quiet" @click="gone = null">{{ gone.used ? 'Entendido' : 'Cancelar' }}</button></div></PlayModal>
</template>
<style scoped>
.head { position: sticky; top: 0; background: var(--main); padding: 8px 0; z-index: 2; border-bottom: 1px solid var(--line); margin-bottom: 14px } .head h2 { font-size: 17px } .box { border: 1px solid var(--line); border-radius: 10px; padding: 10px 14px } summary { cursor: pointer; font-weight: 600 } .in { display: grid; gap: 14px; margin-top: 12px } .cols { display: grid; grid-template-columns: repeat(auto-fit, minmax(190px, 1fr)); gap: 12px } .cols select.field { width: 100% }
.pgs { margin: 18px 0 12px } .gr { border: 1px solid var(--line); border-radius: 10px; padding: 12px 14px; margin-top: 14px } .wrap { flex-wrap: wrap } .name { width: 220px; font-weight: 600 } .code { width: 110px } .fl { border-top: 1px solid var(--line); padding: 6px 0 } .gr > .fl:first-of-type { margin-top: 10px } .fl.on { padding-bottom: 14px } .fl .btn { padding: 3px 7px } .fl.on > .row { margin-bottom: 12px } ul.note { padding-left: 28px }
</style>
