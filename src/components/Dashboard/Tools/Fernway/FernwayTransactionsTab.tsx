import { useState } from "react";
import {
  ArrowDownLeft,
  ArrowUpRight,
  CheckCircle2,
  Clock,
  Copy,
  KeyRound,
  Mail,
  Plus,
  Send,
  ShieldAlert,
  Trash2,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";
import type {
  FernwayTransaction,
  FernwayTransactionCreatePayload,
  FernwayTransferOTP,
  FernwayTransferOTPCreatePayload,
} from "@/api/apiEndpoints";
import { ConfirmAction } from "@/components/ConfirmAction";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import { formatUsd } from "./themes";

export type NewFernwayTransactionInput = FernwayTransactionCreatePayload;

interface FernwayTransactionsTabProps {
  accountEmail?: string;
  transactions: FernwayTransaction[];
  pendingTransfers?: FernwayTransaction[];
  activeOtps?: FernwayTransferOTP[];
  isAdding: boolean;
  isClearing?: boolean;
  isGeneratingOtp?: boolean;
  emailingOtpId?: string | null;
  revokingOtpId?: string | null;
  deletingId?: string | null;
  reviewingId?: string | null;
  onAddTransaction: (payload: NewFernwayTransactionInput) => Promise<unknown>;
  onDeleteTransaction: (id: string) => void;
  onClearTransactions?: () => Promise<unknown>;
  onGenerateOtp?: (payload: FernwayTransferOTPCreatePayload) => Promise<{
    otp: FernwayTransferOTP;
    email_sent: boolean;
    email_error?: string | null;
  }>;
  onEmailOtp?: (otpId: string) => Promise<unknown>;
  onRevokeOtp?: (otpId: string) => Promise<unknown>;
  onApproveTransfer?: (id: string) => void;
  onDeclineTransfer?: (id: string) => void;
}

const DEFAULT_CREDIT = {
  direction: "credit" as const,
  amount: "5000.00",
  counterparty: "Apex Holdings Payroll",
  bank_name: "JPMorgan Chase",
  recipient_account_number: "4821",
  recipient_routing_number: "",
  narration: "Direct deposit payroll",
  category: "income",
  channel: "ach",
  days_ago: "0",
  adjust_balance: true,
};

const DEFAULT_DEBIT = {
  direction: "debit" as const,
  amount: "245.00",
  counterparty: "Apple Store Fifth Ave",
  bank_name: "New York, NY",
  recipient_account_number: "",
  recipient_routing_number: "",
  narration: "Debit card purchase",
  category: "shopping",
  channel: "card",
  days_ago: "0",
  adjust_balance: true,
};

type DepositFormState = {
  direction: "credit" | "debit";
  amount: string;
  counterparty: string;
  bank_name: string;
  recipient_account_number: string;
  recipient_routing_number: string;
  narration: string;
  category: string;
  channel: string;
  days_ago: string;
  adjust_balance: boolean;
};

const CREDIT_PRESETS = [
  {
    label: "Payroll ACH",
    patch: {
      counterparty: "Apex Holdings Payroll",
      bank_name: "JPMorgan Chase",
      recipient_account_number: "4821",
      amount: "4850.00",
      narration: "Bi-weekly salary direct deposit",
      category: "income",
      channel: "ach",
    },
  },
  {
    label: "Client Wire In",
    patch: {
      counterparty: "Northstar Capital Partners",
      bank_name: "Bank of America",
      recipient_account_number: "9104",
      amount: "12500.00",
      narration: "Consulting retainer wire settlement",
      category: "income",
      channel: "wire",
    },
  },
  {
    label: "Stripe Payout",
    patch: {
      counterparty: "Stripe Inc. Payout",
      bank_name: "Wells Fargo NA",
      recipient_account_number: "7732",
      amount: "3280.50",
      narration: "Merchant settlement transfer",
      category: "income",
      channel: "ach",
    },
  },
];

const DEBIT_PRESETS = [
  {
    label: "Card Purchase",
    patch: {
      counterparty: "Apple Store Fifth Ave",
      bank_name: "New York, NY",
      recipient_account_number: "",
      amount: "245.00",
      narration: "POS debit card purchase",
      category: "shopping",
      channel: "card",
    },
  },
  {
    label: "Rent / Property ACH",
    patch: {
      counterparty: "Avalon Luxury Properties",
      bank_name: "Citibank NA",
      recipient_account_number: "3319",
      amount: "3400.00",
      narration: "Monthly lease payment",
      category: "bills",
      channel: "ach",
    },
  },
  {
    label: "Utility / Service",
    patch: {
      counterparty: "Con Edison Energy",
      bank_name: "New York, NY",
      recipient_account_number: "",
      amount: "184.20",
      narration: "Electric utility autopay",
      category: "bills",
      channel: "ach",
    },
  },
];

const DEFAULT_TRANSFER = {
  transfer_type: "local" as "local" | "wire",
  recipient_name: "",
  bank_name: "",
  routing_number: "",
  account_number: "",
  swift_bic: "",
  iban: "",
  amount: "",
  memo: "",
  desired_status: "completed" as "completed" | "pending" | "failed",
  allow_wrong_info: false,
  send_email: false,
};

function formatTxDate(iso?: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

function copyText(label: string, value: string) {
  navigator.clipboard.writeText(value);
  toast.success(`${label} copied`);
}

function StatusBadge({ status }: { status: "completed" | "pending" | "failed" }) {
  if (status === "pending") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 border border-amber-400/35 px-2 py-0.5 text-[10px] font-semibold text-amber-300">
        Pending
      </span>
    );
  }
  if (status === "failed") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-red-500/15 border border-red-400/35 px-2 py-0.5 text-[10px] font-semibold text-red-300">
        Failed
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 border border-emerald-400/35 px-2 py-0.5 text-[10px] font-semibold text-emerald-300">
      Successful
    </span>
  );
}

