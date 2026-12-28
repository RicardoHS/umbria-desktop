<script setup lang="ts">
import { computed, onMounted, onScopeDispose, ref, watch } from 'vue'
import type { Scene } from '../../core/types'
import GameHome from '../components/GameHome.vue'
import Cover from '../components/Cover.vue'
import Lead from '../components/Lead.vue'
import BoardCreate from '../components/BoardCreate.vue'
import Icon from '../components/Icon.vue'
import { api, on } from '../lib/api'
import { abs, clean, text } from '../lib/sanitize'
import { drop } from '../lib/menu'
import { gameMenu, sceneMenu } from '../lib/menus'
import { open, openUrl, state, unread, useCached, type Tab } from '../lib/store'
import { arrange } from '../lib/timeline'
import { when } from '../lib/util'
import { look } from '../lib/look'
import { useIndexing } from '../lib/indexing'

const creating = ref(false)
const p = defineProps<{ tab: Tab; active: boolean }>()
const id = computed(() => p.tab.game!), g = computed(() => state.games.find((x) => x.id === id.value)), gm = computed(() => g.value?.role === 'director')
const scenes = ref<Scene[]>([]), at = ref(p.tab.q === 'boards' || p.tab.q === 'lead' ? p.tab.q : 'home'), error = ref('')
const part = useCached(() => `/partidas/api/get-participacion-partida/${id.value}`), boards = useCached(() => `/tableros3/get-tableros-partida/${id.value}`)
onMounted(async () => { scenes.value = await api.localScenes(id.value); try { scenes.value = await api.scenes(id.value) } catch (e: any) { error.value = e.message } })
watch(at, (section) => {
  if (section === 'people') part.load()
  if (section === 'boards') boards.load()
}, { immediate: true })
watch(() => p.tab.q, (q) => { if (q) { at.value = q; p.tab.q = undefined } })
const off = on(`scenes:${id.value}`, async () => { scenes.value = await api.localScenes(id.value) })
onScopeDispose(off)
const { busy, failed, status, download } = useIndexing(() => [id.value])
const line = computed(() => arrange(scenes.value, 'story')), top = computed(() => Math.max(1, ...(part.data.value?.filas ?? []).map((f: any) => f.mensajes)))
</script>
<template>
  <div class="scroll"><div class="page">
    <div class="hero"><Cover :id="id" :image="g?.image" :title="g?.title ?? tab.title" /><div class="grow"><h1>{{ g?.title ?? tab.title }}</h1><p class="soft">{{ g ? (gm ? 'La diriges tú' : g.role === 'vip' ? 'La sigues como VIP' : 'Juegas en ella') : 'Partida pública' }} · {{ scenes.length }} {{ scenes.length === 1 ? 'escena' : 'escenas' }}{{ g?.paused ? ' · En pausa' : '' }}</p></div>
      <button class="ico" title="Ficha pública" aria-label="Ficha pública" @click="open({ kind: 'gameinfo', ref: id, title: g?.title ?? 'Partida' })"><Icon n="eye" /></button><button class="ico" title="Más opciones" aria-label="Más opciones" @click="drop($event, gameMenu({ id, title: g?.title ?? tab.title }, true))"><Icon n="more" /></button></div>
    <div class="row" style="flex-wrap: wrap; margin: 10px 0 16px">
      <div class="seg" style="flex-wrap: wrap"><button v-for="[k, t] in [['home', 'Inicio'], ['line', 'Historia'], ...(gm ? [['lead', 'Dirección']] : []), ['people', 'Participación'], ['boards', 'Tableros']]" :key="k" :class="{ on: at === k }" style="padding-inline: 14px" @click="at = k">{{ t }}</button></div><span class="grow" />
      <button class="btn" :disabled="busy" @click="download()"><Icon n="down" />{{ busy ? 'Indexando…' : 'Actualizar índice' }}</button>
      <button v-if="gm" class="btn" @click="open({ kind: 'config', game: id, title: 'Configurar partida' })"><Icon n="gear" />Configurar</button>
      <button v-if="!gm" class="btn" @click="open({ kind: 'config', game: id, q: 'personajes', title: 'Personajes' })"><Icon n="user" />Mis personajes</button>
    </div>
    <div class="row extra" style="flex-wrap: wrap">
      <button class="btn quiet" @click="open({ kind: 'wiki', game: id, title: `Enciclopedia · ${g?.title ?? tab.title}` })">Enciclopedia</button><button class="btn quiet" @click="open({ kind: 'export', game: id, title: `Exportar · ${g?.title ?? tab.title}` })">Exportar</button><button class="btn quiet" @click="open({ kind: 'annex', game: id, title: 'Anexos' })">Anexos y música</button><button class="btn quiet" @click="open({ kind: 'decks', game: id, title: 'Barajas' })">Barajas</button>
    </div>
    <p v-if="status && (look.scene.indexProgress || failed.length)" role="status" class="hint">{{ status }} <button v-if="failed.length && !busy" class="btn quiet" @click="download(true)">Reintentar solo las fallidas</button></p>
    <p v-if="error && !scenes.length" class="empty">{{ error }}</p>
    <GameHome v-if="at === 'home'" :game="id" :scenes="scenes" :active="active" />
    <ol v-else-if="at === 'line'" class="line">
      <template v-for="(c, i) in line" :key="i">
        <li v-if="c.name" class="ch">{{ c.name }}</li>
        <li v-for="s in c.scenes" :key="s.id" v-menu="() => sceneMenu(s)" class="st" :style="{ '--c': s.meta.color ?? 'var(--accent)' }">
          <button @click="open({ kind: 'scene', scene: s.id, game: s.game, title: s.title }, $event.ctrlKey)">
            <span class="soft when">{{ s.meta.date || (s.first ? when(s.first) : '') }}</span>
            <span class="row"><strong>{{ s.title }}</strong><span v-if="s.finished" class="chip"><Icon n="lock" /> Cerrada</span><small v-else-if="s.finished === undefined" class="soft">Sin confirmar</small><span v-if="unread(s.id)" class="badge">{{ unread(s.id) }}</span></span>
            <span v-if="s.meta.summary || s.desc" class="soft clamp">{{ s.meta.summary || text(clean(s.desc)) }}</span>
          </button>
          <button v-if="gm && s.canEdit" class="ico" title="Editar escena" @click="state.sceneForm = { game: s.game, id: s.id }"><Icon n="edit" /></button>
        </li>
      </template>
      <li v-if="gm" class="st" style="--c: var(--line)"><button class="btn" @click="state.sceneForm = { game: id, id: 0 }"><Icon n="plus" />Nueva escena</button></li>
    </ol>
    <div v-else-if="at === 'lead' && gm"><Lead :game="id" /></div>
    <div v-else-if="at === 'people'">
      <p v-if="part.loading.value && !part.data.value" class="hint">Cargando participación…</p>
      <p v-else-if="part.error.value" class="hint">{{ part.error.value }}</p>
      <p v-else class="hint">Mensajes de los últimos {{ part.data.value?.dias ?? 30 }} días.</p>
      <div class="list"><div v-for="f in part.data.value?.filas ?? []" :key="f.nombre"><span class="cut" style="width: 190px">{{ f.nombre }}</span><span class="grow"><span :style="{ width: `${(f.mensajes / top) * 100}%` }" class="meter" /></span><span style="width: 34px; text-align: right">{{ f.mensajes }}</span><span class="soft" style="width: 90px; text-align: right">{{ when(f.ultimo) || 'nunca' }}</span></div></div>
    </div>
    <div v-else>
      <div v-if="boards.data.value?.tableros?.length" class="grid"><button v-for="t in boards.data.value.tableros" :key="t.id" class="card" @click="openUrl(`/tableros3/mostrar/${t.id}`, t.titulo ?? t.nombre ?? 'Tablero')"><img v-if="t.miniatura || t.imagen" :src="abs(t.miniatura || t.imagen)" alt="" style="width: 100%; border-radius: 8px" /><h3>{{ t.titulo ?? t.nombre ?? `Tablero ${t.id}` }}</h3></button></div>
      <p v-else-if="boards.loading.value" class="empty">Cargando tableros…</p>
      <p v-else-if="boards.error.value" class="empty">{{ boards.error.value }}</p>
      <p v-else class="empty">Esta partida no tiene tableros.</p>
      <button v-if="gm" class="btn" style="margin-top: 12px" @click="creating = true"><Icon n="plus" />Nuevo tablero</button><BoardCreate v-if="creating" :game="id" @close="creating = false" @created="(ref) => { creating = false; boards.load(); open({ kind: 'board', ref, title: 'Tablero' }) }" />
    </div>
  </div></div>
