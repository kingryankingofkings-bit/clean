import {
  Document,
  Packer,
  Paragraph,
  TextRun,
  HeadingLevel,
  AlignmentType,
  PageBreak,
} from "docx";
import JSZip from "jszip";

export interface ExportChapter {
  id: number;
  orderIndex: number;
  title: string;
  manuscript: string;
}

export interface ExportProject {
  id: number;
  title: string;
  authorName?: string | null;
  logline?: string | null;
}

function splitParagraphs(text: string): string[] {
  return text
    .replace(/\r\n/g, "\n")
    .split(/\n\s*\n+/)
    .map((p) => p.trim())
    .filter(Boolean);
}

export async function renderDocxBase64(
  project: ExportProject,
  chapters: ExportChapter[],
): Promise<{ data: string; filename: string }> {
  const children: Paragraph[] = [];

  children.push(
    new Paragraph({
      heading: HeadingLevel.TITLE,
      alignment: AlignmentType.CENTER,
      children: [new TextRun({ text: project.title, bold: true, size: 56 })],
    }),
  );
  if (project.authorName) {
    children.push(
      new Paragraph({
        alignment: AlignmentType.CENTER,
        children: [new TextRun({ text: project.authorName, size: 28 })],
      }),
    );
  }
  if (project.logline) {
    children.push(
      new Paragraph({
        alignment: AlignmentType.CENTER,
        children: [
          new TextRun({ text: project.logline, italics: true, size: 24 }),
        ],
      }),
    );
  }

  const sorted = [...chapters].sort((a, b) => a.orderIndex - b.orderIndex);
  for (const ch of sorted) {
    children.push(
      new Paragraph({ children: [new PageBreak()] }),
      new Paragraph({
        heading: HeadingLevel.HEADING_1,
        alignment: AlignmentType.CENTER,
        children: [
          new TextRun({
            text: `Chapter ${ch.orderIndex + 1}`,
            bold: true,
            size: 36,
          }),
        ],
      }),
      new Paragraph({
        alignment: AlignmentType.CENTER,
        children: [
          new TextRun({ text: ch.title, italics: true, size: 28 }),
        ],
      }),
      new Paragraph({ children: [new TextRun({ text: "" })] }),
    );
    const paragraphs = splitParagraphs(ch.manuscript || "");
    if (paragraphs.length === 0) {
      children.push(
        new Paragraph({
          children: [
            new TextRun({
              text: "(no manuscript yet)",
              italics: true,
              color: "888888",
            }),
          ],
        }),
      );
    } else {
      for (const p of paragraphs) {
        children.push(
          new Paragraph({
            children: [new TextRun({ text: p, size: 24 })],
            spacing: { after: 120 },
          }),
        );
      }
    }
  }

  const doc = new Document({
    creator: project.authorName || "Novel OS",
    title: project.title,
    styles: {
      default: {
        document: {
          run: { font: "Georgia", size: 24 },
        },
      },
    },
    sections: [{ children }],
  });
  const buffer = await Packer.toBuffer(doc);
  return {
    data: Buffer.from(buffer).toString("base64"),
    filename: `${slugify(project.title)}.docx`,
  };
}

function slugify(s: string): string {
  return (
    s
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 60) || "manuscript"
  );
}

function escapeXml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function chapterXhtml(title: string, body: string, num: number): string {
  const paragraphs = splitParagraphs(body);
  const inner = paragraphs.length
    ? paragraphs.map((p) => `<p>${escapeXml(p)}</p>`).join("\n")
    : "<p><em>(no manuscript yet)</em></p>";
  return `<?xml version="1.0" encoding="utf-8"?>
<!DOCTYPE html>
<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops">
<head>
  <meta charset="utf-8" />
  <title>Chapter ${num}: ${escapeXml(title)}</title>
  <link rel="stylesheet" type="text/css" href="style.css" />
</head>
<body>
  <h1 class="chapter-num">Chapter ${num}</h1>
  <h2 class="chapter-title">${escapeXml(title)}</h2>
  ${inner}
</body>
</html>`;
}

