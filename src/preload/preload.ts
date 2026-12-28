import { contextBridge, ipcRenderer } from 'electron'

contextBridge.exposeInMainWorld('desktop', {
  platform: process.platform,
  call: (method: string, args: unknown[]) => ipcRenderer.invoke('call', method, args),
  shell: (action: string, arg?: unknown) => ipcRenderer.invoke('shell', action, arg),
  chat: (action: string, arg?: unknown) => ipcRenderer.invoke('chat', action, arg),
  on: (fn: (event: string, payload: unknown) => void) => {
    const h = (_: unknown, event: string, payload: unknown) => fn(event, payload)
    ipcRenderer.on('event', h)
    return () => ipcRenderer.off('event', h)
  },
})
