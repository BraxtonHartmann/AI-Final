import { expect } from '@playwright/test'
import type { Page } from '@playwright/test'

export async function repairHatch(equipment: Page, control: Page) {
  const send = async (from: Page, to: Page, tool: string) => {
    await from.getByRole('button', { name: `Send ${tool}`, exact: true }).click()
    await to.getByRole('button', { name: 'Collect tool', exact: true }).click()
  }
  await equipment.getByRole('button', { name: 'Open maintenance panel', exact: true }).click()
  await send(equipment, control, 'screwdriver')
  await control.getByRole('button', { name: 'Open maintenance panel', exact: true }).click()
  await send(control, equipment, 'wire cutters')
  for (const [operator, reader] of [[equipment, control], [control, equipment]]) {
    const guide = reader.getByLabel('Partner repair instructions', { exact: true })
    const text = await guide.innerText()
    for (const [id, glyph] of [['triangle', '△'], ['wave', '≈'], ['ring', '○']]) {
      const button = operator.getByRole('button', { name: `${id} isolation switch`, exact: true })
      if (text.includes(`${glyph} ON`)) await button.click()
    }
    const color = /cut the (red|blue|yellow) wire/.exec(text)![1]
    await operator.getByRole('button', { name: `Cut ${color} wire`, exact: true }).click()
    if (operator === equipment) await send(equipment, control, 'wire cutters')
  }
  for (const [operator, reader] of [[equipment, control], [control, equipment]]) {
    const text = await reader.getByLabel('Partner repair instructions', { exact: true }).innerText()
    const glyph = /wrench on the (△|≈|○) coupling/.exec(text)![1]
    const id = ({ '△': 'triangle', '≈': 'wave', '○': 'ring' } as Record<string, string>)[glyph]
    await operator.getByRole('button', { name: `Tighten ${id} coupling`, exact: true }).click()
    if (operator === equipment) await send(equipment, control, 'wrench')
  }
  await expect(control.getByLabel('Release code', { exact: true })).toBeVisible()
}
