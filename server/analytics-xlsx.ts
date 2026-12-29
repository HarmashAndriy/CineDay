import type { AnalyticsBreakdownItem, QuarterlyAnalyticsReport } from "../app/analytics-types";

type Cell = {
  value?: string | number;
  formula?: string;
  cachedValue?: number;
  style?: number;
};

type SheetRow = {
  cells: Array<Cell | null>;
  height?: number;
};

type WorksheetOptions = {
  rows: SheetRow[];
  widths: number[];
  merges?: string[];
  autoFilter?: string;
  freezeAtRow?: number;
  selected?: boolean;
};

const XML_HEADER = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';

function escapeXml(value: string) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;");
}

function columnName(index: number) {
  let value = index + 1;
  let result = "";
  while (value > 0) {
    const remainder = (value - 1) % 26;
    result = String.fromCharCode(65 + remainder) + result;
    value = Math.floor((value - 1) / 26);
  }
  return result;
}

function excelDate(value: string) {
  return Math.round((Date.parse(`${value}T00:00:00Z`) - Date.UTC(1899, 11, 30)) / 86_400_000);
}

function cellXml(cell: Cell | null, rowIndex: number, columnIndex: number) {
  if (!cell) return "";
  const reference = `${columnName(columnIndex)}${rowIndex}`;
  const style = cell.style !== undefined ? ` s="${cell.style}"` : "";
  if (cell.formula) {
    return `<c r="${reference}"${style}><f>${escapeXml(cell.formula)}</f><v>${cell.cachedValue ?? 0}</v></c>`;
  }
  if (typeof cell.value === "number") {
    return `<c r="${reference}"${style}><v>${cell.value}</v></c>`;
  }
  const value = cell.value ?? "";
  return `<c r="${reference}"${style} t="inlineStr"><is><t xml:space="preserve">${escapeXml(value)}</t></is></c>`;
}

function worksheetXml({ rows, widths, merges = [], autoFilter, freezeAtRow, selected = false }: WorksheetOptions) {
  const lastColumn = columnName(Math.max(0, widths.length - 1));
  const lastRow = Math.max(1, rows.length);
  const sheetViewAttributes = [
    'showGridLines="0"',
    'workbookViewId="0"',
    ...(selected ? ['tabSelected="1"'] : []),
  ].join(" ");
  const pane = freezeAtRow
    ? `<pane ySplit="${freezeAtRow}" topLeftCell="A${freezeAtRow + 1}" activePane="bottomLeft" state="frozen"/>`
    : "";
  const columnXml = widths.map((width, index) => (
    `<col min="${index + 1}" max="${index + 1}" width="${width}" customWidth="1"/>`
  )).join("");
  const rowsXml = rows.map((row, rowOffset) => {
    const rowIndex = rowOffset + 1;
    const height = row.height ? ` ht="${row.height}" customHeight="1"` : "";
    return `<row r="${rowIndex}"${height}>${row.cells.map((cell, columnIndex) => cellXml(cell, rowIndex, columnIndex)).join("")}</row>`;
  }).join("");
  const mergeXml = merges.length > 0
    ? `<mergeCells count="${merges.length}">${merges.map((range) => `<mergeCell ref="${range}"/>`).join("")}</mergeCells>`
    : "";

  return `${XML_HEADER}<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><dimension ref="A1:${lastColumn}${lastRow}"/><sheetViews><sheetView ${sheetViewAttributes}>${pane}</sheetView></sheetViews><sheetFormatPr defaultRowHeight="18"/><cols>${columnXml}</cols><sheetData>${rowsXml}</sheetData>${mergeXml}${autoFilter ? `<autoFilter ref="${autoFilter}"/>` : ""}<pageMargins left="0.35" right="0.35" top="0.55" bottom="0.55" header="0.2" footer="0.2"/><pageSetup orientation="landscape" fitToWidth="1" fitToHeight="0"/></worksheet>`;
}

