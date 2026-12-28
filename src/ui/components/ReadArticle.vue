<script setup lang="ts">
import type { Page } from '../lib/read'
import { openUrl } from '../lib/store'
import Prose from './Prose.vue'
import ReadComments from './ReadComments.vue'
import ReadCover from './ReadCover.vue'
import ReadDebate from './ReadDebate.vue'

defineProps<{ page: Extract<Page, { kind: 'article' }>; path: string; date: string }>()
</script>
<template>
  <article>
    <header>
      <ReadCover v-if="page.image && !/sin_imagen/.test(page.image)" :src="page.image" />
      <div class="grow">
        <a v-if="page.section" href="#" class="up" @click.prevent="openUrl(page.section.u, page.section.t)">{{ page.section.t.replace('Articulos', 'Artículos').replace('Comics', 'Cómics') }}</a>
        <h1>{{ page.title }}</h1>
        <p class="soft">{{ [page.author && `Por ${page.author}`, date].filter(Boolean).join(' · ') }}</p>
        <div v-if="page.tags.length" class="chips" style="margin-top: 10px"><button v-for="t in page.tags" :key="t" class="chip" :title="`Ver más de «${t}»`" @click="page.section && openUrl(`${page.section.u}?etiquetas=${encodeURIComponent(t)}`, t)">{{ t }}</button></div>
      </div>
    </header>
    <Prose :html="page.html" />
    <ReadComments v-if="page.comments" :key="path" :data="page.comments" :path="path" />
    <ReadDebate v-if="page.debate" kind="articulos" :id="page.debate" />
  </article>
</template>
<style scoped>
article { max-width: 720px; margin: 0 auto } header { display: flex; gap: 22px; align-items: center; margin: 0 0 26px; padding-bottom: 22px; border-bottom: 1px solid var(--line) } header .cover { width: 118px; height: 158px }
h1 { font: 650 27px/1.2 var(--read); letter-spacing: -.01em; margin: 4px 0 6px } .up { font-weight: 600; font-size: 12.5px; text-decoration: none }
</style>
