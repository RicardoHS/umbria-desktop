<script setup lang="ts">
import { computed, ref } from 'vue'
import Icon from './Icon.vue'

const emit = defineEmits<{ pick: [number]; close: [] }>()
const day = (add: number, h: number) => { const d = new Date(); d.setDate(d.getDate() + add); d.setHours(h, 0, 0, 0); return d.getTime() }
const name = (t: number) => new Intl.DateTimeFormat('es', { weekday: 'long', hour: '2-digit', minute: '2-digit' }).format(t)
const quick = computed(() => [['Dentro de una hora', Date.now() + 3_600_000], ['Esta noche', day(0, 21)], ['Mañana por la mañana', day(1, 9)], ['Mañana por la noche', day(1, 21)]].filter(([, t]) => (t as number) > Date.now() + 60_000) as [string, number][])
const pad = (n: number) => String(n).padStart(2, '0'), local = (t: number) => { const d = new Date(t); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}` }
const own = ref(local(day(1, 9))), at = computed(() => Date.parse(own.value)), ok = computed(() => at.value > Date.now())
</script>
<template>
  <div class="later" role="group" aria-label="Enviar más tarde" @keydown.esc.stop="emit('close')">
    <div class="chips"><button v-for="[t, v] in quick" :key="t" type="button" class="chip" :title="name(v)" @click="emit('pick', v)"><Icon n="clock" style="width: 14px" />{{ t }}</button></div>
    <form class="row" @submit.prevent="ok && emit('pick', at)"><input v-model="own" type="datetime-local" class="field" style="width: auto" aria-label="Día y hora" /><button class="btn" :disabled="!ok">Programar</button><button type="button" class="btn quiet" @click="emit('close')">Cancelar</button></form>
    <p class="hint">Umbría Desktop tiene que estar abierta a esa hora; vale con que esté en la bandeja. Si no lo está, saldrá al abrirla.</p>
  </div>
</template>
<style scoped>.later { display: grid; gap: 10px } .chip { background: var(--raise) } .hint { margin: 0 }</style>
