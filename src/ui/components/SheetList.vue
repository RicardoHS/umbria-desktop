<script setup lang="ts">
import { computed, onMounted, ref, shallowRef } from 'vue'
import { act, api } from '../lib/api'
import { download, exportItems, itemMax, move, showValue, sortItems, type ItemOrder } from '../lib/game'
import { popup, type Items } from '../lib/menu'
import { attempt, toast } from '../lib/store'
import { look } from '../lib/look'
import { debounce, rankBy } from '../lib/util'
import Icon from './Icon.vue'
import PlayModal from './PlayModal.vue'
import SheetCard from './SheetCard.vue'
import SheetInput from './SheetInput.vue'
import SheetItem from './SheetItem.vue'

/** Grupo de la ficha que es una lista: equipo, armas, conjuros… */
const p = defineProps<{ character: any; group: any; game: number; editable?: boolean; rollable?: boolean; /** Carpeta de anexos que guarda la lista, en vez de un personaje. */ annex?: number; canMove?: boolean }>()
const emit = defineEmits<{ change: []; roll: [field: any, item: number]; items: [list: any[]] }>()
const who = computed(() => p.character.id), items = computed<any[]>(() => p.character.listasPorGrupo?.[p.group.id] ?? []), fields = computed<any[]>(() => p.group.campos ?? [])
/** Dónde se guarda: la misma lista vive en una ficha o en una carpeta de anexos, con servicios distintos. */
const src = p.annex
  ? { fresh: `/info/carpeta/${p.annex}?accion=grupo_ficha_nuevo`, dests: `/info/carpeta/${p.annex}?accion=grupo_ficha_destinos`, save: (id: number, v: object) => act('play.listSave', p.annex, id, v), remove: (l: number[]) => act('play.listRemove', p.annex, l), sort: (l: number[]) => act('play.listSort', p.annex, l), move: (how: string, l: number[], to: number[]) => act('play.listMove', p.annex, how, l, to), load: (t: string) => act('play.listImport', p.annex, t), order: (m: ItemOrder) => api.setPref(`annexOrder:${p.annex}`, m) }
  : { fresh: `/api/fichas/lista/nuevo-item/${who.value}/${p.group.id}`, dests: `/api/fichas/lista/destinos/${who.value}/${p.group.id}?partida=${p.game}`, save: (id: number, v: object) => act('game.saveItem', who.value, p.group.id, id, v), remove: (l: number[]) => act('game.removeItems', who.value, p.group.id, l), sort: (l: number[]) => act('game.sortItems', who.value, p.group.id, l), move: (how: string, l: number[], to: number[], game?: number) => act('game.moveItems', who.value, p.group.id, how, l, to, game), load: (t: string) => act('game.importItems', who.value, p.group.id, t), order: (m: ItemOrder) => act('game.setItemOrder', who.value, p.group.id, m) }
const movable = computed(() => (p.annex ? !!p.canMove : !!p.group.codigo))
const mode = ref<ItemOrder>(p.character.ordenesLista?.[p.group.id] ?? 'personalizado'), view = computed(() => sortItems(items.value, mode.value, fields.value[0]))
const title = (x: any) => (fields.value[0] && showValue(fields.value[0], x.valores[fields.value[0].campo])) || 'Sin nombre'
const value = (x: any, c: any) => { const m = itemMax(p.group, x, c); return `${c.tipo === 'D' ? 'd' : ''}${showValue(c, x.valores[c.campo])}${m ? ` / ${m}` : ''}` }
const more = ref(false), marking = ref(false), marked = ref<number[]>([]), busy = ref(false), error = ref('')

