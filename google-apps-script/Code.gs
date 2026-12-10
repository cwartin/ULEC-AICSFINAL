/**
 * [ULEC AICS FINAL] — Google Sheet backend
 * ─────────────────────────────────────────
 * Submissions land in this Sheet as "pending". You proofread directly in the
 * cells, then change Status to "approved" and the response appears on the site.
 *
 * SETUP (once, ~5 minutes)
 *  1. Create a new Google Sheet (sheets.new). Name it e.g. "AICS submissions".
 *  2. Extensions → Apps Script. Delete the sample code, paste this whole file, Save.
 *  3. In the toolbar function menu pick `setup` → Run. Approve the permissions
 *     (it's your own script; choose Advanced → Go to project if Google warns).
 *     This creates the "Submissions" tab, headers, and the Status dropdown.
 *  4. Deploy → New deployment → type "Web app".
 *       Execute as: Me      Who has access: Anyone
 *     Deploy, then copy the Web app URL (ends in /exec).
 *  5. Paste that URL into config.js → sheetEndpoint.
 *
 * UPDATING from an earlier version: paste this file over the old one, Save,
 * run `setup` once (adds the new rating column headers), then redeploy as below.
 *
 * If you edit this script later: Deploy → Manage deployments → ✎ → Version:
 * "New version" → Deploy (the URL stays the same).
 *
 * REVIEWING
 *  - Edit the Prompt / Response / Credit / Role / Theme cells freely.
 *    In Response, each line becomes its own bullet point (Ctrl/⌘+Enter for a new line in a cell).
 *  - Status: pending → approved (live on site) or rejected (never shown).
 *  - Email, Original response and the consent columns are never sent to the site.
 */

const SHEET_NAME = "Submissions";
const HEADERS = [
  "ID", "Submitted", "Status", "Theme", "Credit", "Role", "Prompt", "Response",
  "Email (private)", "Credit choice", "Name given", "Suggested theme",
  "Consent: publish", "Consent: proofread", "Original response",
  // 1–5 ratings (added later — kept at the end so existing columns don't move)
  "Rating: workflow", "Rating: comfort", "Rating: concern", "Rating: judgment",
];
const RATING_IDS = ["workflow", "comfort", "concern", "judgment"];
const COL = Object.fromEntries(HEADERS.map((h, i) => [h, i]));
const STATUSES = ["pending", "approved", "rejected"];

/* Run once from the editor. */
function setup() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sh = ss.getSheetByName(SHEET_NAME) || ss.insertSheet(SHEET_NAME);
  sh.getRange(1, 1, 1, HEADERS.length).setValues([HEADERS]).setFontWeight("bold");
  sh.setFrozenRows(1);
  const rule = SpreadsheetApp.newDataValidation().requireValueInList(STATUSES, true).build();
  sh.getRange(2, COL["Status"] + 1, sh.getMaxRows() - 1, 1).setDataValidation(rule);
  sh.getRange(2, COL["Response"] + 1, sh.getMaxRows() - 1, 1).setWrap(true);
  sh.setColumnWidth(COL["Prompt"] + 1, 280);
  sh.setColumnWidth(COL["Response"] + 1, 420);
  sh.setColumnWidth(COL["Original response"] + 1, 300);
}

/* ───────── receive a submission ───────── */
function doPost(e) {
  try {
    const d = JSON.parse(e.postData.contents);

    // Bots fill the hidden field; pretend success and store nothing.
    if (d.website) return json({ ok: true });

    const response = clean(d.response, 3000);
    const prompt = clean(d.prompt, 200);
    const mode = ["name", "initials", "anonymous"].includes(d.credit && d.credit.mode) ? d.credit.mode : "anonymous";
    const name = mode === "anonymous" ? "" : clean(d.credit && d.credit.name, 80);
    const consentPublish = d.consent && d.consent.publish === true;
    const consentProofread = d.consent && d.consent.proofread === true;

    if (response.length < 20 || !prompt) return json({ ok: false, error: "invalid" });
    if (!consentPublish || !consentProofread) return json({ ok: false, error: "consent" });

    const row = [];
    row[COL["ID"]] = "r-" + Utilities.getUuid().slice(0, 8);
    row[COL["Submitted"]] = new Date();
    row[COL["Status"]] = "pending";
    row[COL["Theme"]] = clean(d.suggestedTheme, 40);
    row[COL["Credit"]] = defaultCredit(mode, name);
    row[COL["Role"]] = clean(d.role, 80);
    row[COL["Prompt"]] = prompt;
    row[COL["Response"]] = response;
    row[COL["Email (private)"]] = clean(d.email, 120);
    row[COL["Credit choice"]] = mode;
    row[COL["Name given"]] = name;
    row[COL["Suggested theme"]] = clean(d.suggestedTheme, 40);
    row[COL["Consent: publish"]] = consentPublish;
    row[COL["Consent: proofread"]] = consentProofread;
    row[COL["Original response"]] = response;
    RATING_IDS.forEach((id) => {
      const v = Number(d.ratings && d.ratings[id]);
      row[COL["Rating: " + id]] = Number.isInteger(v) && v >= 1 && v <= 5 ? v : "";
    });

    const lock = LockService.getScriptLock();
    lock.waitLock(10000);
    try { sheet().appendRow(row); } finally { lock.releaseLock(); }

    return json({ ok: true });
  } catch (err) {
    return json({ ok: false, error: "server" });
  }
}

/* ───────── serve approved responses to the site ───────── */
function doGet(e) {
  if (!e || !e.parameter || e.parameter.action !== "published") return json({ ok: true });

  const rows = sheet().getDataRange().getValues().slice(1);
  const published = rows
    .filter((r) =>
      String(r[COL["Status"]]).trim().toLowerCase() === "approved" &&
      r[COL["Consent: publish"]] === true && r[COL["Consent: proofread"]] === true)
    .map((r) => ({
      id: String(r[COL["ID"]]),
      credit: String(r[COL["Credit"]] || "Anonymous"),
      role: String(r[COL["Role"]] || ""),
      date: r[COL["Submitted"]] instanceof Date ? r[COL["Submitted"]].toISOString() : String(r[COL["Submitted"]]),
      theme: String(r[COL["Theme"]] || "").trim(),
      prompt: String(r[COL["Prompt"]] || ""),
      points: String(r[COL["Response"]] || "").split(/\n+/).map((s) => s.trim()).filter(Boolean),
      ratings: RATING_IDS.reduce((acc, id) => {
        const v = Number(r[COL["Rating: " + id]]);
        if (v >= 1 && v <= 5) acc[id] = Math.round(v);
        return acc;
      }, {}),
    }));

  return json({ ok: true, responses: published });
}

/* ───────── helpers ───────── */
function sheet() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  return ss.getSheetByName(SHEET_NAME) || (setup(), ss.getSheetByName(SHEET_NAME));
}

function clean(v, max) {
  let s = String(v == null ? "" : v).trim().slice(0, max);
  // Stop text that starts with = + - @ from being run as a spreadsheet formula.
  if (/^[=+\-@]/.test(s)) s = "'" + s;
  return s;
}

function defaultCredit(mode, name) {
  if (mode === "anonymous" || !name) return "Anonymous";
  if (mode === "initials") return name.split(/\s+/).filter(Boolean).map((w) => w[0].toUpperCase() + ".").join("");
  return name;
}

function json(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}
