export function HatchMechanism({ open = false }: { open?: boolean }) {
  return (
    <div className={`hatch-mechanism ${open ? 'hatch-opening' : ''}`}>
      <div className="hatch-port" role="img" aria-label={open ? 'Hatch unlocked and opening' : 'Hatch sealed'}>
        <div className="hatch-door">
          <div className="hatch-wheel"><span /><span /><span /></div>
          <span className="hatch-bolt bolt-left" />
          <span className="hatch-bolt bolt-right" />
        </div>
      </div>
      <p>{open ? 'Locking bolts retracted · Exit route open' : 'Pressure hatch · Mechanical interlocks engaged'}</p>
    </div>
  )
}
