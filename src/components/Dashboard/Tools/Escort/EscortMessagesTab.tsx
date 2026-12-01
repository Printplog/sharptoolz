import { useEffect, useMemo, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import Pusher from "pusher-js";
import { Check, CheckCheck, Loader2, MessageCircle, Send } from "lucide-react";
import { toast } from "sonner";
import {
  authorizeEscortRealtime,
  getEscortConversations,
  getEscortMessages,
  getEscortRealtimeConfig,
  markEscortConversationRead,
  sendEscortReply,
  sendEscortTyping,
  type EscortChatMessage,
  type EscortConversation,
} from "@/api/escortEndpoints";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

interface EscortMessagesTabProps {
  profileId?: number | null;
  adminMode?: boolean;
}

interface TypingEventPayload {
  conversation_id: number;
  profile_id: number;
  sender_member_id: number;
  sender_name: string;
  is_typing: boolean;
}

export function EscortMessagesTab({ profileId = null, adminMode = false }: EscortMessagesTabProps) {
  const hasProfile = Boolean(profileId && profileId > 0);
  const activeProfileId = hasProfile ? Number(profileId) : 0;
  const queryClient = useQueryClient();
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [replyText, setReplyText] = useState("");
  const [typingName, setTypingName] = useState<string | null>(null);
  const [olderMessages, setOlderMessages] = useState<EscortChatMessage[]>([]);
  const [olderHasMore, setOlderHasMore] = useState<boolean | null>(null);
  const [loadingOlder, setLoadingOlder] = useState(false);

  const endRef = useRef<HTMLDivElement>(null);
  const typingTimerRef = useRef<number | null>(null);
  const lastTypingPingRef = useRef(0);
  const typingStopTimerRef = useRef<number | null>(null);
  const skipAutoScrollRef = useRef(false);

  const { data: rtConfig } = useQuery({
    queryKey: ["escort-realtime-config"],
    queryFn: getEscortRealtimeConfig,
    enabled: hasProfile,
    staleTime: 5 * 60 * 1000,
  });

  const realtimeEnabled = Boolean(hasProfile && rtConfig?.enabled && rtConfig.key && rtConfig.cluster);

  const { data: conversations = [], isLoading: listLoading } = useQuery({
    queryKey: ["escort-conversations", activeProfileId, adminMode],
    queryFn: () => getEscortConversations(activeProfileId, adminMode),
    enabled: hasProfile,
    refetchInterval: realtimeEnabled ? 45000 : 6000,
  });

  const activeConv: EscortConversation | undefined =
    conversations.find((c) => c.id === selectedId) ?? conversations[0];
  const activeConvId = activeConv?.id ?? null;

  const { data: messagesData, isLoading: msgsLoading } = useQuery({
    queryKey: ["escort-messages", activeProfileId, activeConvId, adminMode],
    queryFn: () => getEscortMessages(activeProfileId, activeConvId!, adminMode),
    enabled: hasProfile && Boolean(activeConvId),
    refetchInterval: realtimeEnabled ? 45000 : 4000,
  });

  const messages = useMemo(() => {
    const latest = messagesData?.results ?? [];
    if (olderMessages.length === 0) return latest;
    const seen = new Set(olderMessages.map((m) => m.id));
    return [...olderMessages, ...latest.filter((m) => !seen.has(m.id))];
  }, [olderMessages, messagesData?.results]);
  const hasMore = olderHasMore ?? Boolean(messagesData?.has_more);

  useEffect(() => {
    setOlderMessages([]);
    setOlderHasMore(null);
    setTypingName(null);
    lastTypingPingRef.current = 0;
    if (typingStopTimerRef.current) {
      window.clearTimeout(typingStopTimerRef.current);
      typingStopTimerRef.current = null;
    }
  }, [activeConvId]);

  useEffect(() => {
    if (!hasProfile || !realtimeEnabled || !rtConfig) return;

    const pusher = new Pusher(rtConfig.key, {
      cluster: rtConfig.cluster,
      forceTLS: true,
      channelAuthorization: {
        customHandler: async (params, callback) => {
          try {
            const auth = await authorizeEscortRealtime(params.socketId, params.channelName);
            callback(null, auth);
          } catch (err) {
            callback(err instanceof Error ? err : new Error("Realtime authorization failed."), null);
          }
        },
      },
    });

    const ownerChannelName = rtConfig.owner_channel;
    const ownerSub = ownerChannelName ? pusher.subscribe(ownerChannelName) : null;
    const convChannelName = activeConvId ? `private-escort-conv-${activeConvId}` : null;
    const convSub = convChannelName ? pusher.subscribe(convChannelName) : null;

    const refreshInbox = (payload?: { profile_id?: number; conversation_id?: number }) => {
      if (payload?.profile_id && payload.profile_id !== activeProfileId) return;
      void queryClient.invalidateQueries({ queryKey: ["escort-conversations", activeProfileId, adminMode] });
      void queryClient.invalidateQueries({ queryKey: ["escort-profiles"] });
      void queryClient.invalidateQueries({ queryKey: ["escort-profile", String(activeProfileId)] });
      if (payload?.conversation_id) {
        void queryClient.invalidateQueries({
          queryKey: ["escort-messages", activeProfileId, payload.conversation_id, adminMode],
        });
      }
    };

    const handleConvMessage = (payload?: { sender_member_id?: number }) => {
      if (payload?.sender_member_id && activeConv && payload.sender_member_id === activeConv.other.member_id) {
        setTypingName(null);
      }
      if (activeConvId) {
        void queryClient.invalidateQueries({
          queryKey: ["escort-messages", activeProfileId, activeConvId, adminMode],
        });
      }
      void queryClient.invalidateQueries({ queryKey: ["escort-conversations", activeProfileId, adminMode] });
      void queryClient.invalidateQueries({ queryKey: ["escort-profiles"] });
    };

    const handleConvRead = () => {
      if (activeConvId) {
        void queryClient.invalidateQueries({
          queryKey: ["escort-messages", activeProfileId, activeConvId, adminMode],
        });
      }
    };

    const handleTyping = (payload?: TypingEventPayload) => {
      if (!payload || payload.conversation_id !== activeConvId) return;
      if (activeConv && payload.sender_member_id !== activeConv.other.member_id) return;

      if (typingTimerRef.current) {
        window.clearTimeout(typingTimerRef.current);
        typingTimerRef.current = null;
      }
      if (!payload.is_typing) {
        setTypingName(null);
        return;
      }
      setTypingName(payload.sender_name || activeConv?.other.name || "Visitor");
      typingTimerRef.current = window.setTimeout(() => {
        setTypingName(null);
        typingTimerRef.current = null;
      }, 3600);
    };

    ownerSub?.bind("escort.message", refreshInbox);
    ownerSub?.bind("escort.read", refreshInbox);
    convSub?.bind("escort.message", handleConvMessage);
    convSub?.bind("escort.read", handleConvRead);
    convSub?.bind("escort.typing", handleTyping);

    return () => {
      if (typingTimerRef.current) {
        window.clearTimeout(typingTimerRef.current);
        typingTimerRef.current = null;
      }
      ownerSub?.unbind_all();
      convSub?.unbind_all();
      if (ownerChannelName) pusher.unsubscribe(ownerChannelName);
      if (convChannelName) pusher.unsubscribe(convChannelName);
      pusher.disconnect();
    };
  }, [hasProfile, realtimeEnabled, rtConfig, activeProfileId, adminMode, activeConvId, activeConv, queryClient]);

  useEffect(() => {
    if (hasProfile && activeConvId && activeConv && activeConv.unread_count > 0) {
      void markEscortConversationRead(activeProfileId, activeConvId, adminMode).then(() => {
        void queryClient.invalidateQueries({ queryKey: ["escort-conversations", activeProfileId, adminMode] });
        void queryClient.invalidateQueries({ queryKey: ["escort-profiles"] });
      });
    }
  }, [hasProfile, activeConvId, activeConv, activeProfileId, adminMode, queryClient]);

  useEffect(() => {
    if (skipAutoScrollRef.current) {
      skipAutoScrollRef.current = false;
      return;
    }
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length, typingName]);

  const notifyTyping = (isTyping: boolean) => {
    if (!hasProfile || !realtimeEnabled || !activeConvId) return;
    if (isTyping) {
      const now = Date.now();
      if (now - lastTypingPingRef.current > 2000) {
        lastTypingPingRef.current = now;
        void sendEscortTyping(activeProfileId, activeConvId, true, adminMode).catch(() => undefined);
      }
      if (typingStopTimerRef.current) {
        window.clearTimeout(typingStopTimerRef.current);
      }
      typingStopTimerRef.current = window.setTimeout(() => {
        typingStopTimerRef.current = null;
        void sendEscortTyping(activeProfileId, activeConvId, false, adminMode).catch(() => undefined);
      }, 2800);
    } else {
      if (typingStopTimerRef.current) {
        window.clearTimeout(typingStopTimerRef.current);
        typingStopTimerRef.current = null;
      }
      if (lastTypingPingRef.current > 0) {
        lastTypingPingRef.current = 0;
        void sendEscortTyping(activeProfileId, activeConvId, false, adminMode).catch(() => undefined);
      }
    }
  };

  const sendMutation = useMutation({
    mutationFn: (text: string) => sendEscortReply(activeProfileId, activeConvId!, text, adminMode),
    onSuccess: () => {
      setReplyText("");
      void queryClient.invalidateQueries({ queryKey: ["escort-messages", activeProfileId, activeConvId, adminMode] });
      void queryClient.invalidateQueries({ queryKey: ["escort-conversations", activeProfileId, adminMode] });
      void queryClient.invalidateQueries({ queryKey: ["escort-profiles"] });
    },
    onError: () => toast.error("Failed to send message."),
  });

  const handleSend = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = replyText.trim();
    if (!hasProfile || !clean || !activeConvId || sendMutation.isPending) return;
    notifyTyping(false);
    sendMutation.mutate(clean);
  };

  const handleLoadOlder = async () => {
    const oldest = messages.find((m) => m.id > 0);
    if (!hasProfile || !oldest || !activeConvId || loadingOlder || !hasMore) return;
    setLoadingOlder(true);
    try {
      const older = await getEscortMessages(activeProfileId, activeConvId, adminMode, oldest.id);
      skipAutoScrollRef.current = true;
      setOlderMessages((prev) => {
        const seen = new Set(prev.map((m) => m.id));
        return [...older.results.filter((m) => !seen.has(m.id)), ...prev];
      });
      setOlderHasMore(older.has_more);
    } catch {
      toast.error("Failed to load earlier messages.");
    } finally {
      setLoadingOlder(false);
    }
  };

  if (!hasProfile) {
    return (
      <div className="rounded-lg border border-white/10 bg-white/5 p-12 text-center space-y-2">
        <MessageCircle className="size-8 text-primary mx-auto" />
        <h3 className="text-base font-semibold text-white">Create your profile to start chatting</h3>
        <p className="text-xs text-white/55 max-w-md mx-auto">
          Once you create your profile (Test Mode or Live), all visitor messages and real-time replies stay right here inside SharpToolz.
        </p>
      </div>
    );
  }

  if (listLoading) {
    return (
      <div className="rounded-lg border border-white/10 bg-white/5 p-12 flex items-center justify-center">
        <Loader2 className="size-6 animate-spin text-primary" />
      </div>
    );
  }

  if (conversations.length === 0) {
    return (
      <div className="rounded-lg border border-white/10 bg-white/5 p-12 text-center space-y-2">
        <MessageCircle className="size-8 text-primary mx-auto" />
        <h3 className="text-base font-semibold text-white">No visitor messages yet</h3>
        <p className="text-xs text-white/50 max-w-md mx-auto">
          When visitors message your profile on EliteCompanions, their conversations appear here in real time so you can reply right from SharpToolz — in both Test Mode and Live Mode.
        </p>
      </div>
    );
  }

  const lastMine = [...messages].reverse().find((m) => m.from_me);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-[280px_minmax(0,1fr)] gap-4 rounded-lg border border-white/10 bg-white/5 overflow-hidden min-h-[520px]">
      {/* Conversations List */}
      <div className="border-b lg:border-b-0 lg:border-r border-white/10 divide-y divide-white/5 overflow-y-auto max-h-[560px]">
        {conversations.map((conv) => {
          const isSelected = conv.id === activeConvId;
          return (
            <button
              key={conv.id}
              type="button"
              onClick={() => setSelectedId(conv.id)}
              className={cn(
                "w-full text-left p-4 transition-colors cursor-pointer flex items-start justify-between gap-3",
                isSelected ? "bg-primary/15" : "hover:bg-white/[0.04]",
              )}
            >
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="font-semibold text-sm text-white truncate">
                    {conv.other.name}
                  </span>
                  {conv.other.online && (
                    <span className="size-2 rounded-full bg-emerald-400 shrink-0" />
                  )}
                </div>
                <p className="text-xs text-white/50 truncate mt-1">
                  {conv.last_message?.from_me ? "You: " : ""}
                  {conv.last_message?.text || "Started a conversation"}
                </p>
              </div>
              {conv.unread_count > 0 && (
                <span className="shrink-0 rounded-full bg-primary px-2 py-0.5 text-[10px] font-bold text-black">
                  {conv.unread_count}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Active Thread */}
      <div className="flex flex-col h-[560px]">
        <div className="px-5 py-3.5 border-b border-white/10 flex items-center justify-between">
          <div>
            <div className="text-sm font-semibold text-white">{activeConv?.other.name}</div>
            <div
              className={cn(
                "text-[11px]",
                typingName ? "text-primary font-medium" : "text-white/45",
              )}
            >
              {typingName
                ? "typing..."
                : activeConv?.other.online
                  ? "Online now"
                  : activeConv?.other.last_seen_text || "Member"}
            </div>
          </div>
          {realtimeEnabled && (
            <span className="inline-flex items-center gap-1.5 text-[10px] font-medium text-emerald-400/90">
              <span className="size-1.5 rounded-full bg-emerald-400 animate-pulse" />
              Live
            </span>
          )}
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-3">
          {!msgsLoading && hasMore && (
            <div className="flex justify-center">
              <button
                type="button"
                onClick={handleLoadOlder}
                disabled={loadingOlder}
                className="rounded-full border border-white/15 bg-white/5 px-3.5 py-1 text-[11px] font-medium text-white/70 hover:bg-white/10 hover:text-white disabled:opacity-50 cursor-pointer"
              >
                {loadingOlder ? "Loading earlier messages..." : "Load earlier messages"}
              </button>
            </div>
          )}

          {msgsLoading ? (
            <div className="h-full flex items-center justify-center">
              <Loader2 className="size-5 animate-spin text-primary" />
            </div>
          ) : (
            messages.map((msg) => (
              <div
                key={msg.id}
                className={cn("flex", msg.from_me ? "justify-end" : "justify-start")}
              >
                <div
                  className={cn(
                    "max-w-[78%] rounded-2xl px-4 py-2.5 text-sm leading-relaxed",
                    msg.from_me
                      ? "bg-primary text-black"
                      : "bg-white/10 text-white/90 border border-white/10",
                  )}
                >
                  <p className="whitespace-pre-wrap break-words">{msg.text}</p>
                  <div
                    className={cn(
                      "text-[10px] mt-1 flex items-center gap-1",
                      msg.from_me ? "text-black/70 justify-end" : "text-white/40",
                    )}
                  >
                    <span>
                      {new Date(msg.created_at).toLocaleTimeString([], {
                        hour: "numeric",
                        minute: "2-digit",
                      })}
                    </span>
                    {msg.from_me &&
                      msg.id === lastMine?.id &&
                      (msg.read_at ? (
                        <CheckCheck className="size-3.5 text-black" aria-label="Seen" />
                      ) : (
                        <Check className="size-3.5 text-black/60" aria-label="Sent" />
                      ))}
                  </div>
                </div>
              </div>
            ))
          )}

          {typingName && (
            <div className="flex items-center gap-2">
              <div className="inline-flex items-center gap-1 rounded-2xl border border-white/10 bg-white/10 px-3.5 py-2.5">
                <span className="size-1.5 rounded-full bg-white/60 animate-bounce [animation-delay:-0.2s]" />
                <span className="size-1.5 rounded-full bg-white/60 animate-bounce [animation-delay:-0.1s]" />
                <span className="size-1.5 rounded-full bg-white/60 animate-bounce" />
              </div>
              <span className="text-[11px] text-white/45">{typingName} is typing...</span>
            </div>
          )}

          <div ref={endRef} />
        </div>

        <form onSubmit={handleSend} className="p-3 border-t border-white/10 flex items-center gap-2">
          <Input
            value={replyText}
            onChange={(e) => {
              const next = e.target.value;
              setReplyText(next);
              notifyTyping(Boolean(next.trim()));
            }}
            onBlur={() => notifyTyping(false)}
            placeholder={`Reply to ${activeConv?.other.name || "visitor"}...`}
            className="bg-white/10 border-white/20 text-white placeholder:text-gray-400 outline-0"
          />
          <Button
            type="submit"
            disabled={!replyText.trim() || sendMutation.isPending}
            className="bg-primary text-black hover:bg-primary/90"
          >
            {sendMutation.isPending ? (
              <Loader2 className="size-4 animate-spin" />
            ) : (
              <Send className="size-4" />
            )}
          </Button>
        </form>
      </div>
    </div>
  );
}
