<script setup lang="ts">
import { computed, ref, shallowRef } from 'vue'
import { act, api } from '../lib/api'
import { download, exportItems, isEmpty, itemMax, move, plain, showValue, sortItems, type ItemOrder } from '../lib/game'
import { attempt, toast } from '../lib/store'
import { look } from '../lib/look'
import { debounce, rankBy } from '../lib/util'
import Icon from './Icon.vue'
import PlayModal from './PlayModal.vue'
import SheetInput from './SheetInput.vue'

/** Grupo de la ficha que es una lista: equipo, armas, conjuros… */
const p = defineProps<{ character: any; group: any; game: number; editable?: boolean; rollable?: boolean }>()
const emit = defineEmits<{ change: []; roll: [field: any, item: number]; items: [list: any[]] }>()
const who = computed(() => p.character.id), items = computed<any[]>(() => p.character.listasPorGrupo?.[p.group.id] ?? []), fields = computed<any[]>(() => p.group.campos ?? [])
const mode = ref<ItemOrder>(p.character.ordenesLista?.[p.group.id] ?? 'personalizado'), view = computed(() => sortItems(items.value, mode.value, fields.value[0]))
const title = (x: any) => (fields.value[0] && showValue(fields.value[0], x.valores[fields.value[0].campo])) || 'Sin nombre'
const value = (x: any, c: any) => { const m = itemMax(p.group, x, c); return `${c.tipo === 'D' ? 'd' : ''}${showValue(c, x.valores[c.campo])}${m ? ` / ${m}` : ''}` }
const rest = (x: any) => fields.value.slice(1).filter((c) => !isEmpty(c, x.valores[c.campo]))
const brief = (x: any) => rest(x).map((c) => (c.tipo === 'B' ? c.etiqueta : `${c.etiqueta} ${value(x, c)}`)).join(' · ')
const at = ref(0), more = ref(false), marking = ref(false), marked = ref<number[]>([]), busy = ref(false), error = ref('')

