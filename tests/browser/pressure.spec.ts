import { balancePressure } from './pressureProcedure'
import { solvePower } from './powerProcedure'
import { expect, test } from '@playwright/test'

test('crew swaps controls, balances pressure, and drains the airlock with recovery', async ({
  browser,
}) => {
  test.setTimeout(60_000)
  const equipmentContext = await browser.newContext()
  const controlContext = await browser.newContext()
  try {
    const equipment = await equipmentContext.newPage()
    const control = await controlContext.newPage()
    const errors: string[] = []
    for (const page of [equipment, control])
      page.on('pageerror', (error) => errors.push(error.message))
    await Promise.all([
      equipment.goto('/', { waitUntil: 'domcontentloaded' }),
      control.goto('/', { waitUntil: 'domcontentloaded' }),
    ])
    await equipment.getByRole('button', { name: 'Create a room' }).click()
    const code = await equipment.locator('.room-code').innerText()
    await control.getByLabel('Room code').fill(code)
    await control.getByRole('button', { name: 'Join room' }).click()
    await equipment.getByRole('button', { name: 'Equipment operator' }).click()
    await control.getByRole('button', { name: 'Control room analyst' }).click()
    await equipment.getByRole('button', { name: 'Ready up' }).click()
    await control.getByRole('button', { name: 'Ready up' }).click()
    await equipment.getByRole('button', { name: 'Enter station' }).click()
    await solvePower(equipment, control)
    await control.getByRole('button', { name: 'Continue to airlock' }).click()
    await expect(
      control.getByRole('heading', { name: 'Valve controls' }),
    ).toBeVisible()
    await expect(
      equipment.getByRole('heading', { name: 'Pressure gauges' }),
    ).toBeVisible()
    await expect(control.getByRole('meter')).toHaveCount(0)
    await expect(equipment.getByRole('meter')).toHaveCount(3)
    await expect(
      equipment.getByRole('table', { name: 'Pressure change per valve notch' }),
    ).toBeVisible()
    await expect(control.getByRole('table')).toHaveCount(0)
    await expect(
      equipment.getByRole('button', { name: 'Half', exact: true }),
    ).toHaveCount(0)
    await expect(control.getByRole('group', { name: /valve$/ })).toHaveCount(6)
    const initialReadings = await equipment
      .getByRole('meter')
      .evaluateAll((elements) =>
        elements.map((element) => (element as HTMLMeterElement).value),
      )
    await control.getByRole('button', { name: 'Run pump', exact: true }).click()
    await expect(control.getByRole('alert')).toContainText('interlock')
    const triangle = control.getByRole('group', {
      name: 'Triangle valve',
      exact: true,
    })
    const initialPosition = await triangle
      .getByRole('button', { pressed: true })
      .innerText()
    const otherPosition = initialPosition === 'Full' ? 'Half' : 'Full'
    await triangle
      .getByRole('button', { name: otherPosition, exact: true })
      .press('Enter')
    await control.getByRole('button', { name: 'Reset stage' }).click()
    await expect(
      triangle.getByRole('button', { name: initialPosition, exact: true }),
    ).toHaveAttribute('aria-pressed', 'true')
    await expect
      .poll(async () =>
        equipment
          .getByRole('meter')
          .evaluateAll((elements) =>
            elements.map((element) => (element as HTMLMeterElement).value),
          ),
      )
      .toEqual(initialReadings)
    await balancePressure(control, equipment)
    const acceptedPositions = await control
      .locator('.valve-positions [aria-pressed="true"]')
      .allTextContents()
    await control.getByRole('button', { name: 'Run pump', exact: true }).click()
    await expect(equipment.locator('.pressure-stage-label')).toContainText(
      'Stage 2 of 2',
    )
    await control.reload({ waitUntil: 'domcontentloaded' })
    await expect(control.locator('.pressure-stage-label')).toContainText(
      'Stage 2 of 2',
    )
    await expect(
      control.locator('.valve-positions [aria-pressed="true"]'),
    ).toHaveText(acceptedPositions)
    await equipment.reload({ waitUntil: 'domcontentloaded' })
    await expect(equipment.locator('.pressure-stage-label')).toContainText(
      'Stage 2 of 2',
    )
    const checkpointReadings = await equipment
      .getByRole('meter')
      .evaluateAll((elements) =>
        elements.map((element) => (element as HTMLMeterElement).value),
      )
    const afterStagePosition = await triangle
      .getByRole('button', { pressed: true })
      .innerText()
    await triangle
      .getByRole('button', {
        name: afterStagePosition === 'Full' ? 'Closed' : 'Full',
        exact: true,
      })
      .click()
    await control.getByRole('button', { name: 'Reset stage' }).click()
    await expect(
      control.locator('.valve-positions [aria-pressed="true"]'),
    ).toHaveText(acceptedPositions)
    await expect
      .poll(async () =>
        equipment
          .getByRole('meter')
          .evaluateAll((elements) =>
            elements.map((element) => (element as HTMLMeterElement).value),
          ),
      )
      .toEqual(checkpointReadings)
    await balancePressure(control, equipment)
    await control.getByRole('button', { name: 'Run pump', exact: true }).click()
    for (const page of [equipment, control])
      await expect(
        page.getByRole('heading', { name: 'Second system restored.' }),
      ).toBeVisible()
    await expect(
      control.getByRole('button', { name: 'Reset stage' }),
    ).toBeDisabled()
    await control.reload({ waitUntil: 'domcontentloaded' })
    await expect(
      control.getByRole('heading', { name: 'Second system restored.' }),
    ).toBeVisible()
    for (const page of [equipment, control]) {
      await page.setViewportSize({ width: 375, height: 812 })
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= window.innerWidth,
        ),
      ).toBe(true)
    }
    expect(errors).toEqual([])
  } finally {
    await Promise.all([equipmentContext.close(), controlContext.close()])
  }
})
