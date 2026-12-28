<script setup lang="ts">
import { computed, onActivated, ref } from 'vue'
import { forget, isOn, useConfig, useData } from '../lib/account'
import { act } from '../lib/api'
import { open } from '../lib/store'
import AccountStatus from './AccountStatus.vue'

const conf = useConfig(), { data, failed } = conf, list = useData<any[]>(() => '/usuarios/api/notificaciones'), wrong = ref('')
onActivated(() => { conf.load(); list.load() })
const all = computed(() => isOn(data.value, 'notifications'))
const groups = computed(() => ([['Partidas que diriges', 'D'], ['Partidas que juegas', 'J'], ['Partidas en las que eres VIP', 'V']] as const).map(([t, k]) => ({ t, l: (list.data.value ?? []).filter((x) => x.tipo === k) })).filter((g) => g.l.length))
async function toggle(x: any, on: boolean) {
  const put = (v: boolean) => { list.data.value = list.data.value!.map((y) => (y.participante === x.participante ? { ...y, notificaciones: v } : y)) }
  wrong.value = ''; put(on)
  try { await act('account.alert', x.participante, on); forget('/usuarios/api/notificaciones') } catch (e: any) { put(!on); wrong.value = e.message }
}
</script>
<template>
  <h1>Avisos por correo</h1><p class="soft">Los envía la web a la dirección de tu cuenta. Los avisos del escritorio se eligen en <a href="#" @click.prevent="open({ kind: 'settings', title: 'Ajustes' })">Ajustes</a>.</p>
  <AccountStatus :loading="conf.loading.value" :error="conf.error.value" :has="!!data" @retry="conf.load(true)" />
  <div v-if="data" class="list">
    <label><span class="grow"><strong>Recibir correos de la web</strong><small>Es el interruptor general: si lo apagas, no llegará ninguno de los de abajo.</small></span><input type="checkbox" role="switch" :checked="all" @change="conf.set('notifications', ($event.target as HTMLInputElement).checked)" /></label>
    <label :class="{ off: !all }"><span class="grow"><strong>Mensajes privados</strong><small>Un correo con el contenido de cada mensaje, su enlace y un resumen de la conversación.</small></span><input type="checkbox" role="switch" :checked="isOn(data, 'private_messages_email')" @change="conf.set('private_messages_email', ($event.target as HTMLInputElement).checked)" /></label>
  </div>
  <p v-if="data && !all" class="note">Los correos están desactivados. Puedes elegir qué avisos quieres, pero no se enviará nada hasta que actives el interruptor general.</p>
  <p v-if="failed || wrong" class="note" role="alert">{{ failed || wrong }}</p>
  <AccountStatus :loading="list.loading.value" :error="list.error.value" :has="!!list.data.value?.length" empty="No participas en ninguna partida que envíe avisos." @retry="list.load(true)" />
  <section v-for="g in groups" :key="g.t"><h2>{{ g.t }}</h2><div class="list"><label v-for="x in g.l" :key="x.participante" :class="{ off: !all }"><span class="grow cut">{{ x.titulo }}</span><input type="checkbox" role="switch" :checked="x.notificaciones" @change="toggle(x, ($event.target as HTMLInputElement).checked)" /></label></div></section>
</template>
<style scoped>h2 { font-size: 15px; margin-top: 24px } h2 + .list { margin-top: 8px } small { display: block; color: var(--soft); font-size: 12.5px } .off { opacity: .6 }</style>
