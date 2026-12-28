<script setup lang="ts">
import { computed, reactive, watch } from 'vue'
import { day, rel, withQuery, type Page } from '../lib/read'
import { openUrl } from '../lib/store'
import ReadCover from './ReadCover.vue'
import ReadPager from './ReadPager.vue'

const p = defineProps<{ page: Extract<Page, { kind: 'list' }>; path: string; busy: boolean }>()
const emit = defineEmits<{ go: [string] }>()
const f = reactive<Record<string, string>>({})
watch(() => p.page.fields, (l) => { for (const k of Object.keys(f)) delete f[k]; for (const x of l) f[x.name] = x.value }, { immediate: true })
const shown = computed(() => p.page.fields.filter((x) => !x.hidden)), searching = computed(() => shown.value.some((x) => x.value))
const search = () => emit('go', withQuery(p.page.action, { ...f }))
const clear = () => { for (const x of shown.value) f[x.name] = ''; search() }
// Sin textos la ficha es solo una portada con título: se enseña como estantería.
const shelf = computed(() => p.page.cards.length > 0 && p.page.cards.every((c) => !c.excerpt))
</script>
<template>
  <p v-if="page.intro" class="hint" style="max-width: 640px">{{ page.intro }}</p>
  <form v-if="shown.length" class="row" style="margin: 14px 0 0; flex-wrap: wrap" @submit.prevent="search">
    <input v-for="x in shown" :key="x.name" v-model="f[x.name]" class="field grow" style="min-width: 140px" type="search" :placeholder="x.label" :aria-label="x.label" />
    <button class="btn" :disabled="busy">Buscar</button><button v-if="searching" type="button" class="btn quiet" @click="clear">Quitar filtros</button>
  </form>
  <div v-if="page.groups.length" class="row" style="margin-top: 10px; flex-wrap: wrap">
    <template v-for="g in page.groups" :key="g.label">
      <select v-if="g.options.length > 6" class="field" :aria-label="g.label" :disabled="busy" @change="emit('go', withQuery(($event.target as HTMLSelectElement).value, {}))"><option v-for="o in g.options" :key="o.u" :value="o.u" :selected="o.on">{{ g.label }}: {{ o.t.toLowerCase() === 'todas' ? 'todas' : o.t }}</option></select>
      <div v-else class="seg" role="group" :aria-label="g.label"><button v-for="o in g.options" :key="o.u" type="button" :class="{ on: o.on }" :aria-pressed="o.on" :disabled="busy" style="padding-inline: 12px" @click="emit('go', o.u)">{{ o.t }}</button></div>
    </template>
    <span class="grow" /><span class="soft">{{ page.total }}</span>
  </div>
  <div v-if="shelf" class="shelf"><button v-for="c in page.cards" :key="c.url" @click="openUrl(c.url, c.title)"><ReadCover :src="c.image" /><strong>{{ c.title }}</strong></button></div>
  <div v-else-if="page.cards.length" class="list" :style="{ opacity: busy ? .55 : 1 }">
    <button v-for="c in page.cards" :key="c.url" class="it" @click="openUrl(rel(c.url), c.title)">
      <ReadCover :src="c.image" />
      <span class="grow"><strong>{{ c.title }}</strong>
        <span class="soft meta">{{ [c.author && `Por ${c.author}`, day(c.date), c.note].filter(Boolean).join(' · ') }}</span>
        <span class="ex">{{ c.excerpt }}</span>
        <span v-if="c.tags.length" class="chips"><span v-for="t in c.tags.slice(0, 6)" :key="t" class="chip">{{ t }}</span></span></span>
    </button>
  </div>
  <p v-else class="empty">{{ searching ? 'Nada encaja con esta búsqueda.' : 'Aquí todavía no hay nada.' }}</p>
  <ReadPager :page="page.pager.page" :pages="page.pager.pages" :prev="!!page.pager.prev" :next="!!page.pager.next" :busy="busy" @prev="emit('go', page.pager.prev)" @next="emit('go', page.pager.next)" />
</template>
<style scoped>
.it { align-items: flex-start; gap: 16px } .it > .cover { width: 84px; height: 112px } .it strong { font-size: 15px; display: block; line-height: 1.3 } .meta { display: block; font-size: 12.5px; margin: 2px 0 5px }
.ex { display: -webkit-box; -webkit-line-clamp: 3; -webkit-box-orient: vertical; overflow: hidden } .chips { margin-top: 8px }
.shelf { display: grid; grid-template-columns: repeat(auto-fill, minmax(140px, 1fr)); gap: 20px 16px; margin-top: 18px } .shelf button { display: flex; flex-direction: column; gap: 8px } .shelf .cover { width: 100%; aspect-ratio: 3/4 } .shelf button:hover strong { color: var(--accent) }
</style>
