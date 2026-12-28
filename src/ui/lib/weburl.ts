import type { Tab } from './store'

/** La página de la web que corresponde a una pestaña, para abrirla en el navegador de siempre. */
export function webUrl(t?: Tab): string {
  const g = t?.game, r = t?.ref
  const path = ({
    scene: `/partidas/escena/${t?.scene}/`, game: `/partidas/jugar/${g}`, inbox: '/mensajeria/', forum: '/foro/', topic: `/foro/tema/${t?.topic}`, finder: '/partidas',
    chat: g ? `/chats/partida/${g}` : '/chats/general', search: '/partidas/buscar-texto', account: `/usuarios/${t?.q && /^(panel|perfil|novedades|carne-umbriano)$/.test(t.q) ? t.q : 'panel'}`, settings: '/usuarios/panel',
    config: `/partidas/configurar-partida/${g}`, sheets: t?.q === 'library' ? '/personajes/biblioteca/listado' : '/personajes/listado-fichas', combat: t?.scene ? `/partidas/escena/${t.scene}/` : g ? `/partidas/jugar/${g}` : '/partidas', decks: g ? `/partidas/jugar/${g}` : '/mazos/', annex: `/partidas/jugar/${g}`,
    board: `/tableros3/mostrar/${r}`, autorol: String(r ?? '/autorol'), autoplay: `/autorol/jugar/${r}`, autoedit: `/autorol/editor/${r}`, read: String(r ?? '/noticias'), user: String(r ?? '/usuarios/'), gameinfo: `/partidas/${r}`,
  } as Record<string, string>)[t?.kind ?? ''] ?? '/'
  return t?.kind === 'web' && t.url ? t.url : new URL(path, 'https://www.comunidadumbria.com').href
}
