/**
 * De las páginas de la web a datos. Solo se lee el HTML: aquí nada se limpia ni se pinta,
 * así que todo campo `html` tiene que pasar por <Prose> o clean() antes de llegar a la pantalla.
 * Si un extractor no encuentra lo que espera, devuelve null y se usa el genérico.
 */
export interface Link { t: string; u: string; on?: boolean }
export interface Card { title: string; url: string; image: string; date: string; tags: string[]; excerpt: string; author: string; note: string }
export interface Pager { page: number; pages: number; prev: string; next: string }
export interface Field { name: string; label: string; value: string; hidden: boolean }
export interface Reply { id: number; author: string; avatar: string; date: string; html: string; mine: boolean }
export interface Thread extends Reply { title: string; replies: Reply[]; open: boolean }
export interface Comments { forum: number; total: number; page: number; size: number; canPost: boolean; threads: Thread[] }
export interface Row { title: string; url: string; state: string; cells: string[] }
export interface Part { title: string; date: string; html: string }
export type Page =
  | { kind: 'list'; title: string; intro: string; cards: Card[]; pager: Pager; action: string; fields: Field[]; groups: { label: string; options: Link[] }[]; total: string }
  | { kind: 'article'; title: string; section: Link | null; image: string; tags: string[]; author: string; html: string; comments: Comments | null; debate: number }
  | { kind: 'system'; title: string; image: string; html: string; tabs: Link[]; head: string[]; rows: Row[]; pager: Pager; sheets: number; extra: string }
  | { kind: 'event'; title: string; date: string; html: string; news: Part[] }
  | { kind: 'contact'; title: string; html: string; question: string }
  | { kind: 'raw'; title: string; html: string }

