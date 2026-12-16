import { NextRequest, NextResponse } from "next/server";

const COOKIE_NAME = "omnidesk_token";

interface DbMessage {
  id: string;
  conversation_id: string;
  sender: "customer" | "agent" | "ai";
  text: string;
  created_at: string;
}

interface DbOrder {
  id: string;
  conversation_id: string;
  order_code: string;
  product: string;
  amount: string;
  status: "Pending" | "Confirmed" | "Delivered";
  created_at: string;
}

interface DbConversation {
  id: string;
  user_id?: string | null;
  customer_name: string;
  phone: string;
  address: string;
  channel: "WhatsApp" | "Messenger" | "Instagram" | "LiveChat";
  status: "Open" | "Resolved";
  ai_enabled: boolean;
  created_at: string;
  messages?: DbMessage[];
  orders?: DbOrder[];
}

function getSupabaseConfig() {
  const rawUrl =
    process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL || "";
  const dbKey =
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.SUPABASE_ANON_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
    "";
  const authKey =
    process.env.SUPABASE_ANON_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    "";

  return {
    url: rawUrl.replace(/\/+$/, ""),
    dbKey,
    authKey,
  };
}

function getHeaders(key: string, extra?: Record<string, string>) {
  const headers: Record<string, string> = {
    apikey: key,
    ...extra,
  };
  if (!key.startsWith("sb_")) {
    headers.Authorization = `Bearer ${key}`;
  }
  return headers;
}

