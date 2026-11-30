'use client'

import { createContext, useContext, type ReactNode } from 'react'
import { SWRConfig } from 'swr'

type CareSession = {
  userId: string
  displayName: string
  email: string
}

const CareContext = createContext<CareSession | null>(null)

export function CareDataProvider({
  children,
  value,
}: {
  children: ReactNode
  value: CareSession
}) {
  return (
    <CareContext.Provider value={value}>
      <SWRConfig value={{ revalidateOnFocus: true, shouldRetryOnError: false, dedupingInterval: 6000 }}>
        {children}
      </SWRConfig>
    </CareContext.Provider>
  )
}

export function useCareSession() {
  const session = useContext(CareContext)
  if (!session) throw new Error('useCareSession must be used inside CareDataProvider')
  return session
}
