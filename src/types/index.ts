export type User = {
  pk: number;
  username: string;
  email: string;
  email_verified?: boolean;
  email_verified_at?: string | null;
  role?: string;
  total_purchases: number;
  downloads: number;
  wallet_balance: string;
  source?: string;
  medium?: string;
  campaign?: string;
  term?: string;
  content?: string;
  source_platform?: string;
  gclid?: string;
  fbclid?: string;
  is_active: boolean;
  is_staff: boolean;
  date_joined: string;
  last_seen_update?: string;
};

export type AuthState = {
  user: User | null;
  isAuthenticated: boolean;
  setUser: (userData: User) => void;
  logout: () => void;
};

export type LoginPayload = {
  username: string;
  password: string;
};

export type TwoFactorChallenge = {
  requires_two_factor: true;
  setup_required: boolean;
  detail: string;
};

export type LoginResponse = User | TwoFactorChallenge;

export type AdminTwoFactorSetup = {
  provisioning_uri: string;
  manual_key: string;
  issuer: string;
  expires_in: number;
};

export type AdminTwoFactorVerification = User & {
  recovery_codes?: string[];
};

export function isTwoFactorChallenge(value: LoginResponse): value is TwoFactorChallenge {
  return "requires_two_factor" in value && value.requires_two_factor === true;
}

export type RegisterPayload = {
  email: string;
  username: string;
  password: string;
  confirmPassword: string;
  referred_by?: string;
  promo_code?: string;
  source?: string;
  medium?: string;
  campaign?: string;
  term?: string;
  content?: string;
  source_platform?: string;
  gclid?: string;
  fbclid?: string;
};

export type TrafficAttribution = {
  source: string;
  medium: string;
  campaign?: string | null;
  term?: string | null;
  content?: string | null;
  source_platform?: string | null;
  gclid?: string | null;
  fbclid?: string | null;
  initial_referrer?: string | null;
  channel_group?: string | null;
  is_custom_source?: boolean;
};

export interface AuthDialogProps {
  dialog?: boolean;
}

export type FieldType =
  | "text"
  | "textarea"
  | "checkbox"
  | "date"
  | "upload"
  | "number"
  | "email"
  | "tel"
  | "url"
  | "password"
  | "range"
  | "color"
  | "file";

// Select field options (auto-generated from .select_X elements)
export interface SelectOption {
  value: string; // The text content from SVG element
  label: string; // Same as value or formatted
  svgElementId: string; // Full SVG element ID
  displayText?: string; // Original text content from SVG element (preserves case)
}

export interface SvgPatch {
  id: string;
  attribute: string;
  value: string | number | boolean | Record<string, unknown> | undefined | null;
}

export interface FormField {
  id: string; // Base field ID (e.g., "Product_Name", "Gender")
  name: string; // Display name (e.g., "Product Name", "Gender")
  type: string; // Field type extracted from extension
  svgElementId?: string;
  defaultValue?: string | number | boolean;
  currentValue?: string | number | boolean | null;
  max?: number; // Max value for number OR max length for text
  options?: SelectOption[]; // If options exist, it's automatically a select field
  maskSource?: string; // Base ID of the text layer used as an image mask
  dependsOn?: string; // Field dependency with optional extraction (e.g., "field_name[w1]", "field[ch1-4]")
  link?: string; // Link property for fields like Tracking_ID
  isTrackingId?: boolean; // Flag to identify tracking ID fields
  trackingRole?: string; // Role in tracking display (e.g., "name", "email", "weight")
  dateFormat?: string; // Date format string (e.g., "MM/DD/YYYY", "MMM DD", "MMMM D, YYYY")
  generationRule?: string; // Generation rule (e.g., "(rn[12])", "FL(rn[6])(rc[6])")
  symbology?: string; // Barcode symbology / bwip-js bcid (e.g., "code128", "ean13", "datamatrix")
  barcodeImage?: string; // Baked barcode PNG data URL (derived from currentValue + symbology, single-source)
  maxGeneration?: string; // Max padding generation (e.g., "(A[10])")
  generationMode?: string; // Generation mode: "auto" for auto-generation, undefined for manual
  helperText?: string; // Contextual help text for the field (from data-helper attribute)
  aspectRatio?: number; // For image crop fields (width/height ratio)
  minWidth?: number; // Minimum width for image crop
  minHeight?: number; // Minimum height for image crop
  signatureWidth?: number; // Width for signature canvas
  signatureHeight?: number; // Height for signature canvas
  signatureBackground?: string; // Background color for signature canvas
  signaturePenColor?: string; // Pen color for signature drawing
  editable?: boolean; // Whether field remains editable after purchase (default: false)
  showIf?: { fieldId: string; value: string }; // Show field only when another field's value matches
  requiresGrayscale?: boolean; // Whether uploaded images should be forced to grayscale
  grayscaleIntensity?: number; // Grayscale intensity percentage (0-100)
  requiresInvert?: boolean; // Whether image should render as inverse black & white (negative)
  invertIntensity?: number; // Inverse B&W intensity percentage (0-100)
  touched?: boolean; // Frontend-only flag to know if user modified the field
  rotation?: number; // Rotation in degrees for image fields (applied via transform)
  attributes?: Record<string, string>; // Store additional SVG attributes like data-max-width
  inverted?: boolean; // Whether visibility logic is inverted (Checked = Hidden)
} // Updated for signature fields, date formatting, generation/extraction, and helper text

