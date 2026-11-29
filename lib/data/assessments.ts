import type { ProficiencyLevel, SkillId } from '@/lib/types'
import {
  ASSESSMENT_PASS_THRESHOLD,
  type AssessmentAttemptRecord,
  type AssessmentMode,
  type AssessmentQuestion,
  type PersistedAssessmentState,
  type PracticalChallenge,
  type VerificationBadge,
} from '@/lib/data/domain'

export { ASSESSMENT_PASS_THRESHOLD, type AssessmentMode, type AssessmentQuestion }
export const PASS_MARK = ASSESSMENT_PASS_THRESHOLD

const STORAGE_KEY = 'skillswap.assessment_verification.v1'

export const ASSESSMENT_QUESTIONS: AssessmentQuestion[] = [
  // JAVA — Intermediate & Advanced (non-trivial)
  {
    id: 'java-int-1',
    skillId: 'java',
    level: 'Intermediate',
    topic: 'JVM Memory & Garbage Collection',
    prompt:
      'A service creates short-lived StringBuilder buffers inside a tight loop while holding a static List<byte[]> cache. Under G1GC, what failure mode is most likely first if the cache grows unbounded?',
    options: [
      'StackOverflowError due to deep young-generation recursion',
      'OutOfMemoryError: Java heap space after repeated mixed GC cycles fail to reclaim live objects',
      'Metaspace OutOfMemoryError because temporary objects intern class metadata',
      'Compile-time error because static collections cannot hold byte arrays',
    ],
    answer: 1,
    explanation:
      'Live references in a static collection remain reachable from GC roots, so G1 cannot reclaim them; eventually old-gen occupancy exhausts the heap and throws OutOfMemoryError.',
  },
  {
    id: 'java-int-2',
    skillId: 'java',
    level: 'Intermediate',
    topic: 'Concurrency & Memory Visibility',
    prompt:
      'Thread A sets `ready = true` after writing `payload`, while Thread B loops `while (!ready) {}` and reads `payload`. Neither field is `volatile` or guarded by a lock. What does the Java Memory Model permit?',
    options: [
      'Guaranteed sequential consistency so Thread B always sees the updated `payload`',
      'Automatic lock escalation by the JIT compiler on hot loops',
      'Instruction reordering or stale register/cache reads where Thread B spins forever or observes uninitialized `payload`',
      'Checked exception thrown at runtime due to unsynchronized shared state',
    ],
    answer: 2,
    explanation:
      'Without a happens-before edge (such as `volatile`, synchronization, or atomic variables), the JIT and CPU can reorder writes or keep `ready` cached in a register.',
  },
  {
    id: 'java-int-3',
    skillId: 'java',
    level: 'Intermediate',
    topic: 'Collections & Hashing Contracts',
    prompt:
      'You insert custom `OrderKey` objects into a `HashMap<OrderKey, String>` and later look them up with equal keys, but lookups intermittently miss. Which bug is most likely?',
    options: [
      'Overriding `equals` without overriding `hashCode` so equal keys hash to different buckets',
      'Using `String` as the map value instead of an immutable wrapper',
      'Calling `map.size()` before calling `map.get()`',
      'Declaring `OrderKey` as a `final` class',
    ],
    answer: 0,
    explanation:
      'Equal objects must produce identical `hashCode()` values; otherwise `get()` searches the wrong bucket even when `equals()` would return true.',
  },
  {
    id: 'java-int-4',
    skillId: 'java',
    level: 'Intermediate',
    topic: 'Streams & Exception Handling',
    prompt:
      'Inside a parallel `Stream` pipeline, a lambda throws an unchecked `IllegalStateException` on 1 out of 10,000 elements. What behavior should you expect?',
    options: [
      'The offending element is silently skipped and the stream completes normally',
      'The stream wraps or propagates a runtime exception rather than guaranteeing deterministic element-order short-circuiting',
      'Checked exceptions are automatically converted into retryable futures',
      'Parallel execution automatically switches to single-threaded mode and retries the element',
    ],
    answer: 1,
    explanation:
      'Unchecked exceptions thrown inside stream operations abort processing and propagate out of the terminal operation, without deterministic ordering across parallel worker threads.',
  },
  {
    id: 'java-int-5',
    skillId: 'java',
    level: 'Intermediate',
    topic: 'Immutability & Defensive Copying',
    prompt:
      'A `Report` class is intended to be immutable and exposes `public Date getCreatedAt() { return this.createdAt; }` where `createdAt` is a `java.util.Date`. Why is immutability broken?',
    options: [
      '`java.util.Date` is mutable, allowing callers to mutate internal state via `getCreatedAt().setTime(...)`',
      '`Date` cannot be stored inside a class with `private final` fields',
      'Getters in Java always clone primitive fields by reference',
      'Garbage collection finalizes `Date` instances prematurely',
    ],
    answer: 0,
    explanation:
      '`java.util.Date` is mutable; returning the internal reference directly lets external callers alter object state. Return a defensive copy (`new Date(createdAt.getTime())`) or use `java.time.Instant`.',
  },

  // DBMS — Intermediate & Advanced
  {
    id: 'dbms-int-1',
    skillId: 'dbms',
    level: 'Intermediate',
    topic: 'Transaction Isolation & Anomalies',
    prompt:
      'Under `READ COMMITTED` isolation, Transaction T1 runs the same `SELECT` query twice inside one transaction and sees a new row committed by T2 in between. What phenomenon occurred?',
    options: [
      'Dirty read',
      'Non-repeatable (phantom) read due to a concurrent commit between reads',
      'Lost update caused by two-phase commit rollback',
      'Deadlock caused by shared-lock escalation',
    ],
    answer: 1,
    explanation:
      '`READ COMMITTED` prevents dirty reads but does not hold read locks for the full transaction duration, allowing newly committed rows to appear on a second read.',
  },
  {
    id: 'dbms-int-2',
    skillId: 'dbms',
    level: 'Intermediate',
    topic: 'B-Tree Indexing & Composite Keys',
    prompt:
      'You have a composite B-tree index on `(tenant_id, created_at, status)`. Which `WHERE` clause uses the index most effectively as a range/prefix scan?',
    options: [
      'WHERE status = "PAID" AND created_at > "2026-01-01"',
      'WHERE created_at BETWEEN "2026-01-01" AND "2026-02-01"',
      'WHERE tenant_id = 42 AND created_at >= "2026-06-01" ORDER BY created_at',
      'WHERE LOWER(status) = "open"',
    ],
    answer: 2,
    explanation:
      'Composite B-trees follow the leftmost prefix rule: filtering on `tenant_id` first and then bounding `created_at` aligns with key order.',
  },
  {
    id: 'dbms-int-3',
    skillId: 'dbms',
    level: 'Intermediate',
    topic: 'Normalization & Functional Dependencies',
    prompt:
      'A relation `Enrollment(student_id, course_id, instructor_name, instructor_office)` has primary key `(student_id, course_id)` and `instructor_name -> instructor_office`. Which normal form is violated?',
    options: [
      'First Normal Form (1NF) because attributes are atomic',
      'Third Normal Form (3NF) due to a transitive dependency between non-key attributes',
      'Domain-Key Normal Form only when foreign keys exist',
      'No normal form is violated because `(student_id, course_id)` is composite',
    ],
    answer: 1,
    explanation:
      '`instructor_office` depends on `instructor_name`, a non-prime attribute rather than the key, creating a transitive dependency that violates 3NF and causes update anomalies.',
  },
  {
    id: 'dbms-int-4',
    skillId: 'dbms',
    level: 'Intermediate',
    topic: 'Write-Ahead Logging & Crash Recovery',
    prompt:
      'In Write-Ahead Logging (WAL), why must log records for a modified data page reach durable storage before the dirty page itself is flushed to disk?',
    options: [
      'To compress index pages before writing them to RAM',
      'So after a crash, uncommitted changes can be undone and committed changes can be redone consistently',
      'To eliminate the need for foreign key constraints',
      'Because B-tree leaf nodes cannot be modified in memory',
    ],
    answer: 1,
    explanation:
      'WAL guarantees durability and atomicity during recovery: if a dirty page hits disk before its log record and the system crashes, recovery lacks a reliable audit trail.',
  },
  {
    id: 'dbms-int-5',
    skillId: 'dbms',
    level: 'Intermediate',
    topic: 'Query Execution & Join Strategies',
    prompt:
      'When joining a 500-row filtered `departments` table with a 2,000,000-row `employees` table on `department_id` (which is indexed), which join strategy is typically optimal?',
    options: [
      'Cartesian product followed by post-filter',
      'Index nested-loop join driving from the small `departments` set into the indexed `employees` lookup',
      'Full table scan sorting both tables without indexes',
      'Unindexed hash join spilling 10 GB to disk unnecessarily',
    ],
    answer: 1,
    explanation:
      'Driving from a small outer set and probing an index on the inner table avoids scanning millions of irrelevant rows.',
  },

  // PYTHON — Intermediate
  {
    id: 'py-int-1',
    skillId: 'python',
    level: 'Intermediate',
    topic: 'Mutable Defaults & Closures',
    prompt:
      'A function defines `def append_tag(tag, tags=[]): tags.append(tag); return tags`. What happens across three calls with only a `tag` argument?',
    options: [
      'Each call returns a fresh single-element list',
      'The default list is evaluated once at function definition time and accumulates all tags across calls',
      'Python raises `UnboundLocalError` on `tags.append`',
      'The list resets automatically whenever garbage collection runs',
    ],
    answer: 1,
    explanation:
      'Default argument expressions in Python are evaluated once when `def` executes, not per call. Use `tags: list[str] | None = None` instead.',
  },
  {
    id: 'py-int-2',
    skillId: 'python',
    level: 'Intermediate',
    topic: 'Generators, Iterators & Memory',
    prompt:
      'You stream a 12 GB log file using a generator expression `(line for line in f if "ERROR" in line)` and iterate over it twice with `list(...)`. What happens on the second pass?',
    options: [
      'It yields the same error lines again from the start of the file',
      'It yields nothing because an iterator/generator is exhausted after a single pass',
      'It raises `StopIteration` as an unhandled exception in `list()`',
      'It reloads the entire 12 GB file into a tuple',
    ],
    answer: 1,
    explanation:
      'Generators implement the iterator protocol and maintain a single forward cursor; once exhausted, subsequent iterations yield zero items.',
  },
  {
    id: 'py-int-3',
    skillId: 'python',
    level: 'Intermediate',
    topic: 'Asyncio & Event Loop Blocking',
    prompt:
      'Inside an `async def` request handler running on `asyncio`, you call `time.sleep(2)` instead of `await asyncio.sleep(2)`. What is the impact?',
    options: [
      'It yields control to other coroutines for 2 seconds',
      'It blocks the entire event loop thread for 2 seconds, stalling concurrent tasks on that loop',
      'It spawns a separate OS process automatically',
      'It raises a `SyntaxError` at import time',
    ],
    answer: 1,
    explanation:
      '`time.sleep()` is a synchronous blocking call on the event loop thread, preventing other coroutines from progressing until it returns.',
  },
  {
    id: 'py-int-4',
    skillId: 'python',
    level: 'Intermediate',
    topic: 'Descriptors, Properties & MRO',
    prompt:
      'In Python multiple inheritance `class D(B, C): pass` where both `B` and `C` inherit from `A`, how does Python resolve attribute lookup order?',
    options: [
      'Depth-first left-to-right without linearization',
      'C3 linearization (MRO) preserving local precedence order and monotonicity',
      'Alphabetical order of base class names',
      'Reverse order of `super()` calls',
    ],
    answer: 1,
    explanation:
      'Python computes the Method Resolution Order via C3 linearization (`D.__mro__`) so base classes appear consistently without conflicting ordering.',
  },
  {
    id: 'py-int-5',
    skillId: 'python',
    level: 'Intermediate',
    topic: 'Data Model & Equality vs Identity',
    prompt:
      'Two distinct `list` instances have identical contents: `a = [1, 2, 3]; b = [1, 2, 3]`. Which statement is true?',
    options: [
      '`a is b` is True and `a == b` is False',
      '`a == b` is True while `a is b` is False',
      'Both `a is b` and `a == b` are True due to list interning',
      'Neither `is` nor `==` works on mutable sequences',
    ],
    answer: 1,
    explanation:
      '`==` checks value equality (`__eq__`), whereas `is` checks object identity (`id(a) == id(b)`).',
  },
]

