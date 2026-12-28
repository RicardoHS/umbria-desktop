<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import CharacterManager from '../components/CharacterManager.vue'
import ConfigBasics from '../components/ConfigBasics.vue'
import ConfigMembership from '../components/ConfigMembership.vue'
import ConfigPeople from '../components/ConfigPeople.vue'
import ConfigSheets from '../components/ConfigSheets.vue'
import { state, type Tab } from '../lib/store'

const p = defineProps<{ tab: Tab; active: boolean }>()
const g = computed(() => state.games.find((x) => x.id === p.tab.game)), gm = computed(() => g.value?.role === 'director')
const TABS = computed<[string, string][]>(() => (gm.value ? [['basicos', 'Datos básicos'], ['fichas', 'Fichas'], ['participantes', 'Participantes'], ['personajes', 'Personajes']] : [['personajes', 'Personajes'], ['participacion', 'Mi participación']]))
const at = ref('')
watch([() => p.tab.q, TABS], ([q, list]) => { const want = q || at.value; at.value = list.some(([k]) => k === want) ? want! : list[0][0] }, { immediate: true })
// Cada sección se carga al visitarla y luego se conserva: lo escrito no se pierde al cambiar de una a otra.
const seen = ref(new Set<string>())
watch([at, () => p.active], () => { if (p.active) seen.value.add(at.value) }, { immediate: true })
const go = (k: string) => { at.value = k; p.tab.q = k }
</script>
<template>
  <div class="scroll"><div class="page">
    <h1>{{ g?.title ?? tab.title }}</h1>
    <div class="seg tabs2" role="tablist"><button v-for="[k, t] in TABS" :key="k" role="tab" :aria-selected="at === k" :class="{ on: at === k }" @click="go(k)">{{ t }}</button></div>
    <p v-if="!g" class="note">No participas en esta partida, así que solo puedes ver lo que sea público.</p>
    <div v-if="gm && seen.has('basicos')" v-show="at === 'basicos'"><ConfigBasics :game="tab.game!" /></div>
    <div v-if="gm && seen.has('fichas')" v-show="at === 'fichas'"><ConfigSheets :game="tab.game!" /></div>
    <div v-if="gm && seen.has('participantes')" v-show="at === 'participantes'"><ConfigPeople :game="tab.game!" /></div>
    <div v-if="seen.has('personajes')" v-show="at === 'personajes'"><CharacterManager :game="tab.game!" :gm="gm" /></div>
    <div v-if="!gm && seen.has('participacion')" v-show="at === 'participacion'"><ConfigMembership :game="tab.game!" /></div>
  </div></div>
</template>
<style scoped>.tabs2 { width: fit-content; margin: 10px 0 18px } .tabs2 button { padding-inline: 14px }</style>
