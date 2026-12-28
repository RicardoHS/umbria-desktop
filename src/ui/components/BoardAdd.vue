<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { api } from '../lib/api'
import type { BoardStore } from '../lib/board-store'
import { abs } from '../lib/sanitize'
import { toast } from '../lib/store'
import { look } from '../lib/look'
import { rankBy } from '../lib/util'
import Icon from './Icon.vue'

const p = defineProps<{ s: BoardStore; at: { x: number; y: number } | null }>(), emit = defineEmits<{ close: [] }>()
interface Row { key: string; id: number | string; library: boolean; name: string; type: string; img: string; members: number; used: boolean; count: number; min: number; max: number }
const from = ref<'partida' | 'biblioteca'>('partida'), lists = ref<Record<string, Row[]>>({}), q = ref(''), kind = ref(''), top = ref(60), picked = ref<Row[]>([]), error = ref(''), busy = ref(false)
async function load() {
  const o = from.value
  if (lists.value[o]) return
  error.value = ''
  try {
    const path = `/combates/get-combatientes/${p.s.board.value!.combate_id}?biblioteca=${o === 'biblioteca'}&turno=${p.s.at.value}`
    const d: any[] = o === 'biblioteca' ? (await api.cached(path, 3_600_000)).data : await api.fresh(path)
    const rows: Row[] = d.filter((x) => x.id).map((x) => ({ key: `${o}:${x.id}`, id: x.id, library: o === 'biblioteca', name: x.nombre_simple || x.nombre, type: x.tipo || 'pnj', img: x.avatar, members: x.miembros || 0, used: !!x.ya_en_combate, count: x.tipo === 'pnj' || !x.tipo ? x.cantidad || 1 : 1, min: x.vida_min || 0, max: x.vida_max || 0 }))
    const pjs = rows.filter((x) => x.type === 'pj')
    if (pjs.length) rows.unshift({ key: 'partida:grupo', id: 'grupo', library: false, name: 'Todos los personajes jugadores', type: 'grupo', img: '', members: pjs.length, used: pjs.every((x) => x.used), count: 1, min: 0, max: 0 })
    lists.value[o] = rows
  } catch (e: any) { error.value = e.message }
}
onMounted(load); watch(from, () => { top.value = 60; load() }); watch([q, kind], () => { top.value = 60 })
const shown = computed(() => rankBy((lists.value[from.value] ?? []).filter(x => (from.value === 'biblioteca' || !kind.value || x.type === kind.value) && !(x.type === 'grupo' && !x.members)), q.value, x => x.name, undefined, undefined, look.scene.approximate))
function toggle(x: Row) { const i = picked.value.findIndex((y) => y.key === x.key); if (i < 0) picked.value.push({ ...x }); else if (x.type === 'pnj') picked.value[i].count = Math.min(100, picked.value[i].count + 1) }
const whole = (v: unknown) => Number.isInteger(v) && (v as number) >= 0
const bad = (x: Row) => (x.type !== 'pnj' ? '' : !whole(x.count) || x.count < 1 || x.count > 100 ? 'La cantidad va de 1 a 100.' : !whole(x.min) || !whole(x.max) ? 'La vida son números enteros.' : x.min > x.max ? 'La vida mínima no puede superar a la máxima.' : '')
const total = computed(() => picked.value.reduce((a, x) => a + (x.type === 'pnj' ? Number(x.count) || 0 : x.type === 'grupo' ? x.members || 1 : 1), 0))
async function ok() {
  if (!picked.value.length || picked.value.some(bad)) return
  busy.value = true
  const r = await p.s.add(picked.value.map((x) => (x.type === 'pnj' ? x : { ...x, count: 1, min: 0, max: 0 })), p.at)
  busy.value = false
  if (r) { if (r.omitidos?.length) toast(`Ya estaban y no se han repetido: ${r.omitidos.length}.`); emit('close') }
}
</script>
<template>
  <div class="veil" @mousedown.self="emit('close')" @keydown.esc="emit('close')"><div class="modal" role="dialog" aria-modal="true" aria-label="Añadir figuras" style="width: min(760px, 94vw)">
    <h2>{{ at ? 'Añadir figuras en esa casilla' : 'Añadir figuras' }}</h2>
    <div class="row"><div class="seg"><button v-for="[k, t] in ([['partida', 'De la partida'], ['biblioteca', 'Mi biblioteca']] as const)" :key="k" :class="{ on: from === k }" style="padding-inline: 12px" @click="from = k">{{ t }}</button></div><input v-model="q" type="search" class="field grow" placeholder="Buscar por nombre" aria-label="Buscar por nombre" @vue:mounted="$event.el.focus()" /><select v-if="from === 'partida'" v-model="kind" class="field" aria-label="Tipo"><option value="">Todos</option><option value="pj">Jugadores</option><option value="pnj">No jugadores</option><option value="grupo">Grupos</option></select></div>
    <p v-if="error" class="note">{{ error }} <button class="btn quiet" @click="load">Reintentar</button></p><p v-else-if="!lists[from]" class="empty">Cargando personajes…</p><p v-else-if="!shown.length" class="empty">{{ q ? 'Nadie coincide con la búsqueda.' : 'No hay personajes aquí.' }}</p>
    <div class="who"><button v-for="x in shown.slice(0, top)" :key="x.key" class="sc" :class="{ on: picked.some((y) => y.key === x.key) }" :disabled="x.used" :title="x.used ? 'Ya está en el tablero' : ''" @click="toggle(x)"><img v-if="x.img" class="av s" :src="abs(x.img)" alt="" loading="lazy" /><Icon v-else n="user" /><span class="grow cut">{{ x.name }}<small style="display: block">{{ x.used ? 'Ya está' : x.type === 'pj' ? 'Jugador' : x.type === 'grupo' ? `${x.members} miembros` : 'No jugador' }}</small></span></button></div>
    <button v-if="shown.length > top" class="btn quiet" @click="top += 120">Ver más ({{ shown.length - top }})</button>
    <div v-if="picked.length" class="list"><div v-for="x in picked" :key="x.key" style="flex-wrap: wrap"><strong class="grow cut">{{ x.name }}</strong><template v-if="x.type === 'pnj'"><label class="row soft">Cantidad<input v-model.number="x.count" type="number" min="1" max="100" class="field n" /></label><label class="row soft">Vida, de<input v-model.number="x.min" type="number" min="0" class="field n" /></label><label class="row soft">a<input v-model.number="x.max" type="number" min="0" class="field n" /></label></template><button class="ico" :aria-label="`No añadir ${x.name}`" title="Quitar de la lista" @click="picked = picked.filter((y) => y !== x)"><Icon n="x" /></button><span v-if="bad(x)" style="color: var(--bad); width: 100%">{{ bad(x) }}</span></div></div>
    <div class="row" style="margin-top: 16px"><span class="grow hint">La vida de cada figura se reparte al azar entre los dos valores.</span><button class="btn quiet" @click="emit('close')">Cancelar</button><button class="btn main" :disabled="busy || !picked.length || picked.some((x) => !!bad(x))" @click="ok">{{ busy ? 'Añadiendo…' : `Añadir ${total || ''}` }}</button></div>
  </div></div>
</template>
<style scoped>.who { display: grid; grid-template-columns: repeat(auto-fill, minmax(200px, 1fr)); gap: 2px; margin: 12px 0; max-height: 32vh; overflow: auto } .who .sc { color: var(--text) } .n { width: 64px }</style>