const O = 'https://www.comunidadumbria.com', MIN = 60_000
// Los manejadores en línea no llegan a ejecutarse, pero cada uno deja un aviso de seguridad en la consola.
export const doc = (html: string) => new DOMParser().parseFromString((html ?? '').replace(/\son\w+=("[^"]*"|'[^']*')/gi, ''), 'text/html')
const squash = (s?: string | null) => (s ?? '').replace(/\s+/g, ' ').trim()
const txt = (e?: Element | null) => squash(e?.textContent)
/** Texto corrido sin pegar el final de un párrafo con el principio del siguiente. */
const flat = (e: Element) => squash(doc(e.innerHTML.replace(/<\/(p|div|li|h\d|blockquote|tr)>|<br\s*\/?>/gi, '$& ')).body.textContent)
/** La web entrega algunos resúmenes con las entidades escapadas dos veces. */
const twice = (s: string) => (/&#?\w+;/.test(s) ? squash(doc(s).body.textContent) : s)
const all = (e: Element | Document, q: string) => [...e.querySelectorAll(q)]
const kids = (e: Element, q: string) => [...e.children].filter((x) => x.matches(q))
const attr = (e: Element | null | undefined, k: string) => e?.getAttribute(k) ?? ''
const num = (s: unknown) => Number(/\d+/.exec(String(s ?? '').replace(/\./g, ''))?.[0] ?? 0)

/** Dirección relativa a la web, o completa si lleva fuera. */
export function rel(href: string, base = '/') {
  try { const u = new URL(href, O + base); return u.origin === O ? u.pathname + u.search : u.href } catch { return '' }
}
/** La misma página con otros parámetros. Los vacíos se quitan, para que una consulta equivalente use la misma copia. */
export function withQuery(path: string, change: Record<string, string>) {
  const u = new URL(path, O)
  for (const [k, v] of Object.entries(change)) v ? u.searchParams.set(k, v) : u.searchParams.delete(k)
  return u.pathname + u.search
}
/** Los enlaces de página no siempre conservan la búsqueda: se añade a lo que ya hay. */
const goPage = (href: string, path: string) => (!href || href === '#' ? '' : withQuery(path, Object.fromEntries(new URL(href, O + path).searchParams)))

/** Listados, 10 minutos; lo que se lee entero, un día. */
export const age = (path: string) => (/^\/(\w+\/\d+|reglamentos\/(detalle|online)|contacto)/.test(path) ? 1440 * MIN : 10 * MIN)

const DAY = new Intl.DateTimeFormat('es', { day: 'numeric', month: 'short', year: 'numeric' })
export function day(s: string) {
  const m = /^(\d\d)\/(\d\d)\/(\d{4})(.*)$/.exec(s.replace(/^(\d{4})-(\d\d)-(\d\d)$/, '$3/$2/$1'))
  return m ? `${DAY.format(new Date(+m[3], +m[2] - 1, +m[1]))}${m[4]}` : s
}

// Los textos llegan pegados desde Word o de la web antigua: letra negra, tamaños fijos y márgenes que no casan con el tema.
const KEEP = /^(text-align|font-weight|font-style|text-decoration(-line)?)$/
function tidy(root: Element) {
  all(root, 'script, style, form, nav, button, input, textarea, select').forEach((e) => e.remove())
  all(root, 'imagen-libro, b-card-img').forEach((e) => { const i = root.ownerDocument.createElement('img'); i.setAttribute('src', attr(e, 'imagen') || attr(e, 'src')); e.replaceWith(i) })
  for (const e of all(root, '*')) {
    const css = attr(e, 'style').split(';').map((s) => s.trim()).filter((s) => KEEP.test(s.split(':')[0].trim().toLowerCase()) && !/start|initial|justify/.test(s)).join('; ')
    css ? e.setAttribute('style', css) : e.removeAttribute('style')
    if (e.matches('font, td, th, table, tr')) for (const a of ['color', 'face', 'size', 'bgcolor', 'width', 'height']) e.removeAttribute(a)
  }
  all(root, 'p').forEach((e) => { if (!txt(e) && !e.querySelector('img, iframe, video, audio, hr')) e.remove() })
  return root.innerHTML.trim()
}

function pager(d: Document | Element, path: string): Pager {
  const now = /P[áa]gina (\d+) de (\d+)/.exec(txt(d.querySelector('[class$="__paginacion"]'))), nav = all(d, '.pagination a, [class$="__paginacion"] a')
  const find = (re: RegExp) => goPage(attr(nav.find((a) => re.test(attr(a, 'aria-label') || txt(a))), 'href'), path)
  return { page: now ? +now[1] : num(txt(d.querySelector('.page-item.active'))) || 1, pages: now ? +now[2] : 0, prev: find(/^(« ?)?Anterior/), next: find(/^Siguiente/) }
}
const heading = (d: Document) => txt(d.querySelector('.header .title') ?? d.querySelector('main h1') ?? d.querySelector('h1'))
const fields = (form: Element | null) => all(form ?? doc('').body, 'input[name]').filter((i) => attr(i, 'name') !== 'csrfmiddlewaretoken').map((i): Field => ({
  name: attr(i, 'name'), value: attr(i, 'value'), hidden: attr(i, 'type') === 'hidden', label: txt(i.parentElement?.querySelector('label')) || attr(i, 'placeholder'),
}))

// ---------- listados ----------
function content(d: Document, path: string): Page | null {
  const root = d.querySelector('.container.section'), form = root?.querySelector('form')
  if (!root || !form) return null
  const cards = all(root, '.card').flatMap((c): Card[] => {
    const body = c.querySelector('.card-body'), a = body?.querySelector('a[href]'), [t, when] = all(c, '.card-header span')
    if (!body || !a || !/\/\d+/.test(attr(a, 'href'))) return []
    const by = kids(body, 'p').map((p) => /^Por (.+)/.exec(p.querySelector('strong em') ? txt(p) : '')?.[1]).findLast(Boolean) ?? ''
    const excerpt = kids(body, '*').filter((e) => !e.matches('a, hr, .text-center') && !/^Comentarios: \d+$/.test(txt(e)) && !(by && txt(e) === `Por ${by}`)).map(flat).filter(Boolean).join(' ')
    const n = num(txt(kids(body, 'p').find((p) => /^Comentarios: \d+$/.test(txt(p)))))
    return [{ title: txt(t), url: rel(attr(a, 'href'), path).split('?')[0], image: attr(a.querySelector('img'), 'src'), date: txt(when), tags: all(body, '.badge').map(txt), excerpt, author: by, note: n ? `${n} ${n === 1 ? 'comentario' : 'comentarios'}` : '' }]
  })
  return { kind: 'list', title: heading(d).replace('Articulos', 'Artículos').replace('Comics', 'Cómics'), intro: '', cards, pager: pager(root, path), action: path.split('?')[0], fields: fields(form), groups: [], total: '' }
}
function systems(d: Document, path: string): Page | null {
  const root = d.querySelector('.reglamentos-listado')
  if (!root) return null
  const group = (label: string, q: string) => ({ label, options: all(root, `${q} a`).map((a): Link => ({ t: txt(a), u: rel(attr(a, 'href'), path), on: a.matches('.active, .btn-primary') })) })
  const cards = all(root, '.reglamentos-listado__tarjeta').map((c): Card => {
    const a = c.querySelector('h2 a')
    return { title: txt(a), url: rel(attr(a, 'href'), path), image: attr(c.querySelector('imagen-libro'), 'imagen'), date: '', tags: [], excerpt: twice(txt(c.querySelector('p'))), author: '', note: txt(c.querySelector('.reglamentos-listado__tarjeta-pie span')) }
  })
  return { kind: 'list', title: heading(d), intro: '', cards, pager: pager(root, path), action: '/reglamentos/', fields: fields(root.querySelector('form')).map((f) => ({ ...f, label: f.name === 'q' ? 'Título' : f.label })), total: txt(root.querySelector('.reglamentos-listado__resumen strong')),
    groups: [group('Partidas', '.reglamentos-listado__filtros'), group('Orden', '.reglamentos-listado__orden'), group('Letra', '.reglamentos-listado__abecedario')] }
}
function manuals(d: Document, path: string): Page | null {
  const cards = all(d, 'b-col a[href]').map((a): Card => ({ title: attr(a.querySelector('b-card'), 'header') || attr(a.querySelector('b-card-img'), 'alt'), url: rel(attr(a, 'href'), path), image: attr(a.querySelector('b-card-img'), 'src'), date: '', tags: [], excerpt: '', author: '', note: '' }))
  return cards.length ? { kind: 'list', title: heading(d), intro: txt(d.querySelector('.header .info')), cards, pager: { page: 1, pages: 1, prev: '', next: '' }, action: path, fields: [], groups: [], total: '' } : null
}

// ---------- comentarios ----------
function reply(e: Element, who: string, html: Element | null): Reply {
  const user = e.querySelector(who), date = txt(user?.querySelector('small')), del = e.querySelector('[data-delete-response], [data-delete-thread]')
  return { id: num(attr(del, 'data-delete-response') || attr(e, 'data-publicacion')), author: txt(user).replace(date, '').replace(/\s*·\s*$/, ''), avatar: attr(e.querySelector('img'), 'src'), date, html: html ? tidy(html) : '', mine: !!del }
}
export function threads(root: Document | Element): Thread[] {
  return all(root, '.foro__hilo').map((h) => {
    const answers = h.querySelector('.foro__hilo-respuestas'), open = !!answers?.querySelector('form')
    const replies = answers ? kids(answers, '.respuesta').map((r) => { const c = r.querySelector('.respuesta__content'), base = reply(r, '.respuesta__user', null); c?.querySelector('.respuesta__header')?.remove(); return { ...base, html: c ? tidy(c) : '' } }) : []
    // Las respuestas también llevan botón de borrar: se apartan para no confundirlo con el del hilo.
    answers?.remove()
    return { ...reply(h, '.foro__hilo-user', h.querySelector('.foro__hilo-content')), id: num(attr(h, 'data-publicacion')), title: txt(h.querySelector('.foro__hilo-title')), replies, open }
  })
}
function comments(e: Element | null): Comments | null {
  return e ? { forum: num(attr(e, ':id')), total: num(attr(e, ':total_records')), page: num(attr(e, ':pagina_actual')) || 1, size: num(attr(e, ':per_page')) || 48, canPost: attr(e, ':publicar') === 'true', threads: threads(e) } : null
}

// ---------- lectura ----------
function article(d: Document, path: string): Page | null {
  const root = d.querySelector('.container.section'), title = heading(d)
  if (!root || !title) return null
  const talk = comments(root.querySelector('foro')), debate = num(attr(root.querySelector('foro-autonomo'), ':articulo-id')), rows = kids(root, '.row')
  const by = root.querySelector('.text-right strong'), meta = rows.find((r) => r.contains(by) || r.querySelector('.badge')), up = root.querySelector('.header .subtitle a')
  const body = rows.filter((r) => r !== meta && !/^Volver a /.test(txt(r))).sort((a, b) => b.innerHTML.length - a.innerHTML.length)[0]
  if (!body) return null
  return { kind: 'article', title, section: up ? { t: txt(up), u: rel(attr(up, 'href'), path) } : null, image: attr(root.querySelector('.header img'), 'src'), tags: meta ? all(meta, '.badge').map(txt) : [], author: txt(by).replace(/^Por /, ''), html: tidy(body.querySelector('.col') ?? body), comments: talk, debate }
}
function system(d: Document, path: string): Page | null {
  const root = d.querySelector('.reglamento-detalle')
  if (!root) return null
  const box = root.querySelector('.reglamento-detalle__carpeta'), table = box?.querySelector('table'), text = root.querySelector('.reglamento-detalle__descripcion')
  const rows = table ? all(table, 'tbody tr').map((r): Row => { const [first, ...rest] = all(r, 'td'), a = first?.querySelector('a'); return { title: txt(a ?? first), url: rel(attr(a, 'href'), path), state: txt(first?.querySelector('small')), cells: rest.map(txt) } }) : []
  const sheets = num(attr(box?.querySelector('reglamento-fichas'), ':reglamento-id'))
  return { kind: 'system', title: heading(d), image: attr(root.querySelector('imagen-libro'), 'imagen'), html: text ? tidy(text) : '', rows, sheets, pager: pager(root, path),
    tabs: all(root, '.reglamento-detalle__solapas a').map((a) => ({ t: txt(a), u: rel(attr(a, 'href'), path), on: a.matches('.active') })), head: table ? all(table, 'th').map(txt) : [], extra: box && !table && !sheets ? tidy(box) : '' }
}
function event(d: Document): Page | null {
  const cols = all(d, '.container.section .col-md-6'), part = (c: Element): Part => { const [t, w] = all(c, '.card-header span'), b = c.querySelector('.card-body'); return { title: txt(t), date: txt(w), html: b ? tidy(b) : '' } }
  const main = cols[0]?.querySelector('.card')
  if (!main) return null
  const p = part(main)
  return { kind: 'event', title: heading(d), date: p.title, html: p.html, news: cols.slice(1).flatMap((c) => all(c, '.card')).map(part) }
}
function contact(d: Document): Page | null {
  const form = all(d, 'form').find((f) => ['email', 'asunto', 'texto', 'antispam'].every((k) => f.querySelector(`[name="${k}"]`)))
  if (!form?.parentElement) return null
  const box = form.parentElement, question = txt(form.querySelector('[name="antispam"]')?.parentElement?.querySelector('label'))
  box.querySelector('h1')?.remove()
  return { kind: 'contact', title: 'Contacto', question, html: tidy(box) }
}
/** Lo que haya, sin menús ni pie. Sirve para páginas sin extractor y para cuando la web cambie. */
function raw(d: Document): Page {
  const title = heading(d) || txt(d.querySelector('title'))
  all(d, 'header.navbar-container, .overlay-menu, footer, .footer, .modal, switcher, keyboard-hint, dados, foro, foro-autonomo').forEach((e) => e.remove())
  const root = d.querySelector('main') ?? d.querySelector('.container.section') ?? d.querySelector('#app') ?? d.body
  root.querySelector('h1')?.remove()
  return { kind: 'raw', title, html: tidy(root) }
}

const BY: [RegExp, (d: Document, path: string) => Page | null][] = [
  [/^\/reglamentos\/detalle\/\d+/, system], [/^\/reglamentos\/online/, manuals], [/^\/reglamentos/, systems], [/^\/eventos\/\d+/, event], [/^\/contacto/, contact], [/^\/\w+\/\d+/, article], [/^\/\w+\/?(\?|$)/, content],
]
export function parse(html: string, path: string): Page {
  try { const p = BY.find(([re]) => re.test(path))?.[1](doc(html), path); if (p) return p } catch { /* la página ha cambiado: se enseña tal cual */ }
  return raw(doc(html))
}

// ---------- partidas ----------
export interface Ask { id: number; to: string[]; options: { type: string; label: string; subject: string; html: string; pending: boolean; reason: string }[] }
export interface Leave { can: boolean; keeps: boolean; warns: boolean; max: number; marked: boolean; others: { id: number; username: string }[] }
export interface GamePage { id: number; title: string; state: string; image: string; facts: { title: string; rows: [string, string][] }[]; texts: Part[]; ask: Ask | null; leave: Leave | null; debate: number }
const data = (e: Element | null) => { try { return JSON.parse(attr(e, ':datos')) } catch { return null } }
export function gamePage(html: string): GamePage {
  const d = doc(html), root = d.querySelector('.partida-detalle'), a = data(d.querySelector('pedir-partida')), l = data(d.querySelector('abandonar-partida'))
  if (!root) throw new Error('No se ha podido leer la ficha de esta partida.')
  return {
    id: num(/\/partidas\/jugar\/(\d+)/.exec(attr(root.querySelector('.partida-detalle__accion'), 'href'))?.[1]), title: txt(root.querySelector('h1')), state: txt(root.querySelector('.partida-detalle__estado')), image: attr(root.querySelector('imagen-libro'), 'imagen'),
    facts: all(root, '.partida-detalle__panel').map((s) => ({ title: txt(s.querySelector('h2')), rows: all(s, 'dl div').map((r): [string, string] => [txt(r.querySelector('dt')), txt(r.querySelector('dd'))]).filter(([, v]) => v && v !== '—') })),
    texts: all(root, '.partida-detalle__texto').map((s) => { const h = s.querySelector('h2'), title = txt(h); h?.remove(); return { title, date: '', html: tidy(s) } }).filter((t) => t.html),
    ask: a ? { id: a.partida_id, to: (a.destinatarios ?? []).map((x: any) => x.username), options: (a.botones ?? []).map((b: any) => ({ type: b.tipo, label: b.etiqueta, subject: b.asunto, html: b.texto, pending: !!b.pendiente, reason: b.motivo ?? '' })) } : null,
    leave: l ? { can: !!l.abandonar, keeps: !!l.conserva, warns: !!l.avisa, max: l.largo_motivo ?? 2000, marked: !!l.marcado, others: l.marcados ?? [] } : null,
    debate: num(attr(root.querySelector('foro-autonomo'), ':partida-id')),
  }
}

// ---------- usuarios ----------
export interface UserPage { name: string; avatar: string; level: string; badge: string; points: string; card: boolean; notes: string; mine: boolean; has: string[] }
export function userPage(html: string): UserPage {
  const d = doc(html), root = d.querySelector('.perfil-publico'), notes = d.querySelector('.perfil-publico__notas')
  if (!root) throw new Error('No se ha podido leer este perfil.')
  return {
    name: txt(root.querySelector('#perfil-nombre')), avatar: attr(root.querySelector('.perfil-publico__avatar'), 'src'), level: txt(root.querySelector('.perfil-publico__nivel strong')), badge: attr(root.querySelector('.perfil-publico__nivel img'), 'src'), points: txt(root.querySelector('.perfil-publico__nivel span')),
    card: !!root.querySelector('.perfil-publico__carne'), notes: notes ? tidy(notes) : '', mine: all(root, '.section-acciones a').some((a) => attr(a, 'href').startsWith('/usuarios/perfil')),
    has: [...all(root, 'coleccion-perfil').map((e) => attr(e, 'tipo')), ...(root.querySelector('opiniones-perfil') ? ['opiniones'] : [])],
  }
}
