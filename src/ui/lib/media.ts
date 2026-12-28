import { clean } from './sanitize'

export interface MediaPrefs { images: boolean; embeds: boolean }
const IMG = /\.(png|jpe?g|gif|webp|avif)$/i, VID = /\.(mp4|webm|ogv)$/i, AUD = /\.(mp3|ogg|oga|wav|m4a|flac)$/i
const parse = (s: string) => { try { const u = new URL(s); return u.protocol === 'https:' ? u : null } catch { return null } }

export type Media = { kind: 'image' | 'video' | 'audio'; src: string } | { kind: 'embed'; src: string; name: string; thumb?: string; h?: number }
/** Reconoce qué se puede enseñar a partir de una dirección. */
export function media(url: string): Media | null {
  const u = parse(url)
  if (!u) return null
  const host = u.hostname.replace(/^(www|m)\./, ''), p = u.pathname
  if (IMG.test(p)) return { kind: 'image', src: u.href }
  if (VID.test(p)) return { kind: 'video', src: u.href }
  if (AUD.test(p)) return { kind: 'audio', src: u.href }
  const yt = host === 'youtu.be' ? p.slice(1) : host === 'youtube.com' || host === 'youtube-nocookie.com' ? u.searchParams.get('v') ?? /^\/(?:embed|shorts|live)\/([\w-]+)/.exec(p)?.[1] : null
  if (yt && /^[\w-]{11}$/.test(yt)) {
    const t = /^(?:(\d+)m)?(\d+)s?$/.exec(u.searchParams.get('t') ?? u.searchParams.get('start') ?? ''), s = t ? Number(t[1] ?? 0) * 60 + Number(t[2]) : 0
    return { kind: 'embed', name: 'YouTube', src: `https://www.youtube-nocookie.com/embed/${yt}?autoplay=1${s ? `&start=${s}` : ''}`, thumb: `https://i.ytimg.com/vi/${yt}/hqdefault.jpg` }
  }
  let m
  if (host === 'vimeo.com' && (m = /^\/(\d+)/.exec(p))) return { kind: 'embed', name: 'Vimeo', src: `https://player.vimeo.com/video/${m[1]}?autoplay=1` }
  if (host === 'open.spotify.com' && (m = /^\/(?:intl-\w+\/)?(track|album|playlist|episode|show)\/(\w+)/.exec(p))) return { kind: 'embed', name: 'Spotify', src: `https://open.spotify.com/embed/${m[1]}/${m[2]}`, h: m[1] === 'track' ? 152 : 352 }
  if (host === 'soundcloud.com' && /^\/[^/]+\/[^/]+/.test(p)) return { kind: 'embed', name: 'SoundCloud', src: `https://w.soundcloud.com/player/?url=${encodeURIComponent(u.origin + p)}`, h: 166 }
  return null
}

const own = (src: string) => /(^|\.)comunidadumbria\.com$/.test(parse(src)?.hostname ?? '')
function hold(label: string, src: string, kind: string, thumb = '', h = 0) {
  const b = document.createElement('button')
  b.type = 'button'; b.className = `hold${thumb ? ' big' : ''}`; b.dataset.load = kind; b.dataset.src = src
  if (h) b.dataset.h = String(h)
  if (thumb) { const i = document.createElement('img'); i.src = thumb; i.alt = ''; i.loading = 'lazy'; b.append(i) }
  b.append(Object.assign(document.createElement('span'), { textContent: label }))
  return b
}
export function build(kind: string, src: string, h = 0): HTMLElement {
  if (kind === 'image') return Object.assign(document.createElement('img'), { src, loading: 'lazy', alt: '' })
  if (kind === 'video' || kind === 'audio') return Object.assign(document.createElement(kind), { src, controls: true, preload: 'metadata' })
  const f = Object.assign(document.createElement('iframe'), { src, allowFullscreen: true, allow: 'autoplay; encrypted-media; fullscreen' })
  f.setAttribute('sandbox', 'allow-scripts allow-same-origin allow-presentation allow-popups')
  if (h) { f.style.height = `${h}px`; f.style.aspectRatio = 'auto' }
  return f
}
function show(m: Media, o: MediaPrefs): HTMLElement {
  // Los reproductores ajenos solo se cargan al pulsar: pesan mucho y rastrean a quien los abre.
  if (m.kind === 'embed') return hold(`Reproducir en ${m.name}`, m.src, 'embed', o.images ? m.thumb : '', m.h)
  return o.images || own(m.src) ? build(m.kind, m.src) : hold({ image: 'Mostrar imagen', video: 'Mostrar vídeo', audio: 'Mostrar audio' }[m.kind], m.src, m.kind)
}

/** HTML limpio con las direcciones de imágenes, vídeos y música convertidas en algo que se ve. */
export function render(html: string, o: MediaPrefs): string {
  const box = document.createElement('template')
  box.innerHTML = clean(html)
  const root = box.content
  if (!o.images) root.querySelectorAll('img').forEach((i) => { if (!own(i.src)) i.replaceWith(hold('Mostrar imagen', i.src, 'image')) })
  root.querySelectorAll('iframe').forEach((f) => { const m = media(f.src); if (m) f.replaceWith(show(m, o)) })
  // Enlaces cuyo texto es la propia dirección: el enlace se conserva si el autor le puso otro texto.
  root.querySelectorAll('a[href]').forEach((a) => {
    const href = (a as HTMLAnchorElement).href, m = media(href), t = a.textContent!.trim()
    if (m && !a.querySelector('img') && (t === href || /^https?:\/\//.test(t)) && (m.kind !== 'embed' || o.embeds)) a.replaceWith(show(m, o))
  })
  // Direcciones sueltas en el texto.
  const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT), nodes: Text[] = []
  while (walk.nextNode()) { const n = walk.currentNode as Text; if (/https?:\/\//.test(n.data) && !n.parentElement?.closest('a, button, code, pre')) nodes.push(n) }
  for (const n of nodes) {
    const parts = n.data.split(/(https?:\/\/[^\s<>"«»]+[^\s<>"«».,;:!?)\]])/), out = document.createDocumentFragment()
    parts.forEach((s, i) => {
      if (i % 2 === 0) return out.append(s)
      const m = media(s)
      if (m && (m.kind !== 'embed' || o.embeds)) out.append(show(m, o))
      else out.append(Object.assign(document.createElement('a'), { href: s, textContent: s.length > 70 ? `${s.slice(0, 67)}…` : s }))
    })
    n.replaceWith(out)
  }
  return box.innerHTML
}
