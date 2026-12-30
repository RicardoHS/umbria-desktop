<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { act, api } from '../lib/api'
import { annexRoot } from '../lib/annex-root'
import { download } from '../lib/game'
import { drop, type Items } from '../lib/menu'
import { copy } from '../lib/menus'
import { annexFile, folders, rows, TYPES, type Node } from '../lib/play-annex'
import { SITE } from '../lib/route'
import { attempt, toast, useCached } from '../lib/store'
import { look } from '../lib/look'
import { fuzzy } from '../lib/util'
import AnnexFolder from './AnnexFolder.vue'
import AnnexGroup from './AnnexGroup.vue'
import AnnexItem from './AnnexItem.vue'
import AnnexList from './AnnexList.vue'
import Icon from './Icon.vue'
import PlayAsk from './PlayAsk.vue'
import PlayModal from './PlayModal.vue'

const p = defineProps<{ game: number; active: boolean }>()
const root = ref(0), error = ref(''), q = ref(''), opened = ref(new Set<number>()), sel = ref<Node | null>(null), create = ref<{ folder: number; type: string } | null>(null), form = ref<any>(null), sub = ref<{ folder: number; title: string } | null>(null), busy = ref(false), item = ref<any>(null), wait = ref<(() => void) | null>(null)
const index = useCached(() => (root.value ? `/info/ppal/${root.value}?vista=indice` : null), 60_000), meta = useCached(() => (root.value ? `/info/ppal/${root.value}?vista=lista` : null), 3_600_000), top = computed<any[]>(() => index.data.value?.carpetas ?? [])
// El árbol viene sin saber quién mira: eso está en la otra lectura, que cambia muy poco.
const gm = computed(() => !!meta.data.value?.director), people = computed(() => meta.data.value?.personajes ?? []), dest = computed(() => folders(top.value))
const list = computed(() => rows(top.value, opened.value, q.value.trim() ? (t) => !!fuzzy(q.value, t, look.scene.approximate) : undefined))
const cur = computed(() => (sel.value ? rows(top.value, new Set(), () => true).find((x) => x.kind === sel.value!.kind && x.id === sel.value!.id) ?? null : null))
const can = (n: Node | null) => !!(n && (n.kind === 'item' ? n.parent : n.data)?.puede_editar)
async function start() {
  error.value = ''
  try {
    root.value = await annexRoot(p.game)
    if (!root.value) throw new Error('Esta partida no tiene anexos a los que puedas entrar.')
    await Promise.all([index.load(), meta.load()])
    if (top.value.length < 6) top.value.forEach((f) => opened.value.add(f.id))
  } catch (e: any) { error.value = e.message }
}
let left = 0, begun = false
watch(() => p.active, (v) => { if (!v) left = Date.now(); else if (!begun) { begun = true; start() } else if (root.value && Date.now() - left > 60_000) index.load() }, { immediate: true })
const refresh = async () => { const d = await attempt(api.fresh(`/info/ppal/${root.value}?vista=indice`)); if (d) index.data.value = d }
/** Cambiar de anexo con algo escrito pide confirmación: el texto no se pierde por un clic. */
const leave = (go: () => void) => { if (item.value?.dirty?.()) wait.value = go; else go() }
const pick = (n: Node) => leave(() => { create.value = null; sel.value = n; if (n.kind === 'folder') { const s = new Set(opened.value); if (s.has(n.id)) s.delete(n.id); else s.add(n.id); opened.value = s } })
const add = (folder: number, type: string) => leave(() => { sel.value = null; create.value = { folder, type } })
async function run(f: () => Promise<any>, ok = '') { if (busy.value) return; busy.value = true; const r = await attempt(f().then((x) => x ?? true)); busy.value = false; if (r) { if (ok) toast(ok); await refresh() } return r }
async function saved(i: any) { const made = !!create.value, folder = create.value?.folder; create.value = null; await refresh(); if (made && folder) { opened.value = new Set(opened.value).add(folder); sel.value = { kind: 'item', id: i.id } as Node } }
async function move(n: Node, d: number) {
  if (!n.parent) return run(() => act('play.moveFolder', n.id, d))
  const all = rows(top.value, new Set(), () => true).filter((x) => x.parent?.id === n.parent.id), i = all.findIndex((x) => x.kind === n.kind && x.id === n.id), to = all[i + d]
  if (to) await run(() => act('play.orderAnnex', n.kind === 'item' ? 'item' : 'carpeta', n.id, `${to.kind}:${to.id}`, d < 0 ? 'antes' : 'despues'))
}
const moveTo = (n: Node, e: Event) => { const to = Number((e.target as HTMLSelectElement).value); if (to) run(() => act('play.bulkItems', root.value, 'mover', [n.id], to), 'Anexo movido.') }
const kill = async (n: Node) => { if (await run(() => (n.kind === 'item' ? act('play.delItem', n.id) : act('play.delFolder', root.value, n.id)), 'Borrado.')) sel.value = null }
const newRoot = () => { form.value = { id: 0, info_id: root.value, activa: true, titulo: '', publica: false, vips: false, destinatarios: [], administradores: [], primaria: true } }
async function makeSub() { const s = sub.value!; if (await run(() => act('play.newItem', s.folder, { type: 'C', title: s.title.trim(), value: s.title.trim() }), 'Carpeta creada.')) { opened.value = new Set(opened.value).add(s.folder); sub.value = null } }
// ---------- carpetas a partir de un grupo ----------
const group = ref<{ folder: number; into: string; kind: 'ficha' | 'personajes' } | null>(null)
async function grouped(id: number) { const f = group.value!.folder; group.value = null; toast('Carpeta creada.'); await refresh(); if (f) opened.value = new Set(opened.value).add(f); if (id) sel.value = { kind: 'folder', id } as Node }
// ---------- copias y enlaces ----------
const picker = ref<HTMLInputElement>(), coming = ref<{ folder: number; into: string; name: string; json: string; kind: 'annex' | 'texts'; count: number } | null>(null), bad = ref('')
let target: Node | null = null
const save = (n?: Node) => run(async () => { const d = await act('play.exportAnnex', root.value, n?.id); if (!Array.isArray(d?.carpetas)) throw new Error('La web no ha devuelto los anexos.'); download(`anexos ${n?.data.titulo ?? 'de la partida'}`, d) })
const choose = (n: Node | null) => { target = n; picker.value!.value = ''; picker.value!.click() }
async function picked(e: Event) {
  const f = (e.target as HTMLInputElement).files?.[0]
  if (!f) return
  bad.value = ''
  try { coming.value = { folder: target?.id ?? 0, into: target?.data.titulo ?? '', name: f.name.replace(/\.[^.]*$/, '').trim(), ...annexFile(await f.text(), target?.id ?? 0) } } catch (x: any) { toast(x.message, true) }
}
async function bring() {
  const c = coming.value!
  if (busy.value) return
  busy.value = true; bad.value = ''
  try {
    const r = await (c.kind === 'texts' ? act('play.importTexts', c.folder, c.json) : act('play.importAnnex', root.value, c.folder, c.json, c.name))
    coming.value = null; toast(r?.mensaje ? `${r.mensaje}.` : 'Anexos importados.')
    if (c.folder) opened.value = new Set(opened.value).add(c.folder)
    await refresh()
  } catch (e: any) { bad.value = e.message } finally { busy.value = false }
}
async function share(n: Node) {
  const r = await run(() => act('play.shareAnnex', n.kind === 'item' ? 'item' : 'carpeta', n.id))
  if (typeof r?.url === 'string' && r.url.startsWith('/')) copy(SITE + r.url, 'Enlace copiado. Quien lo tenga podrá leerlo sin tener cuenta.')
}
const rootMenu = (): Items => [
  meta.data.value?.puede_editar && { t: 'Nueva carpeta', i: 'plus', run: newRoot },
  meta.data.value?.puede_agregar_grupo_ficha && { t: 'Nueva lista para fichas…', i: 'list', run: () => { group.value = { folder: 0, into: '', kind: 'ficha' } } }, meta.data.value?.puede_agregar_grupo_personajes && { t: 'Nueva carpeta con un grupo de personajes…', i: 'user', run: () => { group.value = { folder: 0, into: '', kind: 'personajes' } } },
  meta.data.value?.puede_editar && { t: 'Importar un archivo…', i: 'out', run: () => choose(null) },
  { t: 'Exportar todos los anexos', i: 'down', run: () => save() },
]

