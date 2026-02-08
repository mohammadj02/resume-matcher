import dotenv from "dotenv";
import OpenAI from "openai";

// force-load env variables here
dotenv.config();

if (!process.env.OPENAI_API_KEY) {
  throw new Error("OPENAI_API_KEY is not set. Check your .env file.");
}

const client = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY
});

export async function rewriteResumeWithAI({
  resumeText,
  jobText,
  analysis,
  options
}) {
  const prompt = `
You are a senior technical recruiter and ATS optimization expert.

GOAL:
Rewrite the user's resume to better match the job description.

STRICT RULES:
- DO NOT invent experience.
- DO NOT change company names, titles, or dates.
- Improve wording, clarity, metrics, and impact.
- Insert missing keywords naturally.
- ATS-friendly plain text only.
- No tables, icons, emojis, or graphics.

STYLE SETTINGS:
- Tone: ${options.tone}
- Bullet Length: ${options.bulletLength}
- Seniority Level: ${options.seniority}

MISSING KEYWORDS:
${analysis.missingKeywords.map(k => k.term).join(", ")}

USER RESUME:
${resumeText}

JOB DESCRIPTION:
${jobText}

OUTPUT:
Return ONLY the rewritten resume in clean plain text.
`;

  const response = await client.chat.completions.create({
    model: "gpt-4o",
    temperature: 0.35,
    max_tokens: 1800,
    messages: [
      { role: "system", content: "You write professional ATS-optimized resumes." },
      { role: "user", content: prompt }
    ]
  });

  return response.choices[0].message.content.trim();
}
