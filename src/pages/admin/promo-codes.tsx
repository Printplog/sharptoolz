import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { AxiosError } from 'axios';
import type { ColumnDef } from '@tanstack/react-table';
import { CircleDollarSign, Copy, Gift, Pencil, Plus, Ticket, Trash2, UserPlus, Users } from 'lucide-react';
import { StatsCards, type StatData } from '@/components/Admin/Shared/StatsCards';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { PremiumButton } from '@/components/ui/PremiumButton';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { DataTable } from '@/components/ui/data-table';
import { formatAdminDate, formatAdminDateTime } from '@/lib/utils/adminDate';
import {
  createPromoCode,
  deletePromoCode,
  getPromoCodeRedemptions,
  getPromoCodes,
  getPromoCodeStats,
  updatePromoCode,
  type PromoCode,
  type PromoCodeInput,
} from '@/api/promoCodeEndpoints';

const PAGE_SIZE = 20;
const DIALOG_CLASS = 'w-[calc(100%-2rem)] border-white/10 bg-[#111214] p-6 sm:max-w-lg sm:p-7';
const INPUT_CLASS =
  'h-11 border-white/10 bg-black/20 text-white placeholder:text-white/25 focus-visible:border-primary/40 focus-visible:ring-primary/10';
const LABEL_CLASS = 'text-[11px] font-semibold uppercase tracking-wider text-white/40';
const DEFAULT_AMOUNT = '5.00';

type FormState = {
  code: string;
  amount: string;
  max_uses: string;
  expires_on: string;
  note: string;
  is_active: boolean;
};

const emptyForm: FormState = {
  code: '',
  amount: DEFAULT_AMOUNT,
  max_uses: '',
  expires_on: '',
  note: '',
  is_active: true,
};

function apiError(err: unknown, fallback: string) {
  const data = (err as AxiosError<Record<string, unknown>>).response?.data;
  if (!data) return fallback;
  if (typeof data.detail === 'string') return data.detail;
  const first = Object.values(data)[0];
  if (Array.isArray(first) && typeof first[0] === 'string') return first[0];
  return fallback;
}

function isExpired(promo: PromoCode) {
  return Boolean(promo.expires_at && new Date(promo.expires_at) <= new Date());
}

function isUsedUp(promo: PromoCode) {
  return promo.max_uses !== null && promo.times_used >= promo.max_uses;
}

function statusOf(promo: PromoCode) {
  if (!promo.is_active) return { label: 'Off', className: 'bg-white/10 text-white/50 border-white/15' };
  if (isExpired(promo)) return { label: 'Expired', className: 'bg-red-500/15 text-red-400 border-red-500/30' };
  if (isUsedUp(promo)) return { label: 'Used up', className: 'bg-amber-500/15 text-amber-300 border-amber-500/30' };
  return { label: 'Live', className: 'bg-green-500/15 text-green-400 border-green-500/30' };
}

function toForm(promo: PromoCode): FormState {
  return {
    code: promo.code,
    amount: promo.amount,
    max_uses: promo.max_uses === null ? '' : String(promo.max_uses),
    expires_on: promo.expires_at ? promo.expires_at.slice(0, 10) : '',
    note: promo.note,
    is_active: promo.is_active,
  };
}

function toPayload(form: FormState): PromoCodeInput {
  return {
    code: form.code.trim().toUpperCase(),
    amount: form.amount.trim() || DEFAULT_AMOUNT,
    max_uses: form.max_uses.trim() ? Number(form.max_uses) : null,
    // Codes stop working at the end of the chosen day (UTC).
    expires_at: form.expires_on ? `${form.expires_on}T23:59:59Z` : null,
    note: form.note.trim(),
    is_active: form.is_active,
  };
}

