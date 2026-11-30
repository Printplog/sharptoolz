import { useEffect } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useDialogStore } from "@/store/dialogStore";
import { useMutation, useQuery } from "@tanstack/react-query";
import { isTwoFactorChallenge, type LoginPayload, type RegisterPayload } from "@/types";
import { login, register, getSiteSettings, loginWithGoogle } from "@/api/apiEndpoints";
import { toast } from "sonner";
import errorMessage from "@/lib/utils/errorMessage";
import {
  establishAuthenticatedSession,
  SESSION_EXPIRED_TOAST_ID,
} from "@/lib/authSession";
import { User, Mail, Lock, Ticket } from "lucide-react";
import type { AxiosError } from "axios";
import { PremiumButton } from "@/components/ui/PremiumButton";
import { sourceTracker } from "@/lib/utils/sourceTracker";
import { trackSignUp } from "@/lib/utils/googleAnalytics";

const registerSchema = z
  .object({
    username: z
      .string()
      .min(3, "Username is required")
      .regex(/^\S+$/, "Username cannot contain spaces"),
    email: z.string().email("Invalid email"),
    password: z.string().min(6, "Password must be at least 6 characters"),
    confirmPassword: z.string().min(6, "Confirm your password"),
    referred_by: z.string().optional(),
    promo_code: z
      .string()
      .max(40, "Promo code is too long")
      .regex(/^[A-Za-z0-9_-]*$/, "Promo codes only use letters, numbers, - and _")
      .optional(),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: "Passwords do not match",
    path: ["confirmPassword"],
  });

type RegisterSchema = z.infer<typeof registerSchema>;

const fields: {
  name: keyof RegisterSchema;
  label: string;
  type?: string;
  placeholder: string;
  icon: typeof User;
}[] = [
  { name: "username", label: "Username", placeholder: "your_username", icon: User },
  { name: "email", label: "Email", type: "email", placeholder: "you@example.com", icon: Mail },
  { name: "password", label: "Password", type: "password", placeholder: "••••••••", icon: Lock },
  { name: "confirmPassword", label: "Confirm Password", type: "password", placeholder: "••••••••", icon: Lock },
  { name: "referred_by", label: "Referral Code (Optional)", placeholder: "Referrer's username", icon: User },
  { name: "promo_code", label: "Promo Code (Optional)", placeholder: "e.g. WELCOME5", icon: Ticket },
];

interface Props {
  dialog?: boolean;
}

