<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import AutorolDetail from '../components/AutorolDetail.vue'
import Icon from '../components/Icon.vue'
import Prose from '../components/Prose.vue'
import { api } from '../lib/api'
import { change, listUrl, onceActive, ORDERS, parsePage, read, type Filters } from '../lib/autorol'
import { abs } from '../lib/sanitize'
import { open, openUrl, saveLayout, toast, useCached, type Tab } from '../lib/store'
import { debounce } from '../lib/util'

const p = defineProps<{ tab: Tab; active: boolean }>()
const f = reactive<Filters>({ tab: 'all', q: '', author: '', tag: '', order: 'F-', page: 1 }), typed = ref(''), box = ref<HTMLElement>()
const TABS: [string, string][] = [['all', 'Todas'], ['top', 'Destacadas'], ['mine', 'Mis historias']]
// Lo ajeno cambia muy de vez en cuando; lo propio, cada vez que se edita.
const list = useCached(() => listUrl(f), 1_800_000), mine = useCached(() => listUrl(f), 30_000), now = computed(() => (f.tab === 'mine' ? mine : list))
const load = () => now.value.load(), data = computed(() => now.value.data.value)
// Autores y etiquetas vienen con cada respuesta, pero solo con los de esa búsqueda: se conserva la lista más larga.
const authors = ref<any[]>([]), tags = ref<any[]>([])
watch(data, (d) => { if (!d) return; if ((d.autores?.length ?? 0) > authors.value.length) authors.value = d.autores; if ((d.etiquetasDisponibles?.length ?? 0) > tags.value.length) tags.value = d.etiquetasDisponibles })
const label = (t: string) => ({ 'autorol-destacada': 'Destacada', 'autorol-ganadora': 'Ganadora' } as Record<string, string>)[t] ?? t
const search = debounce(() => { if (f.q === typed.value.trim()) return; f.page = 1; f.q = typed.value.trim() }, 500)
watch(f, () => { if (p.active) load() })
const set = (o: Partial<Filters>) => Object.assign(f, { page: 1 }, o)
const turn = (d: number) => { f.page += d; box.value?.scrollTo({ top: 0 }) }
const clear = () => { typed.value = ''; set({ q: '', author: '', tag: '' }) }

// ---- páginas que llegan por enlace: /autorol/detalle/…, /autorol/certamen, /autorol/tutoriales
const page = ref<{ title: string; html: string } | null>(null), pageError = ref(''), path = computed(() => String(p.tab.ref ?? '')), detail = computed(() => /^\/autorol\/detalle\/([\w-]+)/.exec(path.value)?.[1] ?? ''), certamen = computed(() => path.value.startsWith('/autorol/certamen'))
const go = (ref?: string) => { p.tab.ref = ref; p.tab.title = 'Autorol'; saveLayout() }
async function enter() {
  page.value = null; pageError.value = ''
  if (path.value.startsWith('/autorol/tutoriales')) { go(); set({ tab: 'all', tag: 'tutorial', q: '', author: '' }); if (!data.value) load(); return }
  if (certamen.value) { try { page.value = parsePage(await api.html('/autorol/certamen', 21_600_000)) } catch (e: any) { pageError.value = e.message }; return }
  if (!detail.value && !data.value) load()
}
onceActive(p, () => { enter(); watch(() => p.tab.ref, enter) })
watch(() => p.active, (a) => { if (a && f.tab === 'mine' && data.value) load() })

