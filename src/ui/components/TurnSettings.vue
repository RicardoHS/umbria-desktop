<script setup lang="ts">
import { ALERTS } from '../../core/alerts'
import { api } from '../lib/api'
import { state } from '../lib/store'

const a = state.alerts
a.turns ??= { ...ALERTS.turns }
const save = () => api.setPref('alerts', a)
</script>
<template>
  <label class="c"><span class="grow">Recordarme las escenas en las que me toca escribir<br /><small class="hint">Un aviso al día como mucho, con todas juntas.</small></span>
    <select v-if="a.turns.on" v-model.number="a.turns.after" class="field" style="width: auto" aria-label="Cuándo recordarlo" @change="save"><option v-for="n in [1, 2, 3, 5, 7, 14]" :key="n" :value="n">{{ n === 1 ? 'Tras un día' : `Tras ${n} días` }}</option></select>
    <input v-model="a.turns.on" type="checkbox" aria-label="Recordarme las escenas en las que me toca escribir" @change="save" /></label>
</template>