/** Una carpeta privada limita todo lo que cuelga de ella. */
const limited = (id: number) => { let n = rows(top.value, new Set(), () => true).find((x) => x.kind === 'folder' && x.id === id); while (n?.parent) { if (!n.parent.publica) return true; const pid: number = n.parent.id; n = rows(top.value, new Set(), () => true).find((x) => x.kind === 'folder' && x.id === pid) } return false }
</script>
<template>
  <p v-if="error || (index.error.value && !index.data.value)" class="empty">{{ error || index.error.value }}<br /><button class="btn" @click="start">Reintentar</button></p>
  <p v-else-if="!index.data.value" class="empty">Cargando anexos…</p>
  <div v-else class="ax">
    <nav aria-label="Anexos">
      <div class="row"><input v-model="q" class="field grow" type="search" placeholder="Buscar por título" aria-label="Buscar anexos" /><button v-if="meta.data.value?.puede_editar" class="ico" title="Nueva carpeta" aria-label="Nueva carpeta" @click="newRoot"><Icon n="plus" /></button><button v-if="gm || meta.data.value?.puede_editar" class="ico" title="Importar y exportar" aria-label="Importar y exportar" aria-haspopup="menu" @click="drop($event, rootMenu())"><Icon n="more" /></button><input ref="picker" type="file" accept=".json,application/json" hidden @change="picked" /></div>
      <ul role="tree"><li v-for="n in list" :key="n.kind + n.id" role="none"><button class="sc" role="treeitem" :aria-expanded="n.kind === 'folder' ? opened.has(n.id) : undefined" :aria-selected="sel?.id === n.id && sel?.kind === n.kind" :class="{ on: sel?.id === n.id && sel?.kind === n.kind, fo: n.kind === 'folder' }" :style="{ paddingLeft: `${8 + n.depth * 14}px` }" @click="pick(n)">
        <span v-if="n.kind === 'folder'" class="ar" :class="{ dn: opened.has(n.id) || q }"><Icon n="next" /></span><Icon v-if="n.kind === 'item' || n.data.grupo_ficha" :n="n.data.grupo_ficha ? 'list' : TYPES[n.data.tipo]?.icon ?? 'book'" /><span class="grow cut">{{ n.data.titulo || 'Sin título' }}</span><small v-if="n.kind === 'folder' && !n.data.publica" title="Solo para algunas personas">Privada</small></button></li></ul>
      <p v-if="!list.length" class="soft" style="padding: 12px">{{ q ? 'Ningún anexo con ese título.' : 'Todavía no hay anexos.' }}</p>
    </nav>
    <div class="scroll pane">
      <div v-if="wait" class="note row"><span class="grow">Tienes cambios sin guardar.</span><button class="btn danger" @click="wait(); wait = null">Descartarlos</button><button class="btn" @click="wait = null">Seguir editando</button></div>
      <AnnexItem v-if="create" ref="item" :id="0" :game="game" :create="create" :gm="gm" :people="people" @saved="saved" @cancel="create = null" />
      <AnnexItem v-else-if="cur?.kind === 'item'" ref="item" :key="cur.id" :id="cur.id" :game="game" :can-edit="can(cur)" :gm="gm" :people="people" @saved="saved">
        <button class="ico" title="Copiar un enlace público" aria-label="Copiar un enlace público" :disabled="busy" @click="share(cur)"><Icon n="link" /></button>
        <template v-if="can(cur)"><button class="ico" title="Subir" aria-label="Subir" :disabled="busy || cur.first" @click="move(cur, -1)">↑</button><button class="ico" title="Bajar" aria-label="Bajar" :disabled="busy || cur.last" @click="move(cur, 1)">↓</button>
          <select class="field mv" aria-label="Mover a otra carpeta" :disabled="busy" value="" @change="moveTo(cur, $event)"><option value="">Mover a…</option><option v-for="d in dest.filter((x) => x.id !== cur!.parent?.id)" :key="d.id" :value="d.id">{{ d.name }}</option></select><PlayAsk icon-only label="Borrar anexo" ask="¿Borrar este anexo?" yes="Borrar" :disabled="busy" @yes="kill(cur)" /></template>
      </AnnexItem>
      <template v-else-if="cur">
        <div class="row hd"><h2 class="grow">{{ cur.data.titulo }}</h2><template v-if="can(cur)"><button class="ico" title="Subir" aria-label="Subir" :disabled="busy || cur.first" @click="move(cur, -1)">↑</button><button class="ico" title="Bajar" aria-label="Bajar" :disabled="busy || cur.last" @click="move(cur, 1)">↓</button><button class="btn" @click="form = cur.data"><Icon n="edit" />Nombre y permisos</button></template><PlayAsk v-if="gm" icon-only label="Borrar carpeta" ask="¿Borrar la carpeta y todo lo que contiene?" yes="Borrar" :disabled="busy" @yes="kill(cur)" /></div>
        <p class="soft">{{ cur.data.grupo_ficha ? (cur.data.publica ? 'Lista pública' : 'Lista privada') : cur.data.publica ? 'Carpeta pública' : 'Carpeta privada' }}<template v-if="!cur.data.grupo_ficha"> · {{ cur.data.items?.length ?? 0 }} {{ cur.data.items?.length === 1 ? 'anexo' : 'anexos' }}</template></p>
        <AnnexList v-if="cur.data.grupo_ficha" :key="cur.id" :folder="cur.data" :game="game" :can-edit="can(cur)" />
        <template v-if="can(cur) && !cur.data.grupo_ficha"><h3>Añadir aquí</h3><div class="chips"><button v-for="k in ['T', 'I', 'F', 'ME', 'P', 'AR']" :key="k" class="btn" @click="add(cur.id, k)"><Icon :n="TYPES[k].icon" />{{ TYPES[k].name }}</button><button class="btn" @click="sub = { folder: cur.id, title: '' }"><Icon n="grid" />Carpeta</button>
          <button v-if="meta.data.value?.puede_agregar_grupo_ficha" class="btn" @click="group = { folder: cur.id, into: cur.data.titulo, kind: 'ficha' }"><Icon n="list" />Lista para fichas</button><button v-if="meta.data.value?.puede_agregar_grupo_personajes" class="btn" @click="group = { folder: cur.id, into: cur.data.titulo, kind: 'personajes' }"><Icon n="user" />Grupo de personajes</button></div>
          <form v-if="sub?.folder === cur.id" class="row" style="margin-top: 12px" @submit.prevent="makeSub"><input v-model="sub.title" class="field" style="max-width: 320px" maxlength="250" placeholder="Nombre de la carpeta" aria-label="Nombre de la carpeta" required /><button class="btn main" :disabled="busy">Crear</button><button type="button" class="btn quiet" @click="sub = null">Cancelar</button></form></template>
        <h3>Compartir y copiar</h3><div class="chips"><button class="btn" :disabled="busy" @click="share(cur)"><Icon n="link" />Copiar enlace público</button><template v-if="can(cur)"><button class="btn" :disabled="busy" @click="save(cur)"><Icon n="down" />Exportar</button><button v-if="!cur.data.grupo_ficha" class="btn" :disabled="busy" @click="choose(cur)"><Icon n="out" />Importar aquí…</button></template></div>
        <p class="hint">El enlace público se puede leer sin cuenta en Umbría.</p>
      </template>
      <p v-else class="empty">Elige un anexo para leerlo.</p>
    </div>
    <AnnexFolder v-if="form" :root="root" :folder="form" :people="people" :inherited="form.id ? limited(form.id) : false" @close="form = null" @done="form = null; refresh()" />
    <AnnexGroup v-if="group" :root="root" :folder="group.folder" :into="group.into" :kind="group.kind" @close="group = null" @done="grouped" />
    <PlayModal v-if="coming" title="Importar anexos" @close="coming = null"><form style="display: grid; gap: 12px" @submit.prevent="bring">
      <p v-if="coming.kind === 'texts'">Se {{ coming.count === 1 ? 'añadirá 1 texto' : `añadirán ${coming.count} textos` }} a «{{ coming.into }}».</p>
      <p v-else>El archivo trae {{ coming.count === 1 ? '1 anexo' : `${coming.count} anexos` }}. {{ coming.folder ? `Se añadirán dentro de «${coming.into}».` : 'Se creará una carpeta nueva.' }} Lo que ya hay no se cambia.</p>
      <label v-if="!coming.folder" class="f">Nombre de la carpeta<input v-model="coming.name" class="field" maxlength="250" required /></label>
      <p v-if="bad" class="note" role="alert">{{ bad }}</p>
      <div class="row"><button class="btn main" :disabled="busy">{{ busy ? 'Importando…' : 'Importar' }}</button><button type="button" class="btn quiet" @click="coming = null">Cancelar</button></div>
    </form></PlayModal>
  </div>
</template>
<style scoped>
.ax { display: grid; grid-template-columns: 270px minmax(0, 1fr); flex: 1; min-height: 0 } nav { border-right: 1px solid var(--line); overflow-y: auto; padding: 12px 8px; min-height: 0 } ul { list-style: none; margin: 10px 0 0; padding: 0 } .fo { color: var(--text); font-weight: 600 } .ar { display: grid; transition: transform .12s } .ar.dn { transform: rotate(90deg) } .sc svg { width: 15px; height: 15px }
.pane { padding: 22px 28px 60px } .pane > * { max-width: 780px } .hd { flex-wrap: wrap } .hd h2 { font-size: 18px; flex: 1 1 240px; overflow-wrap: anywhere } .pane h3 { font-size: 14px; margin: 20px 0 8px } .mv { width: 116px }
</style>
