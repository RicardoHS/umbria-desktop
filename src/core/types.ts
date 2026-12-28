import type { SceneMeta } from './meta'

export interface Req {
  method?: 'GET' | 'POST' | 'DELETE'
  path: string
  form?: [string, string | number][]
  json?: unknown
  /** Se envía junto con `form` si hay campos. */
  file?: UploadFile
  files?: UploadFile[]
  /** La hace la aplicación por su cuenta: cede el paso y se detiene si el servidor va apurado. */
  bg?: boolean
}
export interface UploadFile { field: string; name: string; type: string; data: Uint8Array }
export interface Res { status: number; body: string; headers: Record<string, string> }
/** Escritorio: proceso principal. Web: fetch en el mismo dominio. */
export type Transport = (r: Req, signal?: AbortSignal) => Promise<Res>

export interface Sql {
  exec(sql: string): void
  run(sql: string, ...p: any[]): void
  all<T = any>(sql: string, ...p: any[]): T[]
  get<T = any>(sql: string, ...p: any[]): T | undefined
}

export type Role = 'director' | 'jugador' | 'vip'
export interface GameNews { id: number; title: string; cantidad: number; fecha: string; own: number }
export interface Game {
  id: number; title: string; image: string; role: Role; state: string; paused: boolean
  last: string | null; unread: number; news: GameNews[]
}
export interface Scene {
  id: number; game: number; title: string; kind: string; pos: number; desc: string
  meta: SceneMeta; canEdit: boolean; finished?: boolean; unread?: number; first?: number; last?: number; count?: number
}
export interface Msg {
  id: number; texto: string; notas: string; footnotes: string; fecha: number; leido: boolean; gm_only: boolean
  emisor: { nombre: string; url: string; rol?: string; id_personaje?: number }
  destinatarios: { id: number; nombre: string; imagen?: string; /** Ya lo ha leído. */ leido?: boolean; visible?: boolean }[]
  tiradas: any[]; encuestas: any[]; tableros: any[]; etiquetas: any[]
  permisos: { borrar: boolean; editar: boolean }; permalink: string
}
export interface PageData {
  scene: number; game: number; title: string; gameTitle: string; perPage?: number; page: number; pages: number; total: number
  canWrite: boolean; canManage: boolean; finished?: boolean; target: number; messages: Msg[]; cached: boolean
  /** Cuándo se copió esta página. */
  ts: number
}
export interface Draft { key: string; game: number; scene: number; msg: number; title: string; data: any; updated: number }
export interface Hit { id: number; scene: number; game: number; sceneTitle: string; gameTitle: string; author: string; ts: number; snippet: string; similar?: boolean; /** Retrato de quien habla. */ face: string }
