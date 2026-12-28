<script setup lang="ts">
import { computed, onMounted, onScopeDispose, reactive, ref } from 'vue'
import { act, api } from '../lib/api'
import { controls, formErrors, mergePairs, page, readFile, toPairs, type Pair } from '../lib/game'
import { abs } from '../lib/sanitize'
import { attempt, state, toast } from '../lib/store'
import ConfigDelete from './ConfigDelete.vue'
import Editor from './Editor.vue'
import Icon from './Icon.vue'

const p = defineProps<{ game: number }>()
const url = computed(() => `/partidas/configurar-partida/${p.game}?paso=basicos`)
const f = reactive<Record<string, string | boolean>>({}), was = ref<Record<string, string | boolean>>({}), opts = ref<Record<string, [string, string][]>>({})
const ready = ref(false), busy = ref(false), error = ref(''), ask = ref('')
const pics = reactive<Record<string, { now: string; file: File | null; url: string; clear: boolean }>>({ imagen: { now: '', file: null, url: '', clear: false }, fondo: { now: '', file: null, url: '', clear: false } })
const CHECKS: [string, string, string][] = [['mayores18', 'Mayores de 18', 'Restringir la partida a personas adultas'], ['privada', 'Partida privada', 'Solo se entra por invitación'], ['jugadoresOcultos', 'Jugadores ocultos', 'No mostrar en público quién participa'], ['mostrar_panel', 'Portada en novedades', 'Destacar la partida en el listado de novedades']]
const TEXTS: [string, string][] = [['intro', 'Introducción'], ['sinopsis', 'Sinopsis'], ['observaciones', 'Observaciones']]
const KNOWN = ['titulo', 'reglamento', 'estado', 'formato', 'plazas', 'ritmo', 'nivelJuego', 'fechaInicio', 'mazo_tiradas', ...CHECKS.map((c) => c[0]), ...TEXTS.map((c) => c[0])]

function read(html: string) {
  const doc = page(html), form = doc.querySelector<HTMLFormElement>('form[action="/partidas/grabar-partida"]')
  if (!form) throw new Error('No tienes permiso para configurar esta partida, o la web ha cambiado.')
  return { doc, form, pairs: toPairs(controls(form)) }
}
function fill(html: string) {
  const { form } = read(html), v: Record<string, string | boolean> = {}
  for (const c of controls(form)) if (KNOWN.includes(c.name)) v[c.name] = c.type === 'checkbox' ? c.checked : c.value.replace(/^\n/, '')
  for (const s of form.querySelectorAll('select')) opts.value[s.name] = [...s.options].filter((o) => o.value).map((o) => [o.value, o.text.trim()])
  const cover = form.querySelector('[data-cover-preview]')?.getAttribute('imagen') ?? '', back = form.querySelector('[data-background-image-preview]')?.getAttribute('src') ?? ''
  pics.imagen.now = /sin_portada/.test(cover) ? '' : cover; pics.fondo.now = back
  Object.assign(f, v); was.value = { ...v }; ready.value = true
}
const load = async () => { error.value = ''; try { fill(await api.html(url.value, 0)) } catch (e: any) { error.value = e.message } }
onMounted(load)
const changed = computed(() => { const c: Record<string, string | boolean> = {}; for (const k in was.value) if (f[k] !== was.value[k]) c[k] = f[k]; return c })
const dirty = computed(() => Object.keys(changed.value).length > 0 || Object.values(pics).some((x) => x.file || x.clear))
const CLOSED = ['F', 'X'], OPEN = ['W', 'A', 'J']
const closing = computed(() => CLOSED.includes(String(f.estado)) && !CLOSED.includes(String(was.value.estado)))

const urls: string[] = []
onScopeDispose(() => urls.forEach((u) => URL.revokeObjectURL(u)))
function choose(k: string, e: Event) {
  const i = e.target as HTMLInputElement, file = i.files?.[0]
  i.value = ''
  if (!file) return
  if (!file.type.startsWith('image/')) return toast('Elige un archivo de imagen.', true)
  const u = URL.createObjectURL(file); urls.push(u)
  Object.assign(pics[k], { file, url: u, clear: false })
}
const shown = (k: string) => (pics[k].file ? pics[k].url : pics[k].clear ? '' : abs(pics[k].now))

