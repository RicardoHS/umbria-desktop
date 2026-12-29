<script setup lang="ts">
import { computed, onScopeDispose, ref, watch } from 'vue'
import { formulaOf, isYes, showValue } from '../lib/game'
import { debounce } from '../lib/util'
import Clamp from './Clamp.vue'
import Icon from './Icon.vue'
import Prose from './Prose.vue'
import SheetInput from './SheetInput.vue'

/** Un campo de la ficha: se ve, se edita y se tira. `save` devuelve si se ha guardado, para no perder lo escrito. */
const p = defineProps<{ field: any; info: any; editable?: boolean; rollable?: boolean; save?: (id: number, value: string) => Promise<boolean> }>()
const emit = defineEmits<{ roll: [] }>()
const val = computed(() => p.info.valor), can = computed(() => !!p.editable && !p.info.formula && !!p.info.id)
const long = computed(() => p.field.tipo === 'T' || /</.test(String(val.value ?? '')))
const kind = computed(() => (long.value ? { ...p.field, tipo: 'T' } : p.field))
const max = computed(() => Number(p.info.maximo) || 0), name = computed(() => p.field.etiqueta || p.field.campo)
const editing = ref(false), draft = ref<any>(''), busy = ref(false)
function start() { if (!can.value || p.field.tipo === 'B') return; draft.value = String(val.value ?? ''); editing.value = true }
async function commit() {
  if (!editing.value || busy.value) return
  if (String(draft.value) === String(val.value ?? '')) { editing.value = false; return }
  busy.value = true
  if (await p.save!(p.info.id, String(draft.value))) editing.value = false
  busy.value = false
}
/** Al pasar a otro control se guarda; el texto largo no, porque tiene sus propios botones. */
const blur = (e: FocusEvent) => { if (!long.value && !(e.currentTarget as HTMLElement).contains(e.relatedTarget as Node)) commit() }

// Contador: varias pulsaciones seguidas se envían juntas.
const count = ref<number | null>(null)
const push = debounce(async () => { const n = count.value; if (n === null) return; await p.save!(p.info.id, String(n)); if (count.value === n) count.value = null }, 600)
const step = (d: number) => { count.value = (count.value ?? (Number(val.value) || 0)) + d; push() }
const shown = computed(() => count.value ?? (Number(val.value) || 0))
// Si se cambia de personaje con pulsaciones pendientes, se guardan en el que tocaba.
watch(() => p.info.id, () => { editing.value = false })
onScopeDispose(() => { if (count.value !== null) { push.cancel(); p.save!(p.info.id, String(count.value)) } })
</script>
<template>
  <div class="sf" :class="{ big: long, edit: editing }" @focusout="editing && blur($event)">
    <span class="sl"><span class="cut" :title="name">{{ name }}</span><button v-if="rollable && formulaOf(info.tirada)" class="ico die" :title="`Tirar ${formulaOf(info.tirada)}`" :aria-label="`Tirar ${name}`" @click="emit('roll')"><Icon n="dice" /></button><span v-if="field.privado" class="priv" title="Privado: solo lo ven la dirección y quien lleva el personaje"><Icon n="lock" /></span></span>
    <template v-if="editing"><div class="in"><SheetInput v-model="draft" :field="kind" :label="name" focus @enter="commit" @cancel="editing = false" /></div>
      <div v-if="long" class="row" style="margin-top: 6px"><button class="btn main" :disabled="busy" @click="commit">{{ busy ? 'Guardando…' : 'Guardar' }}</button><button class="btn quiet" @click="editing = false">Cancelar</button></div></template>
    <label v-else-if="field.tipo === 'B'" class="val ro"><input type="checkbox" :checked="isYes(val)" :disabled="!can || busy" :aria-label="name" @change="async ($event) => { const i = $event.target as HTMLInputElement; busy = true; if (!(await save!(info.id, String(i.checked)))) i.checked = isYes(val); busy = false }" /></label>
    <span v-else-if="field.tipo === 'X'" class="row cnt"><button v-if="can" class="ico" :aria-label="`Restar uno a ${name}`" @click="step(-1)">−</button><button class="val" :class="{ ro: !can }" @click="start">{{ shown }}<span v-if="max" class="soft"> / {{ max }}</span></button><button v-if="can" class="ico" :aria-label="`Sumar uno a ${name}`" @click="step(1)">+</button></span>
    <button v-else-if="field.tipo === 'P'" class="val bar2" :class="{ ro: !can }" :aria-label="`${name}: ${shown} de ${max || 100}`" @click="start"><i><b :style="{ width: `${Math.max(0, Math.min(100, (shown / (max || 100)) * 100))}%` }" /></i>{{ shown }}<span class="soft">{{ max ? ` / ${max}` : ' %' }}</span></button>
    <template v-else-if="long"><Clamp v-if="String(val ?? '').trim()"><Prose :html="String(val)" /></Clamp><span v-else class="soft">Sin rellenar</span><button v-if="can" class="ico pen" title="Editar" :aria-label="`Editar ${name}`" @click="start"><Icon n="edit" /></button></template>
    <button v-else class="val" :class="{ ro: !can }" :title="can ? 'Editar' : info.formula ? `Se calcula solo${field.formulaLegible ? `: ${field.formulaLegible}` : ''}` : ''" @click="start">{{ field.tipo === 'D' && Number(val) ? `d${Number(val)}` : showValue(field, val) || '—' }}<span v-if="max" class="soft"> / {{ max }}</span></button>
  </div>
</template>
<style scoped>
.sf { display: flex; flex-direction: column; height: 100%; position: relative; min-width: 0; padding-bottom: 3px; border-bottom: 1px solid color-mix(in srgb, var(--faint) 45%, transparent) } .sf.big { padding-bottom: 8px }
.priv { display: inline-flex; opacity: .7 } .priv svg { width: 12px; height: 12px } .die { width: 22px; height: 22px; margin: -3px 0; color: var(--accent); flex: none } .die :deep(svg) { width: 16px; height: 16px }
.val { padding: 2px 6px; margin: 0 -6px; border-radius: 6px; font-size: 15px; font-weight: 550; font-variant-numeric: tabular-nums; overflow-wrap: anywhere; min-width: 0 } .val:not(.ro):hover { background: var(--hover) } .val.ro { cursor: default } .val .soft { font-weight: 400; font-size: 13px } label.val { padding-block: 3px }
.in { min-width: 0 } .cnt { gap: 4px } .cnt .val { margin: 0 } .cnt .ico { width: 24px; height: 24px; font-size: 16px; box-shadow: inset 0 0 0 1px var(--line) }
.bar2 { display: flex; align-items: center; gap: 8px; white-space: nowrap } .bar2 i { flex: 1; min-width: 24px; height: 8px; border-radius: 5px; background: var(--hover); box-shadow: 0 0 0 1px var(--line); overflow: hidden } .bar2 b { display: block; height: 100%; background: var(--accent) } .big :deep(.prose) { font-size: 14.5px } .pen { position: absolute; right: -4px; top: -6px }
</style>
