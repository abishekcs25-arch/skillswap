import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'

/** The admin console and question generator are for admins only. */
export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login?next=/admin')
  const { data: profile } = await supabase.from('profiles').select('role').eq('id', user.id).maybeSingle()
  if (profile?.role !== 'admin') redirect('/dashboard?notice=admin-only')
  return children
}
