import { veilMessage } from './rolls'
import type { Draft, Hit, Msg, Scene, Sql } from './types'
import { finished } from './scene-status'
import { fold, messageQuery, Vocabulary } from './search'
import { plain } from './html'
import { flatten } from './find'

const SCHEMA = `
create table if not exists kv(k text primary key, v text not null, ts integer not null);
create table if not exists scenes(
  id integer primary key, game integer not null, title text not null, kind text not null, pos integer not null,
  descr text not null, meta text not null, can_edit integer not null,
  pages integer not null default 0, total integer not null default 0, info text);
create index if not exists scenes_game on scenes(game, pos);
create table if not exists messages(
  id integer primary key, scene integer not null, game integer not null, page integer not null, idx integer not null,
  author text not null, char_id integer, ts integer not null, text text not null, json text not null);
create index if not exists messages_scene on messages(scene, page, idx);
create index if not exists messages_by_game on messages(game, id);
create index if not exists messages_chronology on messages(game, ts, id, scene);
create table if not exists pages(scene integer, page integer, ts integer not null, primary key(scene, page));
create virtual table if not exists messages_fts using fts5(text, author, content='messages', content_rowid='id',
  tokenize="unicode61 remove_diacritics 2");
create virtual table if not exists messages_terms using fts5vocab(messages_fts, 'row');
create trigger if not exists m_ai after insert on messages begin
  insert into messages_fts(rowid, text, author) values (new.id, new.text, new.author); end;
create trigger if not exists m_ad after delete on messages begin
  insert into messages_fts(messages_fts, rowid, text, author) values ('delete', old.id, old.text, old.author); end;
create trigger if not exists m_au after update of text, author on messages begin
  insert into messages_fts(messages_fts, rowid, text, author) values ('delete', old.id, old.text, old.author);
  insert into messages_fts(rowid, text, author) values (new.id, new.text, new.author); end;
create table if not exists drafts(
  k text primary key, game integer, scene integer, msg integer, title text, data text not null, updated integer not null);
create table if not exists draft_versions(k text, data text not null, ts integer not null);
create index if not exists dv on draft_versions(k, ts);
create table if not exists docs(k text primary key, type text not null, game integer not null, data text not null, updated integer not null, deleted integer not null default 0);
create index if not exists docs_type on docs(type, game);
create table if not exists outbox(id integer primary key autoincrement, owner integer not null, title text not null, args text not null, at integer not null, state text not null, error text not null default '', tried integer not null default 0);
create table if not exists marks(scene integer primary key, message integer);
`

export interface SearchQuery { q: string; approximate?: boolean; game?: number; scene?: number; author?: string; from?: number; to?: number; limit?: number; offset?: number; order?: 'rank' | 'new' | 'old' }

/** Los mensajes de una entrada de la enciclopedia: los que ha escrito (`by`) o los de otros que la nombran (`about`). */
export interface EntryQuery { game: number; mode: 'by' | 'about'; names: string[]; char?: number; person?: boolean; q?: string; scene?: number; author?: string; ids?: number[]; order?: 'new' | 'old'; limit?: number }
export interface EntryMessages { hits: Hit[]; total: number; scenes: { id: number; title: string; n: number }[]; authors: string[] }

/** Convierte lo que escribe el usuario en una consulta FTS segura: cada palabra es un prefijo y "así" una frase. */
export function ftsQuery(q: string): string { return messageQuery(q).prefix }

export class Db {
  private vocabulary?: Vocabulary
  constructor(readonly sql: Sql) {
    sql.exec(SCHEMA)
    // Hasta 0.2.1 un false sin más información podía ser el valor por defecto.
    if (!this.kv('sceneStatusV2')) this.tx(() => {
      this.sql.run(`update scenes set info=json_set(json_remove(info,'$.escena_finalizada'),'$.recheckStatus',1)
        where json_type(info,'$.escena_finalizada')='false' and json_type(info,'$.escena.finalizada') is null`)
      this.setKv('sceneStatusV2', true)
    })
    // Pone al día las tiradas ocultas de los mensajes ya guardados.
    if (!this.kv('hiddenRollsV1')) this.tx(() => {
      for (const r of this.sql.all<{ id: number; json: string }>(`select id, json from messages where json like '%"oculta":true%'`)) {
        const json = JSON.stringify(veilMessage(JSON.parse(r.json)))
        if (json !== r.json) this.sql.run('update messages set json=? where id=?', json, r.id)
      }
      this.setKv('hiddenRollsV1', true)
    })
  }
  tx<T>(fn: () => T): T {
    this.sql.exec('begin')
    try {
      const r = fn()
      this.sql.exec('commit')
      return r
    } catch (e) {
      this.sql.exec('rollback')
      throw e
    }
  }

