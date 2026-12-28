<script setup lang="ts">
import { onMounted, reactive, ref } from 'vue'
import { KINDS, type Entry, type Ref } from '../../core/wiki'
import { api } from '../lib/api'
import { attempt, state, toast } from '../lib/store'
import Icon from './Icon.vue'

/** Apuntar algo de la partida, de cero o a partir de un mensaje. Si ya hay una entrada con ese nombre, se amplía en vez de repetirla. */
const p = defineProps<{ game: number; seed?: Entry; id?: string; kind?: 'pj' | 'pnj'; char?: number; name?: string; quote?: string; from?: { scene: number; msg: number; who: string } }>()
const emit = defineEmits<{ saved: [entry: Entry] }>()
const e = reactive<Partial<Entry>>({ game: p.game, kind: p.kind ?? 'pista', char: p.char, name: p.name ?? '', aliases: [], text: '', refs: [] }), all = ref<Entry[]>([]), names = ref(''), into = ref(''), busy = ref(false)
const link = (): Ref[] => (p.from ? [{ scene: p.from.scene, msg: p.from.msg, who: p.from.who, quote: p.quote }] : [])
onMounted(async () => {
  if (p.seed) {
    Object.assign(e, { ...p.seed, id: undefined })
    names.value = p.seed.aliases.join(', ')
  }
  all.value = await api.wiki(p.game)
  const old = all.value.find(x => p.id ? x.id === p.id : p.char && x.char === p.char)
  if (old) { Object.assign(e, old); names.value = old.aliases.join(', ') }
  else if (p.quote && p.quote.length > 60) e.text = `«${p.quote}»`
})
const close = () => { state.entry = null }
async function save() {
  busy.value = true
  const target = into.value ? all.value.find((x) => x.id === into.value) : undefined
  const refs = (old: Ref[] = []) => [...link().filter((r) => !old.some((o) => o.msg === r.msg)), ...old]
  const ok = await attempt(api.putEntry(target ? { ...target, text: [target.text, e.text].filter(Boolean).join('\n\n'), refs: refs(target.refs) } : { ...e, aliases: names.value.split(',').map((s) => s.trim()).filter(Boolean), refs: refs(e.refs) }))
  busy.value = false
  if (ok) { emit('saved', ok); toast('Apuntado en la enciclopedia.'); close() }
}
</script>
<template>
  <div class="veil" @mousedown.self="close" @keydown.esc="close"><div class="modal" role="dialog" aria-label="Enciclopedia">
    <h2>{{ id ? 'Editar la entrada' : 'Apuntar en la enciclopedia' }}</h2>
    <form @submit.prevent="save">
      <label v-if="!id && all.length && from" class="f">Dónde<select v-model="into" class="field" style="width: 100%"><option value="">En una entrada nueva</option><option v-for="x in all" :key="x.id" :value="x.id">En «{{ x.name }}»</option></select></label>
      <template v-if="!into"><label class="f">Nombre<input v-model="e.name" class="field" required maxlength="120" autofocus placeholder="La Garza Coja" /></label>
        <div class="chips" role="group" aria-label="Qué es"><button v-for="(t, k) in KINDS" :key="k" type="button" class="chip" :class="{ on: e.kind === k }" :aria-pressed="e.kind === k" @click="e.kind = k">{{ t }}</button></div>
        <label class="f">Otros nombres<input v-model="names" class="field" placeholder="la taberna, la Garza" /><small>Separados por comas. También se reconocerán en los mensajes.</small></label></template>
      <label class="f">Lo que sabes<textarea v-model="e.text" class="field" rows="6" spellcheck="true" lang="es" /></label>
      <label v-if="e.kind === 'pista' && !into" class="c"><input v-model="e.solved" type="checkbox" />Resuelta</label>
      <p v-if="from" class="hint"><Icon n="link" style="width: 14px; vertical-align: -3px" /> Quedará enlazada al mensaje de {{ from.who }}.</p>
      <div class="row"><button class="btn main" :disabled="busy || (!into && !e.name?.trim())">Guardar</button><button type="button" class="btn quiet" @click="close">Cancelar</button><span class="grow" /><small class="hint">Solo la ves tú.</small></div>
    </form>
  </div></div>
</template>
