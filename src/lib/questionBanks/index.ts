/**
 * Aggregates all 6 CBSE Class XII curated NCERT Book-Inside, Book-Back Exercise,
 * and Outside/Application HOTS MCQ banks with deterministic stem deduplication.
 */

import { computeFastHash, normalizeStemText } from '../validation';
import type { VerifiedMcqItem } from '../verifiedMcqPack';
import { PHYSICS_MCQ_BANK } from './physicsBank';
import { CHEMISTRY_MCQ_BANK } from './chemistryBank';
import { MATHS_MCQ_BANK } from './mathsBank';
import { CS_MCQ_BANK } from './csBank';
import { ENGLISH_MCQ_BANK } from './englishBank';
import { TAMIL_MCQ_BANK } from './tamilBank';
import { PHYSICS_EXPANDED_BANK } from './expanded/physicsExpanded';
import { CHEMISTRY_EXPANDED_BANK } from './expanded/chemistryExpanded';
import { MATHS_EXPANDED_BANK } from './expanded/mathsExpanded';
import { MATHS_EXPANDED_PLUS_BANK } from './expanded/mathsExpandedPlus';
import { CS_EXPANDED_BANK } from './expanded/csExpanded';
import { ENGLISH_EXPANDED_BANK } from './expanded/englishExpanded';
import { TAMIL_EXPANDED_BANK } from './expanded/tamilExpanded';

const RAW_COMPREHENSIVE_BANK: VerifiedMcqItem[] = [
  ...PHYSICS_MCQ_BANK,
  ...PHYSICS_EXPANDED_BANK,
  ...CHEMISTRY_MCQ_BANK,
  ...CHEMISTRY_EXPANDED_BANK,
  ...MATHS_MCQ_BANK,
  ...MATHS_EXPANDED_BANK,
  ...MATHS_EXPANDED_PLUS_BANK,
  ...CS_MCQ_BANK,
  ...CS_EXPANDED_BANK,
  ...ENGLISH_MCQ_BANK,
  ...ENGLISH_EXPANDED_BANK,
  ...TAMIL_MCQ_BANK,
  ...TAMIL_EXPANDED_BANK,
];

export function deduplicateSeedQuestions<T extends { questionId: string; questionText: string }>(
  items: T[],
): T[] {
  const seenIds = new Set<string>();
  const seenHashes = new Set<string>();
  const unique: T[] = [];

  for (const item of items) {
    const stemHash = computeFastHash(normalizeStemText(item.questionText));
    if (seenIds.has(item.questionId) || seenHashes.has(stemHash)) {
      continue;
    }
    seenIds.add(item.questionId);
    seenHashes.add(stemHash);
    unique.push(item);
  }

  return unique;
}

export const COMPREHENSIVE_MCQ_BANK: VerifiedMcqItem[] =
  deduplicateSeedQuestions(RAW_COMPREHENSIVE_BANK);

export {
  PHYSICS_MCQ_BANK,
  CHEMISTRY_MCQ_BANK,
  MATHS_MCQ_BANK,
  CS_MCQ_BANK,
  ENGLISH_MCQ_BANK,
  TAMIL_MCQ_BANK,
  PHYSICS_EXPANDED_BANK,
  CHEMISTRY_EXPANDED_BANK,
  MATHS_EXPANDED_BANK,
  MATHS_EXPANDED_PLUS_BANK,
  CS_EXPANDED_BANK,
  ENGLISH_EXPANDED_BANK,
  TAMIL_EXPANDED_BANK,
};
