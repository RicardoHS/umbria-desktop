<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import { act, api } from '../lib/api'
import { abs } from '../lib/sanitize'
import { toast } from '../lib/store'
import { look } from '../lib/look'
import { rankBy } from '../lib/util'
import Icon from './Icon.vue'
import PlayModal from './PlayModal.vue'

/** Elegir quién entra en el combate: personajes y grupos de la partida, o de la biblioteca propia. */
const p = defineProps<{ combat: number; turn: number }>()
const emit = defineEmits<{ close: []; done: [] }>()
const library = ref(false), rows = ref<any[] | null>(null), error = ref(''), q = ref(''), busy = ref(false)
const picked = reactive(new Map<string, any>())
watch(library, async (v) => {
  rows.value = null; error.value = ''
  try {
    const r = await api.fresh(`/combates/get-combatientes/${p.combat}?biblioteca=${v}&turno=${p.turn}`)
    if (library.value !== v) return
    rows.value = (!v && r.some((x: any) => x.tipo === 'pj') ? [{ id: 'grupo', nombre_simple: 'Todos los personajes jugadores', tipo: 'grupo' }] : []).concat(r)
  } catch (e: any) { error.value = e.message }
}, { immediate: true })
const key = (x: any) => `${library.value ? 'b' : 'p'}${x.id}`
const shown = computed(() => rankBy(rows.value ?? [], q.value, x => x.nombre_simple ?? x.nombre, undefined, undefined, look.scene.approximate))
const toggle = (x: any) => { const k = key(x); picked.has(k) ? picked.delete(k) : picked.set(k, { id: x.id, name: x.nombre_simple ?? x.nombre, npc: x.tipo === 'pnj', library: library.value, count: 1, min: x.vida_min || 0, max: x.vida_max || 0 }) }
async function save() {
  busy.value = true; error.value = ''
  try {
    const r = await act('play.addFighters', p.combat, p.turn, [...picked.values()].map((x) => ({ ...x, count: x.npc ? x.count : 1, min: x.npc ? Math.min(x.min, x.max) : 0, max: x.npc ? x.max : 0 })))
    if (r?.omitidos?.length) toast('Algunos ya estaban en el combate y no se han repetido.')
    else if (r?.mensaje && r.mensaje !== 'Ok') toast(r.mensaje)
    emit('done')
  } catch (e: any) { error.value = e.message } finally { busy.value = false }
}
</script>
<template>
  <PlayModal title="Añadir combatientes" @close="emit('close')">
    <div class="row"><div class="seg"><button :class="{ on: !library }" @click="library = false">De la partida</button><button :class="{ on: library }" @click="library = true">Mi biblioteca</button></div><input v-model="q" class="field grow" type="search" placeholder="Buscar" aria-label="Buscar combatientes" /></div>
    <p v-if="error" class="note" role="alert">{{ error }}</p><p v-else-if="!rows" class="soft" style="margin-top: 12px">Cargando personajes…</p>
    <div class="list who"><button v-for="x in shown" :key="x.id" :aria-pressed="picked.has(key(x))" :disabled="x.disabled" @click="toggle(x)">
      <span class="box" :class="{ on: picked.has(key(x)) }"><Icon v-if="picked.has(key(x))" n="check" /></span><img v-if="x.avatar" class="av s" :src="abs(x.avatar)" alt="" loading="lazy" /><Icon v-else n="user" />
      <span class="grow cut">{{ x.nombre_simple ?? x.nombre }}</span><span v-if="x.ya_en_combate" class="soft">Ya está</span><span class="soft">{{ x.tipo === 'grupo' ? 'Grupo' : x.tipo === 'pj' ? 'Jugador' : '' }}</span></button></div>
    <p v-if="rows && !shown.length" class="empty">{{ q ? 'Nadie con ese nombre.' : 'No hay personajes que añadir.' }}</p>
    <form v-if="picked.size" @submit.prevent="save">
      <div class="pick"><div v-for="[k, x] in picked" :key="k" class="row"><span class="grow cut">{{ x.name }}</span>
        <template v-if="x.npc"><label class="c">Copias<input v-model.number="x.count" class="field" type="number" min="1" max="100" required /></label><label class="c" title="Cada copia recibe una vida al azar entre las dos cifras">Vida<input v-model.number="x.min" class="field" type="number" min="0" aria-label="Vida mínima" required />a<input v-model.number="x.max" class="field" type="number" min="0" aria-label="Vida máxima" required /></label></template>
        <button type="button" class="ico" :aria-label="`Quitar ${x.name}`" title="Quitar" @click="picked.delete(k)"><Icon n="x" /></button></div></div>
      <div class="row"><button class="btn main" :disabled="busy">{{ busy ? 'Añadiendo…' : 'Añadir al combate' }}</button><button type="button" class="btn quiet" @click="emit('close')">Cancelar</button></div>
    </form>
  </PlayModal>
</template>
<style scoped>.who { max-height: 34vh; overflow: auto } .who > button { padding: 7px 12px } .box { width: 18px; height: 18px; border: 1.5px solid var(--faint); border-radius: 5px; display: grid; place-items: center } .box.on { background: var(--accent); color: var(--on-accent); border-color: var(--accent) } .box svg { width: 13px } form { margin-top: 14px } .pick { display: grid; gap: 6px } .pick .field { width: 68px; padding: 4px 6px } .seg button { padding-inline: 12px }</style>