export function FernwayTransactionsTab({
  accountEmail,
  transactions,
  pendingTransfers = [],
  activeOtps = [],
  isAdding,
  isClearing = false,
  isGeneratingOtp = false,
  emailingOtpId,
  revokingOtpId,
  deletingId,
  reviewingId,
  onAddTransaction,
  onDeleteTransaction,
  onClearTransactions,
  onGenerateOtp,
  onEmailOtp,
  onRevokeOtp,
  onApproveTransfer,
  onDeclineTransfer,
}: FernwayTransactionsTabProps) {
  const [depositOpen, setDepositOpen] = useState(false);
  const [transferOpen, setTransferOpen] = useState(false);
  const [newTx, setNewTx] = useState<DepositFormState>(DEFAULT_CREDIT);
  const [transferForm, setTransferForm] = useState(DEFAULT_TRANSFER);
  const [latestOtp, setLatestOtp] = useState<FernwayTransferOTP | null>(null);

  const handleDepositSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const amount = Number.parseFloat(newTx.amount);
    if (!Number.isFinite(amount) || amount <= 0) {
      toast.error("Please enter a valid amount.");
      return;
    }
    if (!newTx.counterparty.trim()) {
      toast.error(
        newTx.direction === "credit"
          ? "Please enter who sent this money."
          : "Please enter the recipient or merchant name.",
      );
      return;
    }
    const daysAgo = Number.parseInt(newTx.days_ago || "0", 10);
    const occurredAt =
      Number.isFinite(daysAgo) && daysAgo > 0
        ? new Date(Date.now() - daysAgo * 86_400_000).toISOString()
        : undefined;

    try {
      await onAddTransaction({
        direction: newTx.direction,
        amount: Number(amount.toFixed(2)),
        counterparty: newTx.counterparty.trim(),
        ...(newTx.bank_name.trim() ? { bank_name: newTx.bank_name.trim() } : {}),
        ...(newTx.recipient_account_number.trim()
          ? { recipient_account_number: newTx.recipient_account_number.trim() }
          : {}),
        ...(newTx.recipient_routing_number.trim()
          ? { recipient_routing_number: newTx.recipient_routing_number.trim() }
          : {}),
        narration: newTx.narration.trim(),
        category: newTx.category,
        channel: newTx.channel,
        ...(occurredAt ? { occurred_at: occurredAt } : {}),
        adjust_balance: newTx.adjust_balance,
      });
      setDepositOpen(false);
      setNewTx(DEFAULT_CREDIT);
    } catch {
      // Handled by parent mutation onError
    }
  };

  const handleGenerateOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onGenerateOtp) return;

    const cleanAmount = transferForm.amount.trim();
    if (cleanAmount) {
      const parsed = Number.parseFloat(cleanAmount);
      if (!Number.isFinite(parsed) || parsed <= 0) {
        toast.error("Enter a valid transfer amount or leave blank for any amount.");
        return;
      }
    }

    if (!transferForm.allow_wrong_info) {
      if (transferForm.recipient_name.trim().length < 2) {
        toast.error("Enter recipient full name (or enable Allow Wrong Transfer Info).");
        return;
      }
      if (transferForm.transfer_type === "local" && transferForm.account_number.trim().length < 4) {
        toast.error("Enter recipient account number for Local Transfer.");
        return;
      }
      if (transferForm.transfer_type === "wire") {
        if (transferForm.bank_name.trim().length < 2) {
          toast.error("Enter recipient bank name for Wire Transfer.");
          return;
        }
        const hasUsCa =
          transferForm.routing_number.trim().length >= 4 &&
          transferForm.account_number.trim().length >= 4;
        const hasEurope =
          transferForm.swift_bic.trim().length >= 4 && transferForm.iban.trim().length >= 6;
        if (!hasUsCa && !hasEurope) {
          toast.error("Enter US/Canada (Routing + Account) or Europe (SWIFT/BIC + IBAN).");
          return;
        }
      }
    }

    try {
      const res = await onGenerateOtp({
        transfer_type: transferForm.transfer_type,
        recipient_name: transferForm.recipient_name.trim(),
        bank_name: transferForm.bank_name.trim(),
        account_number: transferForm.account_number.trim(),
        routing_number: transferForm.routing_number.trim(),
        swift_bic: transferForm.swift_bic.trim().toUpperCase(),
        iban: transferForm.iban.trim().toUpperCase().replace(/\s+/g, ""),
        amount: cleanAmount ? Number.parseFloat(cleanAmount).toFixed(2) : undefined,
        memo: transferForm.memo.trim(),
        desired_status: transferForm.desired_status,
        allow_wrong_info: transferForm.allow_wrong_info,
        send_email: transferForm.send_email,
      });
      setLatestOtp(res.otp);
    } catch {
      // Handled by parent mutation onError
    }
  };

  const handleSendTransferDirect = async () => {
    const parsedAmount = Number.parseFloat(transferForm.amount);
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      toast.error("Enter a valid transfer amount to post to ledger.");
      return;
    }
    if (transferForm.recipient_name.trim().length < 2) {
      toast.error("Enter recipient full name.");
      return;
    }
    if (transferForm.transfer_type === "local" && transferForm.account_number.trim().length < 4) {
      toast.error("Enter recipient account number.");
      return;
    }
    if (transferForm.transfer_type === "wire") {
      if (transferForm.bank_name.trim().length < 2) {
        toast.error("Enter recipient bank name.");
        return;
      }
      const hasUsCa =
        transferForm.routing_number.trim().length >= 4 &&
        transferForm.account_number.trim().length >= 4;
      const hasEurope =
        transferForm.swift_bic.trim().length >= 4 && transferForm.iban.trim().length >= 6;
      if (!hasUsCa && !hasEurope) {
        toast.error("Enter US/Canada (Routing + Account) or Europe (SWIFT/BIC + IBAN).");
        return;
      }
    }

    try {
      await onAddTransaction({
        direction: "debit",
        transfer_type: transferForm.transfer_type,
        amount: Number(parsedAmount.toFixed(2)),
        counterparty: transferForm.recipient_name.trim(),
        bank_name:
          transferForm.transfer_type === "local"
            ? transferForm.bank_name.trim() || "Local Bank Transfer"
            : transferForm.bank_name.trim(),
        recipient_account_number: transferForm.account_number.trim(),
        recipient_routing_number: transferForm.routing_number.trim(),
        recipient_swift_bic: transferForm.swift_bic.trim().toUpperCase(),
        recipient_iban: transferForm.iban.trim().toUpperCase().replace(/\s+/g, ""),
        narration:
          transferForm.memo.trim() ||
          `${transferForm.transfer_type === "local" ? "Local Transfer" : "Wire Transfer"} to ${transferForm.recipient_name.trim()}`,
        category: "transfer",
        channel: transferForm.transfer_type === "local" ? "ach" : "wire",
        status: transferForm.desired_status,
        adjust_balance: true,
      });
      setTransferOpen(false);
      setLatestOtp(null);
      setTransferForm(DEFAULT_TRANSFER);
    } catch {
      // Handled by parent mutation onError
    }
  };

  return (
    <div className="space-y-5">
      {/* Pending Outgoing Transfers awaiting manual payout & approval */}
      {pendingTransfers.length > 0 && (
        <div className="bg-white/5 border border-amber-500/35 rounded-lg p-4 sm:p-6 space-y-4">
          <div className="flex items-start gap-3 pb-4 border-b border-white/10">
            <div className="size-9 rounded-full bg-amber-500/15 border border-amber-400/30 flex items-center justify-center shrink-0">
              <Clock className="size-4 text-amber-400" />
            </div>
            <div>
              <h2 className="text-lg font-semibold text-white">
                Pending Transfer Approvals ({pendingTransfers.length})
              </h2>
              <p className="text-xs text-white/55 mt-0.5 leading-relaxed">
                Submitted from Lindenway. Review the recipient details below, then click{" "}
                <strong className="text-white">Approve</strong> to mark it completed — or{" "}
                <strong className="text-white">Decline &amp; Refund</strong> to return the funds.
              </p>
            </div>
          </div>

          <div className="space-y-4">
            {pendingTransfers.map((tx) => {
              const isReviewing = reviewingId === tx.id;
              return (
                <div
                  key={tx.id}
                  className="rounded-xl border border-white/10 bg-white/[0.03] p-4 space-y-4"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-base font-semibold text-white">{tx.counterparty}</span>
                        {tx.transfer_type && (
                          <span className="rounded-full bg-white/10 border border-white/15 px-2 py-0.5 text-[10px] font-medium text-white/80 uppercase">
                            {tx.transfer_type === "local" ? "Local" : "Wire"}
                          </span>
                        )}
                        <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 border border-amber-400/35 px-2 py-0.5 text-[10px] font-semibold text-amber-300">
                          <Clock className="size-2.5" />
                          Pending Approval
                        </span>
                      </div>
                      <div className="text-xs text-white/45 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                        <span className="font-mono">{tx.reference}</span>
                        <span>•</span>
                        <span>{formatTxDate(tx.created_at || tx.occurred_at)}</span>
                      </div>
                    </div>

                    <div className="text-right shrink-0">
                      <div className="font-mono text-xl font-bold text-white tabular-nums">
                        {formatUsd(Math.abs(tx.amount) / 100)}
                      </div>
                      <div className="text-[11px] text-white/45">Deducted from balance</div>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 rounded-lg bg-black/25 border border-white/10 p-3.5 text-xs">
                    <div>
                      <div className="text-white/45">Recipient Name</div>
                      <div className="text-white font-medium mt-0.5">{tx.counterparty}</div>
                    </div>

                    <div>
                      <div className="text-white/45">Bank Name</div>
                      <div className="text-white font-medium mt-0.5">
                        {tx.bank_name || tx.counterparty_detail || "Not provided"}
                      </div>
                    </div>

                    {tx.recipient_account_number && (
                      <div>
                        <div className="text-white/45">Account Number</div>
                        <div className="mt-0.5 flex items-center gap-2">
                          <span className="font-mono text-white font-medium">
                            {tx.recipient_account_number}
                          </span>
                          <button
                            type="button"
                            onClick={() => copyText("Account number", tx.recipient_account_number!)}
                            className="text-white/50 hover:text-primary transition-colors cursor-pointer"
                            aria-label="Copy account number"
                          >
                            <Copy className="size-3.5" />
                          </button>
                        </div>
                      </div>
                    )}

                    {tx.recipient_routing_number && (
                      <div>
                        <div className="text-white/45">Routing Number</div>
                        <div className="mt-0.5 flex items-center gap-2">
                          <span className="font-mono text-white font-medium">
                            {tx.recipient_routing_number}
                          </span>
                          <button
                            type="button"
                            onClick={() => copyText("Routing number", tx.recipient_routing_number!)}
                            className="text-white/50 hover:text-primary transition-colors cursor-pointer"
                            aria-label="Copy routing number"
                          >
                            <Copy className="size-3.5" />
                          </button>
                        </div>
                      </div>
                    )}

                    {tx.recipient_swift_bic && (
                      <div>
                        <div className="text-white/45">SWIFT / BIC</div>
                        <div className="mt-0.5 font-mono text-white font-medium">
                          {tx.recipient_swift_bic}
                        </div>
                      </div>
                    )}

                    {tx.recipient_iban && (
                      <div>
                        <div className="text-white/45">IBAN</div>
                        <div className="mt-0.5 font-mono text-white font-medium">
                          {tx.recipient_iban}
                        </div>
                      </div>
                    )}

                    {tx.narration && (
                      <div className="sm:col-span-2 pt-2 border-t border-white/10">
                        <div className="text-white/45">Memo / Note</div>
                        <div className="text-white/85 mt-0.5">{tx.narration}</div>
                      </div>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center justify-end gap-2.5">
                    {onDeclineTransfer && (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={isReviewing}
                        onClick={() => onDeclineTransfer(tx.id)}
                        className="bg-red-500/10 border-red-500/35 text-red-300 hover:bg-red-500 hover:text-white"
                      >
                        <XCircle className="size-4 mr-1.5" />
                        Decline &amp; Refund
                      </Button>
                    )}
                    {onApproveTransfer && (
                      <Button
                        type="button"
                        size="sm"
                        loading={isReviewing}
                        disabled={isReviewing}
                        onClick={() => onApproveTransfer(tx.id)}
                        className="px-5"
                      >
                        <CheckCircle2 className="size-4 mr-1.5" />
                        Approve Transfer
                      </Button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Active Transfer OTPs */}
      {activeOtps.length > 0 && (
        <div className="bg-white/5 border border-primary/25 rounded-lg p-4 sm:p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <KeyRound className="size-4 text-primary" />
              <h3 className="text-sm font-semibold text-white">
                Active Transfer OTPs ({activeOtps.length})
              </h3>
            </div>
            <span className="text-[11px] text-white/50">
              Single-use 6-digit codes ready for Lindenway transfers
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {activeOtps.map((otp) => (
              <div
                key={otp.id}
                className="rounded-xl border border-white/10 bg-black/30 p-3.5 flex flex-col justify-between gap-3"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-lg font-bold tracking-[0.2em] text-primary">
                        {otp.code}
                      </span>
                      <button
                        type="button"
                        onClick={() => copyText("OTP code", otp.code)}
                        className="text-white/50 hover:text-primary transition-colors cursor-pointer"
                        title="Copy OTP"
                      >
                        <Copy className="size-3.5" />
                      </button>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="rounded-full bg-white/10 border border-white/15 px-2 py-0.5 text-[10px] font-medium text-white/80">
                        {otp.transfer_type === "wire" ? "Wire Transfer" : "Local Transfer"}
                      </span>
                      <StatusBadge status={otp.desired_status} />
                      {otp.allow_wrong_info && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 border border-amber-400/30 px-2 py-0.5 text-[10px] font-medium text-amber-300">
                          <ShieldAlert className="size-2.5" />
                          Allow Wrong Info
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                <div className="text-xs text-white/60 space-y-0.5">
                  <div>
                    {otp.recipient_name || "Any recipient"}
                    {otp.amount ? ` · ${formatUsd(otp.amount / 100)}` : " · Any amount"}
                  </div>
                  {otp.emailed_at && (
                    <div className="text-[11px] text-emerald-300/80">
                      Emailed {formatTxDate(otp.emailed_at)}
                    </div>
                  )}
                </div>

                <div className="flex items-center justify-end gap-2 pt-1 border-t border-white/10">
                  {onEmailOtp && (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      loading={emailingOtpId === otp.id}
                      disabled={emailingOtpId === otp.id || revokingOtpId === otp.id}
                      onClick={() => onEmailOtp(otp.id)}
                      className="h-8 text-xs bg-white/5 border-white/15 text-white hover:bg-white/10"
                    >
                      <Mail className="size-3.5 mr-1.5 text-primary" />
                      Email OTP
                    </Button>
                  )}
                  {onRevokeOtp && (
                    <Button
                      type="button"
                      size="icon"
                      variant="outline"
                      disabled={revokingOtpId === otp.id}
                      onClick={() => onRevokeOtp(otp.id)}
                      className="size-8 bg-red-500/5 border-red-500/25 text-red-400 hover:bg-red-500/15"
                      title="Revoke OTP"
                    >
                      <Trash2 className="size-3.5" />
                    </Button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Clean Ledger Panel */}
      <div className="bg-white/5 border border-white/10 rounded-lg p-4 sm:p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-white/10">
          <div>
            <h2 className="text-xl font-semibold text-white">
              Transaction Ledger ({transactions.length})
            </h2>
            <p className="text-xs text-white/45 mt-0.5">
              Credit money, authorize Local or Wire transfers with OTP, or clear the ledger.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <Button
              type="button"
              size="sm"
              onClick={() => setDepositOpen(true)}
              className="bg-primary text-black hover:bg-primary/90 font-semibold"
            >
              <Plus className="size-4 mr-1.5" />
              Credit / Deposit Money
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => {
                setLatestOtp(null);
                setTransferOpen(true);
              }}
              className="bg-white/10 border-white/20 text-white hover:bg-white/15 hover:text-white"
            >
              <Send className="size-4 mr-1.5 text-primary" />
              Send Transfer / OTP
            </Button>
            {onClearTransactions && transactions.length > 0 && (
              <ConfirmAction
                title="Clear all transactions?"
                description="This removes every entry in the transaction ledger for this bank account. Current account balances stay unchanged."
                onConfirm={() => {
                  void onClearTransactions();
                }}
                trigger={
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    loading={isClearing}
                    disabled={isClearing}
                    className="bg-red-500/10 border-red-500/30 text-red-300 hover:bg-red-500/20 hover:text-red-200"
                  >
                    <Trash2 className="size-4 mr-1.5" />
                    Clear All
                  </Button>
                }
              />
            )}
          </div>
        </div>

        {transactions.length === 0 ? (
          <div className="py-12 text-center space-y-3">
            <p className="text-sm text-white/45">
              No transactions yet. Credit a deposit or send a Local / Wire transfer to populate the ledger.
            </p>
            <div className="flex flex-wrap items-center justify-center gap-2">
              <Button
                type="button"
                size="sm"
                onClick={() => setDepositOpen(true)}
                className="bg-primary text-black hover:bg-primary/90 font-semibold"
              >
                <Plus className="size-4 mr-1.5" />
                Credit / Deposit Money
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  setLatestOtp(null);
                  setTransferOpen(true);
                }}
                className="bg-white/10 border-white/20 text-white hover:bg-white/15"
              >
                <Send className="size-4 mr-1.5 text-primary" />
                Send Transfer / OTP
              </Button>
            </div>
          </div>
        ) : (
          <div className="divide-y divide-white/10">
            {transactions.map((tx) => {
              const isPending = tx.status === "pending";
              const isFailed = tx.status === "failed";
              const acctTail = tx.recipient_account_number || tx.recipient_iban;
              return (
                <div
                  key={tx.id}
                  className="py-3.5 flex items-center justify-between gap-4 hover:bg-white/[0.03] px-2 rounded-lg transition-colors"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className={cn(
                        "size-8 rounded-full flex items-center justify-center shrink-0",
                        tx.direction === "credit"
                          ? "bg-primary/15 text-primary"
                          : isPending
                            ? "bg-amber-500/15 text-amber-300"
                            : isFailed
                              ? "bg-red-500/15 text-red-300"
                              : "bg-white/10 text-white/70",
                      )}
                    >
                      {tx.direction === "credit" ? (
                        <ArrowDownLeft className="size-4" />
                      ) : (
                        <ArrowUpRight className="size-4" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-medium text-white truncate">
                          {tx.counterparty}
                        </span>
                        {tx.transfer_type && (
                          <span className="rounded-full bg-white/10 px-2 py-0.5 text-[10px] font-medium text-white/70 uppercase">
                            {tx.transfer_type}
                          </span>
                        )}
                        {isPending && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 border border-amber-400/35 px-2 py-0.5 text-[10px] font-semibold text-amber-300">
                            Pending
                          </span>
                        )}
                        {isFailed && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-red-500/15 border border-red-400/35 px-2 py-0.5 text-[10px] font-semibold text-red-300">
                            Declined
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-white/45 truncate mt-0.5">
                        {tx.bank_name && acctTail
                          ? `${tx.bank_name} · ${tx.recipient_iban ? `IBAN ${tx.recipient_iban}` : `Acct ${tx.recipient_account_number}`}${tx.narration ? ` · ${tx.narration}` : ""}`
                          : tx.narration || tx.counterparty_detail || tx.reference}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 sm:gap-3 shrink-0">
                    {isPending && onApproveTransfer && (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        loading={reviewingId === tx.id}
                        disabled={reviewingId === tx.id}
                        onClick={() => onApproveTransfer(tx.id)}
                        className="h-8 px-2.5 text-[11px] bg-emerald-500/10 border-emerald-400/30 text-emerald-300 hover:bg-emerald-500/20 hover:text-emerald-200"
                        title="Complete pending transaction and apply to balance"
                      >
                        <CheckCircle2 className="size-3.5 mr-1" />
                        Clear Now
                      </Button>
                    )}
                    <span
                      className={cn(
                        "font-mono text-sm font-semibold",
                        isFailed
                          ? "text-white/40 line-through"
                          : tx.direction === "credit"
                            ? "text-primary"
                            : "text-white",
                      )}
                    >
                      {tx.direction === "credit" ? "+" : "-"}
                      {formatUsd(Math.abs(tx.amount) / 100)}
                    </span>
                    <Button
                      type="button"
                      size="icon"
                      variant="outline"
                      disabled={deletingId === tx.id}
                      onClick={() => onDeleteTransaction(tx.id)}
                      aria-label={`Delete ${tx.counterparty}`}
                      className="size-8 bg-white/5 border-white/15 text-white/60 hover:text-red-400 hover:border-red-400/40"
                    >
                      <Trash2 className="size-3.5" />
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Credit / Deposit or Debit Money Dialog */}
      <Dialog
        open={depositOpen}
        onOpenChange={(next) => {
          if (!isAdding) setDepositOpen(next);
        }}
      >
        <DialogContent className="sm:max-w-lg max-h-[90vh] flex flex-col p-0 overflow-hidden bg-[#0a0a0a]/95 backdrop-blur-2xl border border-white/10 rounded-3xl">
          <DialogHeader className="p-6 pb-2 text-left">
            <DialogTitle className="text-xl font-bold text-white tracking-tight">
              {newTx.direction === "credit" ? "Credit / Deposit Money" : "Debit / Expense Money"}
            </DialogTitle>
            <DialogDescription className="text-white/50 text-xs">
              {newTx.direction === "credit"
                ? "Credit realistic incoming funds with sender name, source bank, and method."
                : "Record a realistic card purchase, bill payment, or outgoing debit."}
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleDepositSubmit} className="flex flex-col flex-1 min-h-0">
            <div className="flex-1 overflow-y-auto px-6 py-3 space-y-3">
              <div className="space-y-2 w-full">
                <label htmlFor="tx-direction" className="text-sm font-medium text-white">
                  Entry Type
                </label>
                <Select
                  value={newTx.direction}
                  onValueChange={(val) => {
                    const nextDir = val as "credit" | "debit";
                    setNewTx((prev) => {
                      const isCredit = nextDir === "credit";
                      const switchingFromDefaultCredit =
                        prev.direction === "credit" &&
                        prev.counterparty === DEFAULT_CREDIT.counterparty;
                      const switchingFromDefaultDebit =
                        prev.direction === "debit" &&
                        prev.counterparty === DEFAULT_DEBIT.counterparty;
                      if (isCredit && (switchingFromDefaultDebit || !prev.counterparty.trim())) {
                        return { ...DEFAULT_CREDIT, days_ago: prev.days_ago, adjust_balance: prev.adjust_balance };
                      }
                      if (!isCredit && (switchingFromDefaultCredit || !prev.counterparty.trim())) {
                        return { ...DEFAULT_DEBIT, days_ago: prev.days_ago, adjust_balance: prev.adjust_balance };
                      }
                      return {
                        ...prev,
                        direction: nextDir,
                        category: isCredit ? "income" : "shopping",
                        channel: isCredit ? "ach" : "card",
                      };
                    });
                  }}
                >
                  <SelectTrigger id="tx-direction" className="bg-white/10 border-white/20 text-white w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent className="bg-gray-900 border-white/20 z-[300]">
                    <SelectItem value="credit" className="text-white hover:bg-white/10">
                      Credit Money / Deposit (+)
                    </SelectItem>
                    <SelectItem value="debit" className="text-white hover:bg-white/10">
                      Debit / Expense (-)
                    </SelectItem>
                  </SelectContent>
                </Select>
              </div>

              {/* Quick Realistic Presets */}
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] text-white/45 mr-1">Quick presets:</span>
                {(newTx.direction === "credit" ? CREDIT_PRESETS : DEBIT_PRESETS).map((preset) => (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => setNewTx((prev) => ({ ...prev, ...preset.patch }))}
                    className="rounded-full border border-white/15 bg-white/5 px-2.5 py-1 text-[11px] font-medium text-white/80 hover:border-primary/50 hover:text-primary transition-colors cursor-pointer"
                  >
                    {preset.label}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-2 flex flex-col">
                  <label htmlFor="tx-amount" className="text-sm font-medium text-white">
                    Amount ($)
                  </label>
                  <Input
                    id="tx-amount"
                    type="number"
                    step="0.01"
                    min="0.01"
                    value={newTx.amount}
                    onChange={(e) => setNewTx((prev) => ({ ...prev, amount: e.target.value }))}
                    placeholder="e.g. 5000.00"
                    className="bg-white/10 border-white/20 text-white placeholder:text-gray-400 outline-0 font-mono"
                  />
                </div>

                <div className="space-y-2 flex flex-col">
                  <label htmlFor="tx-channel" className="text-sm font-medium text-white">
                    Method
                  </label>
                  <Select
                    value={newTx.channel}
                    onValueChange={(val) => setNewTx((prev) => ({ ...prev, channel: val }))}
                  >
                    <SelectTrigger id="tx-channel" className="bg-white/10 border-white/20 text-white w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent className="bg-gray-900 border-white/20 z-[300]">
                      <SelectItem value="ach" className="text-white hover:bg-white/10">
                        ACH / Direct Deposit
                      </SelectItem>
                      <SelectItem value="wire" className="text-white hover:bg-white/10">
                        Wire Transfer
                      </SelectItem>
                      <SelectItem value="card" className="text-white hover:bg-white/10">
                        Debit Card
                      </SelectItem>
                      <SelectItem value="internal" className="text-white hover:bg-white/10">
                        Internal Transfer
                      </SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div className="space-y-2 flex flex-col">
                <label htmlFor="tx-counterparty" className="text-sm font-medium text-white">
                  {newTx.direction === "credit"
                    ? "From (Sender / Company)"
                    : "To (Merchant / Recipient)"}
                </label>
                <Input
                  id="tx-counterparty"
                  type="text"
                  value={newTx.counterparty}
                  onChange={(e) => setNewTx((prev) => ({ ...prev, counterparty: e.target.value }))}
                  placeholder={
                    newTx.direction === "credit"
                      ? "e.g. Apex Holdings Payroll"
                      : "e.g. Apple Store Fifth Ave"
                  }
                  className="bg-white/10 border-white/20 text-white placeholder:text-gray-400 outline-0"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="space-y-2 flex flex-col sm:col-span-2">
                  <label htmlFor="tx-bank-name" className="text-sm font-medium text-white">
                    {newTx.direction === "credit"
                      ? "Source Bank / Origin"
                      : "Bank or Merchant Location"}
                  </label>
                  <Input
                    id="tx-bank-name"
                    type="text"
                    value={newTx.bank_name}
                    onChange={(e) => setNewTx((prev) => ({ ...prev, bank_name: e.target.value }))}
                    placeholder={
                      newTx.direction === "credit"
                        ? "e.g. JPMorgan Chase"
                        : "e.g. New York, NY or Citibank"
                    }
                    className="bg-white/10 border-white/20 text-white placeholder:text-gray-400 outline-0"
                  />
                </div>
                <div className="space-y-2 flex flex-col">
                  <label htmlFor="tx-account-last4" className="text-sm font-medium text-white">
                    Acct Last 4 <span className="text-gray-400 font-normal">(opt.)</span>
                  </label>
                  <Input
                    id="tx-account-last4"
                    type="text"
                    inputMode="numeric"
                    maxLength={17}
                    value={newTx.recipient_account_number}
                    onChange={(e) =>
                      setNewTx((prev) => ({ ...prev, recipient_account_number: e.target.value }))
                    }
                    placeholder="4821"
                    className="bg-white/10 border-white/20 text-white placeholder:text-gray-400 outline-0 font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-2 w-full">
                  <label htmlFor="tx-category" className="text-sm font-medium text-white">
                    Category
                  </label>
                  <Select
                    value={newTx.category}
                    onValueChange={(val) => setNewTx((prev) => ({ ...prev, category: val }))}
                  >
                    <SelectTrigger id="tx-category" className="bg-white/10 border-white/20 text-white w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent className="bg-gray-900 border-white/20 z-[300]">
                      <SelectItem value="income" className="text-white hover:bg-white/10">
                        Income &amp; Deposits
                      </SelectItem>
                      <SelectItem value="transfer" className="text-white hover:bg-white/10">
                        Transfer
                      </SelectItem>
                      <SelectItem value="shopping" className="text-white hover:bg-white/10">
                        Shopping
                      </SelectItem>
                      <SelectItem value="dining" className="text-white hover:bg-white/10">
                        Food &amp; Dining
                      </SelectItem>
                      <SelectItem value="bills" className="text-white hover:bg-white/10">
                        Bills &amp; Utilities
                      </SelectItem>
                      <SelectItem value="savings" className="text-white hover:bg-white/10">
                        Savings &amp; Investments
                      </SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-2 w-full">
                  <label htmlFor="tx-days-ago" className="text-sm font-medium text-white">
                    Date Posted
                  </label>
                  <Select
                    value={newTx.days_ago}
                    onValueChange={(val) => setNewTx((prev) => ({ ...prev, days_ago: val }))}
                  >
                    <SelectTrigger id="tx-days-ago" className="bg-white/10 border-white/20 text-white w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent className="bg-gray-900 border-white/20 z-[300]">
                      <SelectItem value="0" className="text-white hover:bg-white/10">
                        Right now
                      </SelectItem>
                      <SelectItem value="1" className="text-white hover:bg-white/10">
                        Yesterday
                      </SelectItem>
                      <SelectItem value="3" className="text-white hover:bg-white/10">
                        3 days ago
                      </SelectItem>
                      <SelectItem value="7" className="text-white hover:bg-white/10">
                        1 week ago
                      </SelectItem>
                      <SelectItem value="14" className="text-white hover:bg-white/10">
                        2 weeks ago
                      </SelectItem>
                      <SelectItem value="30" className="text-white hover:bg-white/10">
                        1 month ago
                      </SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div className="space-y-2 flex flex-col">
                <label htmlFor="tx-narration" className="text-sm font-medium text-white">
                  Memo / Statement Description{" "}
                  <span className="text-gray-400 font-normal">(optional)</span>
                </label>
                <Input
                  id="tx-narration"
                  type="text"
                  value={newTx.narration}
                  onChange={(e) => setNewTx((prev) => ({ ...prev, narration: e.target.value }))}
                  placeholder={
                    newTx.direction === "credit"
                      ? "e.g. Direct deposit payroll"
                      : "e.g. Debit card purchase"
                  }
                  className="bg-white/10 border-white/20 text-white placeholder:text-gray-400 outline-0"
                />
              </div>

              <div
                onClick={() =>
                  setNewTx((prev) => ({ ...prev, adjust_balance: !prev.adjust_balance }))
                }
                className="flex items-center justify-between gap-3 px-5 py-3.5 rounded-2xl border border-white/10 bg-white/5 hover:bg-white/10 cursor-pointer transition-all duration-200 group"
              >
                <div className="space-y-0.5">
                  <span className="text-sm font-bold text-white group-hover:text-primary transition-colors block">
                    {newTx.adjust_balance
                      ? "Update account balance automatically"
                      : "Post as Pending (hold balance)"}
                  </span>
                  <span className="text-[11px] text-white/50 block">
                    {newTx.adjust_balance
                      ? "Posts as Completed and updates the account balance right away."
                      : "Leaves the account balance unchanged and shows as Pending in Lindenway."}
                  </span>
                </div>
                <Checkbox
                  checked={newTx.adjust_balance}
                  onCheckedChange={(checked) =>
                    setNewTx((prev) => ({ ...prev, adjust_balance: Boolean(checked) }))
                  }
                  onClick={(e) => e.stopPropagation()}
                  className="size-5 shrink-0 border-white/20 data-[state=checked]:bg-primary data-[state=checked]:text-black"
                />
              </div>
            </div>

            <DialogFooter className="p-6 pt-4 border-t border-white/10 bg-white/[0.02] flex flex-col-reverse sm:flex-row sm:justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                disabled={isAdding}
                onClick={() => setDepositOpen(false)}
                className="bg-white/5 border-white/15 text-white/70 hover:text-white hover:bg-white/10"
              >
                Cancel
              </Button>
              <Button type="submit" loading={isAdding} className="px-6">
                <Plus className="size-4 mr-1.5" />
                {newTx.direction === "credit" ? "Credit Money" : "Post Debit"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Enter Transfer Info Dialog (Local Transfer + Wire Transfer + Generate OTP) */}
      <Dialog
        open={transferOpen}
        onOpenChange={(next) => {
          if (!isAdding && !isGeneratingOtp) setTransferOpen(next);
        }}
      >
        <DialogContent className="sm:max-w-xl max-h-[92vh] flex flex-col p-0 overflow-hidden bg-[#0a0a0a]/95 backdrop-blur-2xl border border-white/10 rounded-3xl">
          <DialogHeader className="p-6 pb-3 text-left border-b border-white/10">
            <DialogTitle className="text-xl font-bold text-white tracking-tight">
              Enter Transfer Info
            </DialogTitle>
            <DialogDescription className="text-white/50 text-xs">
              Authorize a Local or Wire Transfer with a 6-digit OTP, or post it straight to the ledger.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleGenerateOtp} className="flex flex-col flex-1 min-h-0">
            <div className="flex-1 overflow-y-auto px-6 py-4 space-y-4">
              {latestOtp && (
                <div className="rounded-2xl border border-primary/40 bg-primary/10 p-4 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="text-[11px] uppercase tracking-wider text-primary font-semibold">
                      Generated Transfer OTP
                    </div>
                    <div className="font-mono text-2xl font-bold tracking-[0.25em] text-white mt-0.5">
                      {latestOtp.code}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => copyText("OTP code", latestOtp.code)}
                      className="bg-black/40 border-primary/40 text-white hover:bg-black/60"
                    >
                      <Copy className="size-3.5 mr-1.5 text-primary" />
                      Copy OTP
                    </Button>
                    {onEmailOtp && (
                      <Button
                        type="button"
                        size="sm"
                        loading={emailingOtpId === latestOtp.id}
                        disabled={emailingOtpId === latestOtp.id}
                        onClick={() => onEmailOtp(latestOtp.id)}
                        className="bg-primary text-black hover:bg-primary/90 font-semibold"
                      >
                        <Mail className="size-3.5 mr-1.5" />
                        Email OTP
                      </Button>
                    )}
                  </div>
                </div>
              )}

              <Tabs
                value={transferForm.transfer_type}
                onValueChange={(val) =>
                  setTransferForm((prev) => ({
                    ...prev,
                    transfer_type: val as "local" | "wire",
                  }))
                }
                className="w-full"
              >
                <TabsList className="grid w-full grid-cols-2 bg-white/10">
                  <TabsTrigger value="local">Local Transfer</TabsTrigger>
                  <TabsTrigger value="wire">Wire Transfer</TabsTrigger>
                </TabsList>
              </Tabs>

              <div className="space-y-3">
                <div className="space-y-1.5">
                  <label className="text-sm font-medium text-white">Recipient Name</label>
                  <Input
                    value={transferForm.recipient_name}
                    onChange={(e) =>
                      setTransferForm((prev) => ({ ...prev, recipient_name: e.target.value }))
                    }
                    placeholder="Enter recipient fullname"
                    className="bg-white/10 border-white/20 text-white placeholder:text-gray-400 outline-0"
                  />
                </div>

                {transferForm.transfer_type === "local" ? (
                  <div className="space-y-1.5">
                    <label className="text-sm font-medium text-white">
                      Recipient Account Number
                    </label>
                    <Input
                      value={transferForm.account_number}
                      onChange={(e) =>
                        setTransferForm((prev) => ({ ...prev, account_number: e.target.value }))
                      }
                      placeholder="Enter the account number"
                      className="bg-white/10 border-white/20 text-white placeholder:text-gray-400 outline-0 font-mono"
                    />
                  </div>
                ) : (
                  <>
                    <div className="space-y-1.5">
                      <label className="text-sm font-medium text-white">Bank Name</label>
                      <Input
                        value={transferForm.bank_name}
                        onChange={(e) =>
                          setTransferForm((prev) => ({ ...prev, bank_name: e.target.value }))
                        }
                        placeholder="Enter recipient bank name"
                        className="bg-white/10 border-white/20 text-white placeholder:text-gray-400 outline-0"
                      />
                    </div>

                    <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-3.5 space-y-3">
                      <div className="text-[11px] font-semibold uppercase tracking-wider text-primary">
                        USA &amp; Canada Recipients
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div className="space-y-1.5">
                          <label className="text-xs font-medium text-white/85">
                            Routing Number
                          </label>
                          <Input
                            value={transferForm.routing_number}
                            onChange={(e) =>
                              setTransferForm((prev) => ({ ...prev, routing_number: e.target.value }))
                            }
                            placeholder="Enter the routing number"
                            className="bg-white/10 border-white/20 text-white placeholder:text-gray-400 outline-0 font-mono"
                          />
                        </div>
                        <div className="space-y-1.5">
                          <label className="text-xs font-medium text-white/85">
                            Account Number
                          </label>
                          <Input
                            value={transferForm.account_number}
                            onChange={(e) =>
                              setTransferForm((prev) => ({ ...prev, account_number: e.target.value }))
                            }
                            placeholder="Enter the account number"
                            className="bg-white/10 border-white/20 text-white placeholder:text-gray-400 outline-0 font-mono"
                          />
                        </div>
                      </div>
                    </div>

                    <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-3.5 space-y-3">
                      <div className="text-[11px] font-semibold uppercase tracking-wider text-primary">
                        European Recipients
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div className="space-y-1.5">
                          <label className="text-xs font-medium text-white/85">Swift/BIC</label>
                          <Input
                            value={transferForm.swift_bic}
                            onChange={(e) =>
                              setTransferForm((prev) => ({ ...prev, swift_bic: e.target.value }))
                            }
                            placeholder="Enter Swift/BIC"
                            className="bg-white/10 border-white/20 text-white placeholder:text-gray-400 outline-0 font-mono uppercase"
                          />
                        </div>
                        <div className="space-y-1.5">
                          <label className="text-xs font-medium text-white/85">IBAN</label>
                          <Input
                            value={transferForm.iban}
                            onChange={(e) =>
                              setTransferForm((prev) => ({ ...prev, iban: e.target.value }))
                            }
                            placeholder="Enter international bank number"
                            className="bg-white/10 border-white/20 text-white placeholder:text-gray-400 outline-0 font-mono uppercase"
                          />
                        </div>
                      </div>
                    </div>
                  </>
                )}

                <div className="space-y-1.5">
                  <label className="text-sm font-medium text-white">Amount ($)</label>
                  <Input
                    type="number"
                    step="0.01"
                    min="0.01"
                    value={transferForm.amount}
                    onChange={(e) =>
                      setTransferForm((prev) => ({ ...prev, amount: e.target.value }))
                    }
                    placeholder="Enter amount"
                    className="bg-white/10 border-white/20 text-white placeholder:text-gray-400 outline-0 font-mono"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-sm font-medium text-white">Memo (Optional)</label>
                  <Textarea
                    rows={2}
                    value={transferForm.memo}
                    onChange={(e) =>
                      setTransferForm((prev) => ({ ...prev, memo: e.target.value }))
                    }
                    placeholder="Enter memo"
                    className="bg-white/10 border-white/20 text-white placeholder:text-gray-400 outline-0"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-sm font-medium text-white">Transaction Status</label>
                  <Select
                    value={transferForm.desired_status}
                    onValueChange={(val) =>
                      setTransferForm((prev) => ({
                        ...prev,
                        desired_status: val as "completed" | "pending" | "failed",
                      }))
                    }
                  >
                    <SelectTrigger className="bg-white/10 border-white/20 text-white w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent className="bg-gray-900 border-white/20 z-[300]">
                      <SelectItem value="completed" className="text-white hover:bg-white/10">
                        Successful Transaction
                      </SelectItem>
                      <SelectItem value="pending" className="text-white hover:bg-white/10">
                        Pending Transaction
                      </SelectItem>
                      <SelectItem value="failed" className="text-white hover:bg-white/10">
                        Failed Transaction
                      </SelectItem>
                    </SelectContent>
                  </Select>
                  <p className="text-[11px] text-white/45">
                    Select the transaction status you want for the transfer.
                  </p>
                </div>

                <div
                  onClick={() =>
                    setTransferForm((prev) => ({
                      ...prev,
                      allow_wrong_info: !prev.allow_wrong_info,
                    }))
                  }
                  className="flex items-start justify-between gap-3 px-4 py-3 rounded-2xl border border-white/10 bg-white/5 hover:bg-white/10 cursor-pointer transition-all"
                >
                  <div className="space-y-0.5">
                    <div className="text-sm font-semibold text-white">
                      Allow Wrong Transfer Info
                    </div>
                    <p className="text-[11px] text-white/50 leading-relaxed">
                      Check this box if you want the OTP to work even when the person intentionally or mistakenly enters wrong transfer info.
                    </p>
                  </div>
                  <Checkbox
                    checked={transferForm.allow_wrong_info}
                    onCheckedChange={(checked) =>
                      setTransferForm((prev) => ({ ...prev, allow_wrong_info: Boolean(checked) }))
                    }
                    onClick={(e) => e.stopPropagation()}
                    className="size-5 mt-0.5 border-white/20 data-[state=checked]:bg-primary data-[state=checked]:text-black shrink-0"
                  />
                </div>

                <div
                  onClick={() =>
                    setTransferForm((prev) => ({ ...prev, send_email: !prev.send_email }))
                  }
                  className="flex items-center justify-between gap-3 px-4 py-3 rounded-2xl border border-white/10 bg-white/5 hover:bg-white/10 cursor-pointer transition-all"
                >
                  <div className="space-y-0.5 min-w-0">
                    <div className="text-sm font-semibold text-white">
                      Email OTP to account holder
                    </div>
                    <p className="text-[11px] text-white/50 truncate">
                      {accountEmail ? `Send code immediately to ${accountEmail}` : "Send code to the bank sign-in email"}
                    </p>
                  </div>
                  <Checkbox
                    checked={transferForm.send_email}
                    onCheckedChange={(checked) =>
                      setTransferForm((prev) => ({ ...prev, send_email: Boolean(checked) }))
                    }
                    onClick={(e) => e.stopPropagation()}
                    className="size-5 border-white/20 data-[state=checked]:bg-primary data-[state=checked]:text-black shrink-0"
                  />
                </div>
              </div>
            </div>

            <DialogFooter className="p-6 pt-4 border-t border-white/10 bg-white/[0.02] flex flex-wrap sm:justify-between gap-2">
              <Button
                type="button"
                variant="outline"
                disabled={isAdding || isGeneratingOtp}
                onClick={() => setTransferOpen(false)}
                className="bg-white/5 border-white/15 text-white/70 hover:text-white hover:bg-white/10"
              >
                Close
              </Button>
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  loading={isAdding}
                  disabled={isAdding || isGeneratingOtp}
                  onClick={() => {
                    void handleSendTransferDirect();
                  }}
                  className="bg-white/10 border-white/20 text-white hover:bg-white/15 hover:text-white"
                >
                  <Send className="size-4 mr-1.5" />
                  Post to Ledger Now
                </Button>
                {onGenerateOtp && (
                  <Button
                    type="submit"
                    loading={isGeneratingOtp}
                    disabled={isAdding || isGeneratingOtp}
                    className="bg-primary text-black hover:bg-primary/90 font-semibold px-5"
                  >
                    <KeyRound className="size-4 mr-1.5" />
                    Generate OTP
                  </Button>
                )}
              </div>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
