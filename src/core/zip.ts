/** Zip mínimo, lo justo para un EPUB. Sin dependencias: comprime con lo que ya traen el navegador y Node. */
export interface ZipFile { name: string; data: Uint8Array | string; /** Sin comprimir: lo exige el primer archivo de un EPUB, y a las imágenes no les sirve. */ store?: boolean }

const TABLE = Uint32Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n >>> 0 })
export const crc32 = (b: Uint8Array) => { let c = ~0; for (const x of b) c = TABLE[(c ^ x) & 255] ^ (c >>> 8); return ~c >>> 0 }
const deflate = async (b: Uint8Array) => new Uint8Array(await new Response(new Blob([b as BlobPart]).stream().pipeThrough(new CompressionStream('deflate-raw'))).arrayBuffer())

export async function zip(files: ZipFile[]): Promise<Uint8Array> {
  const parts: Uint8Array[] = [], dir: Uint8Array[] = []
  let at = 0
  // Fecha fija: el mismo libro da siempre el mismo archivo. 1-1-2024.
  const DATE = ((2024 - 1980) << 9) | (1 << 5) | 1
  for (const f of files) {
    const raw = typeof f.data === 'string' ? new TextEncoder().encode(f.data) : f.data, name = new TextEncoder().encode(f.name), packed = f.store ? raw : await deflate(raw), crc = crc32(raw)
    const common = (v: DataView, i: number) => { v.setUint16(i, 20, true); v.setUint16(i + 2, 0x800, true); v.setUint16(i + 4, f.store ? 0 : 8, true); v.setUint16(i + 8, DATE, true); v.setUint32(i + 10, crc, true); v.setUint32(i + 14, packed.length, true); v.setUint32(i + 18, raw.length, true); v.setUint16(i + 22, name.length, true) }
    const l = new DataView(new ArrayBuffer(30)), c = new DataView(new ArrayBuffer(46))
    l.setUint32(0, 0x04034b50, true); common(l, 4)
    c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); common(c, 6); c.setUint32(42, at, true)
    const local = new Uint8Array(l.buffer)
    parts.push(local, name, packed); dir.push(new Uint8Array(c.buffer), name)
    at += local.length + name.length + packed.length
  }
  const size = dir.reduce((a, x) => a + x.length, 0), end = new DataView(new ArrayBuffer(22))
  end.setUint32(0, 0x06054b50, true); end.setUint16(8, files.length, true); end.setUint16(10, files.length, true); end.setUint32(12, size, true); end.setUint32(16, at, true)
  const out = new Uint8Array(at + size + 22); let i = 0
  for (const x of [...parts, ...dir, new Uint8Array(end.buffer)]) { out.set(x, i); i += x.length }
  return out
}
