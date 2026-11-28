
import type { Metadata } from 'next'
import { Suspense } from 'react'
import { MessagesPage } from '@/components/messages/messages-page'

export const metadata: Metadata = { title: 'Messages' }

export default function Page() {
  return (
    <Suspense fallback={<div className="p-6">Loading messages...</div>}>
      <MessagesPage />
    </Suspense>
  )
}
