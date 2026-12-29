import { secretRoll, veiled } from '../../core/rolls'
import type { Msg } from '../../core/types'
import { zip, type ZipFile } from '../../core/zip'
import { abs, clean } from './sanitize'

/** De escenas guardadas a un libro: EPUB para leer en cualquier sitio, o una página lista para imprimir en PDF. */
export interface BookScene { title: string; chapter: string; date: string; intro: string; msgs: Msg[] }
export interface BookOptions { faces: boolean; images: boolean; rolls: boolean; notes: boolean; dates: boolean; secret: boolean }
export interface BookMeta { title: string; cover: string; id: number }
type Fetch = (url: string) => Promise<{ type: string; data: Uint8Array } | null>

const x = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!)
export const CSS = `body { font-family: Georgia, 'Literata', serif; line-height: 1.55; margin: 0 }
h1, h2, h3 { line-height: 1.2; text-align: left } h1 { font-size: 1.7em; margin: 0 0 .2em } .act { font-size: .95em; color: #666; margin: 0 0 .3em } .when { color: #666; font-style: italic; margin: 0 0 1.4em } .intro { color: #444; font-style: italic; margin: 0 0 1.6em }
.m { margin: 0 0 1.6em } .w { display: flex; align-items: center; gap: .7em; margin: 0 0 .45em; break-after: avoid; page-break-after: avoid } .w img { width: 2.9em; height: 3.3em; object-fit: cover; border-radius: .4em } .w strong { font-size: 1.05em } .w span { color: #777; font-size: .85em }
.t p { margin: 0 0 .7em; orphans: 2; widows: 2 } .t img { max-width: 100%; height: auto } .t blockquote { margin: .8em 0; padding: .6em 1em; border: 1px solid #ccc; border-radius: .4em } .t table { border-collapse: collapse } .t td, .t th { border: 1px solid #ccc; padding: .2em .5em }
.r, .n { font-size: .88em; color: #444; background: #f3f0f6; border-radius: .4em; padding: .4em .8em; margin: .5em 0 } .r b { font-size: 1.15em; margin-right: .5em } .n p { margin: 0 } .cover { text-align: center } .cover img { max-width: 100%; max-height: 100% }`

/** XHTML válido a partir del HTML de un mensaje: ya limpio, sin reproductores y con los espóileres abiertos, que en papel no se pueden pulsar. */
function prose(html: string, images: boolean, urls: Set<string>): string {
  const d = new DOMParser().parseFromString(clean(html), 'text/html')
  d.querySelectorAll('iframe, video, audio, script').forEach((n) => { const s = n.getAttribute('src'); n.replaceWith(s ? Object.assign(d.createElement('p'), { textContent: s }) : '') })
  d.querySelectorAll('details').forEach((n) => { const b = d.createElement('blockquote'), t = n.querySelector('summary'); if (t) { const s = d.createElement('strong'); s.textContent = t.textContent; t.replaceWith(s) } b.append(...n.childNodes); n.replaceWith(b) })
  d.querySelectorAll('img').forEach((n) => { const s = abs(n.getAttribute('src')); if (!images || !s) return n.remove(); urls.add(s); for (const a of [...n.attributes]) n.removeAttribute(a.name); n.setAttribute('src', s); n.setAttribute('alt', '') })
  d.querySelectorAll('*').forEach((n) => { for (const a of [...n.attributes]) if (!/^(src|alt|href|colspan|rowspan|class)$/.test(a.name) && !(a.name === 'style' && /text-align/.test(a.value))) n.removeAttribute(a.name) })
  return [...d.body.childNodes].map((n) => new XMLSerializer().serializeToString(n)).join('').replace(/ xmlns="http:\/\/www\.w3\.org\/1999\/xhtml"/g, '')
}
const day = new Intl.DateTimeFormat('es', { dateStyle: 'long' })
function scene(s: BookScene, o: BookOptions, urls: Set<string>) {
  const msgs = s.msgs.filter((m) => o.secret || !m.gm_only).map((m) => {
    const face = o.faces && m.emisor.url ? abs(m.emisor.url) : ''
    if (face) urls.add(face)
    const rolls = o.rolls ? (m.tiradas ?? []).filter((t: any) => t.fila && !veiled(t) && (o.secret || !secretRoll(t))).map((t: any) => t.fila).map((r: any) => `<p class="r"><b>${x(String(r.resumen?.total ?? '?'))}</b>${x(`${r.motivo || 'Tirada'}${r.nombre ? `, ${r.nombre}` : ''}`)}</p>`).join('') : ''
    return `<div class="m"><div class="w">${face ? `<img src="${x(face)}" alt="" />` : ''}<strong>${x(m.emisor.nombre)}</strong>${o.dates ? `<span>${day.format(m.fecha * 1000)}</span>` : ''}</div><div class="t">${prose(m.texto, o.images, urls)}</div>${rolls}${o.notes && m.notas ? `<div class="n">${prose(m.notas, o.images, urls)}</div>` : ''}</div>`
  })
  return `<section>${s.chapter ? `<p class="act">${x(s.chapter)}</p>` : ''}<h1>${x(s.title)}</h1>${s.date ? `<p class="when">${x(s.date)}</p>` : ''}${s.intro ? `<div class="intro">${prose(s.intro, o.images, urls)}</div>` : ''}${msgs.join('\n') || '<p>Sin mensajes.</p>'}</section>`
}

