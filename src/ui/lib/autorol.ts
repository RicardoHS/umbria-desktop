import { rankBy } from '../../core/search'
import { computed, reactive, ref, watch, type Ref } from 'vue'
import { act, api } from './api'
import { abs, text } from './sanitize'

// ---------- datos de la web ----------
export interface GScene { id: number; titulo: string; codigo: string; estado: string; tipo: string; cap: number | null; tags: number[]; marcador: string | null; seccion: number; control: boolean; reglas?: string[] }
export interface GLink { id: number; a: number; b: number | null; f?: number | null; texto: string; frame?: string; reglas?: string[] }
export interface Graph { id: number; nombre: string; librojuego: boolean; escenas: GScene[]; enlaces: GLink[]; capitulos: { id: number; titulo: string; posicion: number }[]; etiquetas: { id: number; descripcion: string }[]; items: { id: number; nombre: string; slug: string }[]; inicio: number[] }
export interface Control { id: number; descripcion: string; slug: string; control: string; valor: string }
export interface Dest { id: number; tipo: string; titulo?: string; codigo?: string; estado?: string }
export interface Link { id: number; texto: string; textoPlano?: string; instanciaTextoId: number; destino: Dest; frame: string; ancho: number; siempreVisible: boolean; test: boolean; condiciones: Control[]; consecuencias: Control[]; historiaId: number; nuevo?: boolean }
export interface Text { id: number; texto: string; enlaces: Link[]; condiciones: Control[]; consecuencias: Control[]; online?: boolean; exportable?: boolean; historiaId?: number }
export interface Scene { id: number; historiaId: number; titulo: string; codigo: string; estado: string; tipo: string; seccion: number; seccionManual: boolean; control: boolean; librojuego: boolean; escenarioId: number | ''; etiquetas: string[]; marcador: { color: string } | false | null; textos: Text[]; origenes: { enlaceId: number; escenaId: number; escenaCodigo: string; escenaTitulo: string; enlaceTexto: string }[]; idsSalida: number[]; idsEntrada: number[] }

export const STATES: [string, string][] = [['E', 'Escribiendo'], ['B', 'Borrador'], ['R', 'Para revisión'], ['L', 'Lista']]
export const KINDS: [string, string][] = [['N', 'Normal'], ['G', 'Punto de guardado'], ['R', 'Punto de retorno'], ['E', 'Enlazable'], ['M', 'Muerte'], ['F', 'Final de la partida']]
export const DESTS: [string, string][] = [['E', 'Una escena'], ['N', 'Escena nueva'], ['X', 'Regresar a esta escena'], ['G', 'Último punto de guardado'], ['R', 'Último punto de retorno']]
export const MARKS: [string, string, string][] = [['negro', 'Negro', 'var(--text)'], ['gris', 'Gris', '#8a8a8a'], ['rojo', 'Rojo', '#d64541'], ['verde', 'Verde', '#2e9e5b'], ['azul', 'Azul', '#3f7fe0']]
export const markColor = (c?: string | null) => MARKS.find((m) => m[0] === c)?.[2] ?? 'transparent'
export const CMP = ['>=', '==', '!=', '>', '<=', '<'], SET = ['=', '+', '-', '*']
export const OPS: Record<string, string> = { '>=': 'es al menos', '==': 'es igual a', '!=': 'es distinto de', '>': 'es mayor que', '<=': 'es como mucho', '<': 'es menor que', '=': 'pasa a valer', '+': 'suma', '-': 'resta', '*': 'se multiplica por' }

/** La web responde 200 con el motivo en `mensaje` o `resultado` cuando rechaza un cambio. */
export async function change(name: string, ...a: unknown[]) {
  const r = await act(`autorol.${name}`, ...a)
  const why = r && typeof r === 'object' ? r.resultado || (/^(mark|unmark|textToScene|remove|publish|set\w+|dropTags)$/.test(name) ? '' : r.mensaje) : typeof r === 'string' && /<html/i.test(r) ? 'La web ha devuelto una respuesta inesperada.' : ''
  if (typeof why === 'string' && why) throw new Error(text(why))
  return r
}
/** Lectura de datos: en estas rutas el error llega dentro de una respuesta correcta. */
export async function read(path: string) {
  const r = await api.fresh(`/autorol/api/${path}`)
  if (typeof r?.error === 'string' && r.error) throw new Error(r.error)
  return r
}

