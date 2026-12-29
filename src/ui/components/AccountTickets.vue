<script setup lang="ts">
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { AREAS, blankTicket, follow, forget, isOpenTicket, ticketDraft, ticketFields, ticketsUrl, useData, useDraft, type TicketDraft } from '../lib/account'
import { act, api } from '../lib/api'
import { clean, ORIGIN } from '../lib/sanitize'
import { toast } from '../lib/store'
import { debounce } from '../lib/util'
import AccountComments from './AccountComments.vue'
import AccountPager from './AccountPager.vue'
import AccountStatus from './AccountStatus.vue'
import AccountTicketForm from './AccountTicketForm.vue'
import Icon from './Icon.vue'
import TicketMerge from './TicketMerge.vue'

const p = defineProps<{ ticket: number }>(), emit = defineEmits<{ opened: [] }>()
const f = reactive({ find: '', id: '', tipo: '', seccion: '', mostrar: 'abiertas', capataz: '0', grupo: 'incidencias', bloque: 'propias', pagina: 1 })
// La web pide a la vez las propias y las públicas; aquí solo la lista que se está mirando.
const list = useData(() => ticketsUrl(f), 300_000), d = list.data, admin = computed(() => !!d.value?.es_administrador), staff = computed(() => d.value?.capataces ?? [])
const load = (page = 1) => { f.pagina = page; return list.load() }, look = debounce(() => load(), 450)
const set = (x: Partial<typeof f>) => { Object.assign(f, x); d.value = d.value && { ...d.value, incidencias_items: [] }; load() }

