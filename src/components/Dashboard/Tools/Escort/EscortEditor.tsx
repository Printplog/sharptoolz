import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import {
  AlertTriangle,
  ArrowLeft,
  BadgeCheck,
  CalendarClock,
  Copy,
  Eye,
  EyeOff,
  Images,
  Loader2,
  MessageCircle,
  RefreshCw,
  RotateCcw,
  Save,
  Shield,
  Sparkles,
  Star,
  User as UserIcon,
} from "lucide-react";
import {
  createEscortProfile,
  createEscortReview,
  deleteEscortPhoto,
  deleteEscortReview,
  getEscortDefaults,
  getEscortProfileById,
  getEscortProfiles,
  makeMainEscortPhoto,
  renewEscortProfile,
  reorderEscortPhotos,
  updateAdminEscortSubscription,
  updateEscortProfile,
  updateEscortReview,
  upgradeEscortProfile,
  uploadEscortPhoto,
  type EscortReview,
} from "@/api/escortEndpoints";
import SvgFormTranslatorSkeleton from "@/components/Dashboard/SVGFormTranslator/SvgFormTranslatorSkeleton";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PremiumButton } from "@/components/ui/PremiumButton";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import {
  CreateEscortDialog,
  EscortBillingDialog,
} from "./EscortDialogs";
import { EscortLaunchMenu } from "./EscortLaunchMenu";
import { EscortMessagesTab } from "./EscortMessagesTab";
import { EscortPhotosTab, type QueuedPhotoItem } from "./EscortPhotosTab";
import { EscortPreviewPanel } from "./EscortPreviewPanel";
import { EscortReviewsTab, type ReviewCreateInput } from "./EscortReviewsTab";
import {
  AVAILABILITY_OPTIONS,
  DAY_OPTIONS,
  DEFAULT_ESCORT_FORM,
  SERVICE_OPTIONS,
  TAG_OPTIONS,
  generateRandomPassword,
  parseCommaList,
  useEscortAppBaseUrl,
  type EscortFormState,
} from "./config";

