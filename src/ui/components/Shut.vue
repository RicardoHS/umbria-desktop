<script setup lang="ts">
import { closedScenes } from '../lib/closed'
import Icon from './Icon.vue'
/** Candado delante del título de una escena cerrada. Si está abierta o no se sabe, no pinta nada. */
defineProps<{ id?: number; /** Quien ya sabe el estado lo dice aquí. */ on?: boolean }>()
</script>
<template><span v-if="on || (id && closedScenes.has(id))" class="lk" role="img" aria-label="Escena cerrada" title="Escena cerrada"><Icon n="lock" /></span></template>
<style scoped>
.lk { display: inline-block; flex: none; margin-right: .35em; color: var(--soft); vertical-align: -.12em; line-height: 0 }
.lk :deep(svg) { width: 1em; height: 1em; min-width: 12px; min-height: 12px }
</style>
