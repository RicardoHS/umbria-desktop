<script setup lang="ts">
import { computed, ref } from 'vue'
import type { Entry } from '../../core/wiki'
import { canBeAlias, related } from '../../core/wiki-links'
import { toast } from '../lib/store'
import { associate } from '../lib/wiki'
import PlayModal from './PlayModal.vue'
import WikiPick from './WikiPick.vue'

/** Une una entrada con otra: porque son lo mismo con dos nombres, o porque tienen que ver. */
const p = defineProps<{ from: Entry; entries: Entry[] }>()
const emit = defineEmits<{ close: []; done: [id: string] }>()
const alias = canBeAlias(p.from), how = ref<'same' | 'related'>(alias ? 'same' : 'related'), to = ref<Entry | null>(null), busy = ref(false), bad = ref('')
const skip = computed(() => new Set(how.value === 'related' ? related(p.from, p.entries).map(e => e.id) : []))
const target = computed(() => to.value && !skip.value.has(to.value.id) ? to.value : null)
const hint = computed(() => {
  const t = target.value
  if (!t) return how.value === 'same' ? `«${p.from.name}» pasará a ser un sinónimo de la entrada que elijas.` : 'Cada una mostrará un enlace a la otra.'
  return how.value === 'same' ? `«${p.from.name}» será un sinónimo de «${t.name}», con sus notas y mensajes.` : `«${p.from.name}» y «${t.name}» se enlazarán entre sí.`
})
async function save() {
  if (!target.value || busy.value) return
  busy.value = true; bad.value = ''
  try {
    const id = await associate(how.value, p.from, target.value)
    toast(how.value === 'same' ? `«${p.from.name}» ya es un sinónimo de «${target.value.name}».` : 'Entradas relacionadas.')
    emit('done', id)
  } catch (e: any) { bad.value = e.message } finally { busy.value = false }
}
</script>
<template>
  <PlayModal :title="`Asociar «${from.name}»`" @close="emit('close')">
    <form @submit.prevent="save">
      <div v-if="alias" class="chips" role="group" aria-label="Cómo se asocian">
        <button type="button" class="chip" :class="{ on: how === 'same' }" :aria-pressed="how === 'same'" @click="how = 'same'">Es un sinónimo de…</button>
        <button type="button" class="chip" :class="{ on: how === 'related' }" :aria-pressed="how === 'related'" @click="how = 'related'">Está relacionada con…</button>
      </div>
      <WikiPick class="find" :from="from" :entries="entries" :skip="skip" :on="target?.id" @pick="to = $event" />
      <p v-if="bad" class="note" role="alert">{{ bad }}</p>
      <div class="row end"><span class="grow soft">{{ hint }}</span><button type="button" class="btn quiet" :disabled="busy" @click="emit('close')">Cancelar</button><button class="btn main" :disabled="!target || busy">Asociar</button></div>
    </form>
  </PlayModal>
</template>
<style scoped>.find { margin: 12px 0 8px } .end { margin-top: 14px }</style>
