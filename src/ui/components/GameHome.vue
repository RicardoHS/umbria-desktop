<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import type { Scene } from '../../core/types'
import { api, on } from '../lib/api'
import { sceneMenu } from '../lib/menus'
import { open, state, unread } from '../lib/store'
import { byStatus } from '../lib/timeline'
import { debounce, fullDate, when } from '../lib/util'
import ReadingShelf from './ReadingShelf.vue'
import Face from './Face.vue'
import Icon from './Icon.vue'
import Shut from './Shut.vue'

const p = defineProps<{ game: number; scenes: Scene[]; active: boolean }>()
const data = ref<Awaited<ReturnType<typeof api.gameOverview>>>(), filter = ref('')
const gameInfo = computed(() => state.games.find(g => g.id === p.game))
const drafts = computed(() => state.drafts.filter(d => d.game === p.game && d.scene))
const recent = computed(() => [...p.scenes].sort((a, b) => Number(!!unread(b.id)) - Number(!!unread(a.id)) || (b.last ?? 0) - (a.last ?? 0) || a.pos - b.pos))
const groups = computed(() => [{ key: '', label: 'Todas', scenes: recent.value }, ...byStatus(recent.value)])
const list = computed(() => groups.value.find(g => g.key === filter.value)?.scenes ?? [])
const go = (scene: number, title: string, e: MouseEvent, message?: number) =>
  open({ kind: 'scene', game: p.game, scene, title, message }, e.ctrlKey || e.metaKey || e.button === 1)
watch([() => p.active, () => p.game], ([active, game], _, cleanup) => {
  if (!active) return
  let stale = false
  const refresh = async () => {
    const next = await api.gameOverview(game)
    if (!stale) data.value = next
  }
  const queue = debounce(refresh, 250)
  const off = on('chronology:' + game, queue)
  const scenes = on('scenes:' + game, queue)
  cleanup(() => { stale = true; off(); scenes(); queue.cancel() })
  refresh()
}, { immediate: true })
watch(groups, gs => { if (!gs.some(g => g.key === filter.value && g.scenes.length)) filter.value = '' })
</script>
<template>
  <div class="game-home">
    <dl class="stats">
      <div :class="{ news: gameInfo?.unread }"><dt>Sin leer</dt><dd>{{ gameInfo?.unread ?? 0 }}</dd></div>
      <div><dt>Mensajes guardados</dt><dd>{{ data?.total.toLocaleString('es') ?? '…' }}</dd></div>
      <div><dt>Últimos 7 días</dt><dd>{{ data?.week ?? '…' }}</dd></div>
      <div><dt>Autores</dt><dd>{{ data?.authors ?? '…' }}</dd></div>
    </dl>
    <ReadingShelf :key="game" :game="game" :scenes="scenes" />
    <div v-if="drafts.length" class="chips drafts"><button v-for="d in drafts" :key="d.key" class="btn" @click="open({ kind: 'scene', game, scene: d.scene, title: d.title, q: 'draft:' + d.msg })"><Icon n="edit" /><span class="cut">Continuar borrador · <Shut :id="d.scene" />{{ d.title }}</span></button></div>
    <div class="columns">
      <section>
        <div class="row heading"><h2 class="grow">Últimos mensajes</h2><button class="ico" title="Buscar en la partida" aria-label="Buscar en la partida" @click="open({ kind: 'search', game, title: 'Buscar en la partida' })"><Icon n="search" /></button></div>
        <p class="hint">Actividad guardada en este equipo</p>
        <button v-for="m in data?.latest" :key="m.id" class="post" @click="go(m.scene, m.title, $event, m.id)" @auxclick.middle="go(m.scene, m.title, $event, m.id)">
          <Face :src="m.face" :name="m.author" />
          <span class="body"><span class="row"><strong class="cut grow">{{ m.author || 'Sin firma' }}</strong><small class="soft" :title="fullDate(m.ts)">{{ when(m.ts) }}</small></span>
            <span class="where cut"><Shut :id="m.scene" />{{ m.title }}</span><span class="excerpt">{{ m.excerpt || 'Ver mensaje' }}</span>
          </span>
        </button>
        <p v-if="data && !data.total" class="empty">Los mensajes aparecerán aquí al abrir o descargar las escenas.</p>
      </section>
      <section>
        <div class="row heading"><h2 class="grow">Escenas</h2><button class="btn quiet" @click="open({ kind: 'chat', game, title: 'Chat de la partida' })"><Icon n="chat" />Chat</button></div>
        <div class="chips filters" role="group" aria-label="Estado de las escenas">
          <template v-for="g in groups" :key="g.key"><button v-if="g.key !== 'unknown' || g.scenes.length" class="chip" :class="{ on: g.key === filter }" :aria-pressed="g.key === filter" @click="filter = g.key">{{ g.label }} · {{ g.scenes.length }}</button></template>
        </div>
        <button v-for="s in list" :key="s.id" class="scene-link" v-menu="() => sceneMenu(s)" @click="go(s.id, s.title, $event)" @auxclick.middle="go(s.id, s.title, $event)">
          <Icon v-if="s.finished" n="lock" /><span v-else class="dot" :class="{ live: s.finished === false }" />
          <span class="grow"><strong class="cut">{{ s.title }}</strong><small class="soft">{{ s.finished === undefined ? 'Sin confirmar' : s.finished ? 'Cerrada' : 'Abierta' }}<template v-if="s.last"> · {{ when(s.last) }}</template></small></span>
          <span v-if="unread(s.id)" class="badge">{{ unread(s.id) }}</span>
        </button>
        <p v-if="!list.length" class="empty">No hay escenas en este grupo.</p>
      </section>
    </div>
  </div>
</template>
<style scoped>
.stats { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); margin: 18px 0; gap: 10px }
.stats div { display: flex; flex-direction: column-reverse; gap: 3px; border: 1px solid var(--line); background: var(--raise); border-radius: 12px; padding: 14px 16px }
.stats .news { background: var(--tint) }
dt { color: var(--soft); font-size: 13px }
dd { margin: 0; font-weight: 650; font-size: 23px; font-variant-numeric: tabular-nums }
.columns { display: grid; grid-template-columns: minmax(0, 1.35fr) minmax(290px, 1fr); gap: 32px }
.heading { min-height: 38px }
.heading h2 { font-size: 17px; margin: 0 }
.post, .scene-link { display: flex; align-items: flex-start; gap: 12px; width: 100%; padding: 14px 8px; border-bottom: 1px solid var(--line); border-radius: 6px }
.post:hover, .scene-link:hover { background: var(--hover) }
.post .face { width: 44px; height: 50px; border-radius: 9px; font-size: 15px }
.body { flex: 1; min-width: 0 }
.where, .scene-link strong { display: block }
.where { font-size: 12px; font-weight: 600; color: var(--accent); margin: 2px 0 5px }
.excerpt { display: -webkit-box; line-height: 1.55; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; overflow-wrap: anywhere }
.scene-link { align-items: center; padding-block: 10px }
.scene-link svg { width: 16px; height: 16px; color: var(--soft) }
.scene-link .grow { min-width: 0 }
.dot { flex: none; width: 8px; height: 8px; margin-inline: 4px; background: var(--line); border-radius: 50% }
.live { background: var(--accent) }
.drafts { margin-bottom: 14px }
.filters { margin: 4px 0 8px }
@container view (max-width: 760px) { .columns { grid-template-columns: minmax(0, 1fr); gap: 20px } .stats { grid-template-columns: repeat(2, minmax(0, 1fr)) } }
</style>
