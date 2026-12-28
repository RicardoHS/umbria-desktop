import { computed, onScopeDispose, ref } from 'vue'
import type { IndexProgress } from '../../core/backend'
import { api, on } from './api'
import { attempt } from './store'

/** El progreso vive en el núcleo para poder cerrar y volver a abrir cualquier pestaña. */
export function useIndexing(games: () => number[]) {
  const jobs = ref<Record<number, IndexProgress>>({}), preparing = ref(false)
  const off = on('indexing', (p: IndexProgress) => { jobs.value[p.game] = p })
  const reset = on('indexReset', () => { jobs.value = {} })
  onScopeDispose(() => { off(); reset() })
  api.indexStatus().then((items) => { for (const p of items) jobs.value[p.game] ??= p }).catch(() => {})
  const selected = computed(() => games().map((id) => jobs.value[id]).filter(Boolean))
  const busy = computed(() => preparing.value || selected.value.some((p) => p.done < p.total))
  const failed = computed(() => selected.value.filter((p) => p.failed > 0))
  const status = computed(() => {
    if (preparing.value) return 'Preparando descarga…'
    if (!selected.value.length) return ''
    let total = 0, done = 0, errors = 0
    for (const p of selected.value) { total += p.total; done += p.done; errors += p.failed }
    if (!total) return 'No hay escenas para descargar.'
    const count = `${done - errors} de ${total} escenas descargadas`
    return errors ? `${count}. Fallos en ${errors}.` : count + '.'
  })
  async function download(retry = false) {
    if (busy.value) return
    const ids = retry ? failed.value.map((p) => p.game) : games()
    preparing.value = true
    try {
      for (const id of ids) await attempt(api.indexGame(id, retry))
    } finally { preparing.value = false }
  }
  const progress = computed(() => selected.value.reduce((sum, p) => ({
    done: sum.done + p.done - p.failed, total: sum.total + p.total,
  }), { done: 0, total: 0 }))
  return { download, busy, status, failed, progress }
}
