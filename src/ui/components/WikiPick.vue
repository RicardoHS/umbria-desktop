<script setup lang="ts">
import { computed, ref } from 'vue'
import { fold, rankBy } from '../../core/search'
import { KINDS, type Entry } from '../../core/wiki'
import { likely } from '../../core/wiki-links'
import { look } from '../lib/look'
import Cover from './Cover.vue'

/** Buscar una entrada de la enciclopedia. Sin escribir nada, propone las que más se parecen. Con `lazy` la lista sale al entrar en el campo. */
const p = defineProps<{ from: Entry; entries: Entry[]; skip?: Set<string>; on?: string; lazy?: boolean; label?: string }>()
const emit = defineEmits<{ pick: [Entry] }>()
const q = ref(''), inside = ref(false)
const list = computed(() => rankBy(likely(p.from, p.entries), q.value, (e) => e.name, (e) => e.aliases.join(' '), undefined, look.scene.approximate).filter((e) => !p.skip?.has(e.id)).slice(0, 60))
const kind = (e: Entry) => { const a = e.aliases.filter((n) => fold(n) !== fold(e.name)); return KINDS[e.kind] + (a.length ? ' · ' + a.join(', ') : '') }
const pick = (e: Entry) => { emit('pick', e); if (p.lazy) { q.value = ''; inside.value = false } }
defineExpose({ list })
</script>
<template>
  <div @focusin="inside = true" @focusout="inside = ($event.currentTarget as HTMLElement).contains($event.relatedTarget as Node)">
    <input v-model="q" class="field" type="search" placeholder="Buscar personaje, lugar, término…" :aria-label="label ?? 'Buscar la otra entrada'" @input="inside = true" @keydown.enter.prevent="list[0] && q && pick(list[0])" />
    <template v-if="!lazy || inside"><div v-if="list.length" class="list pick" :class="{ lazy }" tabindex="-1"><button v-for="e in list" :key="e.id" type="button" :class="{ on: on === e.id }" :aria-pressed="on === e.id" @click="pick(e)"><Cover :image="e.image" :title="e.name" /><span class="nm"><strong class="cut">{{ e.name }}</strong><small class="soft cut">{{ kind(e) }}</small></span></button></div>
    <p v-else class="soft no">Ninguna entrada coincide.</p></template>
  </div>
</template>
<style scoped>
.pick { max-height: min(340px, 42vh); overflow: auto; margin-top: 8px } .pick.lazy { max-height: 190px }
.pick button { display: flex; gap: 12px; align-items: center; width: 100%; text-align: left } .lazy button { padding: 6px 10px }
.pick .on { background: var(--tint) } .pick .cover { width: 34px; height: 39px; border-radius: 7px; font-size: 13px; flex: none } .lazy .cover { width: 28px; height: 32px }
.nm { min-width: 0; flex: 1 } .nm strong, .nm small { display: block } .no { margin-top: 8px }
</style>
