import { NextResponse } from "next/server";
import {
  SESSION_COOKIE_NAME,
  buildSessionCookieOptions,
  getSessionFromRequest,
  signSessionToken,
  verifyCredentialSecret,
} from "@/lib/auth";
import { DatabaseNotConfiguredError, getPersistentDb } from "@/lib/db";

function getClientIp(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) return forwarded.split(",")[0].trim();
  return request.headers.get("x-real-ip") || "unknown";
}

export async function GET(request: Request) {
  const session = getSessionFromRequest(request);
  if (!session) {
    return NextResponse.json(
      { authenticated: false, session: null },
      { status: 401 }
    );
  }
  return NextResponse.json({ authenticated: true, session });
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const code = typeof body?.code === "string" ? body.code.trim() : "";
    const email =
      typeof body?.email === "string" ? body.email.trim().toLowerCase() : "";
    const password = typeof body?.password === "string" ? body.password : "";

    if (!code || !email || !password) {
      return NextResponse.json(
        {
          authorized: false,
          message:
            "Institution code, staff email, and password are all required.",
        },
        { status: 400 }
      );
    }

    const db = getPersistentDb();
    const rateKey = `${getClientIp(request)}:${email}`;
    const rateCheck = await db.checkRateLimit(rateKey);
    if (!rateCheck.allowed) {
      return NextResponse.json(
        {
          authorized: false,
          message: `Too many failed attempts. Try again in ${rateCheck.retryAfterSeconds} seconds.`,
        },
        {
          status: 429,
          headers: { "Retry-After": String(rateCheck.retryAfterSeconds) },
        }
      );
    }

    const institution = await db.findInstitutionByIdentifierOrCode(code);
    if (
      !institution ||
      institution.status !== "ACTIVE" ||
      !verifyCredentialSecret(code, institution.access_code_hash)
    ) {
      await db.recordAuthFailure(rateKey);
      return NextResponse.json(
        {
          authorized: false,
          message:
            "That code doesn't match any institution — double-check with your admin",
        },
        { status: 401 }
      );
    }

    const member = await db.findMemberByEmail(institution.id, email);
    if (
      !member ||
      member.status !== "ACTIVE" ||
      !verifyCredentialSecret(password, member.password_hash)
    ) {
      await db.recordAuthFailure(rateKey);
      return NextResponse.json(
        {
          authorized: false,
          message: "Invalid staff credentials for this institution.",
        },
        { status: 401 }
      );
    }

    await db.clearAuthFailures(rateKey);
    await db.writeAuditLog({
      actorMemberId: member.id,
      actorEmail: member.email,
      institutionId: institution.id,
      action: "STAFF_LOGIN",
      recordRef: member.id,
      metadata: { role: member.role },
    });

    const sessionPayload = {
      memberId: member.id,
      institutionId: institution.id,
      institutionName: institution.name,
      universityCode: institution.university_code,
      email: member.email,
      displayName: member.display_name,
      role: member.role,
    };

    const token = signSessionToken(sessionPayload);
    const response = NextResponse.json({
      authorized: true,
      session: sessionPayload,
      institution: {
        id: institution.id,
        name: institution.name,
        shortName: institution.short_name,
        universityCode: institution.university_code,
      },
    });
    response.cookies.set(
      SESSION_COOKIE_NAME,
      token,
      buildSessionCookieOptions()
    );
    return response;
  } catch (err) {
    if (err instanceof DatabaseNotConfiguredError) {
      return NextResponse.json(
        { authorized: false, code: "DB_UNCONFIGURED", message: err.message },
        { status: 503 }
      );
    }
    return NextResponse.json(
      {
        authorized: false,
        message:
          err instanceof Error
            ? err.message
            : "Authentication service unavailable.",
      },
      { status: 500 }
    );
  }
}

export async function DELETE() {
  const response = NextResponse.json({ authenticated: false });
  response.cookies.set(SESSION_COOKIE_NAME, "", buildSessionCookieOptions(0));
  return response;
}
