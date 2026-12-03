import { expect, test, type Page, type Locator } from '@playwright/test'
import { repairHatch } from './hatchProcedure'
import { readPowerProcedure } from './powerProcedure'
import { balancePressure } from './pressureProcedure'
import { dialFrequency } from './transmitterProcedure'

async function staysPut(
  page: Page,
  button: Locator,
  settled: () => Promise<void>,
) {
  await button.scrollIntoViewIfNeeded()
  const before = await page.evaluate(() => scrollY)
  expect(before).toBeGreaterThan(100)
  await button.click()
  await settled()
  // Allow natural scroll anchoring when feedback is inserted or removed.
  expect(await page.evaluate(() => scrollY)).toBeGreaterThan(before - 100)
}

test('puzzle submissions and stage updates retain the current scroll position', async ({
  browser,
}) => {
  test.setTimeout(120_000)
  const first = await browser.newContext({
    viewport: { width: 1000, height: 500 },
  })
  const second = await browser.newContext({
    viewport: { width: 1000, height: 500 },
  })
  try {
    const equipment = await first.newPage()
    const control = await second.newPage()
    await Promise.all([
      equipment.goto('/', { waitUntil: 'domcontentloaded' }),
      control.goto('/', { waitUntil: 'domcontentloaded' }),
    ])
    await equipment.getByRole('button', { name: 'Create a room' }).click()
    await control
      .getByLabel('Room code')
      .fill(await equipment.locator('.room-code').innerText())
    await control.getByRole('button', { name: 'Join room' }).click()
    await equipment.getByRole('button', { name: 'Equipment operator' }).click()
    await control.getByRole('button', { name: 'Control room analyst' }).click()
    async function skip(target: string) {
      await equipment
        .getByLabel('Testing tools · skip to puzzle')
        .selectOption(target)
      await equipment
        .getByRole('button', { name: 'Skip to puzzle', exact: true })
        .click()
    }
    await skip('power')
    const [correct] = await readPowerProcedure(control)
    const wrong = equipment.getByRole('button', { name: /switch$/ })
    const labels = await wrong.evaluateAll((nodes) =>
      nodes.map((node) => node.getAttribute('aria-label')!),
    )
    const label = labels.find((name) => name !== `${correct} switch`)!
    await staysPut(
      equipment,
      equipment.getByRole('button', { name: label, exact: true }),
      async () => {
        await expect(equipment.getByRole('alert')).toContainText('tripped')
      },
    )
    await staysPut(
      equipment,
      equipment.getByRole('button', { name: 'Reset panel', exact: true }),
      async () => {
        await expect(
          equipment.getByLabel('Power lamp: red, awaiting sequence'),
        ).toBeVisible()
      },
    )
    await skip('pressure')
    await balancePressure(control, equipment)
    await staysPut(
      control,
      control.getByRole('button', { name: 'Run pump', exact: true }),
      async () => {
        await expect(
          control.locator('.pressure-stages [aria-current="step"]'),
        ).toContainText('Prepare outer airlock')
      },
    )
    await skip('transmitter')
    await expect(equipment.locator('.beacon-id')).toBeVisible()
    const beacon = await equipment.locator('.beacon-id').innerText()
    const values = await control
      .getByRole('region', { name: `${beacon} channel` })
      .locator('dd')
      .allTextContents()
    await dialFrequency(equipment, Math.round(parseFloat(values[0]) * 1000))
    await equipment
      .getByLabel('Antenna direction', { exact: true })
      .selectOption(values[1])
    await staysPut(
      equipment,
      equipment.getByRole('button', { name: 'Apply settings', exact: true }),
      async () => {
        await expect(
          equipment.getByLabel('Applied radio settings'),
        ).toContainText(values[0])
      },
    )
    await staysPut(
      equipment,
      equipment.getByRole('button', { name: 'Locate relay', exact: true }),
      async () => {
        await expect(equipment.locator('.power-indicator')).toHaveText(
          'Stage 2 of 3',
        )
      },
    )
    await skip('hatch')
    await repairHatch(equipment, control)
    await control.getByLabel('Release code', { exact: true }).fill('0000')
    await staysPut(
      control,
      control.getByRole('button', { name: 'Authorize release', exact: true }),
      async () => {
        await expect(control.getByRole('alert')).toContainText('Code rejected')
      },
    )
  } finally {
    await Promise.all([first.close(), second.close()])
  }
})
