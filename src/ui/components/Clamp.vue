<script setup lang="ts">
import { onMounted, onScopeDispose, ref } from 'vue'

/** Texto largo recortado, con un botón para verlo entero. El botón solo sale si de verdad no cabe. */
const el = ref<HTMLElement>(), more = ref(false), all = ref(false)
const measure = () => { const e = el.value; if (e && !all.value) more.value = e.scrollHeight > e.clientHeight + 4 }
const size = new ResizeObserver(measure)
onMounted(() => { size.observe(el.value!); for (const x of el.value!.children) size.observe(x) })
onScopeDispose(() => size.disconnect())
</script>
<template><div ref="el" class="clamp" :class="{ all, more }"><slot /></div><button v-if="more" class="lk" :aria-expanded="all" @click="all = !all">{{ all ? 'Ver menos' : 'Ver más' }}</button></template>
<style scoped>.clamp:not(.all) { max-height: 11.5em; overflow: hidden } .clamp.more:not(.all) { mask-image: linear-gradient(#000 70%, transparent) } .lk { color: var(--accent); font-size: 12.5px; font-weight: 600; padding: 3px 0 } .lk:hover { text-decoration: underline }</style>
