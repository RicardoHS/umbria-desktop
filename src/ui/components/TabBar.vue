<script setup lang="ts">
import { nextTick, ref, watch } from 'vue'
import { drop as popdown } from '../lib/menu'
import { tabMenu } from '../lib/menus'
import { activate, close, moveTab, open, paneTabs, state, unread, type Tab } from '../lib/store'
import Icon from './Icon.vue'
import TabIcon from './TabIcon.vue'

const p = defineProps<{ pane: 0 | 1 }>()
const drag = defineModel<string>('drag', { required: true }), over = ref(''), box = ref<HTMLElement>()
// El título puede llegar después de abrir y ensanchar la pestaña.
watch(() => [state.panes[p.pane], state.tabs.find((t) => t.id === state.panes[p.pane])?.title], async () => { await nextTick(); box.value?.querySelector('.tab.on')?.scrollIntoView({ block: 'nearest', inline: 'nearest' }) })
const tip = (t: Tab) => { const g = state.games.find((x) => x.id === t.game)?.title; return g && g !== t.title ? `${t.title}\n${g}` : t.title }
function dropOn(t?: Tab) { const id = drag.value; drag.value = over.value = ''; if (id && id !== t?.id) moveTab(id, p.pane, t?.id) }
const all = (e: MouseEvent) => popdown(e, paneTabs(p.pane).map((t) => ({ t: t.title, on: t.id === state.panes[p.pane], run: () => activate(t.id) })))
</script>
<template>
  <div class="tabbar" :class="{ focus: state.pane === pane }" @dragover.prevent @drop.prevent="dropOn()">
    <div ref="box" class="tabs" role="tablist" :aria-label="pane ? 'Pestañas de la derecha' : 'Pestañas'" @wheel.passive="($event.currentTarget as HTMLElement).scrollLeft += $event.deltaY">
      <div v-for="t in paneTabs(pane)" :key="t.id" v-menu="() => tabMenu(t)" class="tab" role="tab" tabindex="0" draggable="true" :aria-selected="t.id === state.panes[pane]" :aria-label="t.title" :class="{ on: t.id === state.panes[pane], pin: t.pin, over: over === t.id }" :title="tip(t)"
        @mousedown.left="activate(t.id)" @keydown.enter="activate(t.id)" @keydown.delete="close(t.id)" @auxclick.middle.prevent="close(t.id)" @dragstart="drag = t.id" @dragend="drag = over = ''" @dragover.prevent="over = t.id" @dragleave="over = ''" @drop.prevent.stop="dropOn(t)">
        <TabIcon :tab="t" /><span v-if="!t.pin" class="cut grow">{{ t.title }}</span><span v-if="t.scene && unread(t.scene) && t.id !== state.active" class="badge">{{ unread(t.scene) }}</span>
        <button v-if="!t.pin" class="x" title="Cerrar pestaña" aria-label="Cerrar pestaña" tabindex="-1" @mousedown.stop @click.stop="close(t.id)"><Icon n="x" /></button>
      </div>
      <button class="ico new" title="Abrir otra cosa" aria-label="Abrir otra cosa" @click="state.pane = pane; state.palette = true"><Icon n="plus" /></button>
    </div>
    <button v-if="paneTabs(pane).length > 4" class="ico" title="Todas las pestañas" aria-label="Todas las pestañas" @click="all"><Icon n="list" /></button>
  </div>
</template>
