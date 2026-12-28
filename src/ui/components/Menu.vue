<script setup lang="ts">
import { nextTick, onScopeDispose, ref, watch } from 'vue'
import { menu, type Item } from '../lib/menu'
import Icon from './Icon.vue'

const box = ref<HTMLElement>(), pos = ref({ left: '0px', top: '0px' })
const close = (focus = true) => { menu.open = false; if (focus) menu.back?.focus?.({ preventScroll: true }) }
watch(() => [menu.open, menu.items], async () => {
  if (!menu.open) return
  await nextTick()
  const r = box.value!.getBoundingClientRect()
  pos.value = { left: `${Math.max(6, Math.min(menu.x, innerWidth - r.width - 6))}px`, top: `${Math.max(6, menu.y + r.height > innerHeight - 6 ? Math.max(6, Math.min(menu.y - r.height, innerHeight - r.height - 6)) : menu.y)}px` }
  box.value!.focus()
})
const run = (x: Item) => { if (x.off) return; close(false); x.run() }
function key(e: KeyboardEvent) {
  const l = [...box.value!.querySelectorAll<HTMLElement>('button:not(:disabled)')], i = l.indexOf(document.activeElement as HTMLElement)
  if (e.key === 'ArrowDown') l[(i + 1) % l.length]?.focus()
  else if (e.key === 'ArrowUp') l[(i - 1 + l.length) % l.length]?.focus()
  else if (e.key === 'Escape' || e.key === 'Tab') close()
  else return
  e.preventDefault(); e.stopPropagation()
}
const away = (e: Event) => { if (menu.open && !box.value?.contains(e.target as Node)) close(false) }
const gone = () => close(false)
addEventListener('pointerdown', away, true); addEventListener('blur', gone); addEventListener('resize', gone); addEventListener('wheel', away, { capture: true, passive: true })
onScopeDispose(() => { removeEventListener('pointerdown', away, true); removeEventListener('blur', gone); removeEventListener('resize', gone); removeEventListener('wheel', away, true) })
</script>
<template>
  <div v-if="menu.open" ref="box" class="cm" role="menu" tabindex="-1" :style="pos" @keydown="key" @contextmenu.prevent>
    <template v-for="(x, n) in menu.items" :key="n"><hr v-if="x === '-'" /><button v-else role="menuitem" :disabled="x.off" :class="{ bad: x.danger }" @click="run(x)" @mousemove="($event.currentTarget as HTMLElement).focus()"><Icon :n="x.on ? 'check' : x.i ?? ''" /><span>{{ x.t }}</span><kbd v-if="x.k">{{ x.k }}</kbd></button></template>
  </div>
</template>
<style scoped>
.cm { position: fixed; z-index: 90; min-width: 214px; max-width: 340px; max-height: calc(100vh - 12px); overflow: auto; padding: 5px; border-radius: 10px; background: var(--raise); border: 1px solid var(--line); box-shadow: var(--shadow); outline: none }
button { display: flex; align-items: center; gap: 10px; width: 100%; padding: 6px 10px; border-radius: 6px; outline: none } button span { flex: 1 } button svg { width: 16px; height: 16px; color: var(--soft) } button:focus:not(:disabled) { background: var(--tint) } .bad, .bad svg { color: var(--bad) } hr { border: 0; border-top: 1px solid var(--line); margin: 5px 8px }
</style>
