import mongoose from "mongoose";

// Append-only edit history. One document per save of an application, listing
// every field that changed (old value -> new value). Documents can be created
// but never updated or deleted through the app.
const ChangeSchema = new mongoose.Schema(
  {
    field: { type: String, required: true },
    from: { type: String, default: "" },
    to: { type: String, default: "" },
  },
  { _id: false }
);

const AuditLogSchema = new mongoose.Schema(
  {
    application: { type: mongoose.Schema.Types.ObjectId, ref: "Application", index: true },
    appSl: { type: String, index: true }, // Tracking ID at the time
    tempId: String, // Temporary ID at the time
    user: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    userName: String,
    action: { type: String, required: true, index: true },
    changes: { type: [ChangeSchema], default: [] },
    note: String,
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);
AuditLogSchema.index({ createdAt: -1 });

const blocked = function () {
  throw new Error("Audit logs are append-only");
};
AuditLogSchema.pre(
  [
    "updateOne",
    "updateMany",
    "replaceOne",
    "findOneAndUpdate",
    "findOneAndReplace",
    "findOneAndDelete",
    "deleteOne",
    "deleteMany",
  ],
  blocked
);
AuditLogSchema.pre("save", function (next) {
  if (!this.isNew) return next(new Error("Audit logs are append-only"));
  next();
});

export default mongoose.models.AuditLog || mongoose.model("AuditLog", AuditLogSchema);
