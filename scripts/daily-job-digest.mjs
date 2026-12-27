#!/usr/bin/env node
/**
 * scripts/daily-job-digest.mjs — Live Dynamic SDE-1 & 2027 Job Scanner & Email Dispatcher
 * 
 * Scans configured Indian tech company boards across Greenhouse, Lever, and Ashby APIs
 * every single day to discover:
 * 
 *  LIST 1: Class of 2027 Passout SDE Jobs (0 Experience Required, Full-Time Only)
 *  LIST 2: Entry-level SDE jobs in India with positive graduate/fresher evidence
 * 
 * Compiles a rich HTML digest and dispatches it via email to the candidate.
 * 
 * Run locally:
 *   npm run digest
 *   node scripts/daily-job-digest.mjs
 */

import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import nodemailer from "nodemailer";
import { loadPortals, scanAllLiveJobs } from "./daily-job-scan.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(__dirname, "..");
const TODAY = new Date().toISOString().split("T")[0];

// Candidate & Email Config
const RECIPIENT_EMAIL = process.env.RECIPIENT_EMAIL || "vivekck7404@gmail.com";
const SMTP_USER = process.env.EMAIL_USER || process.env.SMTP_USER || "";
const SMTP_PASS = process.env.EMAIL_PASS || process.env.SMTP_PASS || "";
const SMTP_HOST = process.env.SMTP_HOST || "smtp.gmail.com";
const SMTP_PORT = parseInt(process.env.SMTP_PORT || "465", 10);

console.log("\n================================================================================");
console.log(" 🛰️  CAREER-OPS-INDIA: LIVE DYNAMIC SDE-1 & 2027 JOB SCANNER");
console.log("================================================================================\n");
console.log(`📅 Date: ${TODAY}`);
console.log(`👤 Candidate: Vivek C.K. (IIT Ropar, Class of 2027)`);
console.log(`📬 Recipient: ${RECIPIENT_EMAIL}\n`);

// ─────────────────────────────────────────────────────────────────────────────
// Load 265+ Portals from portals/india.yml
// ─────────────────────────────────────────────────────────────────────────────
function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[c]);
}

