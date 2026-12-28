<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue'
import { change, read, type Open } from '../lib/autorol'
import { attempt } from '../lib/store'
import { look } from '../lib/look'
import { rankBy } from '../lib/util'
import Editor from './Editor.vue'
import Icon from './Icon.vue'

const p = defineProps<{ st: Open }>(), emit = defineEmits<{ go: [number] }>()
const groups = ref<any[] | null>(null), error = ref(''), q = ref(''), use = ref(''), item = ref<any>(null), group = ref<any>(null), wrong = ref(''), busy = ref(false), opened = ref(0), uses = ref<any[] | null>(null)
async function load() { error.value = ''; try { const r = await read(`item/listado/${p.st.id}`); if (r.mensaje) throw new Error(r.mensaje); groups.value = r.tipos } catch (e: any) { error.value = e.message } }
onMounted(load)
const used = (i: any) => new Set([...(i.condiciones ?? []), ...(i.consecuencias ?? [])].map((x: any) => x.escenaId)).size
const shown = computed(() => (groups.value ?? []).map(g => {
  const items = g.items.filter((i: any) => !use.value || (use.value === 'yes') === !!used(i)).sort((a: any, b: any) => a.slug.localeCompare(b.slug))
  return { g, items: rankBy(items, q.value, (i: any) => i.nombre || i.slug, i => i.slug + ' ' + i.descripcion, undefined, look.scene.approximate) }
}).filter(x => (x.g.id && !q.value.trim() && !use.value) || x.items.length))
const own = computed(() => (groups.value ?? []).filter((g) => g.id))
const newItem = (g = 0) => { wrong.value = ''; item.value = reactive({ id: 0, slug: '', nombre: '', descripcion: '', explicacion: '', tipoId: g, multijugador: false }) }
const editItem = (i: any) => { wrong.value = ''; item.value = reactive({ ...i, descripcion: i.descripcion ?? '', explicacion: i.explicacion ?? '', tipoId: i.tipoId || 0 }) }
const editGroup = (g?: any) => { wrong.value = ''; group.value = reactive(g ? { ...g } : { id: 0, nombre: '', descripcion: '', textoSuma: '', textoResta: '', textoAsigna: '', textoComprueba: '' }) }
async function run(f: () => Promise<any>) { busy.value = true; wrong.value = ''; try { await f(); item.value = group.value = null; await load(); await p.st.reload().catch(() => {}) } catch (e: any) { wrong.value = e.message } finally { busy.value = false } }
const saveItem = () => run(() => change('saveItem', p.st.id, { ...item.value, nombre: item.value.nombre.trim() || item.value.slug }))
async function toggle(i: any) { if (opened.value === i.id) { opened.value = 0; return } opened.value = i.id; uses.value = null; const r = await attempt(read(`item/usos/${p.st.id}/${i.id}?todos=1`)); if (opened.value === i.id) uses.value = r?.usos ?? [] }
const sure = ref<{ t: string; b: string; f: () => Promise<any> } | null>(null)
const TEXTS = [['textoComprueba', 'Al comprobarlo'], ['textoAsigna', 'Al darle un valor'], ['textoSuma', 'Al sumar'], ['textoResta', 'Al restar']]
</script>
<template>
  <div class="scroll"><div class="page"><div class="row"><h1 class="grow" style="font-size: 22px">Objetos y variables</h1><button class="btn" @click="editGroup()">Nuevo grupo</button><button class="btn main" @click="newItem()"><Icon n="plus" />Nuevo objeto</button></div>
    <p class="hint">Todo lo que la historia recuerda: llaves, puntos de vida, si ya se habló con alguien… Los enlaces y textos los comprueban o los cambian.</p>
    <div class="row" style="margin-top: 14px"><input v-model="q" class="field grow" type="search" placeholder="Buscar" aria-label="Buscar objetos" /><select v-model="use" class="field" aria-label="Uso"><option value="">Todos</option><option value="yes">En uso</option><option value="no">Sin usar</option></select></div>
    <p v-if="error" class="empty">{{ error }}<br /><button class="btn" @click="load">Reintentar</button></p><p v-else-if="!groups" class="empty">Cargando…</p><p v-else-if="!shown.length" class="empty">{{ q || use ? 'Nada coincide con la búsqueda.' : 'Todavía no hay objetos. También se crean solos al escribir una condición con un nombre nuevo.' }}</p>
    <section v-for="{ g, items } in shown" :key="g.id"><div class="row" style="margin-top: 22px"><h2 class="grow">{{ g.id ? g.nombre : 'Sin grupo' }}</h2><template v-if="g.id"><button class="ico" title="Añadir objeto a este grupo" aria-label="Añadir objeto a este grupo" @click="newItem(g.id)"><Icon n="plus" /></button><button class="ico" title="Modificar grupo" aria-label="Modificar grupo" @click="editGroup(g)"><Icon n="edit" /></button><button class="ico" title="Borrar grupo" aria-label="Borrar grupo" @click="sure = { t: `¿Borrar el grupo «${g.nombre}»?`, b: 'Sus objetos se conservan, sin grupo.', f: () => change('removeGroup', g.id) }"><Icon n="trash" /></button></template></div>
      <div v-if="items.length" class="list" style="margin-top: 6px"><template v-for="i in items" :key="i.id"><div><span class="grow"><strong>{{ i.nombre }}</strong> <code v-if="i.slug !== i.nombre" class="soft">{{ i.slug }}</code></span><button class="btn quiet" :aria-expanded="opened === i.id" @click="toggle(i)">{{ used(i) ? `${used(i)} ${used(i) === 1 ? 'escena' : 'escenas'}` : 'Sin usar' }}</button><button class="ico" title="Modificar" :aria-label="`Modificar ${i.nombre}`" @click="editItem(i)"><Icon n="edit" /></button><button class="ico" title="Borrar" :aria-label="`Borrar ${i.nombre}`" @click="sure = { t: `¿Borrar «${i.nombre}»?`, b: used(i) ? 'Se usa en la historia: esas condiciones y cambios dejarán de funcionar.' : 'No se puede recuperar.', f: () => change('removeItem', st.id, i.id) }"><Icon n="trash" /></button></div>
        <div v-if="opened === i.id" style="display: block"><p v-if="!uses" class="soft">Cargando…</p><p v-else-if="!uses.length" class="soft">No se usa en ninguna escena.</p><button v-for="u in uses" :key="`${u.clase}${u.id}`" class="sc" @click="emit('go', u.escenaId)"><span class="grow cut">{{ u.codigo }} {{ u.titulo }}</span><small>{{ u.clase === 'condicion' ? 'Se comprueba' : 'Cambia' }} en {{ u.origen === 'enlace' ? 'un enlace' : 'un texto' }}: {{ u.expresion }}</small></button></div></template></div>
      <p v-else class="hint">Grupo vacío.</p></section>
  </div></div>
  <div v-if="item || group" class="veil" @keydown.esc="item = group = null"><div class="modal" role="dialog" aria-modal="true">
    <template v-if="item"><h2>{{ item.id ? 'Modificar objeto' : 'Nuevo objeto' }}</h2><form @submit.prevent="saveItem"><div class="row"><label class="f grow">Nombre<input v-model="item.nombre" class="field" spellcheck="true" /></label><label class="f grow">Variable<input v-model="item.slug" class="field" required placeholder="llave-cripta" spellcheck="false" /></label></div><label class="f">Grupo<select v-model="item.tipoId" class="field"><option :value="0">Sin grupo</option><option v-for="g in own" :key="g.id" :value="g.id">{{ g.nombre }}</option></select></label><div class="f">Descripción<Editor v-model="item.descripcion" compact label="Descripción" /></div><div class="f">Notas para quien escribe<Editor v-model="item.explicacion" compact label="Notas" /></div><label v-if="st.story.value?.multijugador" class="c"><input v-model="item.multijugador" type="checkbox" />Compartido entre jugadores</label>
      <p v-if="wrong" class="note" role="alert">{{ wrong }}</p><div class="row" style="justify-content: flex-end"><button type="button" class="btn quiet" @click="item = null">Cancelar</button><button class="btn main" :disabled="busy || !item.slug.trim()">Guardar</button></div></form></template>
    <template v-else><h2>{{ group.id ? 'Modificar grupo' : 'Nuevo grupo' }}</h2><form @submit.prevent="run(() => change('saveGroup', st.id, group))"><label class="f">Nombre<input v-model="group.nombre" class="field" required spellcheck="true" /></label><details><summary>Textos de ayuda para copiar</summary><p class="hint">{{ '\{\{item\}\}, \{\{nombre\}\} y \{\{valor\}\}' }} se sustituyen al copiarlos en la web.</p><label v-for="[k, t] in TEXTS" :key="k" class="f">{{ t }}<textarea v-model="group[k]" class="field" rows="2" /></label></details>
      <p v-if="wrong" class="note" role="alert">{{ wrong }}</p><div class="row" style="justify-content: flex-end"><button type="button" class="btn quiet" @click="group = null">Cancelar</button><button class="btn main" :disabled="busy || !group.nombre.trim()">Guardar</button></div></form></template></div></div>
  <div v-if="sure" class="veil" @click.self="sure = null" @keydown.esc="sure = null"><div class="modal" role="alertdialog" aria-modal="true" style="width: min(440px, 92vw)"><h2>{{ sure.t }}</h2><p>{{ sure.b }}</p><p v-if="wrong" class="note" role="alert">{{ wrong }}</p><div class="row" style="margin-top: 18px; justify-content: flex-end"><button class="btn quiet" @click="sure = null">Cancelar</button><button class="btn danger" :disabled="busy" @click="run(sure!.f).then(() => { if (!wrong) sure = null })">Borrar</button></div></div></div>
</template>
<style scoped>h2 { font-size: 15px } .f { display: grid; gap: 4px; font-weight: 500 } .f :deep(.edit) { font-weight: 400; min-height: 60px } .sc small { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 60% } summary { cursor: pointer; color: var(--soft) }</style>
