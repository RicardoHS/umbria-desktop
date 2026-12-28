<script lang="ts">
/** Partidas cuya lista guardada ya no vale, porque se ha cambiado algo desde aquí. */
const stale = new Set<number>()
</script>
<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { act, api } from '../lib/api'
import { said } from '../lib/board'
import type { BoardStore } from '../lib/board-store'
import { abs } from '../lib/sanitize'
import { close, open, toast, useCached, type Tab } from '../lib/store'
import BoardCreate from './BoardCreate.vue'
import Icon from './Icon.vue'

const p = defineProps<{ s: BoardStore; tab: Tab }>(), emit = defineEmits<{ config: [] }>(), s = p.s
const game = s.board.value!.partida_id, list = useCached<any>(() => `/tableros3/get-tableros-partida/${game}`, 60_000)
const busy = ref(0), error = ref(''), ask = ref(0), scene = ref(0), del = ref(0), create = ref(false)
onMounted(async () => { if (stale.delete(game)) await api.fresh(`/tableros3/get-tableros-partida/${game}`).catch(() => {}); list.load() })
const boards = computed(() => [...(list.data.value?.tableros ?? [])].sort((a, b) => Number(b.activo) - Number(a.activo) || a.titulo.localeCompare(b.titulo)))
const title = (id: number) => list.data.value?.escenas?.find((e: any) => e.id === id)?.titulo ?? ''
const put = (f: (t: any) => any) => { list.data.value = { ...list.data.value, tableros: list.data.value.tableros.map(f) } }
async function run(id: number, f: () => Promise<void>) { busy.value = id; error.value = ''; try { await f(); stale.add(game) } catch (e: any) { error.value = e.message } finally { busy.value = 0; ask.value = 0 } }
/** Solo puede haber un tablero activo por escena: activar uno apaga el que hubiera. */
const active = (t: any, on: boolean, sc = t.escenaId) => run(t.id, async () => { said(await act('board.active', t.id, on, on ? sc : 0), 'activo'); put((x) => (x.id === t.id ? { ...x, activo: on, visible: on || x.visible, escenaId: on ? sc : x.escenaId } : on && x.escenaId === sc ? { ...x, activo: false } : x)) })
const visible = (t: any, on: boolean) => run(t.id, async () => { said(await act('board.visible', t.id, on), 'ok'); put((x) => (x.id === t.id ? { ...x, visible: on, activo: on && x.activo } : x)) })
const remove = (t: any) => run(t.id, async () => {
  await act('board.drop', t.id)
  list.data.value = { ...list.data.value, tableros: list.data.value.tableros.filter((x: any) => x.id !== t.id) }
  toast('Tablero borrado.'); if (t.id === s.id) close(p.tab.id)
})
const go = (id: number) => open({ kind: 'board', ref: id, title: boards.value.find((t) => t.id === id)?.titulo ?? 'Tablero' })
const bring = (id: number) => { s.live.send({ evento: 'set-tablero', idTablero: id }); go(id) }
</script>
<template>
  <div v-if="s.gm.value" class="chips" style="margin-bottom: 10px"><button class="btn" @click="create = true"><Icon n="plus" />Nuevo tablero</button><button class="btn" @click="emit('config')"><Icon n="gear" />Configurar este</button></div>
  <p v-if="error || list.error.value" class="note">{{ error || list.error.value }}</p><p v-else-if="!list.data.value" class="soft">Cargando tableros…</p>
  <article v-for="t in boards" :key="t.id" class="card" :class="{ cur: t.id === s.id }">
    <button class="row" :disabled="t.id === s.id" @click="go(t.id)"><img :src="abs(t.urlThumb)" alt="" loading="lazy" /><span class="grow"><strong class="t">{{ t.titulo }}</strong><small class="soft">{{ t.id === s.id ? 'Lo estás viendo' : t.activo ? 'Activo' : t.visible ? 'Disponible' : 'Oculto a los jugadores' }}<template v-if="title(t.escenaId)"> · {{ title(t.escenaId) }}</template></small></span></button>
    <template v-if="s.gm.value">
      <label class="c"><input type="checkbox" :checked="t.visible" :disabled="busy === t.id" @click.prevent="visible(t, !t.visible)" /><span>Visible para los jugadores<small v-if="t.activo && t.visible" class="soft"> (ocultarlo también lo desactiva)</small></span></label>
      <label class="c"><input type="checkbox" :checked="t.activo" :disabled="busy === t.id" @click.prevent="t.activo ? active(t, false) : ((ask = t.id), (scene = t.escenaId || p.tab.scene || 0))" />Activo en su escena</label>
      <div v-if="ask === t.id" class="note" style="margin: 0"><label class="f">Escena<select v-model="scene" class="field"><option :value="0" disabled>Elige una escena</option><option v-for="e in list.data.value.escenas" :key="e.id" :value="e.id">{{ e.titulo }}</option></select><small>Si esa escena tiene otro tablero activo, dejará de estarlo.</small></label><div class="row" style="margin-top: 8px"><button class="btn main" :disabled="!scene || !!busy" @click="active(t, true, scene)">Activar</button><button class="btn quiet" @click="ask = 0">Cancelar</button></div></div>
      <div v-if="del === t.id" class="note" style="margin: 0">¿Borrar «{{ t.titulo }}» con sus figuras, niebla y dibujos? No se puede deshacer. Su combate, si lo tiene, seguirá en la escena.<div class="row" style="margin-top: 8px"><button class="btn danger" :disabled="!!busy" @click="remove(t)">Borrar</button><button class="btn quiet" @click="del = 0">Cancelar</button></div></div>
      <div v-else class="row"><button v-if="t.id !== s.id && s.up.value" class="btn" title="Quienes estén mirando este tablero pasarán al otro" @click="bring(t.id)">Llevar a todos</button><span class="grow" /><button class="ico" :aria-label="`Borrar ${t.titulo}`" title="Borrar tablero" @click="del = t.id"><Icon n="trash" /></button></div>
    </template>
  </article>
  <Teleport to="body"><BoardCreate v-if="create" :game="game" @close="create = false" @created="(id) => { create = false; list.load(); open({ kind: 'board', ref: id, title: 'Tablero' }) }" /></Teleport>
</template>
<style scoped>.card { margin-bottom: 10px; padding: 10px } .card.cur { border-color: var(--accent) } .card img { width: 64px; height: 44px; object-fit: cover; border-radius: 6px; background: var(--line) } .card button:disabled { opacity: 1 } .t { display: block; line-height: 1.3 } small { font-size: 12px }</style>
