<script setup lang="ts">
import { computed, ref } from 'vue'
import { fold, rankBy } from '../../core/search'
import { KINDS, type Entry } from '../../core/wiki'
import { canBeAlias, likely, related } from '../../core/wiki-links'
import { look } from '../lib/look'
import { toast } from '../lib/store'
import { associate } from '../lib/wiki'
import Cover from './Cover.vue'
import PlayModal from './PlayModal.vue'

/** Une una entrada con otra: porque son lo mismo con dos nombres, o porque tienen que ver. */
const p = defineProps<{ from: Entry; entries: Entry[] }>()
const emit = defineEmits<{ close: []; done: [id: string] }>()
const alias = canBeAlias(p.from), how = ref<'same' | 'related'>(alias ? 'same' : 'related'), q = ref(''), to = ref<Entry | null>(null), busy = ref(false), bad = ref('')
const known = computed(() => new Set(related(p.from, p.entries).map(e => e.id)))
const list = computed(() => rankBy(likely(p.from, p.entries), q.value, e => e.name, e => e.aliases.join(' '), undefined, look.scene.approximate)
  .filter(e => how.value === 'same' || !known.value.has(e.id)).slice(0, 60))
const target = computed(() => to.value && list.value.some(e => e.id === to.value!.id) ? to.value : null)
const hint = computed(() => {
  const t = target.value
  if (!t) return how.value === 'same' ? `«${p.from.name}» pasará a ser otro nombre de la entrada que elijas.` : 'Cada una mostrará un enlace a la otra.'
  return how.value === 'same' ? `«${p.from.name}» será otro nombre de «${t.name}», con sus notas y mensajes.` : `«${p.from.name}» y «${t.name}» se enlazarán entre sí.`
})
async function save() {
  if (!target.value || busy.value) return
  busy.value = true; bad.value = ''
  try {
    const id = await associate(how.value, p.from, target.value)
    toast(how.value === 'same' ? `«${p.from.name}» ya es otro nombre de «${target.value.name}».` : 'Entradas relacionadas.')
    emit('done', id)
  } catch (e: any) { bad.value = e.message } finally { busy.value = false }
}
const kind = (e: Entry) => { const a = e.aliases.filter(n => fold(n) !== fold(e.name)); return KINDS[e.kind] + (a.length ? ' · ' + a.join(', ') : '') }
</script>
<template>
  <PlayModal :title="`Asociar «${from.name}»`" @close="emit('close')">
    <form @submit.prevent="save">
      <div v-if="alias" class="chips" role="group" aria-label="Cómo se asocian">
        <button type="button" class="chip" :class="{ on: how === 'same' }" :aria-pressed="how === 'same'" @click="how = 'same'">Es lo mismo que…</button>
        <button type="button" class="chip" :class="{ on: how === 'related' }" :aria-pressed="how === 'related'" @click="how = 'related'">Está relacionado con…</button>
      </div>
      <input v-model="q" class="field find" type="search" placeholder="Buscar personaje, lugar, término…" aria-label="Buscar la otra entrada" />
      <div class="list pick"><button v-for="e in list" :key="e.id" type="button" :class="{ on: target?.id === e.id }" :aria-pressed="target?.id === e.id" @click="to = e"><Cover :image="e.image" :title="e.name" /><span class="nm"><strong class="cut">{{ e.name }}</strong><small class="soft cut">{{ kind(e) }}</small></span></button></div>
      <p v-if="!list.length" class="soft">Ninguna entrada coincide.</p>
      <p v-if="bad" class="note" role="alert">{{ bad }}</p>
      <div class="row end"><span class="grow soft">{{ hint }}</span><button type="button" class="btn quiet" :disabled="busy" @click="emit('close')">Cancelar</button><button class="btn main" :disabled="!target || busy">Asociar</button></div>
    </form>
  </PlayModal>
</template>
<style scoped>
.find { width: 100%; margin: 12px 0 8px }
.pick { max-height: min(340px, 42vh); overflow: auto }
.pick button { display: flex; gap: 12px; align-items: center; width: 100%; text-align: left }
.pick .on { background: var(--tint) }
.pick .cover { width: 34px; height: 39px; border-radius: 7px; font-size: 13px; flex: none }
.nm { min-width: 0; flex: 1 } .nm strong, .nm small { display: block }
.end { margin-top: 14px }
</style>
