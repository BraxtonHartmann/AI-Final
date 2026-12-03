import { expect, test } from '@playwright/test'
import { visitConsoles, walkToCell } from './navigationProcedure'
import { readPowerProcedure } from './powerProcedure'

test('separate station wings support remote guidance, movement, refresh, and console return', async ({
  browser,
}) => {
  test.setTimeout(60_000)
  const first = await browser.newContext()
  const second = await browser.newContext()
  try {
    const equipment = await first.newPage(),
      control = await second.newPage()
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
    await equipment.getByRole('button', { name: 'Ready up' }).click()
    await control.getByRole('button', { name: 'Ready up' }).click()
    await equipment.getByRole('button', { name: 'Enter station' }).click()
    await expect(
      equipment.getByRole('heading', {
        name: 'Breaker panel',
        exact: true,
      }),
    ).toBeVisible()
    await expect(
      control.getByRole('heading', {
        name: 'Breaker reset instructions',
        exact: true,
      }),
    ).toBeVisible()
    await expect(
      equipment.getByRole('heading', {
        name: 'Restore the power.',
        exact: true,
      }),
    ).toHaveCount(0)
    await expect(
      equipment.getByRole('button', { name: /^Open /, exact: true }),
    ).toBeDisabled()
    await equipment
      .getByLabel('Station map movement', { exact: true })
      .press('Enter')
    await expect(
      equipment.getByRole('heading', {
        name: 'Restore the power.',
        exact: true,
      }),
    ).toHaveCount(0)
    await equipment.locator('.map-direction-pad').evaluate((pad) => {
      pad.setAttribute('data-disable-flips', '0')
      new MutationObserver((records) => {
        pad.setAttribute(
          'data-disable-flips',
          String(
            Number(pad.getAttribute('data-disable-flips')) + records.length,
          ),
        )
      }).observe(pad, {
        attributes: true,
        subtree: true,
        attributeFilter: ['disabled'],
      })
    })
    await equipment
      .getByLabel('Station map movement', { exact: true })
      .press('d')
    await expect(equipment.getByTestId('map-position')).toHaveText('H1')
    await expect(equipment.locator('.map-direction-pad')).toHaveAttribute(
      'data-disable-flips',
      '0',
    )
    await equipment.reload({ waitUntil: 'domcontentloaded' })
    await expect(equipment.getByTestId('map-position')).toHaveText('H1')
    await equipment
      .getByRole('button', { name: 'Move up', exact: true })
      .click()
    // A rejected move has no state update; allow the local acknowledgment to settle.
    await equipment.waitForTimeout(250)
    await expect(equipment.getByRole('alert')).toHaveCount(0)
    await expect(equipment.getByText('A maze wall blocks that route.', { exact: true })).toHaveCount(0)
    await expect(equipment.getByTestId('map-position')).toHaveText('H1')
    await walkToCell(equipment, 19)
    await equipment.getByRole('button', { name: 'Move left', exact: true }).click()
    await equipment.waitForTimeout(250)
    await expect(equipment.getByTestId('map-position')).toHaveText('J2')
    await expect(equipment.getByRole('alert')).toHaveCount(0)
    await expect(equipment.getByText(/Blue gate closed/)).toHaveCount(0)
    await walkToCell(control, 2)
    await expect(equipment.getByTestId('gate-blue')).toHaveAttribute(
      'data-open',
      'true',
    )
    await walkToCell(control, 12)
    await expect(equipment.getByTestId('gate-blue')).toHaveAttribute(
      'data-open',
      'false',
    )
    await visitConsoles(equipment, control)
    await equipment
      .getByRole('button', { name: 'Back to station map', exact: true })
      .click()
    await expect(equipment.getByTestId('gate-blue')).toHaveAttribute(
      'data-open',
      'false',
    )
    await equipment
      .getByLabel('Station map movement', { exact: true })
      .press('Enter')
    await expect(
      equipment.getByRole('heading', {
        name: 'Restore the power.',
        exact: true,
      }),
    ).toBeVisible()
    const [symbol] = await readPowerProcedure(control)
    await equipment
      .getByRole('button', { name: `${symbol} switch`, exact: true })
      .click()
    await equipment
      .getByRole('button', { name: 'Back to station map', exact: true })
      .click()
    await expect(
      equipment.getByRole('heading', {
        name: 'Restore the power.',
        exact: true,
      }),
    ).toHaveCount(0)
    await equipment
      .getByLabel('Station map movement', { exact: true })
      .press('e')
    await expect(
      equipment.getByRole('button', { name: `${symbol} switch`, exact: true }),
    ).toHaveAttribute('aria-pressed', 'true')
    await equipment
      .getByRole('button', { name: 'Back to station map', exact: true })
      .click()
    await control
      .getByRole('button', { name: 'Back to station map', exact: true })
      .click()
    for (const page of [equipment, control]) {
      await page.setViewportSize({ width: 375, height: 812 })
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      ).toBe(true)
    }
  } finally {
    await Promise.all([first.close(), second.close()])
  }
})