export const PRACTICAL_CHALLENGES: Record<string, PracticalChallenge> = {
  default: {
    id: 'first-unique-char',
    skillId: 'java',
    level: 'Intermediate',
    title: 'First Unique Character Index',
    prompt:
      'Given a string `s`, return the 0-based index of the first non-repeating character. If every character repeats, return `-1`. Aim for O(n) time and bounded character-set space.',
    sampleInput: 'swiss',
    sampleOutput: '1',
    starterCode: {
      Java: `public class Main {\n  public static int firstUniqueChar(String s) {\n    int[] freq = new int[256];\n    for (int i = 0; i < s.length(); i++) {\n      freq[s.charAt(i)]++;\n    }\n    for (int i = 0; i < s.length(); i++) {\n      if (freq[s.charAt(i)] == 1) return i;\n    }\n    return -1;\n  }\n\n  public static void main(String[] args) {\n    System.out.println(firstUniqueChar("swiss"));\n  }\n}`,
      Python: `def first_unique_char(s: str) -> int:\n    freq: dict[str, int] = {}\n    for ch in s:\n        freq[ch] = freq.get(ch, 0) + 1\n    for idx, ch in enumerate(s):\n        if freq[ch] == 1:\n            return idx\n    return -1\n\nif __name__ == "__main__":\n    print(first_unique_char("swiss"))`,
      'C++': `#include <iostream>\n#include <string>\n#include <array>\nusing namespace std;\n\nint firstUniqueChar(const string& s) {\n  array<int, 256> freq{};\n  for (unsigned char c : s) freq[c]++;\n  for (size_t i = 0; i < s.size(); i++) {\n    if (freq[static_cast<unsigned char>(s[i])] == 1) return static_cast<int>(i);\n  }\n  return -1;\n}\n\nint main() {\n  cout << firstUniqueChar("swiss") << "\\n";\n  return 0;\n}`,
    },
    simulatedPassScore: 84,
    rubricTopics: ['Frequency Counting', 'Linear Time Complexity', 'Edge Cases & Empty Input'],
  },
}

