import DOMPurify from 'dompurify'

/**
 * El texto de los mensajes es HTML escrito por otras personas: nunca se da por seguro.
 * Todo lo que venga de fuera pasa por aquí antes de llegar al DOM.
 */
const VIDEO = /^https:\/\/(www\.youtube(-nocookie)?\.com\/embed|player\.vimeo\.com\/video)\//
export const ORIGIN = 'https://www.comunidadumbria.com'
// La web sirve el avatar por defecto con «/static/user/static/…», que no existe; la imagen está en «/static/…».
export const abs = (u?: string | null) => { try { return u ? new URL(u.replace('/static/user/static/', '/static/'), ORIGIN).href : '' } catch { return '' } }

DOMPurify.addHook('afterSanitizeAttributes', (n) => {
  if (n.tagName === 'IMG') { n.setAttribute('src', abs(n.getAttribute('src'))); n.setAttribute('loading', 'lazy'); n.removeAttribute('srcset') }
  if (n.tagName === 'A' && n.getAttribute('href')) n.setAttribute('href', abs(n.getAttribute('href')))
  if (n.tagName === 'IFRAME') {
    const src = n.getAttribute('src') ?? ''
    if (VIDEO.test(src.replace(/^\/\//, 'https://'))) { n.setAttribute('src', src.replace(/^\/\//, 'https://')); n.setAttribute('sandbox', 'allow-scripts allow-same-origin allow-presentation') } else n.remove()
  }
  // Un mensaje no puede salirse de su caja y tapar la aplicación.
  const st = (n as HTMLElement).style
  if (st?.length) for (const p of ['position', 'z-index', 'inset', 'top', 'left', 'right', 'bottom']) st.removeProperty(p)
})
const OPTS = {
  ADD_TAGS: ['iframe'], ADD_ATTR: ['allowfullscreen', 'target'], ALLOW_DATA_ATTR: true,
  FORBID_TAGS: ['form', 'input', 'button', 'textarea', 'select', 'style', 'meta', 'link', 'base'], FORBID_ATTR: ['id', 'name', 'srcset'],
}
export const clean = (html: string) => DOMPurify.sanitize(html ?? '', OPTS)
/** Al editar no se tocan las rutas ni se pierden comentarios propios: solo se quita lo ejecutable. */
export const text = (html: string) => { const d = new DOMParser().parseFromString(html ?? '', 'text/html'); return (d.body.textContent ?? '').replace(/\s+/g, ' ').trim() }
