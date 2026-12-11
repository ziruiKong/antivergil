import "../../../assets/pdf.worker.min.mjs";
import * as pdfjs from "../../../assets/pdf.min.mjs";

// Callers keep their own, smaller limits (Plaza 2 MB, Scholar Publish 4 MB); this is the ceiling.
const MAX_PDF_BYTES = 4194304;
const MAX_TEXT_CHARACTERS = 120000;

export class PdfTextError extends Error {
  constructor(message, code) {
    super(message);
    this.name = "PdfTextError";
    this.code = code;
    this.status = 422;
  }
}

export async function extractPdfTextFromBase64(value) {
  if (typeof value !== "string" || !value || value.length > Math.ceil(MAX_PDF_BYTES / 3) * 4 || !/^[a-z0-9+/]+={0,2}$/i.test(value)) {
    throw new PdfTextError("Choose a valid PDF up to 4 MB.", "INVALID_PDF");
  }

  const bytes = Buffer.from(value, "base64");
  if (bytes.length > MAX_PDF_BYTES || bytes.subarray(0, 5).toString() !== "%PDF-") {
    throw new PdfTextError("Choose a valid PDF up to 4 MB.", "INVALID_PDF");
  }

  let document;
  try {
    document = await pdfjs.getDocument({
      data: new Uint8Array(bytes),
      disableFontFace: true,
      useSystemFonts: false,
      isEvalSupported: false,
      useWorkerFetch: false,
    }).promise;

    const parts = [];
    let characterCount = 0;
    for (let pageNumber = 1; pageNumber <= document.numPages; pageNumber += 1) {
      const page = await document.getPage(pageNumber);
      const content = await page.getTextContent();
      const text = content.items
        .map((item) => String(item.str || ""))
        .join(" ")
        .replace(/[ \t]+/g, " ")
        .replace(/\s*\n\s*/g, "\n")
        .trim();
      page.cleanup();
      if (!text) continue;
      characterCount += text.length;
      if (characterCount > MAX_TEXT_CHARACTERS) {
        throw new PdfTextError(
          "This PDF contains too much text for a complete safety review. Upload a smaller document.",
          "PDF_TEXT_TOO_LONG",
        );
      }
      parts.push(text);
    }

    const text = parts.join("\n\n").trim();
    if (text.length < 8) {
      throw new PdfTextError(
        "This PDF has no readable text layer. Scanned or image-only PDFs cannot be reviewed and cannot be uploaded.",
        "PDF_TEXT_UNAVAILABLE",
      );
    }
    return { text, pageCount: document.numPages, characterCount: text.length };
  } catch (error) {
    if (error instanceof PdfTextError) throw error;
    throw new PdfTextError(
      "The PDF text could not be read completely. Try exporting a text-based PDF and upload it again.",
      "PDF_EXTRACTION_FAILED",
    );
  } finally {
    await document?.destroy().catch(() => {});
  }
}
