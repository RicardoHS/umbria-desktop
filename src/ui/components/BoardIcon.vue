<script setup lang="ts">
defineProps<{ n: string }>()
// Iconos propios del tablero; los comunes están en Icon.vue.
const P: Record<string, string> = {
  hand: 'M5 3l14 8-6 2-3 6z', ruler: 'M3 15L15 3l6 6L9 21zM7 11l2 2M10 8l2 2M13 5l2 2', pen: 'M4 20h4L19 9l-4-4L4 16z', fog: 'M7 17h10a4 4 0 00.5-8 6 6 0 00-11.3 1.6A3.3 3.3 0 007 17zM6 21h9M18 21h1', pin: 'M12 21s-7-6.5-7-11.5a7 7 0 0114 0C19 14.500 12 21 12 21zM12 7a2.500 2.500 0 100 5 2.500 2.500 0 000-5z',
  addfig: 'M9 5a3.500 3.500 0 100 7 3.500 3.500 0 000-7zM3 20c0-4 2.600-5.500 6-5.500s6 1.500 6 5.500M18 8v6M15 11h6', fit: 'M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5', minus: 'M5 12h14', free: 'M4 17c3-8 5-10 7-7s-2 8 1 8 4-6 8-8', line: 'M5 19L19 5', arrow: 'M5 19L19 5M10 5h9v9', circle: 'M12 4a8 8 0 100 16 8 8 0 000-16z', square: 'M5 5h14v14H5z',
  erase: 'M8 20h12M4 14l9-9 7 7-7 7H9z', lock: 'M6 11h12v9H6zM8 11V8a4 4 0 018 0v3', unlock: 'M6 11h12v9H6zM8 11V8a4 4 0 017.500-2', left: 'M7 9H4V5M4 9a9 9 0 11-1 6', right: 'M17 9h3V5M20 9a9 9 0 101 6', hide: 'M4 4l16 16M9.500 5.500A9 9 0 0112 5c6 0 10 7 10 7a18 18 0 01-3 3.700M6 7.500C3.500 9.300 2 12 2 12s4 7 10 7c1.500 0 2.900-.4 4-1', half: 'M12 4a8 8 0 100 16zM12 4a8 8 0 010 16', users: 'M9 5a3.500 3.500 0 100 7 3.500 3.500 0 000-7zM2.500 20c0-4 3-5.500 6.500-5.500s6.500 1.500 6.500 5.500M16 5.500a3.300 3.300 0 010 6M18 15c2.200.6 3.500 2.200 3.500 5',
}
</script>
<template><svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path :d="P[n]" /></svg></template>