export const ORDERS: [string, string][] = [['F-', 'Más recientes'], ['F', 'Más antiguas'], ['T', 'Título, de la A a la Z'], ['T-', 'Título, de la Z a la A']]
export interface Filters { tab: string; q: string; author: string; tag: string; order: string; page: number }
export function listUrl(f: Filters, per = 24) {
  const q = new URLSearchParams({ historiasPorPagina: String(per), pg: String(f.page), orden: f.order })
  const tags = f.tab === 'top' ? ['autorol-destacada'] : f.tag ? [f.tag] : []
  if (tags.length) q.set('etiquetas', JSON.stringify(tags))
  if (f.tab === 'mine') { q.set('propias', '1'); q.set('preparando', '1') } else if (f.tab === 'all') { q.set('modulo', 'N'); if (f.tag !== 'reglamento') q.set('excluir', '["reglamento"]') }
  if (f.q.trim()) q.set('busqueda', f.q.trim())
  if (f.author) q.set('autorId', f.author)
  return `/autorol/api/historias?${q}`
}

export interface Detail { title: string; cover: string; author: string; scenes: string; revised: string; synopsis: string; notes: string }
/** La ficha de una historia solo existe como página: se leen sus datos por la etiqueta de cada campo. */
export function parseDetail(html: string): Detail {
  const d = new DOMParser().parseFromString(html, 'text/html'), f: Record<string, string> = {}
  d.querySelectorAll('.dato-ficha').forEach((e) => { const l = e.querySelector('label'), k = (l?.textContent ?? '').replace(':', '').trim().toLowerCase(); l?.remove(); f[k] = e.innerHTML.trim() })
  const img = d.querySelector('.card-img')
  return { title: d.querySelector('.section h1')?.textContent?.trim() ?? '', cover: abs(img?.getAttribute('src')), author: text(f['escrita por'] ?? ''), scenes: text(f.escenas ?? ''), revised: text(f['fecha revisión'] ?? ''), synopsis: f.sinopsis ?? '', notes: f['comentarios del autor'] ?? '' }
}
/** El cuerpo de una página de la web, sin menús ni pie. */
export function parsePage(html: string) {
  const d = new DOMParser().parseFromString(html, 'text/html'), body = d.querySelector('.container.section') ?? d.querySelector('main') ?? d.body
  const title = body.querySelector('h1')?.textContent?.trim() ?? ''
  body.querySelectorAll('h1, .section-icono, script, style, svg, foro, .breadcrumb').forEach((e) => e.remove())
  return { title, html: body.innerHTML }
}

// ---------- guardado automático ----------
export interface Saver { state: 'saved' | 'dirty' | 'saving' | 'error'; error: string; at: number }
/**
 * Guarda cuando se deja de escribir. Nunca hay dos envíos a la vez (un texto nuevo se crearía dos veces)
 * y un fallo deja el cambio pendiente: se reintenta solo cada vez más despacio, o al pulsar «Reintentar».
 */
export function autosave(save: () => Promise<void>, wait = 1800) {
  const s = reactive<Saver>({ state: 'saved', error: '', at: 0 })
  let timer: any, running: Promise<boolean> | null = null, version = 0, fails = 0
  const plan = (ms: number) => { clearTimeout(timer); timer = setTimeout(flush, ms) }
  function touch() { version++; s.state = running ? 'saving' : 'dirty'; fails = 0; plan(wait) }
  function flush(): Promise<boolean> {
    clearTimeout(timer)
    if (running) return running.then(() => (s.state === 'dirty' ? flush() : s.state === 'saved'))
    if (s.state === 'saved') return Promise.resolve(true)
    const v = version
    s.state = 'saving'
    running = save().then(() => { fails = 0; s.error = ''; s.at = Date.now(); s.state = v === version ? 'saved' : 'dirty'; return s.state === 'saved' }, (e: any) => { s.error = e.message; s.state = 'error'; return false }).finally(() => {
      running = null
      if (s.state === 'dirty') plan(wait); else if (s.state === 'error' && ++fails <= 4) plan(30_000 * 2 ** (fails - 1))
    })
    return running
  }
  return { s, touch, flush, clear: () => { clearTimeout(timer); version++; s.state = 'saved'; s.error = '' } }
}

/** Lo que cambia el servidor al guardar vuelve a la escena sin pisar lo que se ha seguido escribiendo. */
export function mergeSaved(local: Scene, sent: Scene, back: Scene) {
  back.textos.forEach((t, i) => { const l = local.textos[i]; if (!l) return; if (!l.id) l.id = t.id; l.condiciones = t.condiciones; l.consecuencias = t.consecuencias; l.enlaces = [...t.enlaces, ...l.enlaces.filter((x) => !x.id)] })
  for (const k of ['titulo', 'codigo', 'seccion', 'estado', 'tipo', 'escenarioId', 'control', 'seccionManual'] as const) if (local[k] === sent[k]) (local as any)[k] = back[k]
  local.id = back.id; local.idsSalida = back.idsSalida; local.idsEntrada = back.idsEntrada; local.origenes = back.origenes
}

