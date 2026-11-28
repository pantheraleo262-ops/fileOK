import { NextResponse } from "next/server";
import { serverStore } from "@/lib/server-store";

export async function GET() {
  const certificates = serverStore.getAllCertificates();
  return NextResponse.json({ certificates, total: certificates.length });
}

export async function POST(request: Request) {
  try {
    const cert = await request.json();
    serverStore.saveCertificate(cert);
    return NextResponse.json({ success: true, certificate: cert });
  } catch {
    return NextResponse.json({ error: "Invalid data." }, { status: 400 });
  }
}
