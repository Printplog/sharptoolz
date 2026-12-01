import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import {
  AlertTriangle,
  ArrowRight,
  BadgeCheck,
  Eye,
  EyeOff,
  Heart,
  Loader,
  MapPin,
  MessageCircle,
  Plus,
  Settings2,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import {
  deleteEscortProfile,
  getEscortProfiles,
  updateEscortProfile,
} from "@/api/escortEndpoints";
import { ConfirmAction } from "@/components/ConfirmAction";
import ToolGridSkeleton from "@/components/ToolGridSkeleton";
import { Button } from "@/components/ui/button";
import { PremiumButton } from "@/components/ui/PremiumButton";
import { Switch } from "@/components/ui/switch";

function formatShortDate(iso?: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

export default function EscortProfilesListPage() {
  const queryClient = useQueryClient();
  const [deletingId, setDeletingId] = useState<number | null>(null);

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ["escort-profiles"],
    queryFn: getEscortProfiles,
    staleTime: 30 * 1000,
    refetchOnWindowFocus: true,
  });

  const deleteMutation = useMutation({
    mutationFn: (id: number) => {
      setDeletingId(id);
      return deleteEscortProfile(id);
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["escort-profiles"] });
      toast.success("Escort profile deleted.");
    },
    onError: () => toast.error("Failed to delete profile."),
    onSettled: () => setDeletingId(null),
  });

  const visibilityMutation = useMutation({
    mutationFn: ({ id, visible }: { id: number; visible: boolean }) =>
      updateEscortProfile(id, { show_in_search: visible }),
    onSuccess: (updated) => {
      void queryClient.invalidateQueries({ queryKey: ["escort-profiles"] });
      toast.success(
        updated.show_in_search
          ? `${updated.display_name} is now visible on EliteCompanions.`
          : `${updated.display_name} is now hidden from EliteCompanions.`,
      );
    },
    onError: () => toast.error("Failed to update visibility."),
  });

  const profiles = data?.results ?? [];
  const monthlyPrice = data?.monthly_price ?? 15.0;
  const alertsCount = (data?.expiring_soon_count ?? 0) + (data?.expired_count ?? 0);
  const unreadTotal = data?.unread_messages_total ?? 0;

  return (
    <div className="dashboard-content space-y-8 animate-in fade-in duration-700 w-full">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <h1 className="text-3xl font-bold text-white tracking-tighter italic">
          Escort <span className="text-primary">Website</span>
        </h1>

        <div className="flex flex-wrap items-center gap-3">
          <Button
            asChild
            variant="outline"
            size="sm"
            className="bg-white/5 border-white/15 text-white/80 hover:text-white hover:bg-white/10"
          >
            <Link to="/documents">
              My Documents
              <ArrowRight className="size-4 ml-1.5" />
            </Link>
          </Button>
          <Button asChild size="sm" className="px-4 bg-primary text-black hover:bg-primary/90 font-semibold">
            <Link to="/tools/escort">
              <Plus className="size-4 mr-1.5" />
              New Profile
            </Link>
          </Button>
        </div>
      </div>

      {/* Alerts */}
      {!isLoading && (unreadTotal > 0 || alertsCount > 0) && (
        <div className="space-y-3">
          {unreadTotal > 0 && (
            <div className="flex items-center gap-2.5 rounded-2xl border border-primary/25 bg-primary/10 p-4 text-xs text-primary">
              <MessageCircle className="size-4 shrink-0 text-primary" />
              <span>
                <strong>Unread Visitor Messages:</strong> {unreadTotal} message
                {unreadTotal === 1 ? " is" : "s are"} waiting for your reply.
              </span>
            </div>
          )}

          {alertsCount > 0 && (
            <div className="flex items-center gap-2.5 rounded-2xl border border-amber-500/30 bg-amber-500/10 p-4 text-xs text-amber-200">
              <AlertTriangle className="size-4 shrink-0 text-amber-400" />
              <span>
                <strong>Renewal Reminder:</strong> {alertsCount} profile
                {alertsCount === 1 ? " needs" : "s need"} renewal.
              </span>
            </div>
          )}
        </div>
      )}

      {/* Main Content */}
      {isLoading ? (
        <ToolGridSkeleton />
      ) : isError ? (
        <div className="text-center py-12 border border-red-500/20 rounded-2xl bg-red-500/[0.02] flex flex-col items-center gap-4">
          <p className="text-red-400 text-sm">Failed to load your escort profiles.</p>
          <Button onClick={() => refetch()} variant="outline" size="sm">
            Retry
          </Button>
        </div>
      ) : profiles.length === 0 ? (
        <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-8 sm:p-10 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
          <div className="flex items-start gap-4 max-w-xl">
            <div className="size-12 rounded-xl bg-primary/15 border border-primary/25 flex items-center justify-center shrink-0">
              <Heart className="size-6 text-primary" />
            </div>
            <div className="space-y-1.5">
              <h2 className="text-lg font-semibold text-white">No escort profiles yet</h2>
              <p className="text-sm text-white/55 leading-relaxed">
                Create and control EliteCompanions profiles right from SharpToolz, including photos, reviews, and live visitor replies — even in free Test Mode. Upgrade to Live (${monthlyPrice.toFixed(2)}/mo per profile) from your crypto wallet anytime.
              </p>
            </div>
          </div>
          <PremiumButton
            variant="primary"
            noShadow
            href="/tools/escort"
            text="Create First Profile"
            icon={ArrowRight}
            className="w-full sm:w-auto shrink-0"
          />
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {profiles.map((profile) => {
            const cover = profile.photos?.[0]?.url;
            const isLive = profile.is_live;
            const isExpired = profile.subscription_status === "expired";
            const unread = profile.unread_messages_count ?? 0;

            return (
              <div
                key={profile.id}
                className="rounded-3xl border border-white/10 bg-white/[0.03] overflow-hidden flex flex-col justify-between transition-all hover:border-white/20"
              >
                <Link
                  to={`/escort-profiles/${profile.id}`}
                  className="block relative p-5 text-white overflow-hidden border-b border-white/10"
                  style={{
                    background: "linear-gradient(135deg, #1e293b 0%, #0f172a 60%, #090d16 100%)",
                  }}
                >
                  <div className="relative z-10 space-y-4">
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-xs font-bold text-white/90">
                        <Heart className="size-4 text-primary" />
                        EliteCompanions
                      </span>
                      {isLive ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-black/30 border border-white/20 px-2.5 py-0.5 text-[10px] font-semibold text-emerald-300">
                          <BadgeCheck className="size-3" />
                          Live · {profile.days_remaining}d left
                        </span>
                      ) : isExpired ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-red-950/80 border border-red-400/40 px-2.5 py-0.5 text-[10px] font-semibold text-red-200">
                          <AlertTriangle className="size-3" />
                          Expired
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded-full bg-black/30 border border-amber-300/40 px-2.5 py-0.5 text-[10px] font-semibold text-amber-200">
                          Test Mode
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-3.5">
                      <div className="size-14 rounded-2xl overflow-hidden bg-black/30 border border-white/20 shrink-0 flex items-center justify-center">
                        {cover ? (
                          <img
                            src={cover}
                            alt={profile.display_name}
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <Heart className="size-5 text-white/40" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <div className="text-xl font-bold tracking-tight truncate">
                          {profile.display_name}
                          {profile.age ? `, ${profile.age}` : ""}
                        </div>
                        <div className="flex items-center gap-1.5 text-xs text-white/80 truncate mt-0.5">
                          <MapPin className="size-3 shrink-0" />
                          <span className="truncate">{profile.city || "No city"}</span>
                          {profile.hourly_rate ? ` · $${profile.hourly_rate}/hr` : ""}
                        </div>
                      </div>
                    </div>
                  </div>
                </Link>

                <div className="p-5 flex-1 flex flex-col justify-between gap-4">
                  <div className="space-y-2.5">
                    <div className="font-mono text-xs text-white/85 truncate">{profile.email}</div>

                    {/* Quick On-Site Visibility Switch */}
                    <div className="flex items-center justify-between rounded-xl border border-white/10 bg-black/25 px-3 py-2">
                      <span className="inline-flex items-center gap-1.5 text-xs text-white/80">
                        {profile.show_in_search ? (
                          <Eye className="size-3.5 text-emerald-400" />
                        ) : (
                          <EyeOff className="size-3.5 text-white/45" />
                        )}
                        {profile.show_in_search ? "Visible on site" : "Hidden from site"}
                      </span>
                      <Switch
                        checked={profile.show_in_search}
                        disabled={visibilityMutation.isPending}
                        onCheckedChange={(checked) =>
                          visibilityMutation.mutate({ id: profile.id, visible: checked })
                        }
                      />
                    </div>

                    <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5 text-[11px] text-white/45">
                      <span>
                        {isLive && profile.subscription_expires_at
                          ? `Renews ${formatShortDate(profile.subscription_expires_at)}`
                          : isExpired
                            ? "Expired — renew inside Manage"
                            : "Free test mode (unverified flag)"}
                      </span>

                      {unread > 0 && (
                        <Link
                          to={`/escort-profiles/${profile.id}?tab=messages`}
                          className="inline-flex items-center gap-1 rounded-full border border-primary/35 bg-primary/15 px-2 py-0.5 text-[10px] font-medium text-primary hover:bg-primary/25 transition-colors"
                        >
                          <MessageCircle className="size-3 text-primary" />
                          {unread} unread
                        </Link>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-3">
                    <Button asChild className="flex-1 h-11 rounded-full text-xs font-semibold">
                      <Link to={`/escort-profiles/${profile.id}`}>
                        <Settings2 className="size-4 mr-1.5" />
                        Manage Profile
                      </Link>
                    </Button>

                    <ConfirmAction
                      trigger={
                        <Button
                          variant="outline"
                          size="icon"
                          disabled={deletingId === profile.id}
                          className="size-11 bg-red-500/5 border-red-500/40 text-red-400 hover:bg-red-500 hover:text-white rounded-full shrink-0"
                          aria-label={`Delete ${profile.display_name}`}
                        >
                          {deletingId === profile.id ? (
                            <Loader className="size-4 animate-spin" />
                          ) : (
                            <Trash2 className="size-4" />
                          )}
                        </Button>
                      }
                      onConfirm={() => deleteMutation.mutate(profile.id)}
                    />
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
