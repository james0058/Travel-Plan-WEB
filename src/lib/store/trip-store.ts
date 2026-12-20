"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createEmptyTripDb, type SharedTripDatabase } from "./seed-demo";
import type {
  AccountStatus,
  ActivityLog,
  PackingItem,
  Place,
  RegisteredUser,
  Trip,
  TripExpense,
  TripInvite,
  TripMember,
  TripMemberRole,
  TripRequest,
  UserAccessTrace,
  UserProfile,
} from "@/types/trip";

const STORAGE_KEY = "puffytrip_db_v2";
const AUTH_USER_KEY = "puffytrip_auth_user_v1";
const CLIENT_ID_KEY = "puffytrip_google_client_id";

export const ADMIN_EMAILS = ["kingofgun0058@gmail.com"];

export function isAdminEmail(email?: string | null): boolean {
  if (!email) return false;
  const clean = email.trim().toLowerCase();
  return ADMIN_EMAILS.some((e) => e.toLowerCase() === clean);
}

declare global {
  interface Window {
    google?: {
      accounts?: {
        oauth2?: {
          initTokenClient: (config: {
            client_id: string;
            scope: string;
            prompt?: string;
            callback: (resp: {
              access_token?: string;
              error?: string;
              error_description?: string;
            }) => void;
          }) => {
            requestAccessToken: (opts?: { prompt?: string }) => void;
          };
        };
      };
    };
  }
}

function normalizeDb(parsed?: Partial<SharedTripDatabase> | null): SharedTripDatabase {
  const base = createEmptyTripDb();
  if (!parsed) return base;
  return {
    users: Array.isArray(parsed.users) ? parsed.users : [],
    trips: Array.isArray(parsed.trips) ? parsed.trips : [],
    members: Array.isArray(parsed.members) ? parsed.members : [],
    requests: Array.isArray(parsed.requests) ? parsed.requests : [],
    invites: Array.isArray(parsed.invites) ? parsed.invites : [],
    places: Array.isArray(parsed.places) ? parsed.places : [],
    expenses: Array.isArray(parsed.expenses) ? parsed.expenses : [],
    packingItems: Array.isArray(parsed.packingItems) ? parsed.packingItems : [],
    activityLogs: Array.isArray(parsed.activityLogs) ? parsed.activityLogs : [],
  };
}

function loadLocalDb(): SharedTripDatabase {
  if (typeof window === "undefined") return createEmptyTripDb();
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return createEmptyTripDb();
    return normalizeDb(JSON.parse(raw) as Partial<SharedTripDatabase>);
  } catch {
    return createEmptyTripDb();
  }
}

function saveLocalDb(db: SharedTripDatabase) {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(db));
}

function loadSavedAuthUser(): UserProfile | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(AUTH_USER_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as UserProfile;
    return parsed?.id && parsed?.email ? parsed : null;
  } catch {
    return null;
  }
}

function appendLog(
  logs: ActivityLog[],
  entry: Omit<ActivityLog, "id" | "createdAt">
): ActivityLog[] {
  const next: ActivityLog = {
    ...entry,
    id: crypto.randomUUID(),
    createdAt: new Date().toISOString(),
  };
  return [next, ...logs].slice(0, 120);
}

function upsertUserRecord(
  users: RegisteredUser[],
  profile: UserProfile,
  incrementLogin: boolean
): RegisteredUser[] {
  const nowIso = new Date().toISOString();
  const emailLower = profile.email.toLowerCase();
  const role = isAdminEmail(profile.email) ? "admin" : "user";
  const idx = users.findIndex(
    (u) => u.id === profile.id || u.email.toLowerCase() === emailLower
  );

  if (idx >= 0) {
    const existing = users[idx];
    const updated: RegisteredUser = {
      ...existing,
      ...profile,
      role,
      status: role === "admin" ? "active" : existing.status || "active",
      lastLoginAt: incrementLogin ? nowIso : existing.lastLoginAt || nowIso,
      loginCount: incrementLogin
        ? (existing.loginCount || 1) + 1
        : existing.loginCount || 1,
    };
    const copy = [...users];
    copy[idx] = updated;
    return copy;
  }

  return [
    {
      ...profile,
      role,
      status: "active",
      firstSeenAt: nowIso,
      lastLoginAt: nowIso,
      loginCount: 1,
    },
    ...users,
  ];
}

function cascadeDeleteTripState(
  prev: SharedTripDatabase,
  tripId: string,
  actor: UserProfile
): SharedTripDatabase {
  const target = prev.trips.find((t) => t.id === tripId);
  return {
    ...prev,
    trips: prev.trips.filter((t) => t.id !== tripId),
    members: prev.members.filter((m) => m.tripId !== tripId),
    requests: prev.requests.filter((r) => r.tripId !== tripId),
    invites: prev.invites.filter((i) => i.tripId !== tripId),
    places: prev.places.filter((p) => p.tripId !== tripId),
    expenses: prev.expenses.filter((e) => e.tripId !== tripId),
    packingItems: prev.packingItems.filter((pk) => pk.tripId !== tripId),
    activityLogs: appendLog(prev.activityLogs, {
      action: "delete_trip",
      actorEmail: actor.email,
      actorName: actor.displayName,
      detail: `ลบทริป "${target?.title || tripId}"`,
    }),
  };
}

