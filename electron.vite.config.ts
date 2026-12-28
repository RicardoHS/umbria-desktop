import vue from '@vitejs/plugin-vue'
import { resolve } from 'node:path'
import { defineConfig } from 'electron-vite'

const r = (p: string) => resolve(import.meta.dirname, p)
// Otra carpeta de salida permite tener varias compilaciones a la vez.
const out = process.env.UMBRIA_OUT ?? 'dist'
const cjs = { format: 'cjs' as const, entryFileNames: '[name].cjs' }
export default defineConfig({
  main: { define: { __MAC_SIGNED__: JSON.stringify(process.platform === 'darwin' && process.env.UMBRIA_MAC_SIGNED === '1') }, build: { outDir: `${out}/main`, rollupOptions: { input: { main: r('src/main/main.ts') }, output: cjs } } },
  preload: { build: { outDir: `${out}/preload`, rollupOptions: { input: { preload: r('src/preload/preload.ts') }, output: cjs } } },
  renderer: {
    root: 'src/ui',
    build: { outDir: r(`${out}/ui`), rollupOptions: { input: r('src/ui/index.html') } },
    plugins: [vue({ template: { compilerOptions: { isCustomElement: (t) => t === 'webview' } } })],
  },
})