export const DEFAULT_ASSESSMENT_HISTORY: AssessmentAttemptRecord[] = [
  {
    id: 'att-seed-1',
    skillId: 'java',
    level: 'Intermediate',
    mode: 'mcq',
    score: 80,
    passed: true,
    date: '2026-10-18',
    correctCount: 4,
    totalCount: 5,
    badgeId: 'badge-java-intermediate',
    topicBreakdown: [
      { topic: 'JVM Memory & Garbage Collection', passed: true },
      { topic: 'Concurrency & Memory Visibility', passed: true },
      { topic: 'Collections & Hashing Contracts', passed: true },
      { topic: 'Streams & Exception Handling', passed: false },
      { topic: 'Immutability & Defensive Copying', passed: true },
    ],
  },
  {
    id: 'att-seed-2',
    skillId: 'dbms',
    level: 'Intermediate',
    mode: 'mcq',
    score: 60,
    passed: false,
    date: '2026-11-02',
    correctCount: 3,
    totalCount: 5,
    topicBreakdown: [
      { topic: 'Transaction Isolation & Anomalies', passed: true },
      { topic: 'B-Tree Indexing & Composite Keys', passed: true },
      { topic: 'Normalization & Functional Dependencies', passed: false },
      { topic: 'Write-Ahead Logging & Crash Recovery', passed: false },
      { topic: 'Query Execution & Join Strategies', passed: true },
    ],
  },
]