export default function Register({ dialog = false }: Props) {
  const navigate = useNavigate();
  const { closeDialog } = useDialogStore();
  const [searchParams] = useSearchParams();
  const refFromUrl = searchParams.get("ref");
  const promoFromUrl = (searchParams.get("promo") || "").toUpperCase();

  const { data: settings } = useQuery({
    queryKey: ["siteSettings"],
    queryFn: getSiteSettings,
  });
  const referralsOn = settings?.enable_referrals !== false;

  const form = useForm<RegisterSchema>({
    resolver: zodResolver(registerSchema),
    defaultValues: {
      username: "",
      email: "",
      password: "",
      confirmPassword: "",
      referred_by: refFromUrl || "",
      promo_code: promoFromUrl,
    },
  });

  // Update field if URL param changes
  useEffect(() => {
    if (refFromUrl && !form.getValues("referred_by")) {
      form.setValue("referred_by", refFromUrl);
    }
  }, [refFromUrl, form]);

  const { mutate: loginMutate, isPending: loginPending } = useMutation({
    mutationFn: (data: LoginPayload) => login(data),
    onSuccess: (user) => {
      if (isTwoFactorChallenge(user)) {
        toast.error("Admin verification must be completed from the sign-in page.");
        navigate("/auth/login");
        return;
      }
      establishAuthenticatedSession(user);
      toast.dismiss(SESSION_EXPIRED_TOAST_ID);
      toast.success("You are logged in now....");
      navigate(-1);
    },
    onError: (error: Error) => {
      toast.error(errorMessage(error));
    },
  });

  const { mutate: googleMutate, isPending: googlePending } = useMutation({
    mutationFn: (access_token: string) => loginWithGoogle(access_token),
    onSuccess: (user) => {
      if (isTwoFactorChallenge(user)) {
        toast.error("Admin verification must be completed from the sign-in page.");
        navigate("/auth/login");
        return;
      }
      establishAuthenticatedSession(user);
      toast.dismiss(SESSION_EXPIRED_TOAST_ID);
      toast.success("Signed in with Google");
      if (dialog) {
        closeDialog("register");
        return;
      }
      navigate("/dashboard");
    },
    onError: (error: Error) => toast.error(errorMessage(error)),
  });

  const handleGoogleLogin = () => {
    const clientId = import.meta.env.VITE_GOOGLE_CLIENT_ID;
    const redirectUri = `${window.location.origin}/auth/google-callback`;
    const url =
      `https://accounts.google.com/o/oauth2/v2/auth` +
      `?client_id=${encodeURIComponent(clientId)}` +
      `&redirect_uri=${encodeURIComponent(redirectUri)}` +
      `&response_type=token` +
      `&scope=${encodeURIComponent("openid email profile")}` +
      `&prompt=select_account`;

    const popup = window.open(url, "google-auth", "width=500,height=600,scrollbars=yes,resizable=yes");
    if (!popup) {
      toast.error("Popup blocked — please allow popups for this site.");
      return;
    }

    const channel = new BroadcastChannel("google_auth");

    const pollTimer = setInterval(() => {
      if (popup.closed) {
        clearInterval(pollTimer);
        channel.close();
      }
    }, 500);

    channel.onmessage = (event) => {
      clearInterval(pollTimer);
      channel.close();
      if (event.data?.type !== "GOOGLE_AUTH") return;
      if (event.data.error || !event.data.access_token) {
        toast.error("Google sign-in failed. Please try again.");
        return;
      }
      googleMutate(event.data.access_token);
    };
  };

  const { mutate, isPending } = useMutation({
    mutationFn: (data: RegisterPayload) => register(data),
    onSuccess: () => {
      trackSignUp(sourceTracker.getAttribution());
      toast.success("Account created successfully");
      if (dialog) {
        loginMutate({
          username: form.getValues("username"),
          password: form.getValues("password"),
        });
      } else {
        navigate("/auth/login");
      }
    },
    onError: (error: Error) => {
      const promoError = (error as AxiosError<{ promo_code?: string[] }>).response?.data?.promo_code?.[0];
      if (promoError) {
        form.setError("promo_code", { message: promoError });
        toast.error(promoError);
        return;
      }
      toast.error(errorMessage(error));
    },
  });

  const onSubmit = async (values: RegisterSchema) => {
    const attribution = sourceTracker.getAttribution();
    const { referred_by, promo_code, ...rest } = values;
    mutate({
      ...rest,
      referred_by: referralsOn ? referred_by || undefined : undefined,
      promo_code: promo_code?.trim().toUpperCase() || undefined,
      source: attribution?.source,
      medium: attribution?.medium,
      campaign: attribution?.campaign || undefined,
      term: attribution?.term || undefined,
      content: attribution?.content || undefined,
      source_platform: attribution?.source_platform || undefined,
      gclid: attribution?.gclid || undefined,
      fbclid: attribution?.fbclid || undefined,
    });
  };

  const activeFields = fields.filter(f => {
    if (f.name === "referred_by") return referralsOn;
    return true;
  });

  return (
    <div className="space-y-8">
      <div className="space-y-1">
        <h2 className="text-3xl font-semibold tracking-tighter italic">
          Join <span className="text-[#cee88c]">SharpToolz</span>
        </h2>
      </div>

      <Form {...form}>
        <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-5">
          {activeFields.map((f) => (
            <FormField
              key={f.name}
              control={form.control}
              name={f.name}
              render={({ field: inputField }) => (
                <FormItem>
                  <FormLabel className="text-[11px] text-white/40 font-semibold">
                    {f.label}
                  </FormLabel>
                  <div className="relative">
                    <f.icon className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-white/20 pointer-events-none" />
                    <FormControl>
                      <Input
                        type={f.type || "text"}
                        placeholder={f.placeholder}
                        {...inputField}
                        onChange={(e) => {
                          if (f.name === "username") {
                            const value = e.target.value.replace(/\s+/g, "");
                            inputField.onChange(value);
                          } else if (f.name === "promo_code") {
                            inputField.onChange(e.target.value.replace(/\s+/g, "").toUpperCase());
                          } else {
                            inputField.onChange(e);
                          }
                        }}
                        className="border-white/5 bg-white/[0.02] pl-11 h-12 rounded-full placeholder:text-white/10 focus-visible:border-[#cee88c]/30 focus-visible:ring-[#cee88c]/5 transition-all"
                      />
                    </FormControl>
                  </div>
                  <FormMessage />
                </FormItem>
              )}
            />
          ))}

          <div className="flex gap-3 mt-2">
            <Button
              type="submit"
              className="flex-1 h-12 bg-[#cee88c] text-black font-bold text-sm rounded-full hover:bg-[#cee88c]/90 border border-white/20 transition-all active:scale-[0.98]"
              disabled={isPending || loginPending}
            >
              {isPending ? "Creating account..." : loginPending ? "Signing in..." : "Create account"}
            </Button>
            
            <Button
              type="button"
              variant="outline"
              onClick={handleGoogleLogin}
              disabled={googlePending}
              className="w-12 h-12 rounded-full border border-white/20 bg-white/5 p-0 flex items-center justify-center hover:bg-white/10 transition-all shrink-0"
              title="Register with Google"
            >
              {googlePending ? (
                <svg className="w-4 h-4 animate-spin text-white/60" viewBox="0 0 24 24" fill="none">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"/>
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z"/>
                </svg>
              ) : (
                <svg className="w-5 h-5" viewBox="0 0 24 24">
                  <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/>
                  <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/>
                  <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"/>
                  <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"/>
                </svg>
              )}
            </Button>
          </div>

          {!dialog && (
            <div className="space-y-6">
              <div className="flex items-center gap-4 pt-4">
                <div className="h-[1px] flex-1 bg-white/5"></div>
                <span className="text-[11px] text-white/20 font-semibold">Or</span>
                <div className="h-[1px] flex-1 bg-white/5"></div>
              </div>
              <div className="text-center">
                <PremiumButton 
                  text="Already have an account? Sign In"
                  icon={User}
                  href="/auth/login"
                  variant="outline"
                  className="w-full h-12 text-xs font-bold bg-white/5 border border-white/20 hover:bg-white/10"
                  noShadow={true}
                />
              </div>
            </div>
          )}
        </form>
      </Form>
    </div>
  );
}