export type FieldUpdate = {
  id: string;
  value?: string | number | boolean | null | Record<string, unknown>;
  barcodeImage?: string; // baked barcode PNG (single-source) — persisted for server-side render
};

export type Tool = {
  id: string;
  name: string;
  description?: string;
  price: number;
  tutorial?: Pick<Tutorial, "id" | "url" | "title" | "is_featured"> | null;
  templates_count?: number;
  is_active?: boolean;
  is_pinned?: boolean;
  slug?: string;
  badge?: string;
  created_at: string;
};

export type Country = {
  id: string;
  /** ISO 3166-1 alpha-2, e.g. "US" */
  code: string;
  name: string;
  templates_count?: number;
  created_at: string;
};

export type Tutorial = {
  id: string;
  template: string | null;
  template_name?: string;
  template_tool?: string;
  template_tool_name?: string;
  tool: string | null;
  tool_name?: string;
  url: string;
  title?: string;
  is_featured: boolean;
  created_at: string;
  updated_at: string;
};

export type Font = {
  id: string;
  name: string;
  family?: string;
  weight?: string;
  style?: string;
  font_file?: string;
  font_url?: string;
  created_at: string;
};

export type Template = {
  id: string;
  name: string;
  svg_file?: string;
  svg_url?: string;
  svg_patches: SvgPatch[];
  form_fields: FormField[];
  type: "tool" | "design";
  tool?: string | Tool;
  country?: string | null;
  hot: boolean;
  category?: string;
  tutorial?: Tutorial;
  keywords: string[];
  fonts?: Font[];
  created_at: string;
  updated_at: string;
  is_active: boolean;
  banner: string;
  tool_price?: number;
  version?: number;
  protected_preview?: ProtectedPreview | null;
};

export interface AuditLog {
  id: number;
  actor: number | null;
  actor_name: string;
  action: string;
  target: string;
  ip_address: string | null;
  timestamp: string;
  details: Record<string, unknown>;
}

export interface ActivityLog {
  id: number;
  user: number | null;
  username: string | null;
  ip_address: string | null;
  session_key: string | null;
  visitor_id?: string | null;
  path: string;
  method: string;
  user_agent: string;
  referrer: string | null;
  source?: string | null;
  medium?: string | null;
  campaign?: string | null;
  term?: string | null;
  content?: string | null;
  source_platform?: string | null;
  gclid?: string | null;
  fbclid?: string | null;
  channel_group?: string | null;
  source_label?: string | null;
  status_code?: number | null;
  timestamp: string;
}


export type UserActivityResponse = {
  results: ActivityLog[];
  count: number;
  next: string | null;
  previous: string | null;
};

