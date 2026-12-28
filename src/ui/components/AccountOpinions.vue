<script setup lang="ts">
import { onMounted, reactive, ref } from 'vue'
import { forget, useData } from '../lib/account'
import { act } from '../lib/api'
import AccountOpinion from './AccountOpinion.vue'
import AccountPager from './AccountPager.vue'
import AccountStatus from './AccountStatus.vue'
import AccountWritten from './AccountWritten.vue'

const tab = ref<'in' | 'out'>('in'), page = ref(1), busy = ref(0), sure = ref(0), bad = reactive<Record<number, string>>({})
const list = useData(() => `/usuarios/api/opiniones?pagina=${page.value}`)
const go = (n: number) => { page.value = n; sure.value = 0; return list.load() }
onMounted(() => list.load())
async function run(o: any, action: 'mostrar' | 'ocultar' | 'borrar') {
  busy.value = o.id; delete bad[o.id]
  try {
    const r = await act('account.opinion', o.id, action), d = list.data.value
    forget('/usuarios/api/opiniones')
    if (action === 'borrar') { sure.value = 0; await list.load() } else {
      const v = r?.visible ?? action === 'mostrar'
      list.data.value = { ...d, visibles: d.visibles + Number(v) - Number(!!o.visible), opiniones: d.opiniones.map((x: any) => (x.id === o.id ? { ...x, visible: v } : x)) }
    }
  } catch (e: any) { bad[o.id] = e.message; list.data.value = { ...list.data.value } } finally { busy.value = 0 }
}
</script>
<template>
  <h1>Opiniones</h1>
  <div class="seg" style="margin-top: 12px; max-width: 320px"><button :class="{ on: tab === 'in' }" :aria-pressed="tab === 'in'" @click="tab = 'in'">Recibidas</button><button :class="{ on: tab === 'out' }" :aria-pressed="tab === 'out'" @click="tab = 'out'">Escritas por ti</button></div>
  <template v-if="tab === 'in'">
    <p class="soft" style="margin-top: 14px">Marca las que quieras mostrar en tu perfil público. Las demás solo las ves tú y quien las escribió.</p>
    <AccountStatus :loading="list.loading.value" :error="list.error.value" :has="!!list.data.value?.total" empty="Todavía no has recibido ninguna opinión." @retry="list.load(true)" />
    <template v-if="list.data.value?.total"><p style="margin-top: 10px">{{ list.data.value.total }} {{ list.data.value.total === 1 ? 'recibida' : 'recibidas' }}, {{ list.data.value.visibles }} en tu perfil.</p>
      <div class="stack"><AccountOpinion v-for="o in list.data.value.opiniones" :key="o.id" :o="o">
        <label class="c grow"><input type="checkbox" :checked="o.visible" :disabled="busy === o.id" @change="run(o, ($event.target as HTMLInputElement).checked ? 'mostrar' : 'ocultar')" />Mostrar en mi perfil</label>
        <button v-if="sure !== o.id" class="btn quiet danger" @click="sure = o.id">Borrar</button><template v-else><span>No se puede recuperar, y su autor no podrá escribir otra sobre la misma partida.</span><button class="btn danger" :disabled="busy === o.id" @click="run(o, 'borrar')">Borrar</button><button class="btn quiet" @click="sure = 0">Cancelar</button></template>
        <p v-if="bad[o.id]" role="alert" style="color: var(--bad); width: 100%">{{ bad[o.id] }}</p>
      </AccountOpinion></div>
      <AccountPager :page="page" :pages="list.data.value.paginas" :busy="list.loading.value" @go="go" /></template>
  </template>
  <KeepAlive><AccountWritten v-if="tab === 'out'" /></KeepAlive>
</template>
<style scoped>.stack { display: grid; gap: 12px; margin-top: 12px }</style>
