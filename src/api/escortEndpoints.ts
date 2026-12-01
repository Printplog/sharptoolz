import { apiClient } from './apiClient';

export interface EscortPhoto {
  id: number;
  url: string;
  status: 'pending' | 'approved' | 'rejected';
  order: number;
  is_main: boolean;
}

export interface EscortReview {
  id: number;
  author_name: string;
  rating: number;
  comment: string;
  verified: boolean;
  status: 'visible' | 'hidden';
  created_at: string;
}

export interface EscortProfileStats {
  profile_views: number;
  favourites: number;
  conversations: number;
  unread_messages: number;
  rating: number | null;
  review_count: number;
  total_review_count: number;
}

export interface ManagedEscortProfile {
  id: number;
  public_id?: string;
  display_name: string;
  email: string;
  password: string;
  auth_token: string | null;
  age: number | null;
  city: string;
  bio: string;
  height: string;
  body_type: string;
  hair: string;
  eyes: string;
  languages: string[];
  hourly_rate: number | null;
  services: string[];
  available_days: string[];
  availability: 'available_now' | 'evenings' | 'weekends' | 'by_appointment' | 'not_available';
  availability_note: string;
  is_available_now: boolean;
  is_verified: boolean;
  tags: string[];
  status: string;
  is_active: boolean;
  show_in_search: boolean;
  show_online: boolean;
  profile_views: number;
  is_test: boolean;
  subscription_status: 'test' | 'active' | 'expired';
  is_live: boolean;
  is_test_profile: boolean;
  subscription_started_at: string | null;
  subscription_expires_at: string | null;
  days_remaining: number;
  needs_renewal_reminder: boolean;
  test_notice: string | null;
  credentials_email_sent_at: string | null;
  unread_messages_count: number;
  photos: EscortPhoto[];
  reviews: EscortReview[];
  stats: EscortProfileStats;
  owner?: {
    id: number;
    username: string;
    email: string;
  } | null;
  created_at: string;
  updated_at: string;
  credentials_email_sent?: boolean;
  credentials_email_error?: string;
}

export interface EscortOptions {
  services: string[];
  days: string[];
  availability: Array<{ value: string; label: string }>;
  tags: Array<{ value: string; label: string }>;
}

export interface EscortDefaultsResponse {
  monthly_price: number;
  wallet_balance: number;
  escort_site_url: string;
  existing_profiles_count: number;
  owner_email: string;
  owner_email_verified: boolean;
  options: EscortOptions;
}

export interface EscortProfilesListResponse {
  results: ManagedEscortProfile[];
  count: number;
  active_subscriptions_count: number;
  monthly_total_due: number;
  expiring_soon_count: number;
  expired_count: number;
  unread_messages_total: number;
  monthly_price: number;
  wallet_balance: number;
  escort_site_url: string;
  owner_email: string;
  owner_email_verified: boolean;
}

export interface EscortAdminProfilesResponse {
  results: ManagedEscortProfile[];
  count: number;
  monthly_price: number;
  escort_site_url: string;
  stats: {
    total_profiles: number;
    live_profiles: number;
    showcase_profiles?: number;
    test_profiles: number;
    expired_profiles: number;
    hidden_profiles: number;
    unread_messages_total: number;
  };
  options: EscortOptions;
}

export interface EscortConversation {
  id: number;
  other: {
    id: number;
    member_id: number;
    name: string;
    avatar: string | null;
    verified: boolean;
    is_companion: boolean;
    online: boolean;
    last_seen_text: string;
  };
  last_message: {
    text: string;
    from_me: boolean;
    created_at: string;
  } | null;
  unread_count: number;
  updated_at: string;
}

export interface EscortChatMessage {
  id: number;
  text: string;
  from_me: boolean;
  created_at: string;
  read_at: string | null;
}

export interface EscortSendCredentialsResponse {
  sent: boolean;
  recipient: string;
  credentials_email_sent_at: string | null;
  profile: ManagedEscortProfile;
}

