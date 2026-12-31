import { useState, useEffect, useRef } from 'react'
import { initial, today, mergeConcurrent, validState } from './model.mjs'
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
    const obj = { base: initial(), rev: 0, loading: true, dirty: false, pending: false, value: initial() }
    ref.current = obj
    render(obj.value)
    setSync('Loading')
    const current = () => ref.current === obj
    function saveLocal() {
      try {
        localStorage.setItem(
          key,
          JSON.stringify({ rev: obj.rev, base: obj.base, value: obj.value, dirty: obj.dirty }),
        )
      } catch {
        notify('Local cache unavailable. Keep this tab open until your plan syncs.')
      }
    }
    function readLocal() {
      try {
        const data = JSON.parse(localStorage.getItem(key) || 'null')
        return validState(data?.value) && Number.isSafeInteger(data.rev) ? data : null
      } catch {
        return null
      }
    }
    const api = '/api/plan/' + key
    async function pull() {
      if (!current() || obj.pending || obj.pulling) return
      if (obj.dirty && !obj.loading) return push()
      obj.pulling = true
      const requestedRevision = obj.rev
      try {
        const response = await fetch(api, { cache: 'no-store', signal: AbortSignal.timeout(5500) })
        if (!response.ok) throw Error()
        const remote = await response.json()
        if (!current() || obj.dirty || obj.pending || obj.rev !== requestedRevision) return
        const cached = readLocal()
        const latest = remote.state || initial()
        if (obj.loading && cached?.dirty) {
          const recovered =
            cached.rev === remote.revision ? cached.value : mergeConcurrent(cached.base, cached.value, latest)
          if (recovered) {
            obj.value = recovered
            obj.rev = remote.revision
            obj.base = latest
            obj.dirty = true
            render(recovered)
            push()
            return
          }
          notify('A newer version was saved while offline. Review it and retry your edit.')
        }
        if (obj.loading || obj.rev !== remote.revision) {
          obj.base = latest
          obj.value = latest
          obj.rev = remote.revision
          render(obj.value)
          saveLocal()
        }
        setSync('Synced')
      } catch {
        if (!current()) return
        if (obj.loading) {
          const cached = readLocal()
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
    async function push(retries = 0) {
      if (obj.pending || !obj.dirty) return
      obj.pending = true
      obj.dirty = false
      const submitted = obj.value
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
          const latest = await fetch(api, { cache: 'no-store', signal: AbortSignal.timeout(5500) })
          if (!latest.ok) throw Error()
          const remote = await latest.json(),
            value = remote.state || initial()
          const merged = retries < 2 ? mergeConcurrent(obj.base, obj.value, value) : null
          obj.base = value
          obj.rev = remote.revision
          obj.value = merged || value
          obj.dirty = !!merged && JSON.stringify(merged) !== JSON.stringify(value)
          if (current()) {
            render(obj.value)
            notify(
              merged
                ? 'Synced changes from another device.'
                : 'The plan changed on another device. Review the latest version and retry your edit.',
            )
          }
          retries++
        } else {
          if (!response.ok) throw Error()
          obj.rev = (await response.json()).revision
          obj.base = submitted
          retries = 0
        }
        saveLocal()
        if (current() && !obj.dirty) setSync('Synced')
      } catch {
        obj.dirty = true
        saveLocal()
        if (current()) setSync('Offline')
        return
      } finally {
        obj.pending = false
      }
      if (obj.dirty) push(retries)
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
