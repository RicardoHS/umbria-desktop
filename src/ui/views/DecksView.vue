<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import DeckCard from '../components/DeckCard.vue'
import DeckEditor from '../components/DeckEditor.vue'
import DeckTable from '../components/DeckTable.vue'
import Icon from '../components/Icon.vue'
import { useCached, type Tab } from '../lib/store'

const p = defineProps<{ tab: Tab; active: boolean }>()
const pub = ref(false), at = ref<number | null>(null)
const mine = useCached(() => '/mazos/api/barajas', 60_000), all = useCached(() => '/mazos/api/publico/barajas', 3_600_000)
watch(() => [p.active, pub.value], () => { if (!p.active || p.tab.game) return; if (pub.value) { if (!all.data.value) all.load() } else if (!mine.data.value) mine.load() }, { immediate: true })
const src = computed(() => (pub.value ? all : mine)), decks = computed<any[]>(() => src.value.data.value?.barajas ?? [])
const stale = ref(false), back = () => { at.value = null; if (stale.value) { stale.value = false; mine.load() } }
</script>
<template>
  <div class="scroll"><div class="page">
    <template v-if="tab.game"><h1 style="margin-bottom: 12px">Cartas en la mesa</h1><DeckTable :key="tab.game" :game="tab.game" :active="active" /></template>
    <DeckEditor v-else-if="at !== null" :id="at" :pub="pub" @back="back" @changed="stale = true" @made="at = $event" />
    <template v-else>
      <div class="row"><h1 class="grow">Barajas</h1><div class="seg"><button :class="{ on: !pub }" @click="pub = false">Mis barajas</button><button :class="{ on: pub }" @click="pub = true">De la comunidad</button></div><button v-if="mine.data.value?.puede_crear" class="btn main" @click="at = 0"><Icon n="plus" />Nueva baraja</button></div>
      <p v-if="src.error.value && !decks.length" class="empty">{{ src.error.value }}<br /><button class="btn" @click="src.load()">Reintentar</button></p>
      <p v-else-if="!src.data.value" class="soft">Cargando barajas…</p>
      <div v-else class="grid"><button v-for="d in decks" :key="d.id" class="card dk" @click="at = d.id"><span class="b"><DeckCard :back="d.reverso" /></span><span class="grow"><h3>{{ d.titulo }}</h3><span class="soft">{{ d.total_cartas }} cartas<template v-if="d.propietario && !d.propia"> · {{ d.propietario }}</template></span><span v-if="d.propia" class="chip">{{ d.estado_texto }}</span><span class="soft ds">{{ d.descripcion }}</span></span></button></div>
      <p v-if="src.data.value && !decks.length" class="empty">{{ pub ? 'No hay barajas publicadas.' : 'Todavía no tienes barajas.' }}</p>
      <p v-if="!pub && mine.data.value && !mine.data.value.puede_crear" class="hint" style="margin-top: 12px">Solo se puede preparar una baraja a la vez: cuando te aprueben la que tienes pendiente podrás crear otra.</p>
    </template>
  </div></div>
</template>
<style scoped>.dk { flex-direction: row; align-items: flex-start } .dk:hover { border-color: var(--faint) } .b { width: 70px; flex: none } .dk .grow { display: grid; gap: 5px; justify-items: start } .ds { display: -webkit-box; -webkit-line-clamp: 3; line-clamp: 3; -webkit-box-orient: vertical; overflow: hidden; font-size: 12.5px } .seg button { padding-inline: 12px }</style>
