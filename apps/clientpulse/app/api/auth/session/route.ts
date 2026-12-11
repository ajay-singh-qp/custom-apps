import { NextResponse } from "next/server";

import db from "@/lib/db";
import { createToken } from "@/lib/auth";
import { oauthDisabledResponse } from "@/lib/oauth/disabled";
import { getSession } from "@/lib/oauth/session";

// Bridges the QuestionPro OAuth session (httpOnly cookie) to the app's own
// JWT, which the rest of the API authenticates with. Only users that already
// exist in `users` may sign in; there is no auto-provisioning.
export async function GET(): Promise<NextResponse> {
  const disabled = oauthDisabledResponse();
  if (disabled) return disabled;
  const { user: oauthUser } = await getSession();
  if (!oauthUser) {
    return NextResponse.json({ detail: "Not signed in" }, { status: 401 });
  }
  const user = await db.get("SELECT * FROM users WHERE LOWER(email) = LOWER(?)", [
    oauthUser.email,
  ]);
  if (!user || user.status === "Inactive") {
    return NextResponse.json(
      { detail: `No active ClientPulse account for ${oauthUser.email}. Contact your administrator.` },
      { status: 403 },
    );
  }
  const access_token = createToken({
    sub: user.email,
    name: user.name,
    role: user.role,
    userId: user.id,
    region: user.region || "US",
    manager_id: user.manager_id,
  });
  return NextResponse.json({ access_token, token_type: "bearer" });
}
