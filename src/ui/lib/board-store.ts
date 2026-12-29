import { computed, onScopeDispose, ref, shallowRef, watch } from 'vue'
import { act, api, on } from './api'
import { board as asBoard, card as asCard, fig as asFig, figures, fogRects, uncovered, mark as asMark, said, type Board, type Card, type Cell, type Fig, type Fog, type Mark, type Paint, type Stroke, type Template, type Turn } from './board'
import { boardLive, type BoardEvent } from './board-live'
import { open, toast, type Tab } from './store'

type LoadMode = boolean | 'background'

export interface Hooks { ping(x: number, y: number): void; measure(who: number, ini: Cell | null, fin?: Cell): void; music(state: unknown): void; look(zoom: number, left: number, top: number): void; rolls(ids: number[] | null): void }

/** Estado y escrituras de un tablero. La vista solo pinta y llama a estas funciones. */
export function useBoard(p: { tab: Tab; active: boolean }, hooks: Hooks) {
  const id = Number(p.tab.ref)
  const board = shallowRef<Board | null>(null), figs = shallowRef<Fig[]>([]), marks = shallowRef<Mark[]>([]), strokes = shallowRef<Stroke[]>([]), fog = shallowRef<Fog | null>(null), pending = shallowRef<Paint[]>([])
  const turn = shallowRef<Turn | null>(null), turns = ref<number[]>([]), at = ref(0), locked = ref(true), error = ref(''), up = ref(false), busy = ref(false)
  const cards = shallowRef<Card[]>([]), cardW = ref(200), onBoard = shallowRef<Record<string, number[]>>({}), held = ref(0)
  const gm = computed(() => !!board.value?.es_director)

  // ---------- lectura ----------
  const offs = new Map<string, () => void>(), paths = new Map<string, string>()
  /** Lo guardado al momento y, si el servidor trae otra cosa, lo nuevo. `now` obliga a preguntar. */
  async function take(key: string, path: string, apply: (d: any) => void, now: LoadMode = false) {
    offs.get(key)?.(); paths.set(key, path)
    // Una respuesta pedida antes de un cambio propio lo desharía en pantalla: se descarta.
    const v = edits, ok = (d: any) => { if (paths.get(key) === path && !gone && (v === edits || key === 'board')) apply(d); else if (v !== edits) soon() }
    // Si lo que llega por detrás es que ya no existe, se dice; lo guardado deja de valer.
    offs.set(key, on(`kv:${path}`, (d) => { try { ok(d) } catch (e: any) { board.value = null; error.value = e.message } }))
    ok(now ? await api.fresh(path, now === 'background') : (await api.cached(path, 5000)).data)
  }
  let edits = 0, writing = 0, gone = false, last = 0, again: any
  const soon = (ms = 2500) => { clearTimeout(again); again = setTimeout(() => { if (p.active && !gone) refresh() }, ms) }
  const num = () => at.value
  const readFigs = (now: LoadMode = false, n = 0) => take('figs', `/tableros3/get-figuras/${id}/${n}`, (d) => { figs.value = d.acciones.map(asFig) }, now)
  /** Quien no participa en el combate ve el tablero, pero la web no le da el turno: se usa el último que declara el tablero. */
  const barred = ref(false)
  const readBarred = (now: LoadMode, n: number) => { turns.value = []; turn.value = null; at.value = n || Number(board.value!.turnos) || 0; return readFigs(now, at.value) }
  async function readTurn(now: LoadMode = false, n = num()): Promise<void> {
    if (barred.value) return readBarred(now, n)
    try {
      await take('turn', `/combates/get-combate/${board.value!.combate_id}?ligero=1&turno=${n}`, (d) => {
        const c = d.combate
        if (!c) return
        turns.value = c.numeros ?? []; turn.value = c.turno; at.value = Number(c.turno?.numero ?? 0)
        figs.value = figures(c.turno).filter((f) => f.en_tablero !== false)
      }, now)
    } catch (e: any) {
      if (gm.value || !/permiso/i.test(e.message)) throw e
      barred.value = true; offs.get('turn')?.(); paths.delete('turn')
      await readBarred(now, n)
    }
  }
  const readFog = (now: LoadMode = false) => take('fog', `/tableros3/get-capa-niebla/${id}/${num()}`, (d) => { fog.value = d }, now)
  const readStrokes = (now: LoadMode = false) => take('strokes', `/tableros3/get-trazos/${id}/${num()}`, (d) => { strokes.value = d.trazos ?? []; locked.value = d.bloqueado !== false }, now)
  const readMarks = () => take('marks', `/tableros3/get-marcadores/${id}`, (d) => { marks.value = d.marcadores_posicion.map(asMark) }, 'background')
  /** Las cartas van con el turno: sin combate no hay turnos y la web no las admite. */
  const readCards = async (now: LoadMode = false) => {
    if (!at.value || !board.value?.partida_id) { offs.get('cards')?.(); paths.delete('cards'); cards.value = []; onBoard.value = {}; return }
    await take('cards', `/mazos/api/tablero/${id}/cartas?turno=${num()}`, (d) => { cards.value = (d.cartas ?? []).map(asCard); cardW.value = Number(d.ancho) || 200; onBoard.value = d.iniciales ?? {}; if (!cards.value.some((c) => c.id === held.value)) held.value = 0 }, now)
  }
  const readBoard = (now: LoadMode = false) => take('board', `/tableros3/get-tablero/${id}`, (d) => {
    if (!d.tablero) throw new Error(d.mensaje || 'No se ha podido abrir el tablero.')
    const old = board.value, b = asBoard(d.tablero)
    board.value = b
    if (!old || !writing) marks.value = b.marcadoresPosicion
    p.tab.title = b.titulo; p.tab.game = b.partida_id || p.tab.game
  }, now)
  async function load(now: LoadMode = false) {
    error.value = ''; busy.value = true; barred.value = false
    try {
      await readBoard(now)
      if (board.value!.combate_id) await readTurn(now)
      else await readFigs(now)
      // Sin cartas el tablero sigue valiendo.
      await Promise.all([readFog(now), readStrokes(now), readCards(now).catch(() => {})])
      last = Date.now()
    } catch (e: any) { if (board.value) toast(e.message, true); else error.value = e.message } finally { busy.value = false }
  }
  let round = 0
  /** Repaso ligero: figuras y turno siempre; niebla, dibujos y marcadores, por turnos. */
  async function refresh() {
    if (!board.value || writing || gone) return
    last = Date.now()
    const b = board.value, extra = [() => readFog('background'), () => readStrokes('background'), readMarks, () => readCards('background')][round++ % 4]
    const before = num()
    try {
      await Promise.all([b.combate_id ? readTurn('background', following ? 0 : before) : 0, extra()])
      if (num() !== before) await Promise.all([readFog('background'), readStrokes('background'), readCards('background').catch(() => {})])
    } catch { /* ya lo avisa la aplicación */ }
  }
  /** Mientras se mire el último turno, se pasa solo al siguiente. */
  let following = true
  async function goTurn(n: number, tell = true) {
    if (n === at.value) return
    following = n === turns.value.at(-1)
    pick([]); busy.value = true
    try {
      const mode = tell ? true : 'background'
      at.value = n; await Promise.all([readTurn(mode, n), readFog(mode), readStrokes(mode), readCards(mode).catch(() => {})])
      if (tell && gm.value) live.send({ evento: 'nuevo-turno', turnoNumero: n })
    } catch (e: any) { toast(e.message, true) } finally { busy.value = false }
  }

  // ---------- selección ----------
  const sel = ref<number[]>([]), marked = ref(0)
  const pick = (ids: number[]) => { sel.value = ids }
  const one = computed(() => (sel.value.length === 1 ? figs.value.find((f) => f.id === sel.value[0]) ?? null : null))
  const theMark = computed(() => marks.value.find((m) => m.id === marked.value) ?? null)
  watch(figs, (l) => { if (sel.value.some((i) => !l.some((f) => f.id === i))) sel.value = sel.value.filter((i) => l.some((f) => f.id === i)) })

  // ---------- escritura ----------
  const put = (fid: number, d: Partial<Fig>) => { figs.value = figs.value.map((f) => (f.id === fid ? { ...f, ...d } : f)) }
  const putMark = (m: Mark) => { marks.value = marks.value.some((x) => x.id === m.id) ? marks.value.map((x) => (x.id === m.id ? m : x)) : [...marks.value, m] }
  /** Toda escritura pasa por aquí: cuenta las que hay en marcha y avisa si falla. Devuelve undefined al fallar. */
  async function write<T = any>(name: string, args: unknown[], key?: string, undo?: () => void): Promise<T | undefined> {
    edits++; writing++
    try { return said<T>(await act(`board.${name}`, ...args), key) } catch (e: any) { undo?.(); toast(e.message, true); soon(); return undefined } finally { writing--; edits++ }
  }
  /** Cambios seguidos de lo mismo (teclas, + y −): solo viaja el último. */
  const waits = new Map<string, { t: any; f: () => void }>()
  function later(key: string, f: () => void, ms = 450) { clearTimeout(waits.get(key)?.t); edits++; writing += waits.has(key) ? 0 : 1; const go = () => { waits.delete(key); writing--; f() }; waits.set(key, { t: setTimeout(go, ms), f: go }) }
  const flush = () => { for (const w of [...waits.values()]) { clearTimeout(w.t); w.f() } }

  /** Última situación confirmada por el servidor, para volver a ella si rechaza un cambio. */
  const base = new Map<number, Fig>()
  const keepBase = (f: Fig) => { if (!base.has(f.id)) base.set(f.id, f) }
  const lines = new Map<number, Promise<unknown>>()
  /** Los cambios de una misma figura van en fila: dos a la vez podrían llegar cambiados de orden. */
  const inLine = (fid: number, f: () => Promise<unknown>) => { const q = (lines.get(fid) ?? Promise.resolve()).then(f); lines.set(fid, q); return q }
  /** Giro que tiene el servidor, cuando difiere del que se ve. Solo admite pasos de 10° sobre el suyo. */
  const rot = new Map<number, number>()
  async function syncRot(fid: number) {
    const f = figs.value.find((x) => x.id === fid), have = rot.get(fid)
    if (!f || have === undefined) return
    const steps = Math.round((f.rotacion - have) / 10), want = f.rotacion
    if (!steps) { rot.delete(fid); return }
    const r = await write('rotate', [fid, steps], 'rotacion', () => put(fid, { rotacion: have }))
    if (!r) { rot.delete(fid); return }
    const now = Number(r.rotacion), cur = figs.value.find((x) => x.id === fid)
    if (cur?.rotacion !== want) { rot.set(fid, now); return } // se ha seguido girando: hay otra petición en espera
    rot.delete(fid); put(fid, { rotacion: now }); live.send({ evento: 'set-rotacion-figura', figura_id: fid, angulo: now })
  }
  const saveFig = (fid: number) => inLine(fid, async () => {
    const f = figs.value.find((x) => x.id === fid), old = base.get(fid)
    base.delete(fid)
    if (!f || !old) return
    if (await write('move', [f.id, num(), f.posX, f.posY, f.tam], undefined, () => put(fid, { posX: old.posX, posY: old.posY, tam: old.tam }))) {
      // El servidor pone el giro a cero cada vez que guarda una posición: hay que devolvérselo.
      if (f.rotacion || rot.has(fid)) { rot.set(fid, 0); await syncRot(fid) }
    } else tell(figs.value.find((x) => x.id === fid))
  })
  const tell = (f?: Fig) => { if (f) live.send({ evento: 'figura-move', figura_id: f.id, posX: f.posX, posY: f.posY }) }
  function move(list: { id: number; x: number; y: number }[], slow = false) {
    for (const m of list) { const f = figs.value.find((x) => x.id === m.id); if (f) keepBase(f) }
    figs.value = figs.value.map((f) => { const m = list.find((x) => x.id === f.id); return m ? { ...f, posX: m.x, posY: m.y } : f })
    for (const m of list) { tell(figs.value.find((f) => f.id === m.id)); if (slow) later(`fig:${m.id}`, () => saveFig(m.id)); else { drop(`fig:${m.id}`); saveFig(m.id) } }
  }
  const drop = (key: string) => { const w = waits.get(key); if (w) { clearTimeout(w.t); waits.delete(key); writing-- } }
  function resize(f: Fig, d: number) {
    const tam = Math.max(1, f.tam + d)
    if (tam === f.tam) return
    keepBase(f); put(f.id, { tam }); live.send({ evento: 'set-tam-figura', figura_id: f.id, tam }); later(`fig:${f.id}`, () => saveFig(f.id))
  }
  function rotate(f: Fig, d: number) {
    if (!rot.has(f.id)) rot.set(f.id, f.rotacion)
    put(f.id, { rotacion: f.rotacion + d * 10 })
    later(`rot:${f.id}`, () => inLine(f.id, () => syncRot(f.id)))
  }
  async function show(f: Fig, mode: Fig['visibilidad'], pct = f.transparencia || 50) {
    put(f.id, { visibilidad: mode, visible: mode !== 'invisible', transparencia: pct })
    if (await write('show', [board.value!.combate_id, f.id, mode, pct], 'accion', () => put(f.id, { visibilidad: f.visibilidad, visible: f.visible, transparencia: f.transparencia })))
      live.send({ evento: 'set-visible-figura', figura_id: f.id, estado: mode !== 'invisible', visibilidad: mode, transparencia: pct })
  }
  const states = (f: Fig, estados: Fig['estados']) => { put(f.id, { estados }); live.send({ evento: 'set-estados-figura', figura_id: f.id, estados }) }
  async function addState(f: Fig, origin: number, name: string, length: number) {
    const r = await write('state', [f.id, origin, name, num(), length], 'accion')
    if (r) states(f, r.accion.estados)
    return !!r
  }
  async function dropState(f: Fig, sid: number) { if (await write('unstate', [sid])) states(f, f.estados.filter((s) => s.id !== sid)) }
  function life(f: Fig, now: number, max = f.vida_maxima ?? now) {
    // La vida es del participante: cambia en todas sus figuras.
    const all = (a: number | null, m: number | null) => { figs.value = figs.value.map((x) => (x.participante_id === f.participante_id ? { ...x, vida_actual: a, vida_maxima: m } : x)) }
    if (!lifeWas.has(f.participante_id)) lifeWas.set(f.participante_id, [f.vida_actual, f.vida_maxima])
    all(now, max)
    later(`life:${f.participante_id}`, async () => {
      const old = lifeWas.get(f.participante_id)!
      lifeWas.delete(f.participante_id)
      const r = await write('life', [board.value!.combate_id, f.participante_id, now, max], 'participante', () => all(...old))
      if (r) live.send({ evento: 'set-vida-figura', participante_id: f.participante_id, vida_actual: r.participante.vida_actual, vida_maxima: r.participante.vida_maxima })
    }, 600)
  }
  const lifeWas = new Map<number, [number | null, number | null]>()
  async function done(f: Fig, on: boolean) {
    put(f.id, { finalizada: on })
    if (await write('done', [board.value!.combate_id, f.id, on], 'accion', () => put(f.id, { finalizada: !on }))) live.send({ evento: 'set-finalizada-figura', figura_id: f.id, finalizada: on })
  }
  async function remove(list: Fig[]) {
    for (const f of list) {
      drop(`fig:${f.id}`); drop(`rot:${f.id}`)
      if (await write('remove', [f.id])) { figs.value = figs.value.filter((x) => x.id !== f.id); live.send({ evento: 'borrar-figura', figura_id: f.id }) }
    }
  }
  async function add(list: unknown[], pos: { x: number; y: number } | null) {
    const r = await write('add', [board.value!.combate_id, num(), id, pos, list], 'anadidos')
    if (r) { live.send({ evento: 'nuevo-combatiente' }); await readTurn(true).catch(() => soon()) }
    return r
  }
  // Turnos
  async function addTurn() { const r = await write('addTurn', [board.value!.combate_id], 'turno'); if (r) await goTurn(Number(r.turno)) }
  async function delTurn() { const r = await write('delTurn', [board.value!.combate_id, num()], 'turno'); if (r) { if (Number(r.turno) === at.value) await readTurn(true); else await goTurn(Number(r.turno)) } }
  async function initiatives() { const r = await write('initiatives', [board.value!.combate_id, num()], 'combate'); if (r?.combate.turno) { turn.value = r.combate.turno; live.send({ evento: 'combate-actualizado', tipo: 'iniciativas', combate_id: board.value!.combate_id, turnoNumero: num() }) } }
  // Niebla: de una en una, porque cada cambio parte de la revisión anterior.
  let chain: Promise<unknown> = Promise.resolve()
  const veil = (name: string, args: () => unknown[]) => (chain = chain.then(async () => {
    edits++; writing++
    const n = num()
    try { const r = said(await act(`board.${name}`, id, n, fog.value?.revision ?? 0, ...args()), 'geometria'); if (n === num()) fog.value = r; live.send({ evento: 'refrescar-capa-niebla', tablero_id: id }) }
    catch (e: any) { toast(e.status === 409 ? 'La niebla ha cambiado en otra parte. Se ha cargado cómo está ahora; repite el cambio si hace falta.' : e.message, true); edits++; await readFog(true).catch(() => {}) }
    finally { writing--; edits++ }
  }))
  const setFog = (on: boolean) => veil('fog', () => [on])
  function paint(q: Paint) { pending.value = [...pending.value, q]; veil('paint', () => [q]).then(() => { pending.value = pending.value.filter((x) => x !== q) }) }
  // Dibujos
  async function addStroke(s: Omit<Stroke, 'id'>) {
    const tmp = { ...s, id: -Date.now(), usuario_id: board.value!.usuario_id }
    strokes.value = [...strokes.value, tmp]
    const r = await write('stroke', [id, num(), s], 'trazo')
    strokes.value = r ? strokes.value.map((x) => (x === tmp ? r.trazo : x)) : strokes.value.filter((x) => x !== tmp)
    if (r) live.send({ evento: 'refrescar-trazos' })
  }
  async function erase(sid: number) {
    const s = strokes.value.find((x) => x.id === sid)
    if (!s || sid < 0) return
    strokes.value = strokes.value.filter((x) => x !== s)
    if (await write('unstroke', [sid, num()], 'trazo_id', () => { strokes.value = [...strokes.value, s] })) live.send({ evento: 'refrescar-trazos' })
  }
  async function lock(on: boolean) { const r = await write('lock', [id, on], 'bloqueado'); if (r) { locked.value = r.bloqueado; live.send({ evento: 'bloqueo-dibujo', bloqueado: r.bloqueado }) } }
  // Marcadores
  const templates = (l: Template[]) => { board.value = { ...board.value!, marcadores: l } }
  async function place(t: Template, x: number, y: number) { const r = await write('place', [t.id, x, y, t.descripcion || 'Marcador'], 'posicion'); if (r) { putMark(asMark(r.posicion)); live.send({ evento: 'refrescar-marcadores' }) } }
  const markWas = new Map<number, Mark>()
  function setMark(m: Mark, d: Partial<Mark>, slow = true) {
    if (!markWas.has(m.id)) markWas.set(m.id, m)
    putMark({ ...m, ...d })
    const save = async () => {
      const cur = marks.value.find((x) => x.id === m.id), old = markWas.get(m.id)!
      markWas.delete(m.id)
      if (!cur) return
      const r = await write('setMark', [cur], 'posicion', () => putMark(old))
      if (r) { putMark({ ...asMark(r.posicion), fijo: cur.fijo }); live.send({ evento: 'refrescar-marcadores' }) }
    }
    drop(`mark:${m.id}`)
    if (slow) later(`mark:${m.id}`, save); else save()
  }
  async function dropMark(mid: number) { drop(`mark:${mid}`); if (await write('delMark', [mid])) { marks.value = marks.value.filter((m) => m.id !== mid); marked.value = 0; live.send({ evento: 'borrar-marcador', marcador_id: mid }) } }
  function adjusted(l: any[]) { if (l?.length) { l.map(asMark).forEach(putMark); live.send({ evento: 'refrescar-marcadores' }) } }

  // Cartas
  const dealt = () => live.send({ evento: 'refrescar-cartas' })
  async function placeCard(pile: number, cid: number, x: number, y: number) {
    const r = await write('putCard', [id, pile, cid, x, y, num()], 'carta')
    if (r) { dealt(); await readCards(true).catch(() => soon()) }
    return !!r
  }
  async function moveCard(cid: number, x: number, y: number) {
    const old = cards.value.find((c) => c.id === cid)
    if (!old) return
    // La que se mueve queda encima, como en una mesa.
    cards.value = [...cards.value.filter((c) => c !== old), { ...old, posX: x, posY: y }]
    if (await write('moveCard', [id, cid, x, y], undefined, () => { cards.value = cards.value.map((c) => (c.id === cid ? old : c)) })) dealt()
  }
  async function dropCard(cid: number) { if (await write('dropCard', [id, cid])) { cards.value = cards.value.filter((c) => c.id !== cid); held.value = 0; dealt(); readCards(true).catch(() => {}) } }
  function setCardWidth(w: number) { const old = cardW.value; cardW.value = w; later('cards', async () => { const r = await write('cardWidth', [id, w], 'ancho', () => { cardW.value = old }); if (r) { cardW.value = Number(r.ancho) || w; dealt() } }, 600) }

  // ---------- en directo ----------
  const live = boardLive(id)
  live.onUp((v) => { const was = up.value; up.value = v; if (v && !was && last && Date.now() - last > 10_000) soon(500) })
  // Todos reciben el aviso a la vez: una pequeña espera al azar reparte las consultas.
  const calls = new Map<string, any>()
  const ask = (key: string, f: () => Promise<unknown>) => { if (calls.has(key)) return; calls.set(key, setTimeout(() => { calls.delete(key); if (gone) return; if (p.active) f().catch(() => {}); else last = 0 }, 300 + Math.random() * 1200)) }
  live.onRemote((e: BoardEvent) => {
    const f = figs.value.find((x) => x.id === Number(e.figura_id)), fine = (...v: unknown[]) => v.every((x) => Number.isFinite(Number(x)) && x !== null)
    switch (e.evento) {
      case 'figura-move': if (f && fine(e.posX, e.posY)) put(f.id, { posX: Number(e.posX), posY: Number(e.posY) }); break
      case 'marcador-move': { const m = marks.value.find((x) => x.id === Number(e.marcador_id)); if (m && fine(e.posX, e.posY)) putMark({ ...m, posX: Number(e.posX), posY: Number(e.posY) }); break }
      case 'set-visible-figura': if (f) put(f.id, asFig({ ...f, visibilidad: ['visible', 'invisible', 'transparente'].includes(e.visibilidad) ? e.visibilidad : e.estado ? 'visible' : 'invisible', transparencia: e.transparencia ?? f.transparencia })); break
      case 'set-estados-figura': if (f && Array.isArray(e.estados)) put(f.id, { estados: e.estados.map((s: any) => ({ ...s, descripcion: String(s?.descripcion ?? '') })) }); break
      case 'set-finalizada-figura': if (f) put(f.id, { finalizada: !!e.finalizada }); break
      case 'set-vida-figura': figs.value = figs.value.map((x) => (x.participante_id === Number(e.participante_id) ? { ...x, vida_actual: e.vida_actual === null ? null : Number(e.vida_actual), vida_maxima: e.vida_maxima === null ? null : Number(e.vida_maxima) } : x)); break
      case 'set-rotacion-figura': if (f && fine(e.angulo)) put(f.id, { rotacion: Number(e.angulo) }); break
      case 'set-tam-figura': if (f && fine(e.tam) && Number(e.tam) > 0) put(f.id, { tam: Number(e.tam) }); break
      case 'borrar-figura': if (f) figs.value = figs.value.filter((x) => x !== f); break
      case 'borrar-marcador': marks.value = marks.value.filter((m) => m.id !== Number(e.marcador_id)); break
      case 'set-tam-marcador': { const m = marks.value.find((x) => x.id === Number(e.marcador_id)); if (m && fine(e.tam)) putMark({ ...m, tam: Number(e.tam) }); break }
      case 'refrescar-marcadores': ask('marks', readMarks); break
      case 'refrescar-capa-niebla': ask('fog', () => readFog('background')); break
      case 'refrescar-trazos': ask('strokes', () => readStrokes('background')); break
      case 'refrescar-cartas': ask('cards', () => readCards('background')); break
      case 'musica-estado': hooks.music(e.estado); break
      case 'bloqueo-dibujo': locked.value = !!e.bloqueado; break
      case 'combate-actualizado': if (Number(e.turnoNumero) === num()) ask('turn', () => readTurn('background')); break
      case 'nuevo-combatiente': case 'participante-eliminado': case 'accion-renombrada': ask('turn', () => readTurn('background')); break
      case 'nuevo-turno': case 'sincronizar-turno': if (fine(e.turnoNumero)) { const n = Number(e.turnoNumero); if (n === num()) ask('turn', () => readTurn('background')); else ask('goto', () => goTurn(n, false)) } break
      case 'medir-distancia': if (fine(e.ini?.x, e.ini?.y, e.fin?.x, e.fin?.y)) hooks.measure(Number(e.usuario_id), { x: Number(e.ini.x), y: Number(e.ini.y) }, { x: Number(e.fin.x), y: Number(e.fin.y) }); break
      case 'medir-distancia-borrar': hooks.measure(Number(e.usuario_id), null); break
      case 'emitir-punto': if (fine(e.x, e.y)) hooks.ping(Number(e.x), Number(e.y)); break
      case 'tiradas-actualizadas': case 'mostrar-tiradas': hooks.rolls(Array.isArray(e.ids) ? e.ids.map(Number) : null); break
      case 'set-tablero': if (Number.isInteger(Number(e.idTablero)) && Number(e.idTablero) !== id) { open({ kind: 'board', ref: Number(e.idTablero), title: 'Tablero' }, !p.active); toast('Dirección ha cambiado de tablero.') } break
      case 'sincronizar': case 'sincronizar-jugadores': ask('all', () => load('background')); if (fine(e.zoom, e.scrollLeft, e.scrollTop) && Number(e.zoom) > 0) hooks.look(Number(e.zoom), Number(e.scrollLeft), Number(e.scrollTop)); break
    }
  })

  // ---------- ciclo ----------
  watch(() => p.active, (a) => { if (!a) return flush(); live.join(); if (!board.value) load(); else if (Date.now() - last > 15_000) refresh() }, { immediate: true })
  // Sin conexión en directo se pregunta una vez por minuto; con ella, cada cinco por si se perdió algo.
  const clock = setInterval(() => { if (p.active && document.visibilityState === 'visible' && Date.now() - last > (up.value ? 300_000 : 59_000)) refresh() }, 10_000)
  onScopeDispose(() => { flush(); gone = true; clearInterval(clock); clearTimeout(again); calls.forEach(clearTimeout); offs.forEach((f) => f()); live.close() })

  const clear = computed(() => (gm.value || !fog.value?.activa ? null : fogRects(fog.value)))
  /** Tapada por la niebla: puede salir en la lista del turno, pero no se dice dónde está. */
  const veiled = (f: Fig) => !!clear.value && !f.permiso && !uncovered(clear.value, f.posX + (board.value!.grid_ancho * f.tam) / 2, f.posY + (board.value!.grid_alto * f.tam) / 2)
  return { id, board, figs, veiled, marks, strokes, fog, pending, turn, turns, at, barred, locked, error, busy, up, gm, sel, one, marked, theMark, pick, load, goTurn, move, resize, rotate, show, addState, dropState, life, done, remove, add, addTurn, delTurn, initiatives, setFog, paint, addStroke, erase, lock, templates, place, setMark, dropMark, adjusted, cards, cardW, onBoard, held, placeCard, moveCard, dropCard, setCardWidth, readBoard, live }
}
export type BoardStore = ReturnType<typeof useBoard>