let waiting: Pair[] = []
/** Reabrir una partida cerrada puede devolver a la espera a quien ya juega en otras: la web lo avisa antes. */
async function save() {
  if (busy.value) return
  busy.value = true; error.value = ''
  try {
    waiting = []
    if (OPEN.includes(String(f.estado)) && !OPEN.includes(String(was.value.estado))) {
      const r = await api.fresh(`/partidas/comprobar-reactivacion/${p.game}`)
      waiting = (r.en_espera ?? []).map((x: any): Pair => ['en_espera', String(x)])
      if (r.aviso) { ask.value = r.aviso; return }
    }
    await send()
  } catch (e: any) { error.value = e.message } finally { busy.value = false }
}
async function send() {
  ask.value = ''; busy.value = true; error.value = ''
  try {
    // Se parte de lo que tiene ahora el servidor, por si otra persona de la dirección lo ha cambiado.
    const base = read(await api.html(url.value, 0)).pairs, change: Record<string, any> = { ...changed.value }
    for (const k in pics) if (pics[k].clear && !pics[k].file) change[`${k}-clear`] = true
    const sent = { ...changed.value }, a = pics.imagen.file && (await readFile(pics.imagen.file)), b = pics.fondo.file && (await readFile(pics.fondo.file))
    const html = String(await act('game.saveBasics', p.game, [...mergePairs(base, change), ...waiting], a?.[0], a?.[1], b?.[0], b?.[1]))
    const bad = formErrors(page(html))
    // Se vuelve a leer lo guardado: la web contesta con otra página y no dice qué ha aceptado.
    const saved = await api.html(url.value, 0), now = controls(read(saved).form), lost = Object.entries(sent).filter(([k, v]) => { const c = now.find((x) => x.name === k); return typeof v === 'boolean' && c ? c.checked !== v : typeof v === 'string' && k !== 'fechaInicio' && !TEXTS.some(([t]) => t === k) && c ? c.value.trim() !== v.trim() : false })
    if (bad.length || lost.length) throw new Error(bad.join(' ') || 'La web no ha aceptado alguno de los cambios. Revisa los datos.')
    for (const k in pics) Object.assign(pics[k], { file: null, url: '', clear: false })
    fill(saved)
    toast('Partida guardada.')
    if (sent.titulo || sent.estado) attempt(api.refreshNews())
  } catch (e: any) { error.value = e.message } finally { busy.value = false }
}
</script>
<template>
  <p v-if="error" class="note bad" role="alert">{{ error }} <button v-if="!ready" class="btn quiet" @click="load">Reintentar</button></p>
  <p v-if="!ready && !error" class="empty" role="status">Cargando los datos de la partida…</p>
  <form v-if="ready" class="cfg" @submit.prevent="save">
    <div class="pics">
      <div v-for="[k, t] in [['imagen', 'Portada'], ['fondo', 'Fondo de la partida']]" :key="k" class="pic"><strong>{{ t }}</strong>
        <img v-if="shown(k)" :src="shown(k)" :alt="t" /><div v-else class="none"><Icon n="image" />{{ pics[k].clear ? 'Se quitará al guardar' : 'Sin imagen' }}</div>
        <div class="row"><label class="btn">Elegir imagen<input type="file" accept="image/*" class="hide" @change="choose(k, $event)" /></label>
          <button v-if="pics[k].file || pics[k].clear" type="button" class="btn quiet" @click="Object.assign(pics[k], { file: null, url: '', clear: false })">Deshacer</button><button v-else-if="pics[k].now" type="button" class="btn quiet" @click="pics[k].clear = true">Quitar</button></div></div>
    </div>
    <label class="f">Título<input v-model="f.titulo" class="field" required maxlength="250" spellcheck="true" lang="es" /></label>
    <div class="cols">
      <label class="f">Reglamento<select v-model="f.reglamento" class="field"><option value="">Sin indicar</option><option v-for="[v, t] in opts.reglamento" :key="v" :value="v">{{ t }}</option></select></label>
      <label class="f">Estado<select v-model="f.estado" class="field"><option v-for="[v, t] in opts.estado" :key="v" :value="v">{{ t }}</option></select></label>
      <label class="f">Formato<select v-model="f.formato" class="field"><option v-for="[v, t] in opts.formato" :key="v" :value="v">{{ t }}</option></select></label>
      <label class="f">Plazas<input v-model="f.plazas" class="field" type="number" min="0" required @change="f.plazas = String(f.plazas)" /></label>
      <label class="f">Ritmo<select v-model="f.ritmo" class="field"><option v-for="[v, t] in opts.ritmo" :key="v" :value="v">{{ t }}</option></select></label>
      <label class="f">Nivel<select v-model="f.nivelJuego" class="field"><option v-for="[v, t] in opts.nivelJuego" :key="v" :value="v">{{ t }}</option></select></label>
      <label class="f">Fecha de inicio<input v-model="f.fechaInicio" class="field" placeholder="dd/mm/aaaa" /></label>
      <label v-if="opts.mazo_tiradas" class="f">Baraja para sacar cartas<select v-model="f.mazo_tiradas" class="field"><option value="">Ninguna</option><option v-for="[v, t] in opts.mazo_tiradas" :key="v" :value="v">{{ t }}</option></select></label>
    </div>
    <p v-if="closing" class="note bad" role="status">Al finalizar o suspender la partida, jugadores y VIP podrán leer todas las escenas, mensajes y tiradas ocultas, también lo que era solo para la dirección, y las escenas quedarán finalizadas. Para parar un tiempo, usa «En pausa».</p>
    <fieldset class="list"><label v-for="[k, t, h] in CHECKS" :key="k" class="c"><span class="grow"><strong>{{ t }}</strong><small class="hint" style="display: block">{{ h }}</small></span><input v-model="f[k]" type="checkbox" /></label></fieldset>
    <div v-for="[k, t] in TEXTS" :key="k" class="f"><strong>{{ t }}</strong><Editor :model-value="String(f[k] ?? '')" :label="t" @update:model-value="f[k] = $event" /></div>
    <div v-if="ask" class="note bad" role="alertdialog" aria-label="Reactivar la partida"><p>{{ ask }}</p><div class="row" style="margin-top: 8px"><button type="button" class="btn main" @click="send">Reactivar y guardar</button><button type="button" class="btn quiet" @click="ask = ''">Cancelar</button></div></div>
    <div class="row foot"><button class="btn main" :disabled="busy || !dirty">{{ busy ? 'Guardando…' : 'Guardar cambios' }}</button><button v-if="dirty && !busy" type="button" class="btn quiet" @click="Object.assign(f, was); Object.values(pics).forEach((x) => Object.assign(x, { file: null, url: '', clear: false }))">Descartar</button><span class="grow" /><span class="soft">{{ dirty ? 'Hay cambios sin guardar' : '' }}</span></div>
  </form>
  <ConfigDelete v-if="ready" :game="game" :title="String(was.titulo ?? state.games.find((x) => x.id === game)?.title ?? '')" />
</template>
<style scoped>
.cfg { display: grid; gap: 16px } .cols { display: grid; grid-template-columns: repeat(auto-fill, minmax(200px, 1fr)); gap: 12px } .cols .field { width: 100% } .pics { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 14px }
.pic { display: grid; gap: 8px; align-content: start } .pic img, .none { width: 100%; height: 170px; object-fit: contain; border-radius: 10px; background: var(--hover) } .none { display: grid; place-content: center; justify-items: center; gap: 6px; color: var(--soft) }
.hide { position: absolute; width: 1px; height: 1px; opacity: 0 } fieldset.list { padding: 0; margin: 0 } .note.bad { border-left: 3px solid var(--bad); margin: 0 } .foot { position: sticky; bottom: 0; background: var(--main); padding: 10px 0; border-top: 1px solid var(--line) }
.cfg :deep(.edit) { max-height: 340px }
</style>
