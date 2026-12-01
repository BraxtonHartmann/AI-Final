import type { HatchAction, HatchMark, HatchTool, HatchView, HatchWire } from '../shared/protocol'
const tools: [HatchTool, string, string][] = [['screwdriver', 'Screwdriver', '⊕'], ['cutters', 'Wire cutters', '✂'], ['wrench', 'Wrench', '⚒']]
const marks: [HatchMark, string][] = [['triangle', '△'], ['wave', '≈'], ['ring', '○']]
export function HatchRepairs({ hatch, locked, act }: { hatch: HatchView; locked: boolean; act: (action: HatchAction) => void }) {
  const own = hatch.ownRepair
  const has = (tool: HatchTool) => hatch.tools[tool] === hatch.role
  return <div className="hatch-repairs">
    <ol className="repair-checkpoints" aria-label="Repair stages">
      <li className={hatch.repairStage > 0 ? 'complete' : ''}>1 · Open both maintenance panels <strong>{hatch.repairStage > 0 ? 'Complete' : 'In progress'}</strong></li>
      <li className={hatch.repairStage === 2 ? 'complete' : ''}>2 · Repair both release interlocks <strong>{hatch.repairStage === 2 ? 'Complete' : 'Pending'}</strong></li>
    </ol>
    <section className="tool-locker" aria-label="Tool inventory">
      <h4>Your tools</h4>
      <p>Tools are reusable. Put one in the box so your partner can collect it.</p>
      <div className="tool-slots">{tools.map(([id, label, icon]) => <div key={id} className={has(id) ? 'tool-present' : 'tool-away'}><span aria-hidden="true">{icon}</span><strong>{label}</strong><small>{has(id) ? 'In your inventory' : hatch.tools[id] === 'box' ? 'In transfer box' : 'With your partner'}</small><button className="secondary" disabled={locked || !has(id) || hatch.box !== null} onClick={() => act({ type: 'deposit', tool: id })}>Send {label.toLowerCase()}</button></div>)}</div>
    </section>
    <section className={`transfer-box ${hatch.box ? 'box-loaded' : ''}`} aria-label="Tool transfer box">
      <h4>Shared transfer box</h4><p role="status">{hatch.box ? `${tools.find(([id]) => id === hatch.box)![1]} ready to collect` : 'Box empty'}</p>
      <button className="secondary" disabled={locked || !hatch.box} onClick={() => act({ type: 'collect' })}>Collect tool</button>
      <small>One tool at a time. Either player can retrieve it; nothing is consumed.</small>
    </section>
    <section className="partner-repair-guide" aria-label="Partner repair instructions">
      <h4>Partner’s maintenance instructions</h4>
      {!hatch.guide ? <p>Your partner must open their panel to reveal its maintenance record here.</p> : <><p>Read these instructions to your partner. Their panel has the matching controls.</p><p>Isolation: {marks.map(([id, glyph]) => `${glyph} ${hatch.guide!.switches[id] ? 'ON' : 'OFF'}`).join(' · ')}.</p><p>With isolation set, cut the <strong>{hatch.guide.wire}</strong> wire. Then use the wrench on the <strong>{marks.find(([id]) => id === hatch.guide!.bolt)![1]}</strong> coupling.</p></>}
    </section>
    <section className={`repair-panel ${own.open ? 'panel-uncovered' : ''}`} aria-label="Your maintenance panel">
      <h4>{hatch.role === 'equipment' ? 'Equipment' : 'Control'} release interlock</h4>
      {!own.open ? <div className="repair-cover"><span aria-hidden="true">⊕ ───────── ⊕</span><p>MAINTENANCE ACCESS<br />Screwdriver required</p><button className="secondary" disabled={locked || !has('screwdriver')} onClick={() => act({ type: 'open-panel' })}>Open maintenance panel</button></div> : <>
        {hatch.repairStage === 0 && <p>Panel open. Pass the screwdriver so your partner can open theirs.</p>}
        <p>Ask your partner for your isolation settings, wire color, and coupling symbol.</p>
        {own.tripped && <p role="alert" className="notice">Interlock tripped. Reset your repair and check your partner’s instructions. Tools and completed wire repairs are preserved.</p>}
        <div className="isolation-switches">{marks.map(([id, glyph]) => <button className="secondary" key={id} aria-label={`${id} isolation switch`} aria-pressed={own.switches[id]} disabled={locked || hatch.repairStage !== 1 || own.cut || own.tripped} onClick={() => act({ type: 'isolate', switch: id, on: !own.switches[id] })}><span aria-hidden="true">{glyph}</span>{own.switches[id] ? 'ON' : 'OFF'}</button>)}</div>
        <h5>Wire harness · {own.cut ? 'Isolated and cut' : 'Wire cutters required'}</h5>
        <div className="wire-harness">{(['red', 'blue', 'yellow'] as HatchWire[]).map(wire => <button key={wire} className={`wire-button wire-${wire} ${own.cut ? 'wire-serviced' : ''}`} disabled={locked || hatch.repairStage !== 1 || !has('cutters') || own.cut || own.tripped} onClick={() => act({ type: 'cut', wire })}><span aria-hidden="true" />Cut {wire} wire</button>)}</div>
        <h5>Locking couplings · {own.tightened ? 'Secured' : 'Wrench required'}</h5>
        <div className="coupling-bank">{marks.map(([id, glyph]) => <button className="secondary" key={id} aria-label={`Tighten ${id} coupling`} disabled={locked || !own.cut || !has('wrench') || own.tightened || own.tripped} onClick={() => act({ type: 'tighten', bolt: id })}><span aria-hidden="true">{glyph}</span></button>)}</div>
        <button className="text-button" disabled={locked || !own.tripped} onClick={() => act({ type: 'reset-repair' })}>Reset repair interlock</button>
      </>}
      <p className="repair-summary" role="status">Your repair: {own.tightened ? 'complete' : own.cut ? 'wire complete; coupling pending' : 'pending'} · Partner: {hatch.partnerRepair.complete ? 'complete' : hatch.partnerRepair.open ? 'panel open' : 'panel closed'}</p>
    </section>
  </div>
}
