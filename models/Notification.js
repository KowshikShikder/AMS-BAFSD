import mongoose from "mongoose";

// In-app notifications for the owner (Super Admin): Principal status changes and notes.
const NotificationSchema = new mongoose.Schema(
  {
    type: { type: String, enum: ["STATUS", "NOTE"], required: true },
    application: { type: mongoose.Schema.Types.ObjectId, ref: "Application" },
    appSl: String,
    applicantName: String,
    byName: String,
    by: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    from: String,
    to: String,
    text: String, // the note / instruction
    readBy: [{ type: mongoose.Schema.Types.ObjectId }],
  },
  { timestamps: true }
);
NotificationSchema.index({ createdAt: -1 });

export default mongoose.models.Notification || mongoose.model("Notification", NotificationSchema);
