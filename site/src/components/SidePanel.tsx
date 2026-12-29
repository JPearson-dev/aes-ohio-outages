/**
 * The frame of the panel that slides over the side of the page (a bottom
 * sheet on phones): title, close button, optional back button, and keyboard
 * handling. Keep it mounted while swapping what's inside, so moving between
 * views doesn't replay the opening animation.
 */
import { useEffect, useRef, type ReactNode, type Ref } from 'react'
import styles from './SidePanel.module.css'

interface SidePanelProps {
  ref: Ref<HTMLElement>
  title: string
  onClose: () => void
  // Shows a back button if given.
  onBack?: () => void
  children: ReactNode
}

export function SidePanel({ ref, title, onClose, onBack, children }: SidePanelProps) {
  const closeButton = useRef<HTMLButtonElement>(null)
  const backButton = useRef<HTMLButtonElement>(null)
  const content = useRef<HTMLDivElement>(null)

  // Put keyboard users back where they were on close.
  useEffect(() => {
    const previous = document.activeElement
    return () => {
      if (previous instanceof HTMLElement) previous.focus({ preventScroll: true })
    }
  }, [])

  // Start each view at its top, with focus in the panel: whatever was clicked
  // to get here may be gone.
  useEffect(() => {
    ;(backButton.current ?? closeButton.current)?.focus({ preventScroll: true })
    content.current?.parentElement?.scrollTo(0, 0)
  }, [title])

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [onClose])

  return (
    <aside ref={ref} className={styles.panel} aria-label={title}>
      <div className={styles.heading}>
        {onBack && (
          <button ref={backButton} type="button" className={styles.button} aria-label="Back to list" onClick={onBack}>
            ←
          </button>
        )}
        <h2>{title}</h2>
        <button ref={closeButton} type="button" className={styles.button} aria-label="Close panel" onClick={onClose}>
          ✕
        </button>
      </div>
      <div ref={content}>{children}</div>
    </aside>
  )
}
