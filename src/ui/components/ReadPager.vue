<script setup lang="ts">
defineProps<{ page: number; pages?: number; prev: boolean; next: boolean; busy?: boolean }>()
defineEmits<{ prev: []; next: [] }>()
</script>
<template><nav v-if="prev || next" class="row pager" aria-label="Páginas"><button class="btn" :disabled="!prev || busy" @click="$emit('prev')">Anterior</button><span class="soft">{{ pages ? `${page} de ${pages}` : `Página ${page}` }}</span><button class="btn" :disabled="!next || busy" @click="$emit('next')">Siguiente</button></nav></template>
<style scoped>.pager { margin-top: 18px; justify-content: center }</style>