</template>
<style scoped>
.extra { margin-top: -6px; margin-bottom: 12px }
.hero { display: flex; align-items: center; gap: 24px; margin-bottom: 20px } .hero .cover { width: 86px; height: 112px; border-radius: 11px; font-size: 30px; box-shadow: 0 4px 18px #0003 } .hero h1 { font: 700 29px/1.2 var(--read); margin-bottom: 6px } .hero .grow { min-width: 0 } .hero .ico { align-self: flex-start }
@container view (max-width: 620px) { .hero .cover { width: 76px; height: 101px; font-size: 24px } .hero { gap: 14px } }
.line { list-style: none; margin: 0; padding: 0 } .ch { font-weight: 650; font-size: 15px; padding: 20px 0 8px 26px }
.st { position: relative; padding: 0 0 6px 26px; display: flex; align-items: flex-start; gap: 6px } .st::before { content: ''; position: absolute; left: 5px; top: 0; bottom: 0; width: 2px; background: var(--line) } .st::after { content: ''; position: absolute; left: 0; top: 14px; width: 12px; height: 12px; border-radius: 50%; background: var(--c); box-shadow: 0 0 0 4px var(--main) }
.st > button:first-child:not(.btn) { flex: 1; display: grid; gap: 2px; padding: 9px 12px; border-radius: 9px; min-width: 0 } .st > button:first-child:not(.btn):hover { background: var(--hover) } .when { font-size: 12px } .clamp { display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden } .meter { display: block; height: 8px; border-radius: 4px; background: var(--accent); min-width: 2px }
</style>
