<script setup lang="ts">
import { computed } from 'vue'
import { isEmpty, narrowSpans, showValue } from '../lib/game'
import SheetCard from './SheetCard.vue'
import SheetField from './SheetField.vue'
import SheetItem from './SheetItem.vue'

/** Ficha de solo lectura que trae los valores dentro del propio modelo (biblioteca). */
const p = defineProps<{ model: any }>()
const rows = (l: any[]) => { const spans = narrowSpans(l ?? []); return (l ?? []).map((c, i) => ({ c, n: spans[i] })).filter(({ c }) => c.etiqueta !== 'IMAGEN' && !isEmpty(c, c.valor)) }
const isLong = (c: any) => c.tipo === 'T' || /</.test(String(c.valor))
// Las listas llegan como `filas`, cada una con sus propios campos.
const pages = computed(() => (p.model?.paginas ?? []).map((x: any) => ({
  ...x, grupos: (x.grupos ?? []).map((g: any) => ({ ...g, rows: g.filas ? [] : rows(g.campos), filas: (g.filas ?? []).filter((f: any) => rows(f.campos).length) })).filter((g: any) => g.rows.length || g.filas.length),
})).filter((x: any) => x.grupos.length))
</script>
<template>
  <p v-if="!pages.length" class="note">La ficha no tiene datos visibles.</p>
  <div class="sheet"><section v-for="x in pages" :key="x.id" class="pg"><h3 v-if="pages.length > 1">{{ x.titulo }}</h3>
    <SheetCard v-for="g in x.grupos" :key="g.id" :group="g" :title="g.mostrarTitulo !== false">
      <div v-if="g.rows.length" class="g12"><div v-for="{ c, n } in g.rows" :key="c.id" class="cell" :style="{ '--c': isLong(c) ? 12 : c.columnas || 6, '--n': isLong(c) ? 12 : n }"><SheetField :field="c" :info="c" /></div></div>
      <SheetItem v-for="(f, i) in g.filas" :key="f.id" :fields="f.campos" kind="L" :value="(c) => c.valor" :show="(c) => showValue(c, c.valor)" :first="!i" />
    </SheetCard></section></div>
</template>
<style scoped>.sheet { container: sheet / inline-size } .pg { display: grid; gap: 12px; margin-top: 18px } h3 { font: 650 17px/1.3 var(--read) }</style>
