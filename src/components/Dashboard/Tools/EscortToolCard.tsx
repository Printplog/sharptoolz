import { useState } from "react";
import { BadgeCheck, Heart, MapPin, Sparkles, X, Zap } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { PremiumButton } from "@/components/ui/PremiumButton";
import type { Tool } from "@/types";

type Props = {
  delay?: number;
  tool?: Tool;
};

function EscortCardArtwork({ large = false }: { large?: boolean }) {
  return (
    <div
      className={`relative w-full h-full overflow-hidden flex flex-col items-center justify-center ${
        large ? "p-10 sm:p-14" : "p-5 pb-28"
      }`}
      style={{
        background:
          "radial-gradient(circle at 20% 15%, rgba(206, 232, 140, 0.16), transparent 55%), radial-gradient(circle at 85% 80%, rgba(148, 163, 184, 0.14), transparent 50%), linear-gradient(160deg, #151b23 0%, #0d1218 60%, #07090d 100%)",
      }}
    >
      <div
        className={`relative w-full rounded-2xl border border-white/15 shadow-2xl overflow-hidden flex flex-col justify-between transition-transform duration-700 group-hover/card:scale-105 ${
          large ? "max-w-lg aspect-[1.586/1] p-7 sm:p-8" : "max-w-[270px] aspect-[1.6/1] p-4"
        }`}
        style={{
          background: "linear-gradient(135deg, #1f2937 0%, #111827 55%, #090d14 100%)",
        }}
      >
        <div className="absolute inset-0 bg-gradient-to-tr from-black/30 via-transparent to-primary/10 pointer-events-none" />

        <div className="relative z-10 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="size-6 rounded-lg bg-primary/15 border border-primary/30 flex items-center justify-center">
              <Heart className="size-3.5 text-primary" />
            </span>
            <span className={`font-bold text-white ${large ? "text-lg" : "text-xs"}`}>
              EliteCompanions
            </span>
          </div>
          <span
            className={`rounded-full bg-white/10 border border-white/15 font-semibold uppercase tracking-wider text-white/85 ${
              large ? "px-3 py-1 text-[11px]" : "px-2 py-0.5 text-[9px]"
            }`}
          >
            Profile Studio
          </span>
        </div>

        <div className="relative z-10 space-y-1 my-2">
          <div className="flex items-center gap-1.5">
            <span className={`font-serif font-bold text-white ${large ? "text-2xl" : "text-base"}`}>
              Elena, 24
            </span>
            <BadgeCheck className="size-4 text-primary" />
          </div>
          <div className={`flex items-center gap-1 text-white/75 ${large ? "text-xs" : "text-[10px]"}`}>
            <MapPin className="size-3 text-primary" />
            <span>New York, NY · $500/hr</span>
          </div>
        </div>

        <div
          className={`relative z-10 flex items-center justify-between font-mono text-white/70 ${
            large ? "text-xs" : "text-[9px]"
          }`}
        >
          <span>VERIFIED PROFILE</span>
          <span>LIVE CHAT &amp; PHOTOS</span>
        </div>
      </div>
    </div>
  );
}

export default function EscortToolCard({ delay = 0, tool }: Props) {
  const navigate = useNavigate();
  const [isPreviewOpen, setIsPreviewOpen] = useState(false);

  const title = tool?.name || "Escort Website";
  const description =
    tool?.description ||
    "Create and control live escort profiles on EliteCompanions with photos, reviews, visibility controls, and visitor chat.";
  const badgeText = tool?.badge?.trim() || "HOT TOOL";
  const monthlyPrice =
    tool?.price !== undefined && Number.isFinite(Number(tool.price))
      ? Number(tool.price)
      : null;

  return (
    <>
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5, delay }}
        whileHover={{ y: -5 }}
        onClick={() => setIsPreviewOpen(true)}
        className="relative h-[420px] rounded-3xl overflow-hidden border border-white/10 bg-white/2 backdrop-blur-2xl p-6 transition-all duration-500 hover:border-white/20 cursor-pointer group/card"
      >
        <div className="absolute -bottom-24 left-1/2 -translate-x-1/2 w-48 h-48 bg-primary/15 rounded-full blur-[80px] opacity-0 group-hover/card:opacity-100 transition-opacity duration-700" />

        <div
          className="absolute inset-0 p-3 pointer-events-none z-0"
          style={{
            WebkitMaskImage: "linear-gradient(to bottom, black 55%, transparent 98%)",
            maskImage: "linear-gradient(to bottom, black 55%, transparent 98%)",
          }}
        >
          <div className="h-full rounded-2xl overflow-hidden border border-white/5">
            <EscortCardArtwork />
          </div>
        </div>

        <div className="absolute top-6 left-6 z-30 flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1.5 px-3 py-1 rounded-full bg-orange-500 text-white text-[11px] font-semibold shadow-lg shadow-orange-500/20">
            <Sparkles className="size-3" />
            {badgeText}
          </div>
          {monthlyPrice !== null && (
            <div className="px-2.5 py-1 rounded-full bg-black/65 border border-white/15 text-white text-[11px] font-mono font-semibold backdrop-blur-md">
              ${monthlyPrice.toFixed(2)}/mo
            </div>
          )}
        </div>

        <div className="absolute bottom-0 left-0 w-full z-10 p-6 pt-24 flex flex-col gap-4 bg-linear-to-t from-[#0a0a0a] via-[#0a0a0a]/90 to-transparent">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2">
              <Heart className="size-5 text-primary" />
              <h3 className="text-white text-xl font-black tracking-tighter truncate drop-shadow-md">
                {title}
              </h3>
            </div>
            <p className="text-white/50 text-[11px] leading-snug line-clamp-2 font-medium">
              {description}
            </p>
          </div>

          <div className="flex items-center gap-3">
            <PremiumButton
              text="Use Tool"
              icon={Zap}
              onClick={(e) => {
                e.stopPropagation();
                navigate("/tools/escort");
              }}
              variant="primary"
              className="w-full text-[11px] italic"
              iconRotation={0}
            />
          </div>
        </div>
      </motion.div>

      <Dialog open={isPreviewOpen} onOpenChange={setIsPreviewOpen}>
        <DialogContent className="max-w-3xl p-0 overflow-hidden bg-transparent border-none shadow-none focus:outline-none">
          <DialogTitle className="sr-only">Escort Website Studio Preview</DialogTitle>
          <div className="relative bg-[#0a0a0a] rounded-3xl border border-white/10 overflow-hidden">
            <button
              type="button"
              onClick={() => setIsPreviewOpen(false)}
              className="absolute top-4 right-4 z-50 p-2 rounded-full bg-black/50 text-white/70 hover:text-white hover:bg-black/70 backdrop-blur-md transition-all border border-white/10 cursor-pointer"
              aria-label="Close preview"
            >
              <X className="w-5 h-5" />
            </button>
            <div className="min-h-[360px]">
              <EscortCardArtwork large />
            </div>
            <div className="p-6 border-t border-white/10 bg-[#0a0a0a] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h2 className="text-xl font-bold text-white tracking-tight">{title}</h2>
                <p className="text-xs text-white/50 mt-1">{description}</p>
              </div>
              <PremiumButton
                text="Open Studio"
                icon={Zap}
                variant="primary"
                onClick={() => {
                  setIsPreviewOpen(false);
                  navigate("/tools/escort");
                }}
                className="shrink-0 text-xs"
                iconRotation={0}
              />
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
