import { useState } from "react";
import { Eye, EyeOff, Plus, Sparkles, Star, Trash2 } from "lucide-react";
import type { EscortProfileStats, EscortReview } from "@/api/escortEndpoints";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";

export interface ReviewCreateInput {
  author_name: string;
  rating: number;
  comment: string;
  verified: boolean;
  days_ago?: number;
}

const STARTER_FIVE_STAR_REVIEWS: ReviewCreateInput[] = [
  {
    author_name: "Marcus T.",
    rating: 5,
    comment: "Genuinely warm, punctual, and effortless to talk to. Easily the best evening I have had in months.",
    verified: true,
    days_ago: 4,
  },
  {
    author_name: "Daniel K.",
    rating: 5,
    comment: "Elegant, engaging, and looks even better in person. Everything felt relaxed from the moment we met.",
    verified: true,
    days_ago: 12,
  },
  {
    author_name: "Julian S.",
    rating: 5,
    comment: "Great energy over dinner and completely discreet. Already planning to book again next visit.",
    verified: true,
    days_ago: 24,
  },
];

const STARTER_MIXED_REVIEWS: ReviewCreateInput[] = [
  ...STARTER_FIVE_STAR_REVIEWS,
  {
    author_name: "Oliver M.",
    rating: 4,
    comment: "Lovely company and very classy. Dinner ran a bit short on my end, otherwise a wonderful evening.",
    verified: true,
    days_ago: 32,
  },
  {
    author_name: "Ethan R.",
    rating: 5,
    comment: "Thoughtful, charming, and kept great conversation all night. Highly recommend.",
    verified: true,
    days_ago: 41,
  },
];

const TIME_AGO_OPTIONS = [
  { value: "0", label: "Just now" },
  { value: "2", label: "2 days ago" },
  { value: "7", label: "1 week ago" },
  { value: "14", label: "2 weeks ago" },
  { value: "30", label: "1 month ago" },
];

interface EscortReviewsTabProps {
  isEditing: boolean;
  reviews: EscortReview[];
  stats?: EscortProfileStats;
  profileViews: string;
  onProfileViewsChange: (val: string) => void;
  onSaveProfileViews: () => void;
  onAddReview: (input: ReviewCreateInput) => Promise<void>;
  onAddStarterPack: (items: ReviewCreateInput[]) => Promise<void>;
  onToggleReview: (review: EscortReview) => void;
  onDeleteReview: (reviewId: number) => void;
  isBusy: boolean;
}

