<script setup lang="ts">
import { computed, onScopeDispose, ref, watch } from 'vue'
import { api, on } from '../lib/api'
import { abs } from '../lib/sanitize'
import { attempt, open, state, useCached } from '../lib/store'
import { summarize } from '../lib/ai'
import { copy } from '../lib/menus'
import type { Items } from '../lib/menu'
import { SITE } from '../lib/route'
import { debounce } from '../lib/util'
import CharacterForm from './CharacterForm.vue'
import CombatPanel from './CombatPanel.vue'
import Icon from './Icon.vue'
import Sheet from './Sheet.vue'

const p = defineProps<{ game: number; scene?: number; title: string; active: boolean }>()
const sheet = defineModel<number>('sheet', { default: 0 }), creating = ref(false)
defineEmits<{ roll: [{ formula: string; motivo: string }] }>()
const at = ref<'pj' | 'notes' | 'fight' | 'ai'>('pj')
const list = useCached(() => `/partidas/api/get-pjs-cinta/${p.game}`)
const note = ref(''), noteKey = computed(() => `notes:${p.game}`), out = ref(''), busy = ref(false)
watch(() => p.game, async () => { sheet.value = 0; list.load(); note.value = (await api.pref(noteKey.value)) ?? '' }, { immediate: true })
watch(sheet, (v) => { if (v) at.value = 'pj' })
const gm = computed(() => state.games.find((g) => g.id === p.game)?.role === 'director')
// Otra pestaña, o tu otro equipo, puede cambiar la misma nota. Mientras se escribe aquí no se toca.
const area = ref<HTMLElement>()
onScopeDispose(on('pref', (x) => { if (x.k === noteKey.value && document.activeElement !== area.value) note.value = x.v ?? '' }))
const who = (c: any): Items => [
  { t: 'Ver la ficha', i: 'user', run: () => { sheet.value = c.id } },
  { t: `Buscar lo que dice ${c.nombre}`, i: 'search', run: () => open({ kind: 'search', game: p.game, ref: `author:${c.nombre}`, title: `Buscar · ${c.nombre}` }) },
  { t: 'Apuntar en la enciclopedia', i: 'wiki', run: () => { state.entry = { game: p.game, name: c.nombre } } },
  gm.value && c.jugadores?.length === 1 && c.jugadores[0].id && { t: `Escribir a ${c.jugadores[0].nombre}`, i: 'mail', run: () => open({ kind: 'inbox', title: 'Mensajes', q: `to=${c.jugadores[0].id}&name=${encodeURIComponent(c.jugadores[0].nombre)}` }) },
  '-', { t: 'Copiar enlace', i: 'link', run: () => copy(`${SITE}/personajes/${c.id}`) },
]
const save = debounce((k: string, v: string) => api.setPref(k, v), 400)
const pjs = computed(() => [...(list.data.value ?? [])].sort((a: any, b: any) => Number(!!b.asignado_usuario) - Number(!!a.asignado_usuario) || Number(!!b.jugadores?.length) - Number(!!a.jugadores?.length) || a.nombre.localeCompare(b.nombre)))
async function ai(whole: boolean) {
  busy.value = true; out.value = ''
  const list = whole ? (await api.localScenes(p.game)).filter((s) => s.kind === 'J') : [{ id: p.scene!, title: p.title }]
  await attempt(summarize(list, (t) => { out.value += t }))
  busy.value = false
}
</script>
<template>
  <aside class="aside" aria-label="Fichas y notas">
    <div class="bar"><div class="seg grow"><button v-for="[k, t] in ([['pj', 'Personajes'], ['notes', 'Notas'], ['fight', 'Combate'], ['ai', 'Resumen']] as const)" :key="k" :class="{ on: at === k }" @click="at = k">{{ t }}</button></div></div>
    <div class="scroll">
      <template v-if="at === 'pj'">
        <Sheet v-if="sheet && scene" :id="sheet" :game="game" @close="sheet = 0" @roll="$emit('roll', $event)" /><Sheet v-else-if="sheet" :id="sheet" :game="game" @close="sheet = 0" />
        <template v-else>
          <p v-if="list.error.value" class="note">{{ list.error.value }}</p>
          <button v-for="c in pjs" :key="c.id" v-menu="() => who(c)" class="sc" style="color: var(--text)" @click="sheet = c.id"><img class="av s" :src="abs(c.imagen)" alt="" loading="lazy" /><span class="grow cut">{{ c.nombre }}<small style="display: block">{{ c.jugadores?.map((j: any) => j.nombre).join(', ') || c.rol }}</small></span></button>
          <p v-if="list.data.value && !pjs.length" class="empty">Esta partida aún no tiene personajes visibles.</p>
          <button v-if="gm" class="btn" style="margin-top: 10px" @click="creating = true"><Icon n="plus" />Crear personaje</button><CharacterForm v-if="creating" :game="game" @close="creating = false" @saved="list.load()" />
        </template>
      </template>
      <template v-else-if="at === 'notes'"><p class="hint" style="margin-bottom: 8px">Notas privadas de esta partida. Se guardan cifradas en este equipo; en Ajustes puedes llevarlas a los demás.</p><textarea ref="area" v-model="note" class="field" style="min-height: 60vh" spellcheck="true" lang="es" aria-label="Notas privadas" @input="save(noteKey, note)" /></template>
      <CombatPanel v-else-if="at === 'fight'" compact :game="game" :scene="scene" :active="active" @sheet="sheet = $event" />
      <template v-else>
        <p class="hint">Resume con el modelo que tengas configurado lo que ya está guardado en este equipo. El texto solo se envía a esa dirección.</p>
        <div class="row" style="margin: 10px 0"><button class="btn main" :disabled="busy || !scene" @click="ai(false)"><Icon n="spark" />{{ busy ? 'Resumiendo…' : 'Escena' }}</button><button class="btn" :disabled="busy" @click="ai(true)">Partida entera</button><button class="btn quiet" @click="open({ kind: 'settings', title: 'Ajustes' })">Configurar</button></div>
        <div v-if="out" class="prose" style="font-size: 14.5px; white-space: pre-wrap">{{ out }}</div>
      </template>
    </div>
  </aside>
</template>
