<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { act, api } from '../lib/api'
import { download, readFile } from '../lib/game'
import { toast } from '../lib/store'

/** Lo que se puede hacer con un personaje además de editarlo. */
const p = defineProps<{ game: number; character: any; gm?: boolean }>()
const emit = defineEmits<{ change: []; removed: [id: number]; close: [] }>()
type What = 'update' | 'duplicate' | 'copy' | 'share' | 'save' | 'load' | 'remove'
const own = computed(() => p.gm || p.character.puedeEditar)
const LIST = computed(() => ([
  ['update', 'Poner al día la ficha', 'Añade los campos nuevos que tenga el modelo', p.character.puedeEditar && p.character.nueva_version_ficha],
  ['duplicate', 'Duplicar', 'Crea otro igual en esta partida', p.gm], ['copy', 'Copiar a otra partida', 'A una partida que dirijas', own.value],
  ['save', 'Guardar copia en este equipo', 'Descarga un archivo con todos sus datos', own.value], ['load', 'Recuperar desde una copia', 'Sustituye los datos de la ficha', p.gm],
  ['share', 'Publicar en la biblioteca', 'Cualquiera podrá verlo y copiarlo', own.value], ['remove', 'Borrar', 'No se puede deshacer', p.gm],
] as [What, string, string, boolean][]).filter((x) => x[3]))
const at = ref<What | ''>(''), busy = ref(false), error = ref(''), name = ref(`${p.character.nombre} (copia)`), dests = ref<any[] | null>(null), dest = ref(0), file = ref<File | null>(null)
const TEXT: Partial<Record<What, string>> = {
  update: 'Se añadirán los campos nuevos del modelo. Los datos que ya tiene se conservan.', share: 'La ficha completa será pública en la biblioteca de Umbría y otras personas podrán copiarla. Comprueba que no tiene nada privado.',
  load: 'Se sustituirán todos los datos de la ficha por los del archivo. Se conservan su nombre, sus jugadores y sus mensajes.', remove: 'Se borra el personaje con su ficha. Esta acción no se puede deshacer.',
}
async function pick(k: What) {
  error.value = ''
  if (k === 'save') return run(k)
  at.value = k
  if (k === 'copy' && !dests.value) try { dests.value = (await api.fresh(`/personajes/api/acciones-partida/${p.game}/${p.character.id}`)).destinos ?? [] } catch (e: any) { error.value = e.message }
}
async function run(k = at.value) {
  if (busy.value) return
  busy.value = true; error.value = ''
  const id = p.character.id
  try {
    if (k === 'save') { download(p.character.nombre, await act('game.exportCharacter', p.game, id)); toast('Copia guardada en la carpeta de descargas.') }
    else {
      const r = k === 'update' ? await act('game.updateSheet', id) : k === 'duplicate' ? await act('game.duplicateCharacter', p.game, id, name.value.trim()) : k === 'copy' ? await act('game.copyCharacter', p.game, id, dest.value)
        : k === 'share' ? await act('game.shareCharacter', p.game, id) : k === 'load' ? await act('game.importCharacter', p.game, id, ...(await readFile(file.value!))) : await act('game.removeCharacter', p.game, id)
      toast(r?.mensaje || (k === 'remove' ? 'Personaje borrado.' : 'Hecho.'))
      if (k === 'remove') emit('removed', id); else emit('change')
      emit('close')
    }
  } catch (e: any) { error.value = e.message } finally { busy.value = false }
}
onMounted(() => { if (LIST.value.length === 1) pick(LIST.value[0][0]) })
const ok = computed(() => (at.value === 'duplicate' ? !!name.value.trim() : at.value === 'copy' ? !!dest.value : at.value === 'load' ? !!file.value : true))
</script>
<template>
  <div v-if="!at" class="list" style="margin: 0"><button v-for="[k, t, h] in LIST" :key="k" :disabled="busy" @click="pick(k)"><span class="grow"><strong :class="{ bad: k === 'remove' }">{{ t }}</strong><small class="hint" style="display: block">{{ h }}</small></span></button><p v-if="!LIST.length" class="soft">No puedes hacer nada más con este personaje.</p></div>
  <form v-else @submit.prevent="run()"><strong>{{ LIST.find((x) => x[0] === at)?.[1] }}</strong>
    <p v-if="TEXT[at]">{{ TEXT[at] }}</p>
    <label v-if="at === 'duplicate'" class="f">Nombre del nuevo personaje<input v-model="name" class="field" maxlength="250" @vue:mounted="$event.el.focus()" /></label>
    <template v-if="at === 'copy'"><p v-if="!dests && !error" class="soft" role="status">Buscando tus partidas…</p><p v-else-if="dests && !dests.length" class="soft">No diriges ninguna otra partida a la que se pueda copiar.</p>
      <label v-else-if="dests" class="f">Partida<select v-model="dest" class="field" style="width: 100%"><option :value="0" disabled>Elige una partida</option><option v-for="d in dests" :key="d.id" :value="d.id">{{ d.titulo }}</option></select></label></template>
    <label v-if="at === 'load'" class="f">Archivo de la copia<input type="file" accept=".json,application/json" class="field" @change="file = ($event.target as HTMLInputElement).files?.[0] ?? null" /></label>
    <div class="row"><button class="btn" :class="at === 'remove' ? 'danger' : 'main'" :disabled="busy || !ok">{{ busy ? 'Un momento…' : at === 'remove' ? 'Borrar para siempre' : at === 'load' ? 'Sustituir los datos' : at === 'share' ? 'Publicar' : 'Aceptar' }}</button><button type="button" class="btn quiet" @click="at = ''; error = ''">Volver</button></div></form>
  <p v-if="error" class="note" role="alert">{{ error }}</p>
</template>
<style scoped>.bad { color: var(--bad) } form { display: grid; gap: 14px }</style>
