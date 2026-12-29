<script setup lang="ts">
import { computed, getCurrentInstance, ref, shallowRef, watch } from 'vue'
import { act, api } from '../lib/api'
import { formulaOf, isEmpty, mergeFields, narrowSpans, rollsFor, type Roll } from '../lib/game'
import { abs } from '../lib/sanitize'
import { bgStyle, hasBg } from '../lib/sheet-bg'
import { attempt, openWeb, state, toast, useCached } from '../lib/store'
import CharacterMove from './CharacterMove.vue'
import Face from './Face.vue'
import Icon from './Icon.vue'
import PlayModal from './PlayModal.vue'
import SheetCard from './SheetCard.vue'
import SheetField from './SheetField.vue'
import SheetList from './SheetList.vue'

const p = defineProps<{ id: number; game: number; /** Ya está en su propia ventana: no hay de dónde volver ni más que ampliar. */ big?: boolean }>()
const emit = defineEmits<{ close: []; roll: [r: Roll] }>()
const path = () => `/personajes/api/personaje/${p.id}`
const pj = useCached(path), md = useCached(() => `/api/fichas/modelo/lectura/personaje/${p.id}`)
const pages = computed(() => (md.data.value?.modelo?.paginas ?? []).filter((x: any) => !x.oculta)), at = ref(0), filled = ref(true), large = ref(false), strip = ref<HTMLElement>()
const options = shallowRef<Roll[] | null>(null)
watch(() => p.id, () => { at.value = 0; options.value = null; pj.load(); md.load() }, { immediate: true })
const canEdit = computed(() => !!pj.data.value?.puedeEditar)
// Los dados solo se ofrecen si quien muestra la ficha sabe qué hacer con la tirada.
const listens = !!getCurrentInstance()?.vnode.props?.onRoll, canRoll = computed(() => listens && !!pj.data.value?.puedeTirar)
const info = (c: any) => pj.data.value?.campos?.[c.campo]
const isList = (g: any) => g.tipo !== 'C' && Array.isArray(pj.data.value?.listasPorGrupo?.[g.id])
const shown = computed(() => (pages.value[at.value]?.grupos ?? []).filter((g: any) => !g.oculto).map((g: any) => {
  const fields = g.campos ?? [], spans = narrowSpans(fields)
  return { ...g, list: isList(g), rows: isList(g) ? [] : fields.map((c: any, i: number) => ({ c, n: spans[i] })).filter(({ c }: any) => c.campo !== 'IMAGEN' && info(c)) }
}))
const full = (g: any) => (g.list ? pj.data.value.listasPorGrupo[g.id].length : g.rows.some(({ c }: any) => !isEmpty(c, info(c).valor)))
const groups = computed(() => shown.value.map((g: any) => ({ ...g, rows: g.rows.filter(({ c }: any) => !filled.value || !isEmpty(c, info(c).valor)) })).filter((g: any) => (filled.value ? full(g) : g.list || g.rows.length)))
const blanks = computed(() => shown.value.some((g: any) => !full(g) || g.rows.some(({ c }: any) => isEmpty(c, info(c).valor))))
const isLong = (c: any) => c.tipo === 'T' || /</.test(String(info(c).valor ?? ''))
watch([at, strip], () => strip.value?.children[at.value]?.scrollIntoView({ block: 'nearest', inline: 'nearest' }), { flush: 'post' })

async function save(id: number, value: string): Promise<boolean> {
  const mine = p.id, r: any = await attempt(api.setField(id, value))
  if (!r) return false
  if (r.error) { toast(r.error, true); return false }
  const warn = [r.aviso_maximo, r.aviso_tirada].filter(Boolean).join(' ')
  if (warn) toast(warn, true)
  // La respuesta trae ya los campos calculados que dependen de este.
  if (mine === p.id && r.campos) pj.data.value = { ...pj.data.value, campos: mergeFields(pj.data.value.campos, r.campos) }
  else if (mine === p.id) await refresh()
  return true
}
/** Lo cambiado en la ventana grande se trae al cerrarla. */
const shrink = () => { large.value = false; if (canEdit.value) refresh() }
const refresh = async () => { const id = p.id, r = await attempt(api.fresh(path())); if (r && id === p.id) pj.data.value = r }
const setItems = (g: number, l: any[]) => { pj.data.value = { ...pj.data.value, listasPorGrupo: { ...pj.data.value.listasPorGrupo, [g]: l } } }

