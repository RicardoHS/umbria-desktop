<script setup lang="ts">
import { ref, watch } from 'vue'
import AnnexTree from '../components/AnnexTree.vue'
import MusicLibrary from '../components/MusicLibrary.vue'
import type { Tab } from '../lib/store'

const p = defineProps<{ tab: Tab; active: boolean }>()
const at = ref(p.tab.q === 'music' ? 'music' : 'annex'), music = ref(at.value === 'music')
watch(() => p.tab.q, (q) => { if (q) at.value = q === 'music' ? 'music' : 'annex' })
watch(at, (v) => { if (v === 'music') music.value = true })
</script>
<template>
  <p v-if="!tab.game" class="empty">Abre los anexos desde una partida.</p>
  <template v-else>
    <div class="bar"><h1 class="grow">{{ at === 'music' ? 'Música' : 'Anexos' }}</h1><div class="seg"><button :class="{ on: at === 'annex' }" @click="at = 'annex'">Anexos</button><button :class="{ on: at === 'music' }" @click="at = 'music'">Música</button></div></div>
    <AnnexTree v-show="at === 'annex'" :key="tab.game" :game="tab.game" :active="active && at === 'annex'" />
    <!-- Se mantiene montada para que la música siga al volver a los anexos. -->
    <div v-if="music" v-show="at === 'music'" class="scroll"><div class="page"><MusicLibrary :key="tab.game" :game="tab.game" :active="active && at === 'music'" /></div></div>
  </template>
</template>
<style scoped>.seg button { padding-inline: 16px }</style>
