import { expect } from '@playwright/test'
import type { Page } from '@playwright/test'
import { valves } from '../../shared/protocol.ts'

const names = ['Closed', 'Half', 'Full']

export async function balancePressure(control: Page, equipment: Page) {
  await expect(equipment.getByRole('meter')).toHaveCount(3)
  const readings: number[] = []
  const ranges: number[][] = []
  for (let chamber = 0; chamber < 3; chamber++) {
    const gauge = equipment.getByLabel(
      `Chamber ${String.fromCharCode(65 + chamber)}`,
      { exact: true },
    )
    readings.push(Number(await gauge.getAttribute('value')))
    ranges.push([
      Number(await gauge.getAttribute('low')),
      Number(await gauge.getAttribute('high')),
    ])
  }
  const positions: number[] = []
  const effects: number[][] = []
  for (const valve of valves) {
    const group = control.getByRole('group', {
      name: `${valve.label} valve`,
      exact: true,
    })
    positions.push(
      names.indexOf(
        await group.getByRole('button', { pressed: true }).innerText(),
      ),
    )
    effects.push(
      (
        await equipment
          .getByRole('row', { name: `${valve.label} pipe`, exact: true })
          .getByRole('cell')
          .allTextContents()
      ).map(Number),
    )
  }
  let solution: number[] | undefined
  let bestCost = Infinity
  for (let code = 0; code < 729; code++) {
    let remaining = code
    const candidate = valves.map(() => {
      const position = remaining % 3
      remaining = Math.floor(remaining / 3)
      return position
    })
    const predicted = readings.map(
      (reading, chamber) =>
        reading +
        candidate.reduce(
          (sum, position, index) =>
            sum + (position - positions[index]) * effects[index][chamber],
          0,
        ),
    )
    const cost = candidate.reduce(
      (sum, position, index) => sum + Math.abs(position - positions[index]),
      0,
    )
    if (
      predicted.every(
        (reading, chamber) =>
          reading >= ranges[chamber][0] && reading <= ranges[chamber][1],
      ) &&
      cost < bestCost
    ) {
      solution = candidate
      bestCost = cost
    }
  }
  expect(
    solution,
    'A solution can be derived from the reader gauges and pipe diagram',
  ).toBeDefined()
  for (const [index, valve] of valves.entries()) {
    if (solution![index] !== positions[index])
      await control
        .getByRole('group', { name: `${valve.label} valve`, exact: true })
        .getByRole('button', { name: names[solution![index]], exact: true })
        .click()
  }
  await expect
    .poll(async () => {
      const values = await equipment
        .getByRole('meter')
        .evaluateAll((elements) =>
          elements.map((element) =>
            Number((element as HTMLMeterElement).value),
          ),
        )
      return values.every(
        (value, index) =>
          value >= ranges[index][0] && value <= ranges[index][1],
      )
    })
    .toBe(true)
}

export async function drainAirlock(control: Page, equipment: Page) {
  for (let stage = 0; stage < 2; stage++) {
    await expect(equipment.locator('.pressure-stage-label')).toContainText(
      `Stage ${stage + 1} of 2`,
    )
    await balancePressure(control, equipment)
    await control.getByRole('button', { name: 'Run pump', exact: true }).click()
  }
  await expect(
    control.getByRole('heading', { name: 'Second system restored.' }),
  ).toBeVisible()
}
