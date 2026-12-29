<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue'
import type { Msg, Scene } from '../../core/types'
import Cover from '../components/Cover.vue'
import Icon from '../components/Icon.vue'
import { api, shell } from '../lib/api'
import { toEpub, toPrint, type BookScene } from '../lib/book'
import { useIndexing } from '../lib/indexing'
import { openWeb, state, toast, type Tab } from '../lib/store'
import { arrange } from '../lib/timeline'
import Shut from '../components/Shut.vue'

/** Convierte la partida guardada en este equipo en un libro. No pide nada a la web salvo las imágenes y lo que falte por descargar. */
const p = defineProps<{ tab: Tab }>()
const game = computed(() => p.tab.game!), g = computed(() => state.games.find((x) => x.id === game.value)), gm = computed(() => g.value?.role === 'director')
const scenes = ref<Scene[]>([]), have = ref<Record<number, number>>({}), picked = ref<number[]>([]), kind = ref<'epub' | 'pdf'>('epub'), page = ref<'A5' | 'A4'>('A5'), busy = ref(''), order = ref<'manual' | 'story'>('story')
const o = reactive({ faces: true, images: true, rolls: true, notes: false, dates: false, secret: false })
const load = async () => { scenes.value = await api.localScenes(game.value); have.value = await api.stored(game.value) }
onMounted(async () => { await load(); await api.scenes(game.value).catch(() => {}); await load(); picked.value = scenes.value.filter((s) => s.kind === 'J').map((s) => s.id) })
const { busy: fetching, status, failed, download } = useIndexing(() => [game.value])
const groups = computed(() => arrange(scenes.value, order.value)), list = computed(() => groups.value.flatMap((c) => c.scenes.map((s) => ({ s, chapter: s.kind === 'J' ? s.meta.chapter ?? '' : '' }))).filter((x) => picked.value.includes(x.s.id)))
const missing = (s: Scene) => (have.value[s.id] === undefined ? -1 : Math.max(0, (s.count ?? 0) - have.value[s.id])), gaps = computed(() => list.value.filter((x) => missing(x.s) !== 0).length), total = computed(() => list.value.reduce((a, x) => a + (have.value[x.s.id] ?? 0), 0))
const toggle = (id: number) => { picked.value = picked.value.includes(id) ? picked.value.filter((x) => x !== id) : [...picked.value, id] }
const flip = (l: Scene[]) => { const ids = l.map((s) => s.id), all = ids.every((i) => picked.value.includes(i)); picked.value = all ? picked.value.filter((i) => !ids.includes(i)) : [...new Set([...picked.value, ...ids])] }
async function get() { await download(); const t = setInterval(async () => { await load(); if (!fetching.value) clearInterval(t) }, 1500) }
async function make() {
  try {
    const book: BookScene[] = []
    for (const [i, { s, chapter }] of list.value.entries()) {
      busy.value = `Escena ${i + 1} de ${list.value.length}`
      const msgs: Msg[] = [], pages = (await api.cachedPage(s.id, 1))?.pages ?? 0
      for (let n = 1; n <= pages; n++) msgs.push(...((await api.cachedPage(s.id, n))?.messages ?? []))
      book.push({ title: s.title, chapter, date: s.meta.date ?? '', intro: s.desc, msgs })
    }
    const title = g.value?.title ?? 'Partida', meta = { title, id: game.value, cover: g.value?.image?.endsWith('sin_portada.png') ? '' : g.value?.image ?? '' }, name = `${title.replace(/[\\/:*?"<>|]+/g, ' ').trim()}.${kind.value}`
    busy.value = 'Preparando el libro…'
    const done = kind.value === 'epub' ? await shell('save', { name, data: await toEpub(meta, book, o, (u) => shell('image', u), (t) => { busy.value = t }) }) : await shell('pdf', { name, page: page.value, html: toPrint(meta, book, o, page.value) })
    const out = o.secret ? 0 : book.reduce((a, s) => a + s.msgs.filter((m) => m.gm_only).length, 0)
    if (done) toast(out ? `Guardado sin ${out === 1 ? 'un mensaje que solo ve' : `${out} mensajes que solo ve`} dirección.` : 'Guardado.')
  } catch (e: any) { toast(`No se ha podido exportar: ${e.message}`, true) } finally { busy.value = '' }
}
</script>
<template>
  <div class="scroll"><div class="page ex">
    <div class="hd"><Cover :id="game" :image="g?.image" :title="g?.title ?? tab.title" /><div><h1>Exportar {{ g?.title ?? 'la partida' }}</h1><p class="soft">Un libro con las escenas que elijas, hecho con lo que hay guardado en este equipo.</p></div></div>
    <div class="cols"><div>
      <div class="row"><h2 class="grow">Escenas</h2><select v-model="order" class="field" aria-label="Orden"><option value="story">En el orden de la historia</option><option value="manual">En el orden del director</option></select></div>
      <section v-for="(c, i) in groups" :key="i"><button v-if="c.name" class="chap" title="Marcar o quitar todas" @click="flip(c.scenes)">{{ c.name }}</button>
        <label v-for="s in c.scenes" :key="s.id" class="c sl"><input type="checkbox" :checked="picked.includes(s.id)" @change="toggle(s.id)" /><span class="grow cut"><Shut :id="s.id" />{{ s.title }}</span><small :class="missing(s) ? 'miss' : 'soft'">{{ missing(s) < 0 ? 'Sin descargar' : missing(s) ? `Faltan ${missing(s)} mensajes` : have[s.id] === 1 ? '1 mensaje' : `${have[s.id]} mensajes` }}</small></label></section>
      <p v-if="!scenes.length" class="empty">Aún no hay escenas que puedas ver.</p>
    </div><form class="card op" @submit.prevent="make">
      <div class="seg"><button type="button" :class="{ on: kind === 'epub' }" @click="kind = 'epub'">EPUB</button><button type="button" :class="{ on: kind === 'pdf' }" @click="kind = 'pdf'">PDF</button></div>
      <p class="hint">{{ kind === 'epub' ? 'Para lectores electrónicos, móviles y tabletas. El texto se adapta a la pantalla.' : 'Para imprimir o archivar, con índice.' }}</p>
      <label v-if="kind === 'pdf'" class="c">Tamaño<select v-model="page" class="field"><option value="A5">A5, como un libro</option><option value="A4">A4</option></select></label>
      <label class="c"><input v-model="o.faces" type="checkbox" />Retratos</label><label class="c"><input v-model="o.images" type="checkbox" />Imágenes del texto</label><label class="c"><input v-model="o.rolls" type="checkbox" />Tiradas</label><label class="c"><input v-model="o.notes" type="checkbox" />Notas fuera del relato</label><label class="c"><input v-model="o.dates" type="checkbox" />Fecha de cada mensaje</label>
      <label v-if="gm" class="c"><input v-model="o.secret" type="checkbox" />Lo que solo ve dirección</label>
      <p v-if="gaps" class="note" style="margin: 0">{{ gaps === 1 ? 'Una escena no está completa' : `${gaps} escenas no están completas` }} en este equipo. <button type="button" class="btn" :disabled="fetching" @click="get">{{ fetching ? 'Descargando…' : 'Descargar lo que falta' }}</button></p>
      <p v-if="status && (fetching || failed.length)" class="hint" role="status">{{ status }}</p>
      <button class="btn main" :disabled="!!busy || !total" style="justify-content: center"><Icon n="down" />{{ busy || `Exportar ${total} mensajes` }}</button>
      <button type="button" class="btn quiet" @click="openWeb(`/partidas/exportar/${game}/`, 'Exportar')">Usar la exportación de la web</button>
    </form></div>
  </div></div>
</template>
<style scoped>.hd { display: flex; gap: 20px; align-items: center; margin-bottom: 24px } .hd .cover { width: 74px; height: 98px; border-radius: 10px; font-size: 24px } .hd h1 { font: 700 25px/1.2 var(--read) } h2 { font-size: 15px } .cols { display: grid; grid-template-columns: minmax(0, 1fr) 300px; gap: 32px; align-items: start } .op { position: sticky; top: 16px; gap: 12px } .sl { padding: 7px 8px; border-radius: 8px } .sl:hover { background: var(--hover) } .miss { color: var(--alert) } @container view (max-width: 760px) { .cols { grid-template-columns: minmax(0, 1fr) } .op { position: static } }</style>
