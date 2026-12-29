import { portraitKey, type Pixels, type Portrait } from '../../core/portraits'
import type { Entry } from '../../core/wiki'
import { shell } from './api'
import { abs, ORIGIN } from './sanitize'

const samples = new Map<string, Promise<Uint8ClampedArray | undefined>>()
async function sample(url: string) {
  const img = await shell('image', url)
  if (!img || !/^image\/(png|jpeg|webp|gif)$/.test(img.type)) return
  const side = 12
  const bitmap = await createImageBitmap(new Blob([img.data], { type: img.type }), { resizeWidth: side, resizeHeight: side, resizeQuality: 'high' })
  try {
    const canvas = new OffscreenCanvas(side, side).getContext('2d')!
    canvas.drawImage(bitmap, 0, 0)
    return canvas.getImageData(0, 0, side, side).data
  } finally { bitmap.close() }
}

/** Solo se comparan ilustraciones del sitio cuando faltan tanto el ID como una URL conocida. */
export async function thumbnails(entries: Entry[], faces: Portrait[], stale: () => boolean) {
  const people = entries.filter(e => (e.kind === 'pj' || e.kind === 'pnj') &&
    (e.char || !e.id.startsWith('auto-')) && portraitKey(e.image))
  const known = new Set(people.map(e => portraitKey(e.image)))
  const uncertain = faces.filter(f => !f.char && !known.has(portraitKey(f.image)))
  const result: Pixels = new Map()
  if (!uncertain.length || !people.length) return result
  const pending = new Map<string, string>()
  for (const item of [...uncertain.slice(0, 16), ...people.slice(0, 64)]) {
    const url = abs(item.image)
    if (url && new URL(url).origin === ORIGIN) pending.set(portraitKey(item.image), url)
  }
  for (const [k, url] of pending) {
    if (stale()) break
    if (!samples.has(k)) {
      if (samples.size >= 300) samples.delete(samples.keys().next().value!)
      samples.set(k, sample(url).catch(() => undefined))
    }
    const pixels = await samples.get(k)
    if (pixels) result.set(k, pixels)
  }
  return result
}
