<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import Prose from '../components/Prose.vue'
import ReadArticle from '../components/ReadArticle.vue'
import ReadContact from '../components/ReadContact.vue'
import ReadList from '../components/ReadList.vue'
import ReadSystem from '../components/ReadSystem.vue'
import { shell } from '../lib/api'
import { age, day, parse, rel } from '../lib/read'
import { usePage } from '../lib/readload'
import { saveLayout, type Tab } from '../lib/store'
import { webUrl } from '../lib/weburl'

const p = defineProps<{ tab: Tab; active: boolean }>()
const path = computed(() => rel(String(p.tab.ref ?? '/noticias'))), box = ref<HTMLElement>()
const { data: page, error, loading, load } = usePage(() => path.value, age, parse)
let shown = ''
watch([path, () => p.active], async () => {
  if (!p.active || shown === path.value) return
  const first = !shown
  shown = path.value
  await load()
  if (error.value) shown = ''
  if (!first) box.value?.scrollTo(0, 0)
  if (page.value?.kind === 'list') for (const c of page.value.cards) if (c.date) DATES.set(c.url, c.date)
  if (page.value?.title && page.value.title !== p.tab.title) { p.tab.title = page.value.title; saveLayout() }
}, { immediate: true })
/** Pasar de página o filtrar es seguir en la misma pestaña. */
const go = (u: string) => { p.tab.ref = u; saveLayout() }
const date = computed(() => day(DATES.get(path.value) ?? ''))
</script>
<script lang="ts">
/** La ficha de un artículo no dice cuándo se publicó; el listado sí. */
const DATES = new Map<string, string>()
</script>
<template>
  <div ref="box" class="scroll"><div class="page">
    <div class="tl"><button v-if="page" class="btn quiet" :disabled="loading" @click="load(true)">{{ loading ? 'Cargando…' : 'Actualizar' }}</button></div>
    <div v-if="error" class="empty"><h2>No se ha podido abrir</h2>{{ error }}<br /><button class="btn" @click="load()">Reintentar</button> <button class="btn" @click="shell('external', webUrl(tab))">Abrir en el navegador</button></div>
    <p v-else-if="!page" class="empty">Cargando…</p>
    <template v-else-if="page.kind === 'list'"><h1 class="h">{{ page.title }}</h1><ReadList :page="page" :path="path" :busy="loading" @go="go" /></template>
    <ReadArticle v-else-if="page.kind === 'article'" :page="page" :path="path" :date="date" />
    <ReadSystem v-else-if="page.kind === 'system'" :page="page" :busy="loading" @go="go" />
    <ReadContact v-else-if="page.kind === 'contact'" :page="page" />
    <div v-else-if="page.kind === 'event'" class="text"><h1 class="h">{{ page.title }}</h1><p class="soft" style="margin-bottom: 18px">{{ page.date }}</p><Prose :html="page.html" />
      <template v-if="page.news.length"><h2>Noticias</h2><div class="list"><details v-for="(n, i) in page.news" :key="i" :open="!i"><summary><strong class="grow">{{ n.title }}</strong><span class="soft">{{ day(n.date) }}</span></summary><Prose :html="n.html" class="small" /></details></div></template></div>
    <div v-else class="text"><h1 class="h">{{ page.title }}</h1><Prose :html="page.html" /><p class="note">Esta página se enseña sin adaptar. <a href="#" @click.prevent="shell('external', webUrl(tab))">Abrirla en el navegador</a></p></div>
  </div></div>
</template>
<style scoped>
.tl { float: right; margin: -3px 0 0 12px } .h { font-size: 22px; letter-spacing: -.01em; margin-bottom: 4px } .text { max-width: 720px; margin: 0 auto } h2 { font-size: 16px; margin: 30px 0 0 }
.list > details { display: block } summary { display: flex; gap: 12px; cursor: pointer } .small { font-size: 15.5px; margin-top: 12px }
</style>
