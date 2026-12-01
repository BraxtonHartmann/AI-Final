import { useEffect, useState } from 'react'
import type { ComponentProps } from 'react'
import { EscapePanel } from './EscapePanel'
import { HatchMechanism } from './HatchMechanism'

export function HatchFinale(props: ComponentProps<typeof EscapePanel>) {
  const [finished, setFinished] = useState(false)
  useEffect(() => {
    const preference = window.matchMedia('(prefers-reduced-motion: reduce)')
    const finish = () => setFinished(true)
    const onChange = () => { if (preference.matches) finish() }
    const timer = window.setTimeout(finish, preference.matches ? 0 : 2100)
    preference.addEventListener('change', onChange)
    return () => { clearTimeout(timer); preference.removeEventListener('change', onChange) }
  }, [])
  if (finished) return <EscapePanel {...props} />
  return <section className="hatch-finale" aria-label="Hatch opening sequence"><h3>Opening the escape hatch…</h3><HatchMechanism open /><p role="status">Release confirmed. Your completion time has been recorded.</p></section>
}
