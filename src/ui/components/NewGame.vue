<script setup lang="ts">
import { ref } from 'vue'
import { api } from '../lib/api'
import { attempt, openUrl, state } from '../lib/store'
const title = ref(''), busy = ref(false)
// 11 es «Genérico»; el reglamento definitivo se elige en el paso siguiente, con el resto de opciones.
async function go() { busy.value = true; const id = await attempt(api.createGame(title.value.trim(), 11)); busy.value = false; if (id === undefined) return; state.newGame = false; if (id) openUrl(`/partidas/configurar-partida/${id}?paso=basicos&nuevo=1`, 'Configurar partida') }
</script>
<template><div class="veil" @mousedown.self="state.newGame = false" @keydown.esc="state.newGame = false"><div class="modal" role="dialog" aria-label="Nueva partida"><h2>Nueva partida</h2><form @submit.prevent="go"><label class="f">Título<input v-model="title" class="field" required autofocus @vue:mounted="$event.el.focus()" /></label><p class="hint">Se crea «En preparación», así que nadie la verá todavía. Después elegirás reglamento, plazas y portada.</p><div class="row"><button class="btn main" :disabled="busy">Crear partida</button><button type="button" class="btn quiet" @click="state.newGame = false">Cancelar</button></div></form></div></div></template>