  kv<T = any>(k: string): { v: T; ts: number } | undefined {
    const r = this.sql.get('select v, ts from kv where k=?', k)
    return r && { v: JSON.parse(r.v), ts: r.ts }
  }
  /** Devuelve true si el valor ha cambiado. */
  setKv(k: string, v: unknown, ts = Date.now()): boolean {
    const s = JSON.stringify(v ?? null)
    const old = this.sql.get('select v from kv where k=?', k)
    this.sql.run('insert into kv values(?,?,?) on conflict(k) do update set v=excluded.v, ts=excluded.ts', k, s, ts)
    return old?.v !== s
  }
  delKv(k: string) { this.sql.run('delete from kv where k=?', k) }

  scenes(game: number): Scene[] {
    return this.sql.all(
      `select s.*, (select min(ts) from messages m where m.scene=s.id) first, (select max(ts) from messages m where m.scene=s.id) last
       from scenes s where game=? order by pos`, game).map((r) => this.scene(r))
  }
  sceneById(id: number): Scene | undefined {
    const r = this.sql.get('select *, null first, null last from scenes where id=?', id)
    return r && this.scene(r)
  }
  private scene = (r: any): Scene => ({
    id: r.id, game: r.game, title: r.title, kind: r.kind, pos: r.pos, desc: r.descr, meta: JSON.parse(r.meta),
    finished: r.info ? finished(JSON.parse(r.info)) : undefined,
    canEdit: !!r.can_edit, count: r.total, first: r.first ?? undefined, last: r.last ?? undefined,
  })
  /** Sustituye la lista de escenas de una partida. Las que ya no existen se borran con sus mensajes. */
  putScenes(game: number, list: Scene[]): boolean {
    const sig = () => JSON.stringify(this.sql.all("select id,title,kind,pos,descr,meta,can_edit,json_extract(info, '$.escena_finalizada') closed from scenes where game=? order by id", game))
    const before = sig()
    this.tx(() => {
      const ids = new Set(list.map((s) => s.id))
      for (const s of this.sql.all('select id from scenes where game=?', game)) if (!ids.has(s.id)) this.dropScene(s.id)
      for (const s of list) {
        this.sql.run(
          `insert into scenes(id,game,title,kind,pos,descr,meta,can_edit) values(?,?,?,?,?,?,?,?)
           on conflict(id) do update set game=excluded.game,title=excluded.title,kind=excluded.kind,pos=excluded.pos,
           descr=excluded.descr,meta=excluded.meta,can_edit=excluded.can_edit`,
          s.id, game, s.title, s.kind, s.pos, s.desc, JSON.stringify(s.meta), s.canEdit ? 1 : 0)
        if (s.finished !== undefined) this.setFinished(s.id, s.finished)
      }
    })
    return before !== sig()
  }
  setFinished(id: number, closed: boolean) {
    this.sql.run("update scenes set info=json_set(json_remove(coalesce(info,'{}'),'$.recheckStatus'), '$.escena_finalizada', ?) where id=?", Number(closed), id)
  }
  dropScene(id: number) {
    this.vocabulary = undefined
    this.sql.run('delete from messages where scene=?', id)
    this.sql.run('delete from pages where scene=?', id)
    this.sql.run('delete from scenes where id=?', id)
  }

