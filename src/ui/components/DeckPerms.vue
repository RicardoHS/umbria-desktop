<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { act, api } from '../lib/api'
import PlayModal from './PlayModal.vue'

const p = defineProps<{ id: number }>()
const emit = defineEmits<{ close: []; done: [any] }>()
const d = ref<any>(null), error = ref(''), busy = ref(false)
const WHAT = [['ve', 'Ver el mazo'], ['sacar', 'Robar'], ['descartes', 'Ver y usar los descartes'], ['devolver', 'Devolver cartas'], ['barajar', 'Barajar']] as const
const load = async () => { error.value = ''; try { d.value = await api.fresh(`/mazos/api/mazo/${p.id}/permisos`) } catch (e: any) { error.value = e.message } }
onMounted(load)
/** Quien no tiene permisos propios sigue los generales hasta que se le cambie uno. */
function set(u: any, k: string, v: boolean) { u.permisos = { ...(u.permisos ?? d.value.defecto), [k]: v } }
async function save() {
  busy.value = true; error.value = ''
  const only = (x: any) => Object.fromEntries(WHAT.map(([k]) => [k, !!x[k]]))
  try {
    const r = await act('play.pilePerms', p.id, { visibilidad: d.value.visibilidad, defecto: { ...only(d.value.defecto), usuario_id: null }, usuarios: d.value.usuarios.filter((u: any) => u.permisos).map((u: any) => ({ ...only(u.permisos), usuario_id: u.usuario_id })) })
    emit('done', r?.mazo)
  } catch (e: any) { error.value = e.message } finally { busy.value = false }
}
</script>
<template>
  <PlayModal title="Permisos del mazo" @close="emit('close')">
    <p v-if="!d && !error" class="soft">Cargando…</p>
    <form v-if="d" @submit.prevent="save">
      <label class="f">Quién ve este mazo<select v-model="d.visibilidad" class="field"><option value="T">Toda la partida</option><option value="U">Solo las personas que marque</option><option value="D">Solo dirección</option></select></label>
      <div v-if="d.visibilidad !== 'D'" class="tb"><table><thead><tr><th /><th v-for="[k, t] in WHAT" :key="k" scope="col">{{ t }}</th></tr></thead><tbody>
        <tr><th scope="row">Todos</th><td v-for="[k, t] in WHAT" :key="k"><input v-model="d.defecto[k]" type="checkbox" :disabled="k === 've'" :aria-label="`Todos: ${t}`" /></td></tr>
        <tr v-for="u in d.usuarios" :key="u.usuario_id"><th scope="row">{{ u.nombre }}<button v-if="u.permisos" type="button" class="btn quiet" title="Volver a los permisos generales" @click="u.permisos = null">Quitar</button></th><td v-for="[k, t] in WHAT" :key="k"><input type="checkbox" :class="{ in: !u.permisos }" :checked="(u.permisos ?? d.defecto)[k]" :disabled="k === 've' && d.visibilidad !== 'U'" :aria-label="`${u.nombre}: ${t}`" @change="set(u, k, ($event.target as HTMLInputElement).checked)" /></td></tr></tbody></table></div>
      <div class="row"><button class="btn main" :disabled="busy">Guardar</button><button type="button" class="btn quiet" @click="emit('close')">Cancelar</button></div>
    </form>
    <p v-if="error" class="note" role="alert">{{ error }} <button v-if="!d" class="btn" @click="load">Reintentar</button></p>
  </PlayModal>
</template>
<style scoped>.tb { overflow-x: auto } table { border-collapse: collapse; width: 100% } th { font-weight: 500; text-align: left; padding: 6px 8px; font-size: 12.5px } thead th { color: var(--soft); text-align: center } td { text-align: center; border-top: 1px solid var(--line) } tbody th { border-top: 1px solid var(--line) } .in { opacity: .5 } th .btn { padding: 1px 6px; margin-left: 4px }</style>
