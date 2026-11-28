
export function getInitials(name: string): string {
  return name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join('')
}

export function getFirstName(name: string): string {
  return name.split(' ')[0] ?? name
}

export function formatClock(date: Date): string {
  return new Intl.DateTimeFormat('en-IN', {
    hour: 'numeric',
    minute: '2-digit',
  }).format(date)
}

export function formatShortDate(date: Date): string {
  return new Intl.DateTimeFormat('en-IN', {
    day: 'numeric',
    month: 'short',
  }).format(date)
}

export function formatDayLabel(date: Date, now: Date): string {
  const day = new Date(date.getFullYear(), date.getMonth(), date.getDate())
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate())

  const difference = Math.round(
    (day.getTime() - today.getTime()) / 86400000
  )

  if (difference === 0) return 'Today'
  if (difference === 1) return 'Tomorrow'
  if (difference === -1) return 'Yesterday'

  return new Intl.DateTimeFormat('en-IN', {
    weekday: 'long',
  }).format(date)
}

export function formatWhen(date: Date, now: Date): string {
  const day = new Date(date.getFullYear(), date.getMonth(), date.getDate())
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate())

  const difference = Math.round(
    (day.getTime() - today.getTime()) / 86400000
  )

  let dayLabel: string

  if (difference === 0) {
    dayLabel = 'Today'
  } else if (difference === 1) {
    dayLabel = 'Tomorrow'
  } else {
    dayLabel = formatShortDate(date)
  }

  return `${dayLabel}, ${formatClock(date)}`
}

export function formatStamp(date: Date, now: Date): string {
  const sameDay =
    date.getFullYear() === now.getFullYear() &&
    date.getMonth() === now.getMonth() &&
    date.getDate() === now.getDate()

  if (sameDay) return formatClock(date)

  return formatShortDate(date)
}
