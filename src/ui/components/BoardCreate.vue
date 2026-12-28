<script setup lang="ts">
import BoardConfig from './BoardConfig.vue'
defineProps<{ game: number }>()
defineEmits<{ close: []; created: [id: number] }>()
</script>
<template><BoardConfig :game="game" @close="$emit('close')" @saved="$emit('created', $event)" /></template>