async function run(f: () => Promise<any>, done = '') {
  if (busy.value) return false
  busy.value = true; error.value = ''
  try { const r = await f(); const warn = [r?.aviso_maximo, r?.aviso_tirada].filter(Boolean).join(' '); if (warn) toast(warn, true); else if (done) toast(done); return true } catch (e: any) { error.value = e.message; return false } finally { busy.value = false }
}
// ---------- Añadir y editar ----------
const form = shallowRef<any>(null), draft = ref<Record<string, any>>({})
async function create() { const r = await attempt(api.fresh(`/api/fichas/lista/nuevo-item/${who.value}/${p.group.id}`)); if (r?.item) edit(r.item); else if (r) toast(r.error || 'No se puede añadir ahora.', true) }
function edit(x: any) { error.value = ''; draft.value = { ...x.valores }; form.value = x }
async function save() { if (await run(() => act('game.saveItem', who.value, p.group.id, form.value.id, draft.value), form.value.id ? 'Guardado.' : 'Añadido.')) { form.value = null; emit('change') } }
// ---------- Orden ----------
const send = debounce((ids: number[]) => { attempt(act('game.sortItems', who.value, p.group.id, ids)) }, 700)
function shift(x: any, d: number) { const l = [...items.value]; if (move(l, l.indexOf(x), d)) { emit('items', l); send(l.map((i) => i.id)) } }
async function setMode(m: ItemOrder) { const was = mode.value; mode.value = m; if (!(await run(() => act('game.setItemOrder', who.value, p.group.id, m)))) mode.value = was }
let drag: any = null
const drop = (x: any) => { if (drag && drag !== x) { const l = items.value.filter((i) => i !== drag); l.splice(items.value.indexOf(x), 0, drag); emit('items', l); send(l.map((i) => i.id)) } drag = null }
// ---------- Borrar, copiar y mover ----------
const gone = ref<number[] | null>(null), sent = shallowRef<{ ids: number[]; how: 'copiar' | 'mover' } | null>(null), dests = ref<any[] | null>(null), to = ref<number[]>([]), q = ref('')
const remove = async () => { if (await run(() => act('game.removeItems', who.value, p.group.id, gone.value), 'Borrado.')) { gone.value = null; marked.value = []; emit('change') } }
let scope: any = null
async function transfer(ids: number[]) {
  sent.value = { ids, how: 'copiar' }; to.value = []; q.value = ''; dests.value = null; error.value = ''
  try { const r = await api.fresh(`/api/fichas/lista/destinos/${who.value}/${p.group.id}?partida=${p.game}`); if (r.error) throw new Error(r.error); scope = r.partida; dests.value = r.destinos ?? [] } catch (e: any) { error.value = e.message; dests.value = [] }
}
async function move2() { const s = sent.value!; if (await run(() => act('game.moveItems', who.value, p.group.id, s.how, s.ids, to.value, scope?.id), s.how === 'mover' ? 'Movido.' : 'Copiado.')) { sent.value = null; marked.value = []; if (s.how === 'mover') emit('change') } }
async function load(f?: File) {
  if (!f) return
  if (f.size > 2e6) return toast('El archivo pesa más de 2 MB.', true)
  const text = await f.text()
  if (await run(() => act('game.importItems', who.value, p.group.id, text), 'Lista añadida.')) emit('change')
}
const label = (n: number) => (n === 1 ? 'un elemento' : `${n} elementos`)
</script>
<template>
  <div v-if="editable" class="row ctl"><button class="btn quiet" :disabled="busy" @click="create"><Icon n="plus" />Añadir</button><span class="grow" /><button class="btn quiet" :aria-expanded="more" @click="more = !more">Opciones</button></div>
  <div v-if="more" class="note opts"><label v-if="items.length > 1" class="c">Orden<select class="field" :value="mode" @change="setMode(($event.target as HTMLSelectElement).value as ItemOrder)"><option value="personalizado">El mío</option><option value="alfabetico">Alfabético</option><option value="anadido">Según se añadió</option></select></label>
    <button v-if="items.length" class="btn quiet" @click="marking = !marking; marked = []">{{ marking ? 'Terminar' : 'Elegir varios' }}</button><button v-if="items.length" class="btn quiet" @click="download(`${character.nombre} ${group.titulo}`, exportItems(group, items))">Guardar en un archivo</button><label class="btn quiet">Añadir desde un archivo<input type="file" accept=".json,application/json" class="hide" @change="load(($event.target as HTMLInputElement).files?.[0]); ($event.target as HTMLInputElement).value = ''" /></label></div>
  <p v-if="error && !form && !sent && !gone" class="note" role="alert">{{ error }}</p>
  <p v-if="!items.length" class="soft none">Lista vacía.</p>
  <div v-for="x in view" :key="x.id" class="it" :draggable="editable && mode === 'personalizado' && !marking && at !== x.id" @dragstart="drag = x" @dragover.prevent @drop="drop(x)">
    <div class="row"><input v-if="marking" v-model="marked" type="checkbox" :value="x.id" :aria-label="`Elegir ${title(x)}`" /><button class="grow head" :aria-expanded="at === x.id" @click="at = at === x.id ? 0 : x.id"><strong>{{ title(x) }}</strong><small v-if="at !== x.id && rest(x).length" class="hint two">{{ brief(x) }}</small></button>
      <template v-if="rollable"><button v-for="c in fields.filter((c) => c.tirada)" :key="c.id" class="ico die" :title="`Tirar ${c.etiqueta}`" :aria-label="`Tirar ${c.etiqueta} de ${title(x)}`" @click="emit('roll', c, x.id)"><Icon n="dice" /></button></template></div>
    <div v-if="at === x.id" class="open"><dl><template v-for="c in rest(x)" :key="c.id"><dt class="soft">{{ c.etiqueta }}</dt><dd>{{ plain(value(x, c)) }}</dd></template></dl>
      <div v-if="editable" class="chips"><button class="chip" @click="edit(x)">Editar</button><template v-if="mode === 'personalizado' && items.length > 1"><button class="chip" :disabled="items[0] === x" @click="shift(x, -1)">Subir</button><button class="chip" :disabled="items.at(-1) === x" @click="shift(x, 1)">Bajar</button></template><button v-if="group.codigo" class="chip" @click="transfer([x.id])">Dar a otro</button><button class="chip" @click="gone = [x.id]; error = ''">Borrar</button></div></div>
  </div>
  <div v-if="marking && marked.length" class="row foot"><span class="grow soft">{{ label(marked.length) }}</span><button v-if="group.codigo" class="btn" @click="transfer([...marked])">Dar a otro</button><button class="btn danger" @click="gone = [...marked]; error = ''">Borrar</button></div>

  <PlayModal v-if="form" :title="form.id ? title(form) : `Añadir a ${group.titulo || 'la lista'}`" @close="form = null"><form @submit.prevent="save">
    <div v-for="c in fields.filter((c) => c.tipo !== '=')" :key="c.id" class="f"><strong>{{ c.etiqueta }}</strong><SheetInput v-model="draft[c.campo]" :field="c" @enter="save" @cancel="form = null" /></div>
    <p v-if="error" class="note" role="alert">{{ error }}</p><div class="row"><button class="btn main" :disabled="busy">{{ busy ? 'Guardando…' : 'Guardar' }}</button><button type="button" class="btn quiet" @click="form = null">Cancelar</button></div></form></PlayModal>
  <PlayModal v-if="gone" title="Borrar de la lista" @close="gone = null"><p>¿Borrar {{ gone.length === 1 ? `«${title(items.find((i) => i.id === gone![0]) ?? { valores: {} })}»` : label(gone.length) }}? No se puede deshacer.</p><p v-if="error" class="note" role="alert">{{ error }}</p><div class="row" style="margin-top: 14px"><button class="btn danger" :disabled="busy" @click="remove">Borrar</button><button class="btn quiet" @click="gone = null">Cancelar</button></div></PlayModal>
  <PlayModal v-if="sent" :title="`Dar ${label(sent.ids.length)} a otro personaje`" @close="sent = null"><p v-if="!dests" class="soft" role="status">Buscando personajes…</p>
    <p v-else-if="!dests.length && !error" class="soft">No hay otros personajes de la partida que puedas editar y tengan esta misma lista.</p>
    <form v-else-if="dests.length" @submit.prevent="move2"><div class="seg"><button v-for="[k, t] in ([['copiar', 'Copiar'], ['mover', 'Mover']] as const)" :key="k" type="button" :class="{ on: sent.how === k }" @click="sent = { ...sent, how: k }">{{ t }}</button></div>
      <input v-if="dests.length > 8" v-model="q" class="field" type="search" placeholder="Buscar personaje" aria-label="Buscar personaje" /><div class="who"><label v-for="d in rankBy(dests, q, d => d.nombre, undefined, undefined, look.scene.approximate)" :key="d.id" class="c"><input v-model="to" type="checkbox" :value="d.id" />{{ d.nombre }}</label></div>
      <div class="row"><button class="btn main" :disabled="busy || !to.length">{{ sent.how === 'mover' ? 'Mover' : 'Copiar' }}</button><button type="button" class="btn quiet" @click="sent = null">Cancelar</button></div></form>
    <p v-if="error" class="note" role="alert">{{ error }}</p></PlayModal>
</template>
<style scoped>
.ctl .btn { padding: 3px 8px } .opts { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; margin: 4px 0 8px } .none { padding: 4px 0 } .it { border-bottom: 1px solid var(--line); padding: 5px 0 } .head { display: grid } .two { display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden } .die { color: var(--accent); width: 26px; height: 26px }
.open { padding: 4px 0 6px } dl { display: grid; grid-template-columns: auto 1fr; gap: 2px 12px; margin: 0 0 8px } dd { margin: 0; overflow-wrap: anywhere } .foot { position: sticky; bottom: 0; background: var(--main); padding: 8px 0 } .hide { position: absolute; width: 1px; height: 1px; opacity: 0 } .who { display: grid; gap: 6px; max-height: 40vh; overflow: auto } div.f { display: grid; gap: 4px }
</style>