// ---------- historia abierta en el editor ----------
export interface Story { id: number; titulo: string; estado: string; sinopsis: string; observaciones: string; css: string; portada: string; fondo: string; exportacion: boolean; multijugador: boolean; librojuego: boolean; permiteEnlaces: boolean; rpw: boolean; aprobada: boolean; puedeEditar: boolean; frames: any[] }
export type Open = ReturnType<typeof useStory>
export function useStory(id: number) {
  const story = ref<Story | null>(null), graph = ref<Graph | null>(null) as Ref<Graph | null>, error = ref(''), loading = ref(false)
  const byId = computed(() => new Map(graph.value?.escenas.map((e) => [e.id, e])))
  async function reload() { graph.value = await read(`escena/autografos/${id}`) }
  async function load() {
    error.value = ''; loading.value = true
    try { const r = await read(`historia/get/${id}`); story.value = r.historia; if (r.historia?.puedeEditar) await reload() } catch (e: any) { error.value = e.message } finally { loading.value = false }
  }
  /** Refleja en la lista y el esquema lo que ya se sabe, sin volver a pedir el grafo entero. */
  function sync(s: Scene) {
    const g = graph.value
    if (!g) return
    const tags = s.etiquetas.map((t) => g.etiquetas.find((x) => x.descripcion === t)?.id).filter((x): x is number => !!x)
    const row: GScene = { id: s.id, titulo: s.titulo, codigo: s.codigo, estado: s.estado, tipo: s.tipo, cap: s.escenarioId ? Number(s.escenarioId) : null, tags, marcador: s.marcador ? s.marcador.color : null, seccion: Number(s.seccion) || 0, control: s.control, reglas: s.textos.flatMap((t) => t.consecuencias.map((c) => c.descripcion)) }
    const i = g.escenas.findIndex((x) => x.id === s.id)
    if (i < 0) g.escenas.push(row); else g.escenas[i] = row
    const links = s.textos.flatMap((t) => t.enlaces)
    for (const l of links) if (l.destino.tipo === 'E' && l.destino.id && !g.escenas.some((x) => x.id === l.destino.id)) g.escenas.push({ id: Number(l.destino.id), titulo: l.destino.titulo ?? '', codigo: l.destino.codigo ?? '', estado: l.destino.estado ?? 'E', tipo: 'N', cap: null, tags: [], marcador: null, seccion: 0, control: false })
    g.enlaces = [...g.enlaces.filter((l) => l.a !== s.id), ...links.map((l): GLink => ({ id: l.id, a: s.id, b: l.destino.tipo === 'E' ? Number(l.destino.id) : null, texto: l.textoPlano || text(l.texto), frame: l.frame, reglas: l.condiciones.map((c) => c.descripcion) }))]
  }
  function drop(list: number[]) { const g = graph.value; if (!g) return; const x = new Set(list); g.escenas = g.escenas.filter((e) => !x.has(e.id)); g.enlaces = g.enlaces.filter((l) => !x.has(l.a)).map((l) => (l.b && x.has(l.b) ? { ...l, b: null } : l)) }
  return { id, story, graph, byId, error, loading, load, reload, sync, drop }
}

export interface Find { q: string; state: string; cap: string; tag: string; only: string }
export const noFind = (): Find => ({ q: '', state: '', cap: '', tag: '', only: '' })
/** Filtro local: con el grafo en memoria no hace falta preguntar al servidor. */
export function filterScenes(g: Graph, f: Find, approximate = true) {
  const into = new Set(g.enlaces.map((l) => l.b)), from = new Set(g.enlaces.map((l) => l.a)), start = new Set(g.inicio)
  const items = g.escenas.filter((e) => (!f.state || e.estado === f.state) && (!f.cap || String(e.cap ?? 0) === f.cap) && (!f.tag || e.tags.includes(Number(f.tag)))
    && (!f.only || (f.only === 'mark' ? !!e.marcador : f.only === 'in' ? !into.has(e.id) && !start.has(e.id) : f.only === 'out' ? !from.has(e.id) && !'MF'.includes(e.tipo) : e.control)))
  return rankBy(items, f.q, e => e.titulo, e => String(e.codigo), undefined, approximate)
}

/** Descarga en el equipo de un texto que ya está en memoria. */
export function download(name: string, body: string, type: string) {
  const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(new Blob([body], { type })), download: name })
  a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 60_000)
}
/** Una vista en segundo plano no pide nada: su carga espera a que se mire. */
export const onceActive = (p: { active: boolean }, f: () => void) => { const stop = watch(() => p.active, (v) => { if (v) { queueMicrotask(() => stop()); f() } }, { immediate: true }) }
