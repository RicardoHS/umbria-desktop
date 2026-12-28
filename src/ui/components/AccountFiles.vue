<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue'
import { bytes, fileName, forget, size, trail, tree, useData, type FileRow, type Folder } from '../lib/account'
import { act, api, shell } from '../lib/api'
import { abs } from '../lib/sanitize'
import { toast } from '../lib/store'
import { debounce, when } from '../lib/util'
import AccountPager from './AccountPager.vue'
import AccountStatus from './AccountStatus.vue'
import Icon from './Icon.vue'

const emit = defineEmits<{ go: [section: string] }>()
interface Page { carpetas: Folder[]; filas: FileRow[]; pagina: number; paginas: number; total_elementos_carpeta: number; kbs_total: number; cuota_kbs: number | null; kbs_carpeta: number }
const at = reactive({ folder: 0, page: 1, find: '', by: 'titulo', dir: 'asc' }), picked = ref<Map<string, FileRow>>(new Map())
const list = useData<Page>(() => `/ficheros/api/gestor?${new URLSearchParams({ carpeta: String(at.folder), pagina: String(at.page), buscar: at.find.trim(), orden: at.by, direccion: at.dir })}`, 600_000), d = list.data
const load = (page = 1, force = false) => { at.page = page; return list.load(force) }, look = debounce(() => { picked.value = new Map(); load() }, 450)
onMounted(() => load())
const key = (f: FileRow) => `${f.tipo}:${f.id}`, folders = computed(() => tree(d.value?.carpetas ?? [])), path = computed(() => trail(d.value?.carpetas ?? [], at.folder))
const used = computed(() => (d.value?.cuota_kbs ? Math.min(100, (100 * d.value.kbs_total) / d.value.cuota_kbs) : 0)), noCard = computed(() => /carn[eé]/i.test(list.error.value))
const enter = (id: number) => { Object.assign(at, { folder: id, find: '' }); picked.value = new Map(); load() }
const order = () => load()
function mark(f: FileRow, on: boolean) { const m = new Map(picked.value); on ? m.set(key(f), f) : m.delete(key(f)); picked.value = m }
const page = computed(() => !!d.value?.filas.length && d.value.filas.every((f) => picked.value.has(key(f))))
const markPage = (on: boolean) => { const m = new Map(picked.value); d.value?.filas.forEach((f) => (on ? m.set(key(f), f) : m.delete(key(f)))); picked.value = m }
const markAll = async () => { try { const r = await api.fresh(`/ficheros/api/gestor?carpeta=${at.folder}&seleccion=carpeta`); picked.value = new Map(r.filas.map((f: FileRow) => [key(f), f])) } catch (e: any) { note.value = e.message } }

// ---------- cambios ----------
type Kind = 'crear' | 'renombrar' | 'mover' | 'borrar'
const box = ref<null | { kind: Kind; items: FileRow[]; title: string; to: number | null }>(null), busy = ref(false), bad = ref(''), note = ref('')
const TITLES: Record<Kind, string> = { crear: 'Nueva carpeta', renombrar: 'Cambiar el nombre', mover: 'Mover', borrar: 'Borrar' }
const ask = (kind: Kind, items: FileRow[] = []) => { bad.value = note.value = ''; box.value = { kind, items, title: kind === 'renombrar' ? items[0].titulo ?? '' : '', to: null } }
// La web solo borra carpetas vacías.
const gone = computed(() => box.value?.items.filter((f) => f.tipo === 'fichero' || f.vacia) ?? []), kept = computed(() => box.value?.items.filter((f) => f.tipo === 'carpeta' && !f.vacia) ?? [])
const targets = computed(() => tree(d.value?.carpetas ?? [], box.value?.items.filter((f) => f.tipo === 'carpeta').map((f) => f.id)).filter((f) => f.id !== at.folder || box.value?.items.some((x) => x.ubicacion_incoherente)))
async function change(kind: Kind, folder: number, items: FileRow[], x: { titulo?: string; destino?: number } = {}) {
  const r = await act('account.files', kind, folder, { ...x, elementos: items.map((f) => ({ id: f.id, tipo: f.tipo })) }), res: any[] = r?.resultados ?? [], fail = res.filter((y) => y.error)
  forget('/ficheros/api/gestor')
  return { done: !fail.length || fail.length < res.length, text: fail.map((y) => { const f = items.find((i) => i.id === y.id && i.tipo === y.tipo); return `${f ? `${fileName(f)}: ` : ''}${y.error}` }).join(' ') }
}
async function confirm() {
  const b = box.value
  if (!b || busy.value) return
  busy.value = true; bad.value = ''
  try {
    const r = await change(b.kind, at.folder, b.kind === 'borrar' ? gone.value : b.items, { ...(['crear', 'renombrar'].includes(b.kind) && { titulo: b.title.trim() }), ...(b.kind === 'mover' && { destino: b.to! }) })
    if (!r.done) { bad.value = r.text; return }
    box.value = null; note.value = r.text; picked.value = new Map()
    if (!r.text) toast('Cambios guardados.')
    await load(at.page)
  } catch (e: any) { bad.value = e.message } finally { busy.value = false }
}

