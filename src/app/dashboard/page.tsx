"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  MessageSquare,
  Bot,
  Send,
  User,
  ShoppingBag,
  Search,
  CheckCircle2,
  Clock,
  Sparkles,
  Home,
  BarChart3,
  Settings,
  Phone,
  MapPin,
  Plus,
  Database,
} from "lucide-react";

type Channel = "WhatsApp" | "Messenger" | "Instagram" | "LiveChat";

interface AuthUser {
  id: string;
  email: string;
  name: string;
}

interface ConnectedChannel {
  id: string;
  channel: "Messenger" | "WhatsApp";
  external_id: string;
  display_name: string;
  created_at: string;
}

interface ChatMessage {
  id: string;
  sender: "customer" | "agent" | "ai";
  text: string;
  time: string;
}

interface OrderItem {
  id: string;
  product: string;
  amount: string;
  status: "Pending" | "Confirmed" | "Delivered";
}

interface Conversation {
  id: string;
  customerName: string;
  phone: string;
  address: string;
  channel: Channel;
  status: "Open" | "Resolved";
  aiEnabled: boolean;
  messages: ChatMessage[];
  orders: OrderItem[];
}

const CHANNEL_BADGE: Record<Channel, string> = {
  WhatsApp: "bg-emerald-100 text-emerald-700",
  Messenger: "bg-blue-100 text-blue-700",
  Instagram: "bg-pink-100 text-pink-700",
  LiveChat: "bg-indigo-100 text-indigo-700",
};

