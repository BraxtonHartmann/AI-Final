import { expect, type Page } from '@playwright/test'
export async function dialFrequency(equipment: Page, target: number) {
  const display = equipment.getByLabel('Frequency', { exact: true })
  const current = Math.round(parseFloat(await display.innerText()) * 1000)
  let delta = target - current
  for (const [label, step] of [
    ['Coarse dial', 100],
    ['Fine dial', 10],
  ] as const) {
    const count = Math.trunc(delta / step)
    const dial = equipment.getByRole('slider', { name: label, exact: true })
    for (let turn = 0; turn < Math.abs(count); turn++)
      await dial.press(count > 0 ? 'ArrowUp' : 'ArrowDown')
    delta -= count * step
  }
  await expect(display).toHaveText(`${(target / 1000).toFixed(2)} MHz`)
}
export async function contactRescue(
  equipment: Page,
  control: Page,
  fromStage = 0,
  checkpoint?: (stage: number) => Promise<void>,
) {
  for (let stage = fromStage; stage < 3; stage++) {
    await expect(equipment.locator('.power-indicator')).toHaveText(
      `Stage ${stage + 1} of 3`,
    )
    const beacon = await equipment.locator('.beacon-id').innerText()
    const row = control.getByRole('region', { name: `${beacon} channel` })
    const values = await row.locator('dd').allTextContents()
    await dialFrequency(equipment, Math.round(parseFloat(values[0]) * 1000))
    await equipment
      .getByLabel('Antenna direction', { exact: true })
      .selectOption(values[1])
    if (stage > 0) {
      await expect(
        control.getByRole('heading', { name: 'Packet decoding rules' }),
      ).toBeVisible()
      const symbols = (
        await equipment.locator('.packet-symbols').innerText()
      ).split(' ')
      const legend = await control
        .locator('.decoding-key span')
        .evaluateAll((nodes) =>
          Object.fromEntries(
            nodes.map((node) => [
              node.getAttribute('data-symbol'),
              Number(node.getAttribute('data-digit')),
            ]),
          ),
        )
      const order = (await control.locator('.packet-order').innerText())
        .split(' → ')
        .map(Number)
      const shift = Number(await control.locator('.packet-shift').innerText())
      const code = order
        .map((position) => (legend[symbols[position - 1]] + shift) % 10)
        .join('')
      await equipment.getByLabel('Signal code', { exact: true }).fill(code)
    }
    await equipment
      .getByRole('button', { name: 'Apply settings', exact: true })
      .click()
    await expect(equipment.getByLabel('Applied radio settings')).toContainText(
      values[0],
    )
    await equipment
      .getByRole('button', {
        name: [
          'Locate relay',
          'Send decoded challenge',
          'Transmit distress packet',
        ][stage],
        exact: true,
      })
      .click()
    if (checkpoint && stage < 2) await checkpoint(stage + 1)
  }
  await expect(
    equipment.getByRole('heading', { name: 'Third system restored.' }),
  ).toBeVisible()
}