function overviewRows(report: QuarterlyAnalyticsReport) {
  const firstDailyRow = 5;
  const lastDailyRow = Math.max(firstDailyRow, firstDailyRow + report.daily.length - 1);
  const activeDays = report.daily.filter((day) => day.pageviews > 0).length;
  const period = `${report.startDate} — ${report.endDate}`;

  return {
    rows: [
      { height: 34, cells: [{ value: `CineDay · квартальний звіт · Q${report.quarter} ${report.year}`, style: 1 }, null, null, null, null] },
      { height: 22, cells: [{ value: "Анонімна активність сайту без IP, імен чи контактних даних", style: 2 }, null, null, null, null] },
      { height: 10, cells: [] },
      { height: 24, cells: [{ value: "Ключові показники", style: 3 }, null, null, null, null] },
      { height: 27, cells: [{ value: "Унікальні відвідувачі", style: 4 }, { value: report.summary.visitors, style: 5 }, null, { value: "Медіана активної сесії", style: 4 }, { value: report.summary.medianSessionSeconds / 86_400, style: 6 }] },
      { height: 27, cells: [{ value: "Перегляди сторінок", style: 4 }, { formula: `SUM('По днях'!C${firstDailyRow}:C${lastDailyRow})`, cachedValue: report.summary.pageviews, style: 5 }, null, { value: "Середня активна сесія", style: 4 }, { value: report.summary.averageSessionSeconds / 86_400, style: 6 }] },
      { height: 27, cells: [{ value: "Сесії", style: 4 }, { formula: `SUM('По днях'!D${firstDailyRow}:D${lastDailyRow})`, cachedValue: report.summary.sessions, style: 5 }, null, { value: "Залучені сесії", style: 4 }, { value: report.summary.engagedSessionsPercent / 100, style: 7 }] },
      { height: 27, cells: [{ value: "Сумарний активний час", style: 4 }, { formula: `SUM('По днях'!E${firstDailyRow}:E${lastDailyRow})`, cachedValue: report.summary.activeSeconds / 86_400, style: 6 }, null, { value: "Днів з активністю", style: 4 }, { formula: `COUNTIF('По днях'!C${firstDailyRow}:C${lastDailyRow},">0")`, cachedValue: activeDays, style: 5 }] },
      { height: 12, cells: [] },
      { height: 24, cells: [{ value: "Про звіт", style: 3 }, null, null, null, null] },
      { cells: [{ value: "Період", style: 4 }, { value: period, style: 9 }, null, null, null] },
      { cells: [{ value: "Сформовано", style: 4 }, { value: new Date(report.generatedAt).toLocaleString("uk-UA", { timeZone: "Europe/Warsaw" }), style: 9 }, null, null, null] },
      { height: 34, cells: [{ value: "Примітка: один “відвідувач” — це один браузер. Залучена сесія має щонайменше 10 секунд активності або 2 перегляди сторінок.", style: 15 }, null, null, null, null] },
      { height: 24, cells: [{ value: "Переходи до бронювання", style: 4 }, { value: report.summary.bookingClicks ?? 0, style: 5 }] },
    ] satisfies SheetRow[],
    merges: ["A1:E1", "A2:E2", "A4:E4", "A10:E10", "B11:E11", "B12:E12", "A13:E13"],
  };
}

function dailyRows(report: QuarterlyAnalyticsReport) {
  const rows: SheetRow[] = [
    { height: 34, cells: [{ value: `Активність по днях · Q${report.quarter} ${report.year}`, style: 1 }, null, null, null, null, null] },
    { height: 22, cells: [{ value: `${report.startDate} — ${report.endDate}`, style: 2 }, null, null, null, null, null] },
    { height: 10, cells: [] },
    { height: 25, cells: [
      { value: "Дата", style: 8 },
      { value: "Відвідувачі", style: 8 },
      { value: "Перегляди", style: 8 },
      { value: "Сесії", style: 8 },
      { value: "Активний час", style: 8 },
      { value: "Переглядів / відвідувача", style: 8 },
    ] },
  ];

  report.daily.forEach((day, index) => {
    const rowNumber = index + 5;
    rows.push({ cells: [
      { value: excelDate(day.date), style: 11 },
      { value: day.visitors, style: 10 },
      { value: day.pageviews, style: 10 },
      { value: day.sessions, style: 10 },
      { value: day.activeSeconds / 86_400, style: 12 },
      { formula: `IFERROR(C${rowNumber}/B${rowNumber},0)`, cachedValue: day.visitors > 0 ? day.pageviews / day.visitors : 0, style: 13 },
    ] });
  });

  const firstDataRow = 5;
  const lastDataRow = Math.max(firstDataRow, rows.length);
  rows.push({ height: 25, cells: [
    { value: "РАЗОМ / СЕРЕДНЄ", style: 14 },
    { value: "—", style: 14 },
    { formula: `SUM(C${firstDataRow}:C${lastDataRow})`, cachedValue: report.summary.pageviews, style: 10 },
    { formula: `SUM(D${firstDataRow}:D${lastDataRow})`, cachedValue: report.summary.sessions, style: 10 },
    { formula: `SUM(E${firstDataRow}:E${lastDataRow})`, cachedValue: report.summary.activeSeconds / 86_400, style: 12 },
    { formula: `IFERROR(C${lastDataRow + 1}/SUM(B${firstDataRow}:B${lastDataRow}),0)`, cachedValue: report.daily.reduce((total, day) => total + day.visitors, 0) > 0 ? report.summary.pageviews / report.daily.reduce((total, day) => total + day.visitors, 0) : 0, style: 13 },
  ] });

  return {
    rows,
    merges: ["A1:F1", "A2:F2"],
    autoFilter: `A4:F${lastDataRow}`,
  };
}

