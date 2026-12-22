import { NextResponse } from "next/server";
import dbConnect from "@/lib/dbConnect";
import Notification from "@/models/Notification";
import { getAuthFromRequest } from "@/lib/auth";
import { ROLES } from "@/lib/constants";

async function owner(req) {
  const auth = await getAuthFromRequest(req);
  return auth && auth.role === ROLES.SUPER_ADMIN ? auth : null;
}

// GET /api/notifications?countOnly=1 — Super Admin only
export async function GET(req) {
  try {
    const auth = await owner(req);
    if (!auth) return NextResponse.json({ error: "Not authorized" }, { status: 403 });
    await dbConnect();
    const unread = await Notification.countDocuments({ readBy: { $ne: auth.sub } });
    if (new URL(req.url).searchParams.get("countOnly")) return NextResponse.json({ unread });
    const items = await Notification.find().sort({ createdAt: -1 }).limit(100).lean();
    return NextResponse.json({
      unread,
      items: items.map((n) => ({ ...n, read: (n.readBy || []).map(String).includes(auth.sub) })),
    });
  } catch (err) {
    console.error(err);
    return NextResponse.json({ error: "Failed" }, { status: 500 });
  }
}

// PATCH /api/notifications — mark all as read
export async function PATCH(req) {
  try {
    const auth = await owner(req);
    if (!auth) return NextResponse.json({ error: "Not authorized" }, { status: 403 });
    await dbConnect();
    await Notification.updateMany({ readBy: { $ne: auth.sub } }, { $addToSet: { readBy: auth.sub } });
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error(err);
    return NextResponse.json({ error: "Failed" }, { status: 500 });
  }
}
