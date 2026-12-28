<script setup lang="ts">
import { computed, nextTick, ref } from 'vue'
import type { GScene } from '../lib/autorol'
import { fuzzy } from '../lib/util'

/** Busca una escena de la historia por código o título, sin preguntar a la web. */
const p = defineProps<{ scenes: GScene[]; label?: string; not?: number }>()
const id = defineModel<number>({ required: true })
const q = ref(''), on = ref(false), i = ref(0), el = ref<HTMLInputElement>()
const now = computed(() => p.scenes.find((s) => s.id === id.value))
const found = computed(() => { const l = p.scenes.filter((s) => s.id !== p.not); return !q.value.trim() ? l.slice(0, 40) : l.map((s) => [fuzzy(q.value, `${s.codigo} ${s.titulo}`), s] as const).filter(([n]) => n > 0).sort((a, b) => b[0] - a[0]).slice(0, 40).map(([, s]) => s) })
const pick = (s?: GScene) => { if (!s) return; id.value = s.id; on.value = false; q.value = '' }
const start = () => { on.value = true; i.value = 0; nextTick(() => el.value?.focus()) }
function key(e: KeyboardEvent) {
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); i.value = Math.max(0, Math.min(found.value.length - 1, i.value + (e.key === 'ArrowDown' ? 1 : -1))); nextTick(() => document.querySelector('.pk .it.on')?.scrollIntoView({ block: 'nearest' })) }
  else if (e.key === 'Enter') { e.preventDefault(); pick(found.value[i.value]) } else if (e.key === 'Escape') { e.stopPropagation(); on.value = false }
}
</script>
<template>
  <div class="pk"><button v-if="!on" type="button" class="field cut" :aria-label="label" @click="start"><template v-if="now"><span class="soft">{{ now.codigo }}</span> {{ now.titulo }}</template><span v-else class="soft">{{ label ?? 'Elegir escena' }}…</span></button>
    <template v-else><input ref="el" v-model="q" class="field" placeholder="Código o título" :aria-label="label ?? 'Buscar escena'" @input="i = 0" @keydown="key" @blur="on = false" /><div class="dd" @mousedown.prevent><button v-for="(s, k) in found" :key="s.id" type="button" class="it cut" :class="{ on: k === i }" @click="pick(s)"><span class="soft">{{ s.codigo }}</span> {{ s.titulo }}</button><p v-if="!found.length" class="soft" style="padding: 8px 12px">Ninguna escena coincide.</p></div></template></div>
</template>
<style scoped>.pk { position: relative; min-width: 0 } .dd { position: absolute; z-index: 30; left: 0; right: 0; top: calc(100% + 3px); max-height: 260px; overflow: auto; background: var(--raise); border: 1px solid var(--line); border-radius: 9px; box-shadow: var(--shadow) } .it { display: block; width: 100%; padding: 7px 12px } .it:hover { background: var(--hover) } .it.on { background: var(--tint) }</style>
