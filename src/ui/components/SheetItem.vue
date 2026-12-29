<script setup lang="ts">
import { computed } from 'vue'
import { isEmpty, narrowSpans, plain } from '../lib/game'
import Clamp from './Clamp.vue'
import Icon from './Icon.vue'
import Prose from './Prose.vue'

/** Un elemento de una lista de la ficha: fila de una tabla («L») o tarjeta («F»). */
const p = defineProps<{ fields: any[]; kind: string; value: (c: any) => unknown; show: (c: any) => string; first?: boolean; rollable?: boolean }>()
const emit = defineEmits<{ roll: [c: any] }>()
const card = computed(() => p.kind !== 'L')
// En una tarjeta el primer campo es el título y ocupa su propia fila.
const spans = computed(() => (card.value ? [12, ...narrowSpans(p.fields.slice(1), true)] : narrowSpans(p.fields)))
const long = (c: any) => c.tipo === 'T' || /<(p|br|img|ul|ol|div)\b/i.test(String(p.value(c) ?? ''))
const cells = computed(() => p.fields.map((c, i) => ({ c, n: spans.value[i] })).filter(({ c }) => !card.value || !isEmpty(c, p.value(c))))
// Si todo cabe en una fila, los nombres de las columnas van una vez, como en una tabla.
const once = computed(() => !card.value && p.fields.reduce((n, c) => n + (Number(c.columnas) || 6), 0) <= 12)
</script>
<template>
  <div class="si" :class="{ box: card, once, few: fields.length <= 3, first }"><div class="g12">
    <div v-for="({ c, n }, i) in cells" :key="c.id" class="cell" :class="{ title: !i && !long(c) }" :style="{ '--c': c.columnas || 6, '--n': n }">
      <span v-if="c.etiqueta && !(card && !i && c === fields[0])" class="sl"><span class="cut" :title="c.etiqueta">{{ c.etiqueta }}</span></span>
      <Clamp v-if="long(c)"><Prose class="small" :html="String(value(c) ?? '')" /></Clamp>
      <span v-else class="v"><span>{{ plain(show(c)) || '—' }}</span><button v-if="rollable && c.tirada" class="ico die" :title="`Tirar ${c.etiqueta}`" :aria-label="`Tirar ${c.etiqueta} de ${plain(show(fields[0]))}`" @click="emit('roll', c)"><Icon n="dice" /></button></span>
    </div></div><div v-if="$slots.acts" class="ac"><slot name="acts" /></div></div>
</template>
<style scoped>
.si { display: flex; align-items: flex-start; gap: 4px; padding: 7px 0; border-bottom: 1px solid var(--line) } .si:last-child { border-bottom: 0 } .g12 { flex: 1; min-width: 0; row-gap: 6px } .ac { display: flex; align-items: center; flex: none; margin-right: -6px }
.v { display: flex; align-items: center; gap: 2px; overflow-wrap: break-word; min-width: 0; font-variant-numeric: tabular-nums } .title .v { font-weight: 600 } .die { width: 20px; height: 22px; flex: none; color: var(--accent) } .die :deep(svg) { width: 16px; height: 16px }
.box { container: sheet / inline-size; padding: 10px 12px; border: 1px solid var(--line); border-radius: 10px; background: color-mix(in srgb, var(--main) 70%, transparent) } .box:last-child { border-bottom: 1px solid var(--line) } .box .title { grid-column: 1 / -1 } .box .title .v { font: 650 15.5px/1.3 var(--read) }
.once.few:not(.first) .sl { display: none } @container sheet (min-width: 560px) { .once:not(.first) .sl { display: none } }
</style>