export async function renderEpubBase64(
  project: ExportProject,
  chapters: ExportChapter[],
): Promise<{ data: string; filename: string }> {
  const sorted = [...chapters].sort((a, b) => a.orderIndex - b.orderIndex);
  const uuid = `urn:uuid:novel-os-${project.id}-${Date.now()}`;
  const author = project.authorName || "Novel OS";
  const lang = "en";

  const zip = new JSZip();
  zip.file("mimetype", "application/epub+zip", { compression: "STORE" });

  zip.file(
    "META-INF/container.xml",
    `<?xml version="1.0" encoding="UTF-8"?>
<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container">
  <rootfiles>
    <rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/>
  </rootfiles>
</container>`,
  );

  zip.file(
    "OEBPS/style.css",
    `body { font-family: Georgia, serif; line-height: 1.55; margin: 1em; }
h1.chapter-num { text-align: center; font-size: 1.4em; margin-top: 2em; }
h2.chapter-title { text-align: center; font-style: italic; font-weight: normal; margin-bottom: 2em; }
p { text-indent: 1.5em; margin: 0 0 0.4em 0; }
p:first-of-type { text-indent: 0; }`,
  );

  const titlePage = `<?xml version="1.0" encoding="utf-8"?>
<!DOCTYPE html>
<html xmlns="http://www.w3.org/1999/xhtml">
<head><meta charset="utf-8"/><title>${escapeXml(project.title)}</title>
<link rel="stylesheet" type="text/css" href="style.css"/></head>
<body>
  <h1 style="text-align:center;margin-top:30%;">${escapeXml(project.title)}</h1>
  <p style="text-align:center;font-size:1.1em;">${escapeXml(author)}</p>
  ${project.logline ? `<p style="text-align:center;font-style:italic;">${escapeXml(project.logline)}</p>` : ""}
</body>
</html>`;
  zip.file("OEBPS/title.xhtml", titlePage);

  const chapterFiles: Array<{ id: string; href: string; title: string }> = [];
  for (const ch of sorted) {
    const num = ch.orderIndex + 1;
    const id = `chap${num}`;
    const href = `${id}.xhtml`;
    zip.file(`OEBPS/${href}`, chapterXhtml(ch.title, ch.manuscript || "", num));
    chapterFiles.push({ id, href, title: ch.title });
  }

  const navItems = chapterFiles
    .map(
      (c, i) =>
        `<li><a href="${c.href}">Chapter ${i + 1}: ${escapeXml(c.title)}</a></li>`,
    )
    .join("\n      ");
  const nav = `<?xml version="1.0" encoding="utf-8"?>
<!DOCTYPE html>
<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops">
<head><meta charset="utf-8"/><title>Contents</title>
<link rel="stylesheet" type="text/css" href="style.css"/></head>
<body>
  <nav epub:type="toc" id="toc">
    <h1>Contents</h1>
    <ol>
      ${navItems}
    </ol>
  </nav>
</body>
</html>`;
  zip.file("OEBPS/nav.xhtml", nav);

  const manifestItems = [
    `<item id="title" href="title.xhtml" media-type="application/xhtml+xml"/>`,
    `<item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>`,
    `<item id="css" href="style.css" media-type="text/css"/>`,
    ...chapterFiles.map(
      (c) =>
        `<item id="${c.id}" href="${c.href}" media-type="application/xhtml+xml"/>`,
    ),
  ].join("\n    ");
  const spineItems = [
    `<itemref idref="title"/>`,
    `<itemref idref="nav"/>`,
    ...chapterFiles.map((c) => `<itemref idref="${c.id}"/>`),
  ].join("\n    ");

  const opf = `<?xml version="1.0" encoding="utf-8"?>
<package version="3.0" xmlns="http://www.idpf.org/2007/opf" unique-identifier="bookid">
  <metadata xmlns:dc="http://purl.org/dc/elements/1.1/">
    <dc:identifier id="bookid">${escapeXml(uuid)}</dc:identifier>
    <dc:title>${escapeXml(project.title)}</dc:title>
    <dc:creator>${escapeXml(author)}</dc:creator>
    <dc:language>${lang}</dc:language>
    <meta property="dcterms:modified">${new Date().toISOString().replace(/\.\d+Z$/, "Z")}</meta>
  </metadata>
  <manifest>
    ${manifestItems}
  </manifest>
  <spine>
    ${spineItems}
  </spine>
</package>`;
  zip.file("OEBPS/content.opf", opf);

  const buffer = await zip.generateAsync({ type: "nodebuffer" });
  return {
    data: buffer.toString("base64"),
    filename: `${slugify(project.title)}.epub`,
  };
}