function breakdownRows(report: QuarterlyAnalyticsReport) {
  const rows: SheetRow[] = [
    { height: 34, cells: [{ value: `Розподіли активності · Q${report.quarter} ${report.year}`, style: 1 }, null, null] },
    { height: 22, cells: [{ value: "Усі значення базуються на переглядах сторінок", style: 2 }, null, null] },
    { height: 10, cells: [] },
  ];
  const merges = ["A1:C1", "A2:C2"];
  const groups: Array<[string, AnalyticsBreakdownItem[]]> = [
    ["Популярні сторінки", report.breakdowns.pages],
    ["Мови", report.breakdowns.languages],
    ["Міста", report.breakdowns.cities],
    ["Пристрої", report.breakdowns.devices],
    ["Джерела переходів", report.breakdowns.referrers],
    ["Години переглядів", report.breakdowns.hours],
  ];

  for (const [title, items] of groups) {
    const sectionRow = rows.length + 1;
    rows.push({ height: 24, cells: [{ value: title, style: 14 }, null, null] });
    merges.push(`A${sectionRow}:C${sectionRow}`);
    rows.push({ height: 23, cells: [
      { value: "Значення", style: 8 },
      { value: "Перегляди", style: 8 },
      { value: "Частка", style: 8 },
    ] });

    const total = items.reduce((sum, item) => sum + item.value, 0);
    if (items.length === 0) {
      rows.push({ cells: [{ value: "Даних за цей період немає", style: 15 }, null, null] });
      merges.push(`A${rows.length}:C${rows.length}`);
    } else {
      const firstItemRow = rows.length + 1;
      items.forEach((item, index) => {
        const rowNumber = firstItemRow + index;
        rows.push({ cells: [
          { value: item.label, style: 9 },
          { value: item.value, style: 10 },
          { formula: `IFERROR(B${rowNumber}/SUM(B${firstItemRow}:B${firstItemRow + items.length - 1}),0)`, cachedValue: total > 0 ? item.value / total : 0, style: 7 },
        ] });
      });
    }
    rows.push({ height: 9, cells: [] });
  }

  return { rows, merges };
}

