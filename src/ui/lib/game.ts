/** Lógica de configuración, personajes y fichas, separada de la interfaz para poder probarla. */
import { fold } from './util'

// ---------- Archivos ----------
export const readFile = async (f: File) => [{ name: f.name, type: f.type }, new Uint8Array(await f.arrayBuffer())] as const
export const slug = (s: string) => fold(s).replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')
export function download(name: string, data: unknown) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([typeof data === 'string' ? data : JSON.stringify(data, null, 2)], { type: 'application/json' }))
  a.download = `${slug(name) || 'umbria'}.json`
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 2000)
}

// ---------- Formulario de la partida ----------
export type Pair = [string, string]
export interface Control { name: string; type: string; value: string; checked: boolean; values?: string[] }
/** Lo mismo que enviaría el navegador, salvo los archivos y el testigo de seguridad, que pone la aplicación. */
export function toPairs(list: Control[]): Pair[] {
  return list.flatMap((c): Pair[] => {
    if (!c.name || c.name === 'csrfmiddlewaretoken' || ['file', 'submit', 'button', 'reset', 'image'].includes(c.type)) return []
    if (['checkbox', 'radio'].includes(c.type)) return c.checked ? [[c.name, c.value || 'on']] : []
    return c.values ? c.values.map((v): Pair => [c.name, v]) : [[c.name, c.value]]
  })
}
export const controls = (form: HTMLFormElement): Control[] => [...form.elements].map((e: any) => ({
  name: e.name ?? '', type: e.type ?? '', value: e.value ?? '', checked: !!e.checked, ...(e.multiple && e.options ? { values: [...e.selectedOptions].map((o: any) => o.value) } : {}),
}))
/** Cambia solo lo que se ha tocado sobre los datos que tiene ahora el servidor. `false` desmarca una casilla. */
export function mergePairs(base: Pair[], change: Record<string, string | boolean | string[]>): Pair[] {
  const out = base.filter(([k]) => !(k in change))
  for (const [k, v] of Object.entries(change)) {
    if (Array.isArray(v)) v.forEach((x) => out.push([k, x]))
    else if (v !== false) out.push([k, v === true ? 'on' : v])
  }
  return out
}
export const page = (html: string) => new DOMParser().parseFromString(html, 'text/html')
/** Datos que la web pasa a sus componentes como atributos `:nombre='{…}'`. */
export function prop<T>(doc: Document, tag: string, name: string, fallback: T): T {
  try { return JSON.parse(doc.querySelector(tag)?.getAttribute(`:${name}`) ?? '') } catch { return fallback }
}
export const formErrors = (doc: Document) => [...doc.querySelectorAll('.errorlist li, .alert-danger, .invalid-feedback, .game-setup__error')].map((e) => (e.textContent ?? '').replace(/\s+/g, ' ').trim()).filter(Boolean)

