<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import Icon from './Icon.vue'
import { api } from '../lib/api'
import { copy } from '../lib/menus'
import { SITE } from '../lib/route'
import { extend, marks, MIN, pagePath, quick, quickPath, results, type Group } from '../lib/server-search'
import { openUrl } from '../lib/store'

/** Busca en la web lo que no está en este equipo. Solo al pulsar: a la web le cuesta de verdad. */
const p = defineProps<{ game: number; q: string }>()
const groups = ref<Group[]>([]), asked = ref(''), busy = ref(''), error = ref(''), secs = ref(0)
const q = computed(() => p.q.trim()), short = computed(() => q.value.length < MIN), same = computed(() => asked.value === `${p.game}:${q.value}`)
let run = 0, clock: any
const stop = () => { clearInterval(clock); busy.value = '' }
const wipe = () => { run++; stop(); groups.value = []; asked.value = error.value = '' }
watch(() => [p.game, q.value], wipe)
onBeforeUnmount(wipe)
async function load<T>(what: string, path: () => Promise<T>, then: (r: T) => void) {
  if (busy.value) return
  const k = ++run, t = Date.now()
  busy.value = what; error.value = ''; secs.value = 0
  clock = setInterval(() => { secs.value = Math.round((Date.now() - t) / 1000) }, 1000)
  try { const r = await path(); if (k === run) then(r) } catch (e: any) { if (k === run) error.value = e.message } finally { if (k === run) stop() }
}
const search = () => { const { game } = p, text = q.value; return load('all', () => api.fresh(quickPath(game, text)), (r) => { groups.value = quick(r); asked.value = `${game}:${text}` }) }
const more = (g: Group) => { const { game } = p, text = q.value, page = g.page + 1; return load(g.kind, () => api.html(pagePath(game, text, g.kind, page), 600_000), (h) => extend(g, page, results(h))) }
const go = (url: string, title: string, e: MouseEvent) => openUrl(url, title, e.shiftKey ? 'aside' : e.ctrlKey || e.metaKey ? 'back' : 'here')
</script>
<template>
  <section v-if="game" class="srv" aria-label="Buscar en la web">
    <div class="row"><div class="grow"><strong>Buscar en la web</strong><p class="hint">Encuentra también escenas, personajes, anexos, tableros y combates, y lo que no se ha descargado. Puede tardar un minuto.</p></div>
      <button class="btn" :disabled="short || !!busy || same" :title="short ? `Escribe al menos ${MIN} letras` : ''" @click="search"><Icon n="search" />{{ busy === 'all' ? `Buscando… ${secs} s` : 'Buscar en esta partida' }}</button></div>
    <p v-if="error" class="note" role="alert">{{ error }}</p>
    <p v-else-if="same && !groups.length" class="note" role="status">La web no ha encontrado nada con «{{ q }}» en esta partida.</p>
    <div v-for="g in groups" :key="g.kind" class="grp"><h2>{{ g.title }} <span class="soft">{{ g.total }}</span></h2>
      <button v-for="r in g.list" :key="r.url" v-menu="() => [{ t: 'Abrir', i: 'next', run: () => openUrl(r.url, r.title) }, { t: 'Abrir al otro lado', i: 'split', run: () => openUrl(r.url, r.title, 'aside') }, '-', { t: 'Copiar enlace', i: 'link', run: () => copy(SITE + r.url) }]" class="res" @click="go(r.url, r.title, $event)" @auxclick.middle="openUrl(r.url, r.title, 'back')">
        <span class="t"><template v-for="(x, i) in marks(r.title, q)" :key="i"><mark v-if="x.hit">{{ x.t }}</mark><template v-else>{{ x.t }}</template></template></span>
        <span v-if="r.excerpt"><template v-for="(x, i) in marks(r.excerpt, q)" :key="i"><mark v-if="x.hit">{{ x.t }}</mark><template v-else>{{ x.t }}</template></template></span><small class="soft">{{ r.meta }}</small></button>
      <button v-if="!g.end" class="btn quiet" :disabled="!!busy" @click="more(g)">{{ busy === g.kind ? `Buscando… ${secs} s` : 'Ver más' }}</button></div>
  </section>
</template>
<style scoped>.srv { margin-top: 28px; padding-top: 18px; border-top: 1px solid var(--line) } .hint { margin: 2px 0 0 } .grp { margin-top: 18px } .grp h2 { font-size: 14px; margin: 0 0 4px } .res { display: grid; gap: 2px; width: 100%; text-align: left; padding: 9px 12px; border-radius: 10px } .res:hover { background: var(--hover) } .res .t { font-weight: 500 } mark { border-radius: 3px }</style>
