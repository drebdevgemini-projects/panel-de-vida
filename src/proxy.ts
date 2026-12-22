import { NextResponse, type NextRequest } from "next/server";

import { decideRoute, type GuardProfile } from "@/lib/auth/route-guard";
import { updateSession } from "@/lib/supabase/middleware";

export async function proxy(request: NextRequest) {
  const { supabase, userId, getResponse } = await updateSession(request);

  let profile: GuardProfile | null = null;
  if (userId) {
    const { data, error } = await supabase
      .from("profiles")
      .select("is_active, is_admin, must_change_password")
      .eq("id", userId)
      .maybeSingle();

    if (!error && data) {
      profile = data as GuardProfile;
    }
  }

  const decision = decideRoute({
    pathname: request.nextUrl.pathname,
    hasSession: Boolean(userId),
    profile,
  });

  if (decision.action === "next") {
    return getResponse();
  }

  if (decision.action === "sign-out") {
    await supabase.auth.signOut({ scope: "local" });
  }

  const redirectResponse = NextResponse.redirect(
    new URL(decision.location, request.url),
  );
  for (const cookie of getResponse().cookies.getAll()) {
    redirectResponse.cookies.set(cookie);
  }

  return redirectResponse;
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|manifest.webmanifest|icons/|sw.js|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)",
  ],
};
