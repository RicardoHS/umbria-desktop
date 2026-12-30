<script setup lang="ts">
import { computed } from 'vue'
import { secretRoll, veil } from '../../core/rolls'
import type { Msg } from '../../core/types'
import { look } from '../lib/look'
import { place, shelf, star } from '../lib/reading'
import { attempt, openUrl } from '../lib/store'
import { popup, type Items } from '../lib/menu'
import Face from './Face.vue'
import Icon from './Icon.vue'
import Initiative from './Initiative.vue'
import Poll from './Poll.vue'
import Post from './Post.vue'
import Prose from './Prose.vue'

const p = defineProps<{ m: Msg; canQuote: boolean; scene: number; title: string; position: number; positions?: { partial: boolean; numbers: Record<number, number> }; game: number; manage: boolean; selected: boolean; selecting: boolean; hit: boolean; options: () => Items }>()
const emit = defineEmits<{ edit: []; remove: []; quote: []; select: [MouseEvent]; sheet: [number] }>()
const starred = computed(() => shelf.stars.some(x => x.message === p.m.id))
const starLabel = computed(() => starred.value ? 'Quitar marcador personal' : 'Guardar marcador personal')
const inGame = computed(() => {
  const n = p.positions?.numbers[p.m.id]
  if (n === undefined) return ''
  return p.positions?.partial ? '≥' + (p.position + n).toLocaleString('es') : n.toLocaleString('es')
})
const number = computed(() => `Mensaje ${p.position.toLocaleString('es')} de la escena` + (look.scene.gameNumber && inGame.value ? `\nMensaje ${inGame.value} de la partida${p.positions?.partial ? ' (mínimo conocido: faltan mensajes por descargar)' : ''}` : ''))
const rolls = computed(() => (p.m.tiradas ?? []).map(veil).filter((t: any) => t.fila).map((t: any) => ({ ...t.fila, secret: secretRoll(t) })))
const to = computed(() => p.m.destinatarios.filter((d) => d.id !== p.m.emisor.id_personaje))
const read = computed(() => to.value.filter((d) => d.leido).length)
const said = (d: Msg['destinatarios'][0]) => `${d.nombre}: ${d.leido ? 'leído' : 'sin leer'}${d.visible === false ? ', no visible para los demás' : ''}`
/** El mayor y el menor resultado posible se distinguen: es lo primero que se busca en una tirada. */
const edge = (d: any) => (Number(d.valor) === Number(d.caras) ? 'top' : Number(d.valor) === 1 ? 'low' : '')
</script>
<template>
  <Post :id="`m${m.id}`" :src="m.emisor.url" :name="m.emisor.nombre" :role="m.emisor.rol" :at="m.fecha * 1000" :link="!!m.emisor.id_personaje" :class="{ sel: selected, hit, gm: m.gm_only, picking: selecting }" @face="emit('sheet', m.emisor.id_personaje!)" @click="selecting && emit('select', $event)" @contextmenu="popup($event, options())">
    <template #number>
      <button v-if="look.scene.bookmarks" class="ico bookmark" :class="{ starred }" :aria-pressed="starred" :title="starLabel" :aria-label="starLabel" @click.stop="attempt(star(place(scene, game, title, m)))"><Icon n="star" /></button>
      <span v-if="look.scene.postNumber" class="post-index" :title="number">#{{ position.toLocaleString('es') }}</span>
    </template>
    <template #acts>
      <button v-if="canQuote" class="ico" title="Citar en mi mensaje" aria-label="Citar en mi mensaje" @click="emit('quote')"><Icon n="quote" /></button>
      <button v-if="m.permisos.editar" class="ico" title="Editar" aria-label="Editar" @click="emit('edit')"><Icon n="edit" /></button>
      <button class="ico" title="Más opciones" aria-label="Más opciones" @click="popup($event, options(), true)"><Icon n="more" /></button>
    </template>
    <template #to>
      <div v-if="m.oculto" class="to pend"><Icon n="hide" />{{ m.oculto === 'cadena' ? 'Oculto. Se publicará al cerrar la cadena' : 'Sin publicar. Solo lo ven quien lo escribe y dirección' }}</div>
      <div v-if="m.gm_only" class="to"><Icon n="lock" />Solo lo ve dirección</div>
      <div v-else-if="to.length" class="to" role="group" :aria-label="`Para ${to.map(said).join(', ')}`">
        <button v-for="d in to" :key="d.id" class="mini" :class="{ unread: d.leido === false, ghost: d.visible === false }" :title="said(d)" @click.stop="emit('sheet', d.id)"><Face :src="d.imagen" :name="d.nombre" /></button>
        <span>{{ to.length === 1 ? to[0].nombre : read === to.length ? 'Leído por todos' : `Leído por ${read} de ${to.length}` }}</span>
      </div>
    </template>
    <Prose :html="m.texto" :game="game" />
    <template v-for="(r, i) in rolls" :key="r.id ?? i"><div v-if="r.oculta" class="roll veiled"><b><Icon n="lock" /></b><span class="grow">Tirada oculta<small class="soft">{{ r.nombre }}</small></span></div>
    <div v-else class="roll" :title="r.objetivo">
      <b>{{ r.resumen?.total ?? '?' }}</b><span class="grow">{{ r.motivo || 'Tirada' }}<small class="soft">{{ r.nombre }}{{ r.secret ? ' · oculta para los jugadores' : '' }}</small></span>
      <span class="dice"><template v-for="(g, i) in r.resumen?.grupos ?? []" :key="i"><span v-for="(d, j) in g.dados" :key="j" class="d" :class="[edge(d), { off: !d.incluido }]" :title="`d${d.caras}`">{{ d.valor }}</span><span v-if="g.modificador" class="soft">{{ g.modificador > 0 ? '+' : '' }}{{ g.modificador }}</span></template></span>
    </div></template>
    <Prose v-if="m.footnotes" class="note small" :html="m.footnotes" :game="game" />
    <div v-if="m.notas" class="note"><strong>Notas</strong><Prose class="small" :html="m.notas" :game="game" /></div>
    <Initiative v-if="m.iniciativa" :turn="m.iniciativa" />
    <button v-for="b in m.tableros ?? []" :key="b.id" class="btn" style="margin-top: 10px" @click="openUrl(`/tableros3/mostrar/${b.id}`, b.titulo ?? b.nombre ?? 'Tablero')"><Icon n="map" />{{ b.titulo ?? b.nombre ?? 'Abrir tablero' }}</button>
    <Poll v-for="e in m.encuestas ?? []" :key="e.id ?? e" :poll="e" />
  </Post>
</template>
<style scoped>
.pend { color: var(--accent); font-weight: 550 }
.bookmark { vertical-align: middle; width: 25px; height: 24px }
.bookmark.starred { color: var(--accent) }
.bookmark.starred svg { fill: currentColor }
.post-index { display: inline-flex; align-items: baseline; gap: 7px; margin-inline-start: 9px; color: var(--soft); font-variant-numeric: tabular-nums; white-space: nowrap; font-size: 13px; font-weight: 550 }
</style>
