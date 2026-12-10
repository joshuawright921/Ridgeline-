const fs = require('fs');
const { Document, Packer, Paragraph, TextRun, HeadingLevel, Table, TableRow, TableCell, WidthType, ShadingType,
  AlignmentType, LevelFormat, Header, Footer, PageNumber, BorderStyle, TabStopType } = require('docx');

const md = fs.readFileSync(process.argv[2], 'utf8').split('\n');
const FONT = 'Arial', INK = '1F2933', MUTED = '5B6670', ACCENT = '9A6A12', LINE = 'C9D1D9', HEAD_FILL = 'E8EDF2';
const CONTENT_W = 9360; // US Letter, 1" margins

// inline markdown: **bold**, `code`, [text](link) -> text
function runs(text, base = {}) {
  text = text.replace(/\[([^\]]+)\]\([^)]+\)/g, '$1');
  const out = []; const re = /(\*\*[^*]+\*\*|`[^`]+`|\*[^*]+\*)/g; let last = 0, m;
  while ((m = re.exec(text))) {
    if (m.index > last) out.push(new TextRun({ text: text.slice(last, m.index), font: FONT, ...base }));
    const t = m[0];
    if (t.startsWith('**')) out.push(new TextRun({ text: t.slice(2, -2), bold: true, font: FONT, ...base }));
    else if (t.startsWith('`')) out.push(new TextRun({ text: t.slice(1, -1), font: 'Consolas', size: (base.size || 21) - 1, color: '33414F', shading: { type: ShadingType.CLEAR, fill: 'EEF1F4', color: 'auto' } }));
    else out.push(new TextRun({ text: t.slice(1, -1), italics: true, font: FONT, ...base }));
    last = m.index + t.length;
  }
  if (last < text.length) out.push(new TextRun({ text: text.slice(last), font: FONT, ...base }));
  return out;
}
const border = { style: BorderStyle.SINGLE, size: 4, color: LINE };
const borders = { top: border, bottom: border, left: border, right: border };

function table(rows) {
  const cells = rows.map(r => r.replace(/^\||\|$/g, '').split('|').map(c => c.trim()));
  const header = cells[0], body = cells.slice(2);
  const n = header.length;
  // column widths from content length, clamped
  const lens = header.map((h, i) => Math.max(h.length, ...body.map(r => (r[i] || '').replace(/[*`]/g, '').length)));
  // longest single word in each column sets a floor, so short columns never break words
  const word = header.map((h, i) => Math.max(...[h, ...body.map(r => r[i] || '')].map(t => Math.max(...t.replace(/[*`]/g, '').split(/\s+/).map(w => w.length)))));
  const weights = lens.map(l => Math.max(10, Math.min(l, 60)));
  const tot = weights.reduce((a, b) => a + b, 0);
  let widths = weights.map((w, i) => Math.max(Math.round(CONTENT_W * w / tot), 260 + word[i] * 115));
  const over = widths.reduce((a, b) => a + b, 0) - CONTENT_W;
  if (over > 0) { const flex = widths.map((w, i) => Math.max(0, w - (260 + word[i] * 115))); const ft = flex.reduce((a, b) => a + b, 0) || 1; widths = widths.map((w, i) => Math.round(w - over * flex[i] / ft)); }
  widths[n - 1] += CONTENT_W - widths.reduce((a, b) => a + b, 0);
  const mk = (txt, i, head) => new TableCell({
    width: { size: widths[i], type: WidthType.DXA }, borders,
    shading: head ? { type: ShadingType.CLEAR, fill: HEAD_FILL, color: 'auto' } : undefined,
    margins: { top: 60, bottom: 60, left: 100, right: 100 },
    children: [new Paragraph({ spacing: { before: 0, after: 0 }, children: runs(txt, head ? { bold: true, size: 19, color: INK } : { size: 19, color: INK }) })]
  });
  return new Table({
    width: { size: CONTENT_W, type: WidthType.DXA }, columnWidths: widths,
    rows: [new TableRow({ tableHeader: true, children: header.map((h, i) => mk(h, i, true)) }),
      ...body.map(r => new TableRow({ cantSplit: true, children: header.map((_, i) => mk(r[i] || '', i, false)) }))]
  });
}

