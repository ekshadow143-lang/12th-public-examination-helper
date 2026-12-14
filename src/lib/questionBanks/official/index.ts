import type { VerifiedMcqItem } from '../../verifiedMcqPack';
import { OFFICIAL_MATHS_BANK } from './mathsOfficial';
import { OFFICIAL_MATHS_BANK_PART2 } from './mathsOfficialPart2';
import { OFFICIAL_PHYSICS_BANK } from './physicsOfficial';
import { OFFICIAL_PHYSICS_BANK_PART2 } from './physicsOfficialPart2';
import { OFFICIAL_CHEMISTRY_BANK } from './chemistryOfficial';
import { OFFICIAL_CHEMISTRY_BANK_PART2 } from './chemistryOfficialPart2';
import { OFFICIAL_CS_BANK } from './csOfficial';
import { OFFICIAL_CS_BANK_PART2 } from './csOfficialPart2';
import { OFFICIAL_ENGLISH_BANK } from './englishOfficial';
import { OFFICIAL_ENGLISH_BANK_PART2 } from './englishOfficialPart2';
import { OFFICIAL_TAMIL_BANK } from './tamilOfficial';
import { OFFICIAL_TAMIL_BANK_PART2 } from './tamilOfficialPart2';

const OPTION_LABELS: Array<'A' | 'B' | 'C' | 'D'> = ['A', 'B', 'C', 'D'];

function deterministicHash(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

/**
 * Deterministically rotates answer options across A/B/C/D so the correct option
 * is evenly balanced even when a student disables option shuffling or inspects
 * questions in Admin Question Review.
 */
function balanceOptionPositions(items: VerifiedMcqItem[]): VerifiedMcqItem[] {
  return items.map((item, idx) => {
    if (!item.answerOptions || item.answerOptions.length !== 4) return item;
    const shift = (deterministicHash(item.questionId) + idx) % 4;
    if (shift === 0) return item;

    const currentCorrectIdx = OPTION_LABELS.indexOf(
      item.correctAnswer as 'A' | 'B' | 'C' | 'D'
    );
    if (currentCorrectIdx < 0) return item;

    // Place original index i at new index (i + shift) % 4
    const reordered = new Array<typeof item.answerOptions[number]>(4);
    for (let i = 0; i < 4; i++) {
      const targetIdx = (i + shift) % 4;
      const lbl = OPTION_LABELS[targetIdx];
      reordered[targetIdx] = {
        id: lbl,
        label: lbl,
        text: item.answerOptions[i].text,
      };
    }

    const newCorrectIdx = (currentCorrectIdx + shift) % 4;
    return {
      ...item,
      answerOptions: reordered,
      correctAnswer: OPTION_LABELS[newCorrectIdx],
    };
  });
}

const ALL_OFFICIAL_MATHS = [
  ...OFFICIAL_MATHS_BANK,
  ...balanceOptionPositions(OFFICIAL_MATHS_BANK_PART2),
];
const ALL_OFFICIAL_PHYSICS = [
  ...OFFICIAL_PHYSICS_BANK,
  ...balanceOptionPositions(OFFICIAL_PHYSICS_BANK_PART2),
];
const ALL_OFFICIAL_CHEMISTRY = balanceOptionPositions([
  ...OFFICIAL_CHEMISTRY_BANK,
  ...OFFICIAL_CHEMISTRY_BANK_PART2,
]);
const ALL_OFFICIAL_CS = balanceOptionPositions([
  ...OFFICIAL_CS_BANK,
  ...OFFICIAL_CS_BANK_PART2,
]);
const ALL_OFFICIAL_ENGLISH = balanceOptionPositions([
  ...OFFICIAL_ENGLISH_BANK,
  ...OFFICIAL_ENGLISH_BANK_PART2,
]);
const ALL_OFFICIAL_TAMIL = balanceOptionPositions([
  ...OFFICIAL_TAMIL_BANK,
  ...OFFICIAL_TAMIL_BANK_PART2,
]);

export const OFFICIAL_VERIFIED_BANK: VerifiedMcqItem[] = [
  ...ALL_OFFICIAL_MATHS,
  ...ALL_OFFICIAL_PHYSICS,
  ...ALL_OFFICIAL_CHEMISTRY,
  ...ALL_OFFICIAL_CS,
  ...ALL_OFFICIAL_ENGLISH,
  ...ALL_OFFICIAL_TAMIL,
];

export const OFFICIAL_VERIFIED_BY_SUBJECT: Record<string, VerifiedMcqItem[]> = {
  sub_maths_041: ALL_OFFICIAL_MATHS,
  sub_physics_042: ALL_OFFICIAL_PHYSICS,
  sub_chemistry_043: ALL_OFFICIAL_CHEMISTRY,
  sub_cs_083: ALL_OFFICIAL_CS,
  sub_english_301: ALL_OFFICIAL_ENGLISH,
  sub_tamil_106: ALL_OFFICIAL_TAMIL,
};
