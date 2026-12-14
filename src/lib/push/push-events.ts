import type { SharedTripDatabase } from "@/lib/store/seed-demo";

export interface PushDispatchJob {
  targetUserIds: string[];
  targetEmails: string[];
  title: string;
  body: string;
  tag: string;
  url: string;
}

export function computeStatePushEvents(
  prevState: Partial<SharedTripDatabase> | null | undefined,
  nextState: Partial<SharedTripDatabase> | null | undefined
): PushDispatchJob[] {
  if (!prevState || !nextState) return [];
  const jobs: PushDispatchJob[] = [];

  const nextTrips = Array.isArray(nextState.trips) ? nextState.trips : [];
  const nextMembers = Array.isArray(nextState.members) ? nextState.members : [];
  const prevExpenses = Array.isArray(prevState.expenses) ? prevState.expenses : [];
  const nextExpenses = Array.isArray(nextState.expenses) ? nextState.expenses : [];
  const prevRequests = Array.isArray(prevState.requests) ? prevState.requests : [];
  const nextRequests = Array.isArray(nextState.requests) ? nextState.requests : [];
  const prevPlaces = Array.isArray(prevState.places) ? prevState.places : [];
  const nextPlaces = Array.isArray(nextState.places) ? nextState.places : [];

  const memberEmailByUserId = new Map<string, string>();
  for (const m of nextMembers) {
    if (m.userId && m.profile?.email) {
      memberEmailByUserId.set(m.userId, m.profile.email.toLowerCase());
    }
  }
  const collectEmails = (userIds: string[]) =>
    userIds
      .map((uid) => memberEmailByUserId.get(uid))
      .filter((e): e is string => Boolean(e));

  // 1. New expenses or settled shares
  const prevExpMap = new Map(prevExpenses.map((e) => [e.id, e]));
  for (const exp of nextExpenses) {
    const trip = nextTrips.find((t) => t.id === exp.tripId);
    const payer = nextMembers.find((m) => m.userId === exp.paidBy)?.profile;
    const oldExp = prevExpMap.get(exp.id);

    if (!oldExp) {
      const splitList = Array.isArray(exp.splitAmong) ? exp.splitAmong : [];
      const settledSet = new Set(exp.settledBy || []);
      const targets = splitList.filter(
        (uid) => uid !== exp.paidBy && !settledSet.has(uid)
      );
      if (targets.length > 0) {
        jobs.push({
          targetUserIds: targets,
          targetEmails: collectEmails(targets),
          title: `💸 บิลใหม่: ${exp.title}`,
          body: `${payer?.displayName || "เพื่อน"} เพิ่มบิลในทริป "${trip?.title || "ทริป"}" (รวม ${Number(exp.amount || 0).toLocaleString()} ${exp.currency || "THB"})`,
          tag: `bill-new-${exp.id}`,
          url: `/?tripId=${exp.tripId}`,
        });
      }
    } else {
      const oldSettled = new Set(oldExp.settledBy || []);
      for (const uid of exp.settledBy || []) {
        if (!oldSettled.has(uid) && uid !== exp.paidBy) {
          const mem = nextMembers.find((m) => m.userId === uid)?.profile;
          jobs.push({
            targetUserIds: [exp.paidBy],
            targetEmails: collectEmails([exp.paidBy]),
            title: `✅ ${mem?.displayName || "เพื่อน"} จ่ายบิลแล้ว!`,
            body: `บิล "${exp.title}" (${trip?.title || "ทริป"}) กดอัปเดตสถานะจ่ายคืนแล้ว`,
            tag: `bill-settled-${exp.id}-${uid}`,
            url: `/?tripId=${exp.tripId}`,
          });
        }
      }
    }
  }

  // 2. Join requests
  const prevReqMap = new Map(prevRequests.map((r) => [r.id, r]));
  for (const req of nextRequests) {
    const oldReq = prevReqMap.get(req.id);
    const trip = nextTrips.find((t) => t.id === req.tripId);
    if (!oldReq && req.status === "pending") {
      const managers = nextMembers
        .filter(
          (m) =>
            m.tripId === req.tripId &&
            (m.role === "owner" || m.role === "co_owner" || m.userId === trip?.ownerId) &&
            m.userId !== req.userId
        )
        .map((m) => m.userId);
      const uniqueTargets = Array.from(
        new Set(trip?.ownerId && trip.ownerId !== req.userId ? [trip.ownerId, ...managers] : managers)
      );
      if (uniqueTargets.length > 0) {
        jobs.push({
          targetUserIds: uniqueTargets,
          targetEmails: collectEmails(uniqueTargets),
          title: `🙋 มีคำขอเข้าทริป "${trip?.title || "ทริป"}"`,
          body: `${req.profile?.displayName || "เพื่อน"} ขอเข้าร่วมทริปกับคุณ`,
          tag: `req-new-${req.id}`,
          url: `/?tripId=${req.tripId}`,
        });
      }
    } else if (oldReq && oldReq.status === "pending" && req.status === "approved") {
      jobs.push({
        targetUserIds: [req.userId],
        targetEmails: req.profile?.email ? [req.profile.email.toLowerCase()] : collectEmails([req.userId]),
        title: `🎉 ได้รับอนุมัติเข้าทริปแล้ว!`,
        body: `ยินดีต้อนรับเข้าสู่ทริป "${trip?.title || "ทริป"}"`,
        tag: `req-ok-${req.id}`,
        url: `/?tripId=${req.tripId}`,
      });
    }
  }

  // 3. New places
  const prevPlaceIds = new Set(prevPlaces.map((p) => p.id));
  for (const pl of nextPlaces) {
    if (!prevPlaceIds.has(pl.id)) {
      const trip = nextTrips.find((t) => t.id === pl.tripId);
      const targets = nextMembers
        .filter((m) => m.tripId === pl.tripId && m.userId !== pl.addedBy?.id)
        .map((m) => m.userId);
      if (targets.length > 0) {
        jobs.push({
          targetUserIds: targets,
          targetEmails: collectEmails(targets),
          title: `📍 สถานที่ใหม่: ${pl.name}`,
          body: `${pl.addedBy?.displayName || "เพื่อน"} ปักหมุดลงทริป "${trip?.title || "ทริป"}"`,
          tag: `place-${pl.id}`,
          url: `/?tripId=${pl.tripId}`,
        });
      }
    }
  }

  return jobs.slice(0, 6);
}
