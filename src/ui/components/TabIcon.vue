<script setup lang="ts">
import { computed } from 'vue'
import { state, type Tab } from '../lib/store'
import { ICON } from '../lib/kinds'
import Cover from './Cover.vue'
import Icon from './Icon.vue'

/** Señas de una pestaña: la portada de su partida y, en la esquina, qué parte de ella es. Las secciones de la web llevan su icono. */
const p = defineProps<{ tab: Partial<Tab> }>()
const game = computed(() => p.tab.game ?? (p.tab.kind === 'gameinfo' && typeof p.tab.ref === 'number' ? p.tab.ref : 0))
const g = computed(() => state.games.find((x) => x.id === game.value))
const part = computed(() => (p.tab.kind !== 'game' && p.tab.kind !== 'scene' ? ICON[p.tab.kind!] : ''))
</script>
<template>
  <span v-if="game" class="ti"><Cover :image="g?.image" :title="g?.title ?? tab.title ?? ''" :id="game" /><span v-if="part" class="in"><Icon :n="part" /></span></span>
  <span v-else class="ti sec" :data-k="tab.kind"><Icon :n="ICON[tab.kind!]" /></span>
</template>
<style scoped>
.ti { position: relative; width: var(--ti, 22px); height: var(--ti, 22px); flex: none; display: grid; grid-template: 100% / 100%; place-items: center } .ti :deep(.cover) { width: 100%; height: 100%; min-height: 0; border-radius: 6px; font-size: calc(var(--ti, 22px) * .42) }
.in { position: absolute; right: -5px; bottom: -4px; width: 15px; height: 15px; border-radius: 5px; background: var(--raise); display: grid; place-items: center; box-shadow: 0 0 0 1px var(--line) } .in :deep(svg) { width: 11px; height: 11px; stroke-width: 2.2; color: var(--accent) }
.sec { border-radius: 6px; background: var(--tint); color: var(--accent) } .sec :deep(svg) { width: 68%; height: 68%; stroke-width: 2 }
</style>
