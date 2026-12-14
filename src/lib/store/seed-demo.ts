import type {
  ActivityLog,
  PackingItem,
  Place,
  RegisteredUser,
  Trip,
  TripExpense,
  TripInvite,
  TripMember,
  TripRequest,
} from "@/types/trip";

export interface SharedTripDatabase {
  users: RegisteredUser[];
  trips: Trip[];
  members: TripMember[];
  requests: TripRequest[];
  invites: TripInvite[];
  places: Place[];
  expenses: TripExpense[];
  packingItems: PackingItem[];
  activityLogs: ActivityLog[];
}

export function createEmptyTripDb(): SharedTripDatabase {
  return {
    users: [],
    trips: [],
    members: [],
    requests: [],
    invites: [],
    places: [],
    expenses: [],
    packingItems: [],
    activityLogs: [],
  };
}
