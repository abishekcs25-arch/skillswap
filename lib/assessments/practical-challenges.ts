import type { ProficiencyLevel, SkillId } from '@/lib/types'

/**
 * Public description of each practical challenge: what the student sees.
 * Hidden test cases live in lib/assessments/server/practical-tests.ts and are
 * never sent to the browser.
 */
export interface PracticalChallenge {
  id: string
  skillId: SkillId
  level: ProficiencyLevel
  language: 'Python'
  title: string
  prompt: string
  inputFormat: string
  outputFormat: string
  sampleInput: string
  sampleOutput: string
  starterCode: string
}

/**
 * Skills with genuine, sandboxed code execution. Practical assessments for any
 * other skill stay disabled until a real runner exists for that language.
 */
export const PRACTICAL_SKILLS: SkillId[] = ['python']

export const PRACTICAL_CHALLENGES: PracticalChallenge[] = [
  {
    id: 'python-largest',
    skillId: 'python',
    level: 'Beginner',
    language: 'Python',
    title: 'Largest number',
    prompt:
      'Read a list of integers and print the largest one. The list can contain negative numbers and repeated values.',
    inputFormat: 'One line containing a JSON array of 1 to 1,000 integers.',
    outputFormat: 'One line: the largest integer.',
    sampleInput: '[12, 45, 7, 89, 23]',
    sampleOutput: '89',
    starterCode:
      'import json\n\nnumbers = json.loads(input())\n\n# Print the largest number\n',
  },
  {
    id: 'python-brackets',
    skillId: 'python',
    level: 'Intermediate',
    language: 'Python',
    title: 'Balanced brackets',
    prompt:
      'A line of text may contain the brackets (), [] and {} mixed with other characters. Print YES if every bracket is closed by the matching type in the correct order, otherwise print NO. Characters that are not brackets are ignored.',
    inputFormat: 'One line of text with up to 10,000 characters. The line may be empty.',
    outputFormat: 'One line: YES or NO.',
    sampleInput: 'print(items[0]) {ok}',
    sampleOutput: 'YES',
    starterCode: 'text = input()\n\n# Print YES if the brackets are balanced, otherwise NO\n',
  },
  {
    id: 'python-grid-path',
    skillId: 'python',
    level: 'Advanced',
    language: 'Python',
    title: 'Shortest path in a grid',
    prompt:
      'A grid has open cells (.) and walls (#). Starting at the top-left cell, find the fewest moves needed to reach the bottom-right cell, moving one step up, down, left or right through open cells. Print -1 if it cannot be reached or if either corner is a wall.',
    inputFormat:
      'The first line has two integers R and C (1 to 200). The next R lines each have C characters, each either . or #.',
    outputFormat: 'One line: the minimum number of moves, or -1.',
    sampleInput: '3 4\n..#.\n#...\n.#..',
    sampleOutput: '5',
    starterCode:
      'import sys\n\ndata = sys.stdin.read().split()\nrows, cols = int(data[0]), int(data[1])\ngrid = data[2:2 + rows]\n\n# Print the minimum number of moves, or -1\n',
  },
]

export function getPracticalChallenge(skillId: SkillId, level: ProficiencyLevel) {
  return PRACTICAL_CHALLENGES.find((c) => c.skillId === skillId && c.level === level)
}
