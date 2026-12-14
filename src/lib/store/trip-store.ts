"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createInitialDemoDb, DEMO_USERS, type DemoDatabase } from "./seed-demo";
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

const STORAGE_KEY = "puffytrip_demo_db_v1";
const AUTH_USER_KEY = "puffytrip_auth_user_v1";
const CLIENT_ID_KEY = "puffytrip_google_client_id";

interface SharedStatePayload {
  trips: Trip[];
  members: TripMember[];
  requests: TripRequest[];
  invites: TripInvite[];
  places: Place[];
  expenses: TripExpense[];
  packingItems: PackingItem[];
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

function loadDemoDb(): DemoDatabase {
  if (typeof window === "undefined") return createInitialDemoDb();
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      const init = createInitialDemoDb();
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(init));
      return init;
    }
    return JSON.parse(raw) as DemoDatabase;
  } catch {
    return createInitialDemoDb();
  }
}

function saveDemoDb(db: DemoDatabase) {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(db));
}

function extractSharedPayload(db: DemoDatabase): SharedStatePayload {
  return {
    trips: db.trips,
    members: db.members,
    requests: db.requests,
    invites: db.invites,
    places: db.places,
    expenses: db.expenses,
    packingItems: db.packingItems,
  };
}

function loadSavedAuthUser(): UserProfile | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(AUTH_USER_KEY);
    return raw ? (JSON.parse(raw) as UserProfile) : null;
  } catch {
    return null;
  }
}

