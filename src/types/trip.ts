export type PlaceCategory =
  | "cafe"
  | "stay"
  | "nature"
  | "food"
  | "shopping"
  | "photo"
  | "culture"
  | "transport"
  | "activity";

export type CountryCode = "TH" | "JP" | string;

export interface UserProfile {
  id: string;
  email: string;
  displayName: string;
  avatarUrl: string;
}

export type AccountRole = "admin" | "user";
export type AccountStatus = "active" | "suspended";

export interface RegisteredUser extends UserProfile {
  role: AccountRole;
  status: AccountStatus;
  firstSeenAt: string;
  lastLoginAt: string;
  loginCount: number;
}

export interface ActivityLog {
  id: string;
  action: "login" | "create_trip" | "add_place" | "join_request" | "approve_member" | "member_role" | "account_status" | "delete_trip";
  actorEmail: string;
  actorName: string;
  detail: string;
  createdAt: string;
}

export interface Trip {
  id: string;
  title: string;
  description: string;
  startDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD
  coverUrl?: string;
  coverGifUrl?: string;
  inviteCode: string;
  ownerId: string;
  currency: string;
  countries: CountryCode[];
  createdAt: string;
}

export type TripMemberRole = "owner" | "co_owner" | "member" | "viewer";

export interface TripMember {
  id: string;
  tripId: string;
  userId: string;
  role: TripMemberRole;
  joinedAt: string;
  profile: UserProfile;
}

export interface TripRequest {
  id: string;
  tripId: string;
  userId: string;
  status: "pending" | "approved" | "rejected";
  message?: string;
  createdAt: string;
  profile: UserProfile;
}

export interface TripInvite {
  id: string;
  tripId: string;
  invitedEmail: string;
  invitedBy: string;
  status: "pending" | "accepted";
  createdAt: string;
}

export interface Place {
  id: string;
  tripId: string;
  name: string;
  category: PlaceCategory;
  mapsUrl: string;
  lat: number;
  lng: number;
  countryCode: CountryCode;
  countryName: string;
  provinceId: string; // e.g. "10" (TH Bangkok) or "13" (JP Tokyo)
  provinceName: string;
  districtId?: string;
  districtName?: string;
  dayNumber: number | null; // null = Wishlist
  startTime?: string; // HH:mm
  endTime?: string; // HH:mm
  description?: string;
  attachmentUrls?: string[];
  iconUrl?: string;
  customEmoji?: string;
  addedBy: UserProfile;
  voterIds: string[];
  createdAt: string;
}

export interface TripExpense {
  id: string;
  tripId: string;
  placeId?: string;
  title: string;
  amount: number;
  currency: string;
  paidBy: string; // userId
  splitAmong: string[]; // userId[]
  splitMode?: "equal" | "custom";
  splitAmounts?: Record<string, number>;
  settledBy?: string[]; // userId[]
  promptPay?: string;
  bankCode?: string;
  bankAccountNumber?: string;
  bankAccountName?: string;
  qrCodeUrl?: string;
  createdAt: string;
}

export interface PackingItem {
  id: string;
  tripId: string;
  title: string;
  category: "shared" | "personal" | "documents" | "clothes";
  isChecked: boolean;
  assignedTo?: string; // userId
  createdBy: string;
}

export interface ResolvedMapLocation {
  lat: number;
  lng: number;
  suggestedName?: string;
  countryCode: string;
  countryName: string;
  provinceId: string;
  provinceName: string;
  districtId?: string;
  districtName?: string;
  resolvedUrl?: string;
  suggestedPhotoDataUrl?: string;
}