export type TemplateUpdatePayload = {
  name: string;
  banner?: File | null | string;
  hot?: boolean;
  tool?: string;
  tutorialUrl?: string;
  tutorialTitle?: string;
  keywords?: string[];
  is_active?: boolean;
  fontIds?: string[];
  svg_patch?: SvgPatch[];
  svg?: string;
};

export type CreateDocument = {
  tracking_id: string;
  svg: string;
};

export type PurchasedTemplate = {
  id: string; // UUID
  buyer: number;
  template: string;
  name: string;
  tool_price?: number;

  svg_file?: string;
  svg_url?: string;
  svg_patches: SvgPatch[];
  form_fields: FormField[];
  test: boolean;
  error_message: string | null;

  tracking_id: string | null;
  status: string;
  link: string;
  keywords: string[];
  fonts?: Font[];
  font_ids?: string[];
  banner?: string;
  field_updates?: FieldUpdate[];

  updated_at: string;
  version?: number;
};

export type CryptoPaymentData = {
  transaction_id: string;
  tx_id: string;
  ticker: string;
  amount?: number;
  payment_address: string;
  network: "BEP20";
  gateway: "direct_bsc" | "cryptapi_cpay";
  required_confirmations: number;
};

export type CryptoPaymentConfirmation = {
  transaction_id: string;
  transaction_hash: string;
  amount: string;
  confirmations: number;
  required_confirmations: number;
  confirmed: boolean;
  credited: boolean;
};

export type CryptoPaymentStatus = {
  transaction_id: string;
  status: "pending" | "completed" | "failed";
  detected: boolean;
  transaction_hash: string;
  amount: string;
  confirmations: number;
  required_confirmations: number;
  credited: boolean;
  automatic_monitoring: boolean;
};

export type Transaction = {
  id: string;
  tx_id: string;
  type: "deposit" | "payment";
  amount: number;
  status: "pending" | "completed" | "failed";
  description: string;
  tx_hash: string;
  address: string;
  gateway?: "direct_bsc" | "cryptapi_cpay" | "";
  created_at: string;
};

export type WalletData = {
  id: string;
  balance: number;
  transactions: Transaction[];
  bonus_balance?: number | string; // Decimal field usually strings over JSON
  bonus_expires_at?: string | null;
};

export type DownloadData = {
  svg?: string; // Optional - backend will fetch from purchased_template_id if not provided
  type: "pdf" | "png";
  purchased_template_id: string; // Required - backend fetches SVG from this
  template_name?: string;
  side?: "front" | "back"; // For split downloads: which side to download
};

export type AdminOverview = {
  total_users: number;
  regular_users: number;
  staff_users: number;
  total_templates: number;
  total_purchased_docs: number;
  total_downloads: number;
  total_wallet_balance: number;
  /** Distinct (API customer, external_user_id) pairs — all time. */
  external_users: number;
  /** Distinct end users seen within the dashboard's selected range. */
  active_external_users: number;
  source_stats: Array<{
    source: string;
    visits: number;
    unique_visitors: number;
  }>;
  documents_chart: Array<{
    date: string;
    total: number;
    paid: number;
    test: number;
  }>;
  revenue_chart: Array<{
    date: string;
    users: number;
    downloads: number;
  }>;
};

export type AdminUsers = {
  all_users: number;
  regular_users: number;
  staff_users: number;
  new_users: {
    today: number;
    period: number;
  };
  total_purchases_users: {
    today: number;
    period: number;
  };
  range_label: string;
  range_days: number;
  users: {
    results: User[]; // Replace 'any' with a User type/interface if available
    count: number;
    next: string | null;
    previous: string | null;
    current_page: number;
    total_pages: number;
  };
};

export type AdminUserDetails = {
  user: User;
  purchase_history: Array<{
    id: string;
    template_name: string;
    name: string;
    test: boolean;
    status: string;
    tracking_id: string;
    created_at: string;
    updated_at: string;
  }>;
  transaction_history: Array<{
    id: string;
    type: string;
    amount: number;
    status: string;
    description: string;
    tx_id: string;
    address: string;
    created_at: string;
  }>;
  stats: {
    total_purchases: number;
    paid_purchases: number;
    test_purchases: number;
    total_downloads: number;
    days_since_joined: number;
  };
  wallet: {
    id: string;
    balance: number;
    status: string;
  };
};

