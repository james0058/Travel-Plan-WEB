import type {
  PackingItem,
  Place,
  Trip,
  TripExpense,
  TripInvite,
  TripMember,
  TripRequest,
} from "@/types/trip";

export interface SharedTripDatabase {
  trips: Trip[];
  members: TripMember[];
  requests: TripRequest[];
  invites: TripInvite[];
  places: Place[];
  expenses: TripExpense[];
  packingItems: PackingItem[];
}

export function createEmptyTripDb(): SharedTripDatabase {
  return {
    trips: [],
    members: [],
    requests: [],
    invites: [],
    places: [],
    expenses: [],
    packingItems: [],
  };
}
