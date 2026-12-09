import { useCallback, useLayoutEffect, useRef, useState } from 'react'
import { getSnapshot, saveItems } from './storage.js'

function matchesPatch(data, patch) {
  return Boolean(data) && Object.entries(patch).every(([key, value]) => data[key] === value)
}

export default function useUndo(data) {
  const [entry, setEntry] = useState(null)
  const entryRef = useRef(null)

  useLayoutEffect(() => {
    entryRef.current = entry
  }, [entry])

  const canUndo = Boolean(entry && matchesPatch(data, entry.patch))

  const apply = useCallback((patch, previous, message) => {
    saveItems(patch)
    setEntry({ patch, previous, message })
  }, [])

  const undo = useCallback(() => {
    const prev = entryRef.current
    const current = getSnapshot().data
    if (!prev || !matchesPatch(current, prev.patch)) return
    saveItems(prev.previous)
    setEntry(null)
  }, [])

  const clear = useCallback(() => setEntry(null), [])

  return { apply, undo, message: canUndo ? entry.message : null, clear }
}
