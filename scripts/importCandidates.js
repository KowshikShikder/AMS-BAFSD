/* eslint-disable no-console */
// Imports the pre-registration Excel (temporary_id, name, mobile ...) into the
// `candidates` collection so New Entry can auto-fill from a Temporary ID.
//   node scripts/importCandidates.js data/Civil_KG_Applicant_2027.xlsx
// Column ORDER must be: class_id, version_name, shift_name, temporary_id, name_en,
// dob, gender, gurdian_name, mobile, category_name   (row 1 = header)
require("dotenv").config();
const mongoose = require("mongoose");
const ExcelJS = require("exceljs");

const CLASSES = ["KG", "I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X", "XI", "XII"];
const pick = (list, v) =>
  list.find((x) => x.toLowerCase() === String(v || "").trim().toLowerCase()) ||
  String(v || "").trim();
const text = (c) => (c && c.text ? c.text : c ?? "");

async function main() {
  const file = process.argv[2];
  if (!file || !process.env.MONGODB_URI) {
    console.error("Usage: node scripts/importCandidates.js file.xlsx   (MONGODB_URI must be set in .env)");
    process.exit(1);
  }
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.readFile(file);
  const ws = wb.worksheets[0];
  await mongoose.connect(process.env.MONGODB_URI);
  const col = mongoose.connection.collection("candidates");
  await col.createIndex({ tempId: 1 }, { unique: true });
  let n = 0;
  for (let r = 2; r <= ws.rowCount; r++) {
    const row = ws.getRow(r);
    const tempId = String(text(row.getCell(4).value)).trim();
    if (!tempId) continue;
    let phone = String(text(row.getCell(9).value)).replace(/\D/g, "");
    if (phone.length === 10 && phone.startsWith("1")) phone = "0" + phone;
    const dobCell = row.getCell(6).value;
    const doc = {
      tempId,
      name: String(text(row.getCell(5).value)).trim(),
      guardianName: String(text(row.getCell(8).value)).trim(),
      phone,
      version: pick(["Bangla", "English"], text(row.getCell(2).value)),
      shift: pick(["Morning", "Day"], text(row.getCell(3).value)),
      class: pick(CLASSES, text(row.getCell(1).value)),
      category: pick(["Civil", "BAF", "SD", "SEMC", "Navy", "Army"], text(row.getCell(10).value)),
      dob: dobCell instanceof Date ? dobCell : null,
      gender: String(text(row.getCell(7).value)).trim(),
      updatedAt: new Date(),
    };
    await col.updateOne({ tempId }, { $set: doc, $setOnInsert: { createdAt: new Date() } }, { upsert: true });
    n++;
  }
  console.log(`Imported/updated ${n} candidates`);
  process.exit(0);
}
main().catch((e) => {
  console.error(e);
  process.exit(1);
});