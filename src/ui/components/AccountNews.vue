<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue'
import { follow, forget, longDate, useData } from '../lib/account'
import { act } from '../lib/api'
import { clean } from '../lib/sanitize'
import AccountPager from './AccountPager.vue'
import AccountStatus from './AccountStatus.vue'

/** Primero lo pendiente, que llega entero en una petición; el archivo se pide fecha a fecha. */
interface Day { fecha: string; novedades: any[] }
const fresh = useData<{ fechas: Day[] }>(() => '/usuarios/api/novedades/pendientes', 3_600_000), page = ref(1), old = useData<{ fechas: Day[]; pagina: number; total: number }>(() => `/usuarios/api/novedades/historial?pagina=${page.value}`, 6 * 3_600_000)
const unread = ref<Day[]>([]), i = ref(0), archive = ref(false), sent = reactive(new Set<string>())
onMounted(async () => { await fresh.load(); unread.value = fresh.data.value?.fechas ?? []; if (unread.value.length) seen(); else showAll() })
const day = computed(() => (archive.value ? old.data.value?.fechas[0] : unread.value[i.value]))
function showAll() { archive.value = true; old.load() }
async function seen() {
  const d = unread.value[i.value]
  if (!d || sent.has(d.fecha)) return
  sent.add(d.fecha)
  try { await act('account.newsSeen', d.fecha, d.novedades.map((x) => x.id)); forget('/usuarios/api/novedades/pendientes') } catch { sent.delete(d.fecha) } // se repetirá la próxima vez que se vea
}
const go = (n: number) => { if (archive.value) { page.value = n; old.load() } else { i.value = n - 1; seen() } }
const body = (x: any, k: string) => (x[`${k}_html`] ? clean(x[`${k}_html`]) : '')
</script>
<template>
  <div class="row"><h1 class="grow">Novedades de la web</h1><button v-if="!archive && unread.length" class="btn" @click="showAll">Ver todas</button></div>
  <p v-if="!archive && unread.length" class="soft">Tienes {{ unread.length === 1 ? 'una fecha' : `${unread.length} fechas` }} con novedades sin leer.</p>
  <AccountStatus v-if="!archive" :loading="fresh.loading.value" :error="fresh.error.value" :has="!!unread.length" @retry="showAll" /><AccountStatus v-else :loading="old.loading.value" :error="old.error.value" :has="!!day" empty="Todavía no hay novedades publicadas." @retry="old.load(true)" />
  <template v-if="day"><h2>{{ longDate(day.fecha) }}</h2>
    <article v-for="x in day.novedades" :key="x.id" class="card" style="margin-top: 12px"><h3>{{ x.titulo }}</h3>
      <div v-if="x.resumen_html" class="prose" style="font-size: 15px" @click="follow" v-html="body(x, 'resumen')" /><p v-else style="white-space: pre-wrap">{{ x.resumen }}</p>
      <details v-if="x.detalle_html || x.detalle"><summary class="soft">Más información</summary><div v-if="x.detalle_html" class="prose" style="font-size: 15px; margin-top: 8px" @click="follow" v-html="body(x, 'detalle')" /><p v-else style="white-space: pre-wrap; margin-top: 8px">{{ x.detalle }}</p></details></article>
    <AccountPager what="Fecha" :page="archive ? page : i + 1" :pages="archive ? old.data.value?.total ?? 1 : unread.length" :busy="old.loading.value" @go="go" /></template>
</template>
<style scoped>h2 { font-size: 15px; margin-top: 20px } summary { cursor: pointer }</style>
