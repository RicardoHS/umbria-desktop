<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { abs } from '../lib/sanitize'
import { hue, initials } from '../lib/ident'

/** Retrato de un personaje o una persona. Si la imagen falta o no carga, sus iniciales sobre un color propio. */
const p = defineProps<{ src?: string | null; name?: string }>()
const bad = ref(false), url = computed(() => abs(p.src))
watch(url, () => { bad.value = false })
</script>
<template><img v-if="url && !bad" class="face" :src="url" alt="" loading="lazy" draggable="false" @error="bad = true" /><span v-else class="face none" :style="{ '--h': hue(name ?? '') }" aria-hidden="true">{{ initials(name ?? '') }}</span></template>
