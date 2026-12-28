<script setup lang="ts">
import { computed, defineAsyncComponent, nextTick, reactive, ref, watch } from 'vue'
import AutorolGraph from '../components/AutorolGraph.vue'
import AutorolLink from '../components/AutorolLink.vue'
import AutorolPick from '../components/AutorolPick.vue'
import AutorolScene from '../components/AutorolScene.vue'
import Icon from '../components/Icon.vue'
import { change, filterScenes, markColor, noFind, onceActive, STATES, useStory, type GLink, type GScene, type Link } from '../lib/autorol'
import { api } from '../lib/api'
import { open, saveLayout, toast, type Tab } from '../lib/store'
import { look } from '../lib/look'

const p = defineProps<{ tab: Tab; active: boolean }>()
const PANELS = { data: defineAsyncComponent(() => import('../components/AutorolStory.vue')), items: defineAsyncComponent(() => import('../components/AutorolItems.vue')), chapters: defineAsyncComponent(() => import('../components/AutorolChapters.vue')), frames: defineAsyncComponent(() => import('../components/AutorolFrames.vue')), export: defineAsyncComponent(() => import('../components/AutorolExport.vue')) }
type Place = 'scenes' | 'map' | keyof typeof PANELS
const PLACES: [Place, string][] = [['scenes', 'Escenas'], ['map', 'Esquema'], ['data', 'Datos'], ['items', 'Objetos'], ['chapters', 'Escenarios'], ['frames', 'Marcos'], ['export', 'Exportar']]
const id = Number(p.tab.ref) || 0, st = useStory(id), { story, graph, byId, error, loading } = st, prefKey = `autorol:edit:${id}`
const place = ref<Place>('scenes'), at = ref(0), version = ref(0), scene = ref<any>(null), panel = ref<any>(null), map = ref<any>(null), busy = ref(false)
onceActive(p, async () => {
  if (!id) return
  await st.load()
  if (story.value) { p.tab.title = story.value.titulo; saveLayout() }
  const g = graph.value
  if (!g) return
  const last = Number((await api.pref(prefKey))?.at)
  at.value = byId.value.has(last) ? last : (g.inicio[0] ?? g.escenas[0]?.id ?? 0)
})
watch(at, (v) => { if (v) api.setPref(prefKey, { at: v }) })
const rename = (t: string) => { p.tab.title = t; saveLayout() }

// ---- moverse sin dejar nada a medias
const settle = async (): Promise<boolean> => (await (scene.value ?? panel.value)?.settle?.()) ?? true
async function show(v: Place) { if (v === place.value || !(await settle())) return; place.value = v }
async function openScene(v: number) {
  if (!byId.value.has(v)) return
  if (place.value === 'scenes' && v === at.value) return
  if (!(await settle())) return
  at.value = v; place.value = 'scenes'
  await nextTick(); document.querySelector(`[data-autorol="${v}"]`)?.scrollIntoView({ block: 'nearest' })
}
async function test(from = 0) { if (await settle()) open({ kind: 'autoplay', ref: id, title: story.value!.titulo, ...(from ? { q: String(from) } : {}) }) }

// ---- lista
const f = reactive(noFind()), filters = ref(false), on = computed(() => [f.state, f.cap, f.tag, f.only].filter(Boolean).length)
const by = (a: GScene, b: GScene) => a.codigo.localeCompare(b.codigo, 'es', { numeric: true }) || a.titulo.localeCompare(b.titulo, 'es')
const found = computed(() => {
  const list = graph.value ? filterScenes(graph.value, f, look.scene.approximate) : []
  return f.q.trim() ? list : list.sort(by)
})
const groups = computed(() => {
  const g = graph.value
  if (!g) return []
  const caps = [...g.capitulos].sort((a, b) => a.posicion - b.posicion).map((c) => ({ id: c.id, title: c.titulo, list: found.value.filter((e) => e.cap === c.id) })), known = new Set(g.capitulos.map((c) => c.id))
  return [...caps, { id: 0, title: caps.length ? 'Sin escenario' : '', list: found.value.filter((e) => !e.cap || !known.has(e.cap)) }].filter((c) => c.list.length)
})
const order = computed(() => groups.value.flatMap((g) => g.list.map((e) => e.id)))
const dim = computed(() => (graph.value && found.value.length < graph.value.escenas.length ? new Set(found.value.map((e) => e.id)) : null))
const color = (s: string) => ({ E: 'light-dark(#c27a1a, #eab25e)', B: 'light-dark(#7a55c0, #b79af0)', R: 'light-dark(#2380b8, #6fc0ee)', L: 'light-dark(#23844f, #74d09d)' } as Record<string, string>)[s]