function buildHtmlDigest(list2027, list0Exp, stats) {
  const renderCard = (job, color) => `
    <div style="background:#ffffff; border:1px solid #e2e8f0; border-left:4px solid ${color}; border-radius:8px; padding:16px 20px; margin-bottom:14px; box-shadow:0 1px 3px rgba(0,0,0,0.05);">
      <div style="display:flex; justify-content:space-between; align-items:flex-start; margin-bottom:6px;">
        <div>
          <span style="font-size:16px; font-weight:700; color:#1e293b;">${escapeHtml(job.role)}</span>
          <div style="font-size:14px; font-weight:600; color:#475569; margin-top:2px;">${escapeHtml(job.company)}</div>
        </div>
        <span style="font-size:11px; font-weight:700; padding:3px 8px; border-radius:12px; background:${job.status.includes('LIVE') ? '#dcfce7; color:#15803d;' : '#fef3c7; color:#b45309;'}">${escapeHtml(job.status)}</span>
      </div>
      <div style="font-size:13px; color:#64748b; margin-bottom:10px;">
        📍 <strong>${escapeHtml(job.location)}</strong> &nbsp;|&nbsp; 💰 <strong>${escapeHtml(job.salary)}</strong> &nbsp;|&nbsp; 🎯 <strong>${escapeHtml(job.experience)}</strong>
      </div>
      <p style="font-size:13px; color:#334155; line-height:1.5; margin:0 0 12px 0;">${escapeHtml(job.description)}</p>
      <div style="display:flex; justify-content:space-between; align-items:center;">
        <div style="display:flex; gap:6px; flex-wrap:wrap;">
          ${(job.tags || []).map(t => `<span style="font-size:11px; background:#f1f5f9; color:#475569; padding:2px 8px; border-radius:4px; font-family:monospace;">${escapeHtml(t)}</span>`).join(" ")}
        </div>
        <a href="${escapeHtml(job.url)}" target="_blank" style="display:inline-block; background:${color}; color:#ffffff; font-size:12px; font-weight:600; text-decoration:none; padding:6px 14px; border-radius:6px;">Apply Now &rarr;</a>
      </div>
    </div>
  `;

  return `
  <!DOCTYPE html>
  <html>
  <head>
    <meta charset="utf-8">
    <title>Daily SDE Job Digest</title>
  </head>
  <body style="font-family:-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; background:#f8fafc; margin:0; padding:24px; color:#1e293b;">
    <div style="max-width:760px; margin:0 auto; background:#ffffff; border-radius:12px; border:1px solid #e2e8f0; overflow:hidden;">
      
      <!-- Header -->
      <div style="background:linear-gradient(135deg, #1e293b 0%, #0f172a 100%); padding:28px 24px; color:#ffffff;">
        <div style="font-size:12px; text-transform:uppercase; letter-spacing:1px; color:#94a3b8; font-weight:700;">Career-Ops India &bull; Live ATS Crawler</div>
        <h1 style="font-size:24px; font-weight:800; margin:8px 0 4px 0; color:#ffffff;">🎯 Daily SDE Opportunities Digest</h1>
        <p style="font-size:14px; color:#cbd5e1; margin:0;">Target: Class of 2027 Graduates &amp; Entry-Level SDE Roles (Verified from live employer ATS feeds)</p>
      </div>

      <!-- Quick Metrics -->
<p style="padding:10px 24px;">ATS coverage: ${stats.succeeded}/${stats.attempted} boards responded; ${stats.failed} unavailable. Only active ATS results are counted. No salary is assumed. Unavailable boards are not checked.</p>
      <div style="display:grid; grid-template-columns:1fr 1fr; background:#f1f5f9; border-bottom:1px solid #e2e8f0; padding:12px 24px;">
        <div style="font-size:13px; color:#475569;">
          <strong>Date:</strong> ${TODAY} | <strong>Candidate:</strong> Vivek C.K. (IIT Ropar)
        </div>
        <div style="font-size:13px; color:#475569; text-align:right;">
          <strong>2027 Roles:</strong> ${list2027.length} &nbsp;|&nbsp; <strong>Entry-Level Roles:</strong> ${list0Exp.length}
        </div>
      </div>

      <div style="padding:24px;">
        
        <!-- SECTION 1: 2027 Passout SDE Jobs -->
        <div style="margin-bottom:32px;">
          <div style="display:flex; align-items:center; margin-bottom:16px;">
            <div style="background:#2563eb; color:#ffffff; width:28px; height:28px; border-radius:6px; display:inline-flex; align-items:center; justify-content:center; font-weight:700; font-size:14px; margin-right:10px;">1</div>
            <div>
              <h2 style="font-size:18px; font-weight:700; margin:0; color:#1e293b;">Class of 2027 Passout SDE Jobs (${list2027.length})</h2>
              <span style="font-size:12px; color:#64748b;">Explicit 2027 graduate intake &bull; No mandatory prior experience found</span>
            </div>
          </div>
          ${list2027.map(j => renderCard(j, "#2563eb")).join("")}
        </div>

        <hr style="border:none; border-top:1px solid #e2e8f0; margin:28px 0;" />

        <!-- SECTION 2: 0-Experience SDE Jobs -->
        <div style="margin-bottom:24px;">
          <div style="display:flex; align-items:center; margin-bottom:16px;">
            <div style="background:#059669; color:#ffffff; width:28px; height:28px; border-radius:6px; display:inline-flex; align-items:center; justify-content:center; font-weight:700; font-size:14px; margin-right:10px;">2</div>
            <div>
              <h2 style="font-size:18px; font-weight:700; margin:0; color:#1e293b;">Entry-Level SDE Jobs in India (check start date) (${list0Exp.length})</h2>
              <span style="font-size:12px; color:#64748b;">Positive fresher/graduate evidence &bull; no mandatory prior experience found &bull; confirm graduation eligibility</span>
            </div>
          </div>
          ${list0Exp.map(j => renderCard(j, "#059669")).join("")}
        </div>

      </div>

      <!-- Footer -->
      <div style="background:#f8fafc; border-top:1px solid #e2e8f0; padding:16px 24px; text-align:center; font-size:12px; color:#94a3b8;">
        Sent automatically by <strong>career-ops-india</strong> scheduled daily agent.<br/>
        To trigger anytime on demand, run: <code style="background:#e2e8f0; padding:2px 6px; border-radius:4px; color:#334155;">npm run digest</code>
      </div>

    </div>
  </body>
  </html>
  `;
}

