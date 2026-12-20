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
  lastIp?: string;
  lastUrl?: string;
  lastMethod?: string;
  lastSeenAt?: string;
  lastUserAgent?: string;
}

export type ActivityLogAction =
  | "login"
  | "page_view"
  | "api_access"
  | "security_alert"
  | "create_trip"
  | "edit_trip"
  | "add_place"
  | "update_place"
  | "delete_place"
  | "vote_place"
  | "join_request"
  | "approve_member"
  | "invite_member"
  | "member_role"
  | "add_expense"
  | "update_expense"
  | "settle_expense"
  | "delete_expense"
  | "add_packing"
  | "toggle_packing"
  | "delete_packing"
  | "account_status"
  | "delete_trip";

export interface ActivityLog {
  id: string;
  action: ActivityLogAction;
  actorEmail: string;
  actorName: string;
  detail: string;
  createdAt: string;
  ip?: string;
  url?: string;
  method?: string;
  statusCode?: number;
  userAgent?: string;
}

export interface UserAccessTrace {
  actorKey: string;
  actorEmail: string;
  actorName: string;
  lastIp: string;
  lastUrl: string;
  lastMethod: string;
  lastStatus: number;
  lastUserAgent: string;
  hitCount: number;
  alertCount: number;
  updatedAt: string;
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

export type PlaceExtraTopicKey =
  | "activity_ticket"
  | "ride_ticket"
  | "promotion"
  | "menu_price"
  | "hotel_booking"
  | "parking_transport"
  | "booking_link"
  | "eticket_link"
  | "review_ref"
  | "open_hours"
  | "contact_info"
  | "custom";

export interface PlaceExtraEntry {
  id: string;
  text: string;
  url?: string;
}

export interface PlaceExtraInfoItem {
  id: string;
  topicKey: PlaceExtraTopicKey;
  label: string;
  value: string;
  url?: string;
  entries?: PlaceExtraEntry[];
  imageUrls?: string[];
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
  extraInfo?: PlaceExtraInfoItem[];
  iconUrl?: string;
  customEmoji?: string;
  addedBy: UserProfile;
  voterIds: string[];
  createdAt: string;
}

export type ExpensePaymentProofStatus =
  | "auto_verified"
  | "pending_review"
  | "approved"
  | "rejected";

export interface ExpensePaymentProof {
  userId: string;
  slipImageUrl: string;
  status: ExpensePaymentProofStatus;
  qrValid: boolean;
  transRef?: string;
  sendingBankCode?: string;
  sendingBankName?: string;
  senderName?: string;
  receiverName?: string;
  senderAccount?: string;
  detectedAmount?: number;
  transferTimeText?: string;
  note?: string;
  uploadedAt: string;
  reviewedAt?: string;
  reviewedBy?: string;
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
  paymentProofs?: Record<string, ExpensePaymentProof>;
  settledAt?: Record<string, string>;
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

export interface PlaceSearchCandidate {
  id: string;
  name: string;
  address: string;
  lat: number;
  lng: number;
  category?: PlaceCategory;
  categoryLabel?: string;
  photoUrl?: string;
  mapsUrl: string;
  source: "google" | "osm";
}

export type PhotoMatchSource = "exif_gps" | "exif_time" | "manual" | "unassigned";

export interface TripPhoto {
  id: string;
  tripId: string;
  placeId: string | null;
  uploaderId: string;
  uploaderName?: string;
  uploaderAvatarUrl?: string;
  driveFileId: string;
  driveFolderId: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  width?: number;
  height?: number;
  takenAt?: string | null;
  exifLat?: number | null;
  exifLng?: number | null;
  cameraModel?: string;
  matchSource: PhotoMatchSource;
  burstGroupId?: string | null;
  voterIds: string[];
  taggedUserIds: string[];
  isHidden: boolean;
  caption?: string;
  createdAt: string;
}

export interface DriveConnectionStatus {
  configured: boolean;
  hasClientSecret: boolean;
  connected: boolean;
  googleEmail?: string;
  rootFolderId?: string;
}

export interface TripPhotoShare {
  tripId: string;
  shareToken: string;
  isEnabled: boolean;
  allowDownload?: boolean;
  updatedAt: string;
}

export interface PublicRecapPayload {
  trip: {
    id: string;
    title: string;
    description: string;
    startDate: string;
    endDate: string;
    coverGifUrl?: string;
    countries: CountryCode[];
  };
  places: Array<{
    id: string;
    name: string;
    category: PlaceCategory;
    lat: number;
    lng: number;
    countryCode: CountryCode;
    countryName: string;
    provinceId: string;
    provinceName: string;
    districtId?: string;
    districtName?: string;
    dayNumber: number | null;
    startTime?: string;
    endTime?: string;
    iconUrl?: string;
    customEmoji?: string;
  }>;
  photos: Array<{
    id: string;
    placeId: string | null;
    fileName: string;
    width?: number;
    height?: number;
    takenAt?: string | null;
    caption?: string;
    voterCount: number;
  }>;
  allowDownload: boolean;
}
