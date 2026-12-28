<script setup lang="ts">
import { reactive, ref } from 'vue'
import { change, DESTS, type Link, type Open } from '../lib/autorol'
import { text } from '../lib/sanitize'
import AutorolPick from './AutorolPick.vue'
import Editor from './Editor.vue'

const p = defineProps<{ link: Link; st: Open; scene: number }>(), emit = defineEmits<{ saved: [Link]; close: [] }>()
const f = reactive({ texto: p.link.texto, tipo: p.link.destino.tipo || 'E', to: Number(p.link.destino.id) || 0, ancho: p.link.ancho || 12, frame: p.link.frame || p.st.story.value?.frames?.[0]?.codigo || '', siempreVisible: p.link.siempreVisible, test: p.link.test })
const busy = ref(false), error = ref('')
async function save() {
  if (busy.value) return
  if (!text(f.texto) && !/<img/i.test(f.texto)) { error.value = 'Escribe el texto de la decisión.'; return }
  if (f.tipo === 'E' && !f.to) { error.value = 'Elige a qué escena lleva.'; return }
  busy.value = true; error.value = ''
  try {
    const r = await change('saveLink', { ...p.link, ...f, destino: { tipo: f.tipo, id: f.tipo === 'E' ? f.to : 0 } })
    if (!r?.enlace) throw new Error('La web no ha confirmado el enlace.')
    emit('saved', r.enlace)
  } catch (e: any) { error.value = e.message } finally { busy.value = false }
}
</script>
<template>
  <form class="lk" @submit.prevent="save" @keydown.esc.stop="emit('close')">
    <Editor v-model="f.texto" compact placeholder="Lo que decide quien juega" label="Texto de la decisión" @submit="save" />
    <div class="two"><label class="f">Lleva a<select v-model="f.tipo" class="field"><option v-for="[k, t] in DESTS" :key="k" :value="k">{{ t }}</option></select></label><div v-if="f.tipo === 'E'" class="f grow"><span>Escena</span><AutorolPick v-model="f.to" :scenes="st.graph.value?.escenas ?? []" label="Escena de destino" /></div><p v-else class="hint grow">{{ { N: 'Se crea una escena con el texto de la decisión como título.', X: 'Vuelve a mostrar la escena en la que está.', G: 'Vuelve a la última escena marcada como punto de guardado.', R: 'Vuelve a la última escena marcada como punto de retorno.' }[f.tipo] }}</p></div>
    <details><summary>Más opciones</summary><div class="two"><label class="f">Ancho: {{ f.ancho === 12 ? 'toda la fila' : `${f.ancho} de 12` }}<input v-model.number="f.ancho" type="range" min="1" max="12" /></label><label v-if="(st.story.value?.frames?.length ?? 0) > 1" class="f">Se abre en el marco<select v-model="f.frame" class="field"><option v-for="x in st.story.value!.frames" :key="x.id" :value="x.codigo">{{ x.codigo }}</option></select></label></div>
      <label class="c"><input v-model="f.siempreVisible" type="checkbox" />Se ve aunque no se cumplan sus condiciones, pero sin poder elegirse</label><label class="c"><input v-model="f.test" type="checkbox" />Solo aparece al hacer pruebas</label></details>
    <p v-if="error" class="note" role="alert" style="color: var(--bad)">{{ error }}</p>
    <div class="row"><button class="btn main" :disabled="busy">{{ busy ? 'Guardando…' : 'Guardar enlace' }}</button><button type="button" class="btn quiet" @click="emit('close')">Cancelar</button></div>
  </form>
</template>
<style scoped>.lk { display: grid; gap: 8px; border: 1px solid var(--accent); border-radius: 10px; padding: 8px 12px 12px; background: var(--main) } .lk :deep(.edit) { min-height: 48px; font-size: 15px } .two { display: flex; gap: 12px; align-items: flex-end; flex-wrap: wrap } .f { display: grid; gap: 4px; font-weight: 500 } .f :deep(.field) { font-weight: 400 } .f.grow { min-width: 220px } summary { cursor: pointer; color: var(--soft) } details[open] { display: grid; gap: 8px } details .c { margin-top: 8px }</style>