// ---------- Valores de una ficha ----------
const YES = ['1', 't', 'true', 'sí', 'si', 'y', 'yes', 'on', 'verdadero']
export const isYes = (v: unknown) => YES.includes(String(v ?? '').trim().toLowerCase())
export const plain = (v: unknown) => String(v ?? '').replace(/<[^>]*>/g, ' ').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim()
export const showValue = (c: any, v: unknown) => (c?.tipo === 'B' ? (isYes(v) ? 'Sí' : 'No') : plain(v))
export const isEmpty = (c: any, v: unknown) => (c.tipo === 'B' ? !isYes(v) : !plain(v) && !/<(img|iframe|hr)/i.test(String(v ?? '')))
/** «1d20+10[]» lleva corchetes para etiquetas; vacíos no dicen nada. */
/** La web coloca los campos en filas de 12 columnas. En un panel estrecho se reparten de nuevo, sin romper las filas que ya caben. Con `fill`, las que se quedan cortas ocupan todo el ancho. */
export function narrowSpans(fields: any[], fill = false): number[] {
  const out: number[] = []
  let row: number[] = [], sum = 0
  const flush = () => { out.push(...row.map((n) => (row.length <= 3 ? (fill && sum < 12 ? 12 / row.length : n) : row.length === 4 ? 6 : 4))); row = []; sum = 0 }
  for (const c of fields) {
    const n = Math.min(12, Math.max(1, Number(c.columnas) || 6))
    if (sum + n > 12) flush()
    row.push(n); sum += n
  }
  flush()
  return out
}
export const formulaOf = (t: unknown) => String(t ?? '').replace(/\[\]/g, '').trim()
export const isNumber = (c: any) => ['N', 'F', 'I', 'X', 'P'].includes(c.tipo)
/** Máximo de un campo dentro de un objeto de una lista: puede depender de otro campo del mismo objeto. */
export function itemMax(group: any, item: any, c: any): number | null {
  const m = /^\s*\{\{\s*([\w-]+)\s*\}\}\s*$/.exec(c.valorMaximo ?? ''), own = m && group.campos.find((x: any) => x.campo === m[1] && x.tipo !== '=')
  const v = Number(own ? item.valores?.[own.campo] : item.maximos?.[c.campo] ?? c.valorMaximo)
  return v > 0 && Number.isFinite(v) ? v : null
}
export type ItemOrder = 'personalizado' | 'alfabetico' | 'anadido'
export function sortItems(items: any[], mode: ItemOrder, first?: any): any[] {
  if (mode === 'anadido') return [...items].sort((a, b) => a.id - b.id)
  if (mode === 'alfabetico' && first) return [...items].sort((a, b) => showValue(first, a.valores[first.campo]).localeCompare(showValue(first, b.valores[first.campo]), 'es', { numeric: true, sensitivity: 'base' }))
  return items
}
/** Mismo formato que exporta la web, para que se pueda importar en los dos sitios. */
export function exportItems(group: any, items: any[]) {
  const campos = group.campos.map((c: any) => ({ variable: c.campo, etiqueta: c.etiqueta }))
  return { formato: 'natilla-lista', version: 1, grupo: { titulo: group.titulo, codigo: group.codigo || '', tipo: group.tipo }, campos, elementos: items.map((x) => Object.fromEntries(campos.map((c: any) => [c.variable, x.valores[c.variable] ?? null]))) }
}

// ---------- Editor de modelos ----------
export const FIELD_TYPES: [string, string][] = [['N', 'Número entero'], ['F', 'Número decimal'], ['C', 'Texto corto'], ['T', 'Texto largo'], ['S', 'Lista de opciones'], ['B', 'Sí o no'], ['X', 'Contador'], ['P', 'Barra de progreso'], ['D', 'Dado'], ['=', 'Fórmula']]
export const GROUP_TYPES: [string, string][] = [['C', 'Campos'], ['L', 'Lista en filas'], ['F', 'Lista en tarjetas']]
export const VARIABLE = /^[a-z0-9]+(?:[-_][a-z0-9]+)*$/i
export const variable = (label: string) => fold(label).replace(/[^a-z0-9-_]/g, '-').replace(/-+/g, '-').replace(/^-+|-+$/g, '')
export function freeVariable(label: string, used: string[]) {
  const base = variable(label) || 'campo', has = new Set(used.map((x) => x.toLowerCase()))
  if (!has.has(base)) return base
  for (let i = 2; ; i++) if (!has.has(`${base}_${i}`)) return `${base}_${i}`
}
let serial = 0
const temp = (k: string) => `temp_${k}${Date.now()}_${++serial}`
export const isTemp = (id: unknown) => !/^\d+$/.test(String(id)) || Number(id) === 0
export const newField = (label: string, used: string[], tipo = 'N'): any => ({
  id: temp(''), columnas: 6, etiqueta: label, campo: freeVariable(label, used), valor: '', valorDefecto: tipo === 'B' ? '0' : '', formula: '', resultadoFormula: 'decimal', tipo,
  valorMaximo: 0, valorMaximoVisible: false, posicion: 0, privado: false, resumida: false, tirada: '', opciones: [], tiradasAlternativas: [],
})
export const newVariant = (c: any): any => ({ id: temp('tirada-alternativa-temporal-'), posicion: c.tiradasAlternativas.length + 1, descripcion: '', tirada: c.tirada || '' })
const LOOK = { fondoIntensidad: null, mosaico: true, eliminarFondo: false }
export const newGroup = (page: any, titulo = 'Nuevo grupo'): any => ({ id: temp('grupo_'), titulo, tipo: 'C', campos: [], pagina_id: page.id, descripcion: '', mostrarTitulo: true, margenSuperior: 0, codigo: '', oculto: false, ...LOOK })
export const newPage = (titulo: string): any => ({ id: temp('pag_'), titulo, grupos: [], ...LOOK })
export const newModel = (): any => ({ id: 0, descripcion: 'Nueva ficha', reglamentos: [], iniciativa: '', version: '1', instrucciones: '', fondo: '', oficial: false, publica: false, paginas: [newPage('General')] })

