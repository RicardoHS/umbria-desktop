<script setup lang="ts">
import { computed, onMounted, reactive, ref, shallowRef } from 'vue'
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
/** Entradas con las que se asocia. Como mucho una es `same`: esta es un sinónimo suyo y se guarda dentro de ella. */
const add = ref<Entry[]>([]), gone = ref<string[]>([]), into = ref(''), kept = shallowRef<Entry>()
const entries = computed(() => book(p.game, true)?.entries ?? [])
const self = computed(() => ({ ...e, id: e.id ?? p.seed?.id ?? '', aliases: names.value.split(',').map((s) => s.trim()).filter(Boolean) }) as Entry)
const now = computed(() => [...related(self.value, entries.value).filter((x) => !gone.value.includes(x.id)), ...add.value])
const taken = computed(() => new Set([self.value.id, ...now.value.map((x) => x.id)]))
const target = computed(() => now.value.find((x) => x.id === into.value)), canSame = computed(() => canBeAlias(self.value))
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
const stored = async (id: string) => (await api.wiki(p.game)).find((x) => x.id === id)
const close = () => { state.entry = null }
function join(x: Entry) { if (gone.value.includes(x.id)) gone.value = gone.value.filter((id) => id !== x.id); else add.value = [...add.value, x] }
function part(x: Entry) { if (into.value === x.id) into.value = ''; if (add.value.includes(x)) add.value = add.value.filter((y) => y !== x); else gone.value = [...gone.value, x.id] }
async function save() {
  if (busy.value) return
  busy.value = true; error.value = ''
  try {
    const refs = [...link().filter((r) => !e.refs!.some((o) => o.msg === r.msg)), ...e.refs!], own = { ...self.value, refs }
    const same = target.value
    // Si algo falla a medias, volver a guardar sigue por donde iba y no crea otra.
    let ok = kept.value
    if (!ok) {
      if (same && !e.id) ok = await addTo(same, { ...own, name: own.name.trim() || same.name })
      else {
        ok = await api.putEntry({ ...own, id: e.id })
        e.id = ok.id; e.refs = refs
        if (same) { const id = await associate('same', ok, same); ok = (await stored(id)) ?? ok }
      }
      if (same) kept.value = ok
    }
    for (const x of add.value.filter((y) => y !== same)) { await associate('related', ok, x); add.value = add.value.filter((y) => y !== x); ok = (await stored(ok.id)) ?? ok; e.links = ok.links }
    for (const id of [...gone.value]) { const x = entries.value.find((y) => y.id === id); if (x && !same) await dissociate(ok, x, entries.value); gone.value = gone.value.filter((y) => y !== id) }
    emit('saved', ok); toast(same ? `Añadido a «${ok.name}».` : 'Apuntado en la enciclopedia.'); close()
  } catch (x: any) { error.value = x.message } finally { busy.value = false }
}
</script>
<template>
  <div class="veil" @mousedown.self="close" @keydown.esc="close"><div class="modal" role="dialog" aria-label="Enciclopedia">
    <h2>{{ id ? 'Editar la entrada' : 'Apuntar en la enciclopedia' }}</h2>
    <form @submit.prevent="save">
      <label class="f">Nombre<input v-model="e.name" class="field" :required="!target" maxlength="120" autofocus placeholder="La Garza Coja" /><small v-if="target">Será un sinónimo de «{{ target.name }}». Déjalo vacío si solo quieres añadirle algo.</small></label>
      <div v-if="!target" class="chips" role="group" aria-label="Qué es"><button v-for="(t, k) in KINDS" :key="k" type="button" class="chip" :class="{ on: e.kind === k }" :aria-pressed="e.kind === k" @click="e.kind = k">{{ t }}</button></div>
      <div v-if="entries.length" class="f2"><span class="cap">Asociar con</span>
        <ul v-if="now.length" class="list"><li v-for="x in now" :key="x.id"><Cover :image="x.image" :title="x.name" /><span class="grow"><strong class="cut">{{ x.name }}</strong><small class="soft">{{ KINDS[x.kind] }}</small></span>
          <span class="seg" role="group" :aria-label="`Qué tiene que ver con ${x.name}`"><button type="button" :class="{ on: into !== x.id }" :aria-pressed="into !== x.id" title="Son cosas distintas que tienen que ver" @click="into === x.id && (into = '')">Relacionada</button><button type="button" :class="{ on: into === x.id }" :aria-pressed="into === x.id" :disabled="!canSame" :title="canSame ? 'Es lo mismo con otro nombre: se guarda todo en esa entrada' : 'Un personaje de la partida no puede ser sinónimo de otra entrada'" @click="into = x.id">Sinónimo</button></span>
          <button type="button" class="ico" :title="`Quitar ${x.name}`" :aria-label="`Quitar ${x.name}`" @click="part(x)"><Icon n="x" /></button></li></ul>
        <WikiPick :from="self" :entries="entries" :skip="taken" lazy label="Buscar entradas para asociar" @pick="join" /></div>
      <label class="f">Otros nombres<input v-model="names" class="field" placeholder="la taberna, la Garza" /><small>Separados por comas. También se reconocerán en los mensajes.</small></label>
      <label class="f">Lo que sabes<textarea v-model="e.text" class="field" rows="5" spellcheck="true" lang="es" /></label>
      <label v-if="e.kind === 'pista' && !target" class="c"><input v-model="e.solved" type="checkbox" />Resuelta</label>
      <p v-if="from" class="hint"><Icon n="link" style="width: 14px; vertical-align: -3px" /> Quedará enlazada al mensaje de {{ from.who }}.</p>
      <p v-if="error" class="note" role="alert" style="margin: 0">{{ error }}</p>
      <div class="row"><button class="btn main" :disabled="busy || (!target && !e.name?.trim())">{{ target ? `Guardar en «${target.name.length > 24 ? target.name.slice(0, 22) + '…' : target.name}»` : 'Guardar' }}</button><button type="button" class="btn quiet" @click="close">Cancelar</button><span class="grow" /><small class="hint">Solo la ves tú.</small></div>
    </form>
  </div></div>
</template>
<style scoped>
.f2 { display: grid; gap: 6px } .cap { font-weight: 500 } ul { margin: 0; padding: 0; list-style: none } ul.list > li { padding: 6px 6px 6px 10px; gap: 10px } li .cover { width: 28px; height: 32px; border-radius: 7px; font-size: 11px } li strong, li small { display: block } li .seg { flex: none } li .seg button:disabled { opacity: .4 }
</style>
