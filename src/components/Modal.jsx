import { useId, useLayoutEffect, useRef } from 'react'

export default function Modal({ title, variant, onCancel, descriptionId, children }) {
  const id = useId()
  const ref = useRef(null)
  const pointerDownOnBackdrop = useRef(false)

  useLayoutEffect(() => {
    const dialog = ref.current
    if (!dialog.open) dialog.showModal()
    return () => {
      if (dialog.open) dialog.close()
    }
  }, [])

  return (
    <dialog
      className={variant ? `modal modal-${variant}` : 'modal'}
      ref={ref}
      aria-labelledby={id}
      aria-describedby={descriptionId}
      onCancel={(event) => {
        event.preventDefault()
        onCancel?.()
      }}
      onPointerDown={(event) => {
        pointerDownOnBackdrop.current = event.target === event.currentTarget
      }}
      onClick={(event) => {
        if (pointerDownOnBackdrop.current && event.target === event.currentTarget) {
          onCancel?.()
        }
        pointerDownOnBackdrop.current = false
      }}
    >
      <div className="modal-content">
        <h2 id={id}>{title}</h2>
        {children}
      </div>
    </dialog>
  )
}