async function getLoggedInUserId(req: NextRequest): Promise<string | null> {
  const token = req.cookies.get(COOKIE_NAME)?.value;
  const { url, authKey } = getSupabaseConfig();
  if (!token || !url || !authKey) return null;

  try {
    const res = await fetch(`${url}/auth/v1/user`, {
      headers: {
        apikey: authKey,
        Authorization: `Bearer ${token}`,
      },
      cache: "no-store",
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { id?: string };
    return data.id || null;
  } catch {
    return null;
  }
}

export async function GET(req: NextRequest) {
  const userId = await getLoggedInUserId(req);
  if (!userId) {
    return NextResponse.json(
      { authenticated: false, connected: false, conversations: [] },
      { status: 401 }
    );
  }

  const { url, dbKey } = getSupabaseConfig();
  if (!url || !dbKey) {
    return NextResponse.json({
      authenticated: true,
      connected: false,
      conversations: [],
    });
  }

  try {
    const res = await fetch(
      `${url}/rest/v1/conversations?user_id=eq.${encodeURIComponent(
        userId
      )}&select=*,messages(*),orders(*)&order=created_at.desc`,
      {
        headers: getHeaders(dbKey),
        cache: "no-store",
      }
    );

    if (!res.ok) {
      const errText = await res.text();
      return NextResponse.json({
        authenticated: true,
        connected: false,
        error: errText,
        conversations: [],
      });
    }

    const rows = (await res.json()) as DbConversation[];

    const formatted = rows.map((c) => {
      const sortedMsgs = [...(c.messages || [])].sort(
        (a, b) =>
          new Date(a.created_at).getTime() - new Date(b.created_at).getTime()
      );
      const sortedOrders = [...(c.orders || [])].sort(
        (a, b) =>
          new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
      );

      return {
        id: c.id,
        customerName: c.customer_name,
        phone: c.phone,
        address: c.address,
        channel: c.channel,
        status: c.status,
        aiEnabled: c.ai_enabled,
        messages: sortedMsgs.map((m) => ({
          id: m.id,
          sender: m.sender,
          text: m.text,
          time: new Date(m.created_at).toLocaleTimeString([], {
            hour: "2-digit",
            minute: "2-digit",
          }),
        })),
        orders: sortedOrders.map((o) => ({
          id: o.order_code,
          product: o.product,
          amount: o.amount,
          status: o.status,
        })),
      };
    });

    return NextResponse.json({
      authenticated: true,
      connected: true,
      conversations: formatted,
    });
  } catch {
    return NextResponse.json({
      authenticated: true,
      connected: false,
      conversations: [],
    });
  }
}

export async function POST(req: NextRequest) {
  const userId = await getLoggedInUserId(req);
  if (!userId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { url, dbKey } = getSupabaseConfig();
  if (!url || !dbKey) {
    return NextResponse.json(
      { error: "Database not configured" },
      { status: 400 }
    );
  }

  try {
    const body = (await req.json()) as {
      action: "send_message" | "create_order" | "create_conversation";
      conversationId?: string;
      sender?: "customer" | "agent" | "ai";
      text?: string;
      orderCode?: string;
      product?: string;
      amount?: string;
      customerName?: string;
      phone?: string;
      address?: string;
      channel?: "WhatsApp" | "Messenger" | "Instagram" | "LiveChat";
    };

    if (body.action === "send_message") {
      if (!body.conversationId) {
        return NextResponse.json(
          { error: "Missing conversationId" },
          { status: 400 }
        );
      }

      const convRes = await fetch(
        `${url}/rest/v1/conversations?id=eq.${encodeURIComponent(
          body.conversationId
        )}&user_id=eq.${encodeURIComponent(userId)}&select=channel,phone&limit=1`,
        { headers: getHeaders(dbKey), cache: "no-store" }
      );

      if (!convRes.ok) {
        return NextResponse.json(
          { error: "Conversation not found" },
          { status: 404 }
        );
      }

      const convRows = (await convRes.json()) as Array<{
        channel: string;
        phone: string;
      }>;
      const conv = convRows[0];
      if (!conv) {
        return NextResponse.json(
          { error: "Conversation not found" },
          { status: 404 }
        );
      }

      const res = await fetch(`${url}/rest/v1/messages`, {
        method: "POST",
        headers: getHeaders(dbKey, {
          "Content-Type": "application/json",
          Prefer: "return=representation",
        }),
        body: JSON.stringify({
          conversation_id: body.conversationId,
          sender: body.sender || "agent",
          text: body.text || "",
        }),
      });
      const data = await res.json();

      let metaSent = false;
      let metaError: string | undefined;

      if (res.ok && body.sender !== "customer" && body.text) {
        if (conv.channel === "Messenger") {
          const chRes = await fetch(
            `${url}/rest/v1/channels?user_id=eq.${encodeURIComponent(
              userId
            )}&channel=eq.Messenger&select=access_token&limit=1`,
            { headers: getHeaders(dbKey), cache: "no-store" }
          );
          const chRows = chRes.ok
            ? ((await chRes.json()) as Array<{ access_token: string }>)
            : [];
          const pageToken =
            chRows[0]?.access_token || process.env.META_PAGE_ACCESS_TOKEN || "";

          const rawPhone = (conv.phone || "").trim();
          const recipientId = rawPhone.startsWith("fb:")
            ? rawPhone.slice(3).trim()
            : /^\d{10,}$/.test(rawPhone)
            ? rawPhone
            : "";

          if (recipientId && pageToken) {
            const fbRes = await fetch(
              `https://graph.facebook.com/v21.0/me/messages?access_token=${encodeURIComponent(
                pageToken
              )}`,
              {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                  messaging_type: "RESPONSE",
                  recipient: { id: recipientId },
                  message: { text: body.text },
                }),
              }
            );
            metaSent = fbRes.ok;
            if (!fbRes.ok) {
              metaError = await fbRes.text();
            }
          }
        } else if (conv.channel === "WhatsApp") {
          const chRes = await fetch(
            `${url}/rest/v1/channels?user_id=eq.${encodeURIComponent(
              userId
            )}&channel=eq.WhatsApp&select=external_id,access_token&limit=1`,
            { headers: getHeaders(dbKey), cache: "no-store" }
          );
          const chRows = chRes.ok
            ? ((await chRes.json()) as Array<{
                external_id: string;
                access_token: string;
              }>)
            : [];
          const waChannel = chRows[0];
          const cleanPhone = (conv.phone || "").replace(/[^\d]/g, "");

          if (waChannel && cleanPhone) {
            const waRes = await fetch(
              `https://graph.facebook.com/v21.0/${encodeURIComponent(
                waChannel.external_id
              )}/messages`,
              {
                method: "POST",
                headers: {
                  Authorization: `Bearer ${waChannel.access_token}`,
                  "Content-Type": "application/json",
                },
                body: JSON.stringify({
                  messaging_product: "whatsapp",
                  to: cleanPhone,
                  type: "text",
                  text: { body: body.text },
                }),
              }
            );
            metaSent = waRes.ok;
            if (!waRes.ok) {
              metaError = await waRes.text();
            }
          }
        }
      }

      return NextResponse.json({ ok: res.ok, data, metaSent, metaError });
    }

    if (body.action === "create_order") {
      const res = await fetch(`${url}/rest/v1/orders`, {
        method: "POST",
        headers: getHeaders(dbKey, {
          "Content-Type": "application/json",
          Prefer: "return=representation",
        }),
        body: JSON.stringify({
          conversation_id: body.conversationId,
          order_code: body.orderCode,
          product: body.product,
          amount: body.amount,
          status: "Confirmed",
        }),
      });
      const data = await res.json();
      return NextResponse.json({ ok: res.ok, data });
    }

    if (body.action === "create_conversation") {
      const res = await fetch(`${url}/rest/v1/conversations`, {
        method: "POST",
        headers: getHeaders(dbKey, {
          "Content-Type": "application/json",
          Prefer: "return=representation",
        }),
        body: JSON.stringify({
          user_id: userId,
          customer_name: body.customerName || "New Customer",
          phone: body.phone || "+880 1700-000000",
          address: body.address || "Dhaka, Bangladesh",
          channel: body.channel || "WhatsApp",
          status: "Open",
          ai_enabled: true,
        }),
      });
      const data = (await res.json()) as DbConversation[];
      const created = data[0];
      return NextResponse.json({
        ok: res.ok,
        conversation: created
          ? {
              id: created.id,
              customerName: created.customer_name,
              phone: created.phone,
              address: created.address,
              channel: created.channel,
              status: created.status,
              aiEnabled: created.ai_enabled,
              messages: [],
              orders: [],
            }
          : null,
      });
    }

    return NextResponse.json({ error: "Invalid action" }, { status: 400 });
  } catch {
    return NextResponse.json(
      { error: "Database request failed" },
      { status: 500 }
    );
  }
}

export async function PATCH(req: NextRequest) {
  const userId = await getLoggedInUserId(req);
  if (!userId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { url, dbKey } = getSupabaseConfig();
  if (!url || !dbKey) {
    return NextResponse.json(
      { error: "Database not configured" },
      { status: 400 }
    );
  }

  try {
    const body = (await req.json()) as {
      conversationId: string;
      status: "Open" | "Resolved";
    };

    const res = await fetch(
      `${url}/rest/v1/conversations?id=eq.${encodeURIComponent(
        body.conversationId
      )}&user_id=eq.${encodeURIComponent(userId)}`,
      {
        method: "PATCH",
        headers: getHeaders(dbKey, {
          "Content-Type": "application/json",
        }),
        body: JSON.stringify({ status: body.status }),
      }
    );

    return NextResponse.json({ ok: res.ok });
  } catch {
    return NextResponse.json(
      { error: "Failed to update status" },
      { status: 500 }
    );
  }
}
