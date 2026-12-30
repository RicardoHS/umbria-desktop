<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import type { Overlap, Place } from '../../core/types'
import { clock } from '../lib/util'
import Icon from './Icon.vue'

/** Alguien ha publicado mientras escribías: dónde va lo tuyo. */
const p = defineProps<{ overlap: Overlap; many?: boolean; busy?: boolean; cancel?: string }>()
const emit = defineEmits<{ pick: [Place]; cancel: [] }>()
const box = ref<HTMLElement>()
const l = computed(() => p.overlap.publicados), next = computed(() => l.value.findIndex((x) => x.detras))
const inPlace = computed(() => { const prev = l.value[next.value - 1], after = l.value[next.value]; return [prev && `después del de ${prev.nombre}`, after && `antes del de ${after.nombre}`].filter(Boolean).join(' y ') })
const atEnd = computed(() => (l.value.length === 1 ? `después del de ${l.value[0].nombre}` : 'después de todos'))
onMounted(() => box.value?.querySelector('button')?.focus())
</script>
<template>
  <div ref="box" class="ov" role="alertdialog" aria-label="Dónde va tu mensaje" @keydown.esc.stop="emit('cancel')">
    <p><Icon n="clock" /><span><strong>Han publicado mientras escribías.</strong> {{ many ? 'Empezaste la cadena' : 'Empezaste' }} {{ clock(overlap.inicio * 1000) }}. Desde entonces: <template v-for="(x, i) in l" :key="i">{{ i ? ', ' : '' }}{{ x.nombre }} {{ clock(x.publicado * 1000) }}</template>.</span></p>
    <div class="two">
      <button type="button" class="btn" :disabled="busy" @click="emit('pick', 'inicio')"><strong>{{ many ? 'Dejarlos donde les toca' : 'Dejarlo donde le toca' }}</strong><small>{{ inPlace }}</small></button>
      <button type="button" class="btn" :disabled="busy" @click="emit('pick', 'final')"><strong>{{ many ? 'Ponerlos al final' : 'Ponerlo al final' }}</strong><small>{{ atEnd }}</small></button>
      <button type="button" class="btn quiet" :disabled="busy" @click="emit('cancel')">{{ cancel ?? 'Seguir escribiendo' }}</button>
    </div>
  </div>
</template>
<style scoped>
.ov { flex: none; margin: 0 0 8px; padding: 10px 12px; border: 1px solid var(--accent); border-radius: 10px; background: var(--tint) }
.ov p { display: flex; gap: 8px; margin: 0 0 8px } .ov p svg { width: 17px; color: var(--accent); flex: none }
.two { display: flex; flex-wrap: wrap; gap: 6px } .two .btn { flex-direction: column; align-items: flex-start; gap: 1px; text-align: start; white-space: normal } .two .quiet { align-self: center }
small { color: var(--soft); font-weight: 400 }
</style>
