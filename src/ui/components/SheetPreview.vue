<script setup lang="ts">
import { computed } from 'vue'
import { FIELD_TYPES, GROUP_TYPES } from '../lib/game'

/** Estructura de un modelo de ficha sin datos: páginas, grupos y campos. */
const p = defineProps<{ model: any }>()
const pages = computed(() => (p.model?.paginas ?? []).filter((x: any) => x.grupos?.length))
const type = (c: any) => FIELD_TYPES.find(([k]) => k === c.tipo)?.[1] ?? ''
const list = (g: any) => g.tipo !== 'C' && GROUP_TYPES.some(([k]) => k === g.tipo)
</script>
<template>
  <p v-if="!pages.length" class="note">Este modelo no tiene campos.</p>
  <section v-for="x in pages" :key="x.id" class="pg"><h3>{{ x.titulo || 'Página' }}</h3>
    <div v-for="g in x.grupos" :key="g.id" class="gr"><strong>{{ g.titulo || 'Sin título' }}<span v-if="list(g)" class="soft"> · lista de elementos</span></strong>
      <div class="chips"><span v-for="c in g.campos" :key="c.id" class="chip" :title="type(c)">{{ c.etiqueta || type(c) }}</span></div></div>
  </section>
</template>
<style scoped>.pg { margin-top: 14px } .pg h3 { font-size: 14px; margin-bottom: 6px } .gr { padding: 8px 0; border-top: 1px solid var(--line); display: grid; gap: 6px } .gr strong { font-weight: 600 }</style>