function buildTextDigest(list2027, list0Exp, stats) {
  let text = `================================================================================\n`;
  text += `🎯 CAREER-OPS-INDIA: DAILY SDE OPPORTUNITIES DIGEST (${TODAY})\n`;
  text += `================================================================================\n\n`;

  text += `[LIST 1: CLASS OF 2027 SDE JOBS (NO MANDATORY PRIOR EXPERIENCE FOUND) - ${list2027.length} FOUND]\n`;
  text += `--------------------------------------------------------------------------------\n`;
  text += `ATS coverage: ${stats.succeeded}/${stats.attempted} boards responded; ${stats.failed} unavailable.\n\n`;
  list2027.forEach((j, i) => {
    text += `${i + 1}. [${j.company}] ${j.role}\n`;
    text += `   Status: ${j.status} | CTC: ${j.salary}\n`;
    text += `   Location: ${j.location} | Exp: ${j.experience}\n`;
    text += `   Apply: ${j.url}\n\n`;
  });

  text += `\n[LIST 2: ENTRY-LEVEL SDE JOBS IN INDIA (CHECK START DATE) - ${list0Exp.length} FOUND]\n`;
  text += `--------------------------------------------------------------------------------\n`;
  list0Exp.forEach((j, i) => {
    text += `${i + 1}. [${j.company}] ${j.role}\n`;
    text += `   Status: ${j.status} | CTC: ${j.salary}\n`;
    text += `   Location: ${j.location} | Exp: ${j.experience}\n`;
    text += `   Apply: ${j.url}\n\n`;
  });

  return text;
}

// ─────────────────────────────────────────────────────────────────────────────
// Execution
// ─────────────────────────────────────────────────────────────────────────────
async function main() {
  const dryRun = process.argv.includes("--dry-run");
  const { list2027Jobs, list0ExpJobs, stats, reasons } = await scanAllLiveJobs({portals: loadPortals(ROOT)});
  console.log("ATS coverage:", JSON.stringify(stats));
  console.log("Excluded:", JSON.stringify(reasons));
  if (!stats.succeeded) throw new Error("No ATS boards responded; refusing to send a misleading empty digest.");

  console.log(`\n📊 Scan Results:`);
  console.log(`   - List 1 (2027 Passout SDE): ${list2027Jobs.length} opportunities`);
  console.log(`   - List 2 (Entry-Level SDE in India): ${list0ExpJobs.length} opportunities\n`);

  const htmlContent = buildHtmlDigest(list2027Jobs, list0ExpJobs, stats);
  const textContent = buildTextDigest(list2027Jobs, list0ExpJobs, stats);
  if (dryRun) { console.log(textContent); return; }

  // Save local artifacts
  fs.mkdirSync(path.join(ROOT, "output"), { recursive: true });
  fs.writeFileSync(path.join(ROOT, "output/latest_daily_digest.html"), htmlContent);
  fs.writeFileSync(path.join(ROOT, "output/latest_daily_digest.md"), textContent);
  console.log(`💾 Saved artifacts to:`);
  console.log(`   - output/latest_daily_digest.html`);
  console.log(`   - output/latest_daily_digest.md\n`);

  console.log(textContent);

  // Send Email if SMTP configured
  const cleanUser = (process.env.EMAIL_USER || process.env.SMTP_USER || "").trim();
  const cleanPass = (process.env.EMAIL_PASS || process.env.SMTP_PASS || "").replace(/\s+/g, "");

  if (!cleanUser || !cleanPass) {
    if (process.env.CI) {
      console.error("\n❌ CRITICAL: EMAIL_USER or EMAIL_PASS is missing or empty in GitHub Secrets!");
      console.error("   Ensure your repository has these secrets added under:");
      console.error("   Repo -> Settings -> Secrets and variables -> Actions\n");
      process.exit(1);
    }
    console.log("ℹ️  SMTP credentials (EMAIL_USER / EMAIL_PASS) not detected in environment.");
    console.log("   -> Email delivery skipped. Artifacts saved locally.\n");
    return;
  }

  console.log(`🚀 Dispatching email via Gmail to ${RECIPIENT_EMAIL}...`);

  const transporter = nodemailer.createTransport({
    service: "gmail",
    auth: {
      user: cleanUser,
      pass: cleanPass
    }
  });

  try {
    const info = await transporter.sendMail({
      from: `"Career-Ops SDE Watcher" <${cleanUser}>`,
      to: RECIPIENT_EMAIL,
      subject: `🎯 Daily SDE Opportunities (${TODAY}): ${list2027Jobs.length} for 2027 & ${list0ExpJobs.length} Entry-Level SDE`,
      text: textContent,
      html: htmlContent
    });

    console.log(`\n✅ Email successfully sent! Message ID: ${info.messageId}`);
    console.log(`📬 Delivered to: ${RECIPIENT_EMAIL}`);
  } catch (err) {
    console.error(`\n❌ Failed to send email via SMTP: ${err.message}`);
    if (process.env.CI) {
      process.exit(1);
    }
  }
}

main().catch(err => {
  console.error("Fatal error:", err);
  process.exit(1);
});

