"use client";

import { useEffect, useState } from "react";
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

const FALLBACK_CONVERSATIONS: Conversation[] = [
  {
    id: "demo-1",
    customerName: "Rakibul Hasan",
    phone: "+880 1711-002233",
    address: "Dhanmondi 27, Dhaka",
    channel: "WhatsApp",
    status: "Open",
    aiEnabled: true,
    messages: [
      {
        id: "m1",
        sender: "customer",
        text: "Assalamu Alaikum, Smart Watch tar দাম koto?",
        time: "10:15 AM",
      },
      {
        id: "m2",
        sender: "ai",
        text: "Wa Alaikum Assalam Rakibul! Watch-টির দাম ১,৪৫০ টাকা।",
        time: "10:15 AM",
      },
    ],
    orders: [
      {
        id: "ORD-1042",
        product: "Wireless Earbuds Pro",
        amount: "৳1,200",
        status: "Delivered",
      },
    ],
  },
];

const CHANNEL_BADGE: Record<Channel, string> = {
  WhatsApp: "bg-emerald-100 text-emerald-700",
  Messenger: "bg-blue-100 text-blue-700",
  Instagram: "bg-pink-100 text-pink-700",
  LiveChat: "bg-indigo-100 text-indigo-700",
};

export default function DashboardPage() {
  const [activeTab, setActiveTab] = useState<"inbox" | "analytics" | "settings">("inbox");
  const [conversations, setConversations] = useState<Conversation[]>(FALLBACK_CONVERSATIONS);
  const [selectedId, setSelectedId] = useState<string>("demo-1");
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

  const [botPrompt, setBotPrompt] = useState(
    "You are a polite customer support assistant for an e-commerce store in Bangladesh."
  );

  useEffect(() => {
    async function loadData() {
      try {
        const res = await fetch("/api/db", { cache: "no-store" });
        const data = (await res.json()) as {
          connected?: boolean;
          conversations?: Conversation[];
        };

        if (data.connected && data.conversations) {
          setDbConnected(true);
          if (data.conversations.length > 0) {
            setConversations(data.conversations);
            setSelectedId(data.conversations[0].id);
          } else {
            setConversations([]);
          }
        }
      } catch {
        // Keep demo fallback if API unreachable
      } finally {
        setLoadingDb(false);
      }
    }
    void loadData();
  }, []);

  const selectedChat = conversations.find((c) => c.id === selectedId) || conversations[0];

  const filteredConversations = conversations.filter((c) => {
    const matchesChannel = channelFilter === "All" || c.channel === channelFilter;
    const matchesSearch = c.customerName.toLowerCase().includes(searchQuery.toLowerCase());
    return matchesChannel && matchesSearch;
  });

  const handleSendMessage = async (sender: "agent" | "ai", textToSend?: string) => {
    if (!selectedChat) return;
    const text = (textToSend ?? replyText).trim();
    if (!text) return;

    const newMsg: ChatMessage = {
      id: Date.now().toString(),
      sender,
      text,
      time: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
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
      prev.map((c) => (c.id === selectedChat.id ? { ...c, status: nextStatus } : c))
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
    const amountStr = newAmount.startsWith("৳") ? newAmount.trim() : `৳${newAmount.trim()}`;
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
    } else {
      const localConv: Conversation = {
        id: Date.now().toString(),
        customerName: newCustName.trim(),
        phone: newCustPhone.trim() || "+880 1700-000000",
        address: "Dhaka, Bangladesh",
        channel: newCustChannel,
        status: "Open",
        aiEnabled: true,
        messages: [],
        orders: [],
      };
      setConversations((prev) => [localConv, ...prev]);
      setSelectedId(localConv.id);
    }

    setNewCustName("");
    setNewCustPhone("");
    setShowNewChat(false);
  };

  return (
    <div className="flex h-screen overflow-hidden bg-slate-100 text-slate-900">
      <aside className="flex w-16 flex-col items-center justify-between border-r border-slate-200 bg-slate-900 py-4 text-slate-300">
        <div className="flex flex-col items-center gap-4">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-600 font-bold text-white">
            O
          </div>
          <button
            onClick={() => setActiveTab("inbox")}
            title="Unified Inbox"
            className={`rounded-xl p-2.5 transition ${
              activeTab === "inbox" ? "bg-indigo-600 text-white" : "hover:bg-slate-800"
            }`}
          >
            <MessageSquare className="h-5 w-5" />
          </button>
          <button
            onClick={() => setActiveTab("analytics")}
            title="Analytics"
            className={`rounded-xl p-2.5 transition ${
              activeTab === "analytics" ? "bg-indigo-600 text-white" : "hover:bg-slate-800"
            }`}
          >
            <BarChart3 className="h-5 w-5" />
          </button>
          <button
            onClick={() => setActiveTab("settings")}
            title="AI Settings"
            className={`rounded-xl p-2.5 transition ${
              activeTab === "settings" ? "bg-indigo-600 text-white" : "hover:bg-slate-800"
            }`}
          >
            <Settings className="h-5 w-5" />
          </button>
        </div>

        <Link
          href="/"
          title="Back to Landing Page"
          className="rounded-xl p-2.5 text-slate-400 transition hover:bg-slate-800 hover:text-white"
        >
          <Home className="h-5 w-5" />
        </Link>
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

              <div className="mt-2 flex items-center gap-1.5 text-[11px] font-medium">
                <Database className="h-3.5 w-3.5" />
                {loadingDb ? (
                  <span className="text-slate-500">Connecting database...</span>
                ) : dbConnected ? (
                  <span className="text-emerald-600">Supabase Database Connected</span>
                ) : (
                  <span className="text-amber-600">Demo Mode (Add Supabase Env)</span>
                )}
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
                    onChange={(e) => setNewCustChannel(e.target.value as Channel)}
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
                {(["All", "WhatsApp", "Messenger", "Instagram", "LiveChat"] as const).map(
                  (ch) => (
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
                  )
                )}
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
                      <span className="text-sm font-semibold">{chat.customerName}</span>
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
                      <h2 className="text-sm font-bold">{selectedChat.customerName}</h2>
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
                        className={`flex ${isCustomer ? "justify-start" : "justify-end"}`}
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
                      {isGeneratingAi ? "Generating AI Reply..." : "Suggest AI Reply"}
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
            <div className="flex flex-1 items-center justify-center text-sm text-slate-500">
              Click &quot;+ New&quot; to add a customer conversation.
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
                value: String(conversations.reduce((sum, c) => sum + c.orders.length, 0)),
              },
              {
                label: "Open Chats",
                value: String(conversations.filter((c) => c.status === "Open").length),
              },
              {
                label: "Database Status",
                value: dbConnected ? "Live" : "Demo",
              },
            ].map((stat) => (
              <div
                key={stat.label}
                className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm"
              >
                <p className="text-sm text-slate-500">{stat.label}</p>
                <p className="mt-2 text-3xl font-extrabold text-indigo-600">{stat.value}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {activeTab === "settings" && (
        <div className="flex-1 overflow-y-auto p-8">
          <h1 className="text-2xl font-bold">AI Chatbot &amp; Channel Settings</h1>
          <div className="mt-6 max-w-2xl rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <label className="block text-sm font-semibold text-slate-700">
              AI System Prompt (Store Instructions)
            </label>
            <textarea
              rows={4}
              value={botPrompt}
              onChange={(e) => setBotPrompt(e.target.value)}
              className="mt-2 w-full rounded-xl border border-slate-200 p-3 text-sm focus:border-indigo-500 focus:outline-none"
            />
            <p className="mt-3 text-xs text-slate-500">
              Add <code>SUPABASE_URL</code>, <code>SUPABASE_ANON_KEY</code>, and{" "}
              <code>OPENAI_API_KEY</code> in Vercel Environment Variables for full production features.
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
