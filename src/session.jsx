import { useState, useEffect, useRef } from 'react'
import { initial, today } from './model.mjs'
const link = new URLSearchParams(location.hash.slice(1))
const shared = link.get('session')
export const session = /^[0-9a-f-]{36}$/.test(shared)
  ? shared
  : localStorage.getItem('workspace') || crypto.randomUUID()
if (!shared) localStorage.setItem('workspace', session)
export const startDay =
  /^20\d\d-\d\d-\d\d$/.test(link.get('date')) && Number.isFinite(Date.parse(link.get('date')))
    ? link.get('date')
    : today()
export function useSession(date, notify) {
  const key = session + '_' + date
  const [state, render] = useState(initial)
  const [sync, setSync] = useState('Loading')
  const ref = useRef(null)
  useEffect(() => {
    const obj = { rev: 0, loading: true, dirty: false, pending: false, value: initial() }
    ref.current = obj
    render(obj.value)
    setSync('Loading')
    const current = () => ref.current === obj
    const saveLocal = () =>
      localStorage.setItem(key, JSON.stringify({ rev: obj.rev, value: obj.value, dirty: obj.dirty }))
    const api = '/api/plan/' + key
    async function pull() {
      if (!current() || obj.pending || obj.pulling) return
      if (obj.dirty && !obj.loading) return push()
      obj.pulling = true
      try {
        const response = await fetch(api, { cache: 'no-store', signal: AbortSignal.timeout(5500) })
        if (!response.ok) throw Error()
        const remote = await response.json()
        if (!current() || obj.dirty || obj.pending) return
        const cached = JSON.parse(localStorage.getItem(key) || 'null')
        if (obj.loading && cached?.dirty && cached.rev === remote.revision) {
          obj.value = cached.value
          obj.rev = cached.rev
          obj.dirty = true
          render(obj.value)
          push()
        } else {
          if (obj.loading || obj.rev !== remote.revision) {
            obj.value = remote.state || initial()
            obj.rev = remote.revision
            render(obj.value)
            saveLocal()
          }
          setSync('Synced')
        }
      } catch {
        if (!current()) return
        if (obj.loading) {
          const cached = JSON.parse(localStorage.getItem(key) || 'null')
          if (cached) {
            Object.assign(obj, cached)
            render(obj.value)
          }
        }
        setSync('Offline')
      } finally {
        obj.loading = false
        obj.pulling = false
      }
    }
    async function push() {
      if (obj.pending || !obj.dirty) return
      obj.pending = true
      obj.dirty = false
      if (current()) setSync('Saving')
      try {
        const response = await fetch(api, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ revision: obj.rev, state: obj.value }),
          signal: AbortSignal.timeout(7000),
          keepalive: true,
        })
        if (response.status === 409) {
          obj.dirty = false
          obj.rev = -1
          obj.pending = false
          if (current()) {
            notify('Another device updated the plan. Review the latest data and retry your edit.')
            await pull()
          }
          return
        }
        if (!response.ok) throw Error()
        obj.rev = (await response.json()).revision
        saveLocal()
        if (current()) setSync('Synced')
      } catch {
        obj.dirty = true
        saveLocal()
        if (current()) setSync('Offline')
        return
      } finally {
        obj.pending = false
      }
      if (obj.dirty) push()
    }
    obj.update = (fn) => {
      if (obj.loading) return
      obj.value = fn(obj.value)
      obj.dirty = true
      render(obj.value)
      saveLocal()
      push()
    }
    pull()
    const timer = setInterval(pull, 6000)
    return () => {
      ref.current = null
      clearInterval(timer)
    }
  }, [key])
  return [state, (fn) => ref.current.update(fn), sync]
}
