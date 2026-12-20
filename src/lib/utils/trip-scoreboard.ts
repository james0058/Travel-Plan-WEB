import {
  getExpenseMemberShare,
  isExpenseMemberSettled,
} from "@/lib/utils/expense-math";
import type { TripExpense, TripMember } from "@/types/trip";

export interface TripScoreboardEntry {
  member: TripMember;
  points: number;
  amount: number;
}

function getPaidMs(exp: TripExpense, uid: string): number {
  const ts =
    exp.paymentProofs?.[uid]?.uploadedAt ||
    exp.paymentProofs?.[uid]?.reviewedAt ||
    exp.settledAt?.[uid];
  if (!ts) return Number.MAX_SAFE_INTEGER;
  const ms = new Date(ts).getTime();
  return Number.isNaN(ms) ? Number.MAX_SAFE_INTEGER : ms;
}

/**
 * Computes the trip payment points leaderboard:
 * - Payer (`exp.paidBy`): +4 pts
 * - 1st fastest settled debtor: +3 pts
 * - 2nd fastest settled debtor: +2 pts
 * - 3rd fastest settled debtor: +1 pt
 */
export function computeTripScoreboard(
  expenses: TripExpense[],
  members: TripMember[],
  spentByMember?: Map<string, number>
): TripScoreboardEntry[] {
  const pointsByUser = new Map<string, number>();
  const addPts = (uid: string, pts: number) => {
    if (!uid || pts <= 0) return;
    pointsByUser.set(uid, (pointsByUser.get(uid) || 0) + pts);
  };

  for (const exp of expenses) {
    addPts(exp.paidBy, 4);
    const settledDebtors = (exp.splitAmong || [])
      .filter(
        (uid) =>
          uid !== exp.paidBy &&
          getExpenseMemberShare(exp, uid) > 0 &&
          isExpenseMemberSettled(exp, uid)
      )
      .sort((a, b) => getPaidMs(exp, a) - getPaidMs(exp, b));

    if (settledDebtors[0]) addPts(settledDebtors[0], 3);
    if (settledDebtors[1]) addPts(settledDebtors[1], 2);
    if (settledDebtors[2]) addPts(settledDebtors[2], 1);
  }

  return members
    .map((m) => ({
      member: m,
      points: pointsByUser.get(m.userId) || 0,
      amount: Math.round(spentByMember?.get(m.userId) || 0),
    }))
    .filter((x) => x.points > 0 || x.amount > 0)
    .sort(
      (a, b) =>
        b.points - a.points ||
        b.amount - a.amount ||
        a.member.profile.displayName.localeCompare(b.member.profile.displayName)
    );
}
