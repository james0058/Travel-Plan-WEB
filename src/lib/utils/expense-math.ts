import type { TripExpense } from "@/types/trip";

export function getExpenseShareMap(exp: TripExpense): Map<string, number> {
  const shares = new Map<string, number>();
  const list = exp.splitAmong || [];
  if (list.length === 0) return shares;

  if (exp.splitMode === "custom" && exp.splitAmounts) {
    for (const uid of list) {
      const val = Number(exp.splitAmounts[uid] ?? 0);
      shares.set(uid, Number.isFinite(val) && val >= 0 ? val : 0);
    }
    return shares;
  }

  const each = exp.amount / list.length;
  for (const uid of list) {
    shares.set(uid, each);
  }
  return shares;
}

export function getExpenseMemberShare(exp: TripExpense, userId: string): number {
  return getExpenseShareMap(exp).get(userId) || 0;
}

export function isExpenseMemberSettled(exp: TripExpense, userId: string): boolean {
  if (userId === exp.paidBy) return true;
  return Boolean(exp.settledBy?.includes(userId));
}

export function getExpenseOwedCount(exp: TripExpense): {
  totalDebtors: number;
  settledDebtors: number;
  unsettledAmount: number;
} {
  const shares = getExpenseShareMap(exp);
  let totalDebtors = 0;
  let settledDebtors = 0;
  let unsettledAmount = 0;

  for (const uid of exp.splitAmong || []) {
    if (uid === exp.paidBy) continue;
    const share = shares.get(uid) || 0;
    if (share <= 0) continue;
    totalDebtors++;
    if (exp.settledBy?.includes(uid)) {
      settledDebtors++;
    } else {
      unsettledAmount += share;
    }
  }

  return { totalDebtors, settledDebtors, unsettledAmount };
}
