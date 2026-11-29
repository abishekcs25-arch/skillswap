import type { ProficiencyLevel, SkillId } from '@/lib/types'

export type AssessmentMode = 'mcq' | 'practical'

export interface AssessmentQuestion {
  id: string
  skillId: SkillId
  level: ProficiencyLevel
  topic: string
  prompt: string
  options: [string, string, string, string]
  answer: number // 0..3 index into options
  explanation: string
}

export interface PracticalChallenge {
  id: string
  skillId: SkillId
  level: ProficiencyLevel
  title: string
  prompt: string
  sampleInput: string
  sampleOutput: string
  starterCode: Record<'Java' | 'Python' | 'C++', string>
  simulatedPassScore: number
  rubricTopics: string[]
}

export interface VerificationBadge {
  id: string
  skillId: SkillId
  level: ProficiencyLevel
  score: number
  earnedAt: string
  badgeCode: string
}

export interface AssessmentAttemptRecord {
  id: string
  skillId: SkillId
  level: ProficiencyLevel
  mode: AssessmentMode
  score: number
  passed: boolean
  date: string
  correctCount: number
  totalCount: number
  badgeId?: string
  topicBreakdown?: {
    topic: string
    passed: boolean
  }[]
}

export interface PersistedAssessmentState {
  badges: VerificationBadge[]
  history: AssessmentAttemptRecord[]
}

export const ASSESSMENT_PASS_THRESHOLD = 70
export const DEFAULT_MCQ_DURATION_SECONDS = 300

export const PRACTICAL_CHALLENGES: Record<string, PracticalChallenge> = {
  default: {
    id: 'default-factorial',
    skillId: 'java',
    level: 'Beginner',
    title: 'Calculate the Factorial',
    prompt:
      'Write a program that reads a positive integer N and calculates its factorial. The factorial of N is the product of all positive integers from 1 to N.',
    sampleInput: '5',
    sampleOutput: '120',
    starterCode: {
      Java: `import java.util.Scanner;

public class Main {
    public static void main(String[] args) {
        Scanner sc = new Scanner(System.in);

        int n = sc.nextInt();

        // Write your code here

    }
}`,
      Python: `n = int(input())

# Write your code here
`,
      'C++': `#include <iostream>
using namespace std;

int main() {
    int n;
    cin >> n;

    // Write your code here

    return 0;
}`,
    },
    simulatedPassScore: 85,
    rubricTopics: [
      'Input handling',
      'Loop implementation',
      'Factorial calculation',
      'Correct output',
    ],
  },
}