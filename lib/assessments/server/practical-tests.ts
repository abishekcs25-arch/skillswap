import 'server-only'

/**
 * Hidden test cases for practical challenges. This module is server-only:
 * the inputs and expected outputs must never reach the browser or the sandbox
 * filesystem. Each test's input is streamed to the student's program on stdin,
 * and the output is compared here, in Node.
 *
 * Expected outputs were computed with independent reference solutions; the
 * large inputs are produced by a fixed-seed generator so they are reproducible.
 */
export interface HiddenTest {
  input: string
  expected: string
}

// Small fixed-seed pseudo-random generator (linear congruential), so large
// inputs are identical on every run without storing them in the repository.
function lcg(seed: number) {
  let s = seed >>> 0
  return () => (s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296
}

function randomInts(seed: number, n: number, lo: number, hi: number): number[] {
  const r = lcg(seed)
  return Array.from({ length: n }, () => lo + Math.floor(r() * (hi - lo + 1)))
}

function randomBrackets(seed: number, n: number): string {
  const r = lcg(seed)
  const open = '([{'
  const close = ')]}'
  const stack: number[] = []
  let out = ''
  while (out.length < n) {
    if (stack.length && (r() < 0.45 || out.length + stack.length >= n)) {
      out += close[stack.pop()!]
    } else {
      const k = Math.floor(r() * 3)
      stack.push(k)
      out += open[k]
    }
    if (r() < 0.2) out += 'a'
  }
  while (stack.length) out += close[stack.pop()!]
  return out
}

function randomGrid(seed: number, rows: number, cols: number, wallRate: number): string[] {
  const r = lcg(seed)
  const grid: string[] = []
  for (let i = 0; i < rows; i++) {
    let line = ''
    for (let j = 0; j < cols; j++) {
      const corner = (i === 0 && j === 0) || (i === rows - 1 && j === cols - 1)
      line += corner ? '.' : r() < wallRate ? '#' : '.'
    }
    grid.push(line)
  }
  return grid
}

const gridInput = (grid: string[]) => `${grid.length} ${grid[0].length}\n${grid.join('\n')}`
const bigBrackets = randomBrackets(3, 9000)

const TESTS: Record<string, HiddenTest[]> = {
  'python-largest': [
    { input: '[3, 8, 2, 15]', expected: '15' },
    { input: '[-5, -2, -9]', expected: '-2' },
    { input: '[100]', expected: '100' },
    { input: '[0, 0, 0]', expected: '0' },
    { input: '[7, 7, 3]', expected: '7' },
    { input: '[-1000000, 1000000]', expected: '1000000' },
    { input: JSON.stringify(randomInts(7, 1000, -1000000, 1000000)), expected: '998285' },
    { input: JSON.stringify(randomInts(11, 1000, -50, -1)), expected: '-1' },
  ],
  'python-brackets': [
    { input: '', expected: 'YES' },
    { input: 'abc', expected: 'YES' },
    { input: '([{}])', expected: 'YES' },
    { input: '([)]', expected: 'NO' },
    { input: '((', expected: 'NO' },
    { input: '))', expected: 'NO' },
    { input: '}{', expected: 'NO' },
    { input: 'if (a[i] > b) { x = {k: [1, 2]} }', expected: 'YES' },
    { input: '[(])', expected: 'NO' },
    { input: '{[()()]}[]', expected: 'YES' },
    { input: bigBrackets, expected: 'YES' },
    { input: `${bigBrackets.slice(0, -1)}]`, expected: 'NO' },
    { input: `${bigBrackets}(`, expected: 'NO' },
  ],
  'python-grid-path': [
    { input: gridInput(['.']), expected: '0' },
    { input: gridInput(['#']), expected: '-1' },
    { input: gridInput(['..', '..']), expected: '2' },
    { input: gridInput(['.#', '#.']), expected: '-1' },
    { input: gridInput(['.....', '####.', '.....', '.####', '.....']), expected: '16' },
    { input: gridInput(['...', '.#.', '..#']), expected: '-1' },
    { input: gridInput(['.#...', '.#.#.', '...#.']), expected: '10' },
    { input: gridInput(randomGrid(31, 60, 80, 0.28)), expected: '140' },
    { input: gridInput(randomGrid(22, 200, 200, 0.3)), expected: '404' },
    { input: gridInput(randomGrid(24, 200, 200, 0.45)), expected: '-1' },
    { input: gridInput(Array.from({ length: 200 }, () => '.'.repeat(200))), expected: '398' },
  ],
}

export function getHiddenTests(challengeId: string): HiddenTest[] {
  return TESTS[challengeId] ?? []
}