const DEFAULT_BADGES: VerificationBadge[] = [
  {
    id: 'badge-java-intermediate',
    skillId: 'java',
    level: 'Intermediate',
    score: 80,
    earnedAt: '2026-10-18',
    badgeCode: 'VER-JAVA-INT-80',
  },
]

export function getQuestionsForAssessment(
  skillId: SkillId,
  level: ProficiencyLevel,
  limit = 5
): AssessmentQuestion[] {
  const exact = ASSESSMENT_QUESTIONS.filter(
    (q) => q.skillId === skillId && q.level === level
  )
  const sameSkill = ASSESSMENT_QUESTIONS.filter(
    (q) => q.skillId === skillId && !exact.some((e) => e.id === q.id)
  )
  const fallback = ASSESSMENT_QUESTIONS.filter(
    (q) =>
      !exact.some((e) => e.id === q.id) &&
      !sameSkill.some((s) => s.id === q.id)
  )

  return [...exact, ...sameSkill, ...fallback].slice(0, limit)
}

export function calculateScorePercentage(correctCount: number, totalCount: number): number {
  if (totalCount <= 0) return 0
  return Math.round((correctCount / totalCount) * 100)
}

export function hasPassedAssessment(score: number): boolean {
  return score >= ASSESSMENT_PASS_THRESHOLD
}

