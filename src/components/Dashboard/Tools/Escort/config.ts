import { useQuery } from "@tanstack/react-query";
import { getSiteSettings } from "@/api/apiEndpoints";
import { resolveApiBaseUrl } from "@/api/resolveApiBaseUrl";
import type { SiteSettings } from "@/types";

const DEFAULT_PRODUCTION_ESCORT_URL = "https://escort.sharptoolz.com";

function getFallbackEscortUrl(): string {
  const configured = (import.meta.env.VITE_ESCORT_APP_URL || "").trim().replace(/\/+$/, "");
  if (configured) return configured;
  if (typeof window !== "undefined") {
    const host = window.location.hostname;
    if (host && host !== "localhost" && host !== "127.0.0.1") {
      return DEFAULT_PRODUCTION_ESCORT_URL;
    }
  }
  return "http://localhost:5180";
}

export function normalizeEscortBaseUrl(raw?: string | null): string {
  return (raw || "").trim().replace(/\/+$/, "");
}

export function getEscortAppBaseUrl(overrideUrl?: string | null): string {
  const preferred = normalizeEscortBaseUrl(overrideUrl) || getFallbackEscortUrl();
  return resolveApiBaseUrl(
    preferred,
    typeof window !== "undefined" ? window.location.href : undefined,
  ).replace(/\/+$/, "");
}

export function useEscortAppBaseUrl(overrideUrl?: string | null): string {
  const { data: siteSettings } = useQuery<SiteSettings>({
    queryKey: ["siteSettings"],
    queryFn: getSiteSettings,
    staleTime: 60 * 1000,
  });
  return getEscortAppBaseUrl(overrideUrl || siteSettings?.escort_site_url);
}

export const SERVICE_OPTIONS = [
  "Dinner Dates",
  "Romantic Evenings",
  "Weekend Getaways",
  "Concerts & Shows",
  "Coffee & Brunch",
  "Museum Tours",
  "Event Plus-One",
  "Art & Culture",
  "Nightlife",
  "Wine Evenings",
];

export const DAY_OPTIONS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

export const AVAILABILITY_OPTIONS = [
  { value: "available_now", label: "Available Now" },
  { value: "evenings", label: "Evenings Only" },
  { value: "weekends", label: "Weekends Only" },
  { value: "by_appointment", label: "By Appointment" },
  { value: "not_available", label: "Not Available" },
] as const;

export const TAG_OPTIONS = [
  { value: "featured", label: "Featured" },
  { value: "best_selling", label: "Best Selling" },
  { value: "super_sexy", label: "Super Sexy" },
  { value: "recommended", label: "Recommended" },
] as const;

export interface EscortFormState {
  display_name: string;
  email: string;
  password: string;
  age: string;
  city: string;
  bio: string;
  height: string;
  body_type: string;
  hair: string;
  eyes: string;
  languages: string;
  hourly_rate: string;
  services: string[];
  available_days: string[];
  availability: "available_now" | "evenings" | "weekends" | "by_appointment" | "not_available";
  availability_note: string;
  is_available_now: boolean;
  is_verified: boolean;
  show_in_search: boolean;
  show_online: boolean;
  is_active: boolean;
  tags: string[];
  profile_views: string;
}

export const DEFAULT_ESCORT_FORM: EscortFormState = {
  display_name: "Elena",
  email: "",
  password: "password123",
  age: "24",
  city: "New York, NY",
  bio: "Warm, articulate companion for fine dining, gallery openings, and relaxed weekend getaways. Always punctual and discreet.",
  height: "5'6\"",
  body_type: "Slim",
  hair: "Brunette",
  eyes: "Brown",
  languages: "English, Spanish",
  hourly_rate: "500",
  services: ["Dinner Dates", "Romantic Evenings", "Event Plus-One"],
  available_days: ["Thu", "Fri", "Sat", "Sun"],
  availability: "by_appointment",
  availability_note: "Flexible for evening dinners with a few hours notice.",
  is_available_now: true,
  is_verified: true,
  show_in_search: true,
  show_online: true,
  is_active: true,
  tags: ["featured"],
  profile_views: "0",
};

export function generateRandomPassword(length = 12): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$";
  const bytes = new Uint32Array(length);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => chars[b % chars.length]).join("");
}

export function parseCommaList(raw: string, maxItems = 10): string[] {
  return raw
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, maxItems);
}
