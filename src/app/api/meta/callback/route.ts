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

interface MetaPageItem {
  id: string;
  name?: string;
  access_token?: string;
}

export async function GET(req: NextRequest) {
  const origin = req.nextUrl.origin;
  const userId = await getLoggedInUserId(req);
  if (!userId) {
    return NextResponse.redirect(new URL("/login", origin));
  }

  const code = req.nextUrl.searchParams.get("code");
  const state = req.nextUrl.searchParams.get("state");
  const oauthError = req.nextUrl.searchParams.get("error");
  const savedState = req.cookies.get("meta_oauth_state")?.value;

  if (oauthError || !code || !state || state !== savedState) {
    return NextResponse.redirect(
      new URL("/dashboard?tab=settings&meta_error=oauth_cancelled", origin)
    );
  }

  const appId = process.env.META_APP_ID || "";
  const appSecret = process.env.META_APP_SECRET || "";
  const redirectUri = `${origin}/api/meta/callback`;

  if (!appId || !appSecret) {
    return NextResponse.redirect(
      new URL("/dashboard?tab=settings&meta_error=missing_app_secret", origin)
    );
  }

  try {
    const tokenUrl = new URL(
      "https://graph.facebook.com/v21.0/oauth/access_token"
    );
    tokenUrl.searchParams.set("client_id", appId);
    tokenUrl.searchParams.set("client_secret", appSecret);
    tokenUrl.searchParams.set("redirect_uri", redirectUri);
    tokenUrl.searchParams.set("code", code);

    const tokenRes = await fetch(tokenUrl.toString(), { cache: "no-store" });
    const tokenData = (await tokenRes.json()) as { access_token?: string };

    if (!tokenRes.ok || !tokenData.access_token) {
      return NextResponse.redirect(
        new URL(
          "/dashboard?tab=settings&meta_error=token_exchange_failed",
          origin
        )
      );
    }

    let userAccessToken = tokenData.access_token;

    const longUrl = new URL(
      "https://graph.facebook.com/v21.0/oauth/access_token"
    );
    longUrl.searchParams.set("grant_type", "fb_exchange_token");
    longUrl.searchParams.set("client_id", appId);
    longUrl.searchParams.set("client_secret", appSecret);
    longUrl.searchParams.set("fb_exchange_token", userAccessToken);

    const longRes = await fetch(longUrl.toString(), { cache: "no-store" });
    if (longRes.ok) {
      const longData = (await longRes.json()) as { access_token?: string };
      if (longData.access_token) {
        userAccessToken = longData.access_token;
      }
    }

    const pagesRes = await fetch(
      `https://graph.facebook.com/v21.0/me/accounts?fields=id,name,access_token&access_token=${encodeURIComponent(
        userAccessToken
      )}`,
      { cache: "no-store" }
    );
    const pagesData = (await pagesRes.json()) as { data?: MetaPageItem[] };
    const pages = pagesData.data || [];

    const { url, dbKey } = getSupabaseConfig();
    let connectedCount = 0;

    for (const page of pages) {
      if (!page.id || !page.access_token) continue;

      const existingRes = await fetch(
        `${url}/rest/v1/channels?channel=eq.Messenger&external_id=eq.${encodeURIComponent(
          page.id
        )}&select=id,user_id&limit=1`,
        { headers: getDbHeaders(dbKey), cache: "no-store" }
      );

      const existing = existingRes.ok
        ? ((await existingRes.json()) as Array<{ id: string; user_id: string }>)
        : [];

      if (existing.length > 0) {
        if (existing[0].user_id !== userId) continue;
        await fetch(
          `${url}/rest/v1/channels?id=eq.${encodeURIComponent(existing[0].id)}`,
          {
            method: "PATCH",
            headers: getDbHeaders(dbKey, { "Content-Type": "application/json" }),
            body: JSON.stringify({
              display_name: page.name || "Facebook Page",
              access_token: page.access_token,
            }),
          }
        );
      } else {
        await fetch(`${url}/rest/v1/channels`, {
          method: "POST",
          headers: getHeadersSafe(dbKey),
          body: JSON.stringify({
            user_id: userId,
            channel: "Messenger",
            external_id: page.id,
            display_name: page.name || "Facebook Page",
            access_token: page.access_token,
          }),
        });
      }

      await fetch(
        `https://graph.facebook.com/v21.0/${encodeURIComponent(
          page.id
        )}/subscribed_apps?subscribed_fields=messages,messaging_postbacks&access_token=${encodeURIComponent(
          page.access_token
        )}`,
        { method: "POST" }
      ).catch(() => null);

      connectedCount += 1;
    }

    const redirectRes = NextResponse.redirect(
      new URL(
        `/dashboard?tab=settings&connected_count=${connectedCount}`,
        origin
      )
    );
    redirectRes.cookies.set("meta_oauth_state", "", { path: "/", maxAge: 0 });
    return redirectRes;
  } catch {
    return NextResponse.redirect(
      new URL("/dashboard?tab=settings&meta_error=unexpected_error", origin)
    );
  }
}

function getHeadersSafe(dbKey: string) {
  return getDbHeaders(dbKey, { "Content-Type": "application/json" });
}
