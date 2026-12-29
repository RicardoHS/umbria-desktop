<script setup lang="ts">
import { defineAsyncComponent, ref } from 'vue'
import { act, api } from '../lib/api'
import { download } from '../lib/game'
import { deadline, modelName } from '../lib/sheet-move'
import { attempt, toast } from '../lib/store'
import PlayModal from './PlayModal.vue'

/** El modelo de este personaje tiene una versión nueva: se prueba, se guarda una copia y se cambia. */
const p = defineProps<{ id: number; name: string; game: number; move: any }>()
const emit = defineEmits<{ done: [] }>()
const Sheet = defineAsyncComponent(() => import('./Sheet.vue'))
const asking = ref(false), lost = ref<{ campo: string; valor: string }[] | null>(null), busy = ref(''), error = ref(''), trial = ref(0)
async function ask() {
  asking.value = true; lost.value = null; error.value = ''
  try { lost.value = (await api.fresh(`/api/fichas/personaje/migracion/${p.id}/perdidas`)).perdidos ?? [] } catch (e: any) { error.value = e.message }
}
async function go(how: 'migrar' | 'probar') {
  if (busy.value) return
  busy.value = how; error.value = ''
  try {
    const r = await act('game.moveCharacter', p.id, how)
    if (how === 'probar') { if (!r?.personaje_id) throw new Error('La web no ha preparado la prueba.'); trial.value = r.personaje_id } else { asking.value = false; toast('El personaje ya usa la ficha nueva.'); emit('done') }
  } catch (e: any) { if (asking.value) error.value = e.message; else toast(e.message, true) } finally { busy.value = '' }
}
async function save() { busy.value = 'copia'; const r = await attempt(act('game.exportCharacter', p.game, p.id)); busy.value = ''; if (r) { download(p.name, r); toast('Copia guardada en la carpeta de descargas.') } }
</script>
<template>
  <div class="note"><p><strong>Hay una versión nueva de esta ficha.</strong> {{ deadline(move) }}</p>
    <div class="row" style="margin-top: 8px; flex-wrap: wrap"><button class="btn" :disabled="!!busy" @click="ask">Pasar a la nueva…</button><button class="btn quiet" :disabled="!!busy" @click="go('probar')">{{ busy === 'probar' ? 'Preparando…' : 'Ver cómo quedaría' }}</button></div></div>
  <PlayModal v-if="asking" title="Pasar a la ficha nueva" @close="asking = false">
    <p><strong>{{ name }}</strong> pasará a {{ modelName(move) }}. No se puede volver a la anterior.</p>
    <p v-if="!lost && !error" class="soft" role="status">Comprobando los datos…</p>
    <template v-if="lost?.length"><p>Se perderán estos datos, que no caben en la ficha nueva:</p><ul tabindex="0"><li v-for="(x, i) in lost" :key="i"><strong>{{ x.campo }}:</strong> {{ x.valor }}</li></ul></template><p v-else-if="lost">Se conservan todos los datos.</p>
    <p v-if="error" class="note" role="alert">{{ error }}</p>
    <div class="row"><button class="btn main" :disabled="!!busy || !lost" @click="go('migrar')">{{ busy === 'migrar' ? 'Cambiando…' : 'Pasar a la nueva' }}</button><button v-if="game" class="btn" :disabled="!!busy" @click="save">Guardar antes una copia</button><button class="btn quiet" @click="asking = false">Cancelar</button></div>
  </PlayModal>
  <PlayModal v-if="trial" title="Así quedaría" wide @close="trial = 0"><p class="note">Es una copia para probar: lo que cambies aquí no afecta a {{ name }}.</p><Sheet :id="trial" :game="game" @close="trial = 0" /></PlayModal>
</template>
<style scoped>ul { max-height: 200px; overflow-y: auto; margin: 6px 0 12px; padding-left: 20px } .modal p { margin-bottom: 10px }</style>
