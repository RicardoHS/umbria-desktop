<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { act, api } from '../lib/api'
import { TYPES } from '../lib/play-annex'
import { abs, text } from '../lib/sanitize'
import { open, openUrl, state } from '../lib/store'
import Editor from './Editor.vue'
import Icon from './Icon.vue'
import Prose from './Prose.vue'
import Sheet from './Sheet.vue'

/** Un anexo: se lee, y quien puede lo edita. Con `create` es el formulario de uno nuevo en esa carpeta. */
const p = defineProps<{ game: number; id: number; create?: { folder: number; type: string }; canEdit?: boolean; gm?: boolean; people: { text: string; value: number }[] }>()
const emit = defineEmits<{ saved: [any]; cancel: [] }>()
const d = ref<any>(null), error = ref(''), f = ref<any>(null), busy = ref(false), stories = ref<{ id: number; titulo: string }[] | null>(null)
const type = computed(() => p.create?.type ?? d.value?.tipo), T = computed(() => TYPES[type.value] ?? TYPES.T)
async function load() {
  d.value = null; f.value = null; error.value = ''
  if (p.create) { f.value = { title: '', value: '', director: '' }; return }
  const id = p.id
  try { const x = (await api.cached(`/info/item/${id}?vista=lista`, 60_000)).data; if (id === p.id) d.value = x } catch (e: any) { if (id === p.id) error.value = e.message }
}
watch(() => [p.id, p.create], load); onMounted(load)
watch(() => f.value && type.value === 'AR', async (v) => { if (v && !stories.value) try { stories.value = (await api.cached(`/info/carpeta/${p.create?.folder ?? d.value.carpeta_id}?accion=historias_autorol`, 600_000)).data.historias ?? [] } catch (e: any) { error.value = e.message } })
const edit = () => { const x = d.value; f.value = { title: x.titulo, value: String(x.tipo === 'T' ? x.texto : x.tipo === 'P' ? x.personaje_id : x.tipo === 'AR' ? x.historia_autorol_id || x.enlaces : x.enlaces || x.texto || ''), director: x.texto_director ?? '' } }
async function save() {
  busy.value = true; error.value = ''
  const i = { type: type.value, title: f.value.title.trim() || T.value.name, value: typeof f.value.value === 'string' && type.value !== 'T' ? f.value.value.trim() : f.value.value, director: p.gm ? f.value.director : undefined }
  try {
    const r = p.create ? await act('play.newItem', p.create.folder, i) : await act('play.saveItem', p.id, { ...i, revision: d.value.revision })
    const item = r?.item ?? r
    if (!item?.id) throw new Error(r?.mensaje || 'La web no ha confirmado el cambio.')
    if (!p.create) d.value = item.texto === undefined ? await api.fresh(`/info/item/${p.id}?vista=lista`) : item
    f.value = null; emit('saved', item)
  } catch (e: any) { error.value = e.message } finally { busy.value = false }
}
const url = computed(() => abs(d.value?.enlaces || (type.value === 'E' ? d.value?.texto : '')))
defineExpose({ dirty: () => !!f.value && !!(f.value.title || f.value.value || f.value.director) && (!!p.create || f.value.title !== d.value?.titulo || (type.value === 'T' && f.value.value !== d.value?.texto) || f.value.director !== (d.value?.texto_director ?? '')) })
</script>
<template>
  <p v-if="error && !f" class="note" role="alert">{{ error }} <button class="btn" @click="load">Reintentar</button></p>
  <p v-else-if="!d && !f" class="soft">Cargando…</p>
  <form v-if="f" class="ed" @submit.prevent="save">
    <div class="row"><Icon :n="T.icon" /><strong class="grow">{{ create ? `Nuevo: ${T.name.toLowerCase()}` : 'Editar' }}</strong></div>
    <label class="f">Título<input v-model="f.title" class="field" maxlength="250" /></label>
    <div v-if="type === 'T'"><Editor v-model="f.value" placeholder="Escribe el texto…" label="Texto del anexo" @submit="save" /></div>
    <label v-else-if="type === 'P'" class="f">Personaje<select v-model="f.value" class="field" required><option value="" disabled>Elige un personaje</option><option v-for="x in people" :key="x.value" :value="String(x.value)">{{ x.text }}</option></select></label>
    <label v-else-if="type === 'AR'" class="f">Historia<select v-model="f.value" class="field" required><option value="" disabled>{{ stories ? (stories.length ? 'Elige una historia' : 'No hay historias disponibles') : 'Cargando…' }}</option><option v-for="x in stories ?? []" :key="x.id" :value="String(x.id)">{{ x.titulo }}</option></select></label>
    <label v-else class="f">{{ T.ask }}<input v-model="f.value" class="field" :type="type === 'ME' ? 'text' : 'url'" required :placeholder="type === 'ME' ? '' : 'https://'" /></label>
    <details v-if="gm" :open="!!f.director"><summary>Notas de dirección</summary><p class="hint">Solo las ve dirección.</p><Editor v-model="f.director" compact label="Notas de dirección" @submit="save" /></details>
    <p v-if="error" class="note" role="alert">{{ error }}</p>
    <div class="row"><button class="btn main" :disabled="busy">{{ busy ? 'Guardando…' : 'Guardar' }}</button><button type="button" class="btn quiet" @click="create ? emit('cancel') : (f = null)">Cancelar</button></div>
  </form>
  <article v-else-if="d">
    <div class="row hd"><h2 class="grow">{{ d.titulo }}</h2><button v-if="canEdit" class="btn" @click="edit"><Icon n="edit" />Editar</button><slot /></div>
    <Prose v-if="d.tipo === 'T' || d.tipo === 'ME'" :html="d.texto" />
    <button v-if="d.tipo === 'ME' && Number(d.enlaces)" class="btn" style="margin-top: 12px" @click="openUrl(`/partidas/mensaje/${Number(d.enlaces)}`, d.titulo)"><Icon n="out" />Ir al mensaje</button>
    <button v-else-if="d.tipo === 'I'" class="im" title="Ampliar" @click="state.image = url"><img :src="url" :alt="d.titulo" /></button>
    <Sheet v-else-if="d.tipo === 'P' && Number(d.personaje_id)" :id="Number(d.personaje_id)" :game="game" />
    <button v-else-if="d.tipo === 'AR'" class="btn" @click="open({ kind: 'autoplay', ref: Number(d.historia_autorol_id || d.enlaces), title: d.titulo })"><Icon n="compass" />Jugar la historia</button>
    <p v-else-if="d.tipo === 'E' || d.tipo === 'F'"><a v-if="url" :href="url" @click.prevent="openUrl(url, d.titulo)">{{ url }}</a><span v-else class="soft">Este fichero ya no está disponible.</span></p>
    <div v-if="d.texto_director && text(d.texto_director)" class="note"><strong>Notas de dirección</strong><Prose style="font: inherit" :html="d.texto_director" /></div>
  </article>
</template>
<style scoped>.ed { display: grid; gap: 14px } .hd { margin-bottom: 12px } .hd { flex-wrap: wrap } .hd h2 { font-size: 18px; flex: 1 1 240px; overflow-wrap: anywhere } .im img { max-width: 100%; border-radius: 8px } summary { cursor: pointer; font-weight: 500 }</style>
