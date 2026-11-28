import { NextResponse } from "next/server";

export function ok(data = {}, status = 200) {
  return NextResponse.json(data, { status });
}

export function fail(error, status = 400) {
  return NextResponse.json({ error }, { status });
}

export async function readJson(request) {
  try {
    return await request.json();
  } catch {
    return {};
  }
}
