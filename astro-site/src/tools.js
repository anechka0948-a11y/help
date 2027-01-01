const form = document.querySelector('[data-tool]');

function table(rows, header = false) {
  const element = document.createElement('table');
  rows.forEach((row, index) => {
    const line = element.insertRow();
    for (const value of row) {
      const cell = document.createElement(header && index === 0 ? 'th' : 'td');
      if (cell.tagName === 'TH') cell.scope = 'col';
      cell.textContent = value;
      line.append(cell);
    }
  });
  return element;
}

function readRows(text, separator) {
  return text.replaceAll('\r\n', '\n').split('\n')
    .filter(line => line.trim())
    .map(line => separator ? line.split(separator).map(value => value.trim()) : [line.trim()]);
}

const format = new Intl.NumberFormat('ru-RU', { maximumSignificantDigits: 10 }).format;

function calculate(data) {
  const a = Number(data.length);
  const b = Number(data.width);
  const h = Number(data.height);
  const r = Number(data.radius);
  const inner = Number(data.occupied);
  const base = a * b;
  let volume = base * h;
  let formula = 'V = a × b × H';
  if (data.shape === 'pyramid') {
    volume /= 3;
    formula = 'V = a × b × H / 3';
  }
  if (data.shape === 'frustum') {
    const c = Number(data.topLength);
    const d = Number(data.topWidth);
    const middle = ((a + c) / 2) * ((b + d) / 2);
    volume = h * (base + 4 * middle + c * d) / 6;
    formula = 'V = H × (S₁ + 4 × Sср + S₂) / 6';
  }
  if (data.shape === 'cylinder') {
    volume = Math.PI * r * r * h;
    formula = 'V = π × r² × H';
  }
  if (data.shape === 'fill') {
    volume -= inner;
    formula = 'V = a × b × H − V конструкции';
    if (volume < 0) throw new Error('Объём конструкции превышает объём котлована.');
  }
  if (!Number.isFinite(volume)) throw new Error('Проверьте диапазон введённых размеров.');
  return formula + ' · ' + format(volume) + ' м³';
}

function compare(data) {
  function index(text) {
    const [header, ...rows] = readRows(text, '\t');
    if (!header || header.length < 2) throw new Error('Вставьте таблицу с заголовками и хотя бы двумя столбцами.');
    const entries = new Map();
    for (const row of rows) {
      if (!row[0] || entries.has(row[0])) throw new Error('В каждой ведомости коды позиций должны быть заполнены и уникальны.');
      entries.set(row[0], row);
    }
    return { header, entries };
  }
  const before = index(data.before);
  const after = index(data.after);
  if (JSON.stringify(before.header) !== JSON.stringify(after.header)) throw new Error('Названия и порядок столбцов должны совпадать.');
  const rows = [['Код', 'Изменение', 'Было', 'Стало']];
  for (const key of new Set([...before.entries.keys(), ...after.entries.keys()])) {
    const old = before.entries.get(key);
    const current = after.entries.get(key);
    if (JSON.stringify(old) === JSON.stringify(current)) continue;
    rows.push([key, !old ? 'Добавлено' : !current ? 'Удалено' : 'Изменено', old?.slice(1).join(' | ') ?? '', current?.slice(1).join(' | ') ?? '']);
  }
  return rows.length === 1 ? 'Различий нет.' : table(rows, true);
}

function save(blob, filename) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

