
import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'

const isUUID = (value: unknown): value is string =>
  typeof value === 'string' &&
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value)

export async function GET(request: Request) {
  try {
    const supabase = await createClient()

    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser()

    if (authError || !user) {
      return NextResponse.json(
        { error: 'Please sign in to access assessments.' },
        { status: 401 }
      )
    }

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

    const { data: assessment, error: assessmentError } = await supabase
      .from('assessments')
      .select('id, skill_id, title, level, mode, duration_minutes, pass_mark')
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

    if (!questions || questions.length === 0) {
      return NextResponse.json(
        { error: 'This assessment has no approved questions yet.' },
        { status: 404 }
      )
    }

    return NextResponse.json({ assessment, questions })
  } catch (error) {
    console.error('Assessment API error:', error)
    return NextResponse.json(
      { error: 'An unexpected error occurred.' },
      { status: 500 }
    )
  }
}

export async function POST(request: Request) {
  try {
    // Authenticate the user before using the admin client.
    const supabase = await createClient()

    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser()

    if (authError || !user) {
      return NextResponse.json(
        { error: 'Please sign in before submitting an assessment.' },
        { status: 401 }
      )
    }

    const body = await request.json()

    if (
      !body ||
      typeof body !== 'object' ||
      !isUUID(body.assessmentId) ||
      typeof body.startedAt !== 'string' ||
      !Array.isArray(body.answers) ||
      body.answers.length === 0
    ) {
      return NextResponse.json(
        { error: 'Invalid assessment submission.' },
        { status: 400 }
      )
    }

    const startedAtDate = new Date(body.startedAt)

    if (
      Number.isNaN(startedAtDate.getTime()) ||
      startedAtDate.getTime() > Date.now()
    ) {
      return NextResponse.json(
        { error: 'Invalid assessment start time.' },
        { status: 400 }
      )
    }

    const submittedAnswers: {
      questionId: string
      selectedOption: number
    }[] = body.answers

    const seenQuestionIds = new Set<string>()

    for (const answer of submittedAnswers) {
      if (
        !answer ||
        !isUUID(answer.questionId) ||
        !Number.isInteger(answer.selectedOption) ||
        answer.selectedOption < -1 ||
        answer.selectedOption > 3 ||
        seenQuestionIds.has(answer.questionId)
      ) {
        return NextResponse.json(
          { error: 'One or more submitted answers are invalid.' },
          { status: 400 }
        )
      }

      seenQuestionIds.add(answer.questionId)
    }

    // The service-role client is used only on the server.
    const admin = createAdminClient()

    const { data: assessment, error: assessmentError } = await admin
      .from('assessments')
      .select('id, skill_id, title, level, mode, pass_mark, status')
      .eq('id', body.assessmentId)
      .eq('status', 'published')
      .maybeSingle()

    if (assessmentError) {
      console.error('Assessment lookup error:', assessmentError)
      return NextResponse.json(
        { error: 'Unable to verify this assessment.' },
        { status: 500 }
      )
    }

    if (!assessment || assessment.mode !== 'mcq') {
      return NextResponse.json(
        { error: 'This MCQ assessment is unavailable.' },
        { status: 404 }
      )
    }

    const { data: questions, error: questionsError } = await admin
      .from('questions')
      .select('id, topic, prompt, options, explanation')
      .eq('assessment_id', assessment.id)
      .eq('status', 'approved')

    if (questionsError || !questions || questions.length === 0) {
      console.error('Question lookup error:', questionsError)
      return NextResponse.json(
        { error: 'Unable to retrieve assessment questions.' },
        { status: 500 }
      )
    }

    // Require an answer for every approved question, with no extras.
    const questionIds = new Set(questions.map((question) => question.id))

    if (
      submittedAnswers.length !== questions.length ||
      submittedAnswers.some((answer) => !questionIds.has(answer.questionId))
    ) {
      return NextResponse.json(
        { error: 'Please submit an answer for every assessment question.' },
        { status: 400 }
      )
    }

    const { data: answerKeys, error: keysError } = await admin
      .from('answer_keys')
      .select('question_id, correct_option')
      .in('question_id', questions.map((question) => question.id))

    if (keysError || !answerKeys || answerKeys.length !== questions.length) {
      console.error('Answer key lookup error:', keysError)
      return NextResponse.json(
        { error: 'The assessment answer key is incomplete.' },
        { status: 500 }
      )
    }

    const answerKeyMap = new Map(
      answerKeys.map((key) => [key.question_id, key.correct_option])
    )

    const questionMap = new Map(
      questions.map((question) => [question.id, question])
    )

    // Grade every answer on the server.
    const gradedAnswers = submittedAnswers.map((answer) => {
      const question = questionMap.get(answer.questionId)!
      const correctOption = answerKeyMap.get(answer.questionId)!
      const options = question.options as string[]

      if (
      !Array.isArray(options) ||
      options.length !== 4 ||
      (answer.selectedOption !== -1 &&
       answer.selectedOption >= options.length) ||
      correctOption < 0 ||
      correctOption >= options.length
    ) {
        throw new Error(`Invalid options or answer key for ${answer.questionId}`)
      }

      return {
        questionId: answer.questionId,
        selectedOption: answer.selectedOption,
        isCorrect: answer.selectedOption === correctOption,
      }
    })

    const correctCount = gradedAnswers.filter(
      (answer) => answer.isCorrect
    ).length

    const totalCount = questions.length
    const score = Math.round((correctCount / totalCount) * 100)
    const passed = score >= assessment.pass_mark

    // Save the assessment result.
    const { data: result, error: resultError } = await admin
      .from('assessment_results')
      .insert({
        assessment_id: assessment.id,
        user_id: user.id,
        score,
        passed,
        started_at: startedAtDate.toISOString(),
        correct_count: correctCount,
        total_count: totalCount,
      })
      .select('id, score, passed, correct_count, total_count, completed_at')
      .single()

    if (resultError || !result) {
      console.error('Assessment result save error:', resultError)
      return NextResponse.json(
        { error: 'Unable to save your assessment result.' },
        { status: 500 }
      )
    }

    // Save the user's individual answers.
    const answerRows = gradedAnswers.map((answer) => ({
      result_id: result.id,
      question_id: answer.questionId,
      selected_option: answer.selectedOption,
      is_correct: answer.isCorrect,
    }))

    const { error: answersError } = await admin
      .from('answers')
      .insert(answerRows)

    if (answersError) {
      console.error('Assessment answers save error:', answersError)

      await admin
        .from('assessment_results')
        .delete()
        .eq('id', result.id)

      return NextResponse.json(
        { error: 'Unable to save your submitted answers.' },
        { status: 500 }
      )
    }

    // Issue or update a verification record only after passing.
    let badge = undefined

    if (passed) {
      const { data: verification, error: verificationError } = await admin
        .from('verifications')
        .upsert(
          {
            user_id: user.id,
            skill_id: assessment.skill_id,
            level: assessment.level,
            assessment_result_id: result.id,
            status: 'verified',
            verified_at: new Date().toISOString(),
          },
          { onConflict: 'user_id,skill_id,level' }
        )
        .select('id, skill_id, level, verified_at')
        .single()

      if (verificationError || !verification) {
        console.error('Verification creation error:', verificationError)

        await admin
          .from('assessment_results')
          .delete()
          .eq('id', result.id)

        return NextResponse.json(
          { error: 'Your result was saved, but verification could not be issued. Please contact support.' },
          { status: 500 }
        )
      }

      badge = {
        id: verification.id,
        skillId: verification.skill_id,
        level: verification.level,
        score,
        earnedAt: verification.verified_at
          ? verification.verified_at.slice(0, 10)
          : new Date().toISOString().slice(0, 10),
        badgeCode: `VER-${verification.skill_id.toUpperCase()}-${verification.level.slice(0, 3).toUpperCase()}-${score}`,
      }
    }

    // Correct answers and explanations are returned only after submission.
    const review = questions.map((question) => {
      const submitted = gradedAnswers.find(
        (answer) => answer.questionId === question.id
      )!

      return {
        id: question.id,
        topic: question.topic,
        prompt: question.prompt,
        options: question.options,
        correctOption: answerKeyMap.get(question.id),
        selectedOption: submitted.selectedOption,
        isCorrect: submitted.isCorrect,
        explanation: question.explanation,
      }
    })

    const topicResults = review.map((question) => ({
      topic: question.topic,
      passed: question.isCorrect,
    }))

    return NextResponse.json({
      result: {
        id: result.id,
        score,
        passed,
        correctCount,
        totalCount,
        passMark: assessment.pass_mark,
        completedAt: result.completed_at,
      },
      badge,
      topicResults,
      review,
    })
  } catch (error) {
    console.error('Assessment submission error:', error)
    return NextResponse.json(
      { error: 'An unexpected error occurred while submitting your assessment.' },
      { status: 500 }
    )
  }
}