function stylesXml() {
  return `${XML_HEADER}<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><numFmts count="3"><numFmt numFmtId="164" formatCode="yyyy-mm-dd"/><numFmt numFmtId="165" formatCode="[h]:mm:ss"/><numFmt numFmtId="166" formatCode="0.00"/></numFmts><fonts count="8"><font><sz val="11"/><color rgb="FF162B45"/><name val="Calibri"/><family val="2"/></font><font><b/><sz val="20"/><color rgb="FF0B376D"/><name val="Georgia"/><family val="1"/></font><font><sz val="10"/><color rgb="FF66788C"/><name val="Calibri"/><family val="2"/></font><font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/><family val="2"/></font><font><b/><sz val="10"/><color rgb="FF0B376D"/><name val="Calibri"/><family val="2"/></font><font><b/><sz val="16"/><color rgb="FF0B376D"/><name val="Calibri"/><family val="2"/></font><font><i/><sz val="10"/><color rgb="FF66788C"/><name val="Calibri"/><family val="2"/></font><font><sz val="10"/><color rgb="FF162B45"/><name val="Calibri"/><family val="2"/></font></fonts><fills count="5"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF0B376D"/><bgColor indexed="64"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FFDCE7F1"/><bgColor indexed="64"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FFF4F7FA"/><bgColor indexed="64"/></patternFill></fill></fills><borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border><border><left/><right/><top/><bottom style="thin"><color rgb="FFDCE7F1"/></bottom><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="16"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1" applyAlignment="1"><alignment vertical="center"/></xf><xf numFmtId="0" fontId="2" fillId="0" borderId="0" xfId="0" applyFont="1"/><xf numFmtId="0" fontId="3" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1" applyAlignment="1"><alignment vertical="center"/></xf><xf numFmtId="0" fontId="4" fillId="3" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment vertical="center"/></xf><xf numFmtId="3" fontId="5" fillId="0" borderId="1" xfId="0" applyFont="1" applyNumberFormat="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf><xf numFmtId="165" fontId="5" fillId="0" borderId="1" xfId="0" applyFont="1" applyNumberFormat="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf><xf numFmtId="10" fontId="5" fillId="0" borderId="1" xfId="0" applyFont="1" applyNumberFormat="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf><xf numFmtId="0" fontId="3" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf><xf numFmtId="0" fontId="7" fillId="0" borderId="1" xfId="0" applyFont="1" applyBorder="1" applyAlignment="1"><alignment vertical="center"/></xf><xf numFmtId="3" fontId="7" fillId="0" borderId="1" xfId="0" applyFont="1" applyNumberFormat="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf><xf numFmtId="164" fontId="7" fillId="0" borderId="1" xfId="0" applyFont="1" applyNumberFormat="1" applyBorder="1" applyAlignment="1"><alignment vertical="center"/></xf><xf numFmtId="165" fontId="7" fillId="0" borderId="1" xfId="0" applyFont="1" applyNumberFormat="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf><xf numFmtId="166" fontId="7" fillId="0" borderId="1" xfId="0" applyFont="1" applyNumberFormat="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf><xf numFmtId="0" fontId="4" fillId="3" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment vertical="center"/></xf><xf numFmtId="0" fontId="6" fillId="4" borderId="0" xfId="0" applyFont="1" applyFill="1" applyAlignment="1"><alignment vertical="center" wrapText="1"/></xf></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`;
}

const CRC_TABLE = Array.from({ length: 256 }, (_, index) => {
  let crc = index;
  for (let bit = 0; bit < 8; bit += 1) crc = (crc & 1) ? (0xedb88320 ^ (crc >>> 1)) : (crc >>> 1);
  return crc >>> 0;
});

