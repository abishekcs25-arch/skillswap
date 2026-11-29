import type { Metadata } from 'next'
import { MatchingPage } from '@/components/matching/matching-page'

export const metadata: Metadata = { title: 'Matches' }

export default function Page() {
  return <MatchingPage />
}