if (form) {
  const result = form.querySelector('[data-result]');
  const status = form.querySelector('[data-status]');
  const download = form.querySelector('[data-download]');
  const shape = form.elements.namedItem('shape');
  let exportFile;

  if (shape) {
    const sync = () => {
      for (const field of form.querySelectorAll('[data-shapes]')) {
        field.hidden = !field.dataset.shapes.split(' ').includes(shape.value);
        field.querySelector('input').disabled = field.hidden;
      }
    };
    shape.addEventListener('change', sync);
    sync();
  }

  function report(message) {
    status.textContent = message;
    status.hidden = !message;
  }

  form.addEventListener('input', () => {
    result.hidden = true;
    download.hidden = true;
    report('');
  });

  download.addEventListener('click', async () => {
    download.disabled = true;
    try {
      await exportFile();
    } catch {
      report('Не удалось подготовить файл. Повторите попытку.');
    } finally {
      download.disabled = false;
    }
  });

  form.addEventListener('submit', event => {
    event.preventDefault();
    const data = Object.fromEntries(new FormData(form));
    result.replaceChildren();
    exportFile = undefined;
    report('');
    try {
      switch (form.dataset.tool) {
        case 'volumes':
          result.textContent = calculate(data);
          break;
        case 'compare':
          result.append(compare(data));
          break;
        case 'ppr': {
          if (![data.object, data.address, data.work].every(value => value.trim())) throw new Error('Заполните сведения об объекте, адресе и виде работ.');
          const draft = [
            'ПРОЕКТ ПРОИЗВОДСТВА РАБОТ — ЧЕРНОВИК',
            'Объект: ' + data.object,
            'Адрес: ' + data.address,
            'Вид работ: ' + data.work,
            'Исполнитель: ' + (data.contractor.trim() || '[указать]'),
            '',
            '1. Исходные данные и порядок работ',
            data.notes.trim() || '[указать рабочие чертежи, условия и последовательность операций]',
            '2. Ресурсы и график: [заполнить]',
            '3. Контроль качества: [указать методы и этапы контроля]',
            '4. Охрана труда: [указать мероприятия для объекта]',
            '5. Графические приложения и согласование: [заполнить]',
          ].join('\n');
          const preview = document.createElement('pre');
          preview.textContent = draft;
          result.append(preview);
          exportFile = () => save(new Blob([draft], {type:'text/plain;charset=utf-8'}), 'ППР.txt');
          break;
        }
        case 'schemes': {
          const length = format(Number(data.length));
          const width = format(Number(data.width));
          const depth = format(Number(data.height));
          const drawing = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 330" role="img" aria-label="Схема котлована">
            <rect width="640" height="330" fill="#eff7f0"/>
            <g stroke="#2d684b" stroke-width="2" fill="none">
              <path d="M56 96h188v126H56zM56 82h188m-188-6v12m188-12v12M42 96v126m-6-126h12m-12 126h12"/>
              <path d="M314 120h45v102h174V120h45m-26 0v102m-6-102h12m-12 102h12"/>
            </g>
            <g fill="#20332a" font-family="sans-serif" font-size="16">
              <text x="150" y="71" text-anchor="middle">${length} м</text>
              <text x="28" y="159" text-anchor="middle" transform="rotate(-90 28 159)">${width} м</text>
              <text x="567" y="176">${depth} м</text>
              <text x="150" y="254" text-anchor="middle">План</text>
              <text x="445" y="254" text-anchor="middle">Разрез</text>
              <text x="320" y="298" text-anchor="middle">Схема без масштаба</text>
            </g></svg>`;
          result.append(new DOMParser().parseFromString(drawing, 'image/svg+xml').documentElement);
          exportFile = () => save(new Blob([drawing], {type:'image/svg+xml'}), 'Котлован.svg');
          break;
        }
        case 'excel': {
          const separator = {tab: '\t', line: '', ';': ';'}[data.separator];
          const rows = readRows(data.text, separator);
          if (!rows.length) throw new Error('Вставьте текст для преобразования.');
          if (rows.length > 1048576 || rows.some(row => row.length > 16384 || row.some(cell => cell.length > 32767))) throw new Error('Данные превышают пределы формата XLSX.');
          result.append(table(rows.slice(0, 20)));
          if (rows.length > 20) report('Показаны первые 20 строк. Файл содержит все строки.');
          exportFile = async () => {
            const { default: ExcelJS } = await import('exceljs');
            const workbook = new ExcelJS.Workbook();
            workbook.addWorksheet('Данные').addRows(rows);
            const bytes = await workbook.xlsx.writeBuffer();
            save(new Blob([bytes], {type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}), 'Таблица.xlsx');
          };
          break;
        }
      }
      result.hidden = false;
      download.hidden = !exportFile;
    } catch (error) {
      report(error.message);
    }
  });
}
