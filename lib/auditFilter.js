// Shared filter builder: ?from=YYYY-MM-DD&to=YYYY-MM-DD&user=<text>&action=<CODE>&q=<serial/temp id>
export function buildAuditFilter(searchParams) {
  const f = {};
  const from = searchParams.get("from");
  const to = searchParams.get("to");
  if (from || to) {
    f.createdAt = {};
    if (from) f.createdAt.$gte = new Date(`${from}T00:00:00+06:00`); // Dhaka day
    if (to) f.createdAt.$lte = new Date(`${to}T23:59:59.999+06:00`);
  }
  const user = (searchParams.get("user") || "").trim();
  if (user) f.userName = { $regex: user.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), $options: "i" };
  const action = searchParams.get("action");
  if (action) f.action = action;
  const q = (searchParams.get("q") || "").trim();
  if (q) {
    const rx = new RegExp(`^${q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`, "i");
    f.$or = [{ appSl: rx }, { tempId: rx }];
  }
  return f;
}
