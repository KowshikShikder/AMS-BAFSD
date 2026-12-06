import mongoose from "mongoose";

const CandidateSchema = new mongoose.Schema(
  {
    tempId: { type: String, required: true, unique: true, trim: true },
    name: String,
    guardianName: String,
    phone: String,
    version: String,
    shift: String,
    class: String,
    category: String,
    dob: Date,
    gender: String,
  },
  { timestamps: true }
);
export default mongoose.models.Candidate || mongoose.model("Candidate", CandidateSchema);