export interface DocSection {
  id: string;          // Unique identifier for the section
  title: string;       // Section title
  content: string;     // Markdown content
  codeExamples?: {     // Optional code examples
    title: string;     // Example title
    code: string;      // Code snippet (just the ID pattern)
    description?: string; // Optional description
  }[];
  subsections?: DocSection[]; // Nested subsections
  visualPreview?: {    // Optional visual preview component
    type: 'tracking-site';
    site: 'parcelfinda' | 'myflightlookup';
  };
}

export type SiteSettings = {
  // 1. Contact & Support Configurations
  whatsapp_number: string;
  whatsapp_community_link: string;
  support_email: string;
  telegram_link: string;
  twitter_link: string;
  instagram_link: string;
  tiktok_link: string;
  
  // Hover Button Toggles
  show_whatsapp_on_hover: boolean;
  show_community_on_hover: boolean;
  show_telegram_on_hover: boolean;
  show_instagram_on_hover: boolean;
  show_twitter_on_hover: boolean;
  show_tiktok_on_hover: boolean;

  // 2. Wallet & Financial Constraints
  min_topup_amount: string; // Decimal field usually strings over JSON
  crypto_address: string;
  funding_whatsapp_number: string;
  exchange_rate_override: string;

  // 3. Platform Toggles (Kill Switches)
  maintenance_mode: boolean;
  disable_new_signups: boolean;
  disable_deposits: boolean;
  enable_api_access: boolean;
  require_api_upgrade: boolean;
  api_upgrade_price: string;
  api_tool_discount_percentage: string;
  api_default_rate_limit: number;
  api_session_ttl_minutes: number;

  // 4. Branding Defaults
  global_announcement_text: string;
  global_announcement_link: string;
  enable_global_announcement: boolean;
  online_banking_url?: string;
  escort_site_url?: string;
  
  // 5. Referral Program Configs
  enable_referrals: boolean;
  min_referral_deposit: string;
  referral_percentage: string;
  min_withdrawal_threshold: string;

  // 6. Deposit Promo Configs
  enable_deposit_promo?: boolean;
  deposit_promo_min_amount?: string | number; // Decimal field usually strings over JSON
  deposit_promo_percentage?: string | number; // Decimal field usually strings over JSON
  deposit_promo_max_bonus?: string | number; // Decimal field usually strings over JSON
  deposit_promo_expiry_days?: string | number; // Integer field, form state keeps it as a string
  deposit_promo_message?: string;

  enable_ai_features: boolean;
  manual_purchase_text: string;
  dev_name_obfuscated: string;
  owner_name_obfuscated: string;
  updated_at: string;
  template_cache_version?: number;
  resend_api_key_configured?: boolean;
  resend_webhook_secret_configured?: boolean;
  pusher_app_id_configured?: boolean;
  pusher_key_configured?: boolean;
  pusher_secret_configured?: boolean;
  pusher_cluster_configured?: boolean;
};

export type ApiTheme = {
  primaryColor: string;
  backgroundColor: string;
  textColor: string;
  inputBackground: string;
  borderColor: string;
  borderRadius: string;
  fontFamily: string;
  buttonText: string;
  appearance: "dark" | "light";
  showSharpToolzBranding: boolean;
};

export type TrackingSupportMessage = {
  id: string;
  document_id?: string | null;
  fernway_profile_id?: string | null;
  tracking_id: string;
  document_name: string;
  source: "parcel_finda" | "flight_lookup" | "fernway";
  source_label: string;
  customer_name: string;
  customer_email: string;
  subject: string;
  message: string;
  status: "new" | "read" | "closed";
  created_at: string;
  updated_at: string;
  conversation: TrackingSupportConversationEntry[];
};