// ---- cambios en varias escenas a la vez
const many = ref(false), sel = ref(new Set<number>()), last = ref(0)
function click(e: MouseEvent, v: number) {
  if (!many.value && !e.ctrlKey && !e.metaKey && !e.shiftKey) return openScene(v)
  many.value = true
  const s = new Set(sel.value), a = order.value.indexOf(last.value), b = order.value.indexOf(v)
  if (e.shiftKey && a >= 0) for (const x of order.value.slice(Math.min(a, b), Math.max(a, b) + 1)) s.add(x); else if (s.has(v)) s.delete(v); else s.add(v)
  sel.value = s; last.value = v
}
const stop = () => { many.value = false; sel.value = new Set() }
/** Cambio en la web y, si hace falta, relectura del grafo. La escena abierta se vuelve a cargar si le afecta. */
async function run(touched: number[], f: () => Promise<any>, after?: () => void) {
  if (busy.value || !(await settle())) return false
  busy.value = true
  try { await f(); if (after) after(); else await st.reload(); if (touched.includes(at.value)) version.value++; return true } catch (e: any) { toast(e.message, true); return false } finally { busy.value = false }
}
const chosen = () => [...sel.value], patch = (l: number[], o: Partial<GScene>) => () => { for (const e of graph.value!.escenas) if (l.includes(e.id)) Object.assign(e, o) }
const value = (e: Event) => { const el = e.target as HTMLSelectElement, v = el.value; el.value = ''; return v }
const bulkState = (v: string) => { const l = chosen(); if (v) run(l, () => change('setState', l, v), patch(l, { estado: v })) }
const bulkChapter = (v: string) => { const l = chosen(); if (v) run(l, () => change('setChapter', l, Number(v)), patch(l, { cap: Number(v) })) }
const bulkTag = (v: string, add: boolean) => { const l = chosen(); if (v) run(l, () => change(add ? 'setTags' : 'dropTags', l, [v])) }

// ---- crear, duplicar y borrar
const sure = ref<{ title: string; body: string; ok: string; run: () => Promise<any> } | null>(null)
async function add() {
  const cap = f.cap && f.cap !== '0' ? Number(f.cap) : ''
  let made = 0
  const text = { id: 0, texto: '', enlaces: [], condiciones: [], consecuencias: [], exportable: true, online: true, historiaId: id }
  await run([], async () => { const r = await change('saveScene', id, { id: 0, historiaId: id, titulo: 'Escena nueva', codigo: '', estado: 'E', tipo: 'N', seccion: 0, seccionManual: false, control: false, librojuego: false, escenarioId: cap, etiquetas: [], marcador: false, textos: [text], origenes: [], idsSalida: [], idsEntrada: [] }); if (r?.error || !r?.escena?.id) throw new Error(r?.error || 'La web no ha confirmado la escena nueva.'); made = r.escena.id; st.sync({ ...r.escena, etiquetas: r.escena.etiquetas ?? [] }) }, () => {})
  if (made) { Object.assign(f, noFind(), { cap: f.cap }); await openScene(made) }
}
async function copy(v: number) { let made = 0; if (await run([], async () => { made = Number((await change('copyScene', v))?.escenaId) })) { if (made) openScene(made); toast('Escena duplicada.') } }
function askRemove(l: number[]) {
  const into = graph.value!.enlaces.filter((x) => x.b && l.includes(x.b) && !l.includes(x.a)).length
  sure.value = { title: l.length === 1 ? `¿Borrar «${byId.value.get(l[0])?.titulo}»?` : `¿Borrar ${l.length} escenas?`, body: `Se borran sus textos y decisiones, y no se puede recuperar.${into ? ` Hay ${into} ${into === 1 ? 'decisión que lleva' : 'decisiones que llevan'} hasta aquí y ${into === 1 ? 'se quedará' : 'se quedarán'} sin destino.` : ''}`, ok: 'Borrar', run: async () => {
    sure.value = null
    // Lo pendiente de una escena que se va a borrar ya no importa.
    if (l.includes(at.value)) scene.value?.drop?.()
    if (await run([], () => change('removeScenes', l), () => st.drop(l))) { stop(); if (!byId.value.has(at.value)) at.value = graph.value!.inicio.find((x) => byId.value.has(x)) ?? order.value[0] ?? graph.value!.escenas[0]?.id ?? 0 } else if (l.includes(at.value)) scene.value?.keep?.()
  } }
}