export const groupsOf = (m: any): any[] => m.paginas.flatMap((p: any) => p.grupos ?? [])
export const fieldsOf = (m: any): any[] => groupsOf(m).flatMap((g) => g.campos ?? [])
/** Lo que llega del servidor, listo para editar: las tiradas se editan en su forma con variables. */
export function editable(model: any): any {
  const m = structuredClone(model)
  m.paginas ??= []
  for (const p of m.paginas) for (const g of (p.grupos ??= [])) for (const c of (g.campos ??= [])) {
    c.tirada = c.tiradaEditor || c.tirada || ''
    c.opciones ??= []
    c.tiradasAlternativas = (c.tiradasAlternativas ?? []).map((t: any) => ({ ...t, tirada: t.tiradaEditor || t.tirada || '' }))
  }
  return m
}
/** Qué se ha quitado respecto al original. Lo que cuelga de algo ya borrado no se repite. */
export function removedFrom(before: any, now: any) {
  const pages = new Set(now.paginas.map((p: any) => String(p.id))), groups = new Set(groupsOf(now).map((g) => String(g.id))), fields = new Set(fieldsOf(now).map((c) => String(c.id)))
  const out = { paginas: [] as any[], grupos: [] as any[], campos: [] as any[] }
  for (const p of before.paginas) {
    if (!pages.has(String(p.id))) { out.paginas.push(p.id); continue }
    for (const g of p.grupos) {
      if (!groups.has(String(g.id))) { out.grupos.push(g.id); continue }
      for (const c of g.campos) if (!fields.has(String(c.id))) out.campos.push(c.id)
    }
  }
  return out
}
export function modelPayload(m: any) {
  const i = m.fondoIntensidad == null || m.fondoIntensidad === '' ? 65 : Number(m.fondoIntensidad), o = m.fondoOpacidad ?? null
  const basics = {
    id: m.id || 0, reglamentos: m.reglamentos ?? [], descripcion: m.descripcion.trim(), iniciativa: String(m.iniciativa ?? ''), version: String(m.version ?? ''), instrucciones: m.instrucciones ?? '',
    fondo: m.eliminarFondo ? '' : m.fondo ?? '', fondoOriginal: m.fondoOriginal ?? '', fondoProcesado: !!m.fondoProcesado, oficial: !!m.oficial, publica: !!m.publica, fondoIntensidad: i, fondoIntensidadPendiente: i,
    fondoOpacidad: o, fondoOpacidadPendiente: o === null || o === '' ? (m.fondo ? 100 - i : 100) : Number(o), mosaico: m.mosaico !== false, aplicarFondoIntensidad: !!m.aplicarFondoIntensidad && !m.eliminarFondo, eliminarFondo: !!m.eliminarFondo,
  }
  const paginas = m.paginas.map((p: any, a: number) => ({
    ...p, posicion: a + 1, grupos: p.grupos.map((g: any, b: number) => ({
      ...g, posicion: b + 1, pagina_id: p.id, codigo: String(g.codigo ?? '').trim(), campos: g.campos.map((c: any, d: number) => ({
        ...c, posicion: d + 1, etiqueta: c.etiqueta.trim(), campo: c.campo.trim(), formula: c.tipo === '=' ? c.formula : '', tiradaEditor: c.tirada || '', opciones: c.opciones.map((x: string) => x.trim()).filter((x: string, k: number, l: string[]) => x && l.indexOf(x) === k),
        tiradasAlternativas: c.tiradasAlternativas.map((t: any, e: number) => ({ ...t, posicion: e + 1, tiradaEditor: t.tirada || '' })),
      })),
    })),
  }))
  return { basics, paginas }
}
export function modelProblems(m: any): string[] {
  const out: string[] = [], codes = new Set<string>()
  if (!m.descripcion?.trim()) out.push('Falta el título de la ficha.')
  for (const p of m.paginas) if (!p.titulo?.trim()) out.push('Hay una página sin nombre.')
  for (const g of groupsOf(m)) {
    const code = String(g.codigo ?? '').trim().toLowerCase()
    if (code && (!VARIABLE.test(code) || code.length > 60)) out.push(`El código del grupo «${g.titulo}» solo admite letras, números y guiones.`)
    if (code && codes.has(code)) out.push(`Dos grupos usan el código «${code}».`)
    codes.add(code)
    for (const c of g.campos) {
      if (!c.etiqueta?.trim()) out.push(`Hay un campo sin nombre en «${g.titulo}».`)
      else if (!c.campo?.trim() || (isTemp(c.id) && !VARIABLE.test(c.campo.trim()))) out.push(`La variable de «${c.etiqueta}» solo admite letras, números y guiones, sin espacios.`)
      if (c.tipo === '=' && !c.formula?.trim()) out.push(`Falta la fórmula de «${c.etiqueta}».`)
    }
  }
  return [...new Set(out)]
}
/** Fórmulas, máximos y tiradas que dejarían de funcionar sin estos campos. */
export function usesOf(m: any, gone: any[]): string[] {
  const ids = new Set(gone.map((c) => c.id)), rest = fieldsOf(m).filter((c) => !ids.has(c.id)), out: string[] = []
  for (const g of gone) {
    const v = String(g.campo ?? '').trim()
    if (!v || rest.some((c) => String(c.campo).trim().toLowerCase() === v.toLowerCase())) continue
    const re = new RegExp(`\\{\\{\\s*(?:objetivo\\.)?${v.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*\\}\\}`, 'i')
    for (const c of rest) {
      if (c.tipo === '=' && re.test(c.formula || '')) out.push(`la fórmula de «${c.etiqueta || c.campo}»`)
      if (re.test(String(c.valorMaximo ?? ''))) out.push(`el máximo de «${c.etiqueta || c.campo}»`)
      if ([c.tirada, ...(c.tiradasAlternativas ?? []).map((t: any) => t.tirada)].some((t) => re.test(t || ''))) out.push(`la tirada de «${c.etiqueta || c.campo}»`)
    }
    if (re.test(m.iniciativa || '')) out.push('la tirada de iniciativa')
  }
  return [...new Set(out)]
}
export const move = <T>(l: T[], i: number, d: number) => { const j = i + d; if (j < 0 || j >= l.length) return false; l.splice(j, 0, ...l.splice(i, 1)); return true }

