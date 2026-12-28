<script setup lang="ts">
import { openUrl } from '../lib/store'
import { WEB } from '../lib/web'
</script>
<template>
  <div class="scroll"><div class="page"><h1>Todo Umbría</h1><p class="soft">El resto de la web, sin salir de la aplicación.</p>
    <section v-for="g in WEB" :key="g.t"><h2 style="font-size: 15px; margin-top: 26px">{{ g.t }}</h2>
      <div class="grid" style="grid-template-columns: repeat(auto-fill, minmax(230px, 1fr)); gap: 10px; margin-top: 10px"><button v-for="x in g.l" :key="x.u" class="card" style="gap: 2px; padding: 12px 14px" @click="openUrl(x.u, x.t)"><strong>{{ x.t }}</strong><span class="soft">{{ x.d }}</span></button></div>
    </section>
  </div></div>
</template>