export default function DashboardPage() {
  const router = useRouter();
  const [authChecked, setAuthChecked] = useState(false);
  const [currentUser, setCurrentUser] = useState<AuthUser | null>(null);

  const [activeTab, setActiveTab] = useState<"inbox" | "analytics" | "settings">("inbox");
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [selectedId, setSelectedId] = useState<string>("");
  const [dbConnected, setDbConnected] = useState<boolean>(false);
  const [loadingDb, setLoadingDb] = useState<boolean>(true);

  const [channelFilter, setChannelFilter] = useState<"All" | Channel>("All");
  const [searchQuery, setSearchQuery] = useState("");
  const [replyText, setReplyText] = useState("");
  const [isGeneratingAi, setIsGeneratingAi] = useState(false);

  const [newProduct, setNewProduct] = useState("");
  const [newAmount, setNewAmount] = useState("");
  const [showNewChat, setShowNewChat] = useState(false);
  const [newCustName, setNewCustName] = useState("");
  const [newCustPhone, setNewCustPhone] = useState("");
  const [newCustChannel, setNewCustChannel] = useState<Channel>("WhatsApp");

  const [connectedChannels, setConnectedChannels] = useState<ConnectedChannel[]>([]);
  const [connectType, setConnectType] = useState<"Messenger" | "WhatsApp">("Messenger");
  const [connectExternalId, setConnectExternalId] = useState("");
  const [connectName, setConnectName] = useState("");
  const [connectToken, setConnectToken] = useState("");
  const [connectingChannel, setConnectingChannel] = useState(false);
  const [channelFeedback, setChannelFeedback] = useState<{
    type: "ok" | "err";
    text: string;
  } | null>(null);

  const [botPrompt, setBotPrompt] = useState(
    "You are a polite customer support assistant for an e-commerce store in Bangladesh."
  );

  const loadConversations = useCallback(
    async (silent = false) => {
      try {
        const res = await fetch("/api/db", { cache: "no-store" });
        if (res.status === 401) {
          router.replace("/login");
          return;
        }
        const data = (await res.json()) as {
          connected?: boolean;
          conversations?: Conversation[];
        };

        if (data.connected && data.conversations) {
          setDbConnected(true);
          setConversations(data.conversations);
          setSelectedId((prev) => {
            if (prev && data.conversations?.some((c) => c.id === prev)) {
              return prev;
            }
            return data.conversations?.[0]?.id || "";
          });
        }
      } catch {
        // Keep current state on transient error
      } finally {
        if (!silent) setLoadingDb(false);
      }
    },
    [router]
  );

  const loadChannels = useCallback(async () => {
    try {
      const res = await fetch("/api/channels", { cache: "no-store" });
      if (!res.ok) return;
      const data = (await res.json()) as { channels?: ConnectedChannel[] };
      if (data.channels) {
        setConnectedChannels(data.channels);
      }
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    let active = true;
    async function init() {
      try {
        const params = new URLSearchParams(window.location.search);
        const tabParam = params.get("tab");
        const connectedCount = params.get("connected_count");
        const metaError = params.get("meta_error");

        if (tabParam === "settings") {
          setActiveTab("settings");
        }
        if (connectedCount !== null) {
          const countNum = Number(connectedCount);
          setChannelFeedback({
            type: countNum > 0 ? "ok" : "err",
            text:
              countNum > 0
                ? `${countNum} Facebook Page(s) connected automatically!`
                : "No Facebook Pages found on that account.",
          });
          window.history.replaceState({}, "", "/dashboard");
        } else if (metaError) {
          setChannelFeedback({
            type: "err",
            text: `Facebook connect error: ${metaError}`,
          });
          window.history.replaceState({}, "", "/dashboard");
        }

        const authRes = await fetch("/api/auth", { cache: "no-store" });
        const authData = (await authRes.json()) as {
          authenticated?: boolean;
          user?: AuthUser | null;
        };

        if (!active) return;
        if (!authData.authenticated || !authData.user) {
          router.replace("/login");
          return;
        }

        setCurrentUser(authData.user);
        setAuthChecked(true);
        await Promise.all([loadConversations(false), loadChannels()]);
      } catch {
        if (active) router.replace("/login");
      }
    }
    void init();
    return () => {
      active = false;
    };
  }, [router, loadConversations, loadChannels]);

  useEffect(() => {
    if (!authChecked) return;
    const timer = setInterval(() => {
      void loadConversations(true);
    }, 4000);
    return () => clearInterval(timer);
  }, [authChecked, loadConversations]);

  const handleLogout = async () => {
    await fetch("/api/auth", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "logout" }),
    });
    router.push("/login");
  };

  const handleConnectChannel = async (e: React.FormEvent) => {
    e.preventDefault();
    setChannelFeedback(null);
    setConnectingChannel(true);

    try {
      const res = await fetch("/api/channels", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          channel: connectType,
          externalId: connectExternalId,
          displayName: connectName,
          accessToken: connectToken,
        }),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };

      if (!res.ok || !data.ok) {
        setChannelFeedback({
          type: "err",
          text: data.error || "Failed to connect channel",
        });
        return;
      }

      setChannelFeedback({
        type: "ok",
        text: `${connectType} connected successfully!`,
      });
      setConnectExternalId("");
      setConnectName("");
      setConnectToken("");
      await loadChannels();
    } catch {
      setChannelFeedback({
        type: "err",
        text: "Network error while connecting channel",
      });
    } finally {
      setConnectingChannel(false);
    }
  };

  const handleRemoveChannel = async (id: string) => {
    await fetch(`/api/channels?id=${encodeURIComponent(id)}`, {
      method: "DELETE",
    });
    await loadChannels();
  };

  if (!authChecked) {
    return (
      <div className="flex h-screen items-center justify-center bg-slate-100 text-sm font-medium text-slate-600">
        Checking authentication...
      </div>
    );
  }

  const selectedChat =
    conversations.find((c) => c.id === selectedId) || conversations[0];

  const filteredConversations = conversations.filter((c) => {
    const matchesChannel =
      channelFilter === "All" || c.channel === channelFilter;
    const matchesSearch = c.customerName
      .toLowerCase()
      .includes(searchQuery.toLowerCase());
    return matchesChannel && matchesSearch;
  });

  const handleSendMessage = async (
    sender: "agent" | "ai",
    textToSend?: string
  ) => {
    if (!selectedChat) return;
    const text = (textToSend ?? replyText).trim();
    if (!text) return;

    const newMsg: ChatMessage = {
      id: Date.now().toString(),
      sender,
      text,
      time: new Date().toLocaleTimeString([], {
        hour: "2-digit",
        minute: "2-digit",
      }),
    };

    setConversations((prev) =>
      prev.map((c) =>
        c.id === selectedChat.id ? { ...c, messages: [...c.messages, newMsg] } : c
      )
    );
    if (!textToSend) setReplyText("");

    if (dbConnected) {
      await fetch("/api/db", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "send_message",
          conversationId: selectedChat.id,
          sender,
          text,
        }),
      });
    }
  };

  const handleGenerateAiReply = async () => {
    if (!selectedChat) return;
    const lastCustomerMsg = [...selectedChat.messages]
      .reverse()
      .find((m) => m.sender === "customer");

    setIsGeneratingAi(true);
    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: lastCustomerMsg?.text || "Hello",
          customerName: selectedChat.customerName,
        }),
      });
      const data = (await res.json()) as { reply?: string };
      if (data.reply) {
        setReplyText(data.reply);
      }
    } finally {
      setIsGeneratingAi(false);
    }
  };

  const toggleStatus = async () => {
    if (!selectedChat) return;
    const nextStatus = selectedChat.status === "Open" ? "Resolved" : "Open";

    setConversations((prev) =>
      prev.map((c) =>
        c.id === selectedChat.id ? { ...c, status: nextStatus } : c
      )
    );

    if (dbConnected) {
      await fetch("/api/db", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          conversationId: selectedChat.id,
          status: nextStatus,
        }),
      });
    }
  };

  const handleCreateOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedChat || !newProduct.trim() || !newAmount.trim()) return;

    const orderCode = `ORD-${Math.floor(1055 + Math.random() * 900)}`;
    const amountStr = newAmount.startsWith("৳")
      ? newAmount.trim()
      : `৳${newAmount.trim()}`;
    const order: OrderItem = {
      id: orderCode,
      product: newProduct.trim(),
      amount: amountStr,
      status: "Confirmed",
    };

    setConversations((prev) =>
      prev.map((c) =>
        c.id === selectedChat.id ? { ...c, orders: [order, ...c.orders] } : c
      )
    );
    setNewProduct("");
    setNewAmount("");

    if (dbConnected) {
      await fetch("/api/db", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "create_order",
          conversationId: selectedChat.id,
          orderCode,
          product: order.product,
          amount: order.amount,
        }),
      });
    }
  };

  const handleCreateConversation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCustName.trim()) return;

    if (dbConnected) {
      const res = await fetch("/api/db", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "create_conversation",
          customerName: newCustName.trim(),
          phone: newCustPhone.trim() || "+880 1700-000000",
          channel: newCustChannel,
        }),
      });
      const data = (await res.json()) as { conversation?: Conversation };
      const created = data.conversation;
      if (created) {
        setConversations((prev) => [created, ...prev]);
        setSelectedId(created.id);
      }
    }

    setNewCustName("");
    setNewCustPhone("");
    setShowNewChat(false);
  };

  return (
    <div className="flex h-screen overflow-hidden bg-slate-100 text-slate-900">
      <aside className="flex w-16 flex-col items-center justify-between border-r border-slate-200 bg-slate-900 py-4 text-slate-300">
        <div className="flex flex-col items-center gap-4">
          <div
            title={currentUser?.email || "User"}
            className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-600 font-bold text-white"
          >
            {(currentUser?.name || "O").charAt(0).toUpperCase()}
          </div>
          <button
            onClick={() => setActiveTab("inbox")}
            title="Unified Inbox"
            className={`rounded-xl p-2.5 transition ${
              activeTab === "inbox"
                ? "bg-indigo-600 text-white"
                : "hover:bg-slate-800"
            }`}
          >
            <MessageSquare className="h-5 w-5" />
          </button>
          <button
            onClick={() => setActiveTab("analytics")}
            title="Analytics"
            className={`rounded-xl p-2.5 transition ${
              activeTab === "analytics"
                ? "bg-indigo-600 text-white"
                : "hover:bg-slate-800"
            }`}
          >
            <BarChart3 className="h-5 w-5" />
          </button>
          <button
            onClick={() => setActiveTab("settings")}
            title="Connect Channels & Settings"
            className={`rounded-xl p-2.5 transition ${
              activeTab === "settings"
                ? "bg-indigo-600 text-white"
                : "hover:bg-slate-800"
            }`}
          >
            <Settings className="h-5 w-5" />
          </button>
        </div>

        <div className="flex flex-col items-center gap-2">
          <Link
            href="/"
            title="Back to Landing Page"
            className="rounded-xl p-2.5 text-slate-400 transition hover:bg-slate-800 hover:text-white"
          >
            <Home className="h-5 w-5" />
          </Link>
          <button
            onClick={() => {
              void handleLogout();
            }}
            className="rounded-lg bg-slate-800 px-2 py-1 text-[10px] font-semibold text-slate-300 hover:bg-rose-600 hover:text-white"
          >
            Logout
          </button>
        </div>
      </aside>

      {activeTab === "inbox" && (
        <div className="flex flex-1 overflow-hidden">
          <div className="flex w-80 flex-col border-r border-slate-200 bg-white">
            <div className="border-b border-slate-200 p-4">
              <div className="flex items-center justify-between">
                <h1 className="text-lg font-bold">Unified Inbox</h1>
                <button
                  onClick={() => setShowNewChat(!showNewChat)}
                  className="inline-flex items-center gap-1 rounded-lg bg-indigo-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-indigo-700"
                >
                  <Plus className="h-3.5 w-3.5" /> New
                </button>
              </div>

              <div className="mt-2 flex items-center justify-between text-[11px] font-medium">
                <span className="flex items-center gap-1.5">
                  <Database className="h-3.5 w-3.5" />
                  {loadingDb ? (
                    <span className="text-slate-500">Connecting...</span>
                  ) : dbConnected ? (
                    <span className="text-emerald-600">Live Sync Active</span>
                  ) : (
                    <span className="text-amber-600">Database Not Connected</span>
                  )}
                </span>
                <span className="truncate text-slate-400">
                  {currentUser?.name}
                </span>
              </div>

              {showNewChat && (
                <form
                  onSubmit={(e) => {
                    void handleCreateConversation(e);
                  }}
                  className="mt-3 space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-3"
                >
                  <input
                    type="text"
                    placeholder="Customer Name"
                    value={newCustName}
                    onChange={(e) => setNewCustName(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs"
                  />
                  <input
                    type="text"
                    placeholder="Phone (+880...)"
                    value={newCustPhone}
                    onChange={(e) => setNewCustPhone(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs"
                  />
                  <select
                    value={newCustChannel}
                    onChange={(e) =>
                      setNewCustChannel(e.target.value as Channel)
                    }
                    className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs"
                  >
                    <option value="WhatsApp">WhatsApp</option>
                    <option value="Messenger">Messenger</option>
                    <option value="Instagram">Instagram</option>
                    <option value="LiveChat">LiveChat</option>
                  </select>
                  <button
                    type="submit"
                    className="w-full rounded-lg bg-indigo-600 py-1.5 text-xs font-semibold text-white"
                  >
                    Save Customer
                  </button>
                </form>
              )}

              <div className="relative mt-3">
                <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                <input
                  type="text"
                  placeholder="Search customer..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-sm focus:border-indigo-500 focus:outline-none"
                />
              </div>

              <div className="mt-3 flex flex-wrap gap-1.5">
                {(
                  ["All", "WhatsApp", "Messenger", "Instagram", "LiveChat"] as const
                ).map((ch) => (
                  <button
                    key={ch}
                    onClick={() => setChannelFilter(ch)}
                    className={`rounded-md px-2 py-1 text-xs font-medium transition ${
                      channelFilter === ch
                        ? "bg-indigo-600 text-white"
                        : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                    }`}
                  >
                    {ch}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex-1 overflow-y-auto">
              {filteredConversations.map((chat) => {
                const lastMsg = chat.messages[chat.messages.length - 1];
                return (
                  <button
                    key={chat.id}
                    onClick={() => setSelectedId(chat.id)}
                    className={`w-full border-b border-slate-100 p-4 text-left transition hover:bg-slate-50 ${
                      selectedChat?.id === chat.id ? "bg-indigo-50/70" : ""
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-semibold">
                        {chat.customerName}
                      </span>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                          CHANNEL_BADGE[chat.channel]
                        }`}
                      >
                        {chat.channel}
                      </span>
                    </div>
                    <p className="mt-1 truncate text-xs text-slate-500">
                      {lastMsg?.text || "No messages yet"}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>

          {selectedChat ? (
            <>
              <div className="flex flex-1 flex-col bg-slate-50">
                <div className="flex items-center justify-between border-b border-slate-200 bg-white px-6 py-3.5">
                  <div className="flex items-center gap-3">
                    <div className="flex h-10 w-10 items-center justify-center rounded-full bg-indigo-100 font-bold text-indigo-700">
                      {selectedChat.customerName.charAt(0)}
                    </div>
                    <div>
                      <h2 className="text-sm font-bold">
                        {selectedChat.customerName}
                      </h2>
                      <span
                        className={`inline-block rounded-full px-2 py-0.5 text-[11px] font-medium ${
                          CHANNEL_BADGE[selectedChat.channel]
                        }`}
                      >
                        via {selectedChat.channel}
                      </span>
                    </div>
                  </div>

                  <button
                    onClick={() => {
                      void toggleStatus();
                    }}
                    className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                      selectedChat.status === "Open"
                        ? "bg-amber-100 text-amber-800 hover:bg-amber-200"
                        : "bg-emerald-100 text-emerald-800 hover:bg-emerald-200"
                    }`}
                  >
                    {selectedChat.status === "Open" ? (
                      <Clock className="h-3.5 w-3.5" />
                    ) : (
                      <CheckCircle2 className="h-3.5 w-3.5" />
                    )}
                    {selectedChat.status}
                  </button>
                </div>

                <div className="flex-1 space-y-4 overflow-y-auto p-6">
                  {selectedChat.messages.map((msg) => {
                    const isCustomer = msg.sender === "customer";
                    return (
                      <div
                        key={msg.id}
                        className={`flex ${
                          isCustomer ? "justify-start" : "justify-end"
                        }`}
                      >
                        <div
                          className={`max-w-md rounded-2xl px-4 py-2.5 text-sm shadow-sm ${
                            isCustomer
                              ? "bg-white text-slate-800"
                              : msg.sender === "ai"
                              ? "bg-purple-600 text-white"
                              : "bg-indigo-600 text-white"
                          }`}
                        >
                          {msg.sender === "ai" && (
                            <div className="mb-1 flex items-center gap-1 text-[10px] font-semibold opacity-90">
                              <Bot className="h-3 w-3" /> AI Auto-Reply
                            </div>
                          )}
                          <p>{msg.text}</p>
                          <span className="mt-1 block text-right text-[10px] opacity-75">
                            {msg.time}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>

                <div className="border-t border-slate-200 bg-white p-4">
                  <div className="mb-2 flex items-center justify-between">
                    <button
                      onClick={() => {
                        void handleGenerateAiReply();
                      }}
                      disabled={isGeneratingAi}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-purple-50 px-3 py-1.5 text-xs font-semibold text-purple-700 transition hover:bg-purple-100 disabled:opacity-50"
                    >
                      <Sparkles className="h-3.5 w-3.5" />
                      {isGeneratingAi
                        ? "Generating AI Reply..."
                        : "Suggest AI Reply"}
                    </button>
                    <span className="text-xs text-slate-400">
                      Press Send to save &amp; reply
                    </span>
                  </div>

                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={replyText}
                      onChange={(e) => setReplyText(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") void handleSendMessage("agent");
                      }}
                      placeholder="Type your reply..."
                      className="flex-1 rounded-xl border border-slate-200 px-4 py-2.5 text-sm focus:border-indigo-500 focus:outline-none"
                    />
                    <button
                      onClick={() => {
                        void handleSendMessage("agent");
                      }}
                      className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-indigo-700"
                    >
                      <Send className="h-4 w-4" />
                      Send
                    </button>
                  </div>
                </div>
              </div>

              <div className="hidden w-80 flex-col overflow-y-auto border-l border-slate-200 bg-white p-4 lg:flex">
                <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900">
                  <User className="h-4 w-4 text-indigo-600" />
                  Customer CRM
                </h3>

                <div className="mt-3 space-y-2 rounded-xl bg-slate-50 p-3 text-xs text-slate-600">
                  <div className="text-sm font-semibold text-slate-900">
                    {selectedChat.customerName}
                  </div>
                  <div className="flex items-center gap-2">
                    <Phone className="h-3.5 w-3.5 text-slate-400" />
                    {selectedChat.phone}
                  </div>
                  <div className="flex items-center gap-2">
                    <MapPin className="h-3.5 w-3.5 text-slate-400" />
                    {selectedChat.address}
                  </div>
                </div>

                <h3 className="mt-6 flex items-center gap-2 text-sm font-bold text-slate-900">
                  <ShoppingBag className="h-4 w-4 text-indigo-600" />
                  Orders ({selectedChat.orders.length})
                </h3>

                <div className="mt-3 space-y-2">
                  {selectedChat.orders.length === 0 ? (
                    <p className="text-xs text-slate-400">No orders yet.</p>
                  ) : (
                    selectedChat.orders.map((ord) => (
                      <div
                        key={ord.id}
                        className="rounded-lg border border-slate-200 p-2.5 text-xs"
                      >
                        <div className="flex justify-between font-semibold">
                          <span>{ord.id}</span>
                          <span className="text-indigo-600">{ord.amount}</span>
                        </div>
                        <div className="mt-1 text-slate-600">{ord.product}</div>
                        <span className="mt-1 inline-block rounded bg-emerald-50 px-1.5 py-0.5 text-[10px] font-medium text-emerald-700">
                          {ord.status}
                        </span>
                      </div>
                    ))
                  )}
                </div>

                <form
                  onSubmit={(e) => {
                    void handleCreateOrder(e);
                  }}
                  className="mt-6 border-t border-slate-200 pt-4"
                >
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                    Quick Create Order
                  </h4>
                  <input
                    type="text"
                    placeholder="Product name"
                    value={newProduct}
                    onChange={(e) => setNewProduct(e.target.value)}
                    className="mt-2 w-full rounded-lg border border-slate-200 px-3 py-1.5 text-xs focus:border-indigo-500 focus:outline-none"
                  />
                  <input
                    type="text"
                    placeholder="Price (e.g. 1450)"
                    value={newAmount}
                    onChange={(e) => setNewAmount(e.target.value)}
                    className="mt-2 w-full rounded-lg border border-slate-200 px-3 py-1.5 text-xs focus:border-indigo-500 focus:outline-none"
                  />
                  <button
                    type="submit"
                    className="mt-2 flex w-full items-center justify-center gap-1 rounded-lg bg-slate-900 py-2 text-xs font-semibold text-white hover:bg-slate-800"
                  >
                    <Plus className="h-3.5 w-3.5" /> Add Order
                  </button>
                </form>
              </div>
            </>
          ) : (
            <div className="flex flex-1 flex-col items-center justify-center gap-3 p-6 text-center text-sm text-slate-500">
              <p>
                No conversations yet. Connect your Facebook Page or WhatsApp in
                Settings!
              </p>
              <button
                onClick={() => setActiveTab("settings")}
                className="rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700"
              >
                Connect Page / WhatsApp
              </button>
            </div>
          )}
        </div>
      )}

      {activeTab === "analytics" && (
        <div className="flex-1 overflow-y-auto p-8">
          <h1 className="text-2xl font-bold">Support &amp; Sales Analytics</h1>
          <div className="mt-6 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {[
              { label: "Total Conversations", value: String(conversations.length) },
              {
                label: "Total Orders",
                value: String(
                  conversations.reduce((sum, c) => sum + c.orders.length, 0)
                ),
              },
              {
                label: "Open Chats",
                value: String(
                  conversations.filter((c) => c.status === "Open").length
                ),
              },
              {
                label: "Connected Channels",
                value: String(connectedChannels.length),
              },
            ].map((stat) => (
              <div
                key={stat.label}
                className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm"
              >
                <p className="text-sm text-slate-500">{stat.label}</p>
                <p className="mt-2 text-3xl font-extrabold text-indigo-600">
                  {stat.value}
                </p>
              </div>
            ))}
          </div>
        </div>
      )}

      {activeTab === "settings" && (
        <div className="flex-1 space-y-6 overflow-y-auto p-8">
          <h1 className="text-2xl font-bold">
            Connect Facebook Page &amp; WhatsApp
          </h1>

          <div className="max-w-4xl rounded-2xl border border-indigo-200 bg-white p-6 shadow-sm">
            <h2 className="text-base font-bold text-slate-900">
              One-Click Connect
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              Log in with Facebook to automatically connect your Page and
              subscribe to Messenger webhooks.
            </p>

            {channelFeedback && (
              <div
                className={`mt-4 rounded-xl px-3.5 py-2.5 text-xs font-medium ${
                  channelFeedback.type === "ok"
                    ? "bg-emerald-50 text-emerald-700"
                    : "bg-rose-50 text-rose-700"
                }`}
              >
                {channelFeedback.text}
              </div>
            )}

            <div className="mt-4 flex flex-wrap gap-3">
              <a
                href="/api/meta/login"
                className="inline-flex items-center gap-2 rounded-xl bg-[#1877F2] px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-[#166fe5]"
              >
                Continue with Facebook
              </a>

              <button
                type="button"
                onClick={() => {
                  setConnectType("WhatsApp");
                  setChannelFeedback({
                    type: "ok",
                    text: "To connect WhatsApp, enter your Phone Number ID and Token in the form below (or add Embedded Signup Config ID after Meta Tech Provider approval).",
                  });
                }}
                className="inline-flex items-center gap-2 rounded-xl bg-[#25D366] px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-[#20bd5a]"
              >
                Continue with WhatsApp
              </button>
            </div>
          </div>

          <div className="grid max-w-4xl gap-6 lg:grid-cols-2">
            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
              <h2 className="text-base font-bold text-slate-900">
                Manual Connect (Page / WhatsApp)
              </h2>
              <p className="mt-1 text-xs text-slate-500">
                Or connect manually using your Meta ID and Access Token.
              </p>

              <form
                onSubmit={(e) => {
                  void handleConnectChannel(e);
                }}
                className="mt-4 space-y-3"
              >
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Platform
                  </label>
                  <select
                    value={connectType}
                    onChange={(e) =>
                      setConnectType(
                        e.target.value as "Messenger" | "WhatsApp"
                      )
                    }
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  >
                    <option value="Messenger">Facebook Messenger</option>
                    <option value="WhatsApp">WhatsApp Business</option>
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    {connectType === "Messenger"
                      ? "Facebook Page ID"
                      : "WhatsApp Phone Number ID"}
                  </label>
                  <input
                    type="text"
                    required
                    value={connectExternalId}
                    onChange={(e) => setConnectExternalId(e.target.value)}
                    placeholder={
                      connectType === "Messenger"
                        ? "e.g. 1505713965953389"
                        : "e.g. 104829102938471"
                    }
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Display Name (Optional)
                  </label>
                  <input
                    type="text"
                    value={connectName}
                    onChange={(e) => setConnectName(e.target.value)}
                    placeholder="e.g. My Shop Page"
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    {connectType === "Messenger"
                      ? "Page Access Token"
                      : "WhatsApp Access Token"}
                  </label>
                  <input
                    type="password"
                    required
                    value={connectToken}
                    onChange={(e) => setConnectToken(e.target.value)}
                    placeholder="Paste EAARV... token"
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>

                <button
                  type="submit"
                  disabled={connectingChannel}
                  className="w-full rounded-xl bg-indigo-600 py-2.5 text-sm font-semibold text-white transition hover:bg-indigo-700 disabled:opacity-50"
                >
                  {connectingChannel ? "Connecting..." : `Connect ${connectType}`}
                </button>
              </form>
            </div>

            <div className="space-y-6">
              <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
                <h2 className="text-base font-bold text-slate-900">
                  Connected Channels ({connectedChannels.length})
                </h2>

                <div className="mt-4 space-y-2.5">
                  {connectedChannels.length === 0 ? (
                    <p className="text-xs text-slate-400">
                      No channels connected yet.
                    </p>
                  ) : (
                    connectedChannels.map((ch) => (
                      <div
                        key={ch.id}
                        className="flex items-center justify-between rounded-xl border border-slate-200 p-3"
                      >
                        <div>
                          <div className="flex items-center gap-2">
                            <span
                              className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                                CHANNEL_BADGE[ch.channel]
                              }`}
                            >
                              {ch.channel}
                            </span>
                            <span className="text-sm font-semibold">
                              {ch.display_name || ch.channel}
                            </span>
                          </div>
                          <p className="mt-1 text-xs text-slate-400">
                            ID: {ch.external_id}
                          </p>
                        </div>
                        <button
                          onClick={() => {
                            void handleRemoveChannel(ch.id);
                          }}
                          className="rounded-lg bg-rose-50 px-2.5 py-1 text-xs font-semibold text-rose-600 hover:bg-rose-100"
                        >
                          Remove
                        </button>
                      </div>
                    ))
                  )}
                </div>
              </div>

              <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
                <label className="block text-sm font-semibold text-slate-700">
                  AI System Prompt (Store Instructions)
                </label>
                <textarea
                  rows={3}
                  value={botPrompt}
                  onChange={(e) => setBotPrompt(e.target.value)}
                  className="mt-2 w-full rounded-xl border border-slate-200 p-3 text-sm focus:border-indigo-500 focus:outline-none"
                />
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
