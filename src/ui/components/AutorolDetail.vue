<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { api } from '../lib/api'
import { parseDetail, type Detail } from '../lib/autorol'
import { open, openWeb } from '../lib/store'
import Icon from './Icon.vue'
import Prose from './Prose.vue'

const p = defineProps<{ id: string }>(), emit = defineEmits<{ back: []; title: [string] }>()
const d = ref<Detail | null>(null), error = ref(''), num = Number(/^\d+/.exec(p.id)?.[0]), log = ref<any>(null)
async function load() {
  error.value = ''
  try { d.value = parseDetail(await api.html(`/autorol/detalle/${p.id}`, 21_600_000)); if (!d.value.title) throw new Error('La web no ha devuelto la ficha de esta historia.'); emit('title', d.value.title) } catch (e: any) { d.value = null; error.value = e.message }
}
onMounted(async () => { load(); if (num) log.value = await api.pref(`autorol:play:${num}`) })
</script>
<template>
  <div class="scroll"><div class="page">
    <button class="btn quiet" style="margin: -8px 0 10px -12px" @click="emit('back')"><Icon n="back" />Todas las historias</button>
    <p v-if="error" class="empty">{{ error }}<br /><button class="btn" @click="load">Reintentar</button></p><p v-else-if="!d" class="empty">Cargando…</p>
    <div v-else class="dt"><div class="left"><img v-if="d.cover" :src="d.cover" alt="" /><button class="btn main" @click="open({ kind: 'autoplay', ref: num, title: d.title })">{{ log?.log?.length ? 'Seguir jugando' : 'Jugar' }}</button><button class="btn quiet" @click="openWeb(`/autorol/detalle/${id}`, d.title)">Comentarios en la web</button></div>
      <div><h1>{{ d.title }}</h1><p class="soft">{{ [d.author && `Por ${d.author}`, d.scenes && `${d.scenes} escenas`, d.revised && `Revisada el ${d.revised}`].filter(Boolean).join(' · ') }}</p>
        <p v-if="log?.log?.length" class="note">Te quedaste en «{{ log.frames?.[0]?.escena?.titulo }}».</p>
        <Prose v-if="d.synopsis" :html="d.synopsis" style="margin-top: 20px" /><p v-else class="soft" style="margin-top: 20px">Sin sinopsis.</p>
        <template v-if="d.notes"><h2>Comentarios del autor</h2><Prose :html="d.notes" /></template></div></div>
  </div></div>
</template>
<style scoped>.dt { display: grid; grid-template-columns: 220px minmax(0, 1fr); gap: 32px } .left { display: grid; gap: 8px; align-content: start } .left img { width: 100%; border-radius: 12px; background: var(--line) } .left .btn { justify-content: center } h1 { font-size: 26px; letter-spacing: -.015em } h2 { font-size: 15px; margin: 26px 0 8px }</style>