function scopePrefix(adminMode?: boolean): string {
  return adminMode ? '/escort/admin' : '/escort/manage';
}

export const getEscortDefaults = async (): Promise<EscortDefaultsResponse> => {
  const res = await apiClient.get('/escort/manage/defaults/');
  return res.data;
};

export const getEscortProfiles = async (): Promise<EscortProfilesListResponse> => {
  const res = await apiClient.get('/escort/manage/profiles/');
  return res.data;
};

export const getEscortProfileById = async (
  profileId: number | string,
  adminMode = false,
): Promise<ManagedEscortProfile> => {
  const res = await apiClient.get(`${scopePrefix(adminMode)}/profiles/${profileId}/`);
  return res.data;
};

export const createEscortProfile = async (
  data: Record<string, unknown>,
  adminMode = false,
): Promise<ManagedEscortProfile> => {
  const res = await apiClient.post(`${scopePrefix(adminMode)}/profiles/`, data);
  return res.data;
};

export const updateEscortProfile = async (
  profileId: number | string,
  data: Record<string, unknown>,
  adminMode = false,
): Promise<ManagedEscortProfile> => {
  const res = await apiClient.put(`${scopePrefix(adminMode)}/profiles/${profileId}/`, data);
  return res.data;
};

export const deleteEscortProfile = async (
  profileId: number | string,
  adminMode = false,
): Promise<unknown> => {
  const res = await apiClient.delete(`${scopePrefix(adminMode)}/profiles/${profileId}/`);
  return res.data;
};

export const upgradeEscortProfile = async (
  profileId: number | string,
): Promise<ManagedEscortProfile> => {
  const res = await apiClient.post(`/escort/manage/profiles/${profileId}/upgrade/`);
  return res.data;
};

export const renewEscortProfile = async (
  profileId: number | string,
): Promise<ManagedEscortProfile> => {
  const res = await apiClient.post(`/escort/manage/profiles/${profileId}/renew/`);
  return res.data;
};

export const sendEscortCredentialsEmail = async (
  profileId: number | string,
  adminMode = false,
): Promise<EscortSendCredentialsResponse> => {
  const res = await apiClient.post(`${scopePrefix(adminMode)}/profiles/${profileId}/send-credentials/`);
  return res.data;
};

export const uploadEscortPhoto = async (
  profileId: number | string,
  file: File,
  adminMode = false,
): Promise<EscortPhoto> => {
  const form = new FormData();
  form.append('image', file);
  const res = await apiClient.post(`${scopePrefix(adminMode)}/profiles/${profileId}/photos/`, form, {
    headers: { 'Content-Type': 'multipart/form-data' },
  });
  return res.data;
};

export const deleteEscortPhoto = async (
  profileId: number | string,
  photoId: number,
  adminMode = false,
): Promise<EscortPhoto[]> => {
  const res = await apiClient.delete(`${scopePrefix(adminMode)}/profiles/${profileId}/photos/${photoId}/`);
  return res.data;
};

export const makeMainEscortPhoto = async (
  profileId: number | string,
  photoId: number,
  adminMode = false,
): Promise<EscortPhoto[]> => {
  const res = await apiClient.post(`${scopePrefix(adminMode)}/profiles/${profileId}/photos/${photoId}/make-main/`);
  return res.data;
};

export const reorderEscortPhotos = async (
  profileId: number | string,
  ids: number[],
  adminMode = false,
): Promise<EscortPhoto[]> => {
  const res = await apiClient.post(`${scopePrefix(adminMode)}/profiles/${profileId}/photos/reorder/`, { ids });
  return res.data;
};

export const createEscortReview = async (
  profileId: number | string,
  data: { author_name: string; rating: number; comment: string; verified?: boolean; days_ago?: number },
  adminMode = false,
): Promise<EscortReview> => {
  const res = await apiClient.post(`${scopePrefix(adminMode)}/profiles/${profileId}/reviews/`, data);
  return res.data;
};

