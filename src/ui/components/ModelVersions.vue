<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { act, api } from '../lib/api'
import { count, modelName, reach, state } from '../lib/sheet-move'
import { attempt, toast } from '../lib/store'
import PlayModal from './PlayModal.vue'

/** Copias de un modelo y paso de todos sus personajes a una de ellas. */
const p = defineProps<{ id: number; dirty: boolean }>()
const emit = defineEmits<{ role: [string]; changed: [] }>()
const d = ref<any>(null), error = ref(''), next = ref<any>(null), before = ref<any>(null), stopping = ref(false), busy = ref(false), bad = ref('')
const move = computed(() => d.value?.migracion ?? null), clones = computed<any[]>(() => d.value?.clones ?? [])
async function load() {
  error.value = ''
  try { d.value = await api.fresh(`/api/fichas/modelo/relaciones/${p.id}`); emit('role', d.value?.migracion?.papel ?? '') } catch (e: any) { error.value = e.message }
}
watch(() => p.id, load, { immediate: true })
async function choose(c: any) {
  next.value = c; before.value = null; bad.value = ''
  try { const r = await api.fresh(`/api/fichas/modelo/migracion/previo/${p.id}/${c.id}`); if (next.value === c) before.value = r } catch (e: any) { bad.value = e.message }
}
async function send(name: string, ...a: unknown[]) {
  if (busy.value) return
  busy.value = true; bad.value = ''
  try { await act(name, ...a); next.value = null; stopping.value = false; toast(name.endsWith('startMove') ? 'Migración en marcha. La web avisará a quienes usan la ficha.' : 'Migración cancelada.'); await attempt(load()); emit('changed') } catch (e: any) { bad.value = e.message } finally { busy.value = false }
}
</script>
<template>
  <p v-if="error" class="note" role="alert">{{ error }} <button class="btn quiet" @click="load">Reintentar</button></p>
  <p v-else-if="!d" class="soft" role="status">Mirando sus versiones…</p>
  <template v-else>
    <div v-if="move" class="note"><p>{{ state(move) }}</p><button v-if="move.puedeCancelar" class="btn danger" style="margin-top: 8px" @click="stopping = true; bad = ''">Cancelar la migración…</button></div>
    <p v-if="d.original" class="soft">Es una copia de {{ modelName(d.original) }}.</p>
    <p v-if="!clones.length" class="hint">Nadie ha copiado este modelo. Para pasar sus personajes a otra versión, duplícalo desde la lista, cambia la copia y vuelve aquí.</p>
    <table v-else><thead><tr><th>Copia</th><th>Versión</th><th>De</th><th>Personajes</th><th /></tr></thead><tbody>
      <tr v-for="c in clones" :key="c.id"><td>{{ c.descripcion || 'Ficha privada' }}</td><td>{{ c.version || '—' }}</td><td>{{ c.username || '—' }}</td><td>{{ (c.personajes ?? 0).toLocaleString('es') }}</td><td><button v-if="c.puedeSerNueva" class="btn quiet" @click="choose(c)">Pasar los personajes a esta…</button></td></tr></tbody></table>
  </template>
  <PlayModal v-if="next" title="Pasar los personajes a otra versión" @close="next = null">
    <p>Se avisará a quienes usan esta ficha: tendrán 30 días para pasar sus personajes a {{ modelName(next) }}. Después, la web lo hará sola.</p>
    <p v-if="!before && !bad" class="soft" role="status">Calculando a cuántos afecta…</p>
    <template v-if="before"><p>{{ reach(before) }}</p>
      <template v-if="before.perdidos?.length"><p><strong>Datos que se perderán</strong> porque la ficha nueva no los tiene:</p><ul tabindex="0"><li v-for="x in before.perdidos" :key="x.campo">{{ x.campo }}: {{ count(x.personajes, 'personaje', 'personajes') }}</li></ul></template>
      <p v-else>Todos los campos con datos existen en la ficha nueva.</p>
      <p v-if="before.cambianTipo?.length"><strong>Cambian de tipo</strong> y pueden perder los valores que no encajen: {{ before.cambianTipo.join(', ') }}.</p>
      <p class="hint">Hasta que termine, esta ficha no se podrá cambiar, borrar ni duplicar, y en la nueva no se podrán borrar campos.</p></template>
    <p v-if="dirty" class="note" role="alert">Tienes cambios sin guardar. Guárdalos o descártalos antes de empezar.</p><p v-if="bad" class="note" role="alert">{{ bad }}</p>
    <div class="row"><button class="btn main" :disabled="busy || dirty || !before" @click="send('game.startMove', id, next.id)">{{ busy ? 'Empezando…' : 'Avisar y empezar' }}</button><button class="btn quiet" @click="next = null">Cancelar</button></div>
  </PlayModal>
  <PlayModal v-if="stopping && move" title="Cancelar la migración" @close="stopping = false">
    <p>Las dos fichas vuelven a su estado anterior y se avisa a quienes las usan.</p>
    <p v-if="move.migrados"><strong>Se pierde lo que se haya cambiado después de migrar</strong> en {{ count(move.migrados, 'personaje', 'personajes') }}, que {{ move.migrados === 1 ? 'recupera' : 'recuperan' }} la ficha antigua.</p>
    <p class="hint">Los personajes creados directamente con la ficha nueva se quedan en ella.</p>
    <p v-if="dirty" class="note" role="alert">Tienes cambios sin guardar. Guárdalos o descártalos antes.</p><p v-if="bad" class="note" role="alert">{{ bad }}</p>
    <div class="row"><button class="btn danger" :disabled="busy || dirty" @click="send('game.stopMove', move.id)">{{ busy ? 'Cancelando…' : 'Cancelar la migración' }}</button><button class="btn quiet" @click="stopping = false">Seguir migrando</button></div>
  </PlayModal>
</template>
<style scoped>table { border-collapse: collapse; width: 100% } th { text-align: left; font-weight: 500; color: var(--soft) } th, td { padding: 6px 10px 6px 0; border-bottom: 1px solid var(--line) } ul { max-height: 180px; overflow-y: auto; margin: 6px 0; padding-left: 20px } .modal p { margin-bottom: 10px }</style>
