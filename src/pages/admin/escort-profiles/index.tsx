import { useCallback, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import type { ColumnDef } from "@tanstack/react-table";
import {
  AlertTriangle,
  BadgeCheck,
  Copy,
  ExternalLink,
  Eye,
  EyeOff,
  Globe,
  Heart,
  Loader,
  MessageCircle,
  Plus,
  RefreshCw,
  Settings2,
  Trash2,
  User as UserIcon,
} from "lucide-react";
import { toast } from "sonner";
import {
  deleteEscortProfile,
  getAdminEscortProfiles,
  updateAdminEscortSettings,
  updateAdminEscortSubscription,
  updateEscortProfile,
  type ManagedEscortProfile,
} from "@/api/escortEndpoints";
import { StatsCards, type StatData } from "@/components/Admin/Shared/StatsCards";
import { ConfirmAction } from "@/components/ConfirmAction";
import { useEscortAppBaseUrl } from "@/components/Dashboard/Tools/Escort/config";
import { Button } from "@/components/ui/button";
import { DataTable, type DataTableFilter } from "@/components/ui/data-table";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { cn } from "@/lib/utils";

type StatusFilter =
  | "all"
  | "active"
  | "showcase"
  | "user_owned"
  | "not_available"
  | "test"
  | "expired"
  | "hidden"
  | "unread";

function formatShortDate(iso?: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

export default function AdminEscortProfilesPage() {
  const queryClient = useQueryClient();
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [busyId, setBusyId] = useState<number | null>(null);
  const [deletingId, setDeletingId] = useState<number | null>(null);
  const [siteDialogOpen, setSiteDialogOpen] = useState(false);
  const [siteUrlDraft, setSiteUrlDraft] = useState("");

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ["admin-escort-profiles", { search, status: statusFilter }],
    queryFn: () =>
      getAdminEscortProfiles({
        search: search || undefined,
        status: statusFilter,
      }),
    staleTime: 20 * 1000,
    placeholderData: (prev) => prev,
    refetchOnWindowFocus: true,
  });

  const subMutation = useMutation({
    mutationFn: ({
      id,
      action,
    }: {
      id: number;
      action: "activate" | "extend" | "set_test" | "expire";
    }) => {
      setBusyId(id);
      return updateAdminEscortSubscription(id, action, 30);
    },
    onSuccess: (_data, vars) => {
      void queryClient.invalidateQueries({ queryKey: ["admin-escort-profiles"] });
      void queryClient.invalidateQueries({ queryKey: ["escort-profiles"] });
      const msg: Record<typeof vars.action, string> = {
        activate: "Activated Live Mode for 30 days.",
        extend: "Extended Live subscription by +30 days.",
        set_test: "Switched profile to Test Mode.",
        expire: "Marked subscription expired.",
      };
      toast.success(msg[vars.action]);
    },
    onError: () => toast.error("Failed to update subscription status."),
    onSettled: () => setBusyId(null),
  });

  const visibilityMutation = useMutation({
    mutationFn: ({ id, visible }: { id: number; visible: boolean }) =>
      updateEscortProfile(id, { show_in_search: visible }, true),
    onSuccess: (updated) => {
      void queryClient.invalidateQueries({ queryKey: ["admin-escort-profiles"] });
      void queryClient.invalidateQueries({ queryKey: ["escort-profiles"] });
      toast.success(
        updated.show_in_search ? "Profile shown on website." : "Profile hidden from website.",
      );
    },
    onError: () => toast.error("Failed to update visibility."),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: number) => {
      setDeletingId(id);
      return deleteEscortProfile(id, true);
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["admin-escort-profiles"] });
      void queryClient.invalidateQueries({ queryKey: ["escort-profiles"] });
      toast.success("Escort profile deleted.");
    },
    onError: () => toast.error("Failed to delete escort profile."),
    onSettled: () => setDeletingId(null),
  });

  const saveSiteUrlMutation = useMutation({
    mutationFn: (url: string) => updateAdminEscortSettings(url),
    onSuccess: (res) => {
      void queryClient.invalidateQueries({ queryKey: ["siteSettings"] });
      void queryClient.invalidateQueries({ queryKey: ["admin-escort-profiles"] });
      void queryClient.invalidateQueries({ queryKey: ["escort-profiles"] });
      setSiteDialogOpen(false);
      toast.success(
        res.escort_site_url
          ? `Escort website updated to ${res.escort_site_url}`
          : "Escort website reset to default.",
      );
    },
    onError: (err: unknown) => {
      const msg =
        (err as { response?: { data?: { error?: string } } })?.response?.data?.error ||
        "Failed to save website URL.";
      toast.error(msg);
    },
  });

  const profiles = data?.results ?? [];
  const stats = data?.stats;
  const escortBase = useEscortAppBaseUrl(data?.escort_site_url);

  const openSiteSettings = () => {
    setSiteUrlDraft(data?.escort_site_url ?? "");
    setSiteDialogOpen(true);
  };

  const statsCards: StatData[] = [
    {
      title: "Total Escort Profiles",
      value: (stats?.total_profiles ?? 0).toLocaleString(),
      label: `${stats?.hidden_profiles ?? 0} currently hidden`,
      icon: Heart,
      gradient: "from-primary/20 to-primary/5",
      borderColor: "border-primary/20",
      iconBg: "bg-primary/10",
      iconColor: "text-primary",
    },
    {
      title: "Live Subscriptions",
      value: (stats?.live_profiles ?? 0).toLocaleString(),
      label: `$${((stats?.live_profiles ?? 0) * (data?.monthly_price ?? 15)).toFixed(2)}/mo active`,
      icon: BadgeCheck,
      gradient: "from-green-500/20 to-green-600/5",
      borderColor: "border-green-500/20",
      iconBg: "bg-green-500/10",
      iconColor: "text-green-400",
    },
    {
      title: "Test / Expired",
      value: ((stats?.test_profiles ?? 0) + (stats?.expired_profiles ?? 0)).toLocaleString(),
      label: `${stats?.test_profiles ?? 0} test · ${stats?.expired_profiles ?? 0} expired`,
      icon: AlertTriangle,
      gradient: "from-orange-500/20 to-orange-600/5",
      borderColor: "border-orange-500/20",
      iconBg: "bg-orange-500/10",
      iconColor: "text-orange-400",
    },
    {
      title: "Unread Visitor Messages",
      value: (stats?.unread_messages_total ?? 0).toLocaleString(),
      label: "Across managed profiles",
      icon: MessageCircle,
      gradient: "from-purple-500/20 to-purple-600/5",
      borderColor: "border-purple-500/20",
      iconBg: "bg-purple-500/10",
      iconColor: "text-purple-400",
    },
  ];

  const handleCopyLogin = useCallback((profile: ManagedEscortProfile) => {
    navigator.clipboard.writeText(
      `Email: ${profile.email}\nPassword: ${profile.password}`,
    );
    toast.success(`Copied login for ${profile.email}`);
  }, []);

  const columns = useMemo<ColumnDef<ManagedEscortProfile>[]>(
    () => [
      {
        id: "profile",
        header: "Escort Profile",
        cell: ({ row }) => {
          const p = row.original;
          const cover = p.photos?.[0]?.url;
          return (
            <div className="flex items-center gap-3">
              <div className="h-10 w-10 rounded-xl bg-primary/10 border border-primary/20 overflow-hidden flex items-center justify-center shrink-0">
                {cover ? (
                  <img src={cover} alt={p.display_name} className="w-full h-full object-cover" />
                ) : (
                  <Heart className="h-4 w-4 text-primary" />
                )}
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <p className="text-white font-semibold text-sm truncate max-w-[160px]">
                    {p.display_name}
                    {p.age ? `, ${p.age}` : ""}
                  </p>
                  {p.is_verified && p.is_live && (
                    <BadgeCheck className="h-3.5 w-3.5 text-primary shrink-0" />
                  )}
                </div>
                <div className="mt-0.5 flex items-center gap-1.5 text-[11px] font-mono text-primary">
                  <span className="truncate max-w-[180px]">{p.email}</span>
                  <button
                    type="button"
                    onClick={() => handleCopyLogin(p)}
                    className="text-white/40 hover:text-white cursor-pointer shrink-0"
                    title="Copy credentials"
                  >
                    <Copy className="size-3" />
                  </button>
                </div>
                <p className="text-[11px] text-white/40 mt-0.5 flex flex-wrap items-center gap-1.5">
                  <span>{p.city || "No city"} · {p.hourly_rate ? `$${p.hourly_rate}/hr` : "No rate"}</span>
                  {p.availability === "not_available" && (
                    <span className="rounded px-1.5 py-0.2 bg-amber-500/10 text-amber-300 border border-amber-400/25 text-[10px] font-medium">
                      Not Available
                    </span>
                  )}
                </p>
              </div>
            </div>
          );
        },
      },
      {
        id: "owner",
        header: "SharpToolz Owner",
        cell: ({ row }) => {
          const owner = row.original.owner;
          if (!owner) {
            return (
              <span className="inline-flex items-center rounded-full border border-white/15 bg-white/5 px-2.5 py-0.5 text-[11px] font-medium text-white/75">
                Showcase (Admin)
              </span>
            );
          }
          return (
            <Link to={`/admin/users/${owner.id}`} className="inline-flex items-center gap-2 group">
              <div className="h-7 w-7 rounded-full bg-white/10 flex items-center justify-center shrink-0 text-white/50 group-hover:text-primary transition-colors">
                <UserIcon className="h-3.5 w-3.5" />
              </div>
              <div className="min-w-0">
                <p className="text-white text-sm font-medium group-hover:text-primary transition-colors truncate max-w-[140px]">
                  {owner.username}
                </p>
                <p className="text-white/35 text-[11px] truncate max-w-[170px]">{owner.email}</p>
              </div>
            </Link>
          );
        },
      },
      {
        id: "visibility",
        header: "On Site",
        cell: ({ row }) => {
          const p = row.original;
          return (
            <div className="flex items-center gap-2">
              <Switch
                checked={p.show_in_search}
                disabled={visibilityMutation.isPending}
                onCheckedChange={(checked) =>
                  visibilityMutation.mutate({ id: p.id, visible: checked })
                }
              />
              <span className="text-xs text-white/65 inline-flex items-center gap-1">
                {p.show_in_search ? (
                  <>
                    <Eye className="size-3 text-emerald-400" /> Visible
                  </>
                ) : (
                  <>
                    <EyeOff className="size-3 text-white/40" /> Hidden
                  </>
                )}
              </span>
            </div>
          );
        },
      },
      {
        id: "subscription",
        header: "Subscription",
        cell: ({ row }) => {
          const p = row.original;
          const isLive = p.is_live;
          const isExpired = p.subscription_status === "expired";
          return (
            <div className="space-y-1">
              <span
                className={cn(
                  "inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold border w-fit",
                  isLive
                    ? "bg-green-500/10 text-green-400 border-green-500/25"
                    : isExpired
                      ? "bg-red-500/10 text-red-400 border-red-500/25"
                      : "bg-yellow-500/10 text-yellow-400 border-yellow-500/25",
                )}
              >
                {isLive
                  ? `Live · ${p.days_remaining}d left`
                  : isExpired
                    ? "Expired"
                    : "Test Mode"}
              </span>
              {p.subscription_expires_at && (
                <p className="text-[11px] text-white/40">
                  Ends {formatShortDate(p.subscription_expires_at)}
                </p>
              )}
            </div>
          );
        },
      },
      {
        id: "messages",
        header: "Messages",
        cell: ({ row }) => {
          const p = row.original;
          const unread = p.unread_messages_count ?? 0;
          if (unread > 0) {
            return (
              <Link
                to={`/admin/escort-profiles/${p.id}?tab=messages`}
                className="inline-flex items-center gap-1.5 rounded-full border border-primary/35 bg-primary/10 px-2.5 py-0.5 text-[11px] font-semibold text-primary hover:bg-primary/20 transition-colors"
              >
                <MessageCircle className="size-3 text-primary" />
                {unread} unread
              </Link>
            );
          }
          return <span className="text-xs text-white/35">None unread</span>;
        },
      },
      {
        id: "actions",
        header: "Actions",
        cell: ({ row }) => {
          const p = row.original;
          const isBusy = busyId === p.id && subMutation.isPending;
          const isDeleting = deletingId === p.id && deleteMutation.isPending;
          const loggedInUrl = p.auth_token
            ? `${escortBase}/dashboard?token=${encodeURIComponent(p.auth_token)}`
            : `${escortBase}/profiles/${p.id}`;

          return (
            <div className="flex items-center gap-1.5">
              <Button
                asChild
                size="sm"
                variant="outline"
                className="h-8 px-3 text-xs bg-white/5 border-white/10 text-white hover:bg-white/10"
              >
                <Link to={`/admin/escort-profiles/${p.id}`}>
                  <Settings2 className="size-3.5 mr-1.5" />
                  Manage
                </Link>
              </Button>

              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={isBusy}
                onClick={() =>
                  subMutation.mutate({
                    id: p.id,
                    action: p.is_live ? "extend" : "activate",
                  })
                }
                className="h-8 px-3 text-xs bg-primary/10 border-primary/25 text-primary hover:bg-primary hover:text-black"
              >
                {isBusy ? (
                  <Loader className="size-3.5 animate-spin" />
                ) : p.is_live ? (
                  <>
                    <RefreshCw className="size-3 mr-1" />
                    +30d
                  </>
                ) : (
                  "Go Live"
                )}
              </Button>

              <Button
                asChild
                size="icon"
                variant="outline"
                className="h-8 w-8 rounded-full bg-white/5 border-white/10 text-white/60 hover:text-white hover:bg-white/10"
                title="Open in EliteCompanions"
              >
                <a href={loggedInUrl} target="_blank" rel="noopener noreferrer">
                  <ExternalLink className="size-3.5" />
                </a>
              </Button>

              <ConfirmAction
                title="Delete Escort Profile"
                description={`Permanently delete ${p.display_name} (${p.email}) and all photos, reviews, and chats?`}
                onConfirm={() => deleteMutation.mutate(p.id)}
                trigger={
                  <Button
                    variant="outline"
                    size="icon"
                    disabled={isDeleting}
                    className="h-8 w-8 rounded-full border-red-500/20 bg-red-500/5 text-red-400 hover:text-red-300 hover:bg-red-500/10"
                    aria-label={`Delete ${p.display_name}`}
                  >
                    {isDeleting ? (
                      <Loader className="size-3.5 animate-spin" />
                    ) : (
                      <Trash2 className="size-3.5" />
                    )}
                  </Button>
                }
              />
            </div>
          );
        },
      },
    ],
    [busyId, deletingId, deleteMutation, escortBase, handleCopyLogin, subMutation, visibilityMutation],
  );

  const filters = useMemo<DataTableFilter[]>(
    () => [
      {
        key: "status",
        label: "Status",
        value: statusFilter,
        onChange: (value: string) => setStatusFilter(value as StatusFilter),
        options: [
          { label: "All profiles", value: "all" },
          { label: "Showcase (Dummy)", value: "showcase" },
          { label: "User Owned", value: "user_owned" },
          { label: "Not Available", value: "not_available" },
          { label: "Live", value: "active" },
          { label: "Test Mode", value: "test" },
          { label: "Expired", value: "expired" },
          { label: "Hidden on Site", value: "hidden" },
          { label: "Unread Messages", value: "unread" },
        ],
        placeholder: "Status",
      },
    ],
    [statusFilter],
  );

  return (
    <div className="dashboard-content space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="size-11 rounded-xl bg-primary/15 border border-primary/25 flex items-center justify-center shrink-0">
            <Heart className="size-6 text-primary" />
          </div>
          <div>
            <h1 className="text-3xl font-bold text-white tracking-tighter italic">
              Escort <span className="text-primary">Website</span>
            </h1>
            <p className="text-sm text-white/45 mt-0.5">
              Manage every SharpToolz user&apos;s EliteCompanions profiles, visibility toggles, subscriptions, and visitor chats.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            asChild
            size="sm"
            className="bg-primary text-black hover:bg-primary/90 font-semibold w-fit"
          >
            <Link to="/admin/escort-profiles/new">
              <Plus className="size-3.5 mr-1.5" />
              Add Showcase Profile
            </Link>
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={openSiteSettings}
            className="bg-white/5 border-white/10 text-white/85 hover:text-white hover:bg-white/10 w-fit"
          >
            <Globe className="size-3.5 mr-1.5 text-primary" />
            Escort Website
          </Button>
          <Button
            asChild
            variant="outline"
            size="sm"
            className="bg-white/5 border-white/10 text-white/80 hover:text-white hover:bg-white/10 w-fit"
          >
            <Link to="/admin/tools">Edit Pricing &amp; Visibility</Link>
          </Button>
        </div>
      </div>

      <Dialog open={siteDialogOpen} onOpenChange={setSiteDialogOpen}>
        <DialogContent className="border-white/10 bg-[#0d1117] text-white sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-white">
              <Globe className="size-4 text-primary" />
              EliteCompanions Website URL
            </DialogTitle>
            <DialogDescription className="text-white/55">
              Set the live EliteCompanions website URL used for previews, 1-click Open Logged In links, and credentials emails.
            </DialogDescription>
          </DialogHeader>

          <form
            className="space-y-4 py-1"
            onSubmit={(e) => {
              e.preventDefault();
              saveSiteUrlMutation.mutate(siteUrlDraft.trim());
            }}
          >
            <div className="space-y-2">
              <Label htmlFor="escort-site-url" className="text-xs text-white/75">
                Escort Website URL
              </Label>
              <Input
                id="escort-site-url"
                type="url"
                value={siteUrlDraft}
                onChange={(e) => setSiteUrlDraft(e.target.value)}
                placeholder="https://escort.sharptoolz.com"
                className="bg-white/5 border-white/15 text-white font-mono text-sm placeholder:text-white/30"
              />
              <p className="text-[11px] text-white/45">
                Currently active:{" "}
                <a
                  href={escortBase}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-mono text-primary hover:underline"
                >
                  {escortBase}
                </a>
              </p>
            </div>

            <DialogFooter className="gap-2 sm:gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setSiteDialogOpen(false)}
                className="border-white/10 bg-white/5 text-white/75 hover:bg-white/10 hover:text-white"
              >
                Cancel
              </Button>
              <Button type="submit" disabled={saveSiteUrlMutation.isPending}>
                {saveSiteUrlMutation.isPending ? (
                  <>
                    <Loader className="size-3.5 mr-1.5 animate-spin" />
                    Saving...
                  </>
                ) : (
                  "Save Website URL"
                )}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <StatsCards stats={statsCards} isLoading={isLoading} />

      {isError ? (
        <div className="rounded-2xl border border-red-500/25 bg-red-500/5 p-10 text-center space-y-3">
          <p className="text-sm text-red-400">Failed to load escort profiles.</p>
          <Button variant="outline" size="sm" onClick={() => refetch()}>
            Retry
          </Button>
        </div>
      ) : (
        <DataTable
          columns={columns}
          data={profiles}
          isLoading={isLoading}
          searchValue={search}
          onSearchChange={(value) => setSearch(String(value))}
          searchPlaceholder="Search by display name, city, email, or owner..."
          filters={filters}
          emptyMessage="No managed escort profiles found."
          hideColumnToggle
          enableSelection={false}
        />
      )}
    </div>
  );
}
