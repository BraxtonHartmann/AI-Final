import { expect, type Page } from '@playwright/test'
import type { NavigationView } from '../../shared/protocol'
import { routeToConsole, stationHandoffs } from '../helpers/navigation'
export async function walkToCell(
  page: Page,
  cell: number,
  finishesEscape = false,
) {
  const map = page.getByLabel('Station map movement', { exact: true })
  await expect(map).toBeVisible()
  const nav = JSON.parse(
    (await map.getAttribute('data-navigation'))!,
  ) as NavigationView
  let { x, y } = nav.position
  for (const direction of routeToConsole(nav, {
    x: cell % 10,
    y: Math.floor(cell / 10),
  })) {
    await page
      .getByRole('button', { name: `Move ${direction}`, exact: true })
      .click()
    x += direction === 'right' ? 1 : direction === 'left' ? -1 : 0
    y += direction === 'down' ? 1 : direction === 'up' ? -1 : 0
    if (finishesEscape && x === 7 && y === 9)
      await expect(
        page.getByRole('heading', { name: 'You escaped.' }),
      ).toBeVisible()
    else {
      await expect(page.getByTestId('map-position')).toHaveText(
        String.fromCharCode(65 + x) + (y + 1),
      )
    }
  }
}
export async function visitConsoles(equipment: Page, control: Page) {
  // The previous panel must close before reading the new objective and gate states.
  await expect(
    equipment.getByLabel('Station map movement', { exact: true }),
  ).toBeVisible()
  await expect(
    control.getByLabel('Station map movement', { exact: true }),
  ).toBeVisible()
  const nav = JSON.parse(
    (await equipment
      .getByLabel('Station map movement', { exact: true })
      .getAttribute('data-navigation'))!,
  ) as NavigationView
  const pages = { equipment, control }
  for (const [role, cell] of stationHandoffs[nav.sector]) {
    // Wait for both views to acknowledge each plate release/press before the next route.
    await expect
      .poll(
        async () =>
          JSON.parse(
            (await pages[role]
              .getByLabel('Station map movement', { exact: true })
              .getAttribute('data-navigation'))!,
          ).sector,
      )
      .toBe(nav.sector)
    await walkToCell(pages[role], cell)
    await expect
      .poll(async () => {
        const other = pages[role === 'equipment' ? 'control' : 'equipment']
        const snapshot = JSON.parse(
          (await other
            .getByLabel('Station map movement', { exact: true })
            .getAttribute('data-navigation'))!,
        ) as NavigationView
        return snapshot.gates
          .filter((g) => g.open)
          .map((g) => g.id)
          .sort()
          .join(',')
      })
      .toBe(
        (() => {
          const pairs = [
            ['blue', 'red'],
            ['green', 'gold'],
            ['purple', 'cyan'],
            ['pink', 'orange'],
          ][nav.sector]
          const ownHandoffs = stationHandoffs[nav.sector]
          const index = ownHandoffs.findIndex(
            ([r, c]) => r === role && c === cell,
          )
          return index < 2 ? pairs[index] : ''
        })(),
      )
  }
  for (const page of [equipment, control]) {
    await page.getByRole('button', { name: /^Open / }).click()
    await expect(
      page.getByRole('button', { name: 'Back to station map', exact: true }),
    ).toBeVisible()
  }
}
export async function reachExits(equipment: Page, control: Page) {
  await expect(
    equipment.getByRole('heading', { name: 'Reach the exit at H10' }),
  ).toBeVisible()
  await walkToCell(equipment, 97)
  await expect(
    equipment.getByRole('heading', { name: 'You escaped.' }),
  ).toHaveCount(0)
  await walkToCell(control, 97, true)
  await expect(
    equipment.getByRole('heading', { name: 'You escaped.' }),
  ).toBeVisible()
  await expect(
    control.getByRole('heading', { name: 'You escaped.' }),
  ).toBeVisible()
}
