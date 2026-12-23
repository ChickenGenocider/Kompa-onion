// Turns rows of text into an Excel file, or into text to paste in Google Sheets.
// A real .xlsx instead of a .csv: Excel would run a cell such as "=…" from a .csv, and spoil phone numbers and codes like 007.
const { crc32 } = require('zlib');

// Files in a zip, uncompressed, which is all that an .xlsx is.
const zip = files => {
  const parts = [], index = [];
  let at = 0;
  for (const [name, text] of Object.entries(files)) {
    const n = Buffer.from(name), d = Buffer.from(text), h = Buffer.alloc(26);
    h.writeUInt16LE(20, 0); // version needed
    h.writeUInt16LE(0x21, 8); // the date, 1 January 1980
    h.writeUInt32LE(crc32(d), 10); h.writeUInt32LE(d.length, 14); h.writeUInt32LE(d.length, 18); h.writeUInt16LE(n.length, 22);
    const place = Buffer.alloc(14);
    place.writeUInt32LE(at, 10);
    index.push(Buffer.from('PK\x01\x02\x14\x00', 'latin1'), h, place, n);
    parts.push(Buffer.from('PK\x03\x04', 'latin1'), h, n, d);
    at += 30 + n.length + d.length;
  }
  const list = Buffer.concat(index), end = Buffer.alloc(22), count = Object.keys(files).length;
  end.write('PK\x05\x06', 'latin1');
  end.writeUInt16LE(count, 8); end.writeUInt16LE(count, 10); end.writeUInt32LE(list.length, 12); end.writeUInt32LE(at, 16);
  return Buffer.concat([...parts, list, end]);
};

// 1200, -3.5, 1,200.50 and 1,20,000 are numbers. 007, long ids and +91… stay as they are written.
const number = s => (/^-?(0|[1-9]\d{0,14}|[1-9]\d{0,2}(,\d{2,3})*,\d{3})(\.\d+)?$/.test(s) && s.replace(/\D/g, '').length <= 15 ? s.replace(/,/g, '') : null);
const safe = s => s.replace(/[^\t\n\r\u0020-\uD7FF\uE000-\uFFFD\u{10000}-\u{10FFFF}]/gu, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const X = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n', NS = 'http://schemas.openxmlformats.org/', MAIN = `${NS}spreadsheetml/2006/main`, REL = `${NS}officeDocument/2006/relationships`;
const xlsx = rows => {
  const cell = s => { const n = number(s); return n === null ? `<c t="inlineStr"><is><t xml:space="preserve">${safe(s)}</t></is></c>` : `<c><v>${n}</v></c>`; };
  const widths = rows[0].map((_, i) => Math.min(60, Math.max(8, ...rows.map(r => r[i].length + 2))));
  return zip({
    '[Content_Types].xml': `${X}<Types xmlns="${NS}package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>`,
    '_rels/.rels': `${X}<Relationships xmlns="${NS}package/2006/relationships"><Relationship Id="rId1" Type="${REL}/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
    'xl/workbook.xml': `${X}<workbook xmlns="${MAIN}" xmlns:r="${REL}"><sheets><sheet name="Table" sheetId="1" r:id="rId1"/></sheets></workbook>`,
    'xl/_rels/workbook.xml.rels': `${X}<Relationships xmlns="${NS}package/2006/relationships"><Relationship Id="rId1" Type="${REL}/worksheet" Target="worksheets/sheet1.xml"/></Relationships>`,
    'xl/worksheets/sheet1.xml': `${X}<worksheet xmlns="${MAIN}"><cols>${widths.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('')}</cols><sheetData>${rows.map(r => `<row>${r.map(cell).join('')}</row>`).join('')}</sheetData></worksheet>`,
  });
};

// For pasting. A leading ' tells Google Sheets that a cell is text, so nothing from the screen runs as a formula.
const paste = rows => rows.map(r => r.map(s => { const t = s.replace(/[\t\r\n]+/g, ' ').trim(); return /^[=+\-@']|^0\d/.test(t) && number(t) === null ? `'${t}` : t; }).join('\t')).join('\n');

module.exports = { xlsx, paste };