  pageInfo(scene: number) {
    return this.sql.get('select pages, total, info, game, title from scenes where id=?', scene)
  }
  cachedPages(scene: number): Map<number, number> {
    return new Map(this.sql.all('select page, ts from pages where scene=?', scene).map((r) => [r.page, r.ts]))
  }
  pageMessages(scene: number, page: number): Msg[] {
    return this.sql.all('select json from messages where scene=? and page=? order by idx', scene, page).map((r) => JSON.parse(r.json))
  }
  /**
   * Guarda una página tal como la da el servidor.
   * `onlyAppended` es false si algún mensaje conocido cambió de sitio: las páginas anteriores pueden estar desfasadas.
   */
  putPage(scene: number, game: number, page: number, meta: any, msgs: Msg[]): { changed: boolean; closureChanged: boolean; permissionsChanged: boolean; onlyAppended: boolean } {
    msgs = msgs.map(veilMessage)
    const previous = this.pageInfo(scene)
    const before = JSON.parse(previous?.info ?? '{}')
    const closed = finished(meta) ?? finished(before)
    meta = { ...meta, escena_finalizada: closed }
    const closureChanged = closed !== finished(before)
    const permissionsChanged = meta.permissions?.nuevo_mensaje !== before.permissions?.nuevo_mensaje
    const old = this.sql.all('select id, json from messages where scene=? and page=? order by idx', scene, page)
    const known = !!this.sql.get('select 1 from pages where scene=? and page=?', scene, page)
    const same = old.length === msgs.length && old.every((o, i) => o.id === msgs[i].id && o.json === JSON.stringify(msgs[i]))
    if (!same || meta.pages < previous?.pages) this.vocabulary = undefined
    const onlyAppended = !known || old.every((o, i) => o.id === msgs[i]?.id)
    this.tx(() => {
      if (!same) {
        const ids = new Set(msgs.map((m) => m.id))
        for (const o of old) if (!ids.has(o.id)) this.sql.run('delete from messages where id=?', o.id)
        msgs.forEach((m, i) =>
          this.sql.run(
            `insert into messages(id,scene,game,page,idx,author,char_id,ts,text,json) values(?,?,?,?,?,?,?,?,?,?)
             on conflict(id) do update set scene=excluded.scene,game=excluded.game,page=excluded.page,idx=excluded.idx,
             author=excluded.author,char_id=excluded.char_id,ts=excluded.ts,text=excluded.text,json=excluded.json`,
            m.id, scene, game, page, i, m.emisor?.nombre ?? '', m.emisor?.id_personaje ?? null, Math.round(m.fecha * 1000), plain(m.texto), JSON.stringify(m)))
      }
      this.sql.run('delete from messages where scene=? and page>?', scene, meta.pages)
      this.sql.run('delete from pages where scene=? and page>?', scene, meta.pages)
      this.sql.run('insert into pages values(?,?,?) on conflict do update set ts=excluded.ts', scene, page, Date.now())
      this.sql.run(
        `insert into scenes(id,game,title,kind,pos,descr,meta,can_edit) values(?,?,?,'J',9999,'','{}',0) on conflict(id) do nothing`,
        scene, game, meta.escena.title)
      this.sql.run('update scenes set pages=?, total=?, info=? where id=?', meta.pages, meta.messages, JSON.stringify(meta), scene)
    })
    return { changed: !same || closureChanged || permissionsChanged, closureChanged, permissionsChanged, onlyAppended }
  }
  dropMessage(id: number) { this.vocabulary = undefined; this.sql.run('delete from messages where id=?', id) }

