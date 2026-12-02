import { expect, test } from '@playwright/test'

test('guided walkthrough covers the whole story', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Walk me through' }).click()
  const guide = page.getByRole('region', { name: 'Guided walkthrough' })
  const main = page.locator('main')
  const next = guide.getByRole('button', { name: 'Next' })
  await expect(guide.getByText('Step 1 of')).toBeVisible()

  const checks: Record<number, () => Promise<void>> = {
    2: async () => { await expect(main.getByText('Sunita Patil').first()).toBeVisible() },
    4: async () => { await expect(main.getByText('Sunita Patil').first()).toBeVisible() },
    5: async () => {
      await expect(main.getByText('Not captured. Add it, or mark N/A.').first()).toBeVisible()
    },
    8: async () => { await expect(main.getByText('Sunita Patil').first()).toBeVisible() },
    11: async () => {
      await expect(main.getByText(/Paid/).first()).toBeVisible()
    },
  }
  const total = await guide.getByRole('button', { name: /^Go to step/ }).count()
  for (let n = 1; n <= total; n++) {
    await expect(guide.getByText(`Step ${n} of ${total}`)).toBeVisible()
    await checks[n]?.()
    if (n < total) await next.click()
  }
  await guide.getByRole('button', { name: 'Finish' }).click()
  await expect(page.getByRole('region', { name: 'Guided walkthrough' })).toHaveCount(0)
})

test('registers a new patient through the wizard and books', async ({ page, isMobile }) => {
  test.skip(!!isMobile, 'Wizard modal is exercised on desktop only')
  await page.goto('/')
  await page.getByRole('navigation', { name: 'Main' }).getByRole('button', { name: /^Patients/ }).click()
  await page.getByRole('button', { name: 'New patient' }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel('Patient name').fill('Meera Kulkarni')
  await dialog.getByLabel('WhatsApp mobile').fill('9000000001')
  await dialog.getByRole('radio', { name: /मराठी|Marathi/ }).check()
  await dialog.getByRole('button', { name: 'Continue' }).click()
  await dialog.getByRole('button', { name: /Simulate: patient submits/ }).click()
  await dialog.getByLabel('I have read every answer').check()
  await dialog.getByRole('button', { name: 'Merge into record' }).click()
  await dialog.locator('.nps-slot').first().click()
  await dialog.getByRole('button', { name: 'Book', exact: true }).click()
  await expect(dialog.getByText(/Booked .* for Meera Kulkarni/)).toBeVisible()
})

test('the demo footer stays on screen with working links', async ({ page }) => {
  await page.goto('/')
  const footer = page.locator('footer.demo-footer')
  await expect(footer).toBeInViewport()
  await expect(footer).toContainText('Demo with invented data. Built by Kaamchor.')
  await expect(footer.getByRole('link', { name: 'Kaamchor' })).toHaveAttribute('href', /utm_campaign=dental-clinic-dashboard-demo/)
  await expect(footer.getByRole('link', { name: 'More demos' })).toHaveAttribute('href', 'https://github.com/Kaamchor-Solutions/demos')
})
