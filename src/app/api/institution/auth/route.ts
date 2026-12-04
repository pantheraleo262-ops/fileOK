import { NextResponse } from "next/server";
import { serverStore } from "@/lib/server-store";

export async function POST(request: Request) {
  try {
    const { code } = await request.json();
    if (!code) return NextResponse.json({ authorized: false, message: "Code required." }, { status: 400 });
    const institution = serverStore.validateInstitutionCode(code);
    if (!institution) {
      return NextResponse.json(
        {
          authorized: false,
          message:
            "That code doesn't match any institution — double-check with your admin",
        },
        { status: 401 }
      );
    }
    return NextResponse.json({ authorized: true, institution });
  } catch {
    return NextResponse.json({ authorized: false, message: "Server error." }, { status: 500 });
  }
}
