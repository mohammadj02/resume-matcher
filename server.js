import express from "express";
import path from "path";
import { fileURLToPath } from "url";
import dotenv from "dotenv";

import { analyzeResumeVsJD } from "./utils/analyze.js";
import { buildResumePdf } from "./utils/pdf.js";
import { buildPlainTextResumePdf } from "./utils/pdfText.js";
import { rewriteResumeWithAI } from "./utils/aiRewrite.js";

dotenv.config();

const app = express();
app.use(express.json({ limit: "6mb" }));

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

app.use(express.static(path.join(__dirname, "public")));

app.get("/health", (req, res) => res.json({ ok: true }));

/* ===========================
   ANALYZE (rules-based)
=========================== */
app.post("/api/analyze", (req, res) => {
  try {
    const { resumeText, jobText } = req.body || {};
    if (!resumeText || !jobText) {
      return res.status(400).json({ error: "resumeText and jobText are required" });
    }

    const result = analyzeResumeVsJD(resumeText, jobText);
    return res.json(result);
  } catch (e) {
    console.error("ANALYZE ERROR:", e);
    return res.status(500).json({
      error: "Analyze failed",
      details: String(e?.stack || e?.message || e)
    });
  }
});

/* ===========================
   AI REWRITE (GPT backend)
=========================== */
app.post("/api/ai-rewrite", async (req, res) => {
  try {
    const { resumeText, jobText, analysis, options } = req.body || {};

    if (!resumeText || !jobText || !analysis) {
      return res.status(400).json({ error: "Missing required fields: resumeText, jobText, analysis" });
    }

    const rewritten = await rewriteResumeWithAI({
      resumeText,
      jobText,
      analysis,
      options: options || {
        tone: "Professional",
        bulletLength: "Medium",
        seniority: "Mid-level"
      }
    });

    return res.json({ rewritten });
  } catch (e) {
    console.error("AI REWRITE ERROR:", e);
    return res.status(500).json({
      error: "AI rewrite failed",
      details: String(e?.stack || e?.message || e)
    });
  }
});

/* ===========================
   PDF (structured resume JSON)
   (kept for later, if you use it)
=========================== */
app.post("/api/pdf", async (req, res) => {
  try {
    const { resume } = req.body || {};
    if (!resume || !resume.sections) {
      return res.status(400).json({ error: "resume object is required (with sections)" });
    }

    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", 'attachment; filename="resume.pdf"');

    await buildResumePdf(resume, res);
  } catch (e) {
    console.error("PDF ERROR:", e);
    return res.status(500).json({
      error: "PDF failed",
      details: String(e?.stack || e?.message || e)
    });
  }
});

/* ===========================
   PDF (plain text → PDF)
   Used by the new UI download button
=========================== */
app.post("/api/pdf-text", async (req, res) => {
  try {
    const { text } = req.body || {};
    if (!text || !String(text).trim()) {
      return res.status(400).json({ error: "text is required" });
    }

    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", 'attachment; filename="resume.pdf"');

    await buildPlainTextResumePdf(String(text), res);
  } catch (e) {
    console.error("PDF-TEXT ERROR:", e);
    return res.status(500).json({
      error: "PDF text failed",
      details: String(e?.stack || e?.message || e)
    });
  }
});

/* ===========================
   SAFETY NET
=========================== */
process.on("uncaughtException", (err) => console.error("UNCAUGHT:", err));
process.on("unhandledRejection", (err) => console.error("UNHANDLED:", err));

const PORT = process.env.PORT || 4010;
app.listen(PORT, "127.0.0.1", () => {
  console.log(`Resume Matcher running on http://localhost:${PORT}`);
});