// ---- crear y borrar
const making = ref(false), title = ref(''), wrong = ref(''), busy = ref(false), gone = ref<any>(null), vFocus = { mounted: (e: HTMLElement) => e.focus() }
async function create() {
  const t = title.value.trim()
  if (!t || busy.value) return
  busy.value = true; wrong.value = ''
  try {
    const c = await read(`historia/check-titulo?titulo=${encodeURIComponent(t)}`)
    if (c.mensaje) throw new Error(c.mensaje)
    const r = await change('create', t), id = Number(r?.historia?.id ?? /(\d+)\/?$/.exec(r?.url ?? '')?.[1])
    if (!id) throw new Error('La web no ha confirmado la historia nueva. Mira en «Mis historias» antes de repetir.')
    making.value = false; title.value = ''
    open({ kind: 'autoedit', ref: id, title: t })
  } catch (e: any) { wrong.value = e.message } finally { busy.value = false }
}
async function remove() {
  busy.value = true
  try { const r = await change('remove', gone.value.id); toast(r?.mensaje || 'Historia borrada.'); const d = mine.data.value; if (d) mine.data.value = { ...d, historias: d.historias.filter((h: any) => h.id !== gone.value.id), totalHistorias: d.totalHistorias - 1 }; gone.value = null; await api.fresh(listUrl(f)).catch(() => {}) } catch (e: any) { toast(e.message, true) } finally { busy.value = false }
}
const play = (h: any) => open({ kind: 'autoplay', ref: h.id, title: h.titulo }), edit = (h: any) => open({ kind: 'autoedit', ref: h.id, title: h.titulo })
</script>
<template>
  <AutorolDetail v-if="detail" :key="detail" :id="detail" @back="go()" @title="tab.title = $event" />
  <div v-else-if="certamen" class="scroll"><div class="page" style="max-width: 780px">
    <button class="btn quiet" style="margin: -8px 0 10px -12px" @click="go()"><Icon n="back" />Todas las historias</button>
    <p v-if="pageError" class="empty">{{ pageError }}<br /><button class="btn" @click="enter">Reintentar</button></p><p v-else-if="!page" class="empty">Cargando…</p>
    <template v-else><h1>{{ page.title || 'Certamen de Autorol' }}</h1><Prose :html="page.html" style="margin-top: 16px" /></template></div></div>
  <div v-else ref="box" class="scroll"><div class="page">
    <div class="row" style="flex-wrap: wrap"><h1 class="grow" style="font-size: 22px">Autorol</h1><button class="btn quiet" @click="go('/autorol/certamen')"><Icon n="star" />Certamen</button><button class="btn quiet" @click="set({ tab: 'all', tag: 'tutorial' })"><Icon n="book" />Tutoriales</button><button class="btn main" @click="making = true"><Icon n="plus" />Crear historia</button></div>
    <p class="hint">Aventuras para jugar a solas: lees, decides y la historia sigue por donde elijas. La partida se guarda sola.</p>
    <div class="row filters"><div class="seg"><button v-for="[k, t] in TABS" :key="k" :class="{ on: f.tab === k }" @click="set({ tab: k })">{{ t }}</button></div>
      <input v-model="typed" class="field grow" type="search" placeholder="Buscar por título" aria-label="Buscar por título" @input="search" @keydown.enter="search" />
      <template v-if="f.tab !== 'mine'"><select v-if="f.tab === 'all'" :value="f.tag" class="field" aria-label="Etiqueta" @change="set({ tag: ($event.target as HTMLSelectElement).value })"><option value="">Cualquier etiqueta</option><option v-for="t in tags" :key="t.slug" :value="t.slug">{{ label(t.descripcion) }}</option></select>
        <select :value="f.author" class="field" aria-label="Autor" @change="set({ author: ($event.target as HTMLSelectElement).value })"><option value="">Cualquier autor</option><option v-for="a in authors" :key="a.autor__id" :value="String(a.autor__id)">{{ a.autor__username }}</option></select></template>
      <select :value="f.order" class="field" aria-label="Orden" @change="set({ order: ($event.target as HTMLSelectElement).value })"><option v-for="[v, t] in ORDERS" :key="v" :value="v">{{ t }}</option></select></div>
    <p v-if="data" class="hint">{{ data.totalHistorias }} {{ data.totalHistorias === 1 ? 'historia' : 'historias' }}</p>
    <p v-if="now.error.value" class="empty">{{ now.error.value }}<br /><button class="btn" @click="load">Reintentar</button></p>
    <div v-else-if="!data" class="shelf" aria-busy="true"><div v-for="i in 10" :key="i" class="bk ghost" /></div>
    <div v-else-if="data.historias.length" class="shelf" :class="{ old: now.loading.value }">
      <article v-for="h in data.historias" :key="h.id" class="bk">
        <button class="cv" :aria-label="`Ver ${h.titulo}`" @click="go(`/autorol/detalle/${h.id}`)"><img :src="abs(h.urlPortada)" alt="" loading="lazy" /></button>
        <h2><button @click="go(`/autorol/detalle/${h.id}`)">{{ h.titulo }}</button></h2><p class="soft cut">{{ h.autor }}</p>
        <div v-if="h.etiquetas.length" class="chips"><button v-for="t in h.etiquetas.slice(0, 3)" :key="t" class="chip" @click="set({ tab: 'all', tag: tags.find((x) => x.descripcion === t || x.slug === t)?.slug ?? t })">{{ label(t) }}</button></div>
        <div class="row act"><button class="btn" @click="play(h)">Jugar</button><template v-if="h.permisos"><button class="btn quiet" @click="edit(h)">Editar</button><button class="ico" title="Borrar historia" :aria-label="`Borrar ${h.titulo}`" @click="gone = h"><Icon n="trash" /></button></template></div>
      </article></div>
    <p v-else-if="f.tab === 'mine' && !f.q" class="empty"><strong>Todavía no has escrito ninguna historia</strong><br />Ponle título, escribe la primera escena y enlázala con las siguientes. Nadie la verá mientras la preparas.<br /><button class="btn main" @click="making = true">Crear historia</button></p>
    <p v-else class="empty">Ninguna historia encaja con esta búsqueda.<br /><button class="btn" @click="clear">Quitar filtros</button></p>
    <div v-if="data?.paginas > 1" class="row" style="margin-top: 22px; justify-content: center"><button class="btn" :disabled="f.page < 2" @click="turn(-1)">Anterior</button><span class="soft">{{ f.page }} de {{ data.paginas }}</span><button class="btn" :disabled="f.page >= data.paginas" @click="turn(1)">Siguiente</button></div>
  </div></div>
  <div v-if="making" class="veil" @click.self="making = false" @keydown.esc="making = false"><div class="modal" role="dialog" aria-modal="true" aria-label="Crear historia" style="width: min(480px, 92vw)"><h2>Crear historia</h2>
    <form @submit.prevent="create"><label class="f">Título<input v-model="title" v-focus class="field" maxlength="150" spellcheck="true" /><small>Solo la verás tú mientras la preparas. El título se puede cambiar después.</small></label><p v-if="wrong" class="note" role="alert" style="margin: 0; color: var(--bad)">{{ wrong }}</p>
      <div class="row" style="justify-content: flex-end"><button type="button" class="btn quiet" @click="making = false">Cancelar</button><button class="btn main" :disabled="!title.trim() || busy">{{ busy ? 'Creando…' : 'Crear' }}</button></div></form></div></div>
  <div v-if="gone" class="veil" @click.self="gone = null" @keydown.esc="gone = null"><div class="modal" role="alertdialog" aria-modal="true" style="width: min(460px, 92vw)"><h2>¿Borrar «{{ gone.titulo }}»?</h2><p>Se borran todas sus escenas, textos y enlaces. No se puede recuperar.</p><div class="row" style="margin-top: 18px; justify-content: flex-end"><button v-focus class="btn quiet" @click="gone = null">Cancelar</button><button class="btn danger" :disabled="busy" @click="remove">Borrar historia</button></div></div></div>
</template>
<style scoped>
.filters { margin: 14px 0 8px; flex-wrap: wrap } .filters .grow { min-width: 180px } .filters .seg button { padding-inline: 12px } .filters select.field { max-width: 190px }
.shelf { display: grid; grid-template-columns: repeat(auto-fill, minmax(165px, 1fr)); gap: 24px 18px; margin-top: 14px } .shelf.old { opacity: .6 }
.bk { display: flex; flex-direction: column; gap: 4px; min-width: 0 } .bk h2 { font-size: 14px; line-height: 1.3 } .bk h2 button { font-weight: 600 } .bk h2 button:hover { color: var(--accent) } .bk .act { margin-top: auto; padding-top: 6px; gap: 2px } .bk .chips { gap: 3px } .bk .chip { font-size: 11.5px; padding: 1px 7px } .bk .chip:hover { color: var(--text) }
.cv { aspect-ratio: 3/4; border-radius: 10px; overflow: hidden; background: var(--line); margin-bottom: 4px } .cv img { width: 100%; height: 100%; object-fit: cover; display: block; transition: transform .2s } .cv:hover img { transform: scale(1.03) } .ghost { aspect-ratio: 3/4.6; border-radius: 10px; background: var(--hover) }
</style>
