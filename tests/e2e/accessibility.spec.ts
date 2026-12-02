import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'

const SCREENS = ['Today', 'Patients', 'Diary', 'Case files', 'Follow-ups', 'AI calls', 'Payments', 'Training']

async function openNav(page: Page, isMobile: boolean, label: string) {
  if (isMobile) await page.getByRole('button', { name: 'Open menu' }).click()
  await page.getByRole('navigation', { name: 'Main' }).getByRole('button', { name: new RegExp(`^${label}`) }).click()
}

async function expectNoSevere(page: Page) {
  const { violations } = await new AxeBuilder({ page }).analyze()
  const severe = violations.filter(v => v.impact === 'critical' || v.impact === 'serious')
  expect(severe.map(v => `${v.id}: ${v.nodes.slice(0, 3).map(n => n.target.join(' ')).join(' | ')}`)).toEqual([])
}

for (const label of SCREENS) {
  test(`no serious accessibility violations: ${label}`, async ({ page, isMobile }) => {
    await page.goto('/')
    await openNav(page, !!isMobile, label)
    await page.waitForTimeout(300)
    await expectNoSevere(page)
  })
}

test('no serious accessibility violations: patient record', async ({ page, isMobile }) => {
  await page.goto('/')
  await openNav(page, !!isMobile, 'Patients')
  await page.locator('main').getByText('Kavita Deshpande').first().click()
  await expect(page.locator('main').getByText('Kavita Deshpande').first()).toBeVisible()
  await page.waitForTimeout(300)
  await expectNoSevere(page)
})