export const updateEscortReview = async (
  profileId: number | string,
  reviewId: number,
  data: Partial<{ author_name: string; rating: number; comment: string; verified: boolean; status: 'visible' | 'hidden' }>,
  adminMode = false,
): Promise<EscortReview> => {
  const res = await apiClient.patch(`${scopePrefix(adminMode)}/profiles/${profileId}/reviews/${reviewId}/`, data);
  return res.data;
};

export const deleteEscortReview = async (
  profileId: number | string,
  reviewId: number,
  adminMode = false,
): Promise<unknown> => {
  const res = await apiClient.delete(`${scopePrefix(adminMode)}/profiles/${profileId}/reviews/${reviewId}/`);
  return res.data;
};

export const getEscortConversations = async (
  profileId: number | string,
  adminMode = false,
): Promise<EscortConversation[]> => {
  const res = await apiClient.get(`${scopePrefix(adminMode)}/profiles/${profileId}/conversations/`);
  return res.data;
};

export const getEscortMessages = async (
  profileId: number | string,
  conversationId: number,
  adminMode = false,
  before?: number,
): Promise<{ results: EscortChatMessage[]; has_more: boolean }> => {
  const res = await apiClient.get(
    `${scopePrefix(adminMode)}/profiles/${profileId}/conversations/${conversationId}/messages/`,
    { params: before ? { before } : undefined },
  );
  return res.data;
};

export const sendEscortReply = async (
  profileId: number | string,
  conversationId: number,
  text: string,
  adminMode = false,
): Promise<EscortChatMessage> => {
  const res = await apiClient.post(
    `${scopePrefix(adminMode)}/profiles/${profileId}/conversations/${conversationId}/messages/`,
    { text },
  );
  return res.data;
};

export const markEscortConversationRead = async (
  profileId: number | string,
  conversationId: number,
  adminMode = false,
): Promise<{ updated: number }> => {
  const res = await apiClient.post(
    `${scopePrefix(adminMode)}/profiles/${profileId}/conversations/${conversationId}/read/`,
  );
  return res.data;
};

export const sendEscortTyping = async (
  profileId: number | string,
  conversationId: number,
  isTyping: boolean,
  adminMode = false,
): Promise<{ ok: boolean }> => {
  const res = await apiClient.post(
    `${scopePrefix(adminMode)}/profiles/${profileId}/conversations/${conversationId}/typing/`,
    { is_typing: isTyping },
  );
  return res.data;
};

export interface EscortRealtimeConfig {
  enabled: boolean;
  key: string;
  cluster: string;
  owner_channel: string;
}

export const getEscortRealtimeConfig = async (): Promise<EscortRealtimeConfig> => {
  const res = await apiClient.get('/escort/manage/realtime/');
  return res.data;
};

export const authorizeEscortRealtime = async (
  socket_id: string,
  channel_name: string,
): Promise<{ auth: string }> => {
  const res = await apiClient.post('/escort/manage/realtime/auth/', {
    socket_id,
    channel_name,
  });
  return res.data;
};

// Admin-only endpoints
export const getAdminEscortSettings = async (): Promise<{ escort_site_url: string }> => {
  const res = await apiClient.get('/escort/admin/settings/');
  return res.data;
};

export const updateAdminEscortSettings = async (
  escort_site_url: string,
): Promise<{ escort_site_url: string }> => {
  const res = await apiClient.patch('/escort/admin/settings/', { escort_site_url });
  return res.data;
};

export const getAdminEscortProfiles = async (params?: {
  search?: string;
  status?: 'all' | 'active' | 'showcase' | 'user_owned' | 'not_available' | 'test' | 'expired' | 'hidden' | 'unread';
}): Promise<EscortAdminProfilesResponse> => {
  const res = await apiClient.get('/escort/admin/profiles/', { params });
  return res.data;
};

export const updateAdminEscortSubscription = async (
  profileId: number | string,
  action: 'activate' | 'extend' | 'set_test' | 'expire',
  days = 30,
): Promise<ManagedEscortProfile> => {
  const res = await apiClient.post(`/escort/admin/profiles/${profileId}/subscription/`, {
    action,
    days,
  });
  return res.data;
};