// ---------- Tiradas ----------
/** Las variantes y las tiradas de una lista las calcula la web: solo se piden al pulsar el dado. */
async function roll(c: any, item?: number) {
  options.value = null
  const own = { formula: formulaOf(info(c)?.tirada), motivo: c.etiqueta || c.campo }
  if (item === undefined && own.formula && !c.tiradasAlternativas?.length) return emit('roll', own)
  const all = await attempt(api.fresh(`/personajes/tiradas-personaje/${p.id}`))
  if (!all) return
  const list = rollsFor(all, c.id, item)
  if (list.length > 1) options.value = list
  else if (list[0] || own.formula) emit('roll', list[0] ?? own)
  else toast('Esta tirada no se puede hacer ahora mismo.', true)
}
/** La rueda recorre las páginas que no caben, mientras quede algo que recorrer. */
function slide(e: WheelEvent) { const b = strip.value!, was = b.scrollLeft; if (e.deltaX || e.ctrlKey) return; b.scrollLeft += e.deltaY; if (b.scrollLeft !== was) e.preventDefault() }
const updating = ref(false)
const migrated = async () => { await refresh(); md.data.value = (await attempt(api.fresh(`/api/fichas/modelo/lectura/personaje/${p.id}`))) ?? md.data.value; at.value = 0 }
/** La página propia manda sobre el fondo del modelo. */
const back = computed(() => { const x = pages.value[at.value], t = x && hasBg(x) ? x : md.data.value?.modelo; return t && hasBg(t) ? bgStyle(t) : null })
async function update() { updating.value = true; if (await attempt(act('game.updateSheet', p.id))) { await refresh(); md.data.value = (await attempt(api.fresh(`/api/fichas/modelo/lectura/personaje/${p.id}`))) ?? md.data.value; toast('Ficha al día.') } updating.value = false }
</script>
<template>
  <div class="sheet" :class="{ painted: back, big }" :style="back ?? undefined">
    <div class="row tools3"><button v-if="!big" class="ico" title="Volver a la lista" aria-label="Volver a la lista" @click="emit('close')"><Icon n="back" /></button><span class="grow" />
      <button v-if="!big && pages.length" class="ico" title="Ver la ficha en grande" aria-label="Ver la ficha en grande" @click="large = true"><Icon n="expand" /></button><button class="ico" title="Abrir la partida en la web" aria-label="Abrir la partida en la web" @click="openWeb(`/partidas/jugar/${game}`, 'Fichas')"><Icon n="out" /></button></div>
    <header v-if="pj.data.value" class="hero"><div class="por"><i /><button title="Ampliar la imagen" @click="state.image = abs(pj.data.value.imagen)"><Face :src="abs(pj.data.value.imagen)" :name="pj.data.value.nombre" /></button><i /></div><h2>{{ pj.data.value.nombre }}</h2><p v-if="pj.data.value.rol" class="soft">{{ pj.data.value.rol }}</p></header>
    <p v-if="pj.error.value || md.error.value" class="note" role="alert">{{ pj.error.value || md.error.value }} <button class="btn quiet" @click="pj.load(); md.load()">Reintentar</button></p>
    <p v-else-if="!pj.data.value || !md.data.value" class="soft" role="status">Cargando la ficha…</p>
    <p v-else-if="!pages.length" class="note">Este personaje no tiene ficha.</p>
    <template v-if="pages.length && pj.data.value">
      <p v-if="canEdit && pj.data.value.camposNuevos?.length" class="note row"><span class="grow">El modelo tiene campos nuevos.</span><button class="btn" :disabled="updating" @click="update">Añadirlos</button></p>
      <CharacterMove v-if="canEdit && md.data.value?.migracion" :id="id" :name="pj.data.value.nombre" :game="game" :move="md.data.value.migracion" @done="migrated" />
      <nav v-if="pages.length > 1" ref="strip" class="pages" aria-label="Páginas de la ficha" @wheel="slide"><button v-for="(x, i) in pages" :key="x.id" :class="{ on: at === Number(i) }" :aria-current="at === Number(i) || undefined" @click="at = Number(i)">{{ x.titulo || `Página ${Number(i) + 1}` }}</button></nav>
      <div v-if="options" class="note" role="group" aria-label="Elige la tirada"><div class="chips"><button v-for="(o, i) in options" :key="i" class="chip" @click="emit('roll', o); options = null"><Icon n="dice" />{{ o.motivo }} <span class="soft">{{ o.formula }}</span></button><button class="btn quiet" @click="options = null">Cancelar</button></div></div>
      <p v-if="!groups.length" class="note">No hay nada relleno en esta página.</p>
      <template v-for="g in groups" :key="`${id}-${g.id}`">
        <SheetList v-if="g.list" :character="pj.data.value" :group="g" :game="game" :editable="canEdit" :rollable="canRoll" @change="refresh" @items="setItems(g.id, $event)" @roll="roll" />
        <SheetCard v-else :group="g" :title="g.mostrarTitulo !== false"><div class="g12"><div v-for="{ c, n } in g.rows" :key="c.id" class="cell" :style="{ '--c': isLong(c) ? 12 : c.columnas || 6, '--n': isLong(c) ? 12 : n }"><SheetField :field="c" :info="info(c)" :editable="canEdit" :rollable="canRoll" :save="save" @roll="roll(c)" /></div></div></SheetCard>
      </template>
      <button v-if="blanks" class="btn quiet vac" @click="filled = !filled"><Icon n="eye" />{{ filled ? 'Mostrar los campos vacíos' : 'Ocultar los campos vacíos' }}</button>
    </template>
  </div>
  <PlayModal v-if="large && pj.data.value" :title="pj.data.value.nombre" wide @close="shrink"><Sheet :id="id" :game="game" big v-bind="canRoll ? { onRoll: (r: Roll) => { shrink(); emit('roll', r) } } : {}" /></PlayModal>