export function loadAssessmentState(): PersistedAssessmentState {
  if (typeof window === 'undefined') {
    return { badges: DEFAULT_BADGES, history: DEFAULT_ASSESSMENT_HISTORY }
  }
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    if (!raw) {
      return { badges: DEFAULT_BADGES, history: DEFAULT_ASSESSMENT_HISTORY }
    }
    const parsed = JSON.parse(raw) as Partial<PersistedAssessmentState>
    return {
      badges: Array.isArray(parsed.badges) ? parsed.badges : DEFAULT_BADGES,
      history: Array.isArray(parsed.history) ? parsed.history : DEFAULT_ASSESSMENT_HISTORY,
    }
  } catch {
    return { badges: DEFAULT_BADGES, history: DEFAULT_ASSESSMENT_HISTORY }
  }
}

export function saveAssessmentState(state: PersistedAssessmentState): void {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state))
  } catch {
    // Ignore storage quota / privacy mode errors in browser environments
  }
}

export function recordAssessmentAttempt(params: {
  skillId: SkillId
  level: ProficiencyLevel
  mode: AssessmentMode
  score: number
  correctCount: number
  totalCount: number
  topicBreakdown?: { topic: string; passed: boolean }[]
}): { state: PersistedAssessmentState; record: AssessmentAttemptRecord; badge?: VerificationBadge } {
  const current = loadAssessmentState()
  const passed = hasPassedAssessment(params.score)
  const today = new Date().toISOString().slice(0, 10)
  const attemptId = `att-${Date.now()}`

  let earnedBadge: VerificationBadge | undefined
  let updatedBadges = [...current.badges]

  if (passed) {
    const badgeId = `badge-${params.skillId}-${params.level.toLowerCase()}`
    earnedBadge = {
      id: badgeId,
      skillId: params.skillId,
      level: params.level,
      score: params.score,
      earnedAt: today,
      badgeCode: `VER-${params.skillId.toUpperCase()}-${params.level.slice(0, 3).toUpperCase()}-${params.score}`,
    }

    const existingIndex = updatedBadges.findIndex(
      (b) => b.skillId === params.skillId && b.level === params.level
    )
    if (existingIndex >= 0) {
      updatedBadges[existingIndex] = {
        ...updatedBadges[existingIndex],
        score: Math.max(updatedBadges[existingIndex].score, params.score),
        earnedAt: today,
        badgeCode: earnedBadge.badgeCode,
      }
    } else {
      updatedBadges = [earnedBadge, ...updatedBadges]
    }
  }

  const record: AssessmentAttemptRecord = {
    id: attemptId,
    skillId: params.skillId,
    level: params.level,
    mode: params.mode,
    score: params.score,
    passed,
    date: today,
    correctCount: params.correctCount,
    totalCount: params.totalCount,
    badgeId: earnedBadge?.id,
    topicBreakdown: params.topicBreakdown,
  }

  const nextState: PersistedAssessmentState = {
    badges: updatedBadges,
    history: [record, ...current.history],
  }

  saveAssessmentState(nextState)
  return { state: nextState, record, badge: earnedBadge }
}

export function appendApprovedQuestions(
  questions: Omit<AssessmentQuestion, 'id' | 'skillId' | 'level'>[],
  skillId: SkillId,
  level: ProficiencyLevel
): AssessmentQuestion[] {
  const created: AssessmentQuestion[] = questions.map((item, idx) => ({
    ...item,
    id: `${skillId}-${level.toLowerCase()}-gen-${Date.now()}-${idx}`,
    skillId,
    level,
  }))
  ASSESSMENT_QUESTIONS.unshift(...created)
  return created
}