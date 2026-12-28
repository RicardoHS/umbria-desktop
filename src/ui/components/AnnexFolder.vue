<script setup lang="ts">
import { ref } from 'vue'
import { act } from '../lib/api'
import PlayModal from './PlayModal.vue'

/** Nombre y permisos de una carpeta. `inherited`: ya la limita una carpeta superior. */
const p = defineProps<{ root: number; folder: any; people: { text: string; value: number }[]; inherited?: boolean }>()
const emit = defineEmits<{ close: []; done: [any] }>()
const f = ref(JSON.parse(JSON.stringify({ destinatarios: [], administradores: [], ...p.folder }))), error = ref(''), busy = ref(false)
const flip = (k: 'destinatarios' | 'administradores', id: number) => { f.value[k] = f.value[k].includes(id) ? f.value[k].filter((x: number) => x !== id) : [...f.value[k], id] }
async function save() {
  busy.value = true; error.value = ''
  const { carpetas, items, orden_contenido, ...data } = f.value
  try { emit('done', await act('play.saveFolder', p.root, { ...data, titulo: data.titulo.trim() })) } catch (e: any) { error.value = e.message } finally { busy.value = false }
}
</script>
<template>
  <PlayModal :title="folder.id ? 'Editar carpeta' : 'Nueva carpeta'" @close="emit('close')"><form @submit.prevent="save">
    <label class="f">Nombre<input v-model="f.titulo" class="field" maxlength="250" required /></label>
    <p v-if="inherited" class="note" style="margin: 0">Solo la ve quien puede abrir la carpeta que la contiene.</p>
    <template v-else>
      <label class="c"><input v-model="f.publica" type="checkbox" /><span>Pública <small class="soft">{{ f.primaria ? 'La ve cualquier visitante de la partida.' : 'La ve quien pueda abrir las carpetas superiores.' }}</small></span></label>
      <label v-if="f.primaria && !f.publica" class="c"><input v-model="f.vips" type="checkbox" />La ven también los invitados (VIP)</label>
      <fieldset v-if="!f.publica"><legend>Personajes que pueden abrirla</legend><div class="chips"><button v-for="x in people" :key="x.value" type="button" class="chip" :class="{ on: f.destinatarios.includes(x.value) }" :aria-pressed="f.destinatarios.includes(x.value)" @click="flip('destinatarios', x.value)">{{ x.text }}</button><span v-if="!people.length" class="soft">La partida no tiene personajes jugadores.</span></div></fieldset>
      <fieldset v-if="people.length"><legend>Personajes que pueden cambiarla</legend><div class="chips"><button v-for="x in people" :key="x.value" type="button" class="chip" :class="{ on: f.administradores.includes(x.value) }" :aria-pressed="f.administradores.includes(x.value)" @click="flip('administradores', x.value)">{{ x.text }}</button></div></fieldset>
    </template>
    <p v-if="error" class="note" role="alert">{{ error }}</p>
    <div class="row"><button class="btn main" :disabled="busy">Guardar</button><button type="button" class="btn quiet" @click="emit('close')">Cancelar</button></div>
  </form></PlayModal>
</template>
<style scoped>fieldset { border: 0; padding: 0; margin: 0 } legend { font-weight: 500; padding: 0; margin-bottom: 6px }</style>
