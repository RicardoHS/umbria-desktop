<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue'
import { api, shell } from '../lib/api'
import { download, read, type Open } from '../lib/autorol'
import { toast } from '../lib/store'

const p = defineProps<{ st: Open }>()
const f = reactive({ kind: 'json', numerar: 'N', from: 1, split: false, sinopsis: false, observaciones: false, page: 'A4', margins: 1, columns: 1, loose: true }), caps = ref<any[] | null>(null), pick = ref<number[]>([]), num = ref<number[]>([]), busy = ref(false), error = ref('')
const KINDS = [['json', 'Copia completa (JSON)', 'Para guardarla o importarla en otra historia.'], ['html', 'Librojuego en HTML', 'Se abre en cualquier navegador.'], ['txt', 'Librojuego en texto', 'Sin formato.'], ['pdf', 'Librojuego en PDF', 'Listo para imprimir.'], ['epub', 'Librojuego en EPUB', 'Para lectores electrónicos.']]
async function load() { error.value = ''; try { caps.value = (await read(`escenario/listado/${p.st.id}`)).escenarios; pick.value = caps.value!.map((c) => c.id); num.value = caps.value!.filter((c) => c.numeraSecciones).map((c) => c.id) } catch (e: any) { error.value = e.message } }
onMounted(load)
const flip = (l: number[], id: number) => (l.includes(id) ? l.filter((x) => x !== id) : [...l, id])
const can = computed(() => !!caps.value && (pick.value.length > 0 || (f.kind === 'json' ? f.loose : !caps.value.length)))
const url = computed(() => {
  const base = `/autorol/api/exportar/${f.kind}/${p.st.id}`
  if (f.kind === 'json') return f.loose && pick.value.length === caps.value?.length ? base : `${base}?${new URLSearchParams({ escenariosExportar: JSON.stringify(f.loose ? [...pick.value, 0] : pick.value) })}`
  return `${base}?${new URLSearchParams({ escenariosExportar: JSON.stringify(pick.value), escenariosNumerar: JSON.stringify(f.numerar === 'X' ? [] : num.value), numeroInicial: String(f.from || 1), numerar: f.numerar, separarEscenarios: String(f.split), sinopsis: String(f.sinopsis), observaciones: String(f.observaciones), pageSize: f.page, margins: String(f.margins), columns: String(f.columns) })}`
})
async function go() {
  busy.value = true
  try {
    const name = `${(p.st.story.value?.titulo ?? 'historia').replace(/[\\/:*?"<>|]/g, '').trim() || 'historia'}.${f.kind}`
    // PDF y EPUB son binarios: los descarga y guarda el proceso principal.
    if (f.kind === 'pdf' || f.kind === 'epub') { if (await shell('download', { path: url.value, name })) toast('Archivo guardado.') } else download(name, await api.html(url.value, 0), { json: 'application/json', html: 'text/html', txt: 'text/plain' }[f.kind]!)
  } catch (e: any) { toast(e.message, true) } finally { busy.value = false }
}
</script>
<template>
  <div class="scroll"><div class="page" style="max-width: 720px"><h1>Exportar</h1><p v-if="error" class="empty">{{ error }}<br /><button class="btn" @click="load">Reintentar</button></p>
    <div class="list"><label v-for="[k, t, d] in KINDS" :key="k" class="c"><input v-model="f.kind" type="radio" :value="k" name="autorol-export" /><span>{{ t }}<small class="hint" style="display: block">{{ d }}</small></span></label></div>
    <template v-if="caps?.length"><h2>Qué escenarios</h2><div class="list"><div v-for="c in caps" :key="c.id"><label class="c grow"><input type="checkbox" :checked="pick.includes(c.id)" @change="pick = flip(pick, c.id)" />{{ c.titulo }}</label><label v-if="f.kind !== 'json' && f.numerar !== 'X'" class="c soft"><input type="checkbox" :checked="num.includes(c.id)" @change="num = flip(num, c.id)" />Numerar</label></div><label v-if="f.kind === 'json'" class="c"><input v-model="f.loose" type="checkbox" />Escenas sin escenario</label></div></template>
    <div v-if="f.kind !== 'json'" class="g"><label class="f">Números de sección<select v-model="f.numerar" class="field"><option value="N">Numerar solo las que no tienen</option><option value="T">Volver a numerar todas</option><option value="X">Dejarlos como están</option></select></label><p v-if="f.numerar !== 'X'" class="hint">La web guarda los números nuevos en las escenas de la historia.</p><label v-if="f.numerar !== 'X'" class="f">Empezar en el<input v-model.number="f.from" class="field" type="number" min="1" style="width: 100px" /></label>
      <label class="c"><input v-model="f.sinopsis" type="checkbox" />Incluir la sinopsis</label><label class="c"><input v-model="f.observaciones" type="checkbox" />Incluir los comentarios del autor</label><label v-if="caps?.length" class="c"><input v-model="f.split" type="checkbox" />Separar los escenarios</label>
      <div v-if="f.kind === 'pdf'" class="row"><label class="f">Papel<select v-model="f.page" class="field"><option>A4</option><option>A5</option></select></label><label class="f">Márgenes (cm)<input v-model.number="f.margins" class="field" type="number" min="0" style="width: 100px" /></label><label class="f">Columnas<input v-model.number="f.columns" class="field" type="number" min="1" style="width: 100px" /></label></div></div>
    <button class="btn main" style="margin-top: 20px" :disabled="!can || busy" @click="go">{{ busy ? 'Preparando…' : 'Exportar' }}</button>
  </div></div>
</template>
<style scoped>h2 { font-size: 15px; margin: 24px 0 0 } .g { display: grid; gap: 12px; margin-top: 20px; justify-items: start }</style>
