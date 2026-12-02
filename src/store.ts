import { createContext, useContext, type Dispatch } from 'react'
import type { Action } from './domain/reducer'
import type { State } from './domain/types'

export interface Store {
  state: State
  dispatch: Dispatch<Action>
  /** Show a short confirmation message at the top right */
  toast: (text: string) => void
  /** Navigate to a patient's record */
  openPatient: (patientId: string) => void
}

export const StoreContext = createContext<Store | null>(null)

export function useStore(): Store {
  const s = useContext(StoreContext)
  if (!s) throw new Error('useStore must be used inside StoreContext')
  return s
}
