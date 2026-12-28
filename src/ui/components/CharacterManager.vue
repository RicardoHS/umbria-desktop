<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { api } from '../lib/api'
import { abs } from '../lib/sanitize'
import { useCached } from '../lib/store'
import { look } from '../lib/look'
import { rankBy } from '../lib/util'
import CharacterActions from './CharacterActions.vue'
import CharacterForm from './CharacterForm.vue'
import CharacterGroups from './CharacterGroups.vue'
import Icon from './Icon.vue'
import PlayModal from './PlayModal.vue'
import Sheet from './Sheet.vue'
import SheetLibrary from './SheetLibrary.vue'

/** Todos los personajes de una partida y lo que cada cual puede hacer con ellos. */
const p = defineProps<{ game: number; gm?: boolean }>()
const path = () => `/partidas/api/get-pjs-cinta/${p.game}`
const list = useCached<any[]>(path), groups = useCached<any[]>(() => `/partidas/api/get-grupos/${p.game}`, 600_000)
onMounted(() => { list.load(); groups.load() })
const q = ref(''), group = ref(0), form = ref<number | null>(null), more = ref<any>(null), sheet = ref(0), library = ref(false), grouping = ref(false)
const shown = computed(() => {
  const people = (list.data.value ?? []).filter(c => !group.value || inGroup(c, group.value))
    .sort((a, b) => Number(!!b.jugadores?.length) - Number(!!a.jugadores?.length) || a.nombre.localeCompare(b.nombre, 'es'))
  return rankBy(people, q.value, c => c.nombre, c => [c.rol, ...(c.jugadores?.map((j: any) => j.nombre) ?? [])].join(' '), undefined, look.scene.approximate)
})
const inGroup = (c: any, g: number) => (c.grupos ?? []).some((x: any) => Number(x?.id ?? x) === g)
const reload = async () => { list.data.value = await api.fresh(path()) }
/** La web contesta con el personaje tal y como queda: no hace falta pedir la lista otra vez. */
const put = (c: any) => { const l = list.data.value ?? [], old = l.find((x) => x.id === c.id); list.data.value = old ? l.map((x) => (x === old ? { ...x, ...c } : x)) : [...l, c] }
</script>
<template>
  <div class="row wrap"><input v-model="q" class="field grow" type="search" placeholder="Buscar personaje o jugador" aria-label="Buscar personaje" />
    <template v-if="gm"><button class="btn main" @click="form = 0"><Icon n="plus" />Crear personaje</button><button class="btn" @click="library = true">Traer de la biblioteca</button><button class="btn" @click="grouping = true">Grupos</button></template></div>
  <div v-if="groups.data.value?.length" class="chips" style="margin-top: 10px"><button class="chip" :class="{ on: !group }" @click="group = 0">Todos</button><button v-for="g in groups.data.value" :key="g.id" class="chip" :class="{ on: group === g.id }" @click="group = g.id">{{ g.descripcion }}</button></div>
  <p v-if="list.error.value" class="note" role="alert">{{ list.error.value }} <button class="btn quiet" @click="list.load()">Reintentar</button></p>
  <p v-else-if="!list.data.value" class="empty" role="status">Cargando personajes…</p>
  <div v-if="shown.length" class="list"><div v-for="c in shown" :key="c.id"><img class="av" :src="abs(c.imagen)" alt="" loading="lazy" />
    <span class="grow"><strong class="cut" style="display: block">{{ c.nombre }}</strong><small class="hint">{{ [c.jugadores?.map((j: any) => j.nombre).join(', '), c.rol, c.modeloFichaNombre || 'Sin ficha', !c.visible && 'oculto', c.compartido && 'compartido'].filter(Boolean).join(' · ') }}</small></span>
    <button v-if="c.modeloFichaNombre || c.ficha_id" class="btn" @click="sheet = c.id">Ficha</button><button v-if="gm || c.puedeEditar" class="btn quiet" @click="form = c.id">Editar</button>
    <button v-if="gm || c.puedeEditar" class="btn quiet" :aria-label="`Más acciones con ${c.nombre}`" @click="more = c">Más…</button></div></div>
  <p v-else-if="list.data.value" class="empty">{{ list.data.value.length ? 'Ningún personaje coincide.' : 'Esta partida aún no tiene personajes visibles.' }}</p>

  <PlayModal v-if="form !== null" :title="form ? 'Editar personaje' : 'Crear personaje'" @close="form = null"><CharacterForm :game="game" :id="form || undefined" @close="form = null" @saved="put" /></PlayModal>
  <PlayModal v-if="more" :title="more.nombre" @close="more = null"><CharacterActions :game="game" :character="more" :gm="gm" @close="more = null" @change="reload" @removed="(id) => { list.data.value = list.data.value!.filter((x) => x.id !== id) }" /></PlayModal>
  <PlayModal v-if="sheet" title="Ficha" wide @close="sheet = 0"><Sheet :id="sheet" :game="game" @close="sheet = 0" /></PlayModal>
  <PlayModal v-if="library" title="Biblioteca de personajes" wide @close="library = false"><SheetLibrary :game="game" :groups="groups.data.value ?? []" @copied="reload" /></PlayModal>
  <PlayModal v-if="grouping" title="Grupos de personajes" @close="grouping = false"><CharacterGroups :game="game" :groups="groups.data.value ?? []" @change="groups.data.value = $event" /></PlayModal>
</template>
<style scoped>.wrap { flex-wrap: wrap } .wrap .grow { min-width: 200px }</style>
