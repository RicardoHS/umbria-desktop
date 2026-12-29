<script setup lang="ts">
import { computed } from 'vue'
import { bgStyle, hasBg } from '../lib/sheet-bg'
import { FIELD_TYPES, narrowSpans } from '../lib/game'
import SheetCard from './SheetCard.vue'

/** Estructura de un modelo de ficha sin datos: páginas, grupos y campos, colocados como en la ficha. */
const p = defineProps<{ model: any }>()
const pages = computed(() => (p.model?.paginas ?? []).filter((x: any) => x.grupos?.length))
const paint = (t: any) => (t && hasBg(t) ? bgStyle(t) : {})
const type = (c: any) => FIELD_TYPES.find(([k]) => k === c.tipo)?.[1] ?? ''
</script>
<template>
  <p v-if="!pages.length" class="note">Este modelo no tiene campos.</p>
  <div class="sheet"><section v-for="x in pages" :key="x.id" class="pg" :class="{ bg: hasBg(x) || hasBg(model) }" :style="paint(hasBg(x) ? x : model)"><h3>{{ x.titulo || 'Página' }}</h3>
    <SheetCard v-for="g in x.grupos" :key="g.id" :group="{ ...g, titulo: g.titulo || 'Sin título' }"><div class="g12"><div v-for="(c, i) in g.campos" :key="c.id" class="cell" :style="{ '--c': c.columnas || 6, '--n': narrowSpans(g.campos)[Number(i)] }"><span v-if="c.etiqueta" class="sl"><span class="cut" :title="c.etiqueta">{{ c.etiqueta }}</span></span><small class="soft ty">{{ type(c) }}</small></div></div></SheetCard>
  </section></div>
</template>
<style scoped>.sheet { container: sheet / inline-size } .pg { display: grid; gap: 12px; margin-top: 16px } .pg.bg { padding: 14px; border-radius: 12px } h3 { font: 650 17px/1.3 var(--read) } .ty { display: block; font-size: 12px; opacity: .8; border-bottom: 1px solid var(--line); padding-bottom: 3px }</style>
