<script setup lang="ts">
import { computed, useId } from 'vue'
import { DICE, isYes } from '../lib/game'
import Editor from './Editor.vue'

/** Control para escribir un valor según el tipo del campo. Lo comparten la ficha y sus listas. */
const p = defineProps<{ field: any; label?: string; focus?: boolean }>()
const v = defineModel<any>({ required: true })
const emit = defineEmits<{ enter: []; cancel: [] }>()
const id = useId(), name = computed(() => p.label ?? p.field.etiqueta ?? p.field.campo)
const start = (n: any) => { if (p.focus) { n.el.focus(); n.el.select?.() } }
</script>
<template>
  <label v-if="field.tipo === 'B'" class="c"><input type="checkbox" :checked="isYes(v)" :aria-label="name" @change="v = String(($event.target as HTMLInputElement).checked)" />Sí</label>
  <div v-else-if="field.tipo === 'T'"><Editor :model-value="String(v ?? '')" compact :label="name" @update:model-value="v = $event" /></div>
  <select v-else-if="field.tipo === 'D'" class="field" :value="String(Number(v) || '')" :aria-label="name" @change="v = ($event.target as HTMLSelectElement).value" @keydown.esc.stop="emit('cancel')" @vue:mounted="start"><option value="">Sin dado</option><option v-for="d in DICE" :key="d" :value="String(d)">d{{ d }}</option></select>
  <template v-else><input class="field" :value="v ?? ''" :list="field.opciones?.length ? id : undefined" :inputmode="['N', 'X', 'P'].includes(field.tipo) ? 'numeric' : field.tipo === 'F' ? 'decimal' : 'text'" :aria-label="name" autocomplete="off" spellcheck="false" @input="v = ($event.target as HTMLInputElement).value" @keydown.enter.prevent="emit('enter')" @keydown.esc.stop="emit('cancel')" @vue:mounted="start" />
    <datalist v-if="field.opciones?.length" :id="id"><option v-for="o in field.opciones" :key="o" :value="o" /></datalist></template>
</template>
