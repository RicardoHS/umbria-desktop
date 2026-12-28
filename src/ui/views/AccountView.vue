<script setup lang="ts">
import { computed, ref, watch, type Component } from 'vue'
import AccountAlerts from '../components/AccountAlerts.vue'
import AccountCard from '../components/AccountCard.vue'
import AccountFiles from '../components/AccountFiles.vue'
import AccountGames from '../components/AccountGames.vue'
import AccountHistory from '../components/AccountHistory.vue'
import AccountMigrate from '../components/AccountMigrate.vue'
import AccountNews from '../components/AccountNews.vue'
import AccountOpinions from '../components/AccountOpinions.vue'
import AccountPrefs from '../components/AccountPrefs.vue'
import AccountProfile from '../components/AccountProfile.vue'
import AccountSecurity from '../components/AccountSecurity.vue'
import AccountTickets from '../components/AccountTickets.vue'
import Icon from '../components/Icon.vue'
import { parseSection, SECTIONS, type Section } from '../lib/account'
import { saveLayout, type Tab } from '../lib/store'

const p = defineProps<{ tab: Tab; active: boolean }>()
const VIEW: Record<Section, Component> = { panel: AccountGames, historial: AccountHistory, perfil: AccountProfile, opiniones: AccountOpinions, preferencias: AccountPrefs, avisos: AccountAlerts, seguridad: AccountSecurity, files: AccountFiles, tickets: AccountTickets, 'carne-umbriano': AccountCard, novedades: AccountNews, migracion: AccountMigrate }
const at = computed(() => parseSection(p.tab.q)), box = ref<HTMLElement>(), bar = ref<HTMLElement>()
// Cada sección pide lo suyo al abrirse por primera vez, y nada mientras la pestaña esté detrás.
const shown = ref(p.active)
watch(() => p.active, (v) => { if (v) shown.value = true })
const go = (k: string) => { p.tab.q = k; saveLayout(); box.value?.scrollTo(0, 0) }
watch(() => at.value.k, () => bar.value?.querySelector('.on')?.scrollIntoView({ block: 'nearest', inline: 'nearest' }), { flush: 'post' })
// Solo la sección que lo usa recibe el número: así no acaba como atributo suelto en las demás.
const extra = computed(() => (at.value.k === 'tickets' ? { ticket: at.value.id, onOpened: () => go('tickets') } : ['panel', 'files'].includes(at.value.k) ? { onGo: go } : {}))
</script>
<template>
  <div class="wrap"><div class="acc">
    <nav ref="bar" class="scroll" aria-label="Área privada"><button v-for="s in SECTIONS" :key="s.k" class="sc" :class="{ on: at.k === s.k }" :title="s.t" :aria-label="s.t" :aria-current="at.k === s.k ? 'page' : undefined" @click="go(s.k)"><Icon :n="s.i" /><span class="cut">{{ s.t }}</span></button></nav>
    <div ref="box" class="scroll"><div class="page"><KeepAlive v-if="shown"><component :is="VIEW[at.k]" :key="at.k" v-bind="extra" /></KeepAlive></div></div>
  </div></div>
</template>
<style scoped>
.wrap { container-type: inline-size; flex: 1; min-height: 0; display: grid } .acc { display: grid; grid-template-columns: 208px minmax(0, 1fr); min-height: 0 } nav { border-right: 1px solid var(--line); padding: 14px 8px } nav svg { width: 16px; height: 16px }
.page { max-width: 860px } .page :deep(h1) { font-size: 22px; letter-spacing: -.01em } .page :deep(.btn.main) { flex-direction: row } .page :deep(.list) { grid-template-columns: minmax(0, 1fr) }
/* Sin sitio para una columna, las secciones pasan a una fila que se desplaza. */
@container (max-width: 800px) { .acc { grid-template: auto minmax(0, 1fr) / minmax(0, 1fr) } nav { display: flex; gap: 2px; overflow: auto hidden; padding: 6px 10px; border: 0; border-bottom: 1px solid var(--line); scrollbar-width: none } nav .sc { width: auto; flex: none } .page { padding: 18px 20px 50px } }
</style>
