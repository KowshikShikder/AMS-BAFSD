import Notification from "@/models/Notification";
import { STATUS_LABELS } from "@/lib/constants";

// Stores an in-app notification and (optionally) pushes it to Telegram.
// Telegram is enabled only when TELEGRAM_BOT_TOKEN and TELEGRAM_CHAT_ID are set.
// Never throws — a failed notification must not break the Principal's action.
export async function notifyOwner({ type, application, byName, byId, from, to, text }) {
  try {
    await Notification.create({
      type,
      application: application._id,
      appSl: application.appSl,
      applicantName: application.name || application.subject || "",
      byName,
      by: byId,
      from,
      to,
      text: text || "",
    });
  } catch (err) {
    console.error("notify failed", err);
  }

  const token = process.env.TELEGRAM_BOT_TOKEN;
  const chat = process.env.TELEGRAM_CHAT_ID;
  if (!token || !chat) return;
  const who = `${application.name || application.subject || "Application"} (Serial ${application.appSl})`;
  const msg =
    type === "STATUS"
      ? `🔔 ${byName} changed status\n${who}\n${STATUS_LABELS[from] || from} → ${STATUS_LABELS[to] || to}${text ? `\nNote: ${text}` : ""}`
      : `📝 Note from ${byName}\n${who}\n${text}`;
  try {
    await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ chat_id: chat, text: msg }),
    });
  } catch (err) {
    console.error("telegram notify failed", err);
  }
}