  entryMessages(e: EntryQuery): EntryMessages {
    const names = new Set(e.names.map((n) => fold(n.trim())).filter(Boolean))
    const none: EntryMessages = { hits: [], total: 0, scenes: [], authors: [] }
    if (!names.size) return none
    // Con ficha manda el identificador: otro personaje puede llamarse igual. Sin ella, el nombre con el que se firma.
    const signed = this.sql.all<{ author: string }>('select distinct author from messages where game=? and coalesce(char_id,0)=0', e.game).map((r) => r.author).filter((a) => names.has(fold(a.trim())))
    const own: string[] = [], op: unknown[] = []
    if (e.char) { own.push('coalesce(m.char_id,0)=?'); op.push(e.char) }
    if (signed.length) { own.push(`(coalesce(m.char_id,0)=0 and m.author in (${signed.map(() => '?').join(',')}))`); op.push(...signed) }
    if (!e.char && e.person) {
      const named = this.sql.all<{ author: string }>('select distinct author from messages where game=? and char_id>0', e.game).map((r) => r.author).filter((a) => names.has(fold(a.trim())))
      if (named.length) { own.push(`m.author in (${named.map(() => '?').join(',')})`); op.push(...named) }
    }
    const w = ['m.game=?'], p: unknown[] = [e.game]
    const typed = messageQuery(e.q ?? '').prefix
    let match = typed && `text:(${typed})`
    if (e.mode === 'by') {
      if (!own.length) return none
      w.push(`(${own.join(' or ')})`); p.push(...op)
    } else {
      // Solo en el texto: la columna del autor también está en el índice.
      const phrases = [...names].map((n) => (n.match(/[\p{L}\p{N}]+/gu) ?? []).join(' ')).filter(Boolean).map((n) => `"${n}"`)
      if (!phrases.length) return none
      match = `text:(${phrases.join(' OR ')})${match && ` AND ${match}`}`
      if (e.person && own.length) { w.push(`not (${own.join(' or ')})`); p.push(...op) }
    }
    const from = match ? 'messages_fts join messages m on m.id=messages_fts.rowid' : 'messages m'
    const base = match ? ['messages_fts match ?', ...w] : w, bp = match ? [match, ...p] : p
    // Las listas de los filtros no dependen de los propios filtros.
    const scenes = this.sql.all(`select m.scene id, coalesce(sc.title,'') title, count(*) n from ${from} left join scenes sc on sc.id=m.scene where ${base.join(' and ')} group by m.scene order by coalesce(sc.pos,0), m.scene`, ...bp)
    const authors = e.mode === 'about' ? this.sql.all(`select distinct m.author a from ${from} where ${base.join(' and ')} order by 1 collate nocase`, ...bp).map((r) => r.a) : []
    const f = [...base], fp = [...bp]
    if (e.scene) { f.push('m.scene=?'); fp.push(e.scene) }
    if (e.author) { f.push('m.author=?'); fp.push(e.author) }
    if (e.ids) { f.push('m.id in (select value from json_each(?))'); fp.push(JSON.stringify(e.ids)) }
    const total = this.sql.get(`select count(*) n from ${from} where ${f.join(' and ')}`, ...fp)!.n, dir = e.order === 'old' ? 'asc' : 'desc'
    const rows = this.sql.all(`select m.id, m.scene, m.game, m.author, m.ts, sc.title st, json_extract(m.json, '$.emisor.url') face,
        ${match ? "snippet(messages_fts, 0, char(1), char(2), '…', 40)" : 'substr(m.text, 1, 420)'} sn
      from ${from} left join scenes sc on sc.id=m.scene where ${f.join(' and ')} order by m.ts ${dir}, m.id ${dir} limit ?`, ...fp, Math.min(500, Math.max(1, e.limit ?? 20)))
    return { total, scenes, authors, hits: rows.map((r) => ({ id: r.id, scene: r.scene, game: r.game, author: r.author, ts: r.ts, sceneTitle: r.st ?? '', gameTitle: '', snippet: r.sn, face: r.face ?? '' })) }
  }
  /** Mensajes guardados de una escena que contienen el texto tal cual, en orden de lectura. */
  findInScene(scene: number, q: string) {
    const want = flatten(q).trim(), rows = this.sql.all<{ id: number; page: number; idx: number; text: string }>('select id, page, idx, text from messages where scene=? order by page, idx', scene)
    return { stored: rows.length, hits: want ? rows.filter((r) => flatten(r.text).includes(want)).map(({ id, page, idx }) => ({ id, page, idx })) : [] }
  }
  search(s: SearchQuery): { hits: Hit[]; ms: number } {
    const t = performance.now()
    const query = messageQuery(s.q), w: string[] = [], p: unknown[] = []
    const add = (cond: string, value: unknown) => { if (value !== undefined && value !== '') { w.push(cond); p.push(value) } }
    add('m.game=?', s.game); add('m.scene=?', s.scene); add('m.author=?', s.author); add('m.ts>=?', s.from); add('m.ts<=?', s.to)
    if (!query.prefix && !s.author && !s.scene && s.from === undefined && s.to === undefined) return { hits: [], ms: 0 }
    const limit = Math.max(0, s.limit ?? 60), rows: any[] = []
    let skip = Math.max(0, s.offset ?? 0)
    const ranked = !!query.prefix && (!s.order || s.order === 'rank')
    const order = s.order === 'old' ? 'm.ts, m.id' : (ranked ? 'rank, ' : '') + 'm.ts desc, m.id desc'
    const expand = () => s.approximate === false ? query.prefix : query.expand(() =>
      this.vocabulary ??= new Vocabulary(this.sql.all('select term from messages_terms where length(term) between 3 and 34')))
    const read = (match: string, similar = false) => {
      const where = match ? ['messages_fts match ?', ...w] : w
      const result = this.sql.all(
        `select m.id, m.scene, m.game, m.author, m.ts, sc.title st, json_extract(m.json, '$.emisor.url') face,
           ${match ? "snippet(messages_fts, 0, char(1), char(2), '…', 18)" : 'substr(m.text, 1, 220)'} sn
         from ${match ? 'messages_fts join messages m on m.id=messages_fts.rowid' : 'messages m'} left join scenes sc on sc.id=m.scene
         where ${where.join(' and ')} order by ${order} limit ? offset ?`,
        ...(match ? [match] : []), ...p, limit - rows.length, skip)
      // Solo contamos si el desplazamiento rebasa un grupo completo.
      if (ranked && skip && !result.length) {
        const { n } = this.sql.get(`select count(*) n from messages_fts join messages m on m.id=messages_fts.rowid where ${where.join(' and ')}`, match, ...p)
        skip = Math.max(0, skip - n)
      } else skip = 0
      for (const r of result) rows.push({ ...r, similar })
    }
    if (!ranked) read(expand())
    else {
      // Los grupos están anidados. NOT evita repetir un mensaje al ampliar la consulta.
      let prior = ''
      for (const term of [() => query.phrase, () => query.exact, () => query.prefix, expand]) {
        if (rows.length >= limit) break
        const value = term()
        if (value === prior) continue
        read(prior ? `(${value}) NOT (${prior})` : value, term === expand)
        prior = value
      }
    }
    const names = new Map<number, string>()
    const name = (g: number) => names.get(g) ?? (names.set(g, this.kv(`game:${g}`)?.v?.title ?? ''), names.get(g)!)
    return {
      hits: rows.map((r) => ({ id: r.id, scene: r.scene, game: r.game, author: r.author, ts: r.ts, sceneTitle: r.st ?? '', gameTitle: name(r.game), snippet: r.sn, similar: r.similar, face: r.face ?? '' })),
      ms: performance.now() - t,
    }
  }
  /** Escenas sin descargar, con huecos o con páginas pendientes de revisión. */
  missingScenes(game: number, before = 0) {
    return this.sql.all<{ id: number }>(`select s.id from scenes s where game=? and
      (s.pages=0 or (select count(*) from pages where scene=s.id)<>s.pages
       or (select count(*) from messages where scene=s.id)<>s.total
       or exists(select 1 from pages where scene=s.id and ts<?))
      order by pos`, game, before).map(row => row.id)
  }
  /** Posición cronológica entre los mensajes visibles de una partida. Nunca usa el ID global como contador. */
  gamePositions(game: number, scene: number) {
    const partial = !this.kv(`scenesAt:${game}`) || this.missingScenes(game).length > 0
    const rows = this.sql.all(`select id,n from (
      select id,scene,row_number() over (order by ts,id) n from messages where game=?
    ) where scene=? order by n`, game, scene)
    const numbers: Record<number, number> = {}
    // Al faltar páginas aún conocemos cuántos mensajes anteriores hay en esta misma escena.
    rows.forEach(({ id, n }, index) => { numbers[id] = partial ? n - index - 1 : n })
    return { partial, numbers }
  }
  authors(game?: number): string[] {
    return this.sql.all(`select author, count(*) n from messages ${game ? 'where game=?' : ''} group by author order by n desc limit 200`, ...(game ? [game] : [])).map((r) => r.author)
  }