// ---------- Avatar ----------
export interface Crop { w: number; h: number; round: boolean; zoom: number; x: number; y: number }
/** Medidas del encuadre: marco, imagen dentro de él y recorte en proporción (0 a 1), como lo espera la web. */
export function frame(c: Crop, max = 220) {
  const r = c.w && c.h ? c.w / c.h : 1, fw = c.round || r >= 1 ? max : max * r, fh = c.round || r < 1 ? max : max / r
  const s = c.w && c.h ? Math.max(fw / c.w, fh / c.h) * c.zoom : 0, w = c.w * s, h = c.h * s
  const lx = Math.max(0, (w - fw) / 2), ly = Math.max(0, (h - fh) / 2), x = Math.max(-lx, Math.min(lx, c.x)), y = Math.max(-ly, Math.min(ly, c.y))
  return { fw, fh, w, h, x, y, crop: s ? { x: ((w - fw) / 2 - x) / w, y: ((h - fh) / 2 - y) / h, ancho: fw / w, alto: fh / h } : { x: 0, y: 0, ancho: 1, alto: 1 } }
}

// ---------- Tiradas de la ficha ----------
export const DICE = [4, 6, 8, 10, 12, 20, 100]
export interface Roll { formula: string; motivo: string }
/**
 * La web identifica cada tirada con «campo», «campo_variante» o, dentro de una lista, «campo_elemento» y «campo_elemento_variante».
 * El segundo número significa cosas distintas según el grupo: por eso hay que decir si es de una lista.
 */
export function rollsFor(all: any[], field: number, item?: number): Roll[] {
  const head = item === undefined ? `${field}` : `${field}_${item}`
  return (all ?? []).filter((t) => !t.disabled && t.texto_tirada && (String(t.campo) === head || String(t.campo).startsWith(`${head}_`))).map((t) => ({ formula: formulaOf(t.texto_tirada), motivo: String(t.motivo ?? '').trim() }))
}
/** El servidor devuelve los campos que han cambiado, también los que se calculan a partir del editado. */
export function mergeFields(old: any, changed: any): any {
  const out = { ...old }
  for (const k in changed ?? {}) out[k] = { ...out[k], ...changed[k] }
  return out
}
