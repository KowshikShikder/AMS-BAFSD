import mongoose from "mongoose";
import Application from "@/models/Application";
import { normalizeText, normalizeMobile, sameName } from "@/lib/textUtils";

function escapeRegex(s) {
  return String(s).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

// Existing applications of the same type with the same Class and Mobile
// (exact) and a Name that matches after normalising / forgiving small typos.
export async function findDuplicates({ type, name, cls, phone, excludeId }) {
  const mobile = normalizeMobile(phone);
  if (!normalizeText(name) || !cls || mobile.key.length < 7) return [];

  const filter = {
    class: String(cls).trim(),
    $or: [{ phoneKey: mobile.key }, { phone: { $regex: `${escapeRegex(mobile.key)}$` } }],
  };
  if (type) filter.type = type;
  if (excludeId && mongoose.isValidObjectId(excludeId)) {
    filter._id = { $ne: new mongoose.Types.ObjectId(excludeId) };
  }

  const candidates = await Application.find(filter)
    .select("name class phone appSl status createdAt enteredBy")
    .limit(100)
    .lean();
  return candidates.filter((d) => sameName(name, d.name)).slice(0, 10);
}

// Every group of existing records that look like the same applicant.
// Read-only: nothing is merged or deleted.
export async function findDuplicateGroups({ enteredBy } = {}) {
  const filter = enteredBy ? { enteredBy: new mongoose.Types.ObjectId(enteredBy) } : {};
  const docs = await Application.find(filter)
    .select("type name class phone appSl status createdAt enteredByName")
    .lean();

  const buckets = new Map();
  for (const d of docs) {
    const key = normalizeMobile(d.phone).key;
    if (!d.class || !normalizeText(d.name) || key.length < 7) continue;
    const k = `${d.type}|${d.class}|${key}`;
    if (!buckets.has(k)) buckets.set(k, []);
    buckets.get(k).push(d);
  }

  const groups = [];
  for (const list of buckets.values()) {
    if (list.length < 2) continue;
    // cluster by similar name (union-find)
    const parent = list.map((_, i) => i);
    const find = (i) => (parent[i] === i ? i : (parent[i] = find(parent[i])));
    for (let i = 0; i < list.length; i++) {
      for (let j = i + 1; j < list.length; j++) {
        if (sameName(list[i].name, list[j].name)) parent[find(i)] = find(j);
      }
    }
    const clusters = new Map();
    list.forEach((d, i) => {
      const r = find(i);
      if (!clusters.has(r)) clusters.set(r, []);
      clusters.get(r).push(d);
    });
    for (const c of clusters.values()) {
      if (c.length >= 2) {
        c.sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt));
        groups.push(c);
      }
    }
  }
  groups.sort((a, b) => b.length - a.length || new Date(b[0].createdAt) - new Date(a[0].createdAt));
  return groups.slice(0, 300);
}
