const $ = (id) => document.getElementById(id);

/* =========================
   ELEMENTS
========================= */
const resumeTextEl = $("resumeText");
const jobTextEl = $("jobText");

const analyzeBtn = $("analyzeBtn");
const generateBtn = $("generateBtn");
const downloadPdfBtn = $("downloadPdfBtn");
const copyBtn = $("copyBtn");

const statusEl = $("status");
const matchScoreEl = $("matchScore");
const foundCountEl = $("foundCount");
const phraseHitEl = $("phraseHit");

const missingKeywordsEl = $("missingKeywords");
const missingPhrasesEl = $("missingPhrases");
const suggestionsEl = $("suggestions");
const resumeOutEl = $("resumeJson");

const resumeCountEl = $("resumeCount");
const jobCountEl = $("jobCount");
const outCountEl = $("outCount");

const toneSelect = $("toneSelect");
const bulletSelect = $("bulletSelect");
const senioritySelect = $("senioritySelect");

const themeToggle = $("themeToggle");

/* =========================
   THEME
========================= */
function setTheme(theme) {
  document.documentElement.setAttribute("data-theme", theme);
  localStorage.setItem("theme", theme);

  const isLight = theme === "light";
  themeToggle.querySelector(".icon").textContent = isLight ? "☼" : "☾";
  themeToggle.querySelector(".text").textContent = isLight ? "Light" : "Dark";
}

(function initTheme() {
  const saved = localStorage.getItem("theme");
  if (saved === "light" || saved === "dark") {
    setTheme(saved);
  } else {
    // default to system preference
    const prefersLight = window.matchMedia && window.matchMedia("(prefers-color-scheme: light)").matches;
    setTheme(prefersLight ? "light" : "dark");
  }
})();

themeToggle.addEventListener("click", () => {
  const current = document.documentElement.getAttribute("data-theme") || "dark";
  setTheme(current === "dark" ? "light" : "dark");
});

/* =========================
   HELPERS
========================= */
function setStatus(msg) {
  statusEl.textContent = msg || "";
}

function renderList(ul, items, mapFn) {
  ul.innerHTML = "";
  (items || []).forEach((it) => {
    const li = document.createElement("li");
    li.textContent = mapFn ? mapFn(it) : String(it);
    ul.appendChild(li);
  });
}

function setBusy(isBusy, msg) {
  analyzeBtn.disabled = isBusy;
  generateBtn.disabled = isBusy;
  if (msg) setStatus(msg);
}

async function postJSON(url, body) {
  const r = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body)
  });

  const text = await r.text();
  let data = {};
  try { data = JSON.parse(text); } catch { data = { raw: text }; }

  if (!r.ok) {
    const msg = (data?.error || "Request failed") + (data?.details ? " :: " + data.details : "");
    throw new Error(msg);
  }
  return data;
}

function updateCounts() {
  resumeCountEl.textContent = `${(resumeTextEl.value || "").length} chars`;
  jobCountEl.textContent = `${(jobTextEl.value || "").length} chars`;
  outCountEl.textContent = `${(resumeOutEl.value || "").length} chars`;
}

function autoGrow(el) {
  el.style.height = "auto";
  el.style.height = Math.min(el.scrollHeight, 900) + "px";
}

[resumeTextEl, jobTextEl, resumeOutEl].forEach((el) => {
  el.addEventListener("input", () => {
    updateCounts();
    autoGrow(el);
  });
});

updateCounts();

/* =========================
   ANALYZE
========================= */
analyzeBtn.addEventListener("click", async () => {
  try {
    downloadPdfBtn.disabled = true;
    copyBtn.disabled = true;

    const resumeText = resumeTextEl.value.trim();
    const jobText = jobTextEl.value.trim();
    if (!resumeText || !jobText) throw new Error("Please paste both resume and job description.");

    setBusy(true, "Analyzing keywords...");

    const result = await postJSON("api/analyze", { resumeText, jobText });

    matchScoreEl.textContent = result.matchScore ?? "-";
    foundCountEl.textContent = result.stats?.presentKeywordsCount ?? "-";
    phraseHitEl.textContent = result.stats?.phraseHit ?? "-";

    renderList(missingKeywordsEl, result.missingKeywords, (x) => x.term);
    renderList(missingPhrasesEl, result.missingPhrases, (x) => x.phrase);
    renderList(suggestionsEl, result.suggestions);

    setStatus("Analysis complete.");
  } catch (e) {
    setStatus("Error: " + e.message);
  } finally {
    setBusy(false);
  }
});

/* =========================
   GENERATE (AI)
========================= */
generateBtn.addEventListener("click", async () => {
  try {
    downloadPdfBtn.disabled = true;
    copyBtn.disabled = true;

    const resumeText = resumeTextEl.value.trim();
    const jobText = jobTextEl.value.trim();
    if (!resumeText || !jobText) throw new Error("Please paste both resume and job description.");

    setBusy(true, "Generating AI resume... (this can take a few seconds)");

    // 1) Analyze
    const analysis = await postJSON("api/analyze", { resumeText, jobText });

    // Update results UI too
    matchScoreEl.textContent = analysis.matchScore ?? "-";
    foundCountEl.textContent = analysis.stats?.presentKeywordsCount ?? "-";
    phraseHitEl.textContent = analysis.stats?.phraseHit ?? "-";
    renderList(missingKeywordsEl, analysis.missingKeywords, (x) => x.term);
    renderList(missingPhrasesEl, analysis.missingPhrases, (x) => x.phrase);
    renderList(suggestionsEl, analysis.suggestions);

    // 2) AI rewrite
    const ai = await postJSON("api/ai-rewrite", {
      resumeText,
      jobText,
      analysis,
      options: {
        tone: toneSelect.value,
        bulletLength: bulletSelect.value,
        seniority: senioritySelect.value
      }
    });

    // 3) Show output
    resumeOutEl.value = ai.rewritten || "";
    updateCounts();
    autoGrow(resumeOutEl);

    downloadPdfBtn.disabled = false;
    copyBtn.disabled = false;

    setStatus("AI resume generated. You can edit it and download PDF.");
  } catch (e) {
    setStatus("Error: " + e.message);
  } finally {
    setBusy(false);
  }
});

/* =========================
   COPY
========================= */
copyBtn.addEventListener("click", async () => {
  try {
    const text = (resumeOutEl.value || "").trim();
    if (!text) throw new Error("Nothing to copy yet.");
    await navigator.clipboard.writeText(text);
    setStatus("Copied ✅");
  } catch (e) {
    setStatus("Error: " + e.message);
  }
});

/* =========================
   DOWNLOAD PDF (TEXT → PDF)
========================= */
downloadPdfBtn.addEventListener("click", async () => {
  try {
    const text = (resumeOutEl.value || "").trim();
    if (!text) throw new Error("No generated resume text to export.");

    setBusy(true, "Building PDF...");

    const r = await fetch("api/pdf-text", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text })
    });

    if (!r.ok) {
      const t = await r.text();
      let err = {};
      try { err = JSON.parse(t); } catch { err = { raw: t }; }
      throw new Error((err?.error || "PDF failed") + (err?.details ? " :: " + err.details : ""));
    }

    const blob = await r.blob();
    const url = URL.createObjectURL(blob);

    const a = document.createElement("a");
    a.href = url;
    a.download = "resume.pdf";
    document.body.appendChild(a);
    a.click();
    a.remove();

    URL.revokeObjectURL(url);
    setStatus("PDF downloaded ✅");
  } catch (e) {
    setStatus("Error: " + e.message);
  } finally {
    setBusy(false);
  }
});
