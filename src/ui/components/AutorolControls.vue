<script setup lang="ts">
import { ref } from 'vue'
import { change, CMP, OPS, SET, type Control, type Link, type Open, type Text } from '../lib/autorol'
import { toast } from '../lib/store'
import Icon from './Icon.vue'

/** Condiciones para que se vea un texto o enlace, y lo que cambia en la partida al llegar a él. */
const p = defineProps<{ owner: Text | Link; kind: 'COND' | 'CONS'; st: Open; what: string }>()
const list = () => (p.kind === 'COND' ? p.owner.condiciones : p.owner.consecuencias), ops = p.kind === 'COND' ? CMP : SET, dl = `autorol-vars-${p.kind}-${Math.random().toString(36).slice(2)}`
const form = ref<{ id: number; slug: string; op: string; value: string } | null>(null), busy = ref(false), error = ref('')
const edit = (c?: Control) => { error.value = ''; form.value = c ? { id: c.id, slug: c.slug, op: c.control, value: String(c.valor ?? '') } : { id: 0, slug: '', op: ops[0], value: '1' } }
async function save() {
  const f = form.value
  if (!f?.slug.trim() || busy.value) return
  busy.value = true; error.value = ''
  try {
    const { item } = await change('saveControl', p.kind, f.id, p.owner, f.op, f.slug.trim(), f.value), l = list(), i = l.findIndex((c) => c.id === f.id)
    if (!item) throw new Error('La web no ha confirmado el cambio.')
    if (i < 0) l.push(item); else l[i] = item
    const g = p.st.graph.value
    if (g && !g.items.some((x) => x.slug === item.slug)) g.items.push({ id: 0, nombre: item.slug, slug: item.slug })
    form.value = null
  } catch (e: any) { error.value = e.message } finally { busy.value = false }
}
async function drop(c: Control) { busy.value = true; try { await change('removeControl', p.kind, c.id); const l = list(); l.splice(l.indexOf(c), 1); if (form.value?.id === c.id) form.value = null } catch (e: any) { toast(e.message, true) } finally { busy.value = false } }
</script>
<template>
  <div class="ct"><span class="soft">{{ kind === 'COND' ? `${what} solo se ve si…` : what === 'Este enlace' ? 'Al elegirlo…' : 'Al llegar a este texto…' }}</span>
    <span v-for="c in list()" :key="c.id" class="chip on"><button type="button" :title="`Modificar ${c.descripcion}`" @click="edit(c)">{{ c.slug }} {{ OPS[c.control] ?? c.control }} {{ c.valor }}</button><button type="button" :aria-label="`Quitar ${c.descripcion}`" :disabled="busy" @click="drop(c)">×</button></span>
    <button v-if="!form" type="button" class="chip" @click="edit()"><Icon n="plus" style="width: 12px" />{{ kind === 'COND' ? 'condición' : 'cambio' }}</button>
    <form v-else class="row" @submit.prevent="save" @keydown.esc.stop="form = null"><input v-model="form.slug" class="field" :list="dl" placeholder="Variable u objeto" aria-label="Variable u objeto" autofocus /><datalist :id="dl"><option v-for="i in st.graph.value?.items ?? []" :key="i.slug" :value="i.slug">{{ i.nombre }}</option></datalist><select v-model="form.op" class="field" aria-label="Operación"><option v-for="o in ops" :key="o" :value="o">{{ OPS[o] }}</option></select><input v-model="form.value" class="field" style="width: 90px" aria-label="Valor" /><button class="btn" :disabled="busy || !form.slug.trim()">Guardar</button><button type="button" class="btn quiet" @click="form = null">Cancelar</button></form>
    <p v-if="error" class="soft" role="alert" style="color: var(--bad)">{{ error }}</p></div>
</template>
<style scoped>.ct { display: flex; flex-wrap: wrap; gap: 5px 6px; align-items: center; font-size: 12.5px } .ct form { flex-wrap: wrap; width: 100% } .ct form .field { width: auto } .chip { gap: 6px }</style>
