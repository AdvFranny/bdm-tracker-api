require("dotenv").config();

const express = require("express");
const cors = require("cors");
const { GoogleSpreadsheet } = require("google-spreadsheet");
const { JWT } = require("google-auth-library");

const app = express();
app.use(cors());
app.use(express.json());

const PORT = process.env.PORT || 3000;

const SHEET_DEALS = process.env.SHEET_DEALS_NAME || "Deals";
const SHEET_LOGS = process.env.SHEET_LOGS_NAME || "Logs";

// ---------- Google Sheets Auth ----------

function getServiceAccountAuth() {
  const email = process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL;
  const key = process.env.GOOGLE_PRIVATE_KEY;

  if (!email || !key) {
    throw new Error(
      "Missing GOOGLE_SERVICE_ACCOUNT_EMAIL or GOOGLE_PRIVATE_KEY environment variable."
    );
  }

  return new JWT({
    email,
    // Zeabur stores env vars with literal "\n" — convert to real newlines
    key: key.replace(/\\n/g, "\n"),
    scopes: ["https://www.googleapis.com/auth/spreadsheets"],
  });
}

async function getDoc() {
  const sheetId = process.env.GOOGLE_SHEET_ID;
  if (!sheetId) {
    throw new Error("Missing GOOGLE_SHEET_ID environment variable.");
  }

  const auth = getServiceAccountAuth();
  const doc = new GoogleSpreadsheet(sheetId, auth);
  await doc.loadInfo();
  return doc;
}

function getFollowUpColumnName(sheet) {
  const headers = sheet.headerValues || [];
  if (headers.includes("next_follow_up_date")) return "next_follow_up_date";
  if (headers.includes("next_follow_update_date")) return "next_follow_update_date";
  return "next_follow_up_date";
}

// ---------- GET /api/deals ----------

app.get("/api/deals", async (_req, res) => {
  try {
    const doc = await getDoc();
    const sheet = doc.sheetsByTitle[SHEET_DEALS];

    if (!sheet) {
      return res
        .status(404)
        .json({ success: false, error: `Sheet "${SHEET_DEALS}" not found.` });
    }

    await sheet.loadHeaderRow();
    const rows = await sheet.getRows();

    const deals = rows.map((row) => ({
      id: row.get("id"),
      company: row.get("company"),
      contact_person: row.get("contact_person"),
      owner: row.get("owner"),
      status: row.get("status"),
      next_follow_up_date:
        row.get("next_follow_up_date") || row.get("next_follow_update_date") || "",
      last_note: row.get("last_note"),
    }));

    return res.json(deals);
  } catch (err) {
    console.error("GET /api/deals error:", err);
    return res.status(500).json({ success: false, error: err.message });
  }
});

// ---------- POST /api/update ----------

app.post("/api/update", async (req, res) => {
  try {
    const { id, next_follow_up_date, last_note } = req.body;

    if (id === undefined || id === null) {
      return res
        .status(400)
        .json({ success: false, error: "Missing required field: id" });
    }

    const doc = await getDoc();
    const sheet = doc.sheetsByTitle[SHEET_DEALS];

    if (!sheet) {
      return res
        .status(404)
        .json({ success: false, error: `Sheet "${SHEET_DEALS}" not found.` });
    }

  await sheet.loadHeaderRow();
  const followUpColumn = getFollowUpColumnName(sheet);
    const rows = await sheet.getRows();
    const targetRow = rows.find((r) => String(r.get("id")) === String(id));

    if (!targetRow) {
      return res
        .status(404)
        .json({ success: false, error: `Deal with id ${id} not found.` });
    }

    // Update fields
    if (next_follow_up_date !== undefined) {
      targetRow.set(followUpColumn, next_follow_up_date);
    }
    if (last_note !== undefined) {
      targetRow.set("last_note", last_note);
    }
    await targetRow.save();

    // Append audit log
    await appendLog(doc, id, next_follow_up_date, last_note);

    return res.json({
      success: true,
      message: `Deal ${id} updated successfully.`,
    });
  } catch (err) {
    console.error("POST /api/update error:", err);
    return res.status(500).json({ success: false, error: err.message });
  }
});

// ---------- Audit Log ----------

async function appendLog(doc, dealId, followUpDate, note) {
  let logSheet = doc.sheetsByTitle[SHEET_LOGS];

  if (!logSheet) {
    logSheet = await doc.addSheet({
      title: SHEET_LOGS,
      headerValues: ["timestamp", "deal_id", "next_follow_up_date", "last_note"],
    });
  }

  const timestamp = new Date().toISOString();

  await logSheet.addRow({
    timestamp,
    deal_id: dealId,
    next_follow_up_date: followUpDate || "",
    last_note: note || "",
  });
}

// ---------- Health Check ----------

app.get("/", (_req, res) => {
  res.json({ status: "ok", service: "bdm-tracker-api" });
});

// ---------- Start ----------

app.listen(PORT, () => {
  console.log(`BDM Tracker API running on port ${PORT}`);
});
