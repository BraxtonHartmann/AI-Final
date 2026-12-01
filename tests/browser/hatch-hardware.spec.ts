import { repairHatch } from './hatchProcedure'
import { expect, test } from '@playwright/test'

test('hatch hardware follows confirmed interlocks and opening respects reduced motion', async ({ browser }) => {
  const contexts = [await browser.newContext(), await browser.newContext()]
  try {
    const [equipment, control] = await Promise.all(contexts.map(context => context.newPage()))
    for (const page of [equipment, control]) await page.goto('/', { waitUntil: 'domcontentloaded' })
    await equipment.getByRole('button', { name: 'Create a room' }).click()
    await control.getByLabel('Room code').fill(await equipment.locator('.room-code').innerText())
    await control.getByRole('button', { name: 'Join room' }).click()
    await equipment.getByRole('button', { name: 'Equipment operator' }).click()
    await control.getByRole('button', { name: 'Control room analyst' }).click()
    await equipment.getByLabel('Testing tools · skip to puzzle').selectOption('hatch')
    await equipment.getByRole('button', { name: 'Skip to puzzle', exact: true }).click()
    await expect(control.getByLabel('Release code', { exact: true })).toHaveCount(0)
    await repairHatch(equipment, control)
    await expect(control.locator('.arming-lamp.is-armed')).toHaveCount(0)
    const release = control.getByRole('button', { name: 'Release hatch', exact: true })
    await expect(release).toBeDisabled()
    for (const digit of '4826') await control.getByRole('button', { name: digit, exact: true }).click()
    await expect(control.getByLabel('Release code', { exact: true })).toHaveValue('4826')
    await control.getByRole('button', { name: 'Authorize release' }).click()
    await equipment.getByRole('button', { name: 'Arm Equipment side', exact: true }).click()
    await expect(control.locator('.arming-lamp.is-armed')).toHaveCount(1)
    await expect(release).toBeDisabled()
    await control.getByRole('button', { name: 'Arm Control side', exact: true }).click()
    await expect(control.locator('.arming-lamp.is-armed')).toHaveCount(2)
    await equipment.emulateMedia({ reducedMotion: 'reduce' })
    await control.setViewportSize({ width: 375, height: 812 })
    expect(await control.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
    await release.click()
    await expect(control.getByRole('img', { name: 'Hatch unlocked and opening' })).toBeVisible()
    await expect(control.locator('.station-map')).toHaveCount(0)
    await expect(control.locator('.hatch-door')).toHaveCSS('animation-name', 'hatch-slide-open')
    await expect(equipment.getByRole('heading', { name: 'You escaped.' })).toBeVisible()
    await expect(control.getByRole('heading', { name: 'You escaped.' })).toHaveCount(0)
    await expect(control.getByRole('heading', { name: 'You escaped.' })).toBeVisible()
    await expect(control.getByLabel('Completion time', { exact: true })).toHaveText(await equipment.getByLabel('Completion time', { exact: true }).innerText())
  } finally {
    await Promise.all(contexts.map(context => context.close()))
  }
})
