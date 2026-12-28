<script setup lang="ts">
import { ref, watch } from 'vue'
import { abs } from '../lib/sanitize'
import Icon from './Icon.vue'

const p = defineProps<{ src?: string; icon?: string }>(), bad = ref(false)
watch(() => p.src, () => { bad.value = false })
// La web usa imágenes genéricas, alguna ya desaparecida, cuando no hay portada o avatar: mejor un hueco discreto.
const none = () => !p.src || bad.value || /sin_imagen|sin_portada|\/desconocido\./.test(p.src)
</script>
<template><span class="cover"><Icon v-if="none()" :n="icon ?? 'book'" /><img v-else :src="abs(src)" alt="" loading="lazy" @error="bad = true" /></span></template>
<style scoped>.cover { display: grid; place-items: center; overflow: hidden; background: var(--hover); color: var(--faint); border-radius: 8px; flex: none } .cover img { width: 100%; height: 100%; object-fit: cover; display: block } .cover svg { width: 26px; height: 26px; max-width: 62%; max-height: 62%; opacity: .6 }</style>
