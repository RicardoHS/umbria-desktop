<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { api } from '../lib/api'
import { attempt, useCached } from '../lib/store'
import SheetList from './SheetList.vue'

/** Carpeta de anexos que guarda equipo, armas, conjuros… con los mismos campos que un grupo de la ficha. */
const p = defineProps<{ folder: any; game: number; canEdit?: boolean }>()
const path = () => `/info/carpeta/${p.folder.id}?accion=grupo_ficha`, d = useCached(path, 30_000), x = computed(() => d.data.value)
watch(() => p.folder.id, d.load, { immediate: true })
const list = ref<any[]>([]); watch(x, (v) => { list.value = v?.elementos ?? [] }, { immediate: true })
// Se presenta como si fuera la lista de un personaje: así se maneja igual que en la ficha.
const as = computed(() => ({ id: 0, nombre: p.folder.titulo, listasPorGrupo: { [x.value.grupo.id]: list.value }, ordenesLista: {} }))
const reload = async () => { const v = await attempt(api.fresh(path())); if (v) d.data.value = v }
const g = computed(() => p.folder.grupo_ficha), from = computed(() => (g.value?.titulo ? `«${g.value.titulo}»${g.value.ficha ? ` de la ficha «${g.value.ficha}»` : ''}` : 'un grupo de la ficha'))
</script>
<template>
  <p class="soft" style="margin-bottom: 14px">Lista con los campos de {{ from }}.</p>
  <p v-if="d.error.value && !x" class="note" role="alert">{{ d.error.value }} <button class="btn quiet" @click="d.load">Reintentar</button></p>
  <p v-else-if="!x" class="soft" role="status">Cargando la lista…</p>
  <template v-else>
    <p v-if="x.desajustado" class="note">Ese grupo ya no existe en el modelo de ficha. Los elementos se conservan, pero no se pueden cambiar.</p>
    <SheetList v-if="x.grupo" :key="folder.id" :character="as" :group="x.grupo" :game="game" :annex="folder.id" :can-move="x.puede_trasladar" :editable="canEdit && x.puede_editar && !x.desajustado" @change="reload" @items="list = $event" />
    <p v-else-if="!x.desajustado" class="soft">No se ha podido mostrar la lista.</p>
  </template>
</template>
