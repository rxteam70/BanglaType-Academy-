import { NextRequest, NextResponse } from "next/server";

const COOKIE_NAME = "omnidesk_token";

export async function GET(req: NextRequest) {
  const userToken = req.cookies.get(COOKIE_NAME)?.value;
  if (!userToken) {
    return NextResponse.redirect(new URL("/login", req.nextUrl.origin));
  }

  const appId = process.env.META_APP_ID || "";
  if (!appId) {
    return NextResponse.redirect(
      new URL(
        "/dashboard?tab=settings&meta_error=missing_app_id",
        req.nextUrl.origin
      )
    );
  }

  const redirectUri = `${req.nextUrl.origin}/api/meta/callback`;
  const state = crypto.randomUUID();
  const configId = process.env.META_FB_CONFIG_ID || "";

  const authUrl = new URL("https://www.facebook.com/v21.0/dialog/oauth");
  authUrl.searchParams.set("client_id", appId);
  authUrl.searchParams.set("redirect_uri", redirectUri);
  authUrl.searchParams.set("state", state);
  authUrl.searchParams.set("response_type", "code");

  if (configId) {
    authUrl.searchParams.set("config_id", configId);
  } else {
    authUrl.searchParams.set(
      "scope",
      "pages_show_list,pages_messaging,pages_manage_metadata"
    );
  }

  const res = NextResponse.redirect(authUrl.toString());
  res.cookies.set("meta_oauth_state", state, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 600,
  });
  return res;
}
