import { NextResponse } from 'next/server'
import { requireAdmin } from '@/lib/supabase/require-user'

interface GenerateRequestBody {
  skill?: unknown
  level?: unknown
  count?: unknown
  context?: unknown
}

export interface GeneratedDraftQuestion {
  topic: string
  prompt: string
  options: [string, string, string, string]
  correctAnswer: number
  explanation: string
}

const ALLOWED_SKILLS = new Set([
  'Java',
  'Python',
  'Data Structures',
  'Machine Learning',
  'DBMS',
  'C++',
])

const ALLOWED_LEVELS = new Set(['Beginner', 'Intermediate', 'Advanced'])

function buildHighBarQuestionBank(
  skill: string,
  level: string,
  context: string
): GeneratedDraftQuestion[] {
  const ctxHint = context ? ` (${context.slice(0, 80)})` : ''

  const templates: Record<string, GeneratedDraftQuestion[]> = {
    DBMS: [
      {
        topic: 'MVCC & Isolation Levels',
        prompt: `In a multi-version concurrency control (MVCC) database (${level})${ctxHint}, what happens when a long-running snapshot transaction reads rows while concurrent writers commit updates?`,
        options: [
          'Writers block until the snapshot reader commits',
          'The reader sees a consistent snapshot from its start timestamp without acquiring shared read locks',
          'Dirty uncommitted rows are exposed to avoid lock contention',
          'The snapshot transaction automatically aborts on every concurrent write',
        ],
        correctAnswer: 1,
        explanation:
          'MVCC preserves older row versions so readers can read a consistent snapshot without blocking writers or taking read locks.',
      },
      {
        topic: 'Indexing & Query Plans',
        prompt: `When does adding a covering index help a query most in ${skill} (${level})?`,
        options: [
          'When the index includes all columns needed by the predicate and projection (index-only scan)',
          'Whenever a table has fewer than 20 rows',
          'When every predicate uses `NOT LIKE "%pattern%"`',
          'When `SELECT *` is executed with frequent random bulk inserts',
        ],
        correctAnswer: 0,
        explanation:
          'A covering index allows the engine to satisfy the query directly from index entries, reducing heap fetches.',
      },
    ],
    'Data Structures': [
      {
        topic: 'Amortized Analysis',
        prompt: `Why is dynamic array doubling O(1) amortized per append despite occasional O(n) resizes (${level})?`,
        options: [
          'Because reallocating memory in modern CPUs always runs in constant time',
          'Expensive resizes happen exponentially less frequently as capacity grows, distributing cost across linear insertions',
          'Because elements are stored in a linked list behind the scenes',
          'Because capacity shrinks by half on every second push',
        ],
        correctAnswer: 1,
        explanation:
          'Over n appends, total resize copies sum to O(n), yielding O(1) amortized cost per push.',
      },
      {
        topic: 'Graph Algorithms',
        prompt: `Why does standard Dijkstra’s algorithm fail on graphs with negative-weight edges (${level})?`,
        options: [
          'It cannot represent directed edges',
          'Once a vertex is popped as finalized, a later path through a negative edge can still find a strictly shorter route',
          'It requires acyclic graphs only',
          'Priority queues cannot store negative integers',
        ],
        correctAnswer: 1,
        explanation:
          'Dijkstra assumes path weights are non-decreasing; negative edges violate greedy finality of popped nodes.',
      },
    ],
    'Machine Learning': [
      {
        topic: 'Data Leakage & Evaluation',
        prompt: `Which practice causes subtle data leakage in supervised model evaluation (${level})?`,
        options: [
          'Using stratified k-fold cross-validation on imbalanced classes',
          'Fitting feature scaling or imputation parameters on the full dataset before splitting train and validation sets',
          'Logging training loss per epoch',
          'Evaluating precision-recall curves alongside ROC-AUC',
        ],
        correctAnswer: 1,
        explanation:
          'Fitting preprocessors on validation/test data leaks distribution statistics from held-out examples into training.',
      },
      {
        topic: 'Regularization & Bias-Variance',
        prompt: `How does increasing L2 (Ridge) regularization strength typically affect a high-variance model (${level})?`,
        options: [
          'Increases coefficient magnitudes and worsens overfitting',
          'Shrinks weights smoothly to reduce variance at the cost of a controlled increase in bias',
          'Forces all irrelevant features to exact zero like L1 always does',
          'Eliminates the need for any validation set',
        ],
        correctAnswer: 1,
        explanation:
          'L2 penalizes squared weight norms, damping noise sensitivity (variance) while slightly raising bias.',
      },
    ],
  }

  const specific = templates[skill] ?? []
  const generic: GeneratedDraftQuestion[] = [
    {
      topic: `${skill} Architecture & Edge Cases`,
      prompt: `At the ${level} level in ${skill}${ctxHint}, which failure condition is most commonly missed during unit testing?`,
      options: [
        'Happy-path inputs with small sample sizes',
        'Boundary conditions, concurrency/order dependencies, and resource cleanup under failure',
        'Basic syntax compilation with default flags',
        'Single-argument calls with valid types',
      ],
      correctAnswer: 1,
      explanation:
        'Production defects frequently emerge at boundaries, under contention, or when error paths skip cleanup.',
    },
    {
      topic: `${skill} Performance Trade-offs`,
      prompt: `When optimizing a ${skill} component for ${level} workloads, why should you profile before refactoring?`,
      options: [
        'Micro-optimizations always beat algorithmic improvements',
        'Empirical profiling isolates actual bottlenecks rather than guessed hot spots',
        'Compilers disable optimizations when profilers are attached',
        'Memory usage is constant regardless of data structure choice',
      ],
      correctAnswer: 1,
      explanation:
        'Profiling measures real latency and allocation hot spots so optimization effort targets actual bottlenecks.',
    },
  ]

  return [...specific, ...generic]
}

export async function POST(request: Request) {
  const guard = await requireAdmin()
  if (!guard.ok) return guard.response

  let body: GenerateRequestBody
  try {
    body = (await request.json()) as GenerateRequestBody
  } catch {
    return NextResponse.json(
      { error: 'Invalid JSON request payload.' },
      { status: 400 }
    )
  }

  const skill = typeof body.skill === 'string' ? body.skill.trim() : ''
  const level = typeof body.level === 'string' ? body.level.trim() : ''
  const rawCount = Number(body.count)
  const context = typeof body.context === 'string' ? body.context.trim() : ''

  if (!skill || !ALLOWED_SKILLS.has(skill)) {
    return NextResponse.json(
      { error: 'Please select a valid supported skill.' },
      { status: 400 }
    )
  }

  if (!level || !ALLOWED_LEVELS.has(level)) {
    return NextResponse.json(
      { error: 'Please select a valid difficulty level (Beginner, Intermediate, or Advanced).' },
      { status: 400 }
    )
  }

  if (!Number.isInteger(rawCount) || rawCount < 1 || rawCount > 10) {
    return NextResponse.json(
      { error: 'Question count must be an integer between 1 and 10.' },
      { status: 400 }
    )
  }

  const pool = buildHighBarQuestionBank(skill, level, context)
  const questions: GeneratedDraftQuestion[] = Array.from({ length: rawCount }, (_, idx) => {
    const base = pool[idx % pool.length]
    return {
      ...base,
      topic: idx >= pool.length ? `${base.topic} (${idx + 1})` : base.topic,
    }
  })

  return NextResponse.json({
    skill,
    level,
    count: questions.length,
    questions,
  })
}