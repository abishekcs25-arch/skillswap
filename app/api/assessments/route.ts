
import { NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url)

    const skillId = searchParams.get('skillId')
    const level = searchParams.get('level')
    const mode = searchParams.get('mode') || 'mcq'

    if (!skillId || !level) {
      return NextResponse.json(
        { error: 'Skill and level are required.' },
        { status: 400 }
      )
    }

    const supabase = createAdminClient()

    // Find a published assessment
    const { data: assessment, error: assessmentError } = await supabase
      .from('assessments')
      .select(
        'id, skill_id, title, level, mode, duration_minutes, pass_mark'
      )
      .eq('skill_id', skillId)
      .eq('level', level)
      .eq('mode', mode)
      .eq('status', 'published')
      .maybeSingle()

    if (assessmentError) {
      console.error('Assessment retrieval error:', assessmentError)
      return NextResponse.json(
        { error: 'Unable to retrieve assessment.' },
        { status: 500 }
      )
    }

    if (!assessment) {
      return NextResponse.json(
        { error: 'No published assessment found for this selection.' },
        { status: 404 }
      )
    }

    // Retrieve approved questions without exposing answer keys
    const { data: questions, error: questionsError } = await supabase
      .from('questions')
      .select('id, topic, prompt, options')
      .eq('assessment_id', assessment.id)
      .eq('status', 'approved')

    if (questionsError) {
      console.error('Question retrieval error:', questionsError)
      return NextResponse.json(
        { error: 'Unable to retrieve questions.' },
        { status: 500 }
      )
    }

    return NextResponse.json({
      assessment,
      questions: questions ?? [],
    })
  } catch (error) {
    console.error('Assessment API error:', error)

    return NextResponse.json(
      { error: 'An unexpected error occurred.' },
      { status: 500 }
    )
  }
}
