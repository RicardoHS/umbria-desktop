<script setup lang="ts">
/** Carga, error con reintento y vacío: lo mismo en todas las secciones del área privada. */
defineProps<{ loading?: boolean; error?: string; has?: boolean; empty?: string }>()
defineEmits<{ retry: [] }>()
</script>
<template>
  <div v-if="error" class="note row" role="alert"><span class="grow">{{ error }}</span><button class="btn" @click="$emit('retry')">Reintentar</button></div>
  <p v-else-if="loading && !has" class="note" role="status">Cargando…</p>
  <p v-else-if="!has && empty" class="note">{{ empty }}</p>
</template>
