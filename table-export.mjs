import {readFile,mkdtemp,realpath,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {basename,dirname,join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {text} from 'node:stream/consumers';

const {Workbook,SpreadsheetFile} = await import(pathToFileURL(process.env.STROY_ARTIFACT_TOOL).href);
const {dated,rows,calculations} = JSON.parse(await text(process.stdin));
if (!Array.isArray(rows) || !rows.length || rows.length > 10000) throw Error('Invalid row count');
const workbook = Workbook.create();
const sheet = workbook.worksheets.add(calculations ? 'Расчёты' : 'Таблица');
sheet.showGridLines = false;
const headers = calculations ? ['Название расчёта','Исходные данные','Формула','Подстановка и расчёт','Итог'] :
  dated ? ['Дата','Текст','Страницы'] : ['Строка','Текст','Страницы'];
const last = calculations ? 'F' : 'D';
sheet.getRange('B2').values = [[calculations ? 'Ведомость строительных расчётов' : 'Текст документа']];
sheet.getRange('B2:'+last+'2').format.font.bold = true;
sheet.getRange('B4:'+last+'4').values = [headers];
sheet.getRange('B4:'+last+'4').format = {fill:calculations ? '#14624D' : '#0052A5',font:{bold:true,color:'#FFFFFF'}};
sheet.getRange('A:A').format.columnWidth = 2;
sheet.getRange('B:B').format.columnWidth = calculations ? 32 : 16;
sheet.getRange('C:C').format.columnWidth = calculations ? 48 : 76;
sheet.getRange('D:D').format.columnWidth = calculations ? 45 : 16;
if (calculations) {
  sheet.getRange('E:E').format.columnWidth = 62;
  sheet.getRange('F:F').format.columnWidth = 24;
  sheet.getRange('F5:F'+(rows.length+4)).format = {fill:'#EAF3ED',font:{bold:true,color:'#0E4939'}};
}
const range = sheet.getRange('B5:'+last+(rows.length+4));
range.format.wrapText = true;
range.format.verticalAlignment = 'top';
const literal = value => String(value).startsWith('=') ? "'"+value : String(value);
range.values = rows.map((row,index) => {
  const safeText = String(row.text ?? '').slice(0,32000);
  if (calculations) return [row.title,safeText,row.formula,row.calculation,row.result].map(value => literal(String(value ?? '').slice(0,32000)));
  const date = /^\d{4}-\d{2}-\d{2}$/.test(row.date);
  const serial = date ? (Date.parse(row.date)-Date.UTC(1899,11,row.date < '1900-03-01' ? 31 : 30))/86400000 : null;
  return [dated ? serial : index+1,literal(safeText),literal(row.pages ?? '')];
});
if (dated && !calculations) sheet.getRange('B5:B'+(rows.length+4)).setNumberFormat('dd.mm.yyyy');
rows.forEach((row,index) => {
  const lineCount = (value,width) => String(value ?? '').split('\n').reduce((total,line) => total+Math.max(1,Math.ceil(line.length/width)),0);
  const lines = calculations
    ? Math.max(...[[row.title,28],[row.text,44],[row.formula,41],[row.calculation,58],[row.result,21]].map(([value,width]) => lineCount(value,width)))
    : lineCount(row.text,70);
  if (lines > 1) sheet.getRange('B'+(index+5)+':'+last+(index+5)).format.rowHeight = Math.min(390,lines*15);
});
const tempRoot = await realpath(tmpdir());
const folder = await mkdtemp(join(tempRoot,'stroy-xlsx-'));
const file = join(folder,'table.xlsx');
try {
  await (await SpreadsheetFile.exportXlsx(workbook)).save(file);
  process.stdout.write('\nWORKBOOK:'+ (await readFile(file)).toString('base64')+'\n');
} finally {
  const resolved = await realpath(folder);
  if (dirname(resolved) === tempRoot && basename(resolved).startsWith('stroy-xlsx-')) {
    await rm(resolved,{recursive:true,force:true});
  }
}
