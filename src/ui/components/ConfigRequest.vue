<script setup lang="ts">
import { ref } from 'vue'
import { act } from '../lib/api'
import { plain } from '../lib/game'

/** Petición de plaza o pase VIP dentro de un mensaje privado: la acepta o rechaza la dirección. */
const p = defineProps<{ message: number; request: any }>()
const now = ref<any>(p.request), busy = ref(false), error = ref('')
async function answer(accion: string) {
  if (busy.value) return
  busy.value = true; error.value = ''
  try { const r = await act('game.answerRequest', p.message, accion); now.value = r?.peticion ?? { ...now.value, acciones: [] } } catch (e: any) { error.value = e.message } finally { busy.value = false }
}
</script>
<template>
  <div class="note"><p v-if="now.texto">{{ plain(now.texto) }}</p><p v-if="now.aviso" class="hint">{{ plain(now.aviso) }}</p>
    <div v-if="now.acciones?.length" class="row" style="margin-top: 8px"><button v-for="a in now.acciones" :key="a.accion" class="btn" :disabled="busy" @click="answer(a.accion)">{{ a.etiqueta }}</button></div>
    <p v-if="error" role="alert">{{ error }}</p></div>
</template>