</template>
<style scoped>
.sheet { container: sheet / inline-size; display: grid; grid-template-columns: minmax(0, 1fr); gap: 12px; align-content: start } .painted { padding: 10px 12px 14px; border-radius: 14px; box-shadow: 0 0 0 1px var(--line) } .tools3 { gap: 2px; margin-bottom: -38px; position: relative; z-index: 1 } .painted .tools3 .ico { background: color-mix(in srgb, var(--raise) 70%, transparent) }
.hero { text-align: center; padding-top: 4px } .hero h2 { font: 700 21px/1.2 var(--read); margin: 10px 0 2px; overflow-wrap: anywhere } .por { display: flex; align-items: center; justify-content: center; gap: 14px } .por button { border-radius: 50%; padding: 4px; background: var(--raise); box-shadow: 0 0 0 1px var(--line), 0 0 0 4px color-mix(in srgb, var(--accent) 45%, transparent) } .por .face { width: 104px; height: 104px; border-radius: 50%; font-size: 34px } .por button:hover .face { filter: brightness(1.08) }
/* El adorno a los lados del retrato, como en las fichas de la web. */
.por i { flex: 1; max-width: 130px; height: 1px; background: linear-gradient(90deg, transparent, var(--accent)); position: relative } .por i:last-child { transform: scaleX(-1) } .por i::after { content: ''; position: absolute; right: 0; top: -3px; width: 7px; height: 7px; rotate: 45deg; background: var(--accent) }
.pages { display: flex; gap: 2px; overflow-x: auto; scrollbar-width: none; border-bottom: 1px solid var(--line) } .pages button { flex: none; padding: 8px 12px; color: var(--soft); font-weight: 500; font-size: 13px; border-radius: 8px 8px 0 0; border-bottom: 2px solid transparent } .pages button:hover { background: var(--hover); color: var(--text) } .pages .on { color: var(--accent); border-color: var(--accent) } .painted .pages button { background: color-mix(in srgb, var(--raise) 60%, transparent) } .painted .pages .on { background: var(--raise) }
.vac { justify-self: center }
@container sheet (min-width: 560px) { .por .face { width: 132px; height: 132px } .hero h2 { font-size: 26px } }
</style>
