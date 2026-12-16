import { NextRequest, NextResponse } from "next/server";

const VERIFY_TOKEN = process.env.META_VERIFY_TOKEN || "omnidesk_verify_2026";

interface MetaMessagingEvent {
  sender?: { id?: string };
  recipient?: { id?: string };
  message?: {
    mid?: string;
    text?: string;
    is_echo?: boolean;
    attachments?: Array<{ type?: string }>;
  };
}

interface MetaWhatsAppMessage {
  from?: string;
  type?: string;
  text?: { body?: string };
}

interface MetaWhatsAppContact {
  wa_id?: string;
  profile?: { name?: string };
}

interface MetaWhatsAppChange {
  field?: string;
  value?: {
    metadata?: { phone_number_id?: string };
    contacts?: MetaWhatsAppContact[];
    messages?: MetaWhatsAppMessage[];
  };
}

interface MetaWebhookEntry {
  id?: string;
  messaging?: MetaMessagingEvent[];
  changes?: MetaWhatsAppChange[];
}

interface MetaWebhookBody {
  object?: string;
  entry?: MetaWebhookEntry[];
}

interface DbConversationRow {
  id: string;
}

interface DbChannelRow {
  user_id: string;
  access_token: string;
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

async function findChannelOwner(
  url: string,
  key: string,
  channel: "Messenger" | "WhatsApp",
  externalId: string
): Promise<DbChannelRow | null> {
  if (!externalId) return null;
  const res = await fetch(
    `${url}/rest/v1/channels?channel=eq.${channel}&external_id=eq.${encodeURIComponent(
      externalId
    )}&select=user_id,access_token&limit=1`,
    { headers: getHeaders(key), cache: "no-store" }
  );
  if (!res.ok) return null;
  const rows = (await res.json()) as DbChannelRow[];
  return rows[0] || null;
}

async function fetchMessengerUserName(
  senderId: string,
  pageToken: string
): Promise<string> {
  if (!pageToken) return `Messenger (${senderId.slice(-4)})`;

  try {
    const res = await fetch(
      `https://graph.facebook.com/v21.0/${encodeURIComponent(
        senderId
      )}?fields=name&access_token=${encodeURIComponent(pageToken)}`,
      { cache: "no-store" }
    );
    if (!res.ok) return `Messenger (${senderId.slice(-4)})`;
    const data = (await res.json()) as { name?: string };
    return data.name || `Messenger (${senderId.slice(-4)})`;
  } catch {
    return `Messenger (${senderId.slice(-4)})`;
  }
}

async function saveIncomingMessage(params: {
  url: string;
  key: string;
  userId: string | null;
  channel: "Messenger" | "WhatsApp";
  phone: string;
  customerName: string;
  address: string;
  text: string;
}) {
  const { url, key, userId, channel, phone, customerName, address, text } = params;

  const userFilter = userId ? `&user_id=eq.${encodeURIComponent(userId)}` : "";
  const findRes = await fetch(
    `${url}/rest/v1/conversations?phone=eq.${encodeURIComponent(
      phone
    )}&channel=eq.${channel}${userFilter}&select=id&limit=1`,
    { headers: getHeaders(key), cache: "no-store" }
  );

  let conversationId: string | null = null;
  if (findRes.ok) {
    const existing = (await findRes.json()) as DbConversationRow[];
    if (existing.length > 0) {
      conversationId = existing[0].id;
    }
  }

  if (!conversationId) {
    const createRes = await fetch(`${url}/rest/v1/conversations`, {
      method: "POST",
      headers: getHeaders(key, {
        "Content-Type": "application/json",
        Prefer: "return=representation",
      }),
      body: JSON.stringify({
        customer_name: customerName,
        phone,
        address,
        channel,
        status: "Open",
        ai_enabled: true,
        ...(userId ? { user_id: userId } : {}),
      }),
    });

    if (createRes.ok) {
      const created = (await createRes.json()) as DbConversationRow[];
      conversationId = created[0]?.id || null;
    }
  }

  if (conversationId) {
    await fetch(`${url}/rest/v1/messages`, {
      method: "POST",
      headers: getHeaders(key, { "Content-Type": "application/json" }),
      body: JSON.stringify({
        conversation_id: conversationId,
        sender: "customer",
        text,
      }),
    });
  }
}

export async function GET(req: NextRequest) {
  const searchParams = req.nextUrl.searchParams;
  const mode = searchParams.get("hub.mode");
  const token = searchParams.get("hub.verify_token");
  const challenge = searchParams.get("hub.challenge");

  if (mode === "subscribe" && token === VERIFY_TOKEN && challenge) {
    return new NextResponse(challenge, { status: 200 });
  }

  return new NextResponse("Forbidden", { status: 403 });
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as MetaWebhookBody;
    const { url, key } = getSupabaseConfig();

    if (!url || !key) {
      return NextResponse.json({ status: "ok" }, { status: 200 });
    }

    if (body.object === "page" && Array.isArray(body.entry)) {
      for (const entry of body.entry) {
        const pageId = entry.id || "";
        const owner = await findChannelOwner(url, key, "Messenger", pageId);
        const pageToken =
          owner?.access_token || process.env.META_PAGE_ACCESS_TOKEN || "";

        for (const event of entry.messaging || []) {
          if (event.message?.is_echo) continue;
          const senderId = event.sender?.id;
          if (!senderId || senderId === pageId) continue;

          const text =
            event.message?.text ||
            (event.message?.attachments?.length ? "[Media Attachment]" : "");
          if (!text) continue;

          const customerName = await fetchMessengerUserName(senderId, pageToken);
          await saveIncomingMessage({
            url,
            key,
            userId: owner?.user_id || null,
            channel: "Messenger",
            phone: `fb:${senderId}`,
            customerName,
            address: "Facebook Messenger",
            text,
          });
        }
      }
    }

    if (
      body.object === "whatsapp_business_account" &&
      Array.isArray(body.entry)
    ) {
      for (const entry of body.entry) {
        for (const change of entry.changes || []) {
          if (change.field !== "messages" || !change.value) continue;
          const phoneNumberId = change.value.metadata?.phone_number_id || "";
          const owner = await findChannelOwner(
            url,
            key,
            "WhatsApp",
            phoneNumberId
          );

          for (const msg of change.value.messages || []) {
            const fromPhone = msg.from;
            if (!fromPhone) continue;
            const text =
              msg.text?.body || (msg.type ? `[${msg.type}]` : "");
            if (!text) continue;

            const contact =
              change.value.contacts?.find((c) => c.wa_id === fromPhone) ||
              change.value.contacts?.[0];
            const customerName = contact?.profile?.name || `+${fromPhone}`;

            await saveIncomingMessage({
              url,
              key,
              userId: owner?.user_id || null,
              channel: "WhatsApp",
              phone: fromPhone,
              customerName,
              address: "WhatsApp",
              text,
            });
          }
        }
      }
    }

    return NextResponse.json({ status: "ok" }, { status: 200 });
  } catch (error) {
    console.error("Webhook Error:", error);
    return NextResponse.json({ status: "ok" }, { status: 200 });
  }
}