export type TrackingSupportConversationEntry = {
  id: string;
  direction: "customer" | "owner";
  body: string;
  sender_email: string;
  delivery_status: "received" | "queued" | "sent" | "delivered" | "delayed" | "bounced" | "failed" | "suppressed" | "complained";
  created_at: string;
};

export type SupportProfile = {
  display_name: string;
  avatar_url: string | null;
};

export type SupportTypingEvent = {
  ticket_id: string;
  sender: "owner" | "customer";
  sender_name?: string;
  is_typing: boolean;
  sent_at?: number;
};

export type TrackingSupportMessagesResponse = {
  results: TrackingSupportMessage[];
  unread_count: number;
  channel: string;
  realtime: SupportRealtimeConfig;
  support_profile?: SupportProfile;
  owner_email?: string;
  owner_email_verified?: boolean;
};

export type SupportRealtimeConfig = {
  enabled: boolean;
  key: string;
  cluster: string;
};

export type ApiKeyRecord = {
  id: string;
  name: string;
  prefix: string;
  scopes: string[];
  allowed_origins: string[];
  active: boolean;
  last_used_at: string | null;
  expires_at: string | null;
  revoked_at: string | null;
  created_at: string;
  secret?: string;
  warning?: string;
};

export type ApiAccessStatus = {
  enabled: boolean;
  upgrade_required: boolean;
  upgrade_price: string;
  tool_discount_percentage: string;
  rate_limit_per_minute: number;
  session_ttl_minutes: number;
  wallet_balance: string;
  wallet_spendable_balance: string;
  entitlement: null | {
    status: "active" | "suspended" | "revoked";
    paid_amount: string;
    activated_at: string;
    updated_at: string;
  };
  configuration: {
    allowed_origins: string[];
    theme: Partial<ApiTheme>;
    created_at: string;
    updated_at: string;
  };
  keys: ApiKeyRecord[];
};

export type EmbedSessionData = {
  id: string;
  status: "pending" | "completed" | "revoked" | "expired";
  operation: "create" | "edit";
  mode: "test" | "paid";
  preview_mode: "standard" | "protected";
  expires_at: string;
  theme: ApiTheme;
  document_id: string | null;
  document_name: string | null;
  prefill: Record<string, string | number | boolean>;
  template: {
    id: string;
    name: string;
    version: number;
    form_fields: FormField[];
    svg_url: string | null;
    svg_patches: SvgPatch[];
    fonts?: Font[];
    protected_preview?: ProtectedPreview | null;
  };
};

export type ProtectedPreviewMatrix = {
  a: number;
  b: number;
  c: number;
  d: number;
  e: number;
  f: number;
};

export type ProtectedPreviewLayer = {
  field_id: string;
  field_type: string;
  option_value: string | null;
  inverted: boolean;
  kind: "text" | "image";
  order: number;
  opacity: number;
  matrix: ProtectedPreviewMatrix;
  x: number;
  y: number;
  width?: number;
  height?: number;
  asset_id?: string;
  asset_url?: string;
  fontFamily?: string;
  fontSize?: number;
  fontWeight?: string;
  fontStyle?: string;
  letterSpacing?: string;
  fill?: string;
  textAnchor?: "start" | "middle" | "end" | string;
};

export type ProtectedPreview = {
  version: number;
  width: number;
  height: number;
  base_url: string;
  layers: ProtectedPreviewLayer[];
};

export interface Campaign {
  id: number;
  name: string;
  description: string | null;
  source: string | null;
  medium: string | null;
  campaign: string | null;
  content: string | null;
  term: string | null;
  source_platform: string | null;
  gclid: string | null;
  fbclid: string | null;
  landing_path: string;
  ref_code: string | null;
  created_at: string;
  last_visit_at: string | null;
}

export interface CampaignWithStats extends Campaign {
  visits: number;
  users: number;
}

export interface CampaignStatsResponse {
  total_sources: number;
  total_traffic: number;
  active_today: number;
  campaigns: CampaignWithStats[];
}

export interface TransformVariable {
  id: number;
  name: string;
  category: 'rotate' | 'scale' | 'translateX' | 'translateY';
  value: number;
  created_at: string;
  updated_at: string;
}
