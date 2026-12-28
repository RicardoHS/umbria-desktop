<script setup lang="ts">
import { computed, onMounted, reactive, ref, shallowRef } from 'vue'
import { act, api } from '../lib/api'
import { abs } from '../lib/sanitize'
import { toast } from '../lib/store'
import { debounce } from '../lib/util'
import Editor from './Editor.vue'
import PlayModal from './PlayModal.vue'
import Prose from './Prose.vue'
import SheetValues from './SheetValues.vue'

/** Biblioteca pública de personajes. Con `game` los copia directamente a esa partida. */
const p = defineProps<{ game?: number; groups?: any[] }>()
const emit = defineEmits<{ copied: [] }>()
const f = reactive({ q: '', reglamento: '', modelo: '', usuario: '', etiqueta: '', pagina: 1 })
const data = shallowRef<any>(null), opts = shallowRef<any>({}), busy = ref(false), error = ref('')
let turn = 0
async function load(fresh = false) {
  const t = ++turn, { etiqueta, pagina, ...rest } = f
  const path = `/personajes/biblioteca/api/listado?${new URLSearchParams({ ...rest, q: f.q.trim(), ...(etiqueta ? { etiquetas: etiqueta } : {}), pagina: String(pagina) })}`
  busy.value = true; error.value = ''
  try { const r = fresh ? await api.fresh(path) : (await api.cached(path, 1_800_000)).data; if (t === turn) { data.value = r; if (r.opciones) opts.value = r.opciones } } catch (e: any) { if (t === turn) error.value = e.message } finally { if (t === turn) busy.value = false }
}
onMounted(() => load())
const again = () => { f.pagina = 1; load() }, soon = debounce(again, 450)
const FILTERS = [['reglamento', 'reglamentos', 'titulo', 'Todos los reglamentos'], ['modelo', 'modelos', 'descripcion', 'Todas las fichas'], ['usuario', 'usuarios', 'username', 'Cualquier autor'], ['etiqueta', 'etiquetas', 'nombre', 'Todas las etiquetas']] as const

// ---------- Ver uno: la ficha solo se pide al abrirlo ----------
const seen = shallowRef<any>(null), sheet = shallowRef<any>(null), sheetError = ref('')
async function look(x: any) {
  seen.value = x; sheet.value = null; sheetError.value = ''; mode.value = ''
  try { const r = (await api.cached(`/personajes/biblioteca/api/ficha/${x.id}`, 86_400_000)).data; if (seen.value === x) sheet.value = r.modelo } catch (e: any) { sheetError.value = e.message }
}

// ---------- Copiar ----------
const chosen = ref<any[]>([]), copying = ref(false), dests = ref<any[]>([]), dest = ref(p.game ?? 0), group = ref(0), any = ref(false), note = ref(''), fail = ref(''), working = ref(false)
const toggle = (x: any) => { chosen.value = chosen.value.some((c) => c.id === x.id) ? chosen.value.filter((c) => c.id !== x.id) : [...chosen.value, x] }
async function places() {
  fail.value = ''; note.value = ''; working.value = true
  try {
    const r = await api.fresh(`/personajes/biblioteca/api/destinos?${new URLSearchParams([...chosen.value.map((c) => ['pj', String(c.id)]), ['todos_reglamentos', any.value ? '1' : '0']])}`)
    dests.value = r.items ?? []; note.value = r.aviso || ''
    if (!dests.value.some((d) => Number(d.id) === dest.value)) dest.value = p.game ? -1 : 0
    else if (p.game) dest.value = p.game
  } catch (e: any) { fail.value = e.message } finally { working.value = false }
}
const start = (x?: any) => { if (x && !chosen.value.some((c) => c.id === x.id)) chosen.value = [...chosen.value, x]; seen.value = null; copying.value = true; dest.value = p.game ?? 0; places() }
async function copy() {
  if (working.value || dest.value <= 0) return
  working.value = true; fail.value = ''
  try { const r = await act('game.libraryCopy', dest.value, chosen.value.map((c) => c.id), group.value || undefined, any.value); toast(r?.mensaje || 'Personajes copiados.'); chosen.value = []; copying.value = false; emit('copied') } catch (e: any) { fail.value = e.message } finally { working.value = false }
}

