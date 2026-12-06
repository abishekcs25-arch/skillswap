import 'server-only'
import { createAdminClient } from '@/lib/supabase/admin'

/** Permanently delete an account and everything linked to it. */
export async function deleteAccount(id: string): Promise<{ error: string | null }> {
  const admin = createAdminClient()

  const { data: results } = await admin.from('assessment_results').select('id').eq('user_id', id)
  const resultIds = (results ?? []).map((row) => row.id as string)
  if (resultIds.length > 0) {
    for (const table of ['answers', 'assessment_answers']) {
      await admin.from(table).delete().in('result_id', resultIds)
    }
  }

  // Remove app data first in case some foreign keys do not cascade.
  const steps: [string, string][] = [
    ['messages', 'sender_id'], ['messages', 'recipient_id'], ['conversation_reads', 'user_id'],
    ['sessions', 'teacher_id'], ['sessions', 'learner_id'], ['reviews', 'reviewer_id'], ['reviews', 'reviewee_id'],
    ['exchange_requests', 'requester_id'], ['exchange_requests', 'recipient_id'],
    ['assessment_attempts', 'user_id'], ['verifications', 'user_id'], ['assessment_results', 'user_id'],
    ['user_skills', 'user_id'], ['profiles', 'id'],
  ]
  for (const [table, column] of steps) {
    const { error } = await admin.from(table).delete().eq(column, id)
    // 42P01 / PGRST205 = table missing (e.g. migration not run yet); nothing to delete there.
    if (error && error.code !== '42P01' && error.code !== 'PGRST205') return { error: `${table}: ${error.message}` }
  }

  const { error } = await admin.auth.admin.deleteUser(id)
  return { error: error?.message ?? null }
}
