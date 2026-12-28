<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import { act } from '../lib/api'
import { said, type Template } from '../lib/board'
import type { BoardStore } from '../lib/board-store'
import { abs } from '../lib/sanitize'
import { useCached } from '../lib/store'
import { look } from '../lib/look'
import { rankBy } from '../lib/util'
import BoardIcon from './BoardIcon.vue'
import Icon from './Icon.vue'

const p = defineProps<{ s: BoardStore; placing: number }>(), emit = defineEmits<{ place: [t: Template | null] }>(), s = p.s
const q = ref(''), more = ref(false), picked = ref<number[]>([]), busy = ref(false), error = ref(''), ask = ref(0), gone = ref(false), name = ref('')
const m = s.theMark, groups = useCached<any>(() => `/tableros3/plantillas?tablero_id=${s.id}`, 86_400_000)
watch(m, (v, o) => { if (v?.id !== o?.id) { gone.value = false; name.value = v?.descripcion ?? '' } }, { immediate: true })
const list = computed(() => rankBy(s.board.value!.marcadores.filter(t => t.puedeEditar || s.gm.value), q.value, t => t.descripcion, undefined, undefined, look.scene.approximate))
const edit = reactive({ on: false, id: 0, descripcion: '', ancho: 1, alto: 1, soloDirector: false, ajustarGrid: false, oficial: false }), file = ref<File | null>(null)
const start = (t?: Template) => { Object.assign(edit, { id: 0, descripcion: '', ancho: 1, alto: 1, soloDirector: false, ajustarGrid: false, oficial: false }, t, { on: true }); file.value = null; error.value = '' }
async function run(f: () => Promise<void>) { busy.value = true; error.value = ''; try { await f() } catch (e: any) { error.value = e.message } finally { busy.value = false } }
const save = () => run(async () => {
  const f = file.value, r = said(await act('board.template', s.id, { ...edit }, f?.name, f?.type, f ? new Uint8Array(await f.arrayBuffer()) : undefined), 'marcadores')
  s.templates(r.marcadores); s.adjusted(r.posiciones_ajustadas); edit.on = false
})
const load = () => run(async () => { s.templates(said(await act('board.collections', s.id, picked.value), 'marcadores').marcadores); more.value = false; picked.value = [] })
const del = (id: number) => run(async () => { s.templates(said(await act('board.delTemplate', id), 'marcadores').marcadores); ask.value = 0; if (p.placing === id) emit('place', null) })
</script>
<template>
  <section v-if="m" class="card" style="margin-bottom: 14px">
    <div class="row"><img class="pic" :src="abs(m.imagenUrl)" alt="" /><input v-if="m.permiso" v-model="name" class="field grow" aria-label="Nombre del marcador" @change="name.trim() && s.setMark(m, { descripcion: name.trim() }, false)" /><strong v-else class="grow">{{ m.descripcion }}</strong></div>
    <template v-if="m.permiso">
      <div class="row"><button class="ico b" title="Reducir" aria-label="Reducir" :disabled="m.tam <= 1" @click="s.setMark(m, { tam: m.tam - 1 })"><BoardIcon n="minus" /></button><button class="ico b" title="Ampliar" aria-label="Ampliar" @click="s.setMark(m, { tam: m.tam + 1 })"><Icon n="plus" /></button><button class="ico b" title="Girar a la izquierda" aria-label="Girar a la izquierda" @click="s.setMark(m, { giro: m.giro - 10 })"><BoardIcon n="left" /></button><button class="ico b" title="Girar a la derecha" aria-label="Girar a la derecha" @click="s.setMark(m, { giro: m.giro + 10 })"><BoardIcon n="right" /></button><button class="ico b" :title="m.visible ? 'Ocultar' : 'Mostrar'" :aria-label="m.visible ? 'Ocultar' : 'Mostrar'" @click="s.setMark(m, { visible: !m.visible }, false)"><Icon v-if="m.visible" n="eye" /><BoardIcon v-else n="hide" /></button><button class="ico b" :title="m.fijo ? 'Permitir moverlo' : 'Fijarlo para no moverlo sin querer (solo en este equipo)'" :aria-label="m.fijo ? 'Permitir moverlo' : 'Fijar'" @click="s.marks.value = s.marks.value.map((x) => (x.id === m!.id ? { ...x, fijo: !x.fijo } : x))"><BoardIcon :n="m.fijo ? 'lock' : 'unlock'" /></button></div>
      <button v-if="!gone" class="btn danger" @click="gone = true"><Icon n="trash" />Quitar del tablero</button><div v-else class="row"><span class="grow">¿Quitar el marcador?</span><button class="btn danger" @click="s.dropMark(m.id)">Quitar</button><button class="btn quiet" @click="gone = false">Cancelar</button></div>
    </template>
  </section>
  <p v-if="error" class="note">{{ error }}</p>
  <form v-if="edit.on" class="form" @submit.prevent="save">
    <h3>{{ edit.id ? 'Editar marcador' : 'Nuevo marcador' }}</h3>
    <label class="f">Nombre<input v-model="edit.descripcion" class="field" required maxlength="100" /></label>
    <label v-if="!edit.oficial" class="f">Imagen<input type="file" accept="image/*" :required="!edit.id" @change="file = ($event.target as HTMLInputElement).files?.[0] ?? null" /></label>
    <div class="row"><label class="f">Ancho en casillas<input v-model.number="edit.ancho" type="number" min="1" max="100" class="field" required /></label><label class="f">Alto en casillas<input v-model.number="edit.alto" type="number" min="1" max="100" class="field" required /></label></div>
    <label class="c"><input v-model="edit.ajustarGrid" type="checkbox" />Alinear siempre con las casillas</label>
    <label v-if="s.gm.value" class="c"><input v-model="edit.soloDirector" type="checkbox" />Solo lo mueve dirección</label>
    <div class="row"><button class="btn main" :disabled="busy">Guardar</button><button type="button" class="btn quiet" @click="edit.on = false">Cancelar</button></div>
  </form>
  <template v-else>
    <p class="hint">{{ placing ? 'Haz clic en el tablero para colocarlo. Esc para terminar.' : 'Elige un marcador y haz clic en el tablero para colocarlo.' }}</p>
    <div class="row" style="margin: 8px 0"><input v-model="q" type="search" class="field grow" placeholder="Buscar marcador" aria-label="Buscar marcador" /><button class="ico b" title="Nuevo marcador" aria-label="Nuevo marcador" @click="start()"><Icon n="plus" /></button></div>
    <button class="btn" :aria-expanded="more" @click="more = !more; more && !groups.data.value && groups.load()"><Icon n="down" />Traer colecciones</button>
    <div v-if="more" class="note">
      <p v-if="groups.error.value">{{ groups.error.value }}</p><p v-else-if="!groups.data.value">Cargando…</p>
      <label v-for="g in groups.data.value?.grupos ?? []" :key="g.id" class="c"><input v-model="picked" type="checkbox" :value="g.id" />{{ g.descripcion }} <span class="soft">{{ g.items.length }}</span></label>
      <button class="btn main" style="margin-top: 8px" :disabled="!picked.length || busy" @click="load">Añadir al tablero</button>
    </div>
    <div class="tiles">
      <div v-for="t in list" :key="t.id" class="tile" :class="{ on: placing === t.id }">
        <button :title="`${t.descripcion} · ${t.ancho} × ${t.alto}`" :aria-pressed="placing === t.id" @click="emit('place', placing === t.id ? null : t)"><img :src="abs(t.imagenUrl)" alt="" loading="lazy" /><span class="cut">{{ t.descripcion }}</span></button>
        <div v-if="t.puedeEditar" class="ed"><button class="ico" :aria-label="`Editar ${t.descripcion}`" title="Editar" @click="start(t)"><Icon n="edit" /></button><button class="ico" :aria-label="`Borrar ${t.descripcion}`" title="Borrar" @click="ask = t.id"><Icon n="trash" /></button></div>
        <div v-if="ask === t.id" class="sure"><span>¿Borrarlo, también donde esté puesto?</span><button class="btn danger" :disabled="busy" @click="del(t.id)">Borrar</button><button class="btn quiet" @click="ask = 0">No</button></div>
      </div>
    </div>
    <p v-if="!list.length" class="hint" style="margin-top: 10px">{{ q ? 'Ninguno coincide.' : 'Este tablero aún no tiene marcadores. Trae una colección o crea uno.' }}</p>
  </template>
</template>
<style scoped>
.pic { width: 38px; height: 38px; object-fit: contain } .b { border: 1px solid var(--line) } .form { display: grid; gap: 10px } .form .row > * { flex: 1; min-width: 0 } h3 { font-size: 14px } .note label { padding: 2px 0 }
.tiles { display: grid; grid-template-columns: repeat(auto-fill, minmax(84px, 1fr)); gap: 6px; margin-top: 10px } .tile { position: relative; border: 1px solid var(--line); border-radius: 9px; background: var(--raise) } .tile.on { border-color: var(--accent); background: var(--tint) } .tile > button { width: 100%; padding: 6px; text-align: center; font-size: 12px } .tile img { width: 48px; height: 48px; object-fit: contain; display: block; margin: 0 auto 4px } .tile .cut { display: block }
.ed { position: absolute; inset: 2px 2px auto auto; display: none } .tile:hover .ed, .tile:focus-within .ed { display: flex } .ed .ico { width: 22px; height: 22px; background: var(--raise) } .ed svg { width: 13px } .sure { position: absolute; inset: 0; min-height: max-content; background: var(--raise); border-radius: 8px; padding: 6px; display: grid; gap: 4px; font-size: 12px; z-index: 1; box-shadow: var(--shadow) }
</style>
