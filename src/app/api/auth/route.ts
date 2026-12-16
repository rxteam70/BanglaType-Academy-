import { NextRequest, NextResponse } from "next/server";

const COOKIE_NAME = "omnidesk_token";

function getSupabaseAuthConfig() {
  const rawUrl =
    process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL || "";
  const key =
    process.env.SUPABASE_ANON_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    "";

  return {
    url: rawUrl.replace(/\/+$/, ""),
    key,
  };
}

interface SupabaseAuthResponse {
  access_token?: string;
  msg?: string;
  message?: string;
  error_description?: string;
  user?: {
    id: string;
    email?: string;
    user_metadata?: { full_name?: string };
  };
}

export async function GET(req: NextRequest) {
  const token = req.cookies.get(COOKIE_NAME)?.value;
  const { url, key } = getSupabaseAuthConfig();

  if (!token || !url || !key) {
    return NextResponse.json({ authenticated: false, user: null });
  }

  try {
    const res = await fetch(`${url}/auth/v1/user`, {
      headers: {
        apikey: key,
        Authorization: `Bearer ${token}`,
      },
      cache: "no-store",
    });

    if (!res.ok) {
      return NextResponse.json({ authenticated: false, user: null });
    }

    const user = (await res.json()) as {
      id: string;
      email?: string;
      user_metadata?: { full_name?: string };
    };

    return NextResponse.json({
      authenticated: true,
      user: {
        id: user.id,
        email: user.email || "",
        name: user.user_metadata?.full_name || user.email || "User",
      },
    });
  } catch {
    return NextResponse.json({ authenticated: false, user: null });
  }
}

export async function POST(req: NextRequest) {
  const { url, key } = getSupabaseAuthConfig();
  if (!url || !key) {
    return NextResponse.json(
      { ok: false, error: "Supabase environment variables missing" },
      { status: 500 }
    );
  }

  try {
    const body = (await req.json()) as {
      action: "login" | "register" | "logout";
      email?: string;
      password?: string;
      name?: string;
    };

    if (body.action === "logout") {
      const res = NextResponse.json({ ok: true });
      res.cookies.set(COOKIE_NAME, "", { path: "/", maxAge: 0 });
      return res;
    }

    const email = (body.email || "").trim();
    const password = body.password || "";

    if (!email || password.length < 6) {
      return NextResponse.json(
        { ok: false, error: "Valid email and 6+ character password required" },
        { status: 400 }
      );
    }

    if (body.action === "register") {
      const supaRes = await fetch(`${url}/auth/v1/signup`, {
        method: "POST",
        headers: {
          apikey: key,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          email,
          password,
          data: { full_name: (body.name || "").trim() },
        }),
      });

      const data = (await supaRes.json()) as SupabaseAuthResponse;

      if (!supaRes.ok) {
        return NextResponse.json(
          {
            ok: false,
            error:
              data.msg ||
              data.error_description ||
              data.message ||
              "Registration failed",
          },
          { status: 400 }
        );
      }

      if (data.access_token) {
        const res = NextResponse.json({
          ok: true,
          needsEmailConfirm: false,
          user: data.user,
        });
        res.cookies.set(COOKIE_NAME, data.access_token, {
          httpOnly: true,
          secure: process.env.NODE_ENV === "production",
          sameSite: "lax",
          path: "/",
          maxAge: 60 * 60 * 24 * 7,
        });
        return res;
      }

      return NextResponse.json({
        ok: true,
        needsEmailConfirm: true,
        user: data.user,
      });
    }

    if (body.action === "login") {
      const supaRes = await fetch(`${url}/auth/v1/token?grant_type=password`, {
        method: "POST",
        headers: {
          apikey: key,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ email, password }),
      });

      const data = (await supaRes.json()) as SupabaseAuthResponse;

      if (!supaRes.ok || !data.access_token) {
        return NextResponse.json(
          {
            ok: false,
            error:
              data.error_description ||
              data.msg ||
              data.message ||
              "Invalid email or password",
          },
          { status: 401 }
        );
      }

      const res = NextResponse.json({ ok: true, user: data.user });
      res.cookies.set(COOKIE_NAME, data.access_token, {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: "lax",
        path: "/",
        maxAge: 60 * 60 * 24 * 7,
      });
      return res;
    }

    return NextResponse.json(
      { ok: false, error: "Invalid action" },
      { status: 400 }
    );
  } catch {
    return NextResponse.json(
      { ok: false, error: "Authentication request failed" },
      { status: 500 }
    );
  }
}