export function EscortReviewsTab({
  isEditing,
  reviews,
  stats,
  profileViews,
  onProfileViewsChange,
  onSaveProfileViews,
  onAddReview,
  onAddStarterPack,
  onToggleReview,
  onDeleteReview,
  isBusy,
}: EscortReviewsTabProps) {
  const [authorName, setAuthorName] = useState("");
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState("");
  const [verified, setVerified] = useState(true);
  const [daysAgo, setDaysAgo] = useState("2");

  const visibleReviews = reviews.filter((r) => r.status === "visible");
  const computedAvg =
    visibleReviews.length > 0
      ? Number(
          (
            visibleReviews.reduce((acc, item) => acc + item.rating, 0) /
            visibleReviews.length
          ).toFixed(1),
        )
      : null;
  const displayRating = stats?.rating ?? computedAvg;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!authorName.trim() || !comment.trim()) return;
    await onAddReview({
      author_name: authorName.trim(),
      rating,
      comment: comment.trim(),
      verified,
      days_ago: Number.parseInt(daysAgo, 10) || 0,
    });
    setAuthorName("");
    setRating(5);
    setComment("");
    setVerified(true);
    setDaysAgo("2");
  };

  return (
    <div className="space-y-6">
      {/* Stats Summary + Views Control */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-lg border border-white/10 bg-white/5 p-4">
          <div className="text-xs text-white/50">Average Rating</div>
          <div className="mt-1 text-2xl font-bold text-white tabular-nums flex items-center gap-1.5">
            {displayRating != null ? `${displayRating.toFixed(1)} ★` : "—"}
          </div>
          <div className="text-[11px] text-white/45 mt-0.5">
            {visibleReviews.length} visible {visibleReviews.length === 1 ? "review" : "reviews"}
          </div>
        </div>
        <div className="rounded-lg border border-white/10 bg-white/5 p-4">
          <div className="text-xs text-white/50">Favourites</div>
          <div className="mt-1 text-2xl font-bold text-white tabular-nums">
            {(stats?.favourites ?? 0).toLocaleString()}
          </div>
        </div>
        <div className="rounded-lg border border-white/10 bg-white/5 p-4">
          <div className="text-xs text-white/50">Conversations</div>
          <div className="mt-1 text-2xl font-bold text-white tabular-nums">
            {(stats?.conversations ?? 0).toLocaleString()}
          </div>
        </div>
        <div className="rounded-lg border border-white/10 bg-white/5 p-4 space-y-2">
          <div className="text-xs text-white/50">Profile Views Counter</div>
          <div className="flex items-center gap-2">
            <Input
              type="number"
              min={0}
              value={profileViews}
              onChange={(e) => onProfileViewsChange(e.target.value)}
              className="h-9 bg-white/10 border-white/20 text-white placeholder:text-gray-400 outline-0 text-sm"
            />
            {isEditing && (
              <Button
                type="button"
                size="sm"
                onClick={onSaveProfileViews}
                disabled={isBusy}
                className="h-9 shrink-0 rounded-full bg-primary text-black font-semibold hover:bg-primary/90"
              >
                Set
              </Button>
            )}
          </div>
        </div>
      </div>

      {/* 1-Click Starter Rating Boost */}
      <div className="bg-white/5 rounded-lg p-4 sm:p-6 border border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h3 className="text-base font-semibold text-white flex items-center gap-2">
            <Sparkles className="size-4 text-primary" />
            Quick Starter Rating Boost
          </h3>
          <p className="text-xs text-white/55 mt-1">
            Give this profile a strong initial star rating and staggered client reviews so visitors feel confident booking.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <Button
            type="button"
            size="sm"
            disabled={isBusy}
            onClick={() => void onAddStarterPack(STARTER_FIVE_STAR_REVIEWS)}
            className="rounded-full bg-primary text-black font-semibold hover:bg-primary/90 text-xs"
          >
            + Add 3 (5.0★)
          </Button>
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={isBusy}
            onClick={() => void onAddStarterPack(STARTER_MIXED_REVIEWS)}
            className="rounded-full bg-white/5 border-white/20 text-white hover:bg-white/10 text-xs"
          >
            + Add 5 (4.8★)
          </Button>
        </div>
      </div>

      {/* Add Custom Rating & Review Form */}
      <form
        onSubmit={handleSubmit}
        className="bg-white/5 rounded-lg p-4 sm:p-6 border border-white/10 space-y-4"
      >
        <div>
          <h3 className="text-lg font-semibold text-white">Add Rating &amp; Client Review</h3>
          <p className="text-xs text-white/50 mt-0.5">
            {isEditing
              ? "Publish a verified rating and review directly onto this escort profile."
              : "Queue initial ratings & reviews now — they will publish automatically as soon as you create the profile."}
          </p>
        </div>

        <div className="grid sm:grid-cols-4 gap-4">
          <div className="space-y-1.5 sm:col-span-2">
            <Label className="text-xs text-white/75">Reviewer Name</Label>
            <Input
              placeholder="e.g. Daniel K."
              value={authorName}
              onChange={(e) => setAuthorName(e.target.value)}
              className="bg-white/10 border-white/20 text-white placeholder:text-gray-400 outline-0"
              required
            />
          </div>

          <div className="space-y-1.5">
            <Label className="text-xs text-white/75">Star Rating ({rating}/5)</Label>
            <div className="flex items-center gap-1 h-10">
              {[1, 2, 3, 4, 5].map((num) => (
                <button
                  key={num}
                  type="button"
                  onClick={() => setRating(num)}
                  className="p-1 cursor-pointer"
                  aria-label={`${num} stars`}
                >
                  <Star
                    className={`size-5 ${
                      num <= rating ? "fill-amber-400 text-amber-400" : "text-white/25"
                    }`}
                  />
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1.5">
            <Label className="text-xs text-white/75">Posted</Label>
            <Select value={daysAgo} onValueChange={setDaysAgo}>
              <SelectTrigger className="bg-white/10 border-white/20 text-white outline-0">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {TIME_AGO_OPTIONS.map((opt) => (
                  <SelectItem key={opt.value} value={opt.value}>
                    {opt.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>

        <div className="space-y-1.5">
          <Label className="text-xs text-white/75">Review Comment (min 10 characters)</Label>
          <Textarea
            rows={3}
            placeholder="Share a realistic experience..."
            value={comment}
            onChange={(e) => setComment(e.target.value)}
            className="bg-white/10 border-white/20 text-white placeholder:text-gray-400 outline-0"
            required
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-4">
          <label className="flex items-center gap-2 text-xs text-white/80 cursor-pointer">
            <Checkbox
              checked={verified}
              onCheckedChange={(v) => setVerified(Boolean(v))}
              className="border-white/30 data-[state=checked]:bg-primary data-[state=checked]:text-black"
            />
            Mark as Verified Client Review
          </label>

          <Button
            type="submit"
            disabled={isBusy || comment.trim().length < 10 || authorName.trim().length < 2}
            className="rounded-full bg-primary text-black font-semibold hover:bg-primary/90"
          >
            <Plus className="size-4 mr-1.5" />
            {isEditing ? "Add Review" : "Queue Review"}
          </Button>
        </div>
      </form>

      {/* Reviews List */}
      <div className="bg-white/5 rounded-lg p-4 sm:p-6 border border-white/10 space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-lg font-semibold text-white">
            All Reviews ({reviews.length})
          </h3>
        </div>

        {reviews.length === 0 ? (
          <p className="text-sm text-white/45 py-4 text-center">
            No reviews yet. Use a starter pack above or write a custom review to boost this profile&apos;s rating.
          </p>
        ) : (
          <div className="space-y-3">
            {reviews.map((rev) => (
              <div
                key={rev.id}
                className="rounded-lg border border-white/10 bg-white/5 p-4 flex flex-col sm:flex-row sm:items-start justify-between gap-4"
              >
                <div className="space-y-1.5 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold text-sm text-white">{rev.author_name}</span>
                    <span className="inline-flex items-center gap-0.5">
                      {[1, 2, 3, 4, 5].map((i) => (
                        <Star
                          key={i}
                          className={`size-3.5 ${
                            i <= rev.rating ? "fill-amber-400 text-amber-400" : "text-white/20"
                          }`}
                        />
                      ))}
                    </span>
                    {rev.verified && (
                      <span className="rounded-full bg-emerald-500/15 border border-emerald-500/25 px-2 py-0.5 text-[10px] font-semibold text-emerald-300">
                        Verified
                      </span>
                    )}
                    {rev.status === "hidden" && (
                      <span className="rounded-full bg-white/10 px-2 py-0.5 text-[10px] font-semibold text-white/55">
                        Hidden
                      </span>
                    )}
                  </div>
                  <p className="text-sm text-white/75 leading-relaxed">{rev.comment}</p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {isEditing && (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={isBusy}
                      onClick={() => onToggleReview(rev)}
                      className="h-8 bg-white/5 border-white/15 text-white/80 hover:bg-white/10"
                    >
                      {rev.status === "visible" ? (
                        <>
                          <EyeOff className="size-3.5 mr-1.5" />
                          Hide
                        </>
                      ) : (
                        <>
                          <Eye className="size-3.5 mr-1.5" />
                          Show
                        </>
                      )}
                    </Button>
                  )}
                  <Button
                    type="button"
                    size="icon"
                    variant="outline"
                    disabled={isBusy}
                    onClick={() => onDeleteReview(rev.id)}
                    className="size-8 bg-red-500/10 border-red-500/30 text-red-300 hover:bg-red-500 hover:text-white"
                    aria-label="Delete review"
                  >
                    <Trash2 className="size-3.5" />
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