export default function AdminPromoCodesPage() {
  const queryClient = useQueryClient();
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [editing, setEditing] = useState<PromoCode | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [form, setForm] = useState<FormState>(emptyForm);
  const [deleting, setDeleting] = useState<PromoCode | null>(null);
  const [viewing, setViewing] = useState<PromoCode | null>(null);

  const { data, isLoading } = useQuery({
    queryKey: ['admin-promo-codes', { search, page }],
    queryFn: () => getPromoCodes({ search, page, pageSize: PAGE_SIZE }),
    placeholderData: (previous) => previous,
  });

  const { data: stats, isLoading: statsLoading } = useQuery({
    queryKey: ['admin-promo-codes', 'stats'],
    queryFn: getPromoCodeStats,
  });

  const { data: redemptions, isLoading: redemptionsLoading } = useQuery({
    queryKey: ['admin-promo-code-redemptions', viewing?.id],
    queryFn: () => getPromoCodeRedemptions(viewing!.id),
    enabled: Boolean(viewing),
  });

  const refresh = () => queryClient.invalidateQueries({ queryKey: ['admin-promo-codes'] });

  const saveMutation = useMutation({
    mutationFn: (payload: PromoCodeInput) =>
      editing ? updatePromoCode(editing.id, payload) : createPromoCode(payload),
    onSuccess: (saved) => {
      toast.success(editing ? `${saved.code} updated` : `${saved.code} created`);
      setFormOpen(false);
      refresh();
    },
    onError: (err) => toast.error(apiError(err, 'Could not save the promo code')),
  });

  const toggleMutation = useMutation({
    mutationFn: (promo: PromoCode) => updatePromoCode(promo.id, { is_active: !promo.is_active }),
    onSuccess: (saved) => {
      toast.success(`${saved.code} turned ${saved.is_active ? 'on' : 'off'}`);
      refresh();
    },
    onError: (err) => toast.error(apiError(err, 'Could not update the promo code')),
  });

  const deleteMutation = useMutation({
    mutationFn: (promo: PromoCode) => deletePromoCode(promo.id),
    onSuccess: () => {
      toast.success('Promo code deleted');
      setDeleting(null);
      refresh();
    },
    onError: (err) => {
      toast.error(apiError(err, 'Could not delete the promo code'));
      setDeleting(null);
    },
  });

  const openCreate = () => {
    setEditing(null);
    setForm(emptyForm);
    setFormOpen(true);
  };

  const openEdit = (promo: PromoCode) => {
    setEditing(promo);
    setForm(toForm(promo));
    setFormOpen(true);
  };

  const submitForm = (event: React.FormEvent) => {
    event.preventDefault();
    if (!form.code.trim()) {
      toast.error('Enter a code');
      return;
    }
    if (!(Number(form.amount) > 0)) {
      toast.error('Amount must be greater than 0');
      return;
    }
    saveMutation.mutate(toPayload(form));
  };

  const copyCode = (code: string) => {
    navigator.clipboard.writeText(code);
    toast.success(`${code} copied`);
  };

  const columns = useMemo<ColumnDef<PromoCode>[]>(
    () => [
      {
        accessorKey: 'code',
        header: 'Code',
        cell: ({ row }) => (
          <div className="min-w-0">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                copyCode(row.original.code);
              }}
              className="group inline-flex items-center gap-2 font-mono font-semibold text-white"
              title="Copy code"
            >
              {row.original.code}
              <Copy className="h-3 w-3 opacity-40 group-hover:opacity-100" />
            </button>
            {row.original.note && (
              <p className="max-w-[220px] truncate text-xs text-white/40">{row.original.note}</p>
            )}
          </div>
        ),
      },
      {
        accessorKey: 'amount',
        header: 'Gives',
        cell: ({ row }) => <p className="font-bold text-white">${Number(row.original.amount).toFixed(2)}</p>,
      },
      {
        accessorKey: 'times_used',
        header: 'Used',
        cell: ({ row }) => (
          <p className="text-sm text-white">
            {row.original.times_used}
            <span className="text-white/40">
              {' / '}
              {row.original.max_uses ?? '∞'}
            </span>
          </p>
        ),
      },
      {
        accessorKey: 'expires_at',
        header: 'Expires',
        cell: ({ row }) => (
          <span className="text-sm text-white/70">
            {row.original.expires_at ? formatAdminDate(row.original.expires_at) : 'Never'}
          </span>
        ),
      },
      {
        accessorKey: 'is_active',
        header: 'Status',
        cell: ({ row }) => {
          const status = statusOf(row.original);
          return (
            <div className="flex items-center gap-3">
              <Switch
                checked={row.original.is_active}
                disabled={toggleMutation.isPending}
                onCheckedChange={() => toggleMutation.mutate(row.original)}
                onClick={(e) => e.stopPropagation()}
                aria-label={row.original.is_active ? 'Turn code off' : 'Turn code on'}
              />
              <Badge className={status.className}>{status.label}</Badge>
            </div>
          );
        },
      },
      {
        id: 'actions',
        header: 'Actions',
        cell: ({ row }) => (
          <div className="flex items-center gap-1">
            <Button
              size="icon"
              variant="ghost"
              className="h-9 w-9 text-white/60 hover:text-white"
              onClick={(e) => {
                e.stopPropagation();
                setViewing(row.original);
              }}
              title="Who used it"
              aria-label="Who used it"
            >
              <Users className="h-4 w-4" />
            </Button>
            <Button
              size="icon"
              variant="ghost"
              className="h-9 w-9 text-white/60 hover:text-white"
              onClick={(e) => {
                e.stopPropagation();
                openEdit(row.original);
              }}
              title="Edit"
              aria-label="Edit"
            >
              <Pencil className="h-4 w-4" />
            </Button>
            <Button
              size="icon"
              variant="ghost"
              className="h-9 w-9 text-red-400/70 hover:text-red-400"
              onClick={(e) => {
                e.stopPropagation();
                setDeleting(row.original);
              }}
              title="Delete"
              aria-label="Delete"
            >
              <Trash2 className="h-4 w-4" />
            </Button>
          </div>
        ),
      },
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [toggleMutation.isPending]
  );

  const money = (v: string | number | undefined) =>
    `$${Number(v ?? 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

  const statCards: StatData[] = [
    {
      title: 'Live Codes',
      value: stats?.live_codes ?? 0,
      label: `${stats?.total_codes ?? 0} ${stats?.total_codes === 1 ? 'code' : 'codes'} in total`,
      icon: Ticket,
      gradient: 'from-green-500/20 to-green-600/5',
      borderColor: 'border-green-500/20',
      iconBg: 'bg-green-500/10',
      iconColor: 'text-green-400',
    },
    {
      title: 'Signups With Codes',
      value: stats?.total_signups ?? 0,
      label: 'New users who used a code',
      icon: UserPlus,
      gradient: 'from-sky-500/20 to-sky-600/5',
      borderColor: 'border-sky-500/20',
      iconBg: 'bg-sky-500/10',
      iconColor: 'text-sky-400',
    },
    {
      title: 'Last 7 Days',
      value: stats?.signups_last_7_days ?? 0,
      label: 'Code signups this week',
      icon: Users,
      gradient: 'from-violet-500/20 to-violet-600/5',
      borderColor: 'border-violet-500/20',
      iconBg: 'bg-violet-500/10',
      iconColor: 'text-violet-400',
    },
    {
      title: 'Bonus Given',
      value: money(stats?.total_bonus_given),
      label: `${money(stats?.bonus_still_unspent)} not spent yet`,
      icon: CircleDollarSign,
      gradient: 'from-amber-500/20 to-amber-600/5',
      borderColor: 'border-amber-500/20',
      iconBg: 'bg-amber-500/10',
      iconColor: 'text-amber-300',
    },
  ];

  const rows = data?.results ?? [];
  const total = data?.count ?? 0;

  return (
    <div className="dashboard-content space-y-12">
      <div className="flex flex-col items-start justify-between gap-6 border-b border-white/10 pb-8 md:flex-row md:items-center">
        <div>
          <h1 className="text-3xl font-bold italic tracking-tighter text-white">
            Promo <span className="text-primary">Codes</span>
          </h1>
          <p className="mt-1 text-sm font-medium italic text-white/40">
            New users who sign up with a code get its amount as bonus balance to spend on tools.
          </p>
        </div>
        <PremiumButton onClick={openCreate} text="New code" icon={Plus} />
      </div>

      <StatsCards stats={statCards} isLoading={statsLoading && !stats} />

      <DataTable
        columns={columns}
        data={rows}
        isLoading={isLoading}
        searchValue={search}
        onSearchChange={(value, ctx) => {
          setSearch(String(value));
          setPage(ctx.nextPage);
        }}
        searchPlaceholder="Search codes..."
        emptyMessage="No promo codes yet. Create one to get started."
        hideColumnToggle
        enableSelection={false}
        pagination={{
          page,
          pageSize: PAGE_SIZE,
          totalItems: total,
          totalPages: Math.max(1, Math.ceil(total / PAGE_SIZE)),
          onPageChange: setPage,
        }}
      />

      {/* Create / edit */}
      <Dialog open={formOpen} onOpenChange={setFormOpen}>
        <DialogContent className={DIALOG_CLASS}>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-white">
              <Ticket className="h-5 w-5 text-primary" />
              {editing ? `Edit ${editing.code}` : 'New promo code'}
            </DialogTitle>
            <DialogDescription className="text-white/50">
              Each new user can use one code, once, when they sign up.
            </DialogDescription>
          </DialogHeader>

          <form id="promo-code-form" onSubmit={submitForm} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="promo-code" className={LABEL_CLASS}>Code</Label>
              <Input
                id="promo-code"
                value={form.code}
                onChange={(e) => setForm({ ...form, code: e.target.value.toUpperCase().replace(/\s/g, '') })}
                placeholder="WELCOME5"
                maxLength={40}
                autoComplete="off"
                className={`${INPUT_CLASS} font-mono uppercase`}
              />
            </div>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="promo-amount" className={LABEL_CLASS}>Amount ($)</Label>
                <Input
                  id="promo-amount"
                  type="number"
                  inputMode="decimal"
                  min="0.01"
                  step="0.01"
                  value={form.amount}
                  onChange={(e) => setForm({ ...form, amount: e.target.value })}
                  className={INPUT_CLASS}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="promo-max" className={LABEL_CLASS}>Max uses</Label>
                <Input
                  id="promo-max"
                  type="number"
                  inputMode="numeric"
                  min="1"
                  step="1"
                  value={form.max_uses}
                  onChange={(e) => setForm({ ...form, max_uses: e.target.value })}
                  placeholder="Unlimited"
                  className={INPUT_CLASS}
                />
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="promo-expires" className={LABEL_CLASS}>Expires on (optional)</Label>
              <Input
                id="promo-expires"
                type="date"
                value={form.expires_on}
                onChange={(e) => setForm({ ...form, expires_on: e.target.value })}
                className={INPUT_CLASS}
                />
            </div>
            <div className="space-y-2">
              <Label htmlFor="promo-note" className={LABEL_CLASS}>Note (only admins see this)</Label>
              <Input
                id="promo-note"
                value={form.note}
                onChange={(e) => setForm({ ...form, note: e.target.value })}
                placeholder="e.g. Instagram campaign, December"
                maxLength={255}
                className={INPUT_CLASS}
                />
            </div>
            <label className="flex h-12 items-center justify-between rounded-xl border border-white/10 bg-black/20 px-4">
              <span className="text-sm text-white">Code is on</span>
              <Switch
                checked={form.is_active}
                onCheckedChange={(checked) => setForm({ ...form, is_active: checked })}
              />
            </label>
          </form>

          <DialogFooter className="mt-2 gap-3 sm:gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setFormOpen(false)}
              className="h-11 rounded-full border-white/10 bg-white/[0.03] px-6 text-white hover:bg-white/10 hover:text-white"
            >
              Cancel
            </Button>
            <PremiumButton
              type="submit"
              form="promo-code-form"
              disabled={saveMutation.isPending}
              text={saveMutation.isPending ? 'Saving...' : editing ? 'Save changes' : 'Create code'}
              icon={Gift}
              className="w-full sm:w-auto"
            />
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete */}
      <Dialog open={Boolean(deleting)} onOpenChange={(open) => !open && setDeleting(null)}>
        <DialogContent className={DIALOG_CLASS}>
          <DialogHeader>
            <DialogTitle className="text-white">Delete {deleting?.code}?</DialogTitle>
            <DialogDescription className="text-white/50">
              {deleting && deleting.times_used > 0
                ? 'This code has already been used, so it can only be turned off, not deleted.'
                : 'This removes the code. Nobody has used it yet.'}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="mt-2 gap-3 sm:gap-2">
            <Button
              variant="outline"
              onClick={() => setDeleting(null)}
              className="h-11 rounded-full border-white/10 bg-white/[0.03] px-6 text-white hover:bg-white/10 hover:text-white"
            >
              Cancel
            </Button>
            {deleting && deleting.times_used > 0 ? (
              <PremiumButton
                onClick={() => {
                  if (deleting.is_active) toggleMutation.mutate(deleting);
                  setDeleting(null);
                }}
                text={deleting.is_active ? 'Turn it off' : 'OK'}
              />
            ) : (
              <PremiumButton
                onClick={() => deleting && deleteMutation.mutate(deleting)}
                disabled={deleteMutation.isPending}
                text="Delete"
                icon={Trash2}
                className="border-red-500/30"
              />
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Who used it */}
      <Dialog open={Boolean(viewing)} onOpenChange={(open) => !open && setViewing(null)}>
        <DialogContent className={`${DIALOG_CLASS} max-h-[85dvh] overflow-y-auto`}>
          <DialogHeader>
            <DialogTitle className="text-white">Who used {viewing?.code}</DialogTitle>
            <DialogDescription className="text-white/50">
              Many signups from the same IP address can mean one person making several accounts.
            </DialogDescription>
          </DialogHeader>
          {redemptionsLoading ? (
            <p className="py-6 text-center text-sm text-white/40">Loading...</p>
          ) : !redemptions?.results.length ? (
            <p className="py-6 text-center text-sm text-white/40">Nobody has used this code yet.</p>
          ) : (
            <ul className="divide-y divide-white/10">
              {redemptions.results.map((r) => (
                <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
                  <div className="min-w-0">
                    <p className="truncate font-semibold text-white">{r.user.username}</p>
                    <p className="truncate text-xs text-white/40">{r.user.email}</p>
                  </div>
                  <div className="text-right">
                    <p className="text-sm font-bold text-green-400">+${Number(r.amount).toFixed(2)}</p>
                    <p className="text-[11px] text-white/35">
                      {formatAdminDateTime(r.created_at)}
                      {r.ip_address ? ` · ${r.ip_address}` : ''}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          )}
          {redemptions && redemptions.count > redemptions.results.length && (
            <p className="text-center text-xs text-white/40">
              Showing the latest {redemptions.results.length} of {redemptions.count}.
            </p>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
