<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { forget, noImage, useData } from '../lib/account'
import { act } from '../lib/api'
import { abs } from '../lib/sanitize'
import { debounce } from '../lib/util'
import AccountPager from './AccountPager.vue'
import AccountStatus from './AccountStatus.vue'

const p = defineProps<{ kind: 'partidas' | 'personajes'; title: string }>()
const page = ref(1), find = ref(''), busy = ref(false), error = ref('')
const list = useData(() => `/usuarios/api/elementos?${new URLSearchParams({ tipo: p.kind, pagina: String(page.value), q: find.value.trim() })}`)
const go = (n: number) => { page.value = n; list.load() }, look = debounce(() => go(1), 450)
onMounted(() => list.load())
async function show(on: boolean, x?: any) {
  busy.value = true; error.value = ''
  try {
    const r = await act('account.show', p.kind, on, x?.id), d = list.data.value
    forget('/usuarios/api/elementos')
    list.data.value = { ...d, visibles: r?.visibles ?? d.visibles, elementos: d.elementos.map((e: any) => (!x || e.id === x.id ? { ...e, visible: on } : e)) }
  } catch (e: any) { error.value = e.message; list.data.value = { ...list.data.value } } finally { busy.value = false }
}
</script>
<template>
  <section>
    <h2>{{ title }}</h2>
    <AccountStatus :loading="list.loading.value" :error="list.error.value" :has="!!list.data.value" @retry="list.load(true)" />
    <template v-if="list.data.value">
      <p v-if="!list.data.value.jugados" class="note">No tienes {{ kind }} que se puedan mostrar.</p>
      <template v-else>
        <div class="row" style="flex-wrap: wrap; margin-top: 8px"><span class="soft grow">Se muestran {{ list.data.value.visibles }} de {{ list.data.value.jugados }}.</span><input v-model="find" class="field" style="width: 200px" type="search" maxlength="100" placeholder="Buscar por nombre" :aria-label="`Buscar ${kind}`" @input="look" />
          <button class="btn" :disabled="busy || list.data.value.visibles === list.data.value.jugados" @click="show(true)">Mostrar todo</button><button class="btn" :disabled="busy || !list.data.value.visibles" @click="show(false)">Ocultar todo</button></div>
        <p v-if="error" class="note" role="alert">{{ error }}</p>
        <p v-if="!list.data.value.elementos.length" class="note">No hay nada con ese nombre.</p>
        <div v-else class="list"><label v-for="x in list.data.value.elementos" :key="x.id"><input type="checkbox" :checked="x.visible" :disabled="busy" @change="show(($event.target as HTMLInputElement).checked, x)" /><img class="av" :src="abs(x.imagen)" alt="" loading="lazy" @error="noImage" /><span class="grow"><strong class="cut" style="display: block">{{ x.nombre }}</strong><span class="soft">{{ x.detalle }}</span></span></label></div>
        <AccountPager :page="page" :pages="list.data.value.paginas" :busy="list.loading.value" @go="go" />
      </template>
    </template>
  </section>
</template>
