
'use client'

import { useEffect, useState } from 'react'

export function useNow() {
  const [now, setNow] = useState(() => new Date())

  useEffect(() => {
    const updateTime = () => setNow(new Date())

    const interval = setInterval(updateTime, 60_000)

    return () => clearInterval(interval)
  }, [])

  return now
}