function crc32(value: Uint8Array) {
  let crc = 0xffffffff;
  for (const byte of value) crc = CRC_TABLE[(crc ^ byte) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

function zip(entries: Array<{ name: string; data: string }>, timestamp: Date) {
  const localParts: Buffer[] = [];
  const centralParts: Buffer[] = [];
  let offset = 0;
  const year = Math.max(1980, timestamp.getUTCFullYear());
  const dosDate = ((year - 1980) << 9) | ((timestamp.getUTCMonth() + 1) << 5) | timestamp.getUTCDate();
  const dosTime = (timestamp.getUTCHours() << 11) | (timestamp.getUTCMinutes() << 5) | Math.floor(timestamp.getUTCSeconds() / 2);

  for (const entry of entries) {
    const name = Buffer.from(entry.name, "utf8");
    const data = Buffer.from(entry.data, "utf8");
    const checksum = crc32(data);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0x0800, 6);
    local.writeUInt16LE(0, 8);
    local.writeUInt16LE(dosTime, 10);
    local.writeUInt16LE(dosDate, 12);
    local.writeUInt32LE(checksum, 14);
    local.writeUInt32LE(data.length, 18);
    local.writeUInt32LE(data.length, 22);
    local.writeUInt16LE(name.length, 26);
    local.writeUInt16LE(0, 28);
    localParts.push(local, name, data);

    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(20, 4);
    central.writeUInt16LE(20, 6);
    central.writeUInt16LE(0x0800, 8);
    central.writeUInt16LE(0, 10);
    central.writeUInt16LE(dosTime, 12);
    central.writeUInt16LE(dosDate, 14);
    central.writeUInt32LE(checksum, 16);
    central.writeUInt32LE(data.length, 20);
    central.writeUInt32LE(data.length, 24);
    central.writeUInt16LE(name.length, 28);
    central.writeUInt16LE(0, 30);
    central.writeUInt16LE(0, 32);
    central.writeUInt16LE(0, 34);
    central.writeUInt16LE(0, 36);
    central.writeUInt32LE(0, 38);
    central.writeUInt32LE(offset, 42);
    centralParts.push(central, name);
    offset += local.length + name.length + data.length;
  }

  const centralDirectory = Buffer.concat(centralParts);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(0, 4);
  end.writeUInt16LE(0, 6);
  end.writeUInt16LE(entries.length, 8);
  end.writeUInt16LE(entries.length, 10);
  end.writeUInt32LE(centralDirectory.length, 12);
  end.writeUInt32LE(offset, 16);
  end.writeUInt16LE(0, 20);
  return Buffer.concat([...localParts, centralDirectory, end]);
}

export function buildQuarterlyAnalyticsXlsx(report: QuarterlyAnalyticsReport) {
  const overview = overviewRows(report);
  const daily = dailyRows(report);
  const breakdowns = breakdownRows(report);
  const generatedAt = new Date(report.generatedAt);
  const entries = [
    {
      name: "[Content_Types].xml",
      data: `${XML_HEADER}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/worksheets/sheet2.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/worksheets/sheet3.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/><Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/><Override PartName="/docProps/app.xml" ContentType="application/vnd.openxmlformats-officedocument.extended-properties+xml"/></Types>`,
    },
    {
      name: "_rels/.rels",
      data: `${XML_HEADER}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/><Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/extended-properties" Target="docProps/app.xml"/></Relationships>`,
    },
    {
      name: "docProps/core.xml",
      data: `${XML_HEADER}<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><dc:title>CineDay · квартальний звіт Q${report.quarter} ${report.year}</dc:title><dc:creator>CineDay Analytics</dc:creator><cp:lastModifiedBy>CineDay Analytics</cp:lastModifiedBy><dcterms:created xsi:type="dcterms:W3CDTF">${generatedAt.toISOString()}</dcterms:created><dcterms:modified xsi:type="dcterms:W3CDTF">${generatedAt.toISOString()}</dcterms:modified></cp:coreProperties>`,
    },
    {
      name: "docProps/app.xml",
      data: `${XML_HEADER}<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties" xmlns:vt="http://schemas.openxmlformats.org/officeDocument/2006/docPropsVTypes"><Application>CineDay</Application><Company>CineDay</Company><TitlesOfParts><vt:vector size="3" baseType="lpstr"><vt:lpstr>Огляд</vt:lpstr><vt:lpstr>По днях</vt:lpstr><vt:lpstr>Розподіли</vt:lpstr></vt:vector></TitlesOfParts></Properties>`,
    },
    {
      name: "xl/workbook.xml",
      data: `${XML_HEADER}<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><bookViews><workbookView xWindow="0" yWindow="0" windowWidth="24000" windowHeight="15000"/></bookViews><sheets><sheet name="Огляд" sheetId="1" r:id="rId1"/><sheet name="По днях" sheetId="2" r:id="rId2"/><sheet name="Розподіли" sheetId="3" r:id="rId3"/></sheets><calcPr calcId="191029" calcMode="auto" fullCalcOnLoad="1" forceFullCalc="1"/></workbook>`,
    },
    {
      name: "xl/_rels/workbook.xml.rels",
      data: `${XML_HEADER}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet2.xml"/><Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet3.xml"/><Relationship Id="rId4" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`,
    },
    { name: "xl/styles.xml", data: stylesXml() },
    { name: "xl/worksheets/sheet1.xml", data: worksheetXml({ rows: overview.rows, widths: [28, 18, 4, 29, 18], merges: overview.merges, selected: true }) },
    { name: "xl/worksheets/sheet2.xml", data: worksheetXml({ rows: daily.rows, widths: [14, 16, 16, 13, 18, 27], merges: daily.merges, autoFilter: daily.autoFilter, freezeAtRow: 4 }) },
    { name: "xl/worksheets/sheet3.xml", data: worksheetXml({ rows: breakdowns.rows, widths: [34, 18, 16], merges: breakdowns.merges, freezeAtRow: 3 }) },
  ];

  return zip(entries, generatedAt);
}
