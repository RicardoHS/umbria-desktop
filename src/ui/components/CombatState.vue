<script setup lang="ts">
import { computed, ref } from 'vue'
import { act } from '../lib/api'
import { attempt } from '../lib/store'
import Icon from './Icon.vue'
import PlayAsk from './PlayAsk.vue'

/** Estados de un combatiente: los de la partida o uno escrito a mano, con duración en turnos. */
const p = defineProps<{ action: any; states: any[]; turn: number }>()
const emit = defineEmits<{ done: [any[]] }>()
const f = ref<{ id: number; source: number; name: string; turns: number } | null>(null), busy = ref(false)
const free = computed(() => p.states.filter((s) => !p.action.estados.some((x: any) => x.estado_origen_id === s.id)))
const edit = (s: any) => { f.value = { id: s.id, source: s.estado_origen_id || 0, name: s.descripcion, turns: s.duracion || (s.turno_final ? s.turno_final - s.turno_inicial + 1 : 0) } }
const pick = (id: number) => { const s = p.states.find((x) => x.id === id); f.value!.source = id; if (s) { f.value!.turns = s.duracion_estandar || 0; f.value!.name = '' } }
async function run(k: () => Promise<any[]>) { busy.value = true; const r = await attempt(k()); busy.value = false; if (r) { emit('done', r); f.value = null } }
const save = () => run(async () => {
  const r = await act('play.setState', p.action.id, p.turn, { ...f.value, name: f.value!.name.trim() })
  if (!r?.accion?.estados) throw new Error(r?.mensaje || 'No se ha podido guardar el estado.')
  return r.accion.estados
})
const drop = (id: number) => run(async () => { await act('play.delState', id); return p.action.estados.filter((s: any) => s.id !== id) })
</script>
<template>
  <div class="st">
    <div class="chips"><span class="soft">Estados</span>
      <button v-for="s in action.estados" :key="s.id" type="button" class="chip" :class="{ on: f?.id === s.id }" :title="`Cambiar ${s.descripcion}`" @click="edit(s)">{{ s.descripcion }}</button>
      <button type="button" class="chip" :aria-expanded="!!f && !f.id" @click="f = { id: 0, source: 0, name: '', turns: 0 }"><Icon n="plus" />Añadir</button>
    </div>
    <form v-if="f" class="row" @submit.prevent="save">
      <template v-if="!f.id"><select v-if="free.length" class="field" aria-label="Estado" :value="f.source" @change="pick(Number(($event.target as HTMLSelectElement).value))"><option :value="0">Otro…</option><option v-for="s in free" :key="s.id" :value="s.id">{{ s.descripcion }}</option></select>
        <input v-if="!f.source" v-model="f.name" class="field name" maxlength="250" placeholder="Nombre del estado" aria-label="Nombre del estado" required /></template>
      <label class="c soft">Turnos<input v-model.number="f.turns" class="field num" type="number" min="0" max="999" title="0: hasta que se quite" /></label>
      <button class="btn main" :disabled="busy">Guardar</button>
      <PlayAsk v-if="f.id" quiet label="Quitar" :ask="`¿Quitar ${f.name}?`" yes="Quitar" :disabled="busy" @yes="drop(f.id)" /><button type="button" class="btn quiet" @click="f = null">Cancelar</button>
    </form>
  </div>
</template>
<style scoped>.st { display: grid; gap: 8px } form { flex-wrap: wrap } .name { width: 150px } .num { width: 64px } .chip svg { width: 13px; height: 13px }</style>