const children = [];
const sections = [];
let i = 0;
// Title block from the first lines
const title = md[0].replace(/^#\s*/, '');
children.push(new Paragraph({ spacing: { before: 0, after: 60 }, children: [new TextRun({ text: title, font: FONT, size: 56, bold: true, color: INK })] }));
i = 1;
while (i < md.length && !md[i].startsWith('## ')) {
  const l = md[i].trim();
  if (l && l !== '---') children.push(new Paragraph({ spacing: { after: 120 }, children: runs(l, { size: l.length < 80 ? 26 : 21, color: l.length < 80 ? ACCENT : INK }) }));
  i++;
}
// Contents (static, reliable in every viewer)
const heads = md.filter(l => l.startsWith('## ')).map(l => l.slice(3));
children.push(new Paragraph({ spacing: { before: 240, after: 80 }, border: { bottom: { style: BorderStyle.SINGLE, size: 6, color: LINE, space: 4 } }, children: [new TextRun({ text: 'Contents', font: FONT, size: 24, bold: true, color: INK })] }));
heads.forEach((h, k) => children.push(new Paragraph({ spacing: { before: 0, after: 40 }, indent: { left: 200 }, children: [new TextRun({ text: (k + 1) + '.  ' + h, font: FONT, size: 21, color: INK })] })));

let listCounter = 0, inNumbered = false;
for (; i < md.length; i++) {
  const line = md[i];
  if (line.trim() === '---' || line.trim() === '') { inNumbered = inNumbered && line.trim() === '' ? inNumbered : false; continue; }
  if (line.startsWith('## ')) { children.push(new Paragraph({ heading: HeadingLevel.HEADING_1, children: [new TextRun({ text: line.slice(3), font: FONT })] })); inNumbered = false; continue; }
  if (line.startsWith('### ')) { children.push(new Paragraph({ heading: HeadingLevel.HEADING_2, children: [new TextRun({ text: line.slice(4), font: FONT })] })); continue; }
  if (line.startsWith('```')) {
    const code = []; i++;
    while (i < md.length && !md[i].startsWith('```')) code.push(md[i++]);
    code.forEach((c, k) => children.push(new Paragraph({
      spacing: { before: k ? 0 : 80, after: k === code.length - 1 ? 140 : 0 }, indent: { left: 200 },
      shading: { type: ShadingType.CLEAR, fill: 'F2F4F7', color: 'auto' },
      children: [new TextRun({ text: c || ' ', font: 'Consolas', size: 18, color: '24303C' })] })));
    continue;
  }
  if (line.trim().startsWith('|')) {
    const rows = []; while (i < md.length && md[i].trim().startsWith('|')) rows.push(md[i++].trim()); i--;
    children.push(table(rows)); children.push(new Paragraph({ spacing: { before: 0, after: 80 }, children: [] }));
    continue;
  }
  let m;
  if ((m = /^(\s*)- (.*)$/.exec(line))) {
    const level = Math.min(2, Math.floor(m[1].length / 2));
    children.push(new Paragraph({ numbering: { reference: 'bullets', level }, spacing: { before: 0, after: 60 }, children: runs(m[2], { size: 21, color: INK }) }));
    continue;
  }
  if ((m = /^(\d+)\. (.*)$/.exec(line))) {
    if (!inNumbered) { listCounter++; inNumbered = true; }
    children.push(new Paragraph({ numbering: { reference: 'num' + listCounter, level: 0 }, spacing: { before: 0, after: 60 }, children: runs(m[2], { size: 21, color: INK }) }));
    continue;
  }
  if ((m = /^\s{2,}(\S.*)$/.exec(line))) { // continuation line inside a list item
    children.push(new Paragraph({ indent: { left: 720 }, spacing: { before: 0, after: 60 }, children: runs(m[1], { size: 21, color: INK }) }));
    continue;
  }
  inNumbered = false;
  children.push(new Paragraph({ spacing: { before: 60, after: 120 }, children: runs(line.trim(), { size: 21, color: INK }) }));
}

const numConfigs = [{ reference: 'bullets', levels: [0, 1, 2].map(l => ({ level: l, format: LevelFormat.BULLET, text: ['•', '–', '◦'][l], alignment: AlignmentType.LEFT,
  style: { paragraph: { indent: { left: 360 + l * 360, hanging: 260 } } } })) }];
for (let k = 1; k <= listCounter; k++) numConfigs.push({ reference: 'num' + k, levels: [{ level: 0, format: LevelFormat.DECIMAL, text: '%1.', alignment: AlignmentType.LEFT, style: { paragraph: { indent: { left: 360, hanging: 300 } } } }] });

const marking = process.argv[4] || 'UNCLASSIFIED';
const mark = () => new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: marking, font: FONT, size: 20, bold: true, color: '007A33' })] });
const doc = new Document({
  creator: 'Ridgeline', title: 'Ridgeline user guide', description: 'Ridgeline RF coverage and EW planning: user guide',
  styles: {
    default: { document: { run: { font: FONT, size: 21, color: INK }, paragraph: { spacing: { line: 276 } } } },
    paragraphStyles: [
      { id: 'Heading1', name: 'Heading 1', basedOn: 'Normal', next: 'Normal', quickFormat: true,
        run: { font: FONT, size: 32, bold: true, color: INK },
        paragraph: { spacing: { before: 360, after: 140 }, keepNext: true, keepLines: true, outlineLevel: 0,
          border: { bottom: { style: BorderStyle.SINGLE, size: 6, color: ACCENT, space: 4 } } } },
      { id: 'Heading2', name: 'Heading 2', basedOn: 'Normal', next: 'Normal', quickFormat: true,
        run: { font: FONT, size: 26, bold: true, color: INK }, paragraph: { spacing: { before: 240, after: 100 }, keepNext: true, keepLines: true, outlineLevel: 1 } }
    ]
  },
  numbering: { config: numConfigs },
  sections: [{
    properties: { page: { size: { width: 12240, height: 15840 }, margin: { top: 1440, bottom: 1440, left: 1440, right: 1440, header: 600, footer: 600 } } },
    headers: { default: new Header({ children: [mark()] }) },
    footers: { default: new Footer({ children: [
      new Paragraph({ tabStops: [{ type: TabStopType.RIGHT, position: CONTENT_W }], children: [
        new TextRun({ text: 'Ridgeline user guide', font: FONT, size: 16, color: MUTED }),
        new TextRun({ children: ['\tPage ', PageNumber.CURRENT, ' of ', PageNumber.TOTAL_PAGES], font: FONT, size: 16, color: MUTED })] }),
      mark()] }) },
    children
  }]
});
Packer.toBuffer(doc).then(b => { fs.writeFileSync(process.argv[3], b); console.log('wrote', process.argv[3]); });
