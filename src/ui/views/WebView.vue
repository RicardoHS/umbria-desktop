<script setup lang="ts">
import { onMounted, ref } from 'vue'
import Icon from '../components/Icon.vue'
import { shell } from '../lib/api'
import { saveLayout, type Tab } from '../lib/store'

const p = defineProps<{ tab: Tab }>()
const view = ref<any>(), loading = ref(true), back = ref(false), error = ref(''), src = p.tab.url!
// Fuera cabecera y pie: la navegación ya la da la aplicación.
const CSS = `.navbar-container, header.header:has(nav), footer.footer, .overlay-menu { display: none !important } body { padding-top: 0 !important } #app { padding-top: 12px !important } .partida--cabecera-fija .header { top: 0 !important }`
onMounted(() => {
  const v = view.value
  v.addEventListener('dom-ready', () => { v.insertCSS(CSS) })
  v.addEventListener('did-start-loading', () => { loading.value = true; error.value = '' })
  v.addEventListener('did-stop-loading', () => { loading.value = false; back.value = v.canGoBack() })
  v.addEventListener('did-fail-load', (e: any) => { if (e.isMainFrame && e.errorCode !== -3) error.value = 'No se ha podido cargar la página.' })
  v.addEventListener('did-navigate', (e: any) => { p.tab.url = e.url; saveLayout() })
  v.addEventListener('page-title-updated', (e: any) => { const t = e.title.replace(/\s*[-|·]\s*Comunidad Umbría.*$/, '').trim(); if (t && t !== 'Comunidad Umbría') { p.tab.title = t.slice(0, 80); saveLayout() } })
})
</script>
<template>
  <div class="bar"><button class="ico" title="Atrás" :disabled="!back" @click="view.goBack()"><Icon n="back" /></button><button class="btn quiet" @click="view.reload()">Recargar</button><span class="soft cut grow">{{ loading ? 'Cargando…' : error || tab.url }}</span><button class="ico" title="Abrir en el navegador" @click="shell('external', tab.url)"><Icon n="out" /></button></div>
  <webview ref="view" :src="src" partition="persist:umbria" allowpopups />
</template>
