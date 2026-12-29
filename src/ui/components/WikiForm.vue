<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue'
import { KINDS, type Entry, type Ref } from '../../core/wiki'
import { canBeAlias, related } from '../../core/wiki-links'
import { api } from '../lib/api'
import { state, toast } from '../lib/store'
import { addTo, associate, book, dissociate } from '../lib/wiki'
import Cover from './Cover.vue'
import Icon from './Icon.vue'
import WikiPick from './WikiPick.vue'

/** Apuntar algo de la partida, de cero o a partir de un mensaje, y dejarlo asociado en el mismo paso. */
const p = defineProps<{ game: number; seed?: Entry; id?: string; kind?: 'pj' | 'pnj'; char?: number; name?: string; quote?: string; from?: { scene: number; msg: number; who: string } }>()
const emit = defineEmits<{ saved: [entry: Entry] }>()
const e = reactive<Partial<Entry>>({ game: p.game, kind: p.kind ?? 'pista', char: p.char, name: p.name ?? '', aliases: [], text: '', refs: [] }), names = ref(''), busy = ref(false), error = ref('')
/** `same`: no es una entrada nueva, sino otro nombre de una que ya existe. */
const how = ref<'new' | 'same'>('new'), into = ref<Entry | null>(null), add = ref<Entry[]>([]), gone = ref<string[]>([])
const entries = computed(() => book(p.game, true)?.entries ?? [])
const self = computed(() => ({ ...e, id: e.id ?? p.seed?.id ?? '', aliases: names.value.split(',').map((s) => s.trim()).filter(Boolean) }) as Entry)
const now = computed(() => [...related(self.value, entries.value).filter((x) => !gone.value.includes(x.id)), ...add.value])
const taken = computed(() => new Set([self.value.id, ...now.value.map((x) => x.id)]))
const fresh = computed(() => !p.id && !e.id && canBeAlias({ ...self.value, id: p.seed?.id ?? '' }))
const link = (): Ref[] => (p.from ? [{ scene: p.from.scene, msg: p.from.msg, who: p.from.who, quote: p.quote }] : [])
onMounted(async () => {
  if (p.seed) {
    Object.assign(e, { ...p.seed, id: undefined })
    names.value = p.seed.aliases.join(', ')
  }
  const old = (await api.wiki(p.game)).find(x => p.id ? x.id === p.id : p.char && x.char === p.char)
  if (old) { Object.assign(e, old); names.value = old.aliases.join(', ') }
  else if (p.quote && p.quote.length > 60) e.text = `«${p.quote}»`
})
const close = () => { state.entry = null }
function join(x: Entry) { if (gone.value.includes(x.id)) gone.value = gone.value.filter((id) => id !== x.id); else add.value = [...add.value, x] }
function part(x: Entry) { if (add.value.includes(x)) add.value = add.value.filter((y) => y !== x); else gone.value = [...gone.value, x.id] }
async function save() {
  if (busy.value) return
  busy.value = true; error.value = ''
  try {
    const refs = [...link().filter((r) => !e.refs!.some((o) => o.msg === r.msg)), ...e.refs!], own = { ...self.value, refs }
    let ok: Entry
    if (how.value === 'same') ok = await addTo(into.value!, { ...own, name: own.name.trim() || into.value!.name })
    else {
      ok = await api.putEntry({ ...own, id: e.id })
      // Si algo falla desde aquí, volver a guardar no debe crear otra.
      e.id = ok.id; e.refs = refs
      for (const x of [...add.value]) { await associate('related', ok, x); add.value = add.value.filter((y) => y !== x); ok = (await api.wiki(p.game)).find((y) => y.id === ok.id) ?? ok; e.links = ok.links }
      for (const id of [...gone.value]) { const x = entries.value.find((y) => y.id === id); if (x) await dissociate(ok, x, entries.value); gone.value = gone.value.filter((y) => y !== id) }
    }
    emit('saved', ok); toast(how.value === 'same' ? `Añadido a «${ok.name}».` : 'Apuntado en la enciclopedia.'); close()
  } catch (x: any) { error.value = x.message } finally { busy.value = false }
}
</script>
<template>
  <div class="veil" @mousedown.self="close" @keydown.esc="close"><div class="modal" role="dialog" aria-label="Enciclopedia">
    <h2>{{ id ? 'Editar la entrada' : 'Apuntar en la enciclopedia' }}</h2>
    <form @submit.prevent="save">
      <div v-if="fresh && entries.length" class="seg" role="group" aria-label="Dónde"><button type="button" :class="{ on: how === 'new' }" :aria-pressed="how === 'new'" @click="how = 'new'">Entrada nueva</button><button type="button" :class="{ on: how === 'same' }" :aria-pressed="how === 'same'" @click="how = 'same'">Añadir a una que ya existe</button></div>
      <template v-if="how === 'same'">
        <div v-if="into" class="one"><Cover :image="into.image" :title="into.name" /><span class="grow"><strong class="cut">{{ into.name }}</strong><small class="soft">{{ KINDS[into.kind] }}</small></span><button type="button" class="btn quiet" @click="into = null">Cambiar</button></div>
        <WikiPick v-else :from="self" :entries="entries" :skip="taken" label="Buscar la entrada" @pick="into = $event" />
        <label class="f">Otro nombre<input v-model="e.name" class="field" maxlength="120" placeholder="Opcional" /><small>Se reconocerá en los mensajes como {{ into ? `«${into.name}»` : 'la entrada que elijas' }}.</small></label>
      </template>
      <template v-else><label class="f">Nombre<input v-model="e.name" class="field" required maxlength="120" autofocus placeholder="La Garza Coja" /></label>
        <div class="chips" role="group" aria-label="Qué es"><button v-for="(t, k) in KINDS" :key="k" type="button" class="chip" :class="{ on: e.kind === k }" :aria-pressed="e.kind === k" @click="e.kind = k">{{ t }}</button></div>
        <label class="f">Otros nombres<input v-model="names" class="field" placeholder="la taberna, la Garza" /><small>Separados por comas. También se reconocerán en los mensajes.</small></label></template>
      <label class="f">Lo que sabes<textarea v-model="e.text" class="field" :rows="how === 'same' ? 4 : 5" spellcheck="true" lang="es" /></label>
      <div v-if="how === 'new' && entries.length" class="f2"><span class="cap">Relacionada con</span>
        <div v-if="now.length" class="chips"><span v-for="x in now" :key="x.id" class="chip rel"><Cover :image="x.image" :title="x.name" />{{ x.name }}<button type="button" class="x" :title="`Quitar ${x.name}`" :aria-label="`Quitar ${x.name}`" @click="part(x)"><Icon n="x" /></button></span></div>
        <WikiPick :from="self" :entries="entries" :skip="taken" lazy label="Buscar entradas relacionadas" @pick="join" /></div>
      <label v-if="e.kind === 'pista' && how === 'new'" class="c"><input v-model="e.solved" type="checkbox" />Resuelta</label>
      <p v-if="from" class="hint"><Icon n="link" style="width: 14px; vertical-align: -3px" /> Quedará enlazada al mensaje de {{ from.who }}.</p>
      <p v-if="error" class="note" role="alert" style="margin: 0">{{ error }}</p>
      <div class="row"><button class="btn main" :disabled="busy || (how === 'same' ? !into : !e.name?.trim())">{{ how === 'same' ? 'Añadir' : 'Guardar' }}</button><button type="button" class="btn quiet" @click="close">Cancelar</button><span class="grow" /><small class="hint">Solo la ves tú.</small></div>
    </form>
  </div></div>
</template>
<style scoped>
form > :deep(div > .pick:not(.lazy)) { max-height: 220px }
.f2 { display: grid; gap: 6px } .cap { font-weight: 500 } .rel { padding: 3px 4px 3px 4px; color: var(--text); background: var(--tint); border-color: transparent } .rel .cover { width: 20px; height: 20px; border-radius: 50%; font-size: 8px } .x { display: grid; place-items: center; width: 20px; height: 20px; border-radius: 50% } .x:hover { background: var(--hover) } .x svg { width: 12px; height: 12px }
.one { display: flex; align-items: center; gap: 12px; padding: 8px 10px; border: 1px solid var(--line); border-radius: 10px } .one .cover { width: 34px; height: 39px; border-radius: 8px; font-size: 13px } .one strong, .one small { display: block }
</style>
