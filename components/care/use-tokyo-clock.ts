'use client'

import { useEffect, useState } from 'react'
import { dateKey } from '@/lib/care/dates'

export function useTokyoClock() {
  const [now, setNow] = useState(() => new Date())

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined

    const tick = () => {
      if (timer) clearTimeout(timer)
      const instant = new Date()
      setNow(instant)
      timer = setTimeout(tick, 60_000 - (instant.getTime() % 60_000) + 25)
    }

    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') tick()
    }

    tick()
    document.addEventListener('visibilitychange', onVisibilityChange)

    return () => {
      if (timer) clearTimeout(timer)
      document.removeEventListener('visibilitychange', onVisibilityChange)
    }
  }, [])

  return { now, today: dateKey(now) }
}
