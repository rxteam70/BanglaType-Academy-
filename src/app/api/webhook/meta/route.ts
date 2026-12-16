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

interface MetaWebhookEntry {
  id?: string;
  messaging?: MetaMessagingEvent[];
}

interface MetaWebhookBody {
  object?: string;
  entry?: MetaWebhookEntry[];
}

interface DbConversationRow {
  id: string;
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

async function fetchMessengerUserName(senderId: string): Promise<string> {
  const pageToken = process.env.META_PAGE_ACCESS_TOKEN || "";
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
      console.error("Supabase env missing in webhook");
      return NextResponse.json({ status: "ok" }, { status: 200 });
    }

    if (body.object === "page" && Array.isArray(body.entry)) {
      for (const entry of body.entry) {
        const pageId = entry.id;
        for (const event of entry.messaging || []) {
          if (event.message?.is_echo) continue;

          const senderId = event.sender?.id;
          if (!senderId || senderId === pageId) continue;

          const text =
            event.message?.text ||
            (event.message?.attachments?.length ? "[Media Attachment]" : "");
          if (!text) continue;

          const fbPhone = `fb:${senderId}`;

          const findRes = await fetch(
            `${url}/rest/v1/conversations?phone=eq.${encodeURIComponent(
              fbPhone
            )}&channel=eq.Messenger&select=id&limit=1`,
            {
              headers: getHeaders(key),
              cache: "no-store",
            }
          );

          let conversationId: string | null = null;
          if (findRes.ok) {
            const existing = (await findRes.json()) as DbConversationRow[];
            if (existing.length > 0) {
              conversationId = existing[0].id;
            }
          }

          if (!conversationId) {
            const customerName = await fetchMessengerUserName(senderId);
            const createRes = await fetch(`${url}/rest/v1/conversations`, {
              method: "POST",
              headers: getHeaders(key, {
                "Content-Type": "application/json",
                Prefer: "return=representation",
              }),
              body: JSON.stringify({
                customer_name: customerName,
                phone: fbPhone,
                address: "Facebook Messenger",
                channel: "Messenger",
                status: "Open",
                ai_enabled: true,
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
              headers: getHeaders(key, {
                "Content-Type": "application/json",
              }),
              body: JSON.stringify({
                conversation_id: conversationId,
                sender: "customer",
                text,
              }),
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
