import PDFDocument from "pdfkit";

function safe(v) {
  return (v || "").toString().trim();
}

export function buildResumePdf(resume, outputStream) {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ margin: 50 });
    doc.pipe(outputStream);

    const h = resume.header || {};
    const name = safe(h.name) || "Your Name";

    doc.fontSize(20).text(name, { align: "left" });
    doc.moveDown(0.3);

    const contactLine = [
      safe(h.email),
      safe(h.phone),
      safe(h.location),
      safe(h.links)
    ].filter(Boolean).join("  |  ");

    if (contactLine) doc.fontSize(10).text(contactLine);
    doc.moveDown(1);

    const sections = resume.sections || [];
    for (const s of sections) {
      doc.fontSize(12).text(safe(s.heading), { underline: true });
      doc.moveDown(0.4);

      if (s.type === "paragraph") {
        doc.fontSize(10).text(safe(s.content), { lineGap: 2 });
        doc.moveDown(0.8);
      } else if (s.type === "list") {
        doc.fontSize(10);
        for (const item of (s.items || [])) {
          doc.text("• " + safe(item), { lineGap: 2 });
        }
        doc.moveDown(0.8);
      } else if (s.type === "bullets") {
        doc.fontSize(10);
        for (const blk of (s.items || [])) {
          const title = safe(blk.title);
          const sub = safe(blk.subtitle);
          if (title) doc.fontSize(11).text(title);
          if (sub) doc.fontSize(10).text(sub);
          doc.fontSize(10);
          for (const b of (blk.bullets || [])) {
            doc.text("• " + safe(b), { lineGap: 2 });
          }
          doc.moveDown(0.6);
        }
        doc.moveDown(0.3);
      } else {
        // fallback
        doc.fontSize(10).text(JSON.stringify(s, null, 2));
        doc.moveDown(0.8);
      }
    }

    doc.end();
    outputStream.on("finish", resolve);
    outputStream.on("error", reject);
  });
}