export function useTripAppStore() {
  const [db, setDb] = useState<DemoDatabase>(() => createInitialDemoDb());
  const [ready, setReady] = useState(false);
  const [todayUtcMs, setTodayUtcMs] = useState<number | null>(null);
  const [googleUser, setGoogleUser] = useState<UserProfile | null>(null);
  const [googleClientId, setGoogleClientIdState] = useState<string>(
    () => process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID || ""
  );
  const revisionRef = useRef<number>(0);

  const pushSharedState = useCallback(async (nextDb: DemoDatabase) => {
    try {
      const res = await fetch("/api/state", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          baseRevision: revisionRef.current,
          state: extractSharedPayload(nextDb),
        }),
      });
      if (res.ok) {
        const data = (await res.json()) as { revision?: number };
        if (typeof data.revision === "number") {
          revisionRef.current = data.revision;
        }
      }
    } catch {
      // Offline / localStorage fallback continues smoothly
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    Promise.resolve().then(async () => {
      if (cancelled) return;
      const now = new Date();
      setTodayUtcMs(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()));

      const localDb = loadDemoDb();
      setDb(localDb);

      const savedUser = loadSavedAuthUser();
      if (savedUser) {
        setGoogleUser(savedUser);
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

      // Sync with Cloudflare D1 / Server State
      try {
        const res = await fetch("/api/state", { cache: "no-store" });
        if (res.ok && !cancelled) {
          const data = (await res.json()) as {
            revision?: number;
            state?: SharedStatePayload | null;
          };
          if (data.state && Array.isArray(data.state.trips) && data.state.trips.length > 0) {
            revisionRef.current = data.revision || 0;
            setDb((prev) => {
              const merged: DemoDatabase = {
                ...prev,
                trips: data.state!.trips,
                members: data.state!.members || prev.members,
                requests: data.state!.requests || prev.requests,
                invites: data.state!.invites || prev.invites,
                places: data.state!.places || prev.places,
                expenses: data.state!.expenses || prev.expenses,
                packingItems: data.state!.packingItems || prev.packingItems,
              };
              saveDemoDb(merged);
              return merged;
            });
          } else if ((data.revision || 0) === 0) {
            // Seed remote D1 with initial trips on first boot
            await pushSharedState(localDb);
          }
        }
      } catch {
        // Ignore network error and stay on local cache
      }

      if (!cancelled) setReady(true);
    });

    const interval = window.setInterval(async () => {
      if (document.visibilityState !== "visible") return;
      try {
        const res = await fetch("/api/state", { cache: "no-store" });
        if (!res.ok) return;
        const data = (await res.json()) as {
          revision?: number;
          state?: SharedStatePayload | null;
        };
        if (
          data.state &&
          typeof data.revision === "number" &&
          data.revision > revisionRef.current
        ) {
          revisionRef.current = data.revision;
          setDb((prev) => {
            const merged: DemoDatabase = {
              ...prev,
              trips: data.state!.trips || prev.trips,
              members: data.state!.members || prev.members,
              requests: data.state!.requests || prev.requests,
              invites: data.state!.invites || prev.invites,
              places: data.state!.places || prev.places,
              expenses: data.state!.expenses || prev.expenses,
              packingItems: data.state!.packingItems || prev.packingItems,
            };
            saveDemoDb(merged);
            return merged;
          });
        }
      } catch {
        // Ignore transient poll errors
      }
    }, 8000);

    return () => {
      cancelled = true;
      window.clearInterval(interval);
    };
  }, [pushSharedState]);

  const updateDb = useCallback(
    (updater: (prev: DemoDatabase) => DemoDatabase) => {
      setDb((prev) => {
        const next = updater(prev);
        saveDemoDb(next);
        void pushSharedState(next);
        return next;
      });
    },
    [pushSharedState]
  );

  const currentUser = googleUser ?? db.currentUser;
  const authMode: "demo" | "google" = googleUser ? "google" : "demo";

  const setGoogleClientId = useCallback((id: string) => {
    setGoogleClientIdState(id);
    if (typeof window !== "undefined") {
      window.localStorage.setItem(CLIENT_ID_KEY, id);
    }
  }, []);

  const persistSignedInUser = useCallback((profile: UserProfile) => {
    setGoogleUser(profile);
    if (typeof window !== "undefined") {
      window.localStorage.setItem(AUTH_USER_KEY, JSON.stringify(profile));
      document.cookie = `puffytrip_session=true; path=/; max-age=${60 * 60 * 24 * 30}`;
    }
  }, []);

  const loginWithGoogleOAuth = useCallback(async (): Promise<UserProfile> => {
    const clientId =
      googleClientId ||
      (typeof window !== "undefined"
        ? window.localStorage.getItem(CLIENT_ID_KEY) || ""
        : "") ||
      process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID ||
      "";

    if (!clientId) {
      throw new Error("MISSING_CLIENT_ID");
    }

    if (typeof window === "undefined" || !window.google?.accounts?.oauth2) {
      throw new Error(
        "Google Identity Services SDK ยังโหลดไม่เสร็จ กรุณารอสักครู่แล้วลองใหม่อีกครั้ง"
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
                persistSignedInUser(userProfile);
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
  }, [googleClientId, persistSignedInUser]);

  const loginWithManualGoogle = useCallback(
    async (info: { name: string; email: string; image?: string }) => {
      const cleanEmail = info.email.trim();
      const matchedDemo = Object.values(DEMO_USERS).find(
        (u) => u.email.toLowerCase() === cleanEmail.toLowerCase()
      );
      const userProfile: UserProfile = matchedDemo ?? {
        id: `google_manual_${btoa(unescape(encodeURIComponent(cleanEmail))).slice(0, 12)}`,
        email: cleanEmail,
        displayName: info.name.trim() || cleanEmail.split("@")[0],
        avatarUrl:
          info.image ||
          `https://api.dicebear.com/9.x/adventurer/svg?seed=${encodeURIComponent(cleanEmail)}&backgroundColor=ffd6e8`,
      };
      persistSignedInUser(userProfile);
      return userProfile;
    },
    [persistSignedInUser]
  );

  const signInWithGoogle = useCallback(async () => {
    await loginWithGoogleOAuth();
  }, [loginWithGoogleOAuth]);

  const signOut = useCallback(async () => {
    setGoogleUser(null);
    if (typeof window !== "undefined") {
      window.localStorage.removeItem(AUTH_USER_KEY);
      document.cookie = "puffytrip_session=; path=/; max-age=0";
    }
  }, []);

  const switchDemoUser = useCallback(
    (userKey: keyof typeof DEMO_USERS) => {
      const target = DEMO_USERS[userKey];
      if (!target) return;
      setGoogleUser(null);
      if (typeof window !== "undefined") {
        window.localStorage.removeItem(AUTH_USER_KEY);
      }
      setDb((prev) => {
        const next = { ...prev, currentUser: target };
        saveDemoDb(next);
        return next;
      });
    },
    []
  );

  const resetDemoData = useCallback(() => {
    const fresh = createInitialDemoDb();
    saveDemoDb(fresh);
    setDb(fresh);
    void pushSharedState(fresh);
  }, [pushSharedState]);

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
    [currentUser.id, updateDb]
  );

  const sendJoinRequest = useCallback(
    (tripId: string, message?: string) => {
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
          message: message || "ขอร่วมทริปด้วยคนน้า!",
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
      const cleanEmail = email.trim().toLowerCase();
      if (!cleanEmail) return;
      updateDb((prev) => {
        const matchedDemo = Object.values(DEMO_USERS).find(
          (u) => u.email.toLowerCase() === cleanEmail
        );
        let nextMembers = prev.members;
        if (
          matchedDemo &&
          !prev.members.some((m) => m.tripId === tripId && m.userId === matchedDemo.id)
        ) {
          nextMembers = [
            ...prev.members,
            {
              id: crypto.randomUUID(),
              tripId,
              userId: matchedDemo.id,
              role: "member",
              joinedAt: new Date().toISOString(),
              profile: matchedDemo,
            },
          ];
        }
        const invite: TripInvite = {
          id: crypto.randomUUID(),
          tripId,
          invitedEmail: cleanEmail,
          invitedBy: currentUser.id,
          status: matchedDemo ? "accepted" : "pending",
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
          members: nextMembers,
        };
      });
    },
    [currentUser.id, updateDb]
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
      const item: PackingItem = {
        ...input,
        id: crypto.randomUUID(),
        createdBy: currentUser.id,
      };
      updateDb((prev) => ({ ...prev, packingItems: [...prev.packingItems, item] }));
    },
    [currentUser.id, updateDb]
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
    authMode,
    currentUser,
    googleClientId,
    setGoogleClientId,
    db,
    loginWithGoogleOAuth,
    loginWithManualGoogle,
    signInWithGoogle,
    signOut,
    switchDemoUser,
    resetDemoData,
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
