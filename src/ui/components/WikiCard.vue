<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import { KINDS } from '../../core/wiki'
import { book, canBeside, card, showEntry } from '../lib/wiki'
import Cover from './Cover.vue'
import Icon from './Icon.vue'

const e = computed(() => (card.id ? book(card.game)?.entries.find((x) => x.id === card.id) : undefined)), box = ref<HTMLElement>(), pos = ref({ left: '0px', top: '0px' })
watch(e, async (v) => {
  if (!v) return
  await nextTick()
  const r = box.value!.getBoundingClientRect()
  pos.value = { left: `${Math.max(8, Math.min(card.x, innerWidth - r.width - 8))}px`, top: `${card.y + r.height + 26 > innerHeight ? card.y - r.height - 8 : card.y + 22}px` }
})
const go = (tab = false, back = false) => { const x = e.value!; card.id = ''; showEntry(x.game, x, tab ? 'tab' : 'auto', back) }
</script>
<template>
  <div v-if="e" ref="box" class="wc" :style="pos" data-wk-card @mouseleave="card.id = ''"><Cover :image="e.image" :title="e.name" /><div><strong>{{ e.name }}</strong><small class="soft">{{ KINDS[e.kind] }}</small><p v-if="e.text">{{ e.text.slice(0, 260) }}{{ e.text.length > 260 ? '…' : '' }}</p><div class="row"><button class="btn quiet" :title="canBeside(e.game) ? 'En el panel derecho' : 'En una pestaña'" @click="go($event.ctrlKey || $event.metaKey)"><Icon n="wiki" />Ver en la enciclopedia</button><button v-if="canBeside(e.game)" class="ico" title="Abrir en una pestaña" aria-label="Abrir en una pestaña" @click="go(true)" @auxclick.middle="go(true, true)"><Icon n="out" /></button></div></div></div>
</template>
<style scoped>.wc { position: fixed; z-index: 48; width: 330px; padding: 14px; display: grid; grid-template-columns: 64px minmax(0, 1fr); gap: 14px; background: var(--raise); border: 1px solid var(--line); border-radius: 12px; box-shadow: var(--shadow) } .cover { width: 64px; height: 73px; border-radius: 10px; font-size: 20px } small { display: block } p { margin: 8px 0 0; white-space: pre-wrap; color: var(--soft) } .row { margin: 8px 0 -4px -12px; gap: 2px } .btn { color: var(--accent) }</style>
