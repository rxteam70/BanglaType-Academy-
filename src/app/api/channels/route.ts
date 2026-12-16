import { NextRequest, NextResponse } from "next/server";

const COOKIE_NAME = "omnidesk_token";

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

function getDbHeaders(key: string, extra?: Record<string, string>) {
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

interface ChannelRow {
  id: string;
  user_id: string;
  channel: "Messenger" | "WhatsApp";
  external_id: string;
  display_name: string;
  created_at: string;
}

export async function GET(req: NextRequest) {
  const userId = await getLoggedInUserId(req);
  if (!userId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { url, dbKey } = getSupabaseConfig();
  if (!url || !dbKey) {
    return NextResponse.json({ channels: [] });
  }

  const res = await fetch(
    `${url}/rest/v1/channels?user_id=eq.${encodeURIComponent(
      userId
    )}&select=id,user_id,channel,external_id,display_name,created_at&order=created_at.desc`,
    {
      headers: getDbHeaders(dbKey),
      cache: "no-store",
    }
  );

  if (!res.ok) {
    return NextResponse.json({ channels: [] });
  }

  const channels = (await res.json()) as ChannelRow[];
  return NextResponse.json({ channels });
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
      { status: 500 }
    );
  }

  try {
    const body = (await req.json()) as {
      channel?: "Messenger" | "WhatsApp";
      externalId?: string;
      displayName?: string;
      accessToken?: string;
    };

    const channel = body.channel;
    const externalId = (body.externalId || "").trim();
    const accessToken = (body.accessToken || "").trim();
    let displayName = (body.displayName || "").trim();

    if (
      (channel !== "Messenger" && channel !== "WhatsApp") ||
      !externalId ||
      !accessToken
    ) {
      return NextResponse.json(
        { error: "Channel, ID, and Access Token are required" },
        { status: 400 }
      );
    }

    if (channel === "Messenger") {
      const verifyRes = await fetch(
        `https://graph.facebook.com/v21.0/${encodeURIComponent(
          externalId
        )}?fields=id,name&access_token=${encodeURIComponent(accessToken)}`,
        { cache: "no-store" }
      );
      if (!verifyRes.ok) {
        return NextResponse.json(
          { error: "Invalid Facebook Page ID or Page Access Token" },
          { status: 400 }
        );
      }
      const pageInfo = (await verifyRes.json()) as { name?: string };
      if (!displayName && pageInfo.name) {
        displayName = pageInfo.name;
      }

      // Try subscribing page to app webhook automatically
      await fetch(
        `https://graph.facebook.com/v21.0/${encodeURIComponent(
          externalId
        )}/subscribed_apps?subscribed_fields=messages,messaging_postbacks&access_token=${encodeURIComponent(
          accessToken
        )}`,
        { method: "POST" }
      ).catch(() => null);
    } else if (!displayName) {
      displayName = `WhatsApp (${externalId.slice(-4)})`;
    }

    const existingRes = await fetch(
      `${url}/rest/v1/channels?channel=eq.${encodeURIComponent(
        channel
      )}&external_id=eq.${encodeURIComponent(
        externalId
      )}&select=id,user_id&limit=1`,
      { headers: getDbHeaders(dbKey), cache: "no-store" }
    );

    if (existingRes.ok) {
      const existing = (await existingRes.json()) as Array<{
        id: string;
        user_id: string;
      }>;
      if (existing.length > 0) {
        if (existing[0].user_id !== userId) {
          return NextResponse.json(
            { error: "This Page/Number is already connected to another account" },
            { status: 409 }
          );
        }

        const patchRes = await fetch(
          `${url}/rest/v1/channels?id=eq.${encodeURIComponent(existing[0].id)}`,
          {
            method: "PATCH",
            headers: getDbHeaders(dbKey, {
              "Content-Type": "application/json",
              Prefer: "return=representation",
            }),
            body: JSON.stringify({
              display_name: displayName || channel,
              access_token: accessToken,
            }),
          }
        );
        const updated = (await patchRes.json()) as ChannelRow[];
        return NextResponse.json({ ok: patchRes.ok, channel: updated[0] });
      }
    }

    const insertRes = await fetch(`${url}/rest/v1/channels`, {
      method: "POST",
      headers: getDbHeaders(dbKey, {
        "Content-Type": "application/json",
        Prefer: "return=representation",
      }),
      body: JSON.stringify({
        user_id: userId,
        channel,
        external_id: externalId,
        display_name: displayName || channel,
        access_token: accessToken,
      }),
    });

    if (!insertRes.ok) {
      const errText = await insertRes.text();
      return NextResponse.json({ error: errText }, { status: 400 });
    }

    const inserted = (await insertRes.json()) as ChannelRow[];
    return NextResponse.json({ ok: true, channel: inserted[0] });
  } catch {
    return NextResponse.json(
      { error: "Failed to connect channel" },
      { status: 500 }
    );
  }
}

export async function DELETE(req: NextRequest) {
  const userId = await getLoggedInUserId(req);
  if (!userId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const id = req.nextUrl.searchParams.get("id");
  if (!id) {
    return NextResponse.json({ error: "Missing channel id" }, { status: 400 });
  }

  const { url, dbKey } = getSupabaseConfig();
  const res = await fetch(
    `${url}/rest/v1/channels?id=eq.${encodeURIComponent(
      id
    )}&user_id=eq.${encodeURIComponent(userId)}`,
    {
      method: "DELETE",
      headers: getDbHeaders(dbKey),
    }
  );

  return NextResponse.json({ ok: res.ok });
}
