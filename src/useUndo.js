import { useCallback, useRef, useState } from 'react'
import { getSnapshot, saveItems } from './storage'

export default function useUndo(data) {
  const [entry, setEntry] = useState(null)
  const entryRef = useRef(null)
  entryRef.current = entry
  const canUndo = entry && Object.entries(entry.patch).every(([key, value]) => data[key] === value)

  const apply = useCallback((patch, previous, message) => {
    saveItems(patch)
    setEntry({ patch, previous, message })
  }, [])

  const undo = useCallback(() => {
    const prev = entryRef.current
    const current = getSnapshot().data
    if (!prev || !Object.entries(prev.patch).every(([key, value]) => current[key] === value)) return
    saveItems(prev.previous)
    setEntry(null)
  }, [])

  const clear = useCallback(() => setEntry(null), [])

  return { apply, undo, message: canUndo ? entry.message : null, clear }
}
