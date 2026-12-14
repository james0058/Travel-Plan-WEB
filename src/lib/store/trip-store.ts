"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createEmptyTripDb, type SharedTripDatabase } from "./seed-demo";
import type {
  PackingItem,
  Place,
  Trip,
  TripExpense,
  TripInvite,
  TripMember,
  TripRequest,
  UserProfile,
} from "@/types/trip";

const STORAGE_KEY = "puffytrip_db_v2";
const AUTH_USER_KEY = "puffytrip_auth_user_v1";
const CLIENT_ID_KEY = "puffytrip_google_client_id";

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

function loadLocalDb(): SharedTripDatabase {
  if (typeof window === "undefined") return createEmptyTripDb();
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return createEmptyTripDb();
    const parsed = JSON.parse(raw) as Partial<SharedTripDatabase>;
    return {
      trips: Array.isArray(parsed.trips) ? parsed.trips : [],
      members: Array.isArray(parsed.members) ? parsed.members : [],
      requests: Array.isArray(parsed.requests) ? parsed.requests : [],
      invites: Array.isArray(parsed.invites) ? parsed.invites : [],
      places: Array.isArray(parsed.places) ? parsed.places : [],
      expenses: Array.isArray(parsed.expenses) ? parsed.expenses : [],
      packingItems: Array.isArray(parsed.packingItems) ? parsed.packingItems : [],
    };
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

export function isUserTripMember(
  trip: Trip,
  members: TripMember[],
  user: UserProfile | null
): boolean {
  if (!user) return false;
  const userEmail = user.email.toLowerCase();
  if (trip.ownerId === user.id) return true;
  return members.some(
    (m) =>
      m.tripId === trip.id &&
      (m.userId === user.id || m.profile.email.toLowerCase() === userEmail)
  );
}

export function useTripAppStore() {
  const [db, setDb] = useState<SharedTripDatabase>(() => createEmptyTripDb());
  const [ready, setReady] = useState(false);
  const [todayUtcMs, setTodayUtcMs] = useState<number | null>(null);
  const [currentUser, setCurrentUser] = useState<UserProfile | null>(null);
  const [googleClientId, setGoogleClientIdState] = useState<string>(
    () => process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID || ""
  );
  const revisionRef = useRef<number>(0);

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
        try {
          const res = await fetch("/api/state", { cache: "no-store" });
          if (res.ok && !cancelled) {
            const data = (await res.json()) as {
              revision?: number;
              state?: Partial<SharedTripDatabase> | null;
            };
            if (data.state && Array.isArray(data.state.trips)) {
              revisionRef.current = data.revision || 0;
              currentDb = {
                trips: data.state.trips || [],
                members: data.state.members || [],
                requests: data.state.requests || [],
                invites: data.state.invites || [],
                places: data.state.places || [],
                expenses: data.state.expenses || [],
                packingItems: data.state.packingItems || [],
              };
            }
          }
        } catch {
          // Stay on local cache if offline
        }
        const acceptedDb = acceptPendingEmailInvites(savedUser, currentDb);
        if (acceptedDb !== currentDb) {
          currentDb = acceptedDb;
          void pushSharedState(currentDb);
        }
        saveLocalDb(currentDb);
        if (!cancelled) setDb(currentDb);
      }

      if (!cancelled) setReady(true);
    });

    const interval = window.setInterval(async () => {
      if (document.visibilityState !== "visible") return;
      const activeUser = loadSavedAuthUser();
      if (!activeUser) return;
      try {
        const res = await fetch("/api/state", { cache: "no-store" });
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
          const next: SharedTripDatabase = {
            trips: data.state.trips || [],
            members: data.state.members || [],
            requests: data.state.requests || [],
            invites: data.state.invites || [],
            places: data.state.places || [],
            expenses: data.state.expenses || [],
            packingItems: data.state.packingItems || [],
          };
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
  }, [acceptPendingEmailInvites, pushSharedState]);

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
                const res = await fetch(
                  "https://www.googleapis.com/oauth2/v3/userinfo",
                  {
                    headers: {
                      Authorization: `Bearer ${tokenResponse.access_token}`,
                    },
                  }
                );
                if (!res.ok) {
                  throw new Error("ไม่สามารถดึงข้อมูลโปรไฟล์จาก Google ได้");
                }
                const profile = (await res.json()) as {
                  sub?: string;
                  email?: string;
                  name?: string;
                  picture?: string;
                };
                const email = profile.email || "";
                const userProfile: UserProfile = {
                  id: profile.sub ? `google_${profile.sub}` : `google_${Date.now()}`,
                  email,
                  displayName: profile.name || email.split("@")[0] || "Traveler",
                  avatarUrl:
                    profile.picture ||
                    `https://api.dicebear.com/9.x/adventurer/svg?seed=${encodeURIComponent(email)}`,
                };

                setCurrentUser(userProfile);
                window.localStorage.setItem(
                  AUTH_USER_KEY,
                  JSON.stringify(userProfile)
                );
                document.cookie = `puffytrip_session=true; path=/; max-age=${60 * 60 * 24 * 30}`;

                // Fetch latest shared D1 state and auto-accept matching email invites
                let loadedDb = loadLocalDb();
                try {
                  const stateRes = await fetch("/api/state", { cache: "no-store" });
                  if (stateRes.ok) {
                    const stateData = (await stateRes.json()) as {
                      revision?: number;
                      state?: Partial<SharedTripDatabase> | null;
                    };
                    if (stateData.state && Array.isArray(stateData.state.trips)) {
                      revisionRef.current = stateData.revision || 0;
                      loadedDb = {
                        trips: stateData.state.trips || [],
                        members: stateData.state.members || [],
                        requests: stateData.state.requests || [],
                        invites: stateData.state.invites || [],
                        places: stateData.state.places || [],
                        expenses: stateData.state.expenses || [],
                        packingItems: stateData.state.packingItems || [],
                      };
                    }
                  }
                } catch {
                  // Ignore network error
                }
                const updatedDb = acceptPendingEmailInvites(userProfile, loadedDb);
                saveLocalDb(updatedDb);
                setDb(updatedDb);
                if (updatedDb !== loadedDb) {
                  void pushSharedState(updatedDb);
                }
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
    setCurrentUser(null);
    setDb(createEmptyTripDb());
    if (typeof window !== "undefined") {
      window.localStorage.removeItem(AUTH_USER_KEY);
      document.cookie = "puffytrip_session=; path=/; max-age=0";
    }
  }, []);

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
      }));
      return newTrip;
    },
    [currentUser, updateDb]
  );

  const updateTrip = useCallback(
    (tripId: string, patch: Partial<Trip>) => {
      updateDb((prev) => ({
        ...prev,
        trips: prev.trips.map((t) => (t.id === tripId ? { ...t, ...patch } : t)),
      }));
    },
    [updateDb]
  );

  const addPlace = useCallback(
    (place: Omit<Place, "id" | "addedBy" | "voterIds" | "createdAt">) => {
      if (!currentUser) throw new Error("กรุณาเข้าสู่ระบบด้วย Google ก่อน");
      const newPlace: Place = {
        ...place,
        id: crypto.randomUUID(),
        addedBy: currentUser,
        voterIds: [currentUser.id],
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
      }));
      return newPlace;
    },
    [currentUser, updateDb]
  );

  const updatePlace = useCallback(
    (placeId: string, patch: Partial<Place>) => {
      updateDb((prev) => ({
        ...prev,
        places: prev.places.map((p) => (p.id === placeId ? { ...p, ...patch } : p)),
      }));
    },
    [updateDb]
  );

  const deletePlace = useCallback(
    (placeId: string) => {
      updateDb((prev) => ({
        ...prev,
        places: prev.places.filter((p) => p.id !== placeId),
      }));
    },
    [updateDb]
  );

  const togglePlaceVote = useCallback(
    (placeId: string) => {
      if (!currentUser) return;
      updateDb((prev) => ({
        ...prev,
        places: prev.places.map((p) => {
          if (p.id !== placeId) return p;
          const voted = p.voterIds.includes(currentUser.id);
          return {
            ...p,
            voterIds: voted
              ? p.voterIds.filter((id) => id !== currentUser.id)
              : [...p.voterIds, currentUser.id],
          };
        }),
      }));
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
        return { ...prev, requests: [...prev.requests, req] };
      });
    },
    [currentUser, updateDb]
  );

  const respondJoinRequest = useCallback(
    (requestId: string, decision: "approved" | "rejected") => {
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
            (m) => m.tripId === target.tripId && m.userId === target.userId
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
        return { ...prev, requests: nextRequests, members: nextMembers };
      });
    },
    [updateDb]
  );

  const sendDirectInvite = useCallback(
    (tripId: string, email: string) => {
      if (!currentUser) return;
      const cleanEmail = email.trim().toLowerCase();
      if (!cleanEmail) return;
      updateDb((prev) => {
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
      updateDb((prev) => ({ ...prev, expenses: [exp, ...prev.expenses] }));
    },
    [updateDb]
  );

  const deleteExpense = useCallback(
    (expenseId: string) => {
      updateDb((prev) => ({
        ...prev,
        expenses: prev.expenses.filter((e) => e.id !== expenseId),
      }));
    },
    [updateDb]
  );

  const addPackingItem = useCallback(
    (input: Omit<PackingItem, "id" | "createdBy">) => {
      if (!currentUser) return;
      const item: PackingItem = {
        ...input,
        id: crypto.randomUUID(),
        createdBy: currentUser.id,
      };
      updateDb((prev) => ({ ...prev, packingItems: [...prev.packingItems, item] }));
    },
    [currentUser, updateDb]
  );

  const togglePackingItem = useCallback(
    (itemId: string) => {
      updateDb((prev) => ({
        ...prev,
        packingItems: prev.packingItems.map((i) =>
          i.id === itemId ? { ...i, isChecked: !i.isChecked } : i
        ),
      }));
    },
    [updateDb]
  );

  const deletePackingItem = useCallback(
    (itemId: string) => {
      updateDb((prev) => ({
        ...prev,
        packingItems: prev.packingItems.filter((i) => i.id !== itemId),
      }));
    },
    [updateDb]
  );

  return {
    ready,
    todayUtcMs,
    currentUser,
    googleClientId,
    db,
    loginWithGoogleOAuth,
    signOut,
    createTrip,
    updateTrip,
    addPlace,
    updatePlace,
    deletePlace,
    togglePlaceVote,
    sendJoinRequest,
    respondJoinRequest,
    sendDirectInvite,
    addExpense,
    deleteExpense,
    addPackingItem,
    togglePackingItem,
    deletePackingItem,
  };
}
