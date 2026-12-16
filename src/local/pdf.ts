import { jsPDF } from "jspdf";
import type { Recipe } from "@shared/types";

export function buildCookbookPdfBlob(
  recipes: Recipe[],
  options: { title?: string; subtitle?: string; includeImages?: boolean }
): Blob {
  const doc = new jsPDF({ unit: "pt", format: "letter" });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 52;
  const maxWidth = pageWidth - margin * 2;

  const bookTitle = options.title?.trim() || "My Personal Cookbook";
  const bookSubtitle =
    options.subtitle?.trim() ||
    `${recipes.length} Recipe${recipes.length === 1 ? "" : "s"} • Generated offline by Edible-ish`;

  let y = margin;
  const ensureSpace = (needed: number) => {
    if (y + needed > pageHeight - margin) {
      doc.addPage();
      y = margin;
    }
  };

  const writeWrapped = (
    text: string,
    fontSize: number,
    style: "normal" | "bold" | "italic" = "normal",
    color: [number, number, number] = [41, 37, 36],
    lineHeight = fontSize * 1.38
  ) => {
    doc.setFont("helvetica", style);
    doc.setFontSize(fontSize);
    doc.setTextColor(...color);
    const lines = doc.splitTextToSize(text, maxWidth) as string[];
    for (const line of lines) {
      ensureSpace(lineHeight);
      doc.text(line, margin, y);
      y += lineHeight;
    }
  };

  // Cover & TOC when > 1 recipe
  if (recipes.length > 1) {
    y = 180;
    doc.setFont("helvetica", "bold");
    doc.setFontSize(26);
    doc.setTextColor(28, 25, 23);
    doc.text(bookTitle, pageWidth / 2, y, { align: "center" });
    y += 28;
    doc.setFont("helvetica", "normal");
    doc.setFontSize(12);
    doc.setTextColor(87, 83, 78);
    doc.text(bookSubtitle, pageWidth / 2, y, { align: "center" });
    y += 50;

    writeWrapped("Table of Contents", 14, "bold", [21, 128, 61]);
    y += 6;
    recipes.forEach((r, idx) => {
      writeWrapped(`${idx + 1}. ${r.title}`, 11, "normal", [41, 37, 36]);
    });
  }

  recipes.forEach((recipe, idx) => {
    if (recipes.length > 1 || idx > 0) {
      doc.addPage();
      y = margin;
    }

    writeWrapped(recipe.title, 20, "bold", [28, 25, 23], 26);

    const metaBits = [
      recipe.yield && `Servings: ${recipe.yield}`,
      recipe.prepTime && `Prep: ${recipe.prepTime}`,
      recipe.cookTime && `Cook: ${recipe.cookTime}`,
      recipe.totalTime && `Total: ${recipe.totalTime}`,
      recipe.source && `Source: ${recipe.source}`,
    ].filter(Boolean);

    if (metaBits.length > 0) {
      writeWrapped(metaBits.join("  •  "), 10, "normal", [87, 83, 78], 14);
    }

    if (recipe.labels.length > 0) {
      writeWrapped(
        `Tags: ${recipe.labels.map((l) => l.title).join(", ")}`,
        9.5,
        "italic",
        [21, 128, 61],
        14
      );
    }

    if (recipe.description) {
      y += 6;
      writeWrapped(recipe.description, 11, "normal", [41, 37, 36]);
    }

    if (options.includeImages !== false && recipe.images.length > 0) {
      const img = recipe.images[0];
      if (img.startsWith("data:image/")) {
        try {
          const imgType = img.startsWith("data:image/png") ? "PNG" : "JPEG";
          ensureSpace(175);
          y += 8;
          doc.addImage(img, imgType, margin, y, 240, 160);
          y += 172;
        } catch {
          // ignore unsupported image
        }
      }
    }

    y += 10;
    writeWrapped("Ingredients", 13, "bold", [21, 128, 61], 18);
    y += 4;
    const ingLines = recipe.ingredients
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    for (const line of ingLines) {
      if (line.startsWith("[") || line.startsWith("#")) {
        y += 4;
        writeWrapped(line.replace(/^\[|\]$|^#+\s*/g, ""), 11, "bold", [28, 25, 23]);
      } else {
        writeWrapped(`•  ${line}`, 10.5, "normal", [41, 37, 36]);
      }
    }

    y += 10;
    writeWrapped("Instructions", 13, "bold", [21, 128, 61], 18);
    y += 4;
    const stepLines = recipe.instructions
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    let stepNum = 1;
    for (const line of stepLines) {
      if (line.startsWith("[") || line.startsWith("#")) {
        y += 4;
        writeWrapped(line.replace(/^\[|\]$|^#+\s*/g, ""), 11, "bold", [28, 25, 23]);
      } else {
        writeWrapped(`${stepNum}. ${line}`, 10.5, "normal", [41, 37, 36]);
        y += 3;
        stepNum++;
      }
    }

    if (recipe.notes.trim()) {
      y += 10;
      writeWrapped("Notes", 12, "bold", [21, 128, 61], 16);
      writeWrapped(recipe.notes, 10, "normal", [68, 64, 60]);
    }

    if ((recipe.nutrition || "").trim()) {
      y += 10;
      writeWrapped("Nutrition", 12, "bold", [21, 128, 61], 16);
      writeWrapped(recipe.nutrition || "", 10, "normal", [68, 64, 60]);
    }
  });

  return doc.output("blob");
}
