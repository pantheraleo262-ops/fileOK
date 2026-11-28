import { NextResponse } from "next/server";
import { serverStore } from "@/lib/server-store";

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const result = serverStore.verifyDocument(body);
    return NextResponse.json(result);
  } catch {
    return NextResponse.json({ status: "NOT_FOUND", message: "Invalid request." }, { status: 400 });
  }
}