// ---------- Los propios ----------
const mode = ref<'' | 'edit' | 'remove'>(''), form = reactive({ system: 0, html: '', tags: [] as number[] }), choices = shallowRef<any>(null)
async function edit() {
  mode.value = 'edit'; fail.value = ''; choices.value = null
  try { const r = await api.fresh(`/personajes/biblioteca/api/editar/${seen.value.id}`); Object.assign(form, { system: Number(r.info.reglamento?.id ?? 0), html: r.descripcion_edicion ?? r.info.descripcion ?? '', tags: r.info.etiquetas.map((t: any) => Number(t.id)) }); choices.value = r.opciones } catch (e: any) { fail.value = e.message }
}
async function change(what: 'edit' | 'remove') {
  working.value = true; fail.value = ''
  try { if (what === 'edit') await act('game.libraryEdit', seen.value.id, form.system, form.html, form.tags); else await act('game.libraryRemove', seen.value.id); toast(what === 'edit' ? 'Cambios guardados.' : 'Retirado de la biblioteca.'); seen.value = null; await load(true) } catch (e: any) { fail.value = e.message } finally { working.value = false }
}
const total = computed(() => data.value?.paginas ?? 1)
</script>
<template>
  <div class="row find"><input v-model="f.q" class="field grow" type="search" placeholder="Buscar personajes" aria-label="Buscar en la biblioteca" @input="soon" />
    <select v-for="[k, list, label, all] in FILTERS" :key="k" v-model="f[k]" class="field sel" :aria-label="all" @change="again"><option value="">{{ all }}</option><option v-for="o in opts[list] ?? []" :key="o.id" :value="String(o.id)">{{ o[label] }}</option></select></div>
  <p v-if="error" class="note" role="alert">{{ error }} <button class="btn quiet" @click="load(true)">Reintentar</button></p>
  <p v-if="busy && !data" class="empty" role="status">Abriendo la biblioteca…</p>
  <template v-if="data">
    <p class="hint" style="margin-top: 10px">{{ data.total === 1 ? '1 personaje' : `${data.total} personajes` }}</p>
    <div class="grid lib"><article v-for="x in data.items" :key="x.id" class="card" :class="{ on: chosen.some((c) => c.id === x.id) }"><button class="row top" @click="look(x)"><img class="av" :src="abs(x.imagen)" alt="" loading="lazy" /><span class="grow"><h3 class="cut">{{ x.nombre }}</h3><small class="hint cut" style="display: block">{{ [x.reglamento?.titulo, x.autor].filter(Boolean).join(' · ') }}</small></span></button>
      <div v-if="x.etiquetas?.length" class="chips"><span v-for="t in x.etiquetas.slice(0, 5)" :key="t.id" class="chip">{{ t.nombre }}</span></div>
      <div class="row end"><button class="btn quiet" @click="look(x)">Ver ficha</button><span class="grow" /><label class="c"><input type="checkbox" :checked="chosen.some((c) => c.id === x.id)" @change="toggle(x)" />Elegir</label></div></article></div>
    <p v-if="!data.items.length" class="empty">No hay personajes con estos filtros.</p>
    <nav v-if="total > 1" class="row pages" aria-label="Páginas"><button class="btn" :disabled="f.pagina <= 1 || busy" @click="f.pagina--; load()">Anterior</button><span class="soft">Página {{ f.pagina }} de {{ total }}</span><button class="btn" :disabled="f.pagina >= total || busy" @click="f.pagina++; load()">Siguiente</button></nav>
  </template>
  <div v-if="chosen.length" class="row foot"><strong class="grow">{{ chosen.length === 1 ? chosen[0].nombre : `${chosen.length} personajes elegidos` }}</strong><button class="btn main" @click="start()">Copiar a {{ game ? 'esta' : 'una' }} partida</button><button class="btn quiet" @click="chosen = []">Quitar la selección</button></div>

  <PlayModal v-if="seen" :title="seen.nombre" wide @close="seen = null">
    <div class="row" style="align-items: start; margin-bottom: 14px"><img class="av big" :src="abs(seen.imagen)" alt="" /><div class="grow"><p class="soft">{{ [seen.rol, seen.reglamento?.titulo, seen.modelo?.descripcion].filter(Boolean).join(' · ') }}</p><p class="hint">Publicado por {{ seen.autor }}</p><div class="row" style="margin-top: 8px"><button class="btn main" @click="start(seen)">Copiar a {{ game ? 'esta' : 'una' }} partida</button><template v-if="seen.puede_editar && !mode"><button class="btn" @click="edit">Editar los datos</button><button class="btn quiet" @click="mode = 'remove'; fail = ''">Retirar</button></template></div></div></div>
    <div v-if="mode === 'remove'" class="note"><p>Dejará de estar en la biblioteca. Las copias que ya se hayan hecho no cambian.</p><div class="row" style="margin-top: 8px"><button class="btn danger" :disabled="working" @click="change('remove')">Retirar</button><button class="btn quiet" @click="mode = ''">Cancelar</button></div></div>
    <form v-if="mode === 'edit' && choices" @submit.prevent="change('edit')"><label class="f">Reglamento<select v-model="form.system" class="field"><option v-for="s in choices.reglamentos" :key="s.id" :value="Number(s.id)">{{ s.titulo }}</option></select></label>
      <div><Editor v-model="form.html" compact label="Descripción" /></div><div class="chips"><label v-for="t in choices.etiquetas" :key="t.id" class="chip" :class="{ on: form.tags.includes(Number(t.id)) }"><input v-model="form.tags" type="checkbox" :value="Number(t.id)" />{{ t.nombre }}</label></div>
      <div class="row"><button class="btn main" :disabled="working">Guardar</button><button type="button" class="btn quiet" @click="mode = ''">Cancelar</button></div></form>
    <p v-if="fail" class="note" role="alert">{{ fail }}</p>
    <template v-if="mode !== 'edit'"><Prose v-if="seen.descripcion_html" :html="seen.descripcion_html" /><p v-if="sheetError" class="note" role="alert">{{ sheetError }}</p><p v-else-if="!sheet" class="soft" role="status">Cargando la ficha…</p><SheetValues v-else :model="sheet" /></template>
  </PlayModal>
  <PlayModal v-if="copying" :title="chosen.length === 1 ? `Copiar «${chosen[0].nombre}»` : `Copiar ${chosen.length} personajes`" @close="copying = false">
    <form @submit.prevent="copy"><p v-if="working && !dests.length" class="soft" role="status">Buscando partidas compatibles…</p>
      <label v-if="!game && (dests.length || !working)" class="f">Partida<select v-model="dest" class="field" style="width: 100%"><option :value="0" disabled>Elige una partida</option><option v-for="d in dests" :key="d.id" :value="Number(d.id)">{{ d.titulo }}</option></select><small v-if="!dests.length">No diriges ninguna partida compatible.</small></label>
      <p v-else-if="dest < 0 && !working">Esta partida usa otro reglamento. Marca la casilla para copiarlos de todas formas.</p>
      <label v-if="game && groups?.length" class="f">Grupo<select v-model="group" class="field"><option :value="0">Sin grupo</option><option v-for="g in groups" :key="g.id" :value="g.id">{{ g.descripcion }}</option></select></label>
      <label class="c"><input v-model="any" type="checkbox" @change="dest = game ?? 0; places()" />Permitir partidas de otros reglamentos</label>
      <p v-if="note" class="note">{{ note }}</p><p v-if="fail" class="note" role="alert">{{ fail }}</p>
      <div class="row"><button class="btn main" :disabled="working || dest <= 0">{{ working ? 'Un momento…' : 'Copiar' }}</button><button type="button" class="btn quiet" @click="copying = false">Cancelar</button></div></form>
  </PlayModal>
</template>
<style scoped>.find { flex-wrap: wrap } .find .grow { min-width: 200px } .sel { max-width: 180px } .lib .card { padding: 12px } .card.on { border-color: var(--accent) } .top { width: 100%; min-width: 0 } .end { margin-top: auto } .pages { justify-content: center; margin-top: 16px } .foot { position: sticky; bottom: 0; background: var(--main); border-top: 1px solid var(--line); padding: 10px 0; margin-top: 14px } .av.big { width: 84px; height: 84px }</style>