// ---------- subir ----------
const input = ref<HTMLInputElement>(), over = ref(false), queue = ref<{ name: string; state: string; bad: boolean }[]>([]), naming = ref<{ f: File; title: string }[]>([]), sending = ref(false)
async function upload(files: { f: File; title?: string }[]) {
  if (!files.length || sending.value) return
  sending.value = true; note.value = ''; queue.value = files.map(({ f, title }) => ({ name: title || f.name, state: 'En espera', bad: false }))
  const folder = at.folder, up: FileRow[] = []
  // De uno en uno, y un solo traslado al final: la web siempre los deja en la carpeta principal.
  for (const [i, { f, title }] of files.entries()) {
    const q = queue.value[i]
    q.state = 'Subiendo…'
    try {
      if (f.size > 100e6) throw new Error('Pesa más de 100 MB.')
      const r = await act('account.upload', f.name, f.type || 'application/octet-stream', await bytes(f), title)
      if (r?.id) up.push({ id: r.id, tipo: 'fichero', titulo: title || f.name })
      q.state = 'Subido'
    } catch (e: any) { q.state = e.message; q.bad = true }
  }
  forget('/ficheros/api/gestor')
  if (folder && up.length) { try { note.value = (await change('mover', 0, up, { destino: folder })).text } catch (e: any) { note.value = `Se han subido, pero siguen en «Mis ficheros»: ${e.message}` } }
  if (up.length) Object.assign(at, { by: 'fecha', dir: 'desc' })
  if (queue.value.every((q) => !q.bad)) queue.value = []
  sending.value = false
  if (up.length) load()
}
const drop = (e: DragEvent) => { over.value = false; const files = [...(e.dataTransfer?.files ?? [])]; if (files.length) upload(files.map((f) => ({ f }))) }
function paste(e: ClipboardEvent) { const l = [...(e.clipboardData?.files ?? [])]; if (l.length && d.value && !naming.value.length) { e.preventDefault(); naming.value = l.map((f) => ({ f, title: '' })) } }
const named = () => { const l = naming.value; naming.value = []; upload(l.map((x) => ({ f: x.f, title: x.title.trim() }))) }

