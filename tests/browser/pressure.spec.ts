import { visitConsoles } from './navigationProcedure'
import { balancePressure } from './pressureProcedure'
import { solvePower } from './powerProcedure'
import { expect, test } from '@playwright/test'

test('crew swaps controls, balances pressure, and drains the airlock with recovery', async ({
  browser,
}) => {
  test.setTimeout(120_000)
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
    await expect(
      control.getByRole('heading', { name: 'Pressure valve panel' }),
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
    await expect(equipment.locator('.pressure-dial')).toHaveCount(3)
    await expect(
      equipment.locator('.pressure-gauge[data-safe="true"]'),
    ).toHaveCount(3)
    await expect(control.locator('.pressure-stage-label')).toContainText(
      'Stage 1 of 2',
    )
    const gaugeGeometry = await equipment
      .locator('.pressure-gauge')
      .evaluateAll((cards) =>
        cards.map((card) => {
          const meter = card.querySelector('meter')!,
            needle = card.querySelector<SVGGElement>('.gauge-needle')!,
            green = card.querySelector('[data-zone="green"]')!
          return {
            value: meter.value,
            low: meter.low,
            high: meter.high,
            needle: Number(needle.dataset.reading),
            rotation: parseFloat(needle.style.transform.slice(7)),
            greenLow: Number(green.getAttribute('data-low')),
            greenHigh: Number(green.getAttribute('data-high')),
          }
        }),
      )
    for (const gauge of gaugeGeometry) {
      expect(gauge.needle).toBe(gauge.value)
      expect(gauge.rotation).toBeCloseTo(135 + gauge.value * 2.7)
      expect(gauge.greenLow).toBe(gauge.low)
      expect(gauge.greenHigh).toBe(gauge.high)
    }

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

test('valve wheels and gauge needles animate between settings and respect reduced motion', async ({
  browser,
}) => {
  const first = await browser.newContext(),
    second = await browser.newContext()
  try {
    const equipment = await first.newPage(),
      control = await second.newPage()
    for (const page of [equipment, control]) {
      await page.emulateMedia({ reducedMotion: 'no-preference' })
      await page.goto('/', { waitUntil: 'domcontentloaded' })
    }
    await equipment.getByRole('button', { name: 'Create a room' }).click()
    await control
      .getByLabel('Room code')
      .fill(await equipment.locator('.room-code').innerText())
    await control.getByRole('button', { name: 'Join room' }).click()
    await equipment.getByRole('button', { name: 'Equipment operator' }).click()
    await control.getByRole('button', { name: 'Control room analyst' }).click()
    await equipment
      .getByLabel('Testing tools · skip to puzzle')
      .selectOption('pressure')
    await equipment
      .getByRole('button', { name: 'Skip to puzzle', exact: true })
      .click()
    const valve = control.getByRole('group', {
      name: 'Triangle valve',
      exact: true,
    })
    const current = await valve
      .getByRole('button', { pressed: true })
      .innerText()
    // Capture the transition as soon as React changes the target, before it can finish.
    for (const [page, selector] of [
      [control, '.position-valve:first-child .valve-wheel'],
      [equipment, '.gauge-needle'],
    ] as const)
      await page
        .locator(selector)
        .first()
        .evaluate((element) => {
          element.setAttribute('data-motion', 'waiting')
          const observer = new MutationObserver(() =>
            requestAnimationFrame(() => {
              const animation = element
                .getAnimations()
                .find(
                  (a) =>
                    (a as CSSTransition).transitionProperty === 'transform',
                )
              if (!animation) {
                element.setAttribute('data-motion', 'missing')
                return
              }
              const duration = Number(animation.effect!.getTiming().duration)
              animation.pause()
              animation.currentTime = 0
              const start = getComputedStyle(element).transform
              animation.currentTime = duration / 2
              const middle = getComputedStyle(element).transform
              animation.currentTime = duration
              const end = getComputedStyle(element).transform
              observer.disconnect()
              animation.finish()
              element.setAttribute(
                'data-motion',
                start !== middle && middle !== end ? 'interpolated' : 'jumped',
              )
            }),
          )
          observer.observe(element, {
            attributes: true,
            attributeFilter: ['class', 'style'],
          })
        })
    await valve
      .getByRole('button', {
        name: current === 'Full' ? 'Closed' : 'Full',
        exact: true,
      })
      .click()
    await expect(valve.locator('.valve-wheel')).toHaveAttribute(
      'data-motion',
      'interpolated',
    )
    await expect(equipment.locator('.gauge-needle').first()).toHaveAttribute(
      'data-motion',
      'interpolated',
    )
    for (const page of [equipment, control])
      await page.emulateMedia({ reducedMotion: 'reduce' })
    for (const element of [
      valve.locator('.valve-wheel'),
      equipment.locator('.gauge-needle').first(),
    ])
      await expect
        .poll(() =>
          element.evaluate((e) => getComputedStyle(e).transitionDuration),
        )
        .toBe('0s')
  } finally {
    await Promise.all([first.close(), second.close()])
  }
})
