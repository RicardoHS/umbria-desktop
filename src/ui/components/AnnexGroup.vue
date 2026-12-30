<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { act, api } from '../lib/api'
import PlayModal from './PlayModal.vue'

/** Crea una carpeta a partir de un grupo de personajes o de un grupo de la ficha. `folder` 0 es la raíz. */
const p = defineProps<{ root: number; folder: number; into: string; kind: 'ficha' | 'personajes' }>()
const emit = defineEmits<{ close: []; done: [id: number] }>()
const data = ref<any[] | null>(null), model = ref(0), group = ref(0), title = ref(''), typed = ref(false), error = ref(''), busy = ref(false)
onMounted(async () => {
  try {
    const d = await api.fresh(`/info/${p.folder ? `carpeta/${p.folder}` : `ppal/${p.root}`}?accion=grupos_${p.kind}`)
    data.value = (p.kind === 'ficha' ? d.modelos : d.grupos) ?? []
    if (p.kind === 'ficha' && data.value!.length === 1) model.value = data.value![0].id
  } catch (e: any) { error.value = e.message; data.value = [] }
})
const pages = computed<any[]>(() => data.value?.find((m) => m.id === model.value)?.paginas ?? [])
const NAME: Record<string, string> = { C: 'Campos', L: 'Lista', F: 'Fichas' }
const pick = (g: any) => { group.value = g.id; if (!typed.value) title.value = g.titulo }
async function save() {
  if (busy.value || !group.value) return
  busy.value = true; error.value = ''
  try { emit('done', (await act('play.addGroup', p.root, p.folder, p.kind, group.value, title.value.trim())).id) } catch (e: any) { error.value = e.message } finally { busy.value = false }
}
</script>
<template>
  <PlayModal :title="kind === 'ficha' ? 'Lista para fichas' : 'Grupo de personajes'" @close="emit('close')"><form @submit.prevent="save">
    <p class="soft">{{ kind === 'ficha' ? 'Guarda aquí equipo, armas o conjuros y cópialos después a la ficha de quien quieras.' : 'Crea una carpeta con todos los personajes de un grupo de la partida.' }} {{ into ? `Se añadirá dentro de «${into}».` : '' }}</p>
    <p v-if="!data" class="soft" role="status">Cargando…</p>
    <p v-else-if="!data.length && !error" class="soft">{{ kind === 'ficha' ? 'La partida no tiene modelos de ficha.' : 'La partida no tiene grupos de personajes.' }}</p>
    <label v-if="kind === 'personajes' && data?.length" class="f">Grupo<select v-model="group" class="field" required><option :value="0" disabled>Elige un grupo</option><option v-for="g in data" :key="g.id" :value="g.id">{{ g.titulo }}</option></select></label>
    <template v-if="kind === 'ficha' && data?.length">
      <label class="f">Modelo de ficha<select v-model="model" class="field" @change="group = 0"><option :value="0" disabled>Elige un modelo</option><option v-for="m in data" :key="m.id" :value="m.id">{{ m.descripcion }}</option></select></label>
      <div v-if="pages.length" class="pg"><fieldset v-for="x in pages" :key="x.id"><legend>{{ x.titulo }}</legend><label v-for="g in x.grupos" :key="g.id" class="c"><input :checked="group === g.id" type="radio" name="grupo" @change="pick(g)" /><span>{{ g.titulo || 'Sin título' }}<small class="soft">{{ NAME[g.tipo] ?? 'Grupo' }}{{ g.oculto ? ', oculto' : '' }}{{ g.campos?.length ? `: ${g.campos.join(', ')}` : '' }}</small></span></label></fieldset></div>
      <label v-if="group" class="f">Nombre de la carpeta<input v-model="title" class="field" maxlength="250" required @input="typed = true" /></label>
    </template>
    <p v-if="error" class="note" role="alert">{{ error }}</p>
    <div class="row"><button class="btn main" :disabled="busy || !group || (kind === 'ficha' && !title.trim())">{{ busy ? 'Creando…' : 'Crear' }}</button><button type="button" class="btn quiet" @click="emit('close')">Cancelar</button></div>
  </form></PlayModal>
</template>
<style scoped>.pg { display: grid; gap: 10px; max-height: 38vh; overflow: auto } fieldset { border: 0; padding: 0; margin: 0; display: grid; gap: 6px } legend { font-size: 12.5px; font-weight: 600; color: var(--soft); padding: 0 0 4px } small { display: block }</style>
