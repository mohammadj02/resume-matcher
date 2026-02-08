import PDFDocument from "pdfkit";

function isAllCapsHeader(line) {
  const t = (line || "").trim();
  if (!t) return false;
  if (t.length > 30) return false;
  // letters/spaces/& only, and must contain at least one letter
  if (!/^[A-Z0-9 &/-]+$/.test(t)) return false;
  return /[A-Z]/.test(t);
}

export function buildPlainTextResumePdf(text, outputStream) {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ margin: 50, size: "LETTER" });
    doc.pipe(outputStream);

    const lines = (text || "").replace(/\r\n/g, "\n").split("\n");

    let isFirstNonEmpty = true;

    for (let raw of lines) {
      const line = (raw ?? "").toString();

      // keep blank lines as spacing
      if (!line.trim()) {
        doc.moveDown(0.4);
        continue;
      }

      // First line as Name (big)
      if (isFirstNonEmpty) {
        doc.font("Helvetica-Bold").fontSize(20).text(line.trim());
        doc.moveDown(0.6);
        isFirstNonEmpty = false;
        continue;
      }

      // Section headers (ALL CAPS)
      if (isAllCapsHeader(line.trim())) {
        doc.moveDown(0.2);
        doc.font("Helvetica-Bold").fontSize(12).text(line.trim(), { underline: true });
        doc.moveDown(0.35);
        continue;
      }

      // Bullets
      const trimmed = line.trim();
      const isBullet = trimmed.startsWith("- ") || trimmed.startsWith("• ") || trimmed.startsWith("* ");
      if (isBullet) {
        const bulletText = trimmed.replace(/^(-|•|\*)\s+/, "");
        doc.font("Helvetica").fontSize(10).text("• " + bulletText, {
          indent: 12,
          lineGap: 2
        });
        continue;
      }

      // Normal lines
      doc.font("Helvetica").fontSize(10).text(line, { lineGap: 2 });
    }

    doc.end();
    outputStream.on("finish", resolve);
    outputStream.on("error", reject);
  });
}
