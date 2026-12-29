<script setup lang="ts">
import { computed, getCurrentInstance, ref, shallowRef, watch } from 'vue'
import { act, api } from '../lib/api'
import { formulaOf, isEmpty, mergeFields, rollsFor, type Roll } from '../lib/game'
import { abs } from '../lib/sanitize'
import { bgStyle, hasBg } from '../lib/sheet-bg'
import { attempt, openWeb, state, toast, useCached } from '../lib/store'
import CharacterMove from './CharacterMove.vue'
import Icon from './Icon.vue'
import SheetField from './SheetField.vue'
import SheetList from './SheetList.vue'

const p = defineProps<{ id: number; game: number }>()
const emit = defineEmits<{ close: []; roll: [r: Roll] }>()
const path = () => `/personajes/api/personaje/${p.id}`
const pj = useCached(path), md = useCached(() => `/api/fichas/modelo/lectura/personaje/${p.id}`)
const pages = computed(() => (md.data.value?.modelo?.paginas ?? []).filter((x: any) => !x.oculta)), at = ref(0), filled = ref(true)
const options = shallowRef<Roll[] | null>(null)
watch(() => p.id, () => { at.value = 0; options.value = null; pj.load(); md.load() }, { immediate: true })
const canEdit = computed(() => !!pj.data.value?.puedeEditar)
// Los dados solo se ofrecen si quien muestra la ficha sabe qué hacer con la tirada.
const listens = !!getCurrentInstance()?.vnode.props?.onRoll, canRoll = computed(() => listens && !!pj.data.value?.puedeTirar)
const info = (c: any) => pj.data.value?.campos?.[c.campo]
const isList = (g: any) => g.tipo !== 'C' && Array.isArray(pj.data.value?.listasPorGrupo?.[g.id])
const groups = computed(() => (pages.value[at.value]?.grupos ?? []).filter((g: any) => !g.oculto).map((g: any) => ({
  ...g, list: isList(g), rows: isList(g) ? [] : (g.campos ?? []).filter((c: any) => c.campo !== 'IMAGEN' && info(c) && (!filled.value || !isEmpty(c, info(c).valor))),
})).filter((g: any) => g.rows.length || (g.list && (!filled.value || pj.data.value.listasPorGrupo[g.id].length))))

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
const updating = ref(false)
const migrated = async () => { await refresh(); md.data.value = (await attempt(api.fresh(`/api/fichas/modelo/lectura/personaje/${p.id}`))) ?? md.data.value; at.value = 0 }
/** La página propia manda sobre el fondo del modelo. */
const back = computed(() => { const x = pages.value[at.value], t = x && hasBg(x) ? x : md.data.value?.modelo; return t && hasBg(t) ? bgStyle(t) : null })
async function update() { updating.value = true; if (await attempt(act('game.updateSheet', p.id))) { await refresh(); md.data.value = (await attempt(api.fresh(`/api/fichas/modelo/lectura/personaje/${p.id}`))) ?? md.data.value; toast('Ficha al día.') } updating.value = false }
</script>
<template>
  <div class="row" style="margin-bottom: 10px">
    <button class="ico" title="Volver a la lista" aria-label="Volver a la lista" @click="emit('close')"><Icon n="back" /></button>
    <template v-if="pj.data.value"><button title="Ampliar la imagen" @click="state.image = abs(pj.data.value.imagen)"><img class="av" :src="abs(pj.data.value.imagen)" alt="" /></button><div class="grow"><strong class="cut" style="display: block">{{ pj.data.value.nombre }}</strong><span class="soft">{{ pj.data.value.rol }}</span></div></template><span v-else class="grow" />
    <button class="ico" title="Abrir la partida en la web" aria-label="Abrir la partida en la web" @click="openWeb(`/partidas/jugar/${game}`, 'Fichas')"><Icon n="out" /></button>
  </div>
  <p v-if="pj.error.value || md.error.value" class="note" role="alert">{{ pj.error.value || md.error.value }} <button class="btn quiet" @click="pj.load(); md.load()">Reintentar</button></p>
  <p v-else-if="!pj.data.value || !md.data.value" class="soft" role="status">Cargando la ficha…</p>
  <p v-else-if="!pages.length" class="note">Este personaje no tiene ficha.</p>
  <template v-if="pages.length && pj.data.value">
    <p v-if="canEdit && pj.data.value.camposNuevos?.length" class="note row"><span class="grow">El modelo tiene campos nuevos.</span><button class="btn" :disabled="updating" @click="update">Añadirlos</button></p>
    <CharacterMove v-if="canEdit && md.data.value?.migracion" :id="id" :name="pj.data.value.nombre" :game="game" :move="md.data.value.migracion" @done="migrated" />
    <div v-if="pages.length > 1" class="chips" style="margin-bottom: 8px"><button v-for="(x, i) in pages" :key="x.id" class="chip" :class="{ on: at === Number(i) }" @click="at = Number(i)">{{ x.titulo || `Página ${Number(i) + 1}` }}</button></div>
    <label class="c soft"><input v-model="filled" type="checkbox" />Solo campos rellenos</label>
    <div v-if="options" class="note" role="group" aria-label="Elige la tirada"><div class="chips"><button v-for="(o, i) in options" :key="i" class="chip" @click="emit('roll', o); options = null"><Icon n="dice" />{{ o.motivo }} <span class="soft">{{ o.formula }}</span></button><button class="btn quiet" @click="options = null">Cancelar</button></div></div>
    <p v-if="!groups.length" class="note">No hay nada relleno en esta página.<template v-if="canEdit"> Desmarca la casilla para completarla.</template></p>
    <div :class="{ bg: back }" :style="back ?? undefined"><section v-for="g in groups" :key="`${id}-${g.id}`" :class="{ bg: hasBg(g) }" :style="[{ marginTop: '14px' }, hasBg(g) ? bgStyle(g) : {}]">
      <h3 v-if="g.titulo && (g.mostrarTitulo !== false || g.list)" style="font-size: 13px; margin-bottom: 4px">{{ g.titulo }}</h3>
      <SheetList v-if="g.list" :character="pj.data.value" :group="g" :game="game" :editable="canEdit" :rollable="canRoll" @change="refresh" @items="setItems(g.id, $event)" @roll="roll" />
      <div v-else class="rows"><SheetField v-for="c in g.rows" :key="c.id" :field="c" :info="info(c)" :editable="canEdit" :rollable="canRoll" :save="save" @roll="roll(c)" /></div>
    </section></div>
  </template>
</template>
<style scoped>.bg { padding: 12px 14px; border-radius: 10px } .rows { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 250px), 1fr)); gap: 0 22px }</style>
