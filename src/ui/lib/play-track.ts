import { api } from './api'
import { build } from './media'

/** Pistas de música citadas en un mensaje (`<span class="umbria-pista" data-pista="7">`): al pulsarlas aparece su reproductor. */
export async function playMark(el: HTMLElement) {
  const id = Number(el.dataset.pista), next = el.nextElementSibling as HTMLElement | null
  if (!Number.isInteger(id) || id <= 0) return
  if (next?.dataset.player === String(id)) return next.remove()
  const { pista } = (await api.cached(`/musica/api/pista/${id}`, 3_600_000)).data
  const yt = pista?.tipo === 'youtube' && /^[\w-]{11}$/.test(pista.youtube_id ?? '')
  const p = build(yt ? 'embed' : 'audio', yt ? `https://www.youtube-nocookie.com/embed/${pista.youtube_id}?autoplay=1` : `app://umbria/_audio/${id}`)
  p.dataset.player = String(id)
  if (!yt) (p as HTMLAudioElement).autoplay = true
  // El mensaje se ha podido volver a dibujar mientras llegaba la respuesta.
  if (el.isConnected) el.after(p)
}