// ---- esquema
const now = computed(() => byId.value.get(at.value)), out = computed(() => graph.value?.enlaces.filter((l) => l.a === at.value) ?? []), into = computed(() => graph.value?.enlaces.filter((l) => l.b === at.value) ?? [])
const moving = ref<GLink | null>(null), linking = ref<{ link: Link; to: number } | null>(null), arrow = ref(false), label = (l: GLink) => l.texto || 'Continuar'
async function pick(v: number) {
  const m = moving.value
  if (m) { moving.value = null; if (v !== m.b) await run([m.a], () => change('retarget', m.id, v), () => { graph.value!.enlaces = graph.value!.enlaces.map((l) => (l.id === m.id ? { ...l, b: v } : l)) }); return }
  if (arrow.value) { arrow.value = false; await startLink(v); return }
  linking.value = null; at.value = v
}
/** Un enlace cuelga de un texto: hay que saber cuál es el último de la escena. */
async function startLink(to = 0) {
  if (busy.value) return
  busy.value = true
  try {
    const r = (await api.fresh(`/autorol/api/escena/load/${at.value}`)).escena, t = r.textos.at(-1)
    if (!t) throw new Error('Esta escena no tiene ningún texto. Ábrela y añade uno.')
    linking.value = { to, link: { id: 0, historiaId: id, texto: '', instanciaTextoId: t.id, destino: { id: to, tipo: to ? 'E' : 'N' }, frame: story.value?.frames?.[0]?.codigo ?? '', ancho: 12, siempreVisible: false, test: false, condiciones: [], consecuencias: [] } }
  } catch (e: any) { toast(e.message, true) } finally { busy.value = false }
}
async function linked() { linking.value = null; await st.reload().catch((e) => toast(e.message, true)) }
const unlink = (l: GLink) => { sure.value = { title: `¿Borrar la decisión «${label(l)}»?`, body: 'La escena a la que lleva no se borra.', ok: 'Borrar decisión', run: async () => { sure.value = null; await run([l.a], () => change('removeLink', l.id), () => { graph.value!.enlaces = graph.value!.enlaces.filter((x) => x.id !== l.id) }) } } }
const vFocus = { mounted: (e: HTMLElement) => e.focus() }
const jump = ref(0)
watch(jump, (v) => { if (v) { at.value = v; nextTick(() => map.value?.focus(v)); jump.value = 0 } })
</script>
<template>
  <p v-if="!id" class="empty"><strong>Para empezar una historia, ponle un título</strong><br />Se crea desde la lista de historias.<br /><button class="btn main" @click="open({ kind: 'autorol', title: 'Autorol' })">Ir a Autorol</button></p>
  <p v-else-if="error && !graph" class="empty">{{ error }}<br /><button class="btn" @click="st.load()">Reintentar</button></p>
  <p v-else-if="loading || !story" class="empty">Cargando la historia…</p>
  <p v-else-if="!story.puedeEditar" class="empty"><strong>No puedes modificar esta historia</strong><br />Solo puede hacerlo quien la escribe.<br /><button class="btn" @click="open({ kind: 'autoplay', ref: id, title: story.titulo })">Jugarla</button></p>
  <template v-else-if="graph">
    <div class="bar"><h1 class="cut" style="max-width: 24%">{{ p.tab.title }}</h1><div class="seg" role="tablist"><button v-for="[k, t] in PLACES" :key="k" role="tab" :aria-selected="place === k" :class="{ on: place === k }" @click="show(k)">{{ t }}</button></div><span class="grow" /><button class="btn" title="Jugar la historia" @click="test()">Probar</button></div>
    <div v-if="place === 'scenes' || place === 'map'" class="two" :class="{ map: place === 'map' }">
      <aside><div class="top"><div class="row"><input v-model="f.q" class="field grow" type="search" placeholder="Buscar" aria-label="Buscar escena" /><button class="ico" title="Filtros" aria-label="Filtros" :aria-expanded="filters" :class="{ act: on }" @click="filters = !filters"><Icon n="list" /></button><button class="ico" title="Escena nueva" aria-label="Escena nueva" :disabled="busy" @click="add"><Icon n="plus" /></button></div>
          <div v-if="filters" class="fl"><select v-model="f.state" class="field" aria-label="Estado"><option value="">Cualquier estado</option><option v-for="[k, t] in STATES" :key="k" :value="k">{{ t }}</option></select><select v-if="graph.capitulos.length" v-model="f.cap" class="field" aria-label="Escenario"><option value="">Cualquier escenario</option><option v-for="c in graph.capitulos" :key="c.id" :value="String(c.id)">{{ c.titulo }}</option><option value="0">Sin escenario</option></select><select v-if="graph.etiquetas.length" v-model="f.tag" class="field" aria-label="Etiqueta"><option value="">Cualquier etiqueta</option><option v-for="t in graph.etiquetas" :key="t.id" :value="String(t.id)">{{ t.descripcion }}</option></select><select v-model="f.only" class="field" aria-label="Otras condiciones"><option value="">Todas las escenas</option><option value="in">Sin entrada: no se llega a ellas</option><option value="out">Sin salida: callejones sin final</option><option value="mark">Con marcador</option><option value="control">De control</option></select><button v-if="on" class="btn quiet" @click="Object.assign(f, noFind(), { q: f.q })">Quitar filtros</button></div>
          <div class="row soft cnt"><span class="grow">{{ found.length === graph.escenas.length ? `${graph.escenas.length} ${graph.escenas.length === 1 ? 'escena' : 'escenas'}` : `${found.length} de ${graph.escenas.length} escenas` }}</span><button class="lnk" @click="many ? stop() : (many = true)">{{ many ? 'Terminar' : 'Seleccionar' }}</button></div></div>
        <div class="scroll ls"><template v-for="g in groups" :key="g.id"><div v-if="g.title" class="chap">{{ g.title }}</div><button v-for="e in g.list" :key="e.id" :data-autorol="e.id" class="sc" :class="{ on: many ? sel.has(e.id) : at === e.id }" :aria-current="at === e.id || undefined" @click="click($event, e.id)"><input v-if="many" type="checkbox" tabindex="-1" :checked="sel.has(e.id)" style="pointer-events: none" /><span v-else class="dot" :style="{ '--c': color(e.estado) }" :title="STATES.find(([k]) => k === e.estado)?.[1]" /><span class="cut grow"><small>{{ e.codigo }}</small> {{ e.titulo || 'Sin título' }}</span><i v-if="e.marcador" class="mk" :style="{ background: markColor(e.marcador) }" /></button></template><p v-if="!found.length" class="empty" style="padding: 24px 8px">{{ graph.escenas.length ? 'Ninguna escena coincide.' : 'Crea la primera escena.' }}</p></div>
        <div v-if="many" class="bulk"><div class="row"><strong class="grow">{{ sel.size }} {{ sel.size === 1 ? 'elegida' : 'elegidas' }}</strong><button class="lnk" @click="sel = sel.size === order.length ? new Set() : new Set(order)">{{ sel.size === order.length ? 'Ninguna' : 'Todas' }}</button></div>
          <template v-if="sel.size"><select class="field" :disabled="busy" aria-label="Cambiar estado" @change="bulkState(value($event))"><option value="">Cambiar estado…</option><option v-for="[k, t] in STATES" :key="k" :value="k">{{ t }}</option></select><select v-if="graph.capitulos.length" class="field" :disabled="busy" aria-label="Mover a un escenario" @change="bulkChapter(value($event))"><option value="">Mover a un escenario…</option><option v-for="c in graph.capitulos" :key="c.id" :value="c.id">{{ c.titulo }}</option></select>
            <template v-if="graph.etiquetas.length"><select class="field" :disabled="busy" aria-label="Poner etiqueta" @change="bulkTag(value($event), true)"><option value="">Poner etiqueta…</option><option v-for="t in graph.etiquetas" :key="t.id">{{ t.descripcion }}</option></select><select class="field" :disabled="busy" aria-label="Quitar etiqueta" @change="bulkTag(value($event), false)"><option value="">Quitar etiqueta…</option><option v-for="t in graph.etiquetas" :key="t.id">{{ t.descripcion }}</option></select></template><button class="btn danger" :disabled="busy" @click="askRemove(chosen())">Borrar</button></template></div>
        <div v-else-if="now && place === 'scenes'" class="row ft"><button class="btn quiet" :disabled="busy" @click="copy(at)">Duplicar</button><button class="btn quiet" :disabled="busy" @click="askRemove([at])">Borrar escena</button></div></aside>
      <template v-if="place === 'scenes'"><div class="mid"><AutorolScene v-if="now" :id="at" ref="scene" :key="`${at}-${version}`" :st="st" @go="openScene" @play="test" /><p v-else class="empty">Todavía no hay escenas.<br /><button class="btn main" :disabled="busy" @click="add">Crear la primera</button></p></div></template>
      <template v-else><div class="mid"><AutorolGraph ref="map" :graph="graph" :at="at" :dim="dim" :target="!!moving || arrow" @pick="pick" @open="openScene" />
          <div v-if="moving || arrow" class="tip" role="status">{{ moving ? `Pulsa la escena a la que debe llevar «${label(moving)}».` : 'Pulsa la escena a la que debe llevar la decisión nueva.' }} <button class="lnk" @click="moving = null; arrow = false">Cancelar</button></div></div>
        <div class="ins scroll"><AutorolPick v-model="jump" :scenes="graph.escenas" label="Ir a una escena" /><template v-if="now"><h2>{{ now.titulo }}</h2><p class="soft">{{ now.codigo }} · {{ STATES.find(([k]) => k === now!.estado)?.[1] }}<template v-if="now.cap"> · {{ graph.capitulos.find((c) => c.id === now!.cap)?.titulo }}</template></p>
            <div class="row" style="flex-wrap: wrap"><button class="btn main" @click="openScene(at)">Editar</button><button class="btn" @click="test(at)">Probar desde aquí</button></div><p v-if="now.reglas?.length" class="note">Cambia: {{ now.reglas.join(', ') }}</p>
            <h3>Decisiones</h3><p v-if="!out.length" class="soft">Ninguna: aquí se acaba el camino.</p><div v-for="l in out" :key="l.id" class="lk"><button class="grow" :disabled="!l.b" @click="l.b && (at = l.b, map?.focus(l.b))"><span class="cut">{{ label(l) }}</span><small class="cut soft">{{ l.b ? byId.get(l.b)?.titulo : 'Salida especial o sin destino' }}</small><small v-if="l.reglas?.length" class="cut soft">Si {{ l.reglas.join(' y ') }}</small></button><button class="ico" title="Cambiar destino" :aria-label="`Cambiar el destino de ${label(l)}`" :disabled="busy" @click="moving = l"><Icon n="next" /></button><button class="ico" title="Borrar decisión" :aria-label="`Borrar ${label(l)}`" :disabled="busy" @click="unlink(l)"><Icon n="trash" /></button></div>
            <AutorolLink v-if="linking" :key="linking.to" :link="linking.link" :st="st" :scene="at" @saved="linked" @close="linking = null" /><div v-else class="row" style="flex-wrap: wrap"><button class="btn" :disabled="busy" @click="arrow = true">Enlazar con otra</button><button class="btn" :disabled="busy" @click="startLink()">A escena nueva</button></div>
            <h3>Se llega desde</h3><p v-if="!into.length" class="soft">{{ graph.inicio.includes(at) ? 'Es el inicio de la historia.' : 'Ninguna escena lleva hasta aquí.' }}</p><button v-for="l in into" :key="l.id" class="sc" @click="at = l.a; map?.focus(l.a)"><span class="cut">{{ byId.get(l.a)?.titulo }}</span></button></template></div></template>
    </div>
    <component :is="PANELS[place as keyof typeof PANELS]" v-else ref="panel" :key="place" :st="st" @title="rename" @go="openScene" />
  </template>
  <div v-if="sure" class="veil" @click.self="sure = null" @keydown.esc="sure = null"><div class="modal" role="alertdialog" aria-modal="true" style="width: min(460px, 92vw)"><h2>{{ sure.title }}</h2><p>{{ sure.body }}</p><div class="row" style="margin-top: 18px; justify-content: flex-end"><button v-focus class="btn quiet" @click="sure = null">Cancelar</button><button class="btn danger" @click="sure.run()">{{ sure.ok }}</button></div></div></div>
