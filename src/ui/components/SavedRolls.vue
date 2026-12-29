<script setup lang="ts">
import { computed, nextTick, ref } from 'vue'
import { drop, popup, type Items } from '../lib/menu'
import { keep, shelf } from '../lib/reading'
import { dropRoll, NAME_MAX, putRoll, rollsFor, sameRoll, type SavedRoll } from '../lib/saved-dice'
import { attempt } from '../lib/store'
import Icon from './Icon.vue'

/** Tiradas guardadas con nombre: tocar el nombre la prepara; el dado la tira. `open` indica que aquí no se puede tirar en secreto. */
const p = defineProps<{ game: number; formula: string; motivo: string; hidden?: boolean; open?: boolean; busy?: boolean; bad?: boolean }>()
const emit = defineEmits<{ pick: [SavedRoll]; roll: [SavedRoll] }>()
const list = computed(() => rollsFor(shelf.dice, p.game)), field = ref<HTMLInputElement>()
const form = ref<{ name: string; here: boolean; old?: SavedRoll } | null>(null), last = ref<SavedRoll>()
const row = computed<SavedRoll | null>(() => {
  const f = form.value, name = f?.name.trim()
  if (!f || !name) return null
  const from = f.old ?? { formula: p.formula, motivo: p.motivo.trim(), hidden: !!p.hidden }
  return { formula: from.formula, motivo: from.motivo, hidden: from.hidden, name, game: f.here ? p.game : 0 }
})
const taken = computed(() => !!row.value && shelf.dice.some((x) => sameRoll(x, row.value!) && !(form.value!.old && sameRoll(x, form.value!.old))))
async function ask(old?: SavedRoll) {
  const from = old ?? last.value
  form.value = { name: from?.name ?? p.motivo.trim().slice(0, NAME_MAX), here: !!from?.game, old }
  await nextTick(); field.value?.select()
}
function save() {
  if (!row.value || (!form.value!.old && p.bad)) return
  last.value = row.value
  attempt(keep('dice', putRoll(shelf.dice, row.value, form.value!.old)))
  form.value = null
}
const off = (x: SavedRoll) => !!p.open && x.hidden
const pick = (x: SavedRoll) => { if (off(x)) return; last.value = x; emit('pick', x) }
const roll = (x: SavedRoll) => { if (off(x) || p.busy) return; last.value = x; emit('roll', x) }
const remove = (x: SavedRoll) => { if (last.value && sameRoll(last.value, x)) last.value = undefined; form.value = null; attempt(keep('dice', dropRoll(shelf.dice, x))) }
const items = (x: SavedRoll): Items => [{ t: 'Tirar ahora', i: 'dice', off: off(x) || p.busy, run: () => roll(x) }, { t: 'Cambiar nombre', i: 'edit', run: () => ask(x) }, '-', { t: 'Borrar', i: 'trash', danger: true, run: () => remove(x) }]
const about = (x: SavedRoll) => off(x) ? 'Es una tirada oculta y en los tableros no se puede tirar en secreto.' : [x.formula, x.motivo, x.hidden && 'oculta', x.game && 'solo en esta partida'].filter(Boolean).join(' · ')
</script>
<template>
  <div class="mine" role="group" aria-label="Tiradas guardadas">
    <span v-for="x in list" :key="`${x.game}|${x.name}`" class="one" :class="{ off: off(x) }" :title="about(x)" @contextmenu="popup($event, items(x))">
      <button type="button" class="cut name" :disabled="off(x)" @click="pick(x)"><Icon v-if="x.hidden" n="lock" />{{ x.name }}</button>
      <button type="button" :disabled="off(x) || busy" :title="`Tirar ${x.name} (${x.formula})`" :aria-label="`Tirar ${x.name}`" @click="roll(x)"><Icon n="dice" /></button>
      <button type="button" title="Más opciones" :aria-label="`Opciones de ${x.name}`" @click="drop($event, items(x))"><Icon n="more" /></button>
    </span>
    <button v-if="!form" type="button" class="btn quiet" :disabled="bad" title="Se guarda en este equipo para usarla otra vez" @click="ask()"><Icon n="star" />Guardar tirada</button>
    <div v-else class="ask" @keydown.esc.stop.prevent="form = null" @keydown.enter.stop.prevent="save">
      <input ref="field" v-model="form.name" class="field" :maxlength="NAME_MAX" placeholder="Nombre de la tirada" aria-label="Nombre de la tirada" />
      <label class="c"><input v-model="form.here" type="checkbox" />Solo en esta partida</label>
      <button type="button" class="btn" :disabled="!row || (!form.old && bad)" @click="save">{{ taken ? 'Reemplazar' : 'Guardar' }}</button>
      <button type="button" class="ico" title="Cancelar" aria-label="Cancelar" @click="form = null"><Icon n="x" /></button>
    </div>
  </div>
</template>
<style scoped>
.mine, .ask { display: flex; flex-wrap: wrap; align-items: center; gap: 6px } .ask .field { width: 180px; padding-block: 5px }
.one { display: inline-flex; align-items: stretch; max-width: 100%; border: 1px solid var(--edge, var(--line)); border-radius: 8px; background: var(--raise); overflow: hidden } .one.off { opacity: .5 }
.one button { display: inline-flex; align-items: center; gap: 5px; padding: 4px 6px; color: var(--soft) } .one button:hover:not(:disabled) { background: var(--hover); color: var(--text) } .one svg { width: 15px; height: 15px; flex: none }
.one .name { padding-left: 10px; font-weight: 550; color: var(--text); max-width: 200px; display: block } .one .name svg { vertical-align: -2px; margin-right: 5px; color: var(--soft) } .one .name + button svg { color: var(--accent) }
</style>
