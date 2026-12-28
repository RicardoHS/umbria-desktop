<script setup lang="ts">
withDefaults(defineProps<{ page: number; pages: number; busy?: boolean; what?: string }>(), { what: 'Página' })
defineEmits<{ go: [page: number] }>()
</script>
<template>
  <nav v-if="pages > 1" class="row" style="justify-content: center; margin-top: 14px" :aria-label="`${what} ${page} de ${pages}`">
    <button class="btn" :disabled="busy || page <= 1" @click="$emit('go', page - 1)">Anterior</button><span class="soft">{{ what }} {{ page }} de {{ pages }}</span><button class="btn" :disabled="busy || page >= pages" @click="$emit('go', page + 1)">Siguiente</button>
  </nav>
</template>
