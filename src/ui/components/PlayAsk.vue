<script setup lang="ts">
import { nextTick, ref } from 'vue'
import Icon from './Icon.vue'

/** Botón que pide confirmación en el mismo sitio antes de hacer algo que no tiene vuelta atrás. */
defineProps<{ label: string; ask?: string; yes?: string; icon?: string; iconOnly?: boolean; quiet?: boolean; disabled?: boolean }>()
defineEmits<{ yes: [] }>()
const on = ref(false), no = ref<HTMLElement>()
const ask = () => { on.value = true; nextTick(() => no.value?.focus()) }
</script>
<template>
  <span v-if="on" class="ask" role="alertdialog" :aria-label="label" @keydown.esc.stop="on = false">
    <span>{{ ask || '¿Seguro?' }}</span><button type="button" class="btn danger" @click="on = false; $emit('yes')">{{ yes || 'Sí' }}</button><button ref="no" type="button" class="btn quiet" @click="on = false">No</button>
  </span>
  <button v-else-if="iconOnly" type="button" class="ico" :title="label" :aria-label="label" :disabled="disabled" @click.stop="ask"><Icon :n="icon || 'trash'" /></button>
  <button v-else type="button" class="btn danger" :class="{ quiet }" :disabled="disabled" @click="ask"><Icon v-if="icon" :n="icon" />{{ label }}</button>
</template>
<style scoped>.ask { display: inline-flex; align-items: center; gap: 6px; flex-wrap: wrap; font-size: 12.5px } .ask .btn { padding: 4px 10px }</style>
