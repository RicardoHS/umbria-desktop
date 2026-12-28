<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { abs } from '../lib/sanitize'
import { hue, initials } from '../lib/ident'

/** Portada de una partida, o sus iniciales sobre un color que siempre es el mismo para esa partida. */
const p = defineProps<{ image?: string | null; title: string; id?: number }>()
const bad = ref(false), url = computed(() => (p.image && !p.image.endsWith('sin_portada.png') ? abs(p.image) : ''))
watch(url, () => { bad.value = false })
</script>
<template><img v-if="url && !bad" class="cover" :src="url" alt="" draggable="false" @error="bad = true" /><span v-else class="cover none" :style="{ '--h': hue(id ?? title) }" aria-hidden="true">{{ initials(title) }}</span></template>
