import { useEffect, useState } from 'react'
import styles from './MomentStepper.module.css'

// hash is worked out by the caller, since the address bar's own link can mean
// "the latest" rather than the time on screen.
export function CopyLinkButton({ hash }: { hash: string }) {
  const [result, setResult] = useState<'copied' | 'failed' | null>(null)

  useEffect(() => {
    if (!result) return
    const timer = setTimeout(() => setResult(null), 2000)
    return () => clearTimeout(timer)
  }, [result])

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(new URL(hash, window.location.href).href)
      setResult('copied')
    } catch {
      setResult('failed')
    }
  }

  return (
    <button type="button" className={styles.copy} onClick={copy} aria-live="polite">
      {result === 'copied' ? 'Copied' : result === 'failed' ? "Couldn't copy" : 'Copy link'}
    </button>
  )
}