// Los ficheros de una carpeta se pueden arrastrar a otra.
const drag = ref<FileRow | null>(null), target = ref(-1)
async function moveTo(id: number) {
  const f = drag.value
  drag.value = null; target.value = -1
  if (!f || id === at.folder) return
  try { const r = await change('mover', at.folder, [f], { destino: id }); note.value = r.text; await load(at.page) } catch (e: any) { note.value = e.message }
}
const copy = async (f: FileRow) => { try { await navigator.clipboard.writeText(abs(f.url)); toast('Enlace copiado.') } catch { note.value = 'No se ha podido copiar el enlace.' } }
</script>
<template>
  <div tabindex="-1" style="outline: none" @paste="paste">
    <div class="row" style="flex-wrap: wrap"><h1 class="grow">Ficheros</h1><template v-if="d"><button class="btn" @click="ask('crear')"><Icon n="plus" />Nueva carpeta</button><button class="btn main" :disabled="sending" @click="input!.click()">{{ sending ? 'Subiendo…' : 'Subir ficheros' }}</button></template></div>
    <p class="soft">Imágenes y documentos para usar en tus partidas.</p>
    <div v-if="noCard" class="empty"><h2>Hace falta el carné umbriano</h2>{{ list.error.value }}<br /><button class="btn" @click="emit('go', 'carne-umbriano')">Qué es el carné</button> <button class="btn quiet" @click="load(1, true)">Comprobar otra vez</button></div>
    <AccountStatus v-else :loading="list.loading.value" :error="list.error.value" :has="!!d" @retry="load(at.page, true)" />
    <template v-if="d && !noCard">
      <div class="space"><div class="row"><span class="grow">Espacio de tu cuenta</span><span class="soft">{{ size(d.kbs_total * 1024) }}{{ d.cuota_kbs ? ` de ${size(d.cuota_kbs * 1024)}` : '' }}</span></div><div v-if="d.cuota_kbs" class="meter" role="progressbar" aria-label="Espacio ocupado" :aria-valuenow="Math.round(used)"><i :style="{ width: `${used}%`, background: used > 90 ? 'var(--alert)' : undefined }" /></div></div>
      <ul v-if="queue.length" class="note queue"><li v-for="(q, i) in queue" :key="i" class="row"><span class="grow cut">{{ q.name }}</span><span :style="{ color: q.bad ? 'var(--bad)' : undefined }">{{ q.state }}</span></li><li v-if="!sending"><button class="btn quiet" @click="queue = []">Cerrar aviso</button></li></ul>
      <p v-if="note" class="note" role="status">{{ note }}</p>
      <div class="two" :class="{ over }" @dragover.prevent="over = !drag" @dragleave.self="over = false" @drop.prevent="drop">
        <nav aria-label="Carpetas"><button v-for="f in folders" :key="f.id" class="sc" :class="{ on: at.folder === f.id, over: target === f.id }" :aria-current="at.folder === f.id" :style="{ paddingLeft: `${8 + Math.min(f.level, 8) * 12}px` }" @click="enter(f.id)" @dragover.prevent="drag && (target = f.id)" @dragleave="target = -1" @drop.prevent.stop="drag ? moveTo(f.id) : drop($event)"><span class="cut">{{ f.titulo }}</span></button></nav>
        <div>
          <div class="row" style="flex-wrap: wrap"><span class="grow"><template v-for="(f, i) in path" :key="f.id"><span v-if="i" class="soft"> / </span><a v-if="i < path.length - 1" href="#" @click.prevent="enter(f.id)">{{ f.titulo }}</a><strong v-else>{{ f.titulo }}</strong></template> <span class="soft">{{ size(d.kbs_carpeta * 1024) }}</span></span>
            <input v-model="at.find" class="field" style="width: 170px" type="search" placeholder="Buscar aquí" aria-label="Buscar en esta carpeta" @input="look" /><select v-model="at.by" class="field" aria-label="Ordenar por" @change="order"><option value="titulo">Título</option><option value="nombre">Nombre</option><option value="tipo">Tipo</option><option value="tamano">Tamaño</option><option value="fecha">Fecha</option></select><button class="ico" :title="at.dir === 'asc' ? 'Orden ascendente' : 'Orden descendente'" :aria-label="at.dir === 'asc' ? 'Orden ascendente' : 'Orden descendente'" @click="at.dir = at.dir === 'asc' ? 'desc' : 'asc'; order()">{{ at.dir === 'asc' ? '↑' : '↓' }}</button></div>
          <div v-if="d.filas.length" class="row soft" style="margin-top: 8px; min-height: 32px; flex-wrap: wrap"><label class="c"><input type="checkbox" :checked="page" @change="markPage(($event.target as HTMLInputElement).checked)" />Esta página</label><button v-if="d.paginas > 1" class="btn quiet" @click="markAll">Toda la carpeta</button><template v-if="picked.size"><span class="grow">{{ picked.size }} {{ picked.size === 1 ? 'seleccionado' : 'seleccionados' }}</span><button class="btn" @click="ask('mover', [...picked.values()])">Mover</button><button class="btn danger" @click="ask('borrar', [...picked.values()])">Borrar</button></template></div>
          <div v-if="d.filas.length" class="list" style="margin-top: 6px"><div v-for="f in d.filas" :key="key(f)" :draggable="f.tipo === 'fichero'" @dragstart="drag = f" @dragend="drag = null; target = -1">
            <input type="checkbox" :checked="picked.has(key(f))" :aria-label="`Seleccionar ${fileName(f)}`" @change="mark(f, ($event.target as HTMLInputElement).checked)" />
            <img v-if="f.miniatura" class="av" :src="abs(f.miniatura)" alt="" loading="lazy" /><span v-else class="av kind">{{ f.tipo === 'carpeta' ? '▤' : (f.formato || '?').slice(0, 4) }}</span>
            <button v-if="f.tipo === 'carpeta'" class="grow cut" @click="enter(f.id)"><strong>{{ fileName(f) }}</strong></button>
            <span v-else class="grow" style="min-width: 0"><strong class="cut" style="display: block">{{ fileName(f) }}</strong><span class="soft cut" style="display: block">{{ [f.nombre, f.bytes != null ? size(f.bytes) : f.kbs ? size(f.kbs * 1024) : '', when(f.fecha)].filter(Boolean).join(' · ') }}</span></span>
            <template v-if="f.tipo === 'fichero'"><button v-if="f.url" class="ico" title="Copiar enlace" :aria-label="`Copiar enlace de ${fileName(f)}`" @click="copy(f)"><Icon n="link" /></button><button v-if="f.abrir" class="ico" title="Abrir en el navegador" :aria-label="`Abrir ${fileName(f)}`" @click="shell('external', abs(f.abrir))"><Icon n="out" /></button><button v-if="f.descargar" class="ico" title="Descargar" :aria-label="`Descargar ${fileName(f)}`" @click="shell('external', abs(f.descargar))"><Icon n="down" /></button></template>
            <button class="ico" title="Cambiar el nombre" :aria-label="`Cambiar el nombre de ${fileName(f)}`" @click="ask('renombrar', [f])"><Icon n="edit" /></button><button class="ico" title="Mover" :aria-label="`Mover ${fileName(f)}`" @click="ask('mover', [f])"><Icon n="next" /></button><button v-if="f.tipo === 'fichero' || f.vacia" class="ico" title="Borrar" :aria-label="`Borrar ${fileName(f)}`" @click="ask('borrar', [f])"><Icon n="trash" /></button>
          </div></div>
          <p v-else-if="!list.loading.value" class="empty">{{ at.find.trim() ? 'No hay coincidencias en esta carpeta.' : 'Esta carpeta está vacía. Arrastra aquí tus ficheros, o pégalos.' }}</p>
          <AccountPager :page="d.pagina" :pages="d.paginas" :busy="list.loading.value" @go="load($event)" />
        </div>
      </div>
    </template>
    <input ref="input" type="file" multiple hidden @change="upload([...(input!.files ?? [])].map((f) => ({ f }))); input!.value = ''" />
    <div v-if="box" class="veil" @mousedown.self="busy || (box = null)" @keydown.esc="busy || (box = null)"><div class="modal" role="dialog" aria-modal="true" :aria-label="TITLES[box.kind]"><h2>{{ TITLES[box.kind] }}</h2><form @submit.prevent="confirm">
      <label v-if="box.kind === 'crear' || box.kind === 'renombrar'" class="f">{{ box.items[0]?.tipo === 'fichero' ? 'Título' : 'Nombre de la carpeta' }}<input v-model="box.title" class="field" :maxlength="box.items[0]?.tipo === 'fichero' ? 250 : 90" :required="box.items[0]?.tipo !== 'fichero'" @vue:mounted="$event.el.focus()" /></label>
      <label v-else-if="box.kind === 'mover'" class="f">Carpeta de destino<select v-model="box.to" class="field" @vue:mounted="$event.el.focus()"><option :value="null" disabled>Elige una carpeta</option><option v-for="f in targets" :key="f.id" :value="f.id">{{ '\u2003'.repeat(f.level) }}{{ f.titulo }}</option></select></label>
      <template v-else><p v-if="gone.length">Se {{ gone.length === 1 ? 'borrará 1 elemento' : `borrarán ${gone.length} elementos` }} de forma definitiva. Los ficheros borrados pueden dejar de verse en mensajes o anexos ya publicados.</p><p v-if="kept.length">Estas carpetas no están vacías y se conservan: {{ kept.map(fileName).join(', ') }}.</p></template>
      <p v-if="bad" class="note" role="alert">{{ bad }}</p>
      <div class="row" style="justify-content: flex-end"><button type="button" class="btn quiet" :disabled="busy" @click="box = null">Cancelar</button><button class="btn" :class="box.kind === 'borrar' ? 'danger' : 'main'" :disabled="busy || (box.kind === 'borrar' && !gone.length) || (box.kind === 'mover' && box.to === null) || (box.kind === 'crear' && !box.title.trim())">{{ busy ? 'Guardando…' : box.kind === 'borrar' ? 'Borrar' : box.kind === 'mover' ? 'Mover' : 'Guardar' }}</button></div>
    </form></div></div>
    <div v-if="naming.length" class="veil" @keydown.esc="naming = []"><div class="modal" role="dialog" aria-modal="true" aria-label="Ficheros pegados"><h2>Ficheros pegados</h2><form @submit.prevent="named">
      <label v-for="(x, i) in naming" :key="i" class="f">Título de {{ x.f.name }}<input v-model="x.title" class="field" maxlength="250" required pattern=".*\S.*" @vue:mounted="i || $event.el.focus()" /></label>
      <div class="row" style="justify-content: flex-end"><button type="button" class="btn quiet" @click="naming = []">Cancelar</button><button class="btn main">Subir</button></div>
    </form></div></div>
  </div>
</template>
<style scoped>.space { margin: 14px 0 } .meter { height: 6px; border-radius: 6px; background: var(--line); margin-top: 6px; overflow: hidden } .meter i { display: block; height: 100%; background: var(--accent) } .queue { list-style: none; margin: 12px 0; display: grid; gap: 4px } .two { display: grid; grid-template-columns: 180px minmax(0, 1fr); gap: 18px; margin-top: 14px; border-radius: 10px } .two.over { outline: 2px dashed var(--accent); outline-offset: 6px } .kind { display: grid; place-items: center; font-size: 11px; color: var(--soft); text-transform: uppercase } .list .ico { flex: none }</style>
