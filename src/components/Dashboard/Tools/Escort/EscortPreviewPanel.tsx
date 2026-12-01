import { useEffect, useMemo, useRef, useState } from "react";
import {
  Copy,
  Loader2,
  Monitor,
  RefreshCw,
  Smartphone,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { EscortLaunchMenu } from "./EscortLaunchMenu";
import { parseCommaList, useEscortAppBaseUrl, type EscortFormState } from "./config";

function encodeBase64Url(obj: Record<string, unknown>): string {
  const bytes = new TextEncoder().encode(JSON.stringify(obj));
  let binary = "";
  for (const byte of bytes) {
    binary += String.fromCharCode(byte);
  }
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

interface EscortPreviewPanelProps {
  form: EscortFormState;
  profileId?: number | null;
  publicId?: string | null;
  isLive: boolean;
  isTestProfile: boolean;
  testNotice?: string | null;
  authToken?: string | null;
  rating?: number | null;
  reviewCount?: number;
  photoUrls?: string[];
  onCopyCredentials: () => void;
}

export function EscortPreviewPanel({
  form,
  profileId,
  publicId,
  isLive,
  isTestProfile,
  testNotice,
  authToken,
  rating,
  reviewCount,
  photoUrls = [],
  onCopyCredentials,
}: EscortPreviewPanelProps) {
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const publicSlug = publicId || profileId;
  const profilePath = publicSlug ? `/profiles/${publicSlug}` : "/profiles/preview";
  const routes = useMemo(
    () => [
      { key: "profile", path: profilePath, label: "Profile" },
      { key: "browse", path: "/profiles", label: "Browse" },
      { key: "home", path: "/", label: "Home" },
      ...(profileId ? [{ key: "dashboard", path: "/dashboard", label: "Dashboard" }] : []),
    ],
    [profileId, profilePath],
  );

  const [routeKey, setRouteKey] = useState<string>("profile");
  const [viewport, setViewport] = useState<"desktop" | "mobile">("desktop");
  const [reloadNonce, setReloadNonce] = useState(0);
  const [isLoaded, setIsLoaded] = useState(false);

  const baseUrl = useEscortAppBaseUrl();
  const activeRoute = routes.find((r) => r.key === routeKey)?.path ?? profilePath;

  const encodedPayload = useMemo(() => {
    const parsedAge = Number.parseInt(form.age || "", 10);
    const parsedRate = Number.parseInt(form.hourly_rate || "", 10);
    return encodeBase64Url({
      profileId: profileId ?? null,
      publicId: publicId ?? null,
      display_name: form.display_name.trim() || "Elena",
      age: Number.isFinite(parsedAge) ? parsedAge : 24,
      city: form.city.trim() || "New York, NY",
      bio: form.bio.trim(),
      height: form.height.trim(),
      body_type: form.body_type.trim(),
      hair: form.hair.trim(),
      eyes: form.eyes.trim(),
      languages: parseCommaList(form.languages),
      hourly_rate: Number.isFinite(parsedRate) ? parsedRate : 500,
      services: form.services,
      available_days: form.available_days,
      availability: form.availability,
      availability_note: form.availability_note.trim(),
      is_available_now: form.is_available_now,
      is_verified: form.is_verified,
      is_live: isLive,
      is_test_profile: isTestProfile,
      test_notice: testNotice ?? null,
      rating: rating ?? null,
      review_count: reviewCount ?? 0,
      photos: photoUrls,
    });
  }, [form, profileId, publicId, isLive, isTestProfile, testNotice, rating, reviewCount, photoUrls]);

  const [initialPayload, setInitialPayload] = useState(encodedPayload);

  const iframeSrc = useMemo(() => {
    const params = new URLSearchParams();
    params.set("preview", initialPayload);
    if (profileId && authToken) {
      params.set("previewToken", authToken);
    }
    if (reloadNonce > 0) {
      params.set("_r", String(reloadNonce));
    }
    return `${baseUrl}${activeRoute}?${params.toString()}`;
  }, [baseUrl, activeRoute, initialPayload, profileId, authToken, reloadNonce]);

  useEffect(() => {
    if (!isLoaded || !iframeRef.current?.contentWindow) return;
    try {
      iframeRef.current.contentWindow.postMessage(
        {
          type: "ESCORT_PREVIEW_UPDATE",
          payload: encodedPayload,
          token: profileId && authToken ? authToken : null,
        },
        new URL(baseUrl).origin,
      );
    } catch {
      // Ignore cross-origin timing glitches during navigation
    }
  }, [encodedPayload, profileId, authToken, baseUrl, isLoaded]);

  const handleRouteChange = (nextKey: string) => {
    setInitialPayload(encodedPayload);
    setIsLoaded(false);
    setRouteKey(nextKey);
  };

  const handleReload = () => {
    setInitialPayload(encodedPayload);
    setIsLoaded(false);
    setReloadNonce((n) => n + 1);
  };

  const loginUrl = `${baseUrl}/?auth=login`;
  const publicProfileUrl = publicSlug ? `${baseUrl}/profiles/${publicSlug}` : null;
  const loggedInUrl =
    profileId && authToken
      ? `${baseUrl}/dashboard?token=${encodeURIComponent(authToken)}`
      : null;

  return (
    <div className="stz-hosted-preview-frame w-full p-2 sm:p-4 bg-white/10 border border-white/20 rounded-xl space-y-3">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 px-1">
        <div className="flex flex-wrap items-center gap-1.5">
          {routes.map((item) => (
            <button
              key={item.key}
              type="button"
              onClick={() => handleRouteChange(item.key)}
              className={`px-3 py-1.5 rounded-full text-xs font-medium transition-colors cursor-pointer ${
                routeKey === item.key
                  ? "bg-primary text-black font-semibold"
                  : "bg-white/5 text-white/70 hover:bg-white/15 hover:text-white border border-white/10"
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <div className="inline-flex items-center rounded-full border border-white/15 bg-white/5 p-0.5">
            <button
              type="button"
              onClick={() => setViewport("desktop")}
              aria-label="Desktop preview"
              title="Desktop view"
              className={`p-1.5 rounded-full transition-colors cursor-pointer ${
                viewport === "desktop"
                  ? "bg-white/15 text-white"
                  : "text-white/50 hover:text-white"
              }`}
            >
              <Monitor className="size-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setViewport("mobile")}
              aria-label="Mobile preview"
              title="Mobile view"
              className={`p-1.5 rounded-full transition-colors cursor-pointer ${
                viewport === "mobile"
                  ? "bg-white/15 text-white"
                  : "text-white/50 hover:text-white"
              }`}
            >
              <Smartphone className="size-3.5" />
            </button>
          </div>

          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={handleReload}
            className="h-8 px-2.5 text-xs bg-white/5 border-white/15 text-white/80 hover:bg-white/15 hover:text-white"
            title="Reload live preview"
          >
            <RefreshCw className="size-3.5 mr-1.5" />
            Refresh
          </Button>

          {profileId && (
            <>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={onCopyCredentials}
                className="h-8 px-2.5 text-xs bg-white/5 border-white/15 text-white/80 hover:bg-white/15 hover:text-white"
                title="Copy sign-in email & password"
              >
                <Copy className="size-3.5 mr-1.5" />
                Copy Login
              </Button>

              <EscortLaunchMenu
                homeUrl={baseUrl}
                loginUrl={loginUrl}
                profileUrl={publicProfileUrl}
                loggedInUrl={loggedInUrl}
                size="sm"
              />
            </>
          )}
        </div>
      </div>

      {/* Real EliteCompanions Iframe */}
      <div className="flex justify-center">
        <div
          className={`relative overflow-hidden rounded-xl border border-white/15 bg-white shadow-2xl transition-all duration-300 ${
            viewport === "mobile" ? "w-[390px] max-w-full" : "w-full"
          }`}
          style={{ height: viewport === "mobile" ? "760px" : "740px" }}
        >
          {!isLoaded && (
            <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-3 bg-[#0c111a]/90 text-white/70">
              <Loader2 className="size-6 animate-spin text-primary" />
              <span className="text-xs font-medium">Loading live EliteCompanions preview...</span>
            </div>
          )}

          <iframe
            ref={iframeRef}
            key={`${routeKey}-${reloadNonce}`}
            src={iframeSrc}
            title="EliteCompanions Live Preview"
            onLoad={() => setIsLoaded(true)}
            className="w-full h-full border-0 bg-white"
            allow="clipboard-write"
          />
        </div>
      </div>
    </div>
  );
}
