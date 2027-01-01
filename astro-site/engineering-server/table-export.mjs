import ExcelJS from 'exceljs';
import { text } from 'node:stream/consumers';

const { dated, rows, calculations } = JSON.parse(await text(process.stdin));
if (!Array.isArray(rows) || !rows.length || rows.length > 10000) throw new Error('Invalid row count');

const workbook = new ExcelJS.Workbook();
const sheet = workbook.addWorksheet(calculations ? 'Расчёты' : 'Таблица', {
  views: [{ showGridLines: false }],
});
const headers = calculations
  ? ['Название расчёта', 'Исходные данные', 'Формула', 'Подстановка и расчёт', 'Итог']
  : [dated ? 'Дата' : 'Строка', 'Текст', 'Страницы'];
const widths = calculations ? [2, 32, 48, 45, 50, 24] : [2, 16, 76, 16];
widths.forEach((width, index) => { sheet.getColumn(index + 1).width = width; });
sheet.getCell('B2').value = calculations ? 'Ведомость строительных расчётов' : 'Текст документа';
sheet.getCell('B2').font = { bold: true };
headers.forEach((header, index) => {
  const cell = sheet.getRow(4).getCell(index + 2);
  cell.value = header;
  cell.font = { bold: true, color: { argb: 'FFFFFFFF' } };
  cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: calculations ? 'FF14624D' : 'FF0052A5' } };
});

const literal = value => String(value ?? '').slice(0, 32000);
rows.forEach((row, index) => {
  const body = literal(row.text);
  const date = /^\d{4}-\d{2}-\d{2}$/.test(row.date) ? new Date(row.date + 'T00:00:00Z') : null;
  const values = calculations
    ? [literal(row.title), body, literal(row.formula), literal(row.calculation), literal(row.result)]
    : [dated ? (date && Number.isFinite(date.getTime()) ? date : null) : index + 1, body, literal(row.pages)];
  const line = sheet.getRow(index + 5);
  values.forEach((value, column) => {
    const cell = line.getCell(column + 2);
    cell.value = value;
    cell.alignment = { vertical: 'top', wrapText: true };
    if (dated && !calculations && column === 0) cell.numFmt = 'dd.mm.yyyy';
    if (calculations && column === values.length - 1) {
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFEAF3ED' } };
      cell.font = { bold: true, color: { argb: 'FF0E4939' } };
    }
  });
  const lines = Math.max(...values.map((value, column) => String(value ?? '').split('\n')
    .reduce((total, part) => total + Math.max(1, Math.ceil(part.length / (widths[column + 1] - 4))), 0)));
  if (lines > 1) line.height = Math.min(390, lines * 15);
});

const bytes = Buffer.from(await workbook.xlsx.writeBuffer());
process.stdout.write('WORKBOOK:' + bytes.toString('base64') + '\n');