  drafts(prefix = ''): Draft[] {
    return this.sql.all('select * from drafts where k like ? order by updated desc', prefix + '%').map((r) => ({ key: r.k, game: r.game, scene: r.scene, msg: r.msg, title: r.title, data: JSON.parse(r.data), updated: r.updated }))
  }
  draft(k: string): Draft | undefined { return this.drafts().find((d) => d.key === k) }
  putDraft(d: Omit<Draft, 'updated'>, now = Date.now()) {
    const data = JSON.stringify(d.data)
    this.tx(() => {
      this.sql.run('insert into drafts values(?,?,?,?,?,?,?) on conflict(k) do update set title=excluded.title, data=excluded.data, updated=excluded.updated',
        d.key, d.game, d.scene, d.msg, d.title, data, now)
      // Una versión por minuto como mucho, y se conservan las 40 últimas.
      const last = this.sql.get('select ts, data from draft_versions where k=? order by ts desc limit 1', d.key)
      if (!last || (now - last.ts > 60_000 && last.data !== data)) this.sql.run('insert into draft_versions values(?,?,?)', d.key, data, now)
      this.sql.run('delete from draft_versions where k=? and ts not in (select ts from draft_versions where k=? order by ts desc limit 40)', d.key, d.key)
    })
  }
  keepVersion(k: string, data: unknown) { this.sql.run('insert into draft_versions values(?,?,?)', k, JSON.stringify(data), Date.now()) }
  draftVersions(k: string) {
    return this.sql.all('select data, ts from draft_versions where k=? order by ts desc', k).map((r) => ({ data: JSON.parse(r.data), ts: r.ts }))
  }
  /** El texto pasa al historial antes de borrar el borrador, por si hay que recuperarlo. */
  dropDraft(k: string) {
    this.tx(() => {
      const d = this.sql.get('select data from drafts where k=?', k)
      if (d) this.sql.run('insert into draft_versions values(?,?,?)', k, d.data, Date.now())
      this.sql.run('delete from drafts where k=?', k)
    })
  }