export function toPrint(meta: BookMeta, scenes: BookScene[], o: BookOptions, page: string): string {
  const urls = new Set<string>(), body = scenes.map((s) => scene(s, o, urls)).join('\n')
  return `<!DOCTYPE html><html lang="es"><head><meta charset="utf-8" /><title>${x(meta.title)}</title><style>@page { size: ${page}; margin: 18mm 16mm 20mm } ${CSS} body { font-size: ${page === 'A5' ? '10pt' : '11.5pt'}; hyphens: auto } section { break-before: page } .front { height: 88vh; display: flex; flex-direction: column; justify-content: center; align-items: center; text-align: center; gap: 1.5em } .front img { max-width: 70%; max-height: 60vh; border-radius: 6px } .front h1 { font-size: 2.4em; text-align: center } .front p { color: #666 }</style></head><body><div class="front">${meta.cover ? `<img src="${x(abs(meta.cover))}" alt="" />` : ''}<h1>${x(meta.title)}</h1><p>Una partida de Comunidad Umbría</p></div>${body}</body></html>`
}

export async function toEpub(meta: BookMeta, scenes: BookScene[], o: BookOptions, get: Fetch, step: (t: string) => void): Promise<Uint8Array> {
  const urls = new Set<string>(), bodies = scenes.map((s) => scene(s, o, urls)), files: ZipFile[] = [], names = new Map<string, { file: string; type: string }>()
  const cover = meta.cover ? abs(meta.cover) : ''
  if (cover) urls.add(cover)
  // De tres en tres: son archivos de la web y no hay prisa.
  const l = [...urls]; let n = 0
  await Promise.all([0, 1, 2].map(async () => { for (let u; (u = l.shift()); ) { const r = await get(u).catch(() => null), ext = r && { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/gif': 'gif', 'image/webp': 'webp', 'image/svg+xml': 'svg' }[r.type]; step(`Imágenes: ${++n} de ${urls.size}`); if (!r || !ext) continue; const file = `i/${names.size + 1}.${ext}`; names.set(u, { file, type: r.type }); files.push({ name: `OEBPS/${file}`, data: r.data, store: true }) } }))
  const local = (h: string) => h.replace(/<img src="([^"]*)" alt=""\s*\/>/g, (_, u) => { const f = names.get(u.replace(/&amp;/g, '&')); return f ? `<img src="${f.file}" alt="" />` : '' })
  const page = (title: string, body: string) => `<?xml version="1.0" encoding="utf-8"?>\n<!DOCTYPE html>\n<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" lang="es" xml:lang="es"><head><title>${x(title)}</title><link rel="stylesheet" type="text/css" href="s.css" /></head><body>${body}</body></html>`
  const pages = scenes.map((s, i) => ({ id: `c${i + 1}`, title: s.title, chapter: s.chapter, file: `c${i + 1}.xhtml` })), art = names.get(cover)
  // El índice agrupa las escenas seguidas del mismo capítulo.
  let nav = '', open = ''
  for (const p of pages) { if (p.chapter !== open) { if (open) nav += '</ol></li>'; if (p.chapter) nav += `<li><span>${x(p.chapter)}</span><ol>`; open = p.chapter } nav += `<li><a href="${p.file}">${x(p.title)}</a></li>` }
  if (open) nav += '</ol></li>'
  const uid = `urn:umbria:partida:${meta.id}`, opf = `<?xml version="1.0" encoding="utf-8"?>
<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="id" xml:lang="es"><metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:identifier id="id">${uid}</dc:identifier><dc:title>${x(meta.title)}</dc:title><dc:language>es</dc:language><dc:source>https://www.comunidadumbria.com/partidas/${meta.id}</dc:source><meta property="dcterms:modified">${new Date().toISOString().slice(0, 19)}Z</meta>${art ? '<meta name="cover" content="cover-image" />' : ''}</metadata>
<manifest><item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav" /><item id="css" href="s.css" media-type="text/css" /><item id="front" href="front.xhtml" media-type="application/xhtml+xml" />${pages.map((p) => `<item id="${p.id}" href="${p.file}" media-type="application/xhtml+xml" />`).join('')}${[...names.values()].map((f, i) => `<item id="${f === art ? 'cover-image' : `im${i}`}" href="${f.file}" media-type="${f.type}"${f === art ? ' properties="cover-image"' : ''} />`).join('')}</manifest>
<spine><itemref idref="front" />${pages.map((p) => `<itemref idref="${p.id}" />`).join('')}</spine></package>`
  return zip([
    { name: 'mimetype', data: 'application/epub+zip', store: true },
    { name: 'META-INF/container.xml', data: '<?xml version="1.0"?><container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml" /></rootfiles></container>' },
    { name: 'OEBPS/content.opf', data: opf }, { name: 'OEBPS/s.css', data: CSS },
    { name: 'OEBPS/nav.xhtml', data: page('Índice', `<nav epub:type="toc"><h1>Índice</h1><ol>${nav}</ol></nav>`) },
    { name: 'OEBPS/front.xhtml', data: page(meta.title, `<div class="cover">${art ? `<img src="${art.file}" alt="" />` : ''}<h1 style="text-align: center">${x(meta.title)}</h1></div>`) },
    ...pages.map((p, i) => ({ name: `OEBPS/${p.file}`, data: page(p.title, local(bodies[i])) })), ...files,
  ])
}
