<script setup lang="ts">
import { computed } from 'vue'
import { isEmpty, showValue } from '../lib/game'
import Prose from './Prose.vue'

/** Ficha de solo lectura que trae los valores dentro del propio modelo (biblioteca). */
const p = defineProps<{ model: any }>()
const rows = (l: any[]) => (l ?? []).filter((c) => c.etiqueta !== 'IMAGEN' && !isEmpty(c, c.valor))
// Las listas llegan como `filas`, cada una con sus propios campos.
const pages = computed(() => (p.model?.paginas ?? []).map((x: any) => ({
  ...x, grupos: (x.grupos ?? []).map((g: any) => ({ ...g, campos: g.filas ? [] : rows(g.campos), filas: (g.filas ?? []).map((f: any) => ({ ...f, campos: rows(f.campos) })).filter((f: any) => f.campos.length) })).filter((g: any) => g.campos.length || g.filas.length),
})).filter((x: any) => x.grupos.length))
</script>
<template>
  <p v-if="!pages.length" class="note">La ficha no tiene datos visibles.</p>
  <section v-for="x in pages" :key="x.id" class="pg"><h3 v-if="pages.length > 1">{{ x.titulo }}</h3>
    <div v-for="g in x.grupos" :key="g.id" class="gr"><h4 v-if="g.mostrarTitulo !== false">{{ g.titulo }}</h4>
      <div v-if="g.campos.length" class="vals"><div v-for="c in g.campos" :key="c.id" :class="{ big: c.tipo === 'T' }"><span class="soft">{{ c.etiqueta }}</span><Prose v-if="c.tipo === 'T' || /</.test(String(c.valor))" :html="String(c.valor)" /><strong v-else>{{ showValue(c, c.valor) }}</strong></div></div>
      <div v-for="f in g.filas" :key="f.id" class="it"><strong>{{ showValue(f.campos[0], f.campos[0].valor) }}</strong><small v-if="f.campos.length > 1" class="hint"> · {{ f.campos.slice(1).map((c: any) => (c.tipo === 'B' ? c.etiqueta : `${c.etiqueta} ${showValue(c, c.valor)}`)).join(' · ') }}</small></div></div>
  </section>
</template>
<style scoped>.pg { margin-top: 16px } h3 { font-size: 15px } h4 { font-size: 13px; margin: 12px 0 4px } .vals { display: grid; grid-template-columns: repeat(auto-fill, minmax(210px, 1fr)); gap: 0 18px } .vals > div { display: flex; justify-content: space-between; gap: 10px; padding: 4px 0; border-bottom: 1px solid var(--line) } .vals > .big { display: block; grid-column: 1 / -1 } .big :deep(.prose) { font-size: 14.5px } .it { padding: 6px 0; border-bottom: 1px solid var(--line) }</style>
