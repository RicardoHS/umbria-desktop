<script setup lang="ts">
import { onScopeDispose, ref } from 'vue'
import type { Queued } from '../../core/backend'
import { api, on } from '../lib/api'
import { text } from '../lib/sanitize'
import { attempt, open, state } from '../lib/store'
import Icon from './Icon.vue'
import Shut from './Shut.vue'

/** Mensajes escritos que aún no han salido: los de una escena o, sin escena, todos. */
const p = defineProps<{ scene?: number }>()
const list = ref<Queued[]>([])
const load = async () => { const l = await api.outbox().catch(() => []); list.value = p.scene ? l.filter((q) => q.args.scene === p.scene) : l }
load(); onScopeDispose(on('outbox', load))
const at = (t: number) => new Intl.DateTimeFormat('es', { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' }).format(t)
const said = (q: Queued) => (q.state === 'sending' ? 'Enviando…' : q.state === 'error' ? `La web no lo ha aceptado: ${q.error}` : q.at > Date.now() ? `Saldrá el ${at(q.at)}` : 'Saldrá en cuanto haya conexión')
async function edit(q: Queued) { await attempt(api.unqueue(q.id)); open({ kind: 'scene', scene: q.args.scene, game: q.args.game, title: q.title, q: `draft:${q.args.msg ?? 0}` }) }
</script>
<template>
  <div v-if="list.length" class="ob" role="status">
    <div v-for="q in list" :key="q.id" class="row" :class="{ bad: q.state === 'error' }"><Icon :n="q.state === 'error' ? 'x' : 'clock'" /><span class="grow"><span class="cut"><Shut v-if="!scene" :id="q.args.scene" />{{ scene ? '' : `${q.title}: ` }}{{ text(q.args.html).slice(0, 140) || 'Mensaje sin texto' }}</span><small>{{ said(q) }}</small></span>
      <button v-if="q.state === 'error' || q.at" class="btn quiet" :disabled="q.state === 'sending'" @click="attempt(api.requeue(q.id))">{{ q.state === 'error' ? 'Reintentar' : 'Enviar ya' }}</button><button class="btn quiet" :disabled="q.state === 'sending'" @click="edit(q)">Editar</button></div>
  </div>
</template>
<style scoped>.ob { flex: none; border-top: 1px solid var(--line); background: var(--side); padding: 6px max(18px, calc(50% - var(--w) / 2 + 32px)) } .ob .row { padding: 4px 0; gap: 10px } .cut { display: block } small { color: var(--soft) } .bad svg, .bad small { color: var(--bad) } .grow { min-width: 0 }</style>
