import { expect, it } from 'vitest'
import { action, binding, chord, commandIds, problem, webShortcut } from '../src/core/shortcuts'

it('se pueden cambiar los atajos sin interceptar texto ni pisar otro comando', () => {
  for (const id of commandIds) expect(problem(id, binding(id), {})).toBe('')
  const keys = { close: 'Mod+Shift+L', reopen: 'F7' }
  expect(action({ key: 'w', ctrlKey: true }, keys)).toBeUndefined()
  expect(action({ key: 'L', shiftKey: true, metaKey: true }, keys)).toBe('close')
  expect(action({ key: 'F7' }, keys)).toBe('reopen')
  expect(action({ key: 'F5' }, keys)).toBe('refresh')
  expect(problem('palette', 'F7', keys)).toContain('Reabrir')
  for (const key of ['Mod+V', 'Mod+C', 'Mod+Z', 'F5', 'A', 'Enter', '']) expect(problem('side', key, keys)).toBeTruthy()
  expect(chord({ key: 'b', altKey: true, ctrlKey: true })).toBe('')
  expect(webShortcut({ key: 'F7' }, keys)).toBe(true)
  expect(webShortcut({ key: 'w', metaKey: true }, keys)).toBe(false)
  expect(webShortcut({ key: 'g', metaKey: true }, keys)).toBe(false)
  expect(webShortcut({ key: 'c', ctrlKey: true }, keys)).toBe(false)
})
