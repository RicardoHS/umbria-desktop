<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import Icon from '../components/Icon.vue'
import Prose from '../components/Prose.vue'
import ReadCollection from '../components/ReadCollection.vue'
import ReadCover from '../components/ReadCover.vue'
import ReadOpinions from '../components/ReadOpinions.vue'
import ReadUsers from '../components/ReadUsers.vue'
import { shell } from '../lib/api'
import { userPage } from '../lib/read'
import { usePage } from '../lib/readload'
import { abs } from '../lib/sanitize'
import { open, openUrl, saveLayout, type Tab } from '../lib/store'
import { webUrl } from '../lib/weburl'

const p = defineProps<{ tab: Tab; active: boolean }>()
const id = computed(() => Number(/^\/usuarios\/(\d+)/.exec(String(p.tab.ref ?? ''))?.[1] ?? 0)), at = ref('')
const { data: u, error, load } = usePage(() => `/usuarios/${id.value}/`, () => 3_600_000, userPage)
const NAMES: Record<string, string> = { partidas: 'Partidas', personajes: 'Personajes', opiniones: 'Opiniones' }
let shown = 0
watch([id, () => p.active], async () => {
  if (!id.value && p.tab.title !== 'Usuarios') { p.tab.title = 'Usuarios'; saveLayout() }
  if (!p.active || !id.value || shown === id.value) return
  shown = id.value; at.value = ''
  await load()
  if (!u.value) { shown = 0; return }
  // Cada apartado es otra petición: solo se carga el que se mira.
  at.value = u.value.has[0] ?? ''
  if (p.tab.title !== u.value.name) { p.tab.title = u.value.name; saveLayout() }
}, { immediate: true })
const write = () => open({ kind: 'inbox', title: 'Mensajes', q: `to=${id.value}&name=${encodeURIComponent(u.value!.name)}` })
</script>
<template>
  <div class="scroll"><div class="page">
    <ReadUsers v-if="!id" />
    <div v-else-if="error" class="empty"><h2>No se ha podido abrir el perfil</h2>{{ error }}<br /><button class="btn" @click="load()">Reintentar</button> <button class="btn" @click="shell('external', webUrl(tab))">Abrir en el navegador</button></div>
    <p v-else-if="!u" class="empty">Cargando…</p>
    <template v-else>
      <header><ReadCover class="face" :src="u.avatar" icon="user" /><div class="grow"><h1>{{ u.name }}</h1><p class="soft lv"><img v-if="u.badge" :src="abs(u.badge)" alt="" />{{ [u.level, u.points].filter(Boolean).join(' · ') }}</p><span v-if="u.card" class="chip on">Carné umbriano</span></div>
        <button v-if="u.mine" class="btn" @click="openUrl('/usuarios/perfil', 'Mi perfil')"><Icon n="edit" />Editar mi perfil</button><button v-else class="btn main" @click="write">Enviar mensaje</button><button class="btn" @click="openUrl('/usuarios/', 'Usuarios')">Buscar usuarios</button></header>
      <Prose v-if="u.notes" :html="u.notes" class="notes" /><p v-else class="soft">{{ u.mine ? 'Todavía no has escrito nada sobre ti.' : 'No ha escrito nada sobre sí.' }}</p>
      <div v-if="u.has.length > 1" class="seg" style="display: inline-flex; margin-top: 24px"><button v-for="k in u.has" :key="k" :class="{ on: at === k }" style="padding-inline: 14px" @click="at = k">{{ NAMES[k] ?? k }}</button></div><h2 v-else-if="at">{{ NAMES[at] }}</h2>
      <ReadOpinions v-if="at === 'opiniones'" :key="`o${id}`" :user="id" /><ReadCollection v-else-if="at" :key="at + id" :user="id" :kind="at" />
    </template>
  </div></div>
</template>
<style scoped>header { display: flex; gap: 18px; align-items: center; flex-wrap: wrap; margin-bottom: 20px } .face { width: 92px; height: 92px; border-radius: 16px; } h1 { font-size: 24px } h2 { font-size: 15px; margin-top: 24px } .lv { display: flex; align-items: center; gap: 7px; margin: 3px 0 6px } .lv img { height: 26px } .notes { font-size: 15.5px; max-width: 720px } .notes :deep(img) { max-height: 320px; width: auto }</style>