function formatExpiryDate(iso?: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

interface EscortEditorProps {
  profileId?: string;
  adminMode?: boolean;
}

const INPUT_CLASS =
  "bg-white/10 border-white/20 text-white placeholder:text-gray-400 outline-0";

export function EscortEditor({ profileId, adminMode = false }: EscortEditorProps) {
  const isEditing = Boolean(profileId);
  const numericProfileId = profileId ? Number(profileId) : null;
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const queryClient = useQueryClient();

  const detailQueryKey = adminMode
    ? ["admin-escort-profile", profileId]
    : ["escort-profile", profileId];

  const requestedTab = searchParams.get("tab");
  const initialTab =
    isEditing &&
    (requestedTab === "photos" ||
      requestedTab === "messages" ||
      requestedTab === "reviews" ||
      requestedTab === "preview")
      ? requestedTab
      : "editor";

  const [activeTab, setActiveTab] = useState<string>(initialTab);
  const [form, setForm] = useState<EscortFormState>(DEFAULT_ESCORT_FORM);
  const [showPassword, setShowPassword] = useState(false);
  const [queuedPhotos, setQueuedPhotos] = useState<QueuedPhotoItem[]>([]);
  const [queuedReviews, setQueuedReviews] = useState<Array<ReviewCreateInput & { tempId: number }>>([]);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [billingModalMode, setBillingModalMode] = useState<"upgrade" | "renew" | null>(null);
  const [creationError, setCreationError] = useState<string | null>(null);
  const [billingError, setBillingError] = useState<string | null>(null);

  const escortHomeUrl = useEscortAppBaseUrl();

  useEffect(() => {
    const tab = searchParams.get("tab");
    if (
      isEditing &&
      (tab === "editor" ||
        tab === "photos" ||
        tab === "messages" ||
        tab === "reviews" ||
        tab === "preview")
    ) {
      setActiveTab(tab);
    }
  }, [isEditing, searchParams]);

  const defaultsQuery = useQuery({
    queryKey: ["escort-new-defaults"],
    queryFn: getEscortDefaults,
    enabled: !isEditing,
    staleTime: 30 * 1000,
  });

  const summaryQuery = useQuery({
    queryKey: ["escort-profiles"],
    queryFn: getEscortProfiles,
    enabled: isEditing && !adminMode,
    staleTime: 30 * 1000,
  });

  const profileQuery = useQuery({
    queryKey: detailQueryKey,
    queryFn: () => getEscortProfileById(profileId!, adminMode),
    enabled: isEditing,
    staleTime: 30 * 1000,
    refetchOnWindowFocus: true,
  });

  const profile = profileQuery.data;

  useEffect(() => {
    if (!profile) return;
    setForm({
      display_name: profile.display_name || "Elena",
      email: profile.email || "",
      password: profile.password || "",
      age: profile.age ? String(profile.age) : "",
      city: profile.city || "",
      bio: profile.bio || "",
      height: profile.height || "",
      body_type: profile.body_type || "",
      hair: profile.hair || "",
      eyes: profile.eyes || "",
      languages: (profile.languages ?? []).join(", "),
      hourly_rate: profile.hourly_rate ? String(profile.hourly_rate) : "",
      services: profile.services ?? [],
      available_days: profile.available_days ?? [],
      availability: profile.availability || "by_appointment",
      availability_note: profile.availability_note || "",
      is_available_now: Boolean(profile.is_available_now),
      is_verified: Boolean(profile.is_verified),
      show_in_search: profile.show_in_search ?? true,
      show_online: profile.show_online ?? true,
      is_active: profile.is_active ?? true,
      tags: profile.tags ?? [],
      profile_views: String(profile.profile_views ?? 0),
    });
  }, [profile]);

  const setField = <K extends keyof EscortFormState>(key: K, value: EscortFormState[K]) => {
    setForm((prev) => {
      const next = { ...prev, [key]: value };
      if (key === "availability" && value === "not_available") {
        next.is_available_now = false;
      }
      return next;
    });
  };

  const toggleInArray = (key: "services" | "available_days" | "tags", value: string) => {
    setForm((prev) => {
      const list = prev[key];
      return {
        ...prev,
        [key]: list.includes(value) ? list.filter((item) => item !== value) : [...list, value],
      };
    });
  };

  const validateForm = (): boolean => {
    if (form.display_name.trim().length < 2) {
      toast.error("Display name must be at least 2 characters.");
      return false;
    }
    const email = form.email.trim();
    if (!email || !email.includes("@")) {
      toast.error("Please enter a valid sign-in email.");
      return false;
    }
    if (!isEditing && form.password.trim().length < 4) {
      toast.error("Please set a sign-in password (at least 4 characters).");
      return false;
    }
    if (form.age.trim()) {
      const ageNum = Number.parseInt(form.age, 10);
      if (!Number.isFinite(ageNum) || ageNum < 18 || ageNum > 99) {
        toast.error("Age must be between 18 and 99.");
        return false;
      }
    }
    if (form.hourly_rate.trim()) {
      const rateNum = Number.parseInt(form.hourly_rate, 10);
      if (!Number.isFinite(rateNum) || rateNum < 50 || rateNum > 5000) {
        toast.error("Hourly rate must be between $50 and $5,000.");
        return false;
      }
    }
    return true;
  };

  const buildPayload = () => {
    const parsedAge = form.age.trim() ? Number.parseInt(form.age, 10) : null;
    const parsedRate = form.hourly_rate.trim() ? Number.parseInt(form.hourly_rate, 10) : null;
    const parsedViews = form.profile_views.trim() ? Number.parseInt(form.profile_views, 10) : 0;
    return {
      display_name: form.display_name.trim(),
      email: form.email.trim().toLowerCase(),
      ...(form.password.trim() ? { password: form.password.trim() } : {}),
      age: Number.isFinite(parsedAge) ? parsedAge : null,
      city: form.city.trim(),
      bio: form.bio.trim(),
      height: form.height.trim(),
      body_type: form.body_type.trim(),
      hair: form.hair.trim(),
      eyes: form.eyes.trim(),
      languages: parseCommaList(form.languages),
      hourly_rate: Number.isFinite(parsedRate) ? parsedRate : null,
      services: form.services,
      available_days: form.available_days,
      availability: form.availability,
      availability_note: form.availability_note.trim(),
      is_available_now: form.is_available_now,
      is_verified: form.is_verified,
      show_in_search: form.show_in_search,
      show_online: form.show_online,
      is_active: form.is_active,
      tags: form.tags,
      profile_views: Number.isFinite(parsedViews) && parsedViews >= 0 ? parsedViews : 0,
    };
  };

  const createMutation = useMutation({
    mutationFn: async ({ isTest }: { isTest: boolean }) => {
      const created = await createEscortProfile(
        {
          test: isTest,
          send_credentials_email: false,
          ...buildPayload(),
        },
        adminMode,
      );
      if (queuedPhotos.length > 0) {
        for (const item of queuedPhotos) {
          await uploadEscortPhoto(created.id, item.file, adminMode);
        }
      }
      if (queuedReviews.length > 0) {
        for (const rev of queuedReviews) {
          await createEscortReview(
            created.id,
            {
              author_name: rev.author_name,
              rating: rev.rating,
              comment: rev.comment,
              verified: rev.verified,
              days_ago: rev.days_ago,
            },
            adminMode,
          );
        }
      }
      if (queuedPhotos.length > 0 || queuedReviews.length > 0) {
        return await getEscortProfileById(created.id, adminMode);
      }
      return created;
    },
    onSuccess: (created) => {
      void queryClient.invalidateQueries({ queryKey: ["escort-profiles"] });
      if (adminMode) {
        void queryClient.invalidateQueries({ queryKey: ["admin-escort-profiles"] });
      }
      queryClient.setQueryData(
        adminMode ? ["admin-escort-profile", String(created.id)] : ["escort-profile", String(created.id)],
        created,
      );
      setCreationError(null);
      toast.success(
        adminMode
          ? "Showcase profile created!"
          : created.is_test_profile
            ? "Test escort profile created. Shows unverified test warning until upgraded to Live."
            : "Live escort profile activated!",
      );
      setTimeout(() => {
        setShowCreateModal(false);
        navigate(adminMode ? `/admin/escort-profiles/${created.id}` : `/escort-profiles/${created.id}`);
      }, 400);
    },
    onError: (err: unknown) => {
      const msg =
        (err as { response?: { data?: { error?: string } } })?.response?.data?.error ||
        "Failed to create escort profile.";
      setCreationError(msg);
      toast.error(msg);
    },
  });

  const saveMutation = useMutation({
    mutationFn: (overridePayload?: Record<string, unknown>) =>
      updateEscortProfile(profileId!, overridePayload ?? buildPayload(), adminMode),
    onSuccess: (data) => {
      queryClient.setQueryData(detailQueryKey, data);
      void queryClient.invalidateQueries({ queryKey: ["escort-profiles"] });
      void queryClient.invalidateQueries({ queryKey: ["admin-escort-profiles"] });
      toast.success("Escort profile saved");
    },
    onError: (err: unknown) => {
      const msg =
        (err as { response?: { data?: { error?: string } } })?.response?.data?.error ||
        "Failed to save profile changes.";
      toast.error(msg);
    },
  });

  const upgradeMutation = useMutation({
    mutationFn: () => upgradeEscortProfile(profileId!),
    onSuccess: (data) => {
      queryClient.setQueryData(detailQueryKey, data);
      void queryClient.invalidateQueries({ queryKey: ["escort-profiles"] });
      setBillingError(null);
      setBillingModalMode(null);
      toast.success("Profile upgraded to Live Mode for 30 days!");
    },
    onError: (err: unknown) => {
      const msg =
        (err as { response?: { data?: { error?: string } } })?.response?.data?.error ||
        "Failed to activate live profile.";
      setBillingError(msg);
      toast.error(msg);
    },
  });

  const renewMutation = useMutation({
    mutationFn: () => renewEscortProfile(profileId!),
    onSuccess: (data) => {
      queryClient.setQueryData(detailQueryKey, data);
      void queryClient.invalidateQueries({ queryKey: ["escort-profiles"] });
      setBillingError(null);
      setBillingModalMode(null);
      toast.success("Subscription renewed for 30 more days!");
    },
    onError: (err: unknown) => {
      const msg =
        (err as { response?: { data?: { error?: string } } })?.response?.data?.error ||
        "Failed to renew subscription.";
      setBillingError(msg);
      toast.error(msg);
    },
  });

  const adminSubscriptionMutation = useMutation({
    mutationFn: (action: "activate" | "extend" | "set_test" | "expire") =>
      updateAdminEscortSubscription(profileId!, action, 30),
    onSuccess: (data, action) => {
      queryClient.setQueryData(detailQueryKey, data);
      void queryClient.invalidateQueries({ queryKey: ["admin-escort-profiles"] });
      void queryClient.invalidateQueries({ queryKey: ["escort-profiles"] });
      const labels: Record<typeof action, string> = {
        activate: "Profile set to Live Mode for 30 days.",
        extend: "Subscription extended by +30 days.",
        set_test: "Profile switched to Test Mode.",
        expire: "Subscription marked as Expired.",
      };
      toast.success(labels[action]);
    },
    onError: () => toast.error("Failed to update subscription."),
  });

  const photoUploadMutation = useMutation({
    mutationFn: async (files: FileList) => {
      for (const file of Array.from(files)) {
        await uploadEscortPhoto(profileId!, file, adminMode);
      }
      return await getEscortProfileById(profileId!, adminMode);
    },
    onSuccess: (updated) => {
      queryClient.setQueryData(detailQueryKey, updated);
      void queryClient.invalidateQueries({ queryKey: ["escort-profiles"] });
      toast.success("Photos uploaded and published.");
    },
    onError: (err: unknown) => {
      const msg =
        (err as { response?: { data?: { image?: string[]; error?: string } } })?.response?.data
          ?.image?.[0] ||
        (err as { response?: { data?: { error?: string } } })?.response?.data?.error ||
        "Failed to upload photo.";
      toast.error(msg);
    },
  });

  const photoDeleteMutation = useMutation({
    mutationFn: (photoId: number) => deleteEscortPhoto(profileId!, photoId, adminMode),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: detailQueryKey });
      void queryClient.invalidateQueries({ queryKey: ["escort-profiles"] });
      toast.success("Photo removed.");
    },
    onError: () => toast.error("Failed to remove photo."),
  });

  const photoMainMutation = useMutation({
    mutationFn: (photoId: number) => makeMainEscortPhoto(profileId!, photoId, adminMode),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: detailQueryKey });
      void queryClient.invalidateQueries({ queryKey: ["escort-profiles"] });
      toast.success("Main cover photo updated.");
    },
  });

  const photoReorderMutation = useMutation({
    mutationFn: (ids: number[]) => reorderEscortPhotos(profileId!, ids, adminMode),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: detailQueryKey });
    },
  });

  const addReviewMutation = useMutation({
    mutationFn: (input: ReviewCreateInput) =>
      createEscortReview(profileId!, input, adminMode),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: detailQueryKey });
      toast.success("Review added.");
    },
    onError: (err: unknown) => {
      const msg =
        (err as { response?: { data?: { error?: string } } })?.response?.data?.error ||
        "Failed to add review.";
      toast.error(msg);
    },
  });

  const addStarterPackMutation = useMutation({
    mutationFn: async (items: ReviewCreateInput[]) => {
      for (const item of items) {
        await createEscortReview(profileId!, item, adminMode);
      }
    },
    onSuccess: (_data, items) => {
      void queryClient.invalidateQueries({ queryKey: detailQueryKey });
      toast.success(`Added ${items.length} starter reviews.`);
    },
    onError: () => toast.error("Failed to add starter reviews."),
  });

  const toggleReviewMutation = useMutation({
    mutationFn: (rev: EscortReview) =>
      updateEscortReview(
        profileId!,
        rev.id,
        { status: rev.status === "visible" ? "hidden" : "visible" },
        adminMode,
      ),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: detailQueryKey });
      toast.success("Review visibility updated.");
    },
  });

  const deleteReviewMutation = useMutation({
    mutationFn: (reviewId: number) => deleteEscortReview(profileId!, reviewId, adminMode),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: detailQueryKey });
      toast.success("Review deleted.");
    },
  });

  const handleQueueAdd = (files: FileList | null) => {
    if (!files) return;
    const slots = Math.max(0, 6 - queuedPhotos.length);
    const next = Array.from(files)
      .slice(0, slots)
      .map((file) => ({
        id: `${Date.now()}-${Math.random().toString(36).slice(2)}`,
        file,
        previewUrl: URL.createObjectURL(file),
      }));
    setQueuedPhotos((prev) => [...prev, ...next]);
  };

  const handleQueueRemove = (id: string) => {
    setQueuedPhotos((prev) => {
      const target = prev.find((p) => p.id === id);
      if (target) URL.revokeObjectURL(target.previewUrl);
      return prev.filter((p) => p.id !== id);
    });
  };

  const handleQueueMakeMain = (id: string) => {
    setQueuedPhotos((prev) => {
      const idx = prev.findIndex((p) => p.id === id);
      if (idx <= 0) return prev;
      const picked = prev[idx];
      return [picked, ...prev.slice(0, idx), ...prev.slice(idx + 1)];
    });
  };

  const handleMovePhoto = (photoId: number, direction: -1 | 1) => {
    if (!profile) return;
    const list = [...profile.photos];
    const idx = list.findIndex((p) => p.id === photoId);
    const nextIdx = idx + direction;
    if (idx < 0 || nextIdx < 0 || nextIdx >= list.length) return;
    const [moved] = list.splice(idx, 1);
    list.splice(nextIdx, 0, moved);
    photoReorderMutation.mutate(list.map((p) => p.id));
  };

  const handleCopyCredentials = () => {
    navigator.clipboard.writeText(
      `Website: ${escortHomeUrl}\nEmail: ${form.email}\nPassword: ${form.password}`,
    );
    toast.success("Login credentials copied!");
  };

  if ((isEditing && profileQuery.isLoading) || (!isEditing && defaultsQuery.isLoading)) {
    return <SvgFormTranslatorSkeleton />;
  }

  if (isEditing && (profileQuery.isError || !profile)) {
    return (
      <div className="dashboard-content py-16 text-center space-y-4">
        <p className="text-red-400 text-sm">Could not load this escort profile.</p>
        <Button asChild variant="outline">
          <Link to={adminMode ? "/admin/escort-profiles" : "/escort-profiles"}>Back to Profiles</Link>
        </Button>
      </div>
    );
  }

  const monthlyPrice = defaultsQuery.data?.monthly_price ?? summaryQuery.data?.monthly_price ?? 15.0;
  const walletBalance = defaultsQuery.data?.wallet_balance ?? summaryQuery.data?.wallet_balance ?? 0;
  const isLive = isEditing ? Boolean(profile?.is_live) : false;
  const isTestProfile = isEditing ? Boolean(profile?.is_test_profile) : true;
  const isExpired = profile?.subscription_status === "expired";
  const unreadCount = profile?.unread_messages_count ?? 0;
  const photoUrls = isEditing
    ? (profile?.photos ?? []).map((p) => p.url)
    : queuedPhotos.map((q) => q.previewUrl);

  const loginUrl = `${escortHomeUrl}/?auth=login`;
  const publicProfileSlug = profile?.public_id || numericProfileId;
  const publicProfileUrl = publicProfileSlug ? `${escortHomeUrl}/profiles/${publicProfileSlug}` : null;
  const loggedInUrl =
    isEditing && profile?.auth_token
      ? `${escortHomeUrl}/dashboard?token=${encodeURIComponent(profile.auth_token)}`
      : null;

  const statusBadge =
    isEditing && profile
      ? isLive
        ? {
            label: `Live Mode (${profile.days_remaining}d left)`,
            className: "text-emerald-300 bg-emerald-500/10 border-emerald-400/30",
          }
        : isExpired
          ? {
              label: "Expired (Test Warning Active)",
              className: "text-red-300 bg-red-500/10 border-red-400/30",
            }
          : {
              label: "Test Mode (Unverified Notice)",
              className: "text-amber-300 bg-amber-500/10 border-amber-400/30",
            }
      : null;

  const toggleItems: Array<{
    key: "show_in_search" | "is_verified" | "is_available_now" | "show_online";
    label: string;
    description: string;
  }> = [
    {
      key: "show_in_search",
      label: "Show Profile on Website",
      description: "Toggle ON to publish this profile publicly, or OFF to hide from visitors.",
    },
    {
      key: "is_verified",
      label: "Verified Badge",
      description: "Displays the verified badge on the profile (Live Mode required).",
    },
    {
      key: "is_available_now",
      label: "Available Now Pill",
      description: "Highlights the profile as immediately available on search cards.",
    },
    {
      key: "show_online",
      label: "Show Online Status",
      description: "Displays the active/online indicator on the profile and chat.",
    },
  ];

  const actionButtons = (
    <div className="pt-4 border-t border-white/20 flex flex-col lg:flex-row justify-end gap-4 items-center">
      {isEditing && !adminMode && !isLive && (
        <PremiumButton
          text={`Upgrade to Live ($${monthlyPrice.toFixed(2)}/mo)`}
          icon={Sparkles}
          onClick={() => {
            setBillingError(null);
            setBillingModalMode("upgrade");
          }}
          variant="outline"
          noShadow
          className="text-xs w-full lg:w-auto"
        />
      )}

      {isEditing && !adminMode && isLive && (
        <PremiumButton
          text={`Renew +30 Days ($${monthlyPrice.toFixed(2)})`}
          icon={RefreshCw}
          onClick={() => {
            setBillingError(null);
            setBillingModalMode("renew");
          }}
          variant="outline"
          noShadow
          className="text-xs w-full lg:w-auto"
        />
      )}

      {isEditing ? (
        <>
          <PremiumButton
            text={saveMutation.isPending ? "Updating..." : "Update Profile"}
            icon={saveMutation.isPending ? Loader2 : Save}
            onClick={() => {
              if (validateForm()) saveMutation.mutate(undefined);
            }}
            disabled={saveMutation.isPending}
            variant="outline"
            noShadow
            className="text-xs w-full lg:w-auto"
          />

          <EscortLaunchMenu
            homeUrl={escortHomeUrl}
            loginUrl={loginUrl}
            profileUrl={publicProfileUrl}
            loggedInUrl={loggedInUrl}
          />
        </>
      ) : (
        <PremiumButton
          text={
            createMutation.isPending && adminMode
              ? "Creating Showcase Profile..."
              : adminMode
                ? "Create Showcase Profile"
                : "Create Profile"
          }
          icon={createMutation.isPending && adminMode ? Loader2 : Sparkles}
          disabled={adminMode && createMutation.isPending}
          onClick={() => {
            if (!validateForm()) return;
            setCreationError(null);
            if (adminMode) {
              createMutation.mutate({ isTest: false });
            } else {
              setShowCreateModal(true);
            }
          }}
          noShadow
          className="text-xs w-full lg:w-auto"
        />
      )}
    </div>
  );

  return (
    <div className="dashboard-content space-y-6 w-full max-w-full overflow-x-hidden">
      {/* Back button */}
      <div>
        <Button
          asChild
          variant="ghost"
          className="text-white/70 hover:text-white hover:bg-white/10 -ml-2"
        >
          <Link to={adminMode ? "/admin/escort-profiles" : "/escort-profiles"}>
            <ArrowLeft className="size-4 mr-2" />
            {adminMode ? "Back to All Escort Profiles" : "Back to Escort Website"}
          </Link>
        </Button>
      </div>

      {/* Admin subscription banner */}
      {adminMode && isEditing && profile && (
        <div className="rounded-xl border border-primary/25 bg-white/[0.04] p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="inline-flex items-center gap-1.5 font-semibold text-primary">
                <Shield className="size-3.5" />
                Admin Management
              </span>
              {profile.owner ? (
                <>
                  <span className="text-white/30">•</span>
                  <span className="text-white/70">
                    Owner:{" "}
                    <Link
                      to={`/admin/users?search=${encodeURIComponent(profile.owner.email)}`}
                      className="text-white hover:text-primary underline underline-offset-2 font-medium"
                    >
                      {profile.owner.username} ({profile.owner.email})
                    </Link>
                  </span>
                </>
              ) : (
                <>
                  <span className="text-white/30">•</span>
                  <span className="rounded-full border border-white/15 bg-white/5 px-2 py-0.5 text-[11px] text-white/80">
                    Showcase / Admin Dummy Profile
                  </span>
                </>
              )}
            </div>
            <div className="text-xs text-white/55">
              Status:{" "}
              <span className="text-white font-medium capitalize">
                {profile.subscription_status}
              </span>
              {profile.subscription_expires_at && (
                <>
                  {" · "}
                  Expires{" "}
                  <span className="text-white/80">
                    {formatExpiryDate(profile.subscription_expires_at)}
                  </span>{" "}
                  ({profile.days_remaining}d left)
                </>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={adminSubscriptionMutation.isPending}
              onClick={() => adminSubscriptionMutation.mutate(isLive ? "extend" : "activate")}
              className="h-8 text-xs bg-emerald-500/10 border-emerald-400/30 text-emerald-300 hover:bg-emerald-500/20 hover:text-emerald-200"
            >
              {isLive ? "Extend +30 Days" : "Activate Live (30d)"}
            </Button>
            {profile.subscription_status !== "test" && (
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={adminSubscriptionMutation.isPending}
                onClick={() => adminSubscriptionMutation.mutate("set_test")}
                className="h-8 text-xs bg-white/5 border-white/15 text-white/80 hover:bg-white/10 hover:text-white"
              >
                Set Test Mode
              </Button>
            )}
            {profile.subscription_status !== "expired" && (
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={adminSubscriptionMutation.isPending}
                onClick={() => adminSubscriptionMutation.mutate("expire")}
                className="h-8 text-xs bg-red-500/10 border-red-400/30 text-red-300 hover:bg-red-500/20 hover:text-red-200"
              >
                Mark Expired
              </Button>
            )}
          </div>
        </div>
      )}

      {/* Tabs */}
      <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full px-0">
        <TabsList className="bg-white/10 w-full flex-wrap h-auto">
          <TabsTrigger value="editor" className="gap-1.5">
            <UserIcon className="w-4 h-4" />
            Profile &amp; Settings
          </TabsTrigger>
          <TabsTrigger value="photos" className="gap-1.5">
            <Images className="w-4 h-4" />
            Photos ({isEditing ? profile?.photos.length ?? 0 : queuedPhotos.length})
          </TabsTrigger>
          <TabsTrigger value="messages" className="gap-1.5">
            <MessageCircle className="w-4 h-4" />
            Messages
            {unreadCount > 0 && (
              <span className="ml-0.5 rounded-full bg-primary/20 border border-primary/40 text-primary px-1.5 py-0 text-[10px] font-bold">
                {unreadCount}
              </span>
            )}
          </TabsTrigger>
          <TabsTrigger value="reviews" className="gap-1.5">
            <Star className="w-4 h-4" />
            Reviews &amp; Rating ({isEditing ? profile?.reviews.length ?? 0 : queuedReviews.length})
          </TabsTrigger>
          <TabsTrigger value="preview" className="gap-1.5">
            <Eye className="w-4 h-4" />
            Live Site Preview
          </TabsTrigger>
        </TabsList>

        <TabsContent value="editor" className="space-y-4">
          <div className="stz-hosted-form-panel bg-white/5 border border-white/10 rounded-lg p-4 sm:p-6 space-y-6">
            {/* Panel header */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-xl font-semibold text-white">
                {isEditing ? "Escort Profile Settings" : "New Escort Profile"}
              </h2>

              <div className="flex items-center gap-2">
                {isEditing ? (
                  <EscortLaunchMenu
                    homeUrl={escortHomeUrl}
                    loginUrl={loginUrl}
                    profileUrl={publicProfileUrl}
                    loggedInUrl={loggedInUrl}
                    size="sm"
                  />
                ) : (
                  <Button
                    type="button"
                    onClick={() => {
                      setForm(DEFAULT_ESCORT_FORM);
                      toast.success("Form reset to defaults.");
                    }}
                    variant="outline"
                    size="sm"
                    className="gap-2 border-white/20 text-white hover:bg-white/10 hover:text-white bg-transparent"
                  >
                    <RotateCcw className="w-4 h-4" />
                    Reset
                  </Button>
                )}
              </div>
            </div>

            {/* Editing mode top credentials + status strip */}
            {isEditing && profile && (
              <div className="pb-4 border-b border-white/10 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3 text-sm">
                  <div className="flex flex-wrap items-center gap-4">
                    <div>
                      <span className="text-white/50 text-xs mr-2">Sign-in Email:</span>
                      <span className="font-mono text-primary py-1 px-3 border border-primary bg-primary/10 rounded-full text-xs sm:text-sm">
                        {profile.email}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          navigator.clipboard.writeText(profile.email);
                          toast.success("Email copied!");
                        }}
                        className="ml-2 text-white/60 hover:text-white inline-flex items-center cursor-pointer"
                        title="Copy sign-in email"
                      >
                        <Copy className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <div>
                      <span className="text-white/50 text-xs mr-2">Password:</span>
                      <span className="font-mono text-white text-xs sm:text-sm">
                        {showPassword ? form.password || "••••••••" : "••••••••"}
                      </span>
                      <button
                        type="button"
                        onClick={() => setShowPassword((v) => !v)}
                        className="ml-2 text-white/60 hover:text-white inline-flex items-center cursor-pointer"
                        title={showPassword ? "Hide password" : "Show password"}
                      >
                        {showPassword ? (
                          <EyeOff className="w-3.5 h-3.5" />
                        ) : (
                          <Eye className="w-3.5 h-3.5" />
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={handleCopyCredentials}
                        className="ml-2 text-white/60 hover:text-white inline-flex items-center cursor-pointer"
                        title="Copy email & password"
                      >
                        <Copy className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    {statusBadge && (
                      <span
                        className={cn(
                          "px-2.5 py-0.5 rounded-full text-xs border font-semibold inline-flex items-center gap-1",
                          statusBadge.className,
                        )}
                      >
                        <BadgeCheck className="size-3.5" />
                        {statusBadge.label}
                      </span>
                    )}
                  </div>
                </div>

                {isTestProfile && (
                  <div className="rounded-lg border border-amber-400/30 bg-amber-500/10 px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
                    <div className="flex items-start gap-2.5 text-amber-200">
                      <AlertTriangle className="size-4 text-amber-300 shrink-0 mt-0.5" />
                      <span>
                        <strong>Unverified Test Notice Active:</strong> Visitors see a polite warning on this profile asking them not to send payments or book while in test mode. Upgrade to Live to verify and clear the warning.
                      </span>
                    </div>
                    {!adminMode && (
                      <Button
                        type="button"
                        size="sm"
                        onClick={() => {
                          setBillingError(null);
                          setBillingModalMode("upgrade");
                        }}
                        className="h-8 px-3 rounded-full bg-amber-400 text-black hover:bg-amber-300 font-semibold text-xs shrink-0"
                      >
                        Activate Live Now (${monthlyPrice.toFixed(2)}/mo)
                      </Button>
                    )}
                  </div>
                )}

                {profile.needs_renewal_reminder && !adminMode && (
                  <div
                    className={cn(
                      "rounded-lg border px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs",
                      isExpired
                        ? "bg-red-500/10 border-red-400/30 text-red-200"
                        : "bg-amber-500/10 border-amber-400/30 text-amber-200",
                    )}
                  >
                    <div className="flex items-center gap-2">
                      <CalendarClock className="w-4 h-4 shrink-0" />
                      <span>
                        {isExpired
                          ? "Subscription expired — Renew for 30 days to restore Live status."
                          : `Live subscription expires ${formatExpiryDate(profile.subscription_expires_at)} (${profile.days_remaining}d left).`}
                      </span>
                    </div>
                    <Button
                      type="button"
                      size="sm"
                      onClick={() => {
                        setBillingError(null);
                        setBillingModalMode("renew");
                      }}
                      className="h-8 px-3 rounded-full bg-primary text-black hover:bg-primary/90 font-semibold text-xs"
                    >
                      Renew 30 Days (${monthlyPrice.toFixed(2)})
                    </Button>
                  </div>
                )}

                {unreadCount > 0 && (
                  <div className="rounded-lg border border-primary/25 bg-primary/10 px-4 py-2.5 flex items-center justify-between gap-3 text-xs">
                    <span className="text-primary font-medium">
                      You have {unreadCount} unread visitor{" "}
                      {unreadCount === 1 ? "message" : "messages"} waiting for a reply.
                    </span>
                    <Button
                      type="button"
                      size="sm"
                      onClick={() => setActiveTab("messages")}
                      className="h-7 rounded-full bg-primary text-black hover:bg-primary/90 font-semibold text-xs"
                    >
                      Open Messages
                    </Button>
                  </div>
                )}
              </div>
            )}

            {/* Single-column SharpToolz form */}
            <div className="space-y-6">
              {/* 1. Account Login */}
              <div className="space-y-4">
                <h3 className="text-sm font-medium text-white/80">
                  Escort Account Login
                </h3>

                <div className="space-y-2">
                  <Label className="text-white/90 text-sm font-medium block">
                    Sign-In Email
                  </Label>
                  <Input
                    type="email"
                    value={form.email}
                    onChange={(e) => setField("email", e.target.value)}
                    placeholder="elena@example.com"
                    className={INPUT_CLASS}
                  />
                </div>

                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <Label className="text-white/90 text-sm font-medium block">
                      {isEditing ? "Sign-In Password (leave blank to keep current)" : "Sign-In Password"}
                    </Label>
                    <button
                      type="button"
                      onClick={() => setField("password", generateRandomPassword())}
                      className="text-xs font-medium text-primary hover:underline cursor-pointer"
                    >
                      Generate
                    </button>
                  </div>
                  <div className="relative">
                    <Input
                      type={showPassword ? "text" : "password"}
                      value={form.password}
                      onChange={(e) => setField("password", e.target.value)}
                      placeholder={isEditing ? "••••••••" : "password123"}
                      className={`${INPUT_CLASS} pr-10`}
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-white/50 hover:text-white cursor-pointer"
                      aria-label={showPassword ? "Hide password" : "Show password"}
                    >
                      {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                    </button>
                  </div>
                </div>
              </div>

              {/* 2. Public Escort Profile */}
              <div className="pt-5 border-t border-white/10 space-y-4">
                <h3 className="text-sm font-medium text-white/80">
                  Public Escort Profile
                </h3>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div className="space-y-2">
                    <Label className="text-white/90 text-sm font-medium block">
                      Display Name
                    </Label>
                    <Input
                      value={form.display_name}
                      onChange={(e) => setField("display_name", e.target.value)}
                      placeholder="Elena"
                      className={INPUT_CLASS}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label className="text-white/90 text-sm font-medium block">
                      Age
                    </Label>
                    <Input
                      type="number"
                      min={18}
                      max={99}
                      value={form.age}
                      onChange={(e) => setField("age", e.target.value)}
                      placeholder="24"
                      className={INPUT_CLASS}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label className="text-white/90 text-sm font-medium block">
                      Rate ($/hr)
                    </Label>
                    <Input
                      type="number"
                      min={50}
                      max={5000}
                      value={form.hourly_rate}
                      onChange={(e) => setField("hourly_rate", e.target.value)}
                      placeholder="500"
                      className={INPUT_CLASS}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label className="text-white/90 text-sm font-medium block">
                      City / Location
                    </Label>
                    <Input
                      value={form.city}
                      onChange={(e) => setField("city", e.target.value)}
                      placeholder="New York, NY"
                      className={INPUT_CLASS}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label className="text-white/90 text-sm font-medium block">
                      Availability Schedule
                    </Label>
                    <Select
                      value={form.availability}
                      onValueChange={(v) =>
                        setField(
                          "availability",
                          v as EscortFormState["availability"],
                        )
                      }
                    >
                      <SelectTrigger className={INPUT_CLASS}>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {AVAILABILITY_OPTIONS.map((opt) => (
                          <SelectItem key={opt.value} value={opt.value}>
                            {opt.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                <div className="space-y-2">
                  <Label className="text-white/90 text-sm font-medium block">
                    About / Bio ({form.bio.length}/600)
                  </Label>
                  <Textarea
                    rows={3}
                    maxLength={600}
                    value={form.bio}
                    onChange={(e) => setField("bio", e.target.value)}
                    placeholder="Write a warm, detailed profile introduction..."
                    className={INPUT_CLASS}
                  />
                </div>

                <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                  <div className="space-y-2">
                    <Label className="text-white/90 text-sm font-medium block">
                      Height
                    </Label>
                    <Input
                      value={form.height}
                      onChange={(e) => setField("height", e.target.value)}
                      placeholder={`5'6"`}
                      className={INPUT_CLASS}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label className="text-white/90 text-sm font-medium block">
                      Body Type
                    </Label>
                    <Input
                      value={form.body_type}
                      onChange={(e) => setField("body_type", e.target.value)}
                      placeholder="Slim"
                      className={INPUT_CLASS}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label className="text-white/90 text-sm font-medium block">
                      Hair
                    </Label>
                    <Input
                      value={form.hair}
                      onChange={(e) => setField("hair", e.target.value)}
                      placeholder="Brunette"
                      className={INPUT_CLASS}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label className="text-white/90 text-sm font-medium block">
                      Eyes
                    </Label>
                    <Input
                      value={form.eyes}
                      onChange={(e) => setField("eyes", e.target.value)}
                      placeholder="Brown"
                      className={INPUT_CLASS}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label className="text-white/90 text-sm font-medium block">
                      Languages (comma separated)
                    </Label>
                    <Input
                      value={form.languages}
                      onChange={(e) => setField("languages", e.target.value)}
                      placeholder="English, Spanish"
                      className={INPUT_CLASS}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label className="text-white/90 text-sm font-medium block">
                      Availability Note
                    </Label>
                    <Input
                      value={form.availability_note}
                      onChange={(e) => setField("availability_note", e.target.value)}
                      placeholder="Flexible for evening dinners..."
                      className={INPUT_CLASS}
                    />
                  </div>
                </div>
              </div>

              {/* 3. Days, Services & Home Sections */}
              <div className="pt-5 border-t border-white/10 space-y-5">
                <div className="space-y-2">
                  <Label className="text-white/90 text-sm font-medium block">
                    Days Available
                  </Label>
                  <div className="flex flex-wrap gap-2">
                    {DAY_OPTIONS.map((day) => {
                      const active = form.available_days.includes(day);
                      return (
                        <button
                          key={day}
                          type="button"
                          onClick={() => toggleInArray("available_days", day)}
                          className={cn(
                            "px-3.5 py-1.5 rounded-full text-xs border transition-colors cursor-pointer",
                            active
                              ? "bg-primary/15 border-primary text-primary font-semibold"
                              : "bg-white/5 border-white/20 text-white/80 hover:bg-white/15 hover:text-white",
                          )}
                        >
                          {day}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="space-y-2">
                  <Label className="text-white/90 text-sm font-medium block">
                    Services / Date Types
                  </Label>
                  <div className="flex flex-wrap gap-2">
                    {SERVICE_OPTIONS.map((service) => {
                      const active = form.services.includes(service);
                      return (
                        <button
                          key={service}
                          type="button"
                          onClick={() => toggleInArray("services", service)}
                          className={cn(
                            "px-3.5 py-1.5 rounded-full text-xs border transition-colors cursor-pointer",
                            active
                              ? "bg-primary/15 border-primary text-primary font-semibold"
                              : "bg-white/5 border-white/20 text-white/80 hover:bg-white/15 hover:text-white",
                          )}
                        >
                          {service}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="space-y-2">
                  <Label className="text-white/90 text-sm font-medium block">
                    Home Page Sections
                  </Label>
                  <div className="flex flex-wrap gap-2">
                    {TAG_OPTIONS.map((tag) => {
                      const active = form.tags.includes(tag.value);
                      return (
                        <button
                          key={tag.value}
                          type="button"
                          onClick={() => toggleInArray("tags", tag.value)}
                          className={cn(
                            "px-3.5 py-1.5 rounded-full text-xs border transition-colors cursor-pointer",
                            active
                              ? "bg-primary/15 border-primary text-primary font-semibold"
                              : "bg-white/5 border-white/20 text-white/80 hover:bg-white/15 hover:text-white",
                          )}
                        >
                          {tag.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* 4. Visibility & Status Controls */}
              <div className="pt-5 border-t border-white/10 space-y-2.5">
                <h3 className="text-sm font-medium text-white/80 mb-3">
                  Visibility &amp; Status Controls
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {toggleItems.map((item) => {
                    const checked = form[item.key];
                    return (
                      <div
                        key={item.key}
                        onClick={() => setField(item.key, !checked)}
                        className="flex items-center gap-3 px-6 py-4 bg-white/5 rounded-full hover:bg-white/10 transition-colors cursor-pointer border border-white/10"
                      >
                        <Checkbox
                          id={`escort-${item.key}`}
                          checked={checked}
                          onCheckedChange={(v) => setField(item.key, Boolean(v))}
                          onClick={(e) => e.stopPropagation()}
                          className="border-white/30 data-[state=checked]:bg-primary data-[state=checked]:text-black shrink-0"
                        />
                        <div className="min-w-0 flex-1">
                          <Label
                            htmlFor={`escort-${item.key}`}
                            className="text-white text-sm font-medium cursor-pointer block"
                          >
                            {item.label}
                          </Label>
                          <p className="text-[11px] text-white/50 truncate">
                            {item.description}
                          </p>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            {actionButtons}
          </div>
        </TabsContent>

        <TabsContent value="photos">
          <EscortPhotosTab
            isEditing={isEditing}
            photos={profile?.photos ?? []}
            queuedPhotos={queuedPhotos}
            onQueueAdd={handleQueueAdd}
            onQueueRemove={handleQueueRemove}
            onQueueMakeMain={handleQueueMakeMain}
            onUpload={(files) => files && files.length > 0 && photoUploadMutation.mutate(files)}
            onDelete={(photoId) => photoDeleteMutation.mutate(photoId)}
            onMakeMain={(photoId) => photoMainMutation.mutate(photoId)}
            onMove={handleMovePhoto}
            isBusy={
              photoUploadMutation.isPending ||
              photoDeleteMutation.isPending ||
              photoMainMutation.isPending ||
              photoReorderMutation.isPending
            }
          />
        </TabsContent>

        <TabsContent value="messages">
          <EscortMessagesTab profileId={numericProfileId} adminMode={adminMode} />
        </TabsContent>

        <TabsContent value="reviews">
          <EscortReviewsTab
            isEditing={isEditing}
            reviews={
              isEditing
                ? (profile?.reviews ?? [])
                : queuedReviews.map((rev) => ({
                    id: rev.tempId,
                    author_name: rev.author_name,
                    rating: rev.rating,
                    comment: rev.comment,
                    verified: rev.verified,
                    status: "visible" as const,
                    created_at: new Date(
                      Date.now() - (rev.days_ago ?? 0) * 86_400_000,
                    ).toISOString(),
                  }))
            }
            stats={profile?.stats}
            profileViews={form.profile_views}
            onProfileViewsChange={(val) => setField("profile_views", val)}
            onSaveProfileViews={() => {
              if (!isEditing) {
                toast.success("Initial views counter saved for creation.");
                return;
              }
              const parsed = Number.parseInt(form.profile_views || "0", 10);
              saveMutation.mutate({
                profile_views: Number.isFinite(parsed) && parsed >= 0 ? parsed : 0,
              });
            }}
            onAddReview={async (input) => {
              if (!isEditing) {
                setQueuedReviews((prev) => [
                  { ...input, tempId: -(Date.now() + prev.length) },
                  ...prev,
                ]);
                toast.success("Rating & review queued for profile creation.");
                return;
              }
              await addReviewMutation.mutateAsync(input);
            }}
            onAddStarterPack={async (items) => {
              if (!isEditing) {
                const base = Date.now();
                setQueuedReviews((prev) => [
                  ...items.map((item, idx) => ({
                    ...item,
                    tempId: -(base + prev.length + idx + 1),
                  })),
                  ...prev,
                ]);
                toast.success(`Queued ${items.length} starter reviews.`);
                return;
              }
              await addStarterPackMutation.mutateAsync(items);
            }}
            onToggleReview={(rev) => {
              if (isEditing) toggleReviewMutation.mutate(rev);
            }}
            onDeleteReview={(reviewId) => {
              if (!isEditing) {
                setQueuedReviews((prev) => prev.filter((item) => item.tempId !== reviewId));
                toast.success("Removed queued review.");
                return;
              }
              deleteReviewMutation.mutate(reviewId);
            }}
            isBusy={
              saveMutation.isPending ||
              addReviewMutation.isPending ||
              addStarterPackMutation.isPending ||
              toggleReviewMutation.isPending ||
              deleteReviewMutation.isPending
            }
          />
        </TabsContent>

        <TabsContent value="preview" className="space-y-4">
          <EscortPreviewPanel
            form={form}
            profileId={numericProfileId}
            publicId={profile?.public_id}
            isLive={isLive}
            isTestProfile={isTestProfile}
            testNotice={profile?.test_notice}
            authToken={profile?.auth_token}
            rating={
              isEditing
                ? (profile?.stats.rating ?? null)
                : queuedReviews.length > 0
                  ? Number(
                      (
                        queuedReviews.reduce((acc, r) => acc + r.rating, 0) /
                        queuedReviews.length
                      ).toFixed(1),
                    )
                  : null
            }
            reviewCount={
              isEditing ? (profile?.stats.review_count ?? 0) : queuedReviews.length
            }
            photoUrls={photoUrls}
            onCopyCredentials={handleCopyCredentials}
          />
          {actionButtons}
        </TabsContent>
      </Tabs>

      {/* Dialogs */}
      <CreateEscortDialog
        open={showCreateModal}
        onOpenChange={setShowCreateModal}
        onCreateTest={() => createMutation.mutate({ isTest: true })}
        onCreateLive={() => createMutation.mutate({ isTest: false })}
        isSubmitting={createMutation.isPending}
        price={monthlyPrice}
        walletBalance={walletBalance}
        error={creationError}
      />

      {billingModalMode && (
        <EscortBillingDialog
          mode={billingModalMode}
          open={Boolean(billingModalMode)}
          onOpenChange={(open) => {
            if (!open) setBillingModalMode(null);
          }}
          onConfirm={() => {
            if (billingModalMode === "upgrade") upgradeMutation.mutate();
            else renewMutation.mutate();
          }}
          isSubmitting={upgradeMutation.isPending || renewMutation.isPending}
          price={monthlyPrice}
          walletBalance={walletBalance}
          profileEmail={profile?.email}
          error={billingError}
        />
      )}
    </div>
  );
}
