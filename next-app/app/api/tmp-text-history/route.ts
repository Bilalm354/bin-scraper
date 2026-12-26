import { NextResponse } from "next/server";
import { db } from "@/db";
import { usersTable } from "@/db/schema";
import { normalizeUkPhone } from "@/lib/normalize";

// TEMPORARY, preview only, never merge. Read-only: no SMS, no DB writes.
// Phone numbers are swapped for user IDs before anything is returned.
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const CHANNEL = "1351015880418656368";

type Msg = {
  id: string;
  timestamp: string;
  embeds?: { title?: string; fields?: { name: string; value: string }[] }[];
};

const scrub = (s: string) => s.replace(/\+?\d[\d ]{8,}\d/g, "#");

function safePhone(value: string): string {
  try {
    return normalizeUkPhone(value);
  } catch {
    return value.replace(/\D/g, "");
  }
}

export async function GET(request: Request) {
  if (process.env.VERCEL_ENV !== "preview") {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }
  const source = new URL(request.url).searchParams.get("source");
  const users = await db
    .select({ id: usersTable.id, phone: usersTable.phone })
    .from(usersTable);
  const byPhone = new Map<string, number[]>();
  for (const u of users) {
    const p = safePhone(u.phone);
    byPhone.set(p, [...(byPhone.get(p) ?? []), u.id]);
  }
  const unknown = new Map<string, string>();
  const who = (raw: string) => {
    const p = safePhone(raw);
    const ids = byPhone.get(p);
    if (ids) return ids.join("+");
    if (!unknown.has(p)) unknown.set(p, `unknown-${unknown.size + 1}`);
    return unknown.get(p)!;
  };

  if (source === "voodoo") {
    const url = new URL("https://api.voodoosms.com/report");
    url.searchParams.set("limit", "1000");
    const q = new URL(request.url).searchParams;
    for (const k of ["start", "end", "sent_at"]) {
      const v = q.get(k);
      if (v) url.searchParams.set(k, v);
    }
    const res = await fetch(url, {
      headers: { Authorization: `Bearer ${process.env.VOODOO_SMS_API_KEY}` },
      cache: "no-store",
    });
    const text = await res.text();
    let data: Record<string, unknown>;
    try {
      data = JSON.parse(text);
    } catch {
      return NextResponse.json({ http: res.status, body: scrub(text).slice(0, 300) });
    }
    const list = (Object.values(data).find(Array.isArray) ?? []) as Record<string, unknown>[];
    return NextResponse.json({
      http: res.status,
      rowKeys: list[0] ? Object.keys(list[0]) : [],
      error: list.length ? undefined : scrub(text).slice(0, 300),
      count: list.length,
      rows: list.map((r) => ({
        at: r.sent_at,
        status: r.status,
        sender: scrub(String(r.sender_id ?? "")),
        user: who(String(r.to ?? "")),
      })),
    });
  }

  const auth = { Authorization: `Bot ${process.env.DISCORD_TOKEN}` };
  const base = `https://discord.com/api/v10/channels/${CHANNEL}`;
  const ch = await fetch(base, { headers: auth, cache: "no-store" });
  const channel = (await ch.json()) as { name?: string; message?: string };
  const all: Msg[] = [];
  let before = "";
  for (let i = 0; i < 40; i++) {
    const res = await fetch(
      `${base}/messages?limit=100${before ? `&before=${before}` : ""}`,
      { headers: auth, cache: "no-store" }
    );
    if (!res.ok) {
      return NextResponse.json({ channel: channel.name ?? channel.message, http: res.status, got: all.length });
    }
    const page = (await res.json()) as Msg[];
    all.push(...page);
    if (page.length < 100) break;
    before = page[page.length - 1].id;
  }
  const field = (m: Msg, n: string) =>
    m.embeds?.[0]?.fields?.find((f) => f.name === n)?.value ?? "";
  return NextResponse.json({
    channel: channel.name ?? channel.message,
    count: all.length,
    rows: all.map((m) => ({
      id: m.id,
      at: m.timestamp,
      title: m.embeds?.[0]?.title ?? null,
      user: field(m, "To") ? who(field(m, "To")) : null,
      message: scrub(field(m, "Message")),
    })),
  });
}
