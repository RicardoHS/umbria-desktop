<script setup lang="ts">
import { ref } from 'vue'
import { act } from '../lib/api'
import { fighterName } from '../lib/play-combat'
import Icon from './Icon.vue'
import PlayModal from './PlayModal.vue'

/** Los combatientes de un grupo comparten iniciativa y se numeran. */
const p = defineProps<{ combat: number; groups: any[]; fighters: any[] }>()
const emit = defineEmits<{ close: []; done: [] }>()
let k = 0
const groups = ref(p.groups.map((g) => ({ key: ++k, id: g.id, name: g.descripcion }))), error = ref(''), busy = ref(false)
const rows = ref(p.fighters.map((a) => ({ id: a.id, name: fighterName(a), group: groups.value.find((g) => g.id === a.grupo_id)?.key ?? 0, order: a.numero ?? 0 })))
const add = () => groups.value.push({ key: ++k, id: 0, name: '' })
const drop = (key: number) => { groups.value = groups.value.filter((g) => g.key !== key); rows.value.forEach((r) => { if (r.group === key) r.group = 0 }) }
async function save() {
  busy.value = true; error.value = ''
  const of = (g: number) => rows.value.filter((r) => r.group === g)
  try {
    // Un grupo sin nadie desaparece al guardar.
    await act('play.saveGroups', p.combat, groups.value.filter((g) => of(g.key).length).map((g) => ({ id: g.id, name: g.name.trim(), members: of(g.key).map((r) => ({ id: r.id, order: r.order || 0 })) })), of(0).map((r) => r.id))
    emit('done')
  } catch (e: any) { error.value = e.message } finally { busy.value = false }
}
</script>
<template>
  <PlayModal title="Grupos del combate" @close="emit('close')">
    <form @submit.prevent="save">
      <p class="hint">Quienes comparten grupo actúan con la misma iniciativa. El número distingue a cada uno: Lobo 1, Lobo 2…</p>
      <div class="gs"><div v-for="g in groups" :key="g.key" class="row"><input v-model="g.name" class="field" maxlength="90" placeholder="Nombre del grupo" aria-label="Nombre del grupo" required /><button type="button" class="ico" title="Deshacer grupo" aria-label="Deshacer grupo" @click="drop(g.key)"><Icon n="x" /></button></div>
        <button type="button" class="btn" @click="add"><Icon n="plus" />Grupo nuevo</button></div>
      <div class="list"><div v-for="r in rows" :key="r.id"><span class="grow cut">{{ r.name }}</span><select v-model="r.group" class="field" :aria-label="`Grupo de ${r.name}`"><option :value="0">Sin grupo</option><option v-for="g in groups" :key="g.key" :value="g.key">{{ g.name || 'Grupo nuevo' }}</option></select><input v-model.number="r.order" class="field n" type="number" min="0" max="9999" :disabled="!r.group" :aria-label="`Número de ${r.name}`" title="0: sin número" /></div></div>
      <p v-if="error" class="note" role="alert">{{ error }}</p>
      <div class="row"><button class="btn main" :disabled="busy">Guardar grupos</button><button type="button" class="btn quiet" @click="emit('close')">Cancelar</button></div>
    </form>
  </PlayModal>
</template>
<style scoped>.gs { display: grid; gap: 6px; justify-items: start } .gs .row { width: 100% } .list > * { padding: 7px 12px } .n { width: 74px }</style>
