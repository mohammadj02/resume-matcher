function normalize(text) {
  return (text || "")
    .toLowerCase()
    .replace(/[\u2019']/g, "'")
    .replace(/[^a-z0-9+.#\s-]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

// Basic stopwords (keep small + practical)
const STOP = new Set([
  "the","and","or","to","of","in","for","with","on","at","by","from","as","is","are","was","were","be","been","being",
  "a","an","this","that","these","those","you","your","we","our","they","their","i","me","my",
  "will","can","may","should","must","able","ability","skills","skill","experience","years","year",
  "role","job","work","working","team","teams","company","projects","project","responsible","requirements","preferred",
  "strong","good","great","excellent","including","etc"
]);

// Phrases that matter a lot in JDs
const IMPORTANT_PHRASES = [
  "incident response",
  "digital forensics",
  "threat hunting",
  "vulnerability management",
  "penetration testing",
  "security operations",
  "siem",
  "splunk",
  "microsoft sentinel",
  "aws",
  "azure",
  "gcp",
  "active directory",
  "windows",
  "linux",
  "python",
  "node.js",
  "express",
  "docker",
  "kubernetes",
  "networking",
  "wireshark",
  "nmap",
  "risk assessment",
  "nist",
  "iso 27001",
  "pci dss",
  "hipaa",
  "gdpr",
  "owasp",
  "api security",
  "authentication",
  "oauth",
  "jwt",
  "logging",
  "monitoring",
  "endpoint security"
];

function extractTokens(text) {
  const t = normalize(text);
  const raw = t.split(" ").filter(Boolean);

  const tokens = [];
  for (const w of raw) {
    if (w.length < 3) continue;
    if (STOP.has(w)) continue;
    // keep some tech tokens
    tokens.push(w);
  }
  return tokens;
}

function topCounts(tokens, limit = 30) {
  const map = new Map();
  for (const w of tokens) map.set(w, (map.get(w) || 0) + 1);

  return [...map.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, limit)
    .map(([term, count]) => ({ term, count }));
}

function containsPhrase(hay, phrase) {
  return normalize(hay).includes(normalize(phrase));
}

function scoreMatch(resumeText, jobText, jobTopTerms) {
  const resumeN = normalize(resumeText);
  let hit = 0;
  for (const { term } of jobTopTerms) {
    if (resumeN.includes(term)) hit++;
  }

  // phrase bonus
  let phraseHit = 0;
  for (const p of IMPORTANT_PHRASES) {
    if (containsPhrase(jobText, p) && containsPhrase(resumeText, p)) phraseHit++;
  }

  const base = jobTopTerms.length ? (hit / jobTopTerms.length) : 0;
  const phraseBonus = Math.min(0.20, phraseHit * 0.02); // up to +20%
  const score = Math.max(0, Math.min(1, base + phraseBonus));

  return {
    score,
    hitTerms: hit,
    phraseHit,
    phraseBonus
  };
}

function missingTerms(resumeText, jobText, jobTopTerms) {
  const resumeN = normalize(resumeText);
  const missing = [];
  for (const { term, count } of jobTopTerms) {
    if (!resumeN.includes(term)) missing.push({ term, weight: count });
  }
  // also missing important phrases
  const missingPhrases = IMPORTANT_PHRASES
    .filter(p => containsPhrase(jobText, p) && !containsPhrase(resumeText, p))
    .map(p => ({ phrase: p }));

  return { missing, missingPhrases };
}

function inferBasicSections(resumeText) {
  const t = resumeText || "";
  const has = (re) => re.test(t.toLowerCase());

  return {
    hasSummary: has(/summary|profile|about/i),
    hasSkills: has(/skills|technical skills|core skills/i),
    hasExperience: has(/experience|employment|work history/i),
    hasProjects: has(/projects|project experience/i),
    hasEducation: has(/education|certifications|certification/i),
  };
}

function buildSuggestions(resumeText, jobText, missingObj) {
  const suggestions = [];

  if (missingObj.missingPhrases.length) {
    suggestions.push("Add the missing high-signal phrases (exact wording) in Summary, Skills, or Experience bullets.");
  }
  if (missingObj.missing.length > 10) {
    suggestions.push("Your resume is missing many JD keywords. Add a Skills section and align bullets to the JD.");
  }

  const secs = inferBasicSections(resumeText);
  if (!secs.hasSummary) suggestions.push("Add a 3–4 line Summary with role + strongest matching skills.");
  if (!secs.hasSkills) suggestions.push("Add a Skills section with tools/tech listed as comma-separated keywords (ATS-friendly).");
  if (!secs.hasExperience) suggestions.push("Add at least one Experience section (even projects/internships count).");
  if (!secs.hasProjects) suggestions.push("Add 2–4 Projects with measurable impact and keywords from the JD.");
  if (!secs.hasEducation) suggestions.push("Add Education + Certifications (even ‘in progress’).");

  // quick “format warnings”
  if ((resumeText || "").includes("|") || (resumeText || "").includes("★")) {
    suggestions.push("Avoid fancy symbols/tables. Keep simple text headings for ATS.");
  }

  return suggestions;
}

export function analyzeResumeVsJD(resumeText, jobText) {
  const jobTokens = extractTokens(jobText);
  const resumeTokens = extractTokens(resumeText);

  const jobTop = topCounts(jobTokens, 35);
  const resumeTop = topCounts(resumeTokens, 25);

  const scoring = scoreMatch(resumeText, jobText, jobTop);
  const missingObj = missingTerms(resumeText, jobText, jobTop);
  const suggestions = buildSuggestions(resumeText, jobText, missingObj);

  // simple “keyword overlap” list
  const resumeN = normalize(resumeText);
  const present = jobTop.filter(x => resumeN.includes(x.term)).map(x => x.term);

  return {
    matchScore: Math.round(scoring.score * 100),
    stats: {
      jobTopKeywordsCount: jobTop.length,
      presentKeywordsCount: present.length,
      phraseHit: scoring.phraseHit
    },
    jobTopKeywords: jobTop,
    resumeTopKeywords: resumeTop,
    presentKeywords: present,
    missingKeywords: missingObj.missing.slice(0, 25),
    missingPhrases: missingObj.missingPhrases,
    suggestions
  };
}

function splitLines(text) {
  return (text || "")
    .split(/\r?\n/)
    .map(s => s.trim())
    .filter(Boolean);
}

function pickBestNameLine(lines) {
  // first non-empty line; if looks like email/phone, skip
  for (const l of lines.slice(0, 5)) {
    if (/@/.test(l)) continue;
    if (/\d{3}[-.\s]?\d{3}[-.\s]?\d{4}/.test(l)) continue;
    if (l.length >= 3 && l.length <= 45) return l;
  }
  return "Your Name";
}

function extractContact(lines) {
  const joined = lines.join(" ");
  const email = (joined.match(/[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/i) || [])[0] || "";
  const phone = (joined.match(/(\+?\d{1,2}[\s-]?)?\(?\d{3}\)?[\s.-]?\d{3}[\s.-]?\d{4}/) || [])[0] || "";
  return { email, phone };
}

function buildATSResume(profile, analysis, rawResumeText, rawJobText) {
  const lines = splitLines(rawResumeText);
  const name = profile.name || pickBestNameLine(lines);
  const contact = {
    email: profile.email || extractContact(lines).email,
    phone: profile.phone || extractContact(lines).phone,
    location: profile.location || "",
    links: profile.links || ""
  };

  const topSkills = [
    ...analysis.presentKeywords.slice(0, 12),
    ...analysis.jobTopKeywords.map(x => x.term).slice(0, 12)
  ]
    .map(s => s.toUpperCase() === s ? s : s)
    .filter((v, i, a) => v && a.indexOf(v) === i)
    .slice(0, 18);

  const summary = profile.summary
    || `Focused candidate aligned to this role. Strong match on: ${analysis.presentKeywords.slice(0, 6).join(", ") || "core skills"}.`;

  // Create “tailored bullets” from JD keywords (safe + honest wording)
  const missingTop = analysis.missingKeywords.slice(0, 8).map(x => x.term);
  const bulletBase = analysis.presentKeywords.slice(0, 8);

  const projectBullets = [
    `Implemented features aligned with role needs: ${bulletBase.slice(0, 4).join(", ") || "relevant tools"} (documented and tested).`,
    `Improved reliability and clarity using logging, validation, and structured outputs.`,
    missingTop.length ? `Expanded coverage to include: ${missingTop.slice(0, 4).join(", ")} (as applicable).` : `Matched job requirements with clear, measurable outcomes.`
  ];

  return {
    meta: {
      title: "Tailored ATS Resume",
      generatedAt: new Date().toISOString()
    },
    header: {
      name,
      ...contact
    },
    sections: [
      {
        heading: "SUMMARY",
        type: "paragraph",
        content: summary
      },
      {
        heading: "SKILLS",
        type: "list",
        items: topSkills
      },
      {
        heading: "PROJECTS",
        type: "bullets",
        items: [
          {
            title: profile.projectTitle || "Relevant Project",
            subtitle: profile.projectSubtitle || "",
            bullets: projectBullets
          }
        ]
      },
      {
        heading: "EXPERIENCE",
        type: "bullets",
        items: [
          {
            title: profile.roleTitle || "Role / Experience",
            subtitle: profile.company || "",
            bullets: [
              `Delivered work aligned with the job description using: ${analysis.presentKeywords.slice(0, 6).join(", ") || "relevant skills"}.`,
              `Wrote clear documentation and maintained structured, ATS-friendly formatting.`,
              `Collaborated and communicated progress with stakeholders (as applicable).`
            ]
          }
        ]
      },
      {
        heading: "EDUCATION",
        type: "list",
        items: [
          profile.education || "Education (add your program, school, and dates)"
        ]
      }
    ],
    raw: {
      // stored so user can compare / edit in UI
      jobTopKeywords: analysis.jobTopKeywords.slice(0, 20),
      missingKeywords: analysis.missingKeywords.slice(0, 20),
      missingPhrases: analysis.missingPhrases
    }
  };
}

export function generateTailoredResume(resumeText, jobText, profile = {}) {
  const analysis = analyzeResumeVsJD(resumeText, jobText);
  const resume = buildATSResume(profile, analysis, resumeText, jobText);

  return {
    analysis,
    resume
  };
}