export function getUserTripRole(
  trip: Trip,
  members: TripMember[],
  user: UserProfile | null
): TripMemberRole | null {
  if (!user) return null;
  const userEmail = user.email.toLowerCase();
  if (trip.ownerId === user.id) return "owner";
  const matched = members.find(
    (m) =>
      m.tripId === trip.id &&
      (m.userId === user.id || m.profile.email.toLowerCase() === userEmail)
  );
  return matched ? matched.role : null;
}

export function isUserTripOwner(
  trip: Trip,
  members: TripMember[],
  user: UserProfile | null
): boolean {
  return getUserTripRole(trip, members, user) === "owner";
}

export function isUserTripMember(
  trip: Trip,
  members: TripMember[],
  user: UserProfile | null
): boolean {
  return getUserTripRole(trip, members, user) !== null;
}

export function useTripAppStore() {
  const [db, setDb] = useState<SharedTripDatabase>(() => createEmptyTripDb());
  const [ready, setReady] = useState(false);
  const [todayUtcMs, setTodayUtcMs] = useState<number | null>(null);
  const [currentUser, setCurrentUser] = useState<UserProfile | null>(null);
  const [isSigningOut, setIsSigningOut] = useState(false);
  const [googleClientId, setGoogleClientIdState] = useState<string>(
    () => process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID || ""
  );
  const revisionRef = useRef<number>(0);
  const loginEpochRef = useRef<number>(0);

  const pushSharedState = useCallback(async (nextDb: SharedTripDatabase) => {
    try {
      const res = await fetch("/api/state", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          baseRevision: revisionRef.current,
          state: nextDb,
        }),
      });
      if (res.ok) {
        const data = (await res.json()) as { revision?: number };
        if (typeof data.revision === "number") {
          revisionRef.current = data.revision;
        }
      }
    } catch {
      // Offline fallback
    }
  }, []);

  const acceptPendingEmailInvites = useCallback(
    (user: UserProfile, sourceDb: SharedTripDatabase): SharedTripDatabase => {
      const emailLower = user.email.toLowerCase();
      const matchingInvites = sourceDb.invites.filter(
        (i) =>
          i.status === "pending" && i.invitedEmail.toLowerCase() === emailLower
      );
      if (matchingInvites.length === 0) return sourceDb;

      const nextMembers = [...sourceDb.members];
      for (const inv of matchingInvites) {
        const exists = nextMembers.some(
          (m) =>
            m.tripId === inv.tripId &&
            (m.userId === user.id ||
              m.profile.email.toLowerCase() === emailLower)
        );
        if (!exists) {
          nextMembers.push({
            id: crypto.randomUUID(),
            tripId: inv.tripId,
            userId: user.id,
            role: "member",
            joinedAt: new Date().toISOString(),
            profile: user,
          });
        }
      }
      const nextInvites = sourceDb.invites.map((i) =>
        i.invitedEmail.toLowerCase() === emailLower
          ? { ...i, status: "accepted" as const }
          : i
      );
      return { ...sourceDb, members: nextMembers, invites: nextInvites };
    },
    []
  );

  const clearClientSession = useCallback(() => {
    setCurrentUser(null);
    setDb(createEmptyTripDb());
    if (typeof window !== "undefined") {
      window.localStorage.removeItem(AUTH_USER_KEY);
      document.cookie = "puffytrip_session=; path=/; max-age=0";
    }
  }, []);

  const refreshRemoteState = useCallback(async () => {
    try {
      const res = await fetch("/api/state", {
        cache: "no-store",
        credentials: "same-origin",
      });
      if (res.status === 401) {
        clearClientSession();
        return;
      }
      if (!res.ok) return;
      const data = (await res.json()) as {
        revision?: number;
        state?: Partial<SharedTripDatabase> | null;
      };
      if (data.state && Array.isArray(data.state.trips)) {
        revisionRef.current = data.revision || 0;
        const next = normalizeDb(data.state);
        saveLocalDb(next);
        setDb(next);
      }
    } catch {
      // Ignore transient error
    }
  }, [clearClientSession]);

  useEffect(() => {
    let cancelled = false;
    Promise.resolve().then(async () => {
      if (cancelled) return;
      const now = new Date();
      setTodayUtcMs(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()));

      const savedUser = loadSavedAuthUser();
      if (savedUser) {
        setCurrentUser(savedUser);
      }

      const envClientId = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID || "";
      const cachedClientId = window.localStorage.getItem(CLIENT_ID_KEY) || "";
      if (envClientId) {
        setGoogleClientIdState(envClientId);
        window.localStorage.setItem(CLIENT_ID_KEY, envClientId);
      } else if (cachedClientId) {
        setGoogleClientIdState(cachedClientId);
      }
      fetch("/api/auth/config")
        .then((r) => r.json())
        .then((d: { clientId?: string }) => {
          if (!cancelled && d?.clientId) {
            setGoogleClientIdState(d.clientId);
            window.localStorage.setItem(CLIENT_ID_KEY, d.clientId);
          }
        })
        .catch(() => {});

      let currentDb = loadLocalDb();
      if (savedUser) {
        let sessionExpired = false;
        const reqEpoch = loginEpochRef.current;
        try {
          const res = await fetch("/api/state", {
            cache: "no-store",
            credentials: "same-origin",
          });
          if (res.status === 401 && !cancelled && reqEpoch === loginEpochRef.current) {
            sessionExpired = true;
            clearClientSession();
          } else if (res.ok && !cancelled) {
            const data = (await res.json()) as {
              revision?: number;
              state?: Partial<SharedTripDatabase> | null;
            };
            if (data.state && Array.isArray(data.state.trips)) {
              revisionRef.current = data.revision || 0;
              currentDb = normalizeDb(data.state);
            }
          }
        } catch {
          // Stay on local cache if offline
        }

        if (!sessionExpired) {
          const beforeUsersLen = currentDb.users.length;
          const ensuredUsers = upsertUserRecord(currentDb.users, savedUser, false);
          let mutated = ensuredUsers.length !== beforeUsersLen;
          currentDb = { ...currentDb, users: ensuredUsers };

          const acceptedDb = acceptPendingEmailInvites(savedUser, currentDb);
          if (acceptedDb !== currentDb) {
            currentDb = acceptedDb;
            mutated = true;
          }
          if (mutated) {
            void pushSharedState(currentDb);
          }
          saveLocalDb(currentDb);
          if (!cancelled) setDb(currentDb);
        }
      }

      if (!cancelled) setReady(true);
    });

    const interval = window.setInterval(async () => {
      if (document.visibilityState !== "visible") return;
      const activeUser = loadSavedAuthUser();
      if (!activeUser) return;
      const reqEpoch = loginEpochRef.current;
      try {
        const res = await fetch("/api/state", {
          cache: "no-store",
          credentials: "same-origin",
        });
        if (res.status === 401) {
          if (reqEpoch === loginEpochRef.current) {
            clearClientSession();
          }
          return;
        }
        if (!res.ok) return;
        const data = (await res.json()) as {
          revision?: number;
          state?: Partial<SharedTripDatabase> | null;
        };
        if (
          data.state &&
          typeof data.revision === "number" &&
          data.revision > revisionRef.current
        ) {
          revisionRef.current = data.revision;
          const next = normalizeDb(data.state);
          saveLocalDb(next);
          setDb(next);
        }
      } catch {
        // Ignore poll error
      }
    }, 8000);

    return () => {
      cancelled = true;
      window.clearInterval(interval);
    };
  }, [acceptPendingEmailInvites, clearClientSession, pushSharedState]);

  useEffect(() => {
    if (!currentUser || typeof window === "undefined") return;
    const recordPageVisit = () => {
      const pageUrl = `${window.location.pathname}${window.location.search}`.slice(0, 300) || "/";
      const dedupeKey = `${currentUser.email.toLowerCase()}:${pageUrl}`;
      const now = Date.now();
      try {
        const raw = window.sessionStorage.getItem("puffytrip_last_pv");
        if (raw) {
          const prev = JSON.parse(raw) as { key?: string; at?: number };
          if (prev.key === dedupeKey && now - Number(prev.at || 0) < 60_000) {
            return;
          }
        }
        window.sessionStorage.setItem(
          "puffytrip_last_pv",
          JSON.stringify({ key: dedupeKey, at: now })
        );
      } catch {
        // Ignore sessionStorage error
      }
      void fetch("/api/activity-logs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({
          log: {
            id:
              typeof crypto !== "undefined" && crypto.randomUUID
                ? crypto.randomUUID()
                : `pv_${now}`,
            action: "page_view",
            actorEmail: currentUser.email,
            actorName: currentUser.displayName,
            url: pageUrl,
            method: "GET",
            statusCode: 200,
            detail: `เปิดหน้า ${pageUrl}`,
            createdAt: new Date(now).toISOString(),
          },
        }),
      }).catch(() => {});
    };

    recordPageVisit();
    window.addEventListener("popstate", recordPageVisit);
    return () => {
      window.removeEventListener("popstate", recordPageVisit);
    };
  }, [currentUser]);

  const updateDb = useCallback(
    (updater: (prev: SharedTripDatabase) => SharedTripDatabase) => {
      setDb((prev) => {
        const next = updater(prev);
        saveLocalDb(next);
        void pushSharedState(next);
        return next;
      });
    },
    [pushSharedState]
  );

  const loginWithGoogleOAuth = useCallback(async (): Promise<UserProfile> => {
    const clientId =
      googleClientId ||
      (typeof window !== "undefined"
        ? window.localStorage.getItem(CLIENT_ID_KEY) || ""
        : "") ||
      process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID ||
      "";

    if (!clientId) {
      throw new Error("ยังไม่ได้ตั้งค่า Google Client ID");
    }

    if (typeof window === "undefined" || !window.google?.accounts?.oauth2) {
      throw new Error(
        "Google Identity Services SDK ยังโหลดไม่เสร็จ กรุณาลองใหม่อีกครั้ง"
      );
    }

    return new Promise((resolve, reject) => {
      try {
        const client = window.google!.accounts!.oauth2!.initTokenClient({
          client_id: clientId,
          scope: "openid email profile",
          prompt: "select_account",
          callback: async (tokenResponse) => {
            if (tokenResponse.error) {
              reject(
                new Error(tokenResponse.error_description || tokenResponse.error)
              );
              return;
            }
            if (tokenResponse.access_token) {
              try {
                const sessionRes = await fetch("/api/auth/session", {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  credentials: "same-origin",
                  body: JSON.stringify({ accessToken: tokenResponse.access_token }),
                });
                const sessionData = (await sessionRes.json().catch(() => ({}))) as {
                  ok?: boolean;
                  error?: string;
                  user?: UserProfile;
                };
                if (!sessionRes.ok || !sessionData.user) {
                  throw new Error(
                    sessionData.error || "ไม่สามารถยืนยันตัวตนกับ Google ได้"
                  );
                }
                const userProfile = sessionData.user;

                loginEpochRef.current += 1;
                setIsSigningOut(false);
                window.localStorage.setItem(
                  AUTH_USER_KEY,
                  JSON.stringify(userProfile)
                );
                document.cookie = `puffytrip_session=true; path=/; max-age=${60 * 60 * 24 * 30}`;

                let loadedDb = loadLocalDb();
                try {
                  const stateRes = await fetch("/api/state", {
                    cache: "no-store",
                    credentials: "same-origin",
                  });
                  if (stateRes.ok) {
                    const stateData = (await stateRes.json()) as {
                      revision?: number;
                      state?: Partial<SharedTripDatabase> | null;
                    };
                    if (stateData.state && Array.isArray(stateData.state.trips)) {
                      revisionRef.current = stateData.revision || 0;
                      loadedDb = normalizeDb(stateData.state);
                    }
                  }
                } catch {
                  // Ignore network error
                }

                const withUser = {
                  ...loadedDb,
                  users: upsertUserRecord(loadedDb.users, userProfile, true),
                  activityLogs: appendLog(loadedDb.activityLogs, {
                    action: "login",
                    actorEmail: userProfile.email,
                    actorName: userProfile.displayName,
                    detail: "เข้าสู่ระบบด้วย Google",
                  }),
                };
                const updatedDb = acceptPendingEmailInvites(userProfile, withUser);
                saveLocalDb(updatedDb);
                setDb(updatedDb);
                setCurrentUser(userProfile);
                void pushSharedState(updatedDb);
                resolve(userProfile);
              } catch (err) {
                reject(err);
              }
            }
          },
        });
        client.requestAccessToken({ prompt: "select_account" });
      } catch (err) {
        reject(err);
      }
    });
  }, [acceptPendingEmailInvites, googleClientId, pushSharedState]);

  const signOut = useCallback(async () => {
    setIsSigningOut(true);
    loginEpochRef.current += 1;
    await fetch("/api/auth/session", {
      method: "DELETE",
      credentials: "same-origin",
    }).catch(() => {});
    clearClientSession();
  }, [clearClientSession]);

  const createTrip = useCallback(
    (input: {
      title: string;
      description: string;
      startDate: string;
      endDate: string;
      countries: string[];
      coverGifUrl?: string;
      currency?: string;
    }): Trip => {
      if (!currentUser) {
        throw new Error("กรุณาเข้าสู่ระบบด้วย Google ก่อน");
      }
      const id = crypto.randomUUID();
      const inviteCode = Math.random().toString(36).substring(2, 8).toUpperCase();
      const newTrip: Trip = {
        id,
        title: input.title,
        description: input.description,
        startDate: input.startDate,
        endDate: input.endDate,
        countries: input.countries.length ? input.countries : ["TH"],
        coverGifUrl: input.coverGifUrl,
        inviteCode,
        ownerId: currentUser.id,
        currency: input.currency || "THB",
        createdAt: new Date().toISOString(),
      };
      const ownerMember: TripMember = {
        id: crypto.randomUUID(),
        tripId: id,
        userId: currentUser.id,
        role: "owner",
        joinedAt: new Date().toISOString(),
        profile: currentUser,
      };
      updateDb((prev) => ({
        ...prev,
        trips: [newTrip, ...prev.trips],
        members: [...prev.members, ownerMember],
        activityLogs: appendLog(prev.activityLogs, {
          action: "create_trip",
          actorEmail: currentUser.email,
          actorName: currentUser.displayName,
          detail: `สร้างทริป "${newTrip.title}"`,
        }),
      }));
      return newTrip;
    },
    [currentUser, updateDb]
  );

  const updateTrip = useCallback(
    (tripId: string, patch: Partial<Trip>) => {
      updateDb((prev) => {
        const target = prev.trips.find((t) => t.id === tripId);
        if (!target) return prev;
        const nextTitle = patch.title || target.title;
        return {
          ...prev,
          trips: prev.trips.map((t) => (t.id === tripId ? { ...t, ...patch } : t)),
          activityLogs: currentUser
            ? appendLog(prev.activityLogs, {
                action: "edit_trip",
                actorEmail: currentUser.email,
                actorName: currentUser.displayName,
                detail: `แก้ไขข้อมูลทริป "${nextTitle}"`,
              })
            : prev.activityLogs,
        };
      });
    },
    [currentUser, updateDb]
  );

  const deleteTripAsAdmin = useCallback(
    (tripId: string) => {
      if (!currentUser || !isAdminEmail(currentUser.email)) return;
      updateDb((prev) => cascadeDeleteTripState(prev, tripId, currentUser));
    },
    [currentUser, updateDb]
  );

  const deleteTripAsOwner = useCallback(
    (tripId: string) => {
      if (!currentUser) return;
      updateDb((prev) => {
        const target = prev.trips.find((t) => t.id === tripId);
        if (!target || !isUserTripOwner(target, prev.members, currentUser)) {
          return prev;
        }
        return cascadeDeleteTripState(prev, tripId, currentUser);
      });
    },
    [currentUser, updateDb]
  );

  const setUserAccountStatus = useCallback(
    (userId: string, status: AccountStatus) => {
      if (!currentUser || !isAdminEmail(currentUser.email)) return;
      updateDb((prev) => {
        const target = prev.users.find((u) => u.id === userId);
        if (!target || target.role === "admin") return prev;
        return {
          ...prev,
          users: prev.users.map((u) =>
            u.id === userId ? { ...u, status } : u
          ),
          activityLogs: appendLog(prev.activityLogs, {
            action: "account_status",
            actorEmail: currentUser.email,
            actorName: currentUser.displayName,
            detail: `${status === "suspended" ? "ระงับบัญชี" : "เปิดใช้งานบัญชี"} ${target.email}`,
          }),
        };
      });
    },
    [currentUser, updateDb]
  );

  const addPlace = useCallback(
    (place: Omit<Place, "id" | "addedBy" | "voterIds" | "createdAt">) => {
      if (!currentUser) throw new Error("กรุณาเข้าสู่ระบบด้วย Google ก่อน");
      const newPlace: Place = {
        ...place,
        id: crypto.randomUUID(),
        addedBy: currentUser,
        voterIds: [],
        createdAt: new Date().toISOString(),
      };
      updateDb((prev) => ({
        ...prev,
        places: [...prev.places, newPlace],
        trips: prev.trips.map((t) =>
          t.id === place.tripId && !t.countries.includes(place.countryCode)
            ? { ...t, countries: [...t.countries, place.countryCode] }
            : t
        ),
        activityLogs: appendLog(prev.activityLogs, {
          action: "add_place",
          actorEmail: currentUser.email,
          actorName: currentUser.displayName,
          detail: `ปักหมุด "${newPlace.name}"`,
        }),
      }));
      return newPlace;
    },
    [currentUser, updateDb]
  );

  const updatePlace = useCallback(
    (placeId: string, patch: Partial<Place>) => {
      updateDb((prev) => {
        const target = prev.places.find((p) => p.id === placeId);
        if (!target) return prev;
        const nextName = patch.name || target.name;
        return {
          ...prev,
          places: prev.places.map((p) =>
            p.id === placeId ? { ...p, ...patch } : p
          ),
          activityLogs: currentUser
            ? appendLog(prev.activityLogs, {
                action: "update_place",
                actorEmail: currentUser.email,
                actorName: currentUser.displayName,
                detail: `แก้ไขสถานที่ "${nextName}"`,
              })
            : prev.activityLogs,
        };
      });
    },
    [currentUser, updateDb]
  );

  const deletePlace = useCallback(
    (placeId: string) => {
      updateDb((prev) => {
        const target = prev.places.find((p) => p.id === placeId);
        if (!target) return prev;
        return {
          ...prev,
          places: prev.places.filter((p) => p.id !== placeId),
          activityLogs: currentUser
            ? appendLog(prev.activityLogs, {
                action: "delete_place",
                actorEmail: currentUser.email,
                actorName: currentUser.displayName,
                detail: `ลบสถานที่ "${target.name}"`,
              })
            : prev.activityLogs,
        };
      });
    },
    [currentUser, updateDb]
  );

  const togglePlaceVote = useCallback(
    (placeId: string) => {
      if (!currentUser) return;
      updateDb((prev) => {
        const target = prev.places.find((p) => p.id === placeId);
        if (!target) return prev;
        const voted = target.voterIds.includes(currentUser.id);
        return {
          ...prev,
          places: prev.places.map((p) => {
            if (p.id !== placeId) return p;
            return {
              ...p,
              voterIds: voted
                ? p.voterIds.filter((id) => id !== currentUser.id)
                : [...p.voterIds, currentUser.id],
            };
          }),
          activityLogs: appendLog(prev.activityLogs, {
            action: "vote_place",
            actorEmail: currentUser.email,
            actorName: currentUser.displayName,
            detail: `${voted ? "เอาหัวใจออก" : "กดถูกใจ"} "${target.name}"`,
          }),
        };
      });
    },
    [currentUser, updateDb]
  );

  const sendJoinRequest = useCallback(
    (tripId: string, message?: string) => {
      if (!currentUser) return;
      updateDb((prev) => {
        const alreadyMember = prev.members.some(
          (m) => m.tripId === tripId && m.userId === currentUser.id
        );
        if (alreadyMember) return prev;
        const existingReq = prev.requests.find(
          (r) => r.tripId === tripId && r.userId === currentUser.id
        );
        if (existingReq) {
          return {
            ...prev,
            requests: prev.requests.map((r) =>
              r.id === existingReq.id ? { ...r, status: "pending", message } : r
            ),
          };
        }
        const req: TripRequest = {
          id: crypto.randomUUID(),
          tripId,
          userId: currentUser.id,
          status: "pending",
          message: message || "",
          createdAt: new Date().toISOString(),
          profile: currentUser,
        };
        const trip = prev.trips.find((t) => t.id === tripId);
        return {
          ...prev,
          requests: [...prev.requests, req],
          activityLogs: appendLog(prev.activityLogs, {
            action: "join_request",
            actorEmail: currentUser.email,
            actorName: currentUser.displayName,
            detail: `ส่งคำขอเข้าทริป "${trip?.title || tripId}"`,
          }),
        };
      });
    },
    [currentUser, updateDb]
  );

  const respondJoinRequest = useCallback(
    (requestId: string, decision: "approved" | "rejected") => {
      if (!currentUser) return;
      updateDb((prev) => {
        const target = prev.requests.find((r) => r.id === requestId);
        if (!target) return prev;
        const nextRequests = prev.requests.map((r) =>
          r.id === requestId ? { ...r, status: decision } : r
        );
        let nextMembers = prev.members;
        if (
          decision === "approved" &&
          !prev.members.some(
            (m) =>
              m.tripId === target.tripId &&
              (m.userId === target.userId ||
                m.profile.email.toLowerCase() ===
                  target.profile.email.toLowerCase())
          )
        ) {
          nextMembers = [
            ...prev.members,
            {
              id: crypto.randomUUID(),
              tripId: target.tripId,
              userId: target.userId,
              role: "member",
              joinedAt: new Date().toISOString(),
              profile: target.profile,
            },
          ];
        }
        return {
          ...prev,
          requests: nextRequests,
          members: nextMembers,
          activityLogs: appendLog(prev.activityLogs, {
            action: "approve_member",
            actorEmail: currentUser.email,
            actorName: currentUser.displayName,
            detail: `${decision === "approved" ? "อนุมัติ" : "ปฏิเสธ"} ${target.profile.email}`,
          }),
        };
      });
    },
    [currentUser, updateDb]
  );

  const updateTripMemberRole = useCallback(
    (tripId: string, memberId: string, nextRole: TripMemberRole) => {
      if (!currentUser) return;
      updateDb((prev) => {
        const trip = prev.trips.find((t) => t.id === tripId);
        if (!trip) return prev;
        const actorRole = getUserTripRole(trip, prev.members, currentUser);
        if (actorRole !== "owner" && actorRole !== "co_owner") return prev;

        const target = prev.members.find(
          (m) => m.id === memberId && m.tripId === tripId
        );
        if (!target || target.role === "owner") return prev;

        if (nextRole === "owner") {
          if (actorRole !== "owner") return prev;
          return {
            ...prev,
            trips: prev.trips.map((t) =>
              t.id === tripId ? { ...t, ownerId: target.userId } : t
            ),
            members: prev.members.map((m) => {
              if (m.tripId !== tripId) return m;
              if (m.id === memberId) return { ...m, role: "owner" };
              if (m.role === "owner") return { ...m, role: "co_owner" };
              return m;
            }),
            activityLogs: appendLog(prev.activityLogs, {
              action: "member_role",
              actorEmail: currentUser.email,
              actorName: currentUser.displayName,
              detail: `โอนหัวหน้าทริป "${trip.title}" ให้ ${target.profile.email}`,
            }),
          };
        }

        if (actorRole === "co_owner" && nextRole === "co_owner") {
          return prev;
        }

        return {
          ...prev,
          members: prev.members.map((m) =>
            m.id === memberId && m.tripId === tripId
              ? { ...m, role: nextRole }
              : m
          ),
          activityLogs: appendLog(prev.activityLogs, {
            action: "member_role",
            actorEmail: currentUser.email,
            actorName: currentUser.displayName,
            detail: `เปลี่ยนสิทธิ์ ${target.profile.email} เป็น ${nextRole} ในทริป "${trip.title}"`,
          }),
        };
      });
    },
    [currentUser, updateDb]
  );

  const removeTripMember = useCallback(
    (tripId: string, memberId: string) => {
      if (!currentUser) return;
      updateDb((prev) => {
        const trip = prev.trips.find((t) => t.id === tripId);
        if (!trip) return prev;
        const actorRole = getUserTripRole(trip, prev.members, currentUser);
        if (actorRole !== "owner" && actorRole !== "co_owner") return prev;

        const target = prev.members.find(
          (m) => m.id === memberId && m.tripId === tripId
        );
        if (!target || target.role === "owner") return prev;
        if (actorRole === "co_owner" && target.role === "co_owner") return prev;

        return {
          ...prev,
          members: prev.members.filter(
            (m) => !(m.tripId === tripId && m.id === memberId)
          ),
          requests: prev.requests.filter(
            (r) =>
              !(
                r.tripId === tripId &&
                (r.userId === target.userId ||
                  r.profile.email.toLowerCase() ===
                    target.profile.email.toLowerCase())
              )
          ),
          activityLogs: appendLog(prev.activityLogs, {
            action: "member_role",
            actorEmail: currentUser.email,
            actorName: currentUser.displayName,
            detail: `นำ ${target.profile.email} ออกจากทริป "${trip.title}"`,
          }),
        };
      });
    },
    [currentUser, updateDb]
  );

  const sendDirectInvite = useCallback(
    (tripId: string, email: string) => {
      if (!currentUser) return;
      const cleanEmail = email.trim().toLowerCase();
      if (!cleanEmail) return;
      updateDb((prev) => {
        const trip = prev.trips.find((t) => t.id === tripId);
        const invite: TripInvite = {
          id: crypto.randomUUID(),
          tripId,
          invitedEmail: cleanEmail,
          invitedBy: currentUser.id,
          status: "pending",
          createdAt: new Date().toISOString(),
        };
        return {
          ...prev,
          invites: [
            ...prev.invites.filter(
              (i) => !(i.tripId === tripId && i.invitedEmail === cleanEmail)
            ),
            invite,
          ],
          activityLogs: appendLog(prev.activityLogs, {
            action: "invite_member",
            actorEmail: currentUser.email,
            actorName: currentUser.displayName,
            detail: `ส่งคำเชิญ ${cleanEmail} เข้าทริป "${trip?.title || tripId}"`,
          }),
        };
      });
    },
    [currentUser, updateDb]
  );

  const addExpense = useCallback(
    (input: Omit<TripExpense, "id" | "createdAt">) => {
      const exp: TripExpense = {
        ...input,
        id: crypto.randomUUID(),
        createdAt: new Date().toISOString(),
      };
      updateDb((prev) => ({
        ...prev,
        expenses: [exp, ...prev.expenses],
        activityLogs: currentUser
          ? appendLog(prev.activityLogs, {
              action: "add_expense",
              actorEmail: currentUser.email,
              actorName: currentUser.displayName,
              detail: `สร้างบิล "${exp.title}" (${exp.amount.toLocaleString()} ${exp.currency})`,
            })
          : prev.activityLogs,
      }));
    },
    [currentUser, updateDb]
  );

  const updateExpense = useCallback(
    (expenseId: string, patch: Partial<TripExpense>) => {
      updateDb((prev) => {
        const target = prev.expenses.find((e) => e.id === expenseId);
        if (!target) return prev;
        return {
          ...prev,
          expenses: prev.expenses.map((e) =>
            e.id === expenseId ? { ...e, ...patch } : e
          ),
          activityLogs: currentUser
            ? appendLog(prev.activityLogs, {
                action: "update_expense",
                actorEmail: currentUser.email,
                actorName: currentUser.displayName,
                detail: `แก้ไขบิล "${patch.title || target.title}"`,
              })
            : prev.activityLogs,
        };
      });
    },
    [currentUser, updateDb]
  );

  const toggleExpenseSettled = useCallback(
    (expenseId: string, userId: string) => {
      updateDb((prev) => {
        const target = prev.expenses.find((e) => e.id === expenseId);
        if (!target || target.paidBy === userId) return prev;
        const wasSettled = (target.settledBy || []).includes(userId);
        const actor =
          currentUser ||
          prev.users.find((u) => u.id === userId) ||
          prev.members.find((m) => m.userId === userId)?.profile;
        return {
          ...prev,
          expenses: prev.expenses.map((e) => {
            if (e.id !== expenseId || e.paidBy === userId) return e;
            const current = new Set(e.settledBy || []);
            const nextSettledAt = { ...(e.settledAt || {}) };
            if (current.has(userId)) {
              current.delete(userId);
              delete nextSettledAt[userId];
            } else {
              current.add(userId);
              nextSettledAt[userId] = new Date().toISOString();
            }
            return { ...e, settledBy: Array.from(current), settledAt: nextSettledAt };
          }),
          activityLogs: actor
            ? appendLog(prev.activityLogs, {
                action: "settle_expense",
                actorEmail: actor.email,
                actorName: actor.displayName,
                detail: `${wasSettled ? "ยกเลิกสถานะจ่ายบิล" : "แจ้งจ่ายบิลแล้ว"} "${target.title}"`,
              })
            : prev.activityLogs,
        };
      });
    },
    [currentUser, updateDb]
  );

  const deleteExpense = useCallback(
    (expenseId: string) => {
      updateDb((prev) => {
        const target = prev.expenses.find((e) => e.id === expenseId);
        if (!target) return prev;
        return {
          ...prev,
          expenses: prev.expenses.filter((e) => e.id !== expenseId),
          activityLogs: currentUser
            ? appendLog(prev.activityLogs, {
                action: "delete_expense",
                actorEmail: currentUser.email,
                actorName: currentUser.displayName,
                detail: `ลบบิล "${target.title}"`,
              })
            : prev.activityLogs,
        };
      });
    },
    [currentUser, updateDb]
  );

  const addPackingItem = useCallback(
    (input: Omit<PackingItem, "id" | "createdBy">) => {
      if (!currentUser) return;
      const item: PackingItem = {
        ...input,
        id: crypto.randomUUID(),
        createdBy: currentUser.id,
      };
      updateDb((prev) => ({
        ...prev,
        packingItems: [...prev.packingItems, item],
        activityLogs: appendLog(prev.activityLogs, {
          action: "add_packing",
          actorEmail: currentUser.email,
          actorName: currentUser.displayName,
          detail: `เพิ่มของเตรียม "${item.title}"`,
        }),
      }));
    },
    [currentUser, updateDb]
  );

  const togglePackingItem = useCallback(
    (itemId: string) => {
      updateDb((prev) => {
        const target = prev.packingItems.find((i) => i.id === itemId);
        if (!target) return prev;
        const nextChecked = !target.isChecked;
        return {
          ...prev,
          packingItems: prev.packingItems.map((i) =>
            i.id === itemId ? { ...i, isChecked: nextChecked } : i
          ),
          activityLogs: currentUser
            ? appendLog(prev.activityLogs, {
                action: "toggle_packing",
                actorEmail: currentUser.email,
                actorName: currentUser.displayName,
                detail: `${nextChecked ? "เตรียมแล้ว" : "เอาเครื่องหมายเตรียมออก"} "${target.title}"`,
              })
            : prev.activityLogs,
        };
      });
    },
    [currentUser, updateDb]
  );

  const deletePackingItem = useCallback(
    (itemId: string) => {
      updateDb((prev) => {
        const target = prev.packingItems.find((i) => i.id === itemId);
        if (!target) return prev;
        return {
          ...prev,
          packingItems: prev.packingItems.filter((i) => i.id !== itemId),
          activityLogs: currentUser
            ? appendLog(prev.activityLogs, {
                action: "delete_packing",
                actorEmail: currentUser.email,
                actorName: currentUser.displayName,
                detail: `ลบของเตรียม "${target.title}"`,
              })
            : prev.activityLogs,
        };
      });
    },
    [currentUser, updateDb]
  );

  const fetchActivityLogs = useCallback(
    async (opts?: { email?: string; limit?: number; countsOnly?: boolean; lite?: boolean }) => {
      const qs = new URLSearchParams();
      if (opts?.email) qs.set("email", opts.email.trim().toLowerCase());
      if (typeof opts?.limit === "number") qs.set("limit", String(opts.limit));
      if (opts?.countsOnly) qs.set("countsOnly", "1");
      if (opts?.lite) qs.set("lite", "1");
      const res = await fetch(`/api/activity-logs?${qs.toString()}`, {
        cache: "no-store",
      });
      if (!res.ok) {
        throw new Error("ไม่สามารถโหลดประวัติกิจกรรมได้");
      }
      return (await res.json()) as {
        ok: boolean;
        logs: ActivityLog[];
        userCounts: Record<string, number>;
        totalCount: number;
        maxPerUser: number;
        accessTraces?: UserAccessTrace[];
      };
    },
    []
  );

  const clearActivityLogs = useCallback(
    async (opts: {
      mode: "user" | "older_than" | "all" | "anon";
      email?: string;
      olderThanDays?: number;
    }) => {
      if (!currentUser || !isAdminEmail(currentUser.email)) {
        throw new Error("สำหรับผู้ดูแลระบบเท่านั้น");
      }
      const res = await fetch("/api/activity-logs", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          adminEmail: currentUser.email,
          mode: opts.mode,
          email: opts.email,
          olderThanDays: opts.olderThanDays,
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        error?: string;
        deletedCount?: number;
        remainingCount?: number;
        userCounts?: Record<string, number>;
        totalCount?: number;
        maxPerUser?: number;
      };
      if (!res.ok || !data.ok) {
        throw new Error(data.error || "ล้างประวัติกิจกรรมไม่สำเร็จ");
      }

      const targetLower = opts.email?.trim().toLowerCase();
      const cutoffIso =
        opts.olderThanDays && opts.olderThanDays > 0
          ? new Date(Date.now() - opts.olderThanDays * 86_400_000).toISOString()
          : "";

      setDb((prev) => {
        let nextLogs = prev.activityLogs || [];
        if (opts.mode === "all") {
          nextLogs = [];
        } else if (opts.mode === "older_than" && cutoffIso) {
          nextLogs = nextLogs.filter((l) => (l.createdAt || "") >= cutoffIso);
        } else if (opts.mode === "user" && targetLower) {
          nextLogs = cutoffIso
            ? nextLogs.filter(
                (l) =>
                  l.actorEmail.toLowerCase() !== targetLower ||
                  (l.createdAt || "") >= cutoffIso
              )
            : nextLogs.filter((l) => l.actorEmail.toLowerCase() !== targetLower);
        }
        const nextDb = { ...prev, activityLogs: nextLogs };
        saveLocalDb(nextDb);
        return nextDb;
      });

      return data;
    },
    [currentUser]
  );

  const isAdmin = isAdminEmail(currentUser?.email);
  const currentUserRecord = currentUser
    ? db.users.find(
        (u) =>
          u.id === currentUser.id ||
          u.email.toLowerCase() === currentUser.email.toLowerCase()
      )
    : undefined;
  const isSuspended = !isAdmin && currentUserRecord?.status === "suspended";

  return {
    ready,
    todayUtcMs,
    currentUser,
    isSigningOut,
    isAdmin,
    isSuspended,
    googleClientId,
    db,
    refreshRemoteState,
    fetchActivityLogs,
    clearActivityLogs,
    loginWithGoogleOAuth,
    signOut,
    createTrip,
    updateTrip,
    deleteTripAsAdmin,
    deleteTripAsOwner,
    setUserAccountStatus,
    addPlace,
    updatePlace,
    deletePlace,
    togglePlaceVote,
    sendJoinRequest,
    respondJoinRequest,
    updateTripMemberRole,
    removeTripMember,
    sendDirectInvite,
    addExpense,
    updateExpense,
    toggleExpenseSettled,
    deleteExpense,
    addPackingItem,
    togglePackingItem,
    deletePackingItem,
  };
}
