<script setup lang="ts">
import { ref, watch } from 'vue'
import SheetEditor from '../components/SheetEditor.vue'
import SheetLibrary from '../components/SheetLibrary.vue'
import SheetModels from '../components/SheetModels.vue'
import { openWeb, type Tab } from '../lib/store'

const p = defineProps<{ tab: Tab; active: boolean }>()
const TABS: [string, string][] = [['models', 'Modelos de ficha'], ['library', 'Biblioteca de personajes']]
const at = ref('models'), seen = ref(new Set<string>()), edit = ref<number | null>(null), turn = ref(0)
watch(() => p.tab.q, (q) => { at.value = q === 'library' ? 'library' : 'models' }, { immediate: true })
watch([at, () => p.active], () => { if (p.active) seen.value.add(at.value) }, { immediate: true })
const go = (k: string) => { at.value = k; p.tab.q = k }
/** Al volver del editor, la lista se vuelve a pedir solo si se ha guardado algo. */
const back = () => { edit.value = null }
</script>
<template>
  <div class="scroll"><div class="page">
    <template v-if="edit === null || at !== 'models'"><div class="row"><h1 class="grow">Fichas y biblioteca</h1><button class="btn quiet" @click="openWeb(at === 'library' ? '/personajes/biblioteca/listado' : '/personajes/listado-fichas', 'Fichas')">Abrir en la web</button></div>
      <div class="seg tabs2" role="tablist"><button v-for="[k, t] in TABS" :key="k" role="tab" :aria-selected="at === k" :class="{ on: at === k }" @click="go(k)">{{ t }}</button></div></template>
    <div v-if="seen.has('models')" v-show="at === 'models' && edit === null"><SheetModels :key="turn" @edit="edit = $event" /></div>
    <div v-if="edit !== null" v-show="at === 'models'"><SheetEditor :id="edit" @close="back" @saved="turn++" /></div>
    <div v-if="seen.has('library')" v-show="at === 'library'"><SheetLibrary /></div>
  </div></div>
</template>
<style scoped>h1 { font-size: 22px } .tabs2 { width: fit-content; margin: 12px 0 18px } .tabs2 button { padding-inline: 14px }</style>
