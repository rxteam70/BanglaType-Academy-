import { NextRequest, NextResponse } from "next/server";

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
  const key =
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.SUPABASE_ANON_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
    "";

  return {
    url: rawUrl.replace(/\/+$/, ""),
    key,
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

export async function GET() {
  const { url, key } = getSupabaseConfig();
  if (!url || !key) {
    return NextResponse.json({ connected: false, conversations: [] });
  }

  try {
    const res = await fetch(
      `${url}/rest/v1/conversations?select=*,messages(*),orders(*)&order=created_at.desc`,
      {
        headers: getHeaders(key),
        cache: "no-store",
      }
    );

    if (!res.ok) {
      const errText = await res.text();
      return NextResponse.json({
        connected: false,
        error: errText,
        conversations: [],
      });
    }

    const rows = (await res.json()) as DbConversation[];

    const formatted = rows.map((c) => {
      const sortedMsgs = [...(c.messages || [])].sort(
        (a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime()
      );
      const sortedOrders = [...(c.orders || [])].sort(
        (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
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

    return NextResponse.json({ connected: true, conversations: formatted });
  } catch {
    return NextResponse.json({ connected: false, conversations: [] });
  }
}

export async function POST(req: NextRequest) {
  const { url, key } = getSupabaseConfig();
  if (!url || !key) {
    return NextResponse.json({ error: "Database not configured" }, { status: 400 });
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
      const res = await fetch(`${url}/rest/v1/messages`, {
        method: "POST",
        headers: getHeaders(key, {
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
      const pageToken = process.env.META_PAGE_ACCESS_TOKEN || "";

      if (
        res.ok &&
        body.conversationId &&
        body.sender !== "customer" &&
        body.text &&
        pageToken
      ) {
        const convRes = await fetch(
          `${url}/rest/v1/conversations?id=eq.${encodeURIComponent(
            body.conversationId
          )}&select=channel,phone&limit=1`,
          { headers: getHeaders(key), cache: "no-store" }
        );

        if (convRes.ok) {
          const convRows = (await convRes.json()) as Array<{
            channel: string;
            phone: string;
          }>;
          const conv = convRows[0];

          if (conv && conv.channel === "Messenger" && conv.phone) {
            const rawPhone = conv.phone.trim();
            const recipientId = rawPhone.startsWith("fb:")
              ? rawPhone.slice(3).trim()
              : /^\d{10,}$/.test(rawPhone)
              ? rawPhone
              : "";

            if (recipientId) {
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
          }
        }
      }

      return NextResponse.json({ ok: res.ok, data, metaSent, metaError });
    }

    if (body.action === "create_order") {
      const res = await fetch(`${url}/rest/v1/orders`, {
        method: "POST",
        headers: getHeaders(key, {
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
        headers: getHeaders(key, {
          "Content-Type": "application/json",
          Prefer: "return=representation",
        }),
        body: JSON.stringify({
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
    return NextResponse.json({ error: "Database request failed" }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  const { url, key } = getSupabaseConfig();
  if (!url || !key) {
    return NextResponse.json({ error: "Database not configured" }, { status: 400 });
  }

  try {
    const body = (await req.json()) as {
      conversationId: string;
      status: "Open" | "Resolved";
    };

    const res = await fetch(
      `${url}/rest/v1/conversations?id=eq.${body.conversationId}`,
      {
        method: "PATCH",
        headers: getHeaders(key, {
          "Content-Type": "application/json",
        }),
        body: JSON.stringify({ status: body.status }),
      }
    );

    return NextResponse.json({ ok: res.ok });
  } catch {
    return NextResponse.json({ error: "Failed to update status" }, { status: 500 });
  }
}
