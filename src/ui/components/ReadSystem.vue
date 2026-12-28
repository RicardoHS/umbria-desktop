<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import type { Page, Row } from '../lib/read'
import { openUrl, state, useCached } from '../lib/store'
import Prose from './Prose.vue'
import ReadCover from './ReadCover.vue'
import ReadPager from './ReadPager.vue'

const p = defineProps<{ page: Extract<Page, { kind: 'system' }>; busy: boolean }>()
const emit = defineEmits<{ go: [string] }>()
const at = ref(1), sheets = useCached(() => (p.page.sheets ? `/reglamentos/fichas/${p.page.sheets}?page=${at.value}` : null), 86_400_000)
watch(() => p.page.sheets, () => { at.value = 1; sheets.load() }, { immediate: true })
const turn = (n: number) => { at.value = n; sheets.load() }
/** La tabla enlaza a la partida por dentro, que solo se abre a quien participa; a los demás les sirve la ficha. */
const game = (r: Row) => { const id = Number(/\/jugar\/(\d+)/.exec(r.url)?.[1]); openUrl(id && !state.games.some((g) => g.id === id) ? `/partidas/${id}` : r.url, r.title) }
const groups = (m: any): string[] => (m?.paginas ?? []).flatMap((x: any) => (x.grupos ?? []).map((g: any) => g.titulo || g.nombre)).filter(Boolean)
const col = computed(() => p.page.head.slice(1))
</script>
<template>
  <div class="top"><ReadCover :src="page.image" /><div class="grow"><h1>{{ page.title }}</h1><Prose v-if="page.html" :html="page.html" class="desc" /><p v-else class="soft">Sin descripción.</p></div></div>
  <div class="seg" style="display: inline-flex; margin-top: 22px"><button v-for="t in page.tabs" :key="t.u" :class="{ on: t.on }" :disabled="busy" style="padding-inline: 14px" @click="t.on || emit('go', t.u)">{{ t.t }}</button></div>
  <div :style="{ opacity: busy ? .55 : 1 }">
    <template v-if="page.sheets">
      <p v-if="sheets.error.value" class="empty">{{ sheets.error.value }}</p><p v-else-if="!sheets.data.value" class="empty">Cargando…</p>
      <div v-else-if="sheets.data.value.items.length" class="list"><details v-for="i in sheets.data.value.items" :key="i.id"><summary><strong>{{ i.descripcion }}</strong><span class="soft">{{ i.version && `Versión ${i.version}` }}</span><span class="chip" :class="{ on: i.oficial }">{{ i.oficial ? 'Oficial' : 'Opcional' }}</span></summary><p class="soft">{{ groups(i.modelo).join(' · ') || 'Sin apartados.' }}</p></details></div>
      <p v-else class="empty">Este reglamento no tiene modelos de ficha públicos.</p>
      <ReadPager :page="at" :pages="sheets.data.value?.pages" :prev="at > 1" :next="at < (sheets.data.value?.pages ?? 1)" :busy="sheets.loading.value" @prev="turn(at - 1)" @next="turn(at + 1)" />
    </template>
    <template v-else-if="page.head.length">
      <div v-if="page.rows.length" class="tb"><table><thead><tr><th v-for="h in page.head" :key="h" :data-h="h">{{ h }}</th></tr></thead><tbody><tr v-for="(r, i) in page.rows" :key="i"><td><a href="#" @click.prevent="game(r)">{{ r.title }}</a><span v-if="r.state" class="soft"> · {{ r.state }}</span></td><td v-for="(c, j) in r.cells" :key="j" :data-h="col[j]">{{ c }}</td></tr></tbody></table></div>
      <p v-else class="empty">Todavía no se ha jugado ninguna partida.</p>
      <ReadPager :page="page.pager.page" :pages="page.pager.pages" :prev="!!page.pager.prev" :next="!!page.pager.next" :busy="busy" @prev="emit('go', page.pager.prev)" @next="emit('go', page.pager.next)" />
    </template>
    <Prose v-else :html="page.extra" class="desc" style="margin-top: 18px" />
  </div>
</template>
<style scoped>
.top { display: flex; gap: 24px; align-items: flex-start } .top .cover { width: 150px; height: 205px } h1 { font: 650 25px/1.2 var(--read); margin-bottom: 10px } .desc { font-size: 15.5px }
.tb { border: 1px solid var(--line); border-radius: 10px; margin-top: 12px; overflow-x: auto } table { border-collapse: collapse; width: 100% } th { text-align: left; font-weight: 600; color: var(--soft); font-size: 12.5px } td, th { padding: 9px 12px; border-bottom: 1px solid var(--line); vertical-align: top } tr:last-child td { border-bottom: 0 } td:first-child { min-width: 190px; font-weight: 500 }
/* La duración sale de las dos fechas: es lo primero que sobra si no cabe. */ @container view (max-width: 860px) { [data-h='Duración'] { display: none } td, th { padding-inline: 9px } td:first-child { min-width: 150px } }
details { display: block !important } summary { display: flex; gap: 10px; align-items: center; cursor: pointer } details p { margin-top: 8px }
</style>
