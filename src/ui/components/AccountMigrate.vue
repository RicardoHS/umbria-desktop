<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { forget, useData } from '../lib/account'
import { act, shell } from '../lib/api'
import { openUrl, toast } from '../lib/store'
import { debounce } from '../lib/util'
import AccountPager from './AccountPager.vue'
import AccountStatus from './AccountStatus.vue'

const API = '/yogur/api/migraciones', STATE: Record<string, string> = { P: 'Pendiente', R: 'En marcha', C: 'Completada', I: 'Con incidencias', E: 'Error' }
const tab = ref<'live' | 'from' | 'done'>('live'), page = ref(1), find = ref(''), busy = ref(false), bad = ref(''), sure = ref<null | { text: string; label: string; run: () => Promise<any> }>(null)
const list = useData(() => (tab.value === 'live' ? `${API}/activas` : `${API}/${tab.value === 'from' ? 'origen' : 'destino'}?${new URLSearchParams({ pagina: String(page.value), busqueda: find.value.trim() })}`), 600_000)
const load = (n = 1) => { page.value = n; return list.load() }, look = debounce(() => load(), 450)
const show = (t: typeof tab.value) => { tab.value = t; find.value = ''; sure.value = null; list.data.value = null; load() }
onMounted(() => load())
const items = computed<any[]>(() => list.data.value?.partidas ?? []), running = computed(() => items.value.some((x) => (x.migrando && x.rol === 'D') || (tab.value === 'done' && 'PR'.includes(x.estado))))
const migrate = (origin: string, id: number, text: string) => { sure.value = { text, label: 'Traer la partida', run: () => act('account.migrate', origin, id) } }
async function confirm() {
  busy.value = true; bad.value = ''
  try { await sure.value!.run(); sure.value = null; forget(API); toast('Solicitud aceptada. La web te avisará cuando termine.'); await list.load() } catch (e: any) { bad.value = e.message } finally { busy.value = false }
}
</script>
<template>
  <div class="row"><h1 class="grow">Partidas de la Yogur</h1><button class="btn quiet" :disabled="list.loading.value" @click="list.load(true)">Actualizar</button></div>
  <p class="soft">Trae tus partidas de la web antigua. No hace falta el carné y conservan su número. Cuando una partida en curso termina de traerse, ya no se puede escribir en ella en la Yogur.</p>
  <div class="seg" style="margin-top: 14px; max-width: 460px"><button v-for="[k, t] in ([['live', 'En curso'], ['from', 'Las demás'], ['done', 'Ya traídas']] as const)" :key="k" :class="{ on: tab === k }" :aria-pressed="tab === k" @click="show(k)">{{ t }}</button></div>
  <p v-if="tab === 'live' && list.data.value?.cierre?.texto" class="note">{{ list.data.value.cierre.segundos > 0 ? `La Yogur se cierra el ${list.data.value.cierre.texto}. Las partidas que queden ese día se traerán solas.` : 'La Yogur ya está cerrada. Estas partidas se traerán aquí y podrás seguir jugándolas.' }}</p>
  <input v-if="tab !== 'live'" v-model="find" class="field" style="max-width: 300px; margin-top: 12px" type="search" placeholder="Número o título" aria-label="Buscar partida" @input="look" />
  <AccountStatus :loading="list.loading.value" :error="list.error.value" :has="!!items.length" :empty="tab === 'live' ? 'No te queda ninguna partida en curso en la Yogur.' : 'No hay partidas en este apartado.'" @retry="list.load(true)" />
  <p v-if="running" class="note">Hay una partida en camino. Puede tardar; pulsa «Actualizar» para ver cómo va.</p>
  <div v-if="sure" class="note"><p>{{ sure.text }}</p><p v-if="bad" role="alert" style="color: var(--bad)">{{ bad }}</p><div class="row" style="margin-top: 8px"><button class="btn main" :disabled="busy" @click="confirm">{{ busy ? 'Enviando…' : sure.label }}</button><button class="btn quiet" :disabled="busy" @click="sure = null; bad = ''">Cancelar</button></div></div>
  <div v-if="items.length" class="list"><div v-for="x in items" :key="`${x.origen}-${x.id}`"><span class="grow" style="min-width: 0"><strong class="cut" style="display: block">{{ x.titulo }}</strong><span class="soft">{{ tab === 'done' ? STATE[x.estado] ?? x.estado : tab === 'live' ? [x.rol === 'D' ? 'Diriges' : 'Juegas', x.rol !== 'D' && x.director && `dirige ${x.director}`, x.fallida && 'la última vez no terminó'].filter(Boolean).join(' · ') : [x.fecha_inicio, x.fecha_fin].filter(Boolean).join(' – ') }}{{ x.en_natilla ? ' · Ya está aquí' : '' }}</span></span>
    <template v-if="tab === 'done'"><button v-if="x.url" class="btn quiet" @click="openUrl(x.url, x.titulo)">Abrir</button><button v-if="x.puede_aceptar" class="btn" @click="sure = { text: `«${x.titulo}» se dará por buena con sus incidencias y ya no se podrá escribir en ella en la Yogur.`, label: 'Darla por buena', run: () => act('account.migrateAccept', x.id) }">Aceptar</button><button v-if="x.puede_repetir" class="btn" @click="migrate(x.origen, x.id_origen, `Se traerá de nuevo «${x.titulo}» y sustituirá a la que hay aquí.`)">Repetir</button><button v-if="x.puede_borrar" class="btn danger" @click="sure = { text: `Se borrará «${x.titulo}» de aquí. La original de la Yogur se conserva.`, label: 'Borrar la copia', run: () => act('account.migrateDelete', x.id) }">Borrar</button></template>
    <template v-else><span v-if="x.migrando" class="soft">En camino…</span><button v-else-if="tab === 'from' || (x.rol === 'D' && list.data.value?.cierre?.segundos > 0)" class="btn" :disabled="running" @click="migrate(x.origen, x.id, `Se traerá «${x.titulo}». Si está en curso, al terminar ya no se podrá escribir en ella en la Yogur.`)">Traer</button><button v-if="x.url" class="ico" title="Ver en la Yogur" :aria-label="`Ver ${x.titulo} en la Yogur`" @click="shell('external', x.url)">↗</button></template></div></div>
  <AccountPager v-if="tab !== 'live'" :page="page" :pages="list.data.value?.total_paginas ?? 1" :busy="list.loading.value" @go="load" />
</template>