const at = ref<any>(null), mode = ref<'' | 'new' | 'edit'>(''), busy = ref(false), bad = ref(''), sure = ref(false), merging = ref(false)
const fresh = useDraft('ticket', () => blankTicket()), edit = ref<TicketDraft>(blankTicket()), form = computed({ get: () => (mode.value === 'new' ? fresh.v.value : edit.value), set: (v) => { if (mode.value === 'new') fresh.v.value = v; else edit.value = v } })
const show = (t: any) => { at.value = t; mode.value = ''; bad.value = ''; sure.value = false; merging.value = false }
function update(t: any) {
  if (at.value?.id === t.id) at.value = { ...at.value, ...t }
  if (d.value) d.value = { ...d.value, incidencias_items: d.value.incidencias_items.map((x: any) => (x.id === t.id ? { ...x, ...t } : x)) }
  forget('/incidencias/api/')
}
async function pick(t: any) {
  show(t)
  if (!t.revisada) try { const r = await act('account.ticketRead', t.id); update({ id: t.id, revisada: !!r?.revisada }) } catch { /* se intentará la próxima vez que se abra */ }
}
async function direct(id: number) {
  busy.value = true; bad.value = ''
  try { await pick(await api.fresh(`/incidencias/api/${id}`)) } catch (e: any) { bad.value = e.message } finally { busy.value = false }
}
watch(() => p.ticket, (id) => { if (id) { direct(id); emit('opened') } }, { immediate: true })
onMounted(() => load())
async function run(fields: Record<string, string>) {
  busy.value = true; bad.value = ''
  try { const r = await act('account.ticket', at.value.id, fields); update(r?.incidencia ?? (await api.fresh(`/incidencias/api/${at.value.id}`))); sure.value = false } catch (e: any) { bad.value = e.message } finally { busy.value = false }
}
function merged(main: any, isNew: boolean) { toast('Incidencias unidas.'); show(main); list.load(true); if (isNew) openForm('edit') }
async function save() {
  const isNew = mode.value === 'new', manage = isNew ? admin.value : !!at.value.administrar
  busy.value = true; bad.value = ''
  try {
    const r = await act('account.ticket', isNew ? 0 : at.value.id, ticketFields(form.value, manage, isNew))
    if (!r?.incidencia) throw new Error('La web no ha confirmado que la incidencia se haya guardado.')
    forget('/incidencias/api/')
    if (isNew) await fresh.clear()
    show(r.incidencia); toast(isNew ? 'Incidencia enviada.' : 'Cambios guardados.')
    if (isNew) set({ bloque: 'propias', grupo: Number(r.incidencia.prioridad_codigo) === 0 ? 'sugerencias' : 'incidencias', mostrar: 'abiertas', find: '', id: '', tipo: '', seccion: '' }); else update(r.incidencia)
  } catch (e: any) { bad.value = e.message } finally { busy.value = false }
}
const openForm = (k: 'new' | 'edit') => { bad.value = ''; if (k === 'edit') edit.value = ticketDraft(at.value); mode.value = k }
const mine = computed(() => at.value && Number(at.value.usuario_id) === Number(at.value.usuario_activo_id)), locked = computed(() => !!at.value?.unificada_id)
const reopen = computed(() => at.value && (at.value.administrar && Number(at.value.prioridad_codigo) === 0 ? ['C', 'F'].includes(at.value.estado_codigo) : !isOpenTicket(at.value)))
const copy = async () => { try { await navigator.clipboard.writeText(`${ORIGIN}/usuarios/panel?seccion=incidencias&incidencia=${at.value.id}`); toast('Enlace copiado.') } catch { bad.value = 'No se ha podido copiar el enlace.' } }
</script>
<template>
  <template v-if="mode === 'new'"><h1>Nueva incidencia</h1><p class="soft">Llega a la administración de la web. Antes de escribirla, mira si ya está en las públicas.</p>
    <AccountTicketForm v-model="form" :admin="admin" :staff="staff" :busy="busy" :error="bad" label="Enviar incidencia" @save="save" @cancel="mode = ''; bad = ''" /><p class="hint" style="margin-top: 8px">Lo que escribes se guarda en este equipo hasta que la envíes.</p></template>
  <template v-else-if="at">
    <div class="row"><button class="btn quiet" @click="at = null; bad = ''"><Icon n="back" />Incidencias</button><span class="grow" /><button v-if="!at.privada" class="btn quiet" @click="copy"><Icon n="link" />Copiar enlace</button><button v-if="at.puede_modificar && !locked && !mode" class="btn" @click="openForm('edit')"><Icon n="edit" />Editar</button></div>
    <template v-if="mode === 'edit'"><h1>Editar la incidencia #{{ at.id }}</h1><AccountTicketForm v-model="form" :admin="!!at.administrar" :staff="staff" :busy="busy" :error="bad" label="Guardar" @save="save" @cancel="mode = ''; bad = ''" /></template>
    <template v-else>
      <h1 style="margin-top: 8px">{{ at.titulo || 'Sin título' }}</h1><p class="soft">#{{ at.id }} · {{ at.usuario_username }} · {{ at.fechaFormateada }}</p>
      <div class="chips" style="margin: 10px 0"><span class="chip" :class="{ on: isOpenTicket(at) }">{{ at.estado }}</span><span class="chip">{{ at.prioridad }}</span><span class="chip">{{ at.seccion }}</span><span v-if="at.privada" class="chip">Privada</span><span class="chip">{{ at.capataz_username ? `La lleva ${at.capataz_username}` : 'Sin responsable' }}</span></div>
      <p v-if="bad" class="note" role="alert">{{ bad }}</p>
      <div class="prose" style="font-size: 15.5px; margin-top: 14px" @click="follow" v-html="clean(at.texto_seguro ?? at.texto)" />
      <p v-if="locked" class="note">Unida a la incidencia <a href="#" @click.prevent="direct(at.unificada_id)">#{{ at.unificada_id }}</a>. Esta ya no admite cambios.<button v-if="at.administrar" class="btn quiet" :disabled="busy" @click="run({ accion: 'desunificar' })">Separarla</button></p>
      <p v-if="at.anexadas?.length" class="note">Incluye <template v-for="(x, i) in at.anexadas" :key="x.id">{{ i ? ', ' : '' }}<a href="#" @click.prevent="direct(x.id)">#{{ x.id }} {{ x.titulo }}</a></template>.</p>
      <div v-if="!locked" class="row" style="flex-wrap: wrap; margin-top: 16px">
        <button class="btn" :disabled="busy" @click="run({ accion: 'set-revisada', revisada: String(!at.revisada) })">{{ at.revisada ? 'Marcar sin leer' : 'Marcar como leída' }}</button>
        <button v-if="at.en_seguimiento || (!at.administrar && !mine)" class="btn" :disabled="busy" @click="run({ accion: 'set-seguimiento', seguimiento: String(!at.en_seguimiento) })">{{ at.en_seguimiento ? 'Dejar de seguir' : 'Seguir' }}</button>
        <template v-if="at.puede_modificar"><button v-if="isOpenTicket(at) && !sure" class="btn" @click="sure = true">Cerrar incidencia</button><template v-else-if="isOpenTicket(at)"><span>¿Ya está resuelta?</span><button class="btn main" :disabled="busy" @click="run({ accion: 'set-estado', estado: 'C' })">Cerrarla</button><button class="btn quiet" @click="sure = false">Cancelar</button></template>
          <button v-if="at.estado_codigo === 'C'" class="btn" :disabled="busy" @click="run({ accion: 'set-estado', estado: 'F' })">Darla por finalizada</button><button v-if="reopen" class="btn" :disabled="busy" @click="run({ accion: 'set-estado', estado: 'A' })">Reabrir</button></template>
        <template v-if="at.administrar"><button v-if="Number(at.capataz_id) !== Number(at.usuario_activo_id)" class="btn" :disabled="busy" @click="run({ accion: 'asignar' })">Asignármela</button><button class="btn quiet" @click="merging = true">Unir con otra…</button></template>
      </div>
      <TicketMerge v-if="merging" :ticket="at" @close="merging = false" @done="merged" />
      <AccountComments v-if="at.conversacion_id" :id="at.conversacion_id" :key="at.conversacion_id" :locked="locked" @sent="forget('/incidencias/api/')" />
    </template>
  </template>
  <template v-else>
    <div class="row"><h1 class="grow">Incidencias</h1><button class="btn main" @click="openForm('new')"><Icon n="plus" />{{ fresh.v.value.titulo || fresh.v.value.texto ? 'Seguir con la que dejaste' : 'Nueva' }}</button></div>
    <p class="soft">Fallos y sugerencias sobre la web, para su administración.</p>
    <div class="row filters"><div class="seg"><button v-for="[k, t] in ([['propias', 'Mías'], ['publicas', admin ? 'Otras' : 'Públicas']] as const)" :key="k" :class="{ on: f.bloque === k }" :aria-pressed="f.bloque === k" @click="set({ bloque: k })">{{ t }}</button></div>
      <div class="seg"><button v-for="[k, t] in ([['incidencias', 'Incidencias'], ['sugerencias', 'Sugerencias']] as const)" :key="k" :class="{ on: f.grupo === k }" :aria-pressed="f.grupo === k" @click="set({ grupo: k })">{{ t }}</button></div>
      <select v-model="f.mostrar" class="field" aria-label="Estado" @change="load()"><option value="abiertas">Abiertas</option><option value="cerradas">Cerradas</option></select><select v-model="f.tipo" class="field" aria-label="Tipo" @change="load()"><option value="">Todos los tipos</option><option value="T">Técnica</option><option value="A">Administrativa</option></select>
      <select v-model="f.seccion" class="field" aria-label="Zona de la web" @change="load()"><option value="">Toda la web</option><option v-for="(t, k) in AREAS" :key="k" :value="k">{{ t }}</option></select><select v-if="admin" v-model="f.capataz" class="field" aria-label="Responsable" @change="load()"><option value="0">Cualquier responsable</option><option value="-1">Sin asignar</option><option v-for="u in staff" :key="u.id" :value="String(u.id)">{{ u.username }}</option></select>
      <input v-model="f.find" class="field grow" style="min-width: 150px" type="search" placeholder="Buscar título o texto" aria-label="Buscar incidencias" @input="look" /><input v-model="f.id" class="field" style="width: 90px" inputmode="numeric" placeholder="Número" aria-label="Número de incidencia" @input="f.id = f.id.replace(/\D/g, ''); look()" /></div>
    <p v-if="bad" class="note" role="alert">{{ bad }}</p>
    <AccountStatus :loading="list.loading.value" :error="list.error.value" :has="!!d?.incidencias_items?.length" :empty="f.bloque === 'propias' && f.mostrar === 'abiertas' ? 'No tienes ninguna abierta.' : 'No hay ninguna con estos filtros.'" @retry="list.load(true)" />
    <template v-if="d?.incidencias_items?.length"><p class="soft" style="margin-top: 12px">{{ d.incidencias_cantidad }} en total</p>
      <div class="list" style="margin-top: 6px"><button v-for="t in d.incidencias_items" :key="t.id" @click="pick(t)"><span class="grow" style="min-width: 0"><span class="cut" style="display: block" :style="{ fontWeight: t.revisada ? 500 : 700 }">{{ t.titulo || 'Sin título' }}</span><span class="soft">#{{ t.id }} · {{ t.seccion }} · {{ t.usuario_username }} · {{ t.tiempo ? `hace ${t.tiempo} ${t.tiempo === 1 ? 'día' : 'días'}` : 'hoy' }}</span></span><span v-if="!t.revisada" class="badge" title="Sin leer">!</span><span v-if="Number(t.prioridad_codigo) === 99" class="chip" style="color: var(--alert)">Urgente</span><span v-if="t.capataz_username" class="soft">{{ t.capataz_username }}</span></button></div>
      <AccountPager :page="d.pagina_numero" :pages="d.paginas_cantidad" :busy="list.loading.value" @go="load" /></template>
  </template>
</template>
<style scoped>.filters { flex-wrap: wrap; margin-top: 14px } h1 { font-size: 22px }</style>