</template>
<style scoped>
.bar .seg button { padding-inline: 10px } .two { flex: 1; min-height: 0; display: grid; grid-template-columns: 250px minmax(0, 1fr) } .two.map { grid-template-columns: 210px minmax(0, 1fr) 270px } .mid { display: flex; flex-direction: column; min-width: 0; min-height: 0; position: relative }
aside { display: flex; flex-direction: column; min-height: 0; background: var(--side); border-right: 1px solid var(--line) } .top { padding: 10px 10px 4px; display: grid; gap: 8px } .top .row { gap: 2px } .act { color: var(--accent) } .fl, .bulk { display: grid; gap: 6px } .fl .field, .bulk .field { width: 100%; padding: 5px 8px } .cnt { font-size: 12px } .lnk { color: var(--accent); font-size: 12.5px } .lnk:hover { text-decoration: underline }
.ls { padding: 0 6px 12px } .ls .sc { content-visibility: auto; contain-intrinsic-size: auto 32px } .ls input { width: 14px; margin: 0 } .mk { width: 8px; height: 8px; border-radius: 2px; flex: none } .bulk { padding: 10px; border-top: 1px solid var(--line) } .ft { padding: 6px; border-top: 1px solid var(--line); gap: 0; justify-content: space-between }
.ins { border-left: 1px solid var(--line); padding: 12px 14px 40px; display: grid; gap: 8px; align-content: start } .ins h2 { font-size: 16px; margin-top: 6px } .ins h3 { font-size: 12.5px; color: var(--soft); margin-top: 10px } .lk { display: flex; align-items: center; border: 1px solid var(--line); border-radius: 8px; padding: 5px 2px 5px 10px; background: var(--raise); min-width: 0 } .lk button.grow { display: grid }
.tip { position: absolute; left: 50%; bottom: 52px; transform: translateX(-50%); background: var(--raise); border: 1px solid var(--accent); border-radius: 9px; padding: 8px 14px; box-shadow: var(--shadow) }
@container view (max-width: 780px) { .two { grid-template-columns: 210px minmax(0, 1fr) } .two.map { grid-template-columns: minmax(0, 1fr) 250px } .two.map aside { display: none } }
</style>
