import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import App from './App'
import { GUIDE } from './domain/reducer'

const NAV = ['Today', 'Patients', 'Diary', 'Case files', 'Follow-ups', 'AI calls', 'Payments', 'Training']

type Q = ReturnType<typeof within>
const has = (q: Q, re: RegExp) => q.queryAllByText(re).length > 0
const STEP_CHECK: Record<number, (q: Q) => boolean> = {
  3: q => has(q, /1:20/) || has(q, /13:20/),
  4: q => has(q, /What the AI heard/i),
  6: q => has(q, /48/) || has(q, /7.day/i),
  7: q => has(q, /Sunita/),
  8: q => has(q, /Dr Mehta called back/),
  9: q => has(q, /1,500/),
}

describe('App smoke', () => {
  it('renders every screen with an h1', async () => {
    const user = userEvent.setup()
    render(<App />)
    const nav = screen.getByRole('navigation', { name: 'Main' })
    for (const label of NAV) {
      await user.click(within(nav).getByRole('button', { name: new RegExp(`^${label}`) }))
      expect(screen.getAllByRole('heading', { level: 1 }).length).toBeGreaterThan(0)
    }
  })

  it('opens a patient record and shows the warfarin alert', async () => {
    const user = userEvent.setup()
    render(<App />)
    await user.click(within(screen.getByRole('navigation', { name: 'Main' })).getByRole('button', { name: /^Patients/ }))
    await user.click(screen.getAllByText('Kavita Deshpande')[0])
    expect(screen.getAllByRole('heading', { level: 1 }).length).toBeGreaterThan(0)
    expect(screen.getAllByText(/warfarin/i).length).toBeGreaterThan(0)
  })

  it('patient view with no selection does not crash', async () => {
    const user = userEvent.setup()
    render(<App />)
    await user.click(within(screen.getByRole('navigation', { name: 'Main' })).getByRole('button', { name: /^Patients/ }))
    await user.click(screen.getAllByText('Kavita Deshpande')[0])
    await user.click(within(screen.getByRole('navigation', { name: 'Main' })).getByRole('button', { name: /^Today/ }))
    expect(screen.getAllByRole('heading', { level: 1 }).length).toBeGreaterThan(0)
  })

  it('walks through every guide step', async () => {
    const user = userEvent.setup()
    render(<App />)
    await user.click(screen.getByRole('button', { name: /Walk me through/ }))
    for (let i = 0; i < GUIDE.length; i++) {
      expect(screen.getByText(`Step ${i + 1} of ${GUIDE.length}`)).toBeInTheDocument()
      expect(screen.getAllByRole('heading', { level: 1 }).length).toBeGreaterThan(0)
      if (i > 0) expect(within(screen.getByRole('main')).getAllByText(/Sunita/).length, `step ${i + 1}`).toBeGreaterThan(0)
      const main = within(screen.getByRole('main'))
      const extra = STEP_CHECK[i]
      if (extra) expect(extra(main), `step ${i + 1} detail`).toBe(true)
      if (i < GUIDE.length - 1) await user.click(screen.getByRole('button', { name: 'Next' }))
    }
    await user.click(screen.getByRole('button', { name: 'Finish' }))
  }, 30000)
})
