import { visitConsoles } from './navigationProcedure'
import { contactRescue } from './transmitterProcedure'
import { drainAirlock } from './pressureProcedure'
import { solvePower } from './powerProcedure'
import { expect, test } from '@playwright/test'

test('crew reaches rescue through private chart guidance and recovers radio settings', async ({
  browser,
}) => {
  test.setTimeout(150_000)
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
    await visitConsoles(equipment, control)
    await solvePower(equipment, control)
    await control.getByRole('button', { name: 'Continue to airlock' }).click()
    await visitConsoles(equipment, control)
    await drainAirlock(control, equipment)
    await equipment
      .getByRole('button', { name: 'Continue to transmitter' })
      .click()
    await visitConsoles(equipment, control)
    await expect(
      equipment.getByRole('heading', { name: 'Transmitter panel' }),
    ).toBeVisible()
    await expect(
      control.getByRole('heading', { name: 'Transmitter decoding instructions' }),
    ).toBeVisible()
    await expect(
      equipment.getByRole('heading', { name: 'Transmitter decoding instructions' }),
    ).toHaveCount(0)
    await expect(control.getByRole('slider')).toHaveCount(0)
    await equipment
      .getByRole('button', { name: 'Locate relay', exact: true })
      .click()
    await expect(equipment.getByRole('alert')).toContainText(
      'No acknowledgment',
    )
    await contactRescue(equipment, control, 0, async (stage) => {
      await expect(equipment.locator('.power-indicator')).toHaveText(
        `Stage ${stage + 1} of 3`,
      )
      const message = await equipment.locator('.packet-symbols').innerText()
      await equipment.getByLabel('Signal code', { exact: true }).fill('9999')
      await equipment
        .getByRole('button', { name: 'Apply settings', exact: true })
        .click()
      await equipment
        .getByRole('button', {
          name:
            stage === 1 ? 'Send decoded challenge' : 'Transmit distress packet',
          exact: true,
        })
        .click()
      await expect(equipment.getByRole('alert')).toContainText(
        'No acknowledgment',
      )
      await equipment
        .getByRole('button', { name: 'Reset stage', exact: true })
        .click()
      await expect(
        equipment.getByLabel('Signal code', { exact: true }),
      ).toHaveValue('')
      await equipment.reload({ waitUntil: 'domcontentloaded' })
      await control.reload({ waitUntil: 'domcontentloaded' })
      await expect(equipment.locator('.power-indicator')).toHaveText(
        `Stage ${stage + 1} of 3`,
      )
      await expect(equipment.locator('.packet-symbols')).toHaveText(message)
      await expect(
        control.getByRole('heading', { name: 'Packet decoding rules' }),
      ).toBeVisible()
    })
    await expect(
      equipment.getByRole('button', { name: 'Reset stage', exact: true }),
    ).toBeDisabled()
    await control.reload({ waitUntil: 'domcontentloaded' })
    await expect(
      control.getByRole('heading', { name: 'Third system restored.' }),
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

test('radio dials support dragging, fine steps, saved settings, and mobile decoding', async ({
  browser,
}) => {
  const first = await browser.newContext()
  const second = await browser.newContext()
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
    await equipment
      .getByLabel('Testing tools · skip to puzzle')
      .selectOption('transmitter')
    await equipment
      .getByRole('button', { name: 'Skip to puzzle', exact: true })
      .click()
    const coarse = equipment.getByRole('slider', {
      name: 'Coarse dial',
      exact: true,
    })
    await coarse.scrollIntoViewIfNeeded()
    const box = (await coarse.boundingBox())!
    await equipment.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
    await equipment.mouse.down()
    await equipment.mouse.move(
      box.x + box.width / 2,
      box.y + box.height / 2 - 40,
      { steps: 5 },
    )
    await equipment.mouse.up()
    await expect(equipment.getByLabel('Frequency', { exact: true })).toHaveText(
      '4.50 MHz',
    )
    await equipment
      .getByRole('slider', { name: 'Fine dial', exact: true })
      .press('ArrowRight')
    await expect(equipment.getByLabel('Frequency', { exact: true })).toHaveText(
      '4.51 MHz',
    )
    await equipment
      .getByRole('button', { name: 'Decrease Fine dial', exact: true })
      .click()
    await equipment
      .getByRole('button', { name: 'Apply settings', exact: true })
      .click()
    await expect(equipment.getByLabel('Applied radio settings')).toContainText(
      '4.50 MHz',
    )
    await equipment.reload({ waitUntil: 'domcontentloaded' })
    await expect(equipment.getByLabel('Frequency', { exact: true })).toHaveText(
      '4.50 MHz',
    )
    await contactRescue(equipment, control, 0, async (stage) => {
      if (stage !== 2) return
      for (const page of [equipment, control]) {
        await page.setViewportSize({ width: 375, height: 812 })
        expect(
          await page.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth,
          ),
        ).toBe(true)
      }
    })
  } finally {
    await Promise.all([first.close(), second.close()])
  }
})