// En los anexos el orden elegido es de este equipo: la web tampoco lo guarda.
onMounted(async () => { if (p.annex) mode.value = (await api.pref(`annexOrder:${p.annex}`)) ?? 'personalizado' })
async function run(f: () => Promise<any>, done = '') {
  if (busy.value) return false
  busy.value = true; error.value = ''
  try { const r = await f(); const warn = [r?.aviso_maximo, r?.aviso_tirada].filter(Boolean).join(' '); if (warn) toast(warn, true); else if (done) toast(done); return true } catch (e: any) { error.value = e.message; return false } finally { busy.value = false }
}
// ---------- Añadir y editar ----------
const form = shallowRef<any>(null), draft = ref<Record<string, any>>({})
async function create() { const r = await attempt(api.fresh(src.fresh)); if (r?.item) edit(r.item); else if (r) toast(r.error || 'No se puede añadir ahora.', true) }
function edit(x: any) { error.value = ''; draft.value = { ...x.valores }; form.value = x }
async function save() { if (await run(() => src.save(form.value.id, draft.value), form.value.id ? 'Guardado.' : 'Añadido.')) { form.value = null; emit('change') } }
// ---------- Orden ----------
const send = debounce((ids: number[]) => { attempt(src.sort(ids)) }, 700)
function shift(x: any, d: number) { const l = [...items.value]; if (move(l, l.indexOf(x), d)) { emit('items', l); send(l.map((i) => i.id)) } }
async function setMode(m: ItemOrder) { const was = mode.value; mode.value = m; if (!(await run(() => src.order(m)))) mode.value = was }
let drag: any = null
const drop = (x: any) => { if (drag && drag !== x) { const l = items.value.filter((i) => i !== drag); l.splice(items.value.indexOf(x), 0, drag); emit('items', l); send(l.map((i) => i.id)) } drag = null }
// ---------- Borrar, copiar y mover ----------
const gone = ref<number[] | null>(null), sent = shallowRef<{ ids: number[]; how: 'copiar' | 'mover' } | null>(null), dests = ref<any[] | null>(null), to = ref<number[]>([]), q = ref('')
const remove = async () => { if (await run(() => src.remove(gone.value!), 'Borrado.')) { gone.value = null; marked.value = []; emit('change') } }
let scope: any = null
async function transfer(ids: number[]) {
  sent.value = { ids, how: 'copiar' }; to.value = []; q.value = ''; dests.value = null; error.value = ''
  try { const r = await api.fresh(src.dests); if (r.error) throw new Error(r.error); scope = r.partida; dests.value = r.destinos ?? [] } catch (e: any) { error.value = e.message; dests.value = [] }
}
async function move2() { const s = sent.value!; if (await run(() => src.move(s.how, s.ids, to.value, scope?.id), s.how === 'mover' ? 'Movido.' : 'Copiado.')) { sent.value = null; marked.value = []; if (s.how === 'mover') emit('change') } }
async function load(f?: File) {
  if (!f) return
  if (f.size > 2e6) return toast('El archivo pesa más de 2 MB.', true)
  const text = await f.text()
  if (await run(() => src.load(text), 'Lista añadida.')) emit('change')
}
const options = (x: any): Items => [
  { t: 'Editar', i: 'edit', run: () => edit(x) },
  ...(mode.value === 'personalizado' && items.value.length > 1 ? [items.value[0] !== x && { t: 'Subir', i: 'fold', run: () => shift(x, -1) }, items.value.at(-1) !== x && { t: 'Bajar', i: 'fold', run: () => shift(x, 1) }] : []),
  movable.value && { t: p.annex ? 'Dar a un personaje' : 'Dar a otro personaje', i: 'user', run: () => transfer([x.id]) }, '-', { t: 'Borrar…', i: 'trash', danger: true, run: () => { gone.value = [x.id]; error.value = '' } },
]
const label = (n: number) => (n === 1 ? 'un elemento' : `${n} elementos`)
</script>
<template>
  <SheetCard :group="group">
  <template v-if="editable" #acts><button class="btn quiet" :disabled="busy" @click="create"><Icon n="plus" />Añadir</button><button class="ico" :aria-expanded="more" title="Opciones de la lista" aria-label="Opciones de la lista" @click="more = !more"><Icon n="more" /></button></template>
  <div v-if="more" class="note opts"><label v-if="items.length > 1" class="c">Orden<select class="field" :value="mode" @change="setMode(($event.target as HTMLSelectElement).value as ItemOrder)"><option value="personalizado">El mío</option><option value="alfabetico">Alfabético</option><option value="anadido">Según se añadió</option></select></label>
    <button v-if="items.length" class="btn quiet" @click="marking = !marking; marked = []">{{ marking ? 'Terminar' : 'Elegir varios' }}</button><button v-if="items.length" class="btn quiet" @click="download(`${character.nombre} ${group.titulo}`, exportItems(group, items))">Guardar en un archivo</button><label class="btn quiet">Añadir desde un archivo<input type="file" accept=".json,application/json" class="hide" @change="load(($event.target as HTMLInputElement).files?.[0]); ($event.target as HTMLInputElement).value = ''" /></label></div>
  <p v-if="error && !form && !sent && !gone" class="note" role="alert">{{ error }}</p>
  <p v-if="!items.length" class="soft none">Lista vacía.</p>
  <div class="its" :class="{ cards: group.tipo === 'F', wide: fields.some((c) => c.tipo === 'T') }"><SheetItem v-for="(x, i) in view" :key="x.id" :fields="fields" :kind="group.tipo" :value="(c) => x.valores[c.campo]" :show="(c) => value(x, c)" :first="!i" :rollable="rollable" :draggable="editable && mode === 'personalizado' && !marking" @roll="emit('roll', $event, x.id)" @dragstart="drag = x" @dragover.prevent @drop="drop(x)" @contextmenu="editable && popup($event, options(x))">
    <template v-if="editable" #acts><input v-if="marking" v-model="marked" type="checkbox" :value="x.id" :aria-label="`Elegir ${title(x)}`" /><button v-else class="ico dots" :title="`Opciones de ${title(x)}`" :aria-label="`Opciones de ${title(x)}`" @click="popup($event, options(x), true)"><Icon n="more" /></button></template></SheetItem></div>
  <div v-if="marking && marked.length" class="row foot"><span class="grow soft">{{ label(marked.length) }}</span><button v-if="movable" class="btn" @click="transfer([...marked])">{{ annex ? 'Dar a un personaje' : 'Dar a otro' }}</button><button class="btn danger" @click="gone = [...marked]; error = ''">Borrar</button></div>
  </SheetCard>

  <PlayModal v-if="form" :title="form.id ? title(form) : `Añadir a ${group.titulo || 'la lista'}`" @close="form = null"><form @submit.prevent="save">
    <div v-for="c in fields.filter((c) => c.tipo !== '=')" :key="c.id" class="f"><strong>{{ c.etiqueta }}</strong><SheetInput v-model="draft[c.campo]" :field="c" @enter="save" @cancel="form = null" /></div>
    <p v-if="error" class="note" role="alert">{{ error }}</p><div class="row"><button class="btn main" :disabled="busy">{{ busy ? 'Guardando…' : 'Guardar' }}</button><button type="button" class="btn quiet" @click="form = null">Cancelar</button></div></form></PlayModal>
  <PlayModal v-if="gone" title="Borrar de la lista" @close="gone = null"><p>¿Borrar {{ gone.length === 1 ? `«${title(items.find((i) => i.id === gone![0]) ?? { valores: {} })}»` : label(gone.length) }}? No se puede deshacer.</p><p v-if="error" class="note" role="alert">{{ error }}</p><div class="row" style="margin-top: 14px"><button class="btn danger" :disabled="busy" @click="remove">Borrar</button><button class="btn quiet" @click="gone = null">Cancelar</button></div></PlayModal>
  <PlayModal v-if="sent" :title="`Dar ${label(sent.ids.length)} a ${annex ? 'un' : 'otro'} personaje`" @close="sent = null"><p v-if="!dests" class="soft" role="status">Buscando personajes…</p>
    <p v-else-if="!dests.length && !error" class="soft">{{ annex ? 'Ningún personaje de la partida que puedas editar tiene esta lista en su ficha.' : 'No hay otros personajes de la partida que puedas editar y tengan esta misma lista.' }}</p>
    <form v-else-if="dests.length" @submit.prevent="move2"><div class="seg"><button v-for="[k, t] in ([['copiar', 'Copiar'], ['mover', 'Mover']] as const)" :key="k" type="button" :class="{ on: sent.how === k }" @click="sent = { ...sent, how: k }">{{ t }}</button></div>
      <input v-if="dests.length > 8" v-model="q" class="field" type="search" placeholder="Buscar personaje" aria-label="Buscar personaje" /><div class="who"><label v-for="d in rankBy(dests, q, d => d.nombre, undefined, undefined, look.scene.approximate)" :key="d.id" class="c"><input v-model="to" type="checkbox" :value="d.id" />{{ d.nombre }}</label></div>
      <div class="row"><button class="btn main" :disabled="busy || !to.length">{{ sent.how === 'mover' ? 'Mover' : 'Copiar' }}</button><button type="button" class="btn quiet" @click="sent = null">Cancelar</button></div></form>
    <p v-if="error" class="note" role="alert">{{ error }}</p></PlayModal>
</template>
<style scoped>
.opts { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; margin: 0 0 8px } .none { padding: 4px 0 } .foot { position: sticky; bottom: 0; background: var(--raise); padding: 8px 0 } .hide { position: absolute; width: 1px; height: 1px; opacity: 0 } .who { display: grid; gap: 6px; max-height: 40vh; overflow: auto } div.f { display: grid; gap: 4px }
.dots { width: 26px; height: 26px }
.its.cards { display: grid; gap: 8px } @container sheet (min-width: 560px) { .its.cards:not(.wide) { grid-template-columns: repeat(auto-fill, minmax(260px, 1fr)) } }
</style>