  // ---------- documentos propios (enciclopedia) y rastro de lo borrado, para poder sincronizarlos ----------
  doc(k: string) { return this.sql.get('select * from docs where k=?', k) }
  docs(type: string, prefix: string, game?: number) { return this.sql.all(`select * from docs where type=? and k like ? ${game ? 'and game=?' : ''} order by updated desc`, type, prefix + '%', ...(game ? [game] : [])) }
  putDoc(k: string, type: string, game: number, data: unknown, updated = Date.now(), deleted = false) {
    this.sql.run('insert into docs values(?,?,?,?,?,?) on conflict(k) do update set data=excluded.data, game=excluded.game, updated=excluded.updated, deleted=excluded.deleted', k, type, game, JSON.stringify(data ?? null), updated, deleted ? 1 : 0)
  }

  stats(prefix = '') {
    return this.sql.get('select (select count(*) from messages) messages, (select count(*) from scenes) scenes, (select count(*) from drafts where k like ?) drafts', prefix + '%')
  }
  /** Vacía la copia de datos del servidor. Los borradores, la cola de envíos, la enciclopedia y las preferencias no se tocan. */
  clearCache(scope: 'cache' | 'logout' = 'cache') {
    this.vocabulary = undefined
    this.tx(() => {
      for (const t of ['messages', 'pages', 'scenes']) this.sql.run(`delete from ${t}`)
      this.sql.run("delete from kv where k not like 'pref:%' and k not like 'ui:%' and k not in ('user','owner')")
      // Las marcas pendientes pertenecen a la cuenta que estaba leyendo.
      if (scope !== 'cache') {
        this.sql.run('delete from marks')
        this.delKv('owner')
        this.delKv('user')
        this.delKv('pref:cookies')
      }
    })
    this.sql.exec('vacuum')
  }
}
