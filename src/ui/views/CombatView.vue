<script setup lang="ts">
import { onMounted, ref, watch } from 'vue'
import CombatPanel from '../components/CombatPanel.vue'
import Icon from '../components/Icon.vue'
import Sheet from '../components/Sheet.vue'
import { api } from '../lib/api'
import { open, type Tab } from '../lib/store'
import { lockText } from '../lib/closed'

const p = defineProps<{ tab: Tab; active: boolean }>()
const sheet = ref(0), scenes = ref<any[]>([]), scene = ref(p.tab.scene ?? 0)
onMounted(async () => { if (p.tab.game) scenes.value = (await api.localScenes(p.tab.game)).filter((s) => s.kind === 'J' || s.id === scene.value) })
watch(() => p.tab.scene, (v) => { if (v) scene.value = v })
watch(scene, (v) => { p.tab.scene = v || undefined })
const name = () => scenes.value.find((s) => s.id === scene.value)?.title
</script>
<template>
  <div class="scene">
    <div class="scroll"><div class="page">
      <div class="row top"><h1 class="grow">Combates</h1>
        <select v-if="scenes.length" v-model="scene" class="field" aria-label="Escena"><option :value="0" disabled>Elige una escena</option><option v-for="s in scenes" :key="s.id" :value="s.id">{{ lockText(s.id) }}{{ s.title }}</option></select>
        <button v-if="scene" class="btn" @click="open({ kind: 'scene', scene, game: tab.game, title: name() ?? 'Escena' })"><Icon n="edit" />Ir a la escena</button></div>
      <CombatPanel v-if="tab.game" :game="tab.game" :scene="scene || undefined" :id="Number(tab.ref) || undefined" :active="active" @sheet="sheet = $event" @title="tab.title = tab.ref ? $event : tab.title" />
      <p v-else class="empty">Abre los combates desde una partida.</p>
    </div></div>
    <aside v-if="sheet && tab.game" class="aside" aria-label="Ficha"><div class="scroll"><Sheet :id="sheet" :game="tab.game" @close="sheet = 0" /></div></aside>
  </div>
</template>
<style scoped>.scene { height: 100% } .page { max-width: 860px } .top { margin-bottom: 16px; flex-wrap: wrap }</style>
