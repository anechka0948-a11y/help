'use strict';

const byId = id => document.getElementById(id);
const checkedChoice = group => group.querySelector('input:checked');
const frustumFields = [
  ['a','Длина нижнего основания (a₁)',6], ['b','Ширина нижнего основания (b₁)',4],
  ['u','Длина верхнего основания (a₂)',3], ['v','Ширина верхнего основания (b₂)',2],
  ['h','Высота пирамиды (H)',4]
];
const hollowFields = [
  ['a','Длина нижнего, меньшего основания (a₁)',3], ['b','Ширина нижнего, меньшего основания (b₁)',2],
  ['u','Длина верхнего, большего основания (a₂)',6], ['v','Ширина верхнего, большего основания (b₂)',4],
  ['h','Высота пирамиды (H)',4], ['d','Диаметр цилиндра (d)',2], ['c','Длина цилиндра (L)',3]
];
const frustumFormula = 'S₁ = a₁ × b₁, S₂ = a₂ × b₂\nV = H / 3 × (S₁ + √(S₁ × S₂) + S₂)';
const shapes = {
  pyramid: {label:'Пирамида', fields:[['a','Длина основания (a)',6],['b','Ширина основания (b)',4],['h','Высота (H)',9]], formula:'S = a × b\nV = S × H / 3'},
  frustum: {label:'Усечённая пирамида', fields:frustumFields, formula:frustumFormula},
  cylinder: {label:'Цилиндр', fields:[['d','Диаметр',2],['h','Высота',3]], formula:'V = π × (d / 2)² × H'},
  hollow: {label:'Усечённая пирамида с цилиндром', fields:hollowFields, formula:frustumFormula+'\nVц = π × (d / 2)² × L\nV остатка = V − Vц'},
  box: {label:'Параллелепипед', fields:[['a','Длина (a)',6],['b','Ширина (b)',4],['h','Высота (H)',3]], formula:'V = a × b × H'}
};

function calculate(shape, {a,b,u,v,h,d,c}) {
  if (shape === 'cylinder') return {volume:Math.PI * (d / 2)**2 * h};
  if (shape === 'pyramid') return {volume:a*b*h / 3};
  if (shape === 'box') return {volume:a*b*h};
  const lengthRatio = u / a;
  const widthRatio = v / b;
  if (Math.abs(lengthRatio - widthRatio) > 1e-8 * Math.max(lengthRatio,widthRatio) || lengthRatio === 1) return {invalidBases:true};
  const lowerArea = a*b;
  const upperArea = u*v;
  const pyramid = h / 3 * (lowerArea + Math.sqrt(lowerArea) * Math.sqrt(upperArea) + upperArea);
  if (shape === 'frustum') return {volume:pyramid,lowerArea,upperArea};
  if (a >= u || b >= v) return {invalidOrientation:true};
  // Расстояние от оси до наклонной боковой грани должно быть не меньше радиуса.
  const slope = (v - b) / h / 2;
  const midWidth = b + (v - b) / 2;
  const limit = Math.min(h,midWidth / Math.hypot(1,slope));
  if (d > limit * (1 + 8 * Number.EPSILON)) return {limit};
  // Торцы должны помещаться в сечении на уровне нижней точки цилиндра.
  const lengthLimit = a + (u - a) * Math.max(0,(1 - d / h) / 2);
  if (c > lengthLimit * (1 + 8 * Number.EPSILON)) return {lengthLimit};
  const cylinder = Math.PI * (d / 2)**2 * c;
  return {volume:pyramid - cylinder,pyramid,cylinder,lowerArea,upperArea};
}

const format = value => new Intl.NumberFormat('ru-RU', Math.abs(value) >= 1e9 || (value && Math.abs(value) < 1e-5)
  ? {notation:'scientific',maximumFractionDigits:5}
  : {maximumFractionDigits:6}).format(value);
let selected = 'pyramid';
let latestVolume = '';
const remembered = {};
const shapeNote = {
  pyramid:'Высота — перпендикуляр от вершины к плоскости прямоугольного основания.',
  frustum:'Основания — подобные прямоугольники разного размера. Высота — расстояние между их плоскостями.',
  cylinder:'Прямой круговой цилиндр.',
  box:'Прямоугольный параллелепипед. Длина, ширина и высота взаимно перпендикулярны.',
  hollow:'Меньшее основание внизу. Ось цилиндра проходит по центру на половине высоты пирамиды и направлена вдоль длины оснований.'
};

function drawFigureLabel(ctx,label,x,y) {
  ctx.save();
  ctx.font = 'italic 750 17px Manrope, "Segoe UI", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineWidth = 5;
  ctx.strokeStyle = '#ffffff';
  ctx.strokeText(label,x,y);
  ctx.fillStyle = '#204e38';
  ctx.fillText(label,x,y);
  ctx.restore();
}

function drawDimensionLine(ctx,start,end,label,offset = 0,interior) {
  const [x1,y1] = start, [x2,y2] = end;
  const dx = x2-x1, dy = y2-y1;
  const span = Math.hypot(dx,dy);
  if (!label || span < 3) return;
  let nx = -dy/span, ny = dx/span;
  const cx = (x1+x2)/2, cy = (y1+y2)/2;
  if (interior && nx*(interior[0]-cx)+ny*(interior[1]-cy) > 0) {
    nx = -nx;
    ny = -ny;
  }
  ctx.save();
  ctx.strokeStyle = '#52647f';
  ctx.lineWidth = 1.15;
  ctx.setLineDash([]);
  ctx.beginPath();
  const a = [x1+nx*offset,y1+ny*offset];
  const b = [x2+nx*offset,y2+ny*offset];
  ctx.moveTo(...a);
  ctx.lineTo(...b);
  for (const [index,[x,y]] of [a,b].entries()) {
    const [sx,sy] = index ? end : start;
    ctx.moveTo(sx,sy);
    ctx.lineTo(x+nx*4,y+ny*4);
    ctx.moveTo(x-3,y+3);
    ctx.lineTo(x+3,y-3);
  }
  ctx.stroke();
  drawFigureLabel(ctx,label,cx+nx*offset,cy+ny*offset);
  ctx.restore();
}

function figureMeasurements(key,values,unit) {
  const base = [['a','a'],['b','b'],['H','h']];
  const truncated = [['a₁','a'],['b₁','b'],['H','h'],['a₂','u'],['b₂','v']];
  const symbols = key === 'cylinder' ? [['d','d'],['H','h']] :
    key === 'hollow' ? [...truncated,['d','d'],['L','c']] : key === 'frustum' ? truncated : base;
  const names = new Map(shapes[key].fields.map(([id,label]) => [id,label.replace(/\s*\([^)]*\)$/,'')]));
  return symbols.map(([symbol,id]) => dimensionValue(symbol,values[id],unit,names.get(id)));
}

function dimensionValue(symbol,value,unit,name) {
  return {symbol,name,value:Number.isFinite(value) && value >= 0 ? format(value)+' '+unit : '—'};
}

function renderMeasurements(id,measurements) {
  byId(id).replaceChildren(...measurements.map(({symbol,name,value}) => {
    const row = document.createElement('div');
    const term = document.createElement('dt');
    const meaning = document.createElement('dd');
    term.textContent = symbol;
    meaning.textContent = (value === '—' ? '—' : '= '+value)+' · '+name;
    row.append(term,meaning);
    return row;
  }));
}

function drawFigure(canvas,key,values,unit = 'м',description = shapes[key].label) {
  const measurements = figureMeasurements(key,values,unit);
  const symbols = measurements.map(({symbol}) => symbol);
  canvas.setAttribute('aria-label',description);
  renderMeasurements(canvas.getAttribute('aria-describedby'),measurements);
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0,0,canvas.width,canvas.height);
  ctx.save();
  ctx.scale(canvas.width/520,canvas.height/290);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  function edges(points,hidden = false) {
    ctx.beginPath();
    points.forEach(([x,y],index) => index ? ctx.lineTo(x,y) : ctx.moveTo(x,y));
    ctx.lineWidth = hidden ? 1.4 : 2.25;
    ctx.strokeStyle = hidden ? '#65758d' : '#20332a';
    ctx.setLineDash(hidden ? [7,5] : []);
    ctx.stroke();
  }
  function arc(x,y,rx,ry,start,end,hidden = false,rotation = 0) {
    ctx.beginPath();
    ctx.ellipse(x,y,rx,ry,rotation,start,end);
    ctx.lineWidth = hidden ? 1.4 : 2.25;
    ctx.strokeStyle = hidden ? '#65758d' : '#20332a';
    ctx.setLineDash(hidden ? [7,5] : []);
    ctx.stroke();
  }
  function height(x,top,bottom) {
    edges([[x,top],[x,bottom]],true);
    edges([[x-5,top],[x+5,top]]);
    edges([[x-5,bottom],[x+5,bottom]]);
    drawFigureLabel(ctx,'H',x+15,(top+bottom)/2);
  }

  if (key === 'cylinder') {
    arc(250,70,95,28,0,2*Math.PI);
    arc(250,218,95,28,0,Math.PI);
    arc(250,218,95,28,Math.PI,2*Math.PI,true);
    edges([[155,70],[155,218]]);
    edges([[345,70],[345,218]]);
    edges([[155,70],[345,70]],true);
    drawFigureLabel(ctx,symbols[0],250,70);
    height(385,70,218);
  } else {
    const {a,b,u,v} = values;
    const clamp = value => Math.max(.32,Math.min(1,value));
    const maxLength = Math.max(a,u);
    const maxWidth = Math.max(b,v);
    const point = (center,signA,signB,length,width) =>
      [center[0]+signA*133*length+signB*43*width,center[1]+signA*7*length-signB*26*width];
    const corners = (center,length,width) =>
      [[-1,-1],[1,-1],[1,1],[-1,1]].map(([x,y])=>point(center,x,y,length,width));
    const truncated = key === 'frustum' || key === 'hollow';
    const ratio = (value,max) => Number.isFinite(value/max) ? clamp(value/max) : .65;
    const baseCenter = [260,219], topCenter = [260,75];
    const lower = corners(baseCenter,truncated ? ratio(a,maxLength) : 1,truncated ? ratio(b,maxWidth) : 1);
    const upper = key === 'pyramid' ? lower.map(() => topCenter) :
      corners(topCenter,truncated ? ratio(u,maxLength) : 1,truncated ? ratio(v,maxWidth) : 1);
    edges([lower[2],lower[3],lower[0]],true);
    edges([lower[3],upper[3]],true);
    edges([lower[0],lower[1],lower[2]]);
    for (const index of [0,1,2]) edges([lower[index],upper[index]]);
    if (key !== 'pyramid') edges([...upper,upper[0]]);
    const labelEdge = (label,start,end,dx,dy) => drawFigureLabel(ctx,label,(start[0]+end[0])/2+dx,(start[1]+end[1])/2+dy);
    labelEdge(symbols[0],lower[0],lower[1],0,18);
    labelEdge(symbols[1],lower[1],lower[2],20,10);
    if (truncated) {
      labelEdge(symbols[3],upper[0],upper[1],0,16);
      labelEdge(symbols[4],upper[1],upper[2],19,7);
    }
    if (key === 'hollow') {
      arc(199,148,13,22,0,2*Math.PI,true,.38);
      arc(315,154,13,22,0,2*Math.PI,true,.38);
      edges([[203,127],[319,133]],true);
      edges([[195,169],[311,175]],true);
      edges([[199,148],[315,154]],true);
      drawFigureLabel(ctx,symbols[5],339,154);
      drawFigureLabel(ctx,symbols[6],257,135);
      height(461,75,219);
    } else {
      height(262,75,219);
    }
  }
  ctx.restore();
}

function updateVolume() {
  const values = {};
  const unit = byId('units').value;
  const inputs = byId('dimensions').querySelectorAll('input');
  inputs.forEach(input => {
    const raw = input.value.trim().replace(',','.');
    values[input.name] = /^(?:\d+(?:\.\d*)?|\.\d+)$/.test(raw) ? Number(raw) : NaN;
    remembered[selected][input.name] = input.value;
  });
  byId('dimensions').querySelectorAll('.dimension-unit').forEach(label => { label.textContent = ' · ' + unit; });
  drawFigure(byId('figure'),selected,values,unit);
  const result = calculate(selected,values);
  byId('error').textContent = '';
  byId('details').replaceChildren();
  byId('volume').textContent = '—';
  byId('formula').textContent = shapes[selected].formula;
  latestVolume = '';
  const saveForPpr = location.pathname === '/volumes/' && byId('calculator').getClientRects().length > 0;
  if (saveForPpr) writeEngineeringState('volume', '');
  if (Object.values(values).some(value => !Number.isFinite(value) || value <= 0)) {
    byId('error').textContent = 'Укажите положительные размеры.';
    return;
  }
  if ('limit' in result) {
    byId('error').textContent = 'Цилиндр не помещается между стенками или по высоте. Максимальный диаметр — ' + format(result.limit) + ' ' + unit + '.';
    return;
  }
  if ('lengthLimit' in result) {
    byId('error').textContent = 'При таком диаметре максимальная длина цилиндра — ' + format(result.lengthLimit) + ' ' + unit + '.';
    return;
  }
  if (result.invalidBases) {
    byId('error').textContent = 'Введите основания разного размера с одинаковым отношением длины к ширине.';
    return;
  }
  if (result.invalidOrientation) {
    byId('error').textContent = 'Для этой фигуры длина и ширина нижнего основания должны быть меньше соответствующих размеров верхнего.';
    return;
  }
  if (!Number.isFinite(result.volume) || result.volume <= 0) {
    byId('error').textContent = 'Результат за пределами диапазона. Попробуйте другие единицы измерения.';
    return;
  }
  const quantity = value => format(value) + ' ' + unit + '³';
  byId('volume').textContent = quantity(result.volume);
  const lines = [shapes[selected].label, ...shapes[selected].fields.map(([id,label]) => label + ' — ' + format(values[id]) + ' ' + unit)];
  if (selected === 'hollow') {
    for (const [label,value] of [['Объём усечённой пирамиды',result.pyramid],['Объём цилиндра',result.cylinder]]) {
      const row = document.createElement('div');
      const name = document.createElement('span');
      const measure = document.createElement('strong');
      name.textContent = label;
      measure.textContent = quantity(value);
      row.append(name,measure);
      byId('details').append(row);
      lines.push(label + ' — ' + quantity(value));
    }
  }
  const {a,b,u,v,h,d,c} = values;
  const length = value => format(value) + ' ' + unit;
  const area = value => format(value) + ' ' + unit + '²';
  const step = [];
  if (selected === 'pyramid') {
    step.push('S = '+length(a)+' × '+length(b)+' = '+area(a*b));
    step.push('V = '+area(a*b)+' × '+length(h)+' / 3 ≈ '+quantity(result.volume));
  } else if (selected === 'cylinder') {
    step.push('V = π × ('+length(d)+' / 2)² × '+length(h)+' ≈ '+quantity(result.volume));
  } else if (selected === 'box') {
    step.push('V = '+length(a)+' × '+length(b)+' × '+length(h)+' = '+quantity(result.volume));
  } else {
    const {lowerArea,upperArea} = result;
    step.push('S₁ = '+length(a)+' × '+length(b)+' = '+area(lowerArea));
    step.push('S₂ = '+length(u)+' × '+length(v)+' = '+area(upperArea));
    step.push('V = '+length(h)+' / 3 × ('+area(lowerArea)+' + √('+area(lowerArea)+' × '+area(upperArea)+') + '+area(upperArea)+') ≈ '+quantity(result.pyramid ?? result.volume));
    if (selected === 'hollow') {
      step.push('Высота оси от нижнего основания = '+length(h)+' / 2 = '+length(h/2));
      step.push('Vц = π × ('+length(d)+' / 2)² × '+length(c)+' ≈ '+quantity(result.cylinder));
      step.push('V остатка ≈ '+quantity(result.pyramid)+' − '+quantity(result.cylinder)+' ≈ '+quantity(result.volume));
    }
  }
  byId('formula').textContent += '\n\n' + step.join('\n');
  lines.push(byId('result-label').textContent + ' — ' + quantity(result.volume), byId('formula').textContent);
  latestVolume = lines.join('\n');
  if (saveForPpr) {
    writeEngineeringState('volume', latestVolume);
  }
}

function selectShape(key) {
  selected = key;
  remembered[key] ??= Object.fromEntries(shapes[key].fields.map(([id,,value]) => [id,String(value)]));
  for (const button of byId('shapes').children) {
    const active = button.dataset.shape === key;
    button.classList.toggle('active',active);
    button.setAttribute('aria-pressed',String(active));
  }
  byId('dimensions').replaceChildren(...shapes[key].fields.map(([id,name]) => {
    const label = document.createElement('label');
    label.textContent = name;
    const input = document.createElement('input');
    input.inputMode = 'decimal';
    input.name = id;
    input.value = remembered[key][id];
    input.addEventListener('input',updateVolume);
    const unit = document.createElement('span');
    unit.className = 'dimension-unit';
    label.append(unit,input);
    return label;
  }));
  byId('shape-note').textContent = shapeNote[key];
  byId('result-label').textContent = key === 'hollow' ? 'Объём между усечённой пирамидой и цилиндром' : 'Объём фигуры';
  updateVolume();
}

const fields = [
  ['object','Объект'], ['address','Адрес или участок'], ['contractor','Подрядчик'],
  ['work','Виды и объёмы работ'], ['schedule','Сроки и график'],
  ['technology','Технология и последовательность'], ['resources','Материалы, техника и рабочие'],
  ['quality','Требования к качеству и контроль'], ['safety','Охрана труда и пожарная безопасность'],
  ['site','Стройгенплан, схемы и приложения'], ['source','Дополнительные исходные данные']
];
const aliases = new Map(fields.flatMap(([id,label]) => [[id,id],[label.toLowerCase(),id]]));
function importData(filename, text) {
  if (/\.json$/i.test(filename)) {
    const data = JSON.parse(text);
    if (!data || typeof data !== 'object' || Array.isArray(data)) throw Error('Ожидается объект JSON');
    return Object.entries(data);
  }
  return text.split(/\r?\n/).flatMap(line => {
    const entry = line.match(/^\s*([^:;=,]+)\s*[:;=,]\s*(.+)$/);
    return entry ? [[entry[1],entry[2]]] : [];
  });
}

function generateDraft(data, sources, volume) {
  const missing = [];
  function section(id, heading, next) {
    if (!data[id]) missing.push(heading);
    return heading + '\n' + (data[id] || 'Требуется уточнить. ' + next);
  }
  const parts = [
    'ПРОЕКТ ПРОИЗВОДСТВА РАБОТ\nЧерновик для проверки\n' +
    'Объект — ' + (data.object || 'уточнить') + '\nАдрес — ' + (data.address || 'уточнить') +
    '\nПодрядчик — ' + (data.contractor || 'уточнить') +
    '\nРазработал ____________________\nУтвердил ____________________',
    'ЛИСТ ОЗНАКОМЛЕНИЯ\nФИО / должность / дата / подпись: ____________________',
    section('work','СОСТАВ И ОБЪЁМ РАБОТ','Сверить состав и ведомость объёмов с рабочей документацией.'),
    section('schedule','КАЛЕНДАРНЫЙ ПЛАН','Приложить график с этапами, продолжительностью и зависимостями.'),
    section('site','ОРГАНИЗАЦИЯ ПЛОЩАДКИ','Приложить стройгенплан и применимые схемы по объекту.'),
    section('technology','ТЕХНОЛОГИЯ ПРОИЗВОДСТВА РАБОТ','Согласовать последовательность и приложить применимые технологические карты.'),
    section('resources','РЕСУРСЫ И СНАБЖЕНИЕ','Уточнить состав бригад, механизацию и график поставки материалов.'),
    section('quality','КОНТРОЛЬ КАЧЕСТВА','Определить критерии приёмки, контрольные операции и их документирование.'),
    section('safety','БЕЗОПАСНОСТЬ РАБОТ','Уточнить риски объекта и согласовать меры защиты с ответственными лицами.')
  ];
  if (volume) parts.push('РАСЧЁТ ОБЪЁМА\n' + volume);
  if (data.source || sources.length) parts.push('ИСХОДНЫЕ ДАННЫЕ\n' + [data.source,...sources.map(({name,text}) => name + '\n' + text)].filter(Boolean).join('\n\n'));
  const incomplete = ['object','address','contractor'].filter(id => !data[id]).map(id => fields.find(field => field[0] === id)[1]);
  if (missing.length || incomplete.length) parts.push('СВЕДЕНИЯ ДЛЯ УТОЧНЕНИЯ\n' + [...incomplete,...missing].map(item => '• ' + item).join('\n'));
  return parts.join('\n\n');
}

function setupTheme() {
  const button = byId('theme-toggle');
  const key = 'engineering-sheet-theme';
  let dark = false;
  function apply(value) {
    dark = value;
    document.documentElement.dataset.theme = dark ? 'dark' : 'light';
    button.setAttribute('aria-checked',String(dark));
  }
  try { apply(localStorage.getItem(key) === 'dark'); } catch { apply(false); }
  button.addEventListener('click',() => {
    apply(!dark);
    try { localStorage.setItem(key,dark ? 'dark' : 'light'); } catch {}
  });
  window.addEventListener('storage',event => {
    if (event.key === key) apply(event.newValue === 'dark');
  });
}

const engineeringRoutes = {
  calculations: '/volumes/', 'image-volume': '/volumes/', 'earthwork-grid': '/volumes/',
  networks: '/volumes/', 'bridge-volumes': '/volumes/',
  ppr: '/ppr/', drawing: '/schemes/', 'text-table': '/excel/', comparison: '/compare/',
};
function readEngineeringState(key) {
  try { return JSON.parse(sessionStorage.getItem('engineering:' + key)); } catch { return null; }
}
function writeEngineeringState(key, value) {
  try { sessionStorage.setItem('engineering:' + key, JSON.stringify(value)); } catch {}
}

function setup() {
  if (byId("theme-toggle")) setupTheme();
  if (byId("menu-toggle")) {
    const menuToggle = byId('menu-toggle');
    const menu = byId('tool-nav');
    const setMenu = open => menuToggle.setAttribute('aria-expanded', String(open));
    setMenu(false);
    menuToggle.addEventListener('click', () => setMenu(menuToggle.getAttribute('aria-expanded') !== 'true'));
    menu.addEventListener('click', event => {
      if (event.target.closest('button, a')) {
        const wasOpen = menuToggle.getAttribute('aria-expanded') === 'true';
        setMenu(false);
        if (wasOpen && getComputedStyle(menuToggle).display !== 'none') menuToggle.focus({preventScroll:true});
      }
    });
    menu.closest('header').addEventListener('keydown', event => {
      if (event.key === 'Escape' && menuToggle.getAttribute('aria-expanded') === 'true') {
        setMenu(false);
        menuToggle.focus();
      }
    });
  }
  let sources = [];
  let uploadVersion = 0;
  let readingFiles = false;
  const submit = byId('ppr-form').querySelector('[type=submit]');
  const buttons = [...document.querySelectorAll('.nav[data-panel]')];
  const integrated = document.querySelector('[data-engineering-page]');
  const defaultPanel = integrated?.dataset.defaultPanel || 'home';
  const categories = [...document.querySelectorAll('.tool-categories a')];
  const panelIds = integrated ? Object.keys(engineeringRoutes).filter(id => id !== 'earthwork-grid') : buttons.map(button => button.dataset.panel);
  const panels = [byId('home'),...panelIds.map(byId)];
  const calculatorLinks = [...document.querySelectorAll('[data-calculator-nav] a')];
  const calculatorViews = calculatorLinks.map(link => byId(link.hash.slice(1)));
  const report = byId('calculation-report');
  if (!calculatorViews.includes(report)) calculatorViews.push(report);
  const homeShape = byId('home-figure-shape');
  for (const [key,shape] of Object.entries(shapes)) {
    homeShape.add(new Option(shape.label,key));
  }
  function showHomeFigure() {
    const key = homeShape.value;
    const values = Object.fromEntries(shapes[key].fields.map(([id,,value]) => [id,Number(value)]));
    drawFigure(byId('home-figure-preview'),key,values);
  }
  homeShape.addEventListener('change',showHomeFigure);
  byId('home-figure-link').addEventListener('click',event => {
    if (!event.ctrlKey && !event.metaKey && !event.shiftKey && !event.altKey) selectShape(homeShape.value);
  });
  showHomeFigure();
  function openPanel(id, target = '') {
    for (const panel of panels) panel.hidden = panel.id !== id;
    for (const button of buttons) {
      const active = button.dataset.panel === id;
      button.classList.toggle('active',active);
      button.setAttribute('aria-pressed',String(active));
    }
    const hash = target || (id === defaultPanel ? '' : '#'+id);
    for (const link of categories) {
      const active = link.hash === (id === 'calculations' ? '#calculator' : '#'+id);
      if (active) link.setAttribute('aria-current','location');
      else link.removeAttribute('aria-current');
    }
    if (location.hash !== hash) history.replaceState(null,'',location.pathname+location.search+hash);
    if (id === 'calculations') {
      const anchor = byId(target.slice(1));
      const selectedView = calculatorViews.find(view => anchor && view.contains(anchor)) || calculatorViews[0];
      calculatorViews.forEach((view,index) => {
        view.hidden = view !== selectedView;
        if (view === selectedView) calculatorLinks[index]?.setAttribute('aria-current','location');
        else calculatorLinks[index]?.removeAttribute('aria-current');
      });
      return window.scrollTo(0,0);
    }
    if (target && target !== '#'+id) byId(target.slice(1))?.scrollIntoView();
    else window.scrollTo(0,0);
  }
  function openFromHash() {
    if (location.hash === '#construction-chat') {
      location.replace('/normative-chat/');
      return;
    }
    const target = byId(location.hash.slice(1));
    const panel = panels.find(item => target && item.contains(target));
    const id = panel?.id || defaultPanel;
    if (integrated && engineeringRoutes[id] !== location.pathname) {
      location.assign((engineeringRoutes[id] || '/') + (panel ? location.hash : ''));
      return;
    }
    openPanel(id,panel ? location.hash : '');
  }
  buttons.forEach(button => button.addEventListener('click',() => openPanel(button.dataset.panel)));
  document.querySelectorAll('[data-open-panel]').forEach(link => link.addEventListener('click',event => {
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    const id = link.dataset.openPanel;
    if (integrated && engineeringRoutes[id] !== location.pathname) {
      location.assign((engineeringRoutes[id] || '/') + link.hash);
    } else {
      openPanel(id,link.hash);
    }
  }));
  window.addEventListener('hashchange',openFromHash);
  openFromHash();

  if (location.hash) requestAnimationFrame(openFromHash);
  for (const [key,shape] of Object.entries(shapes)) {
    const button = document.createElement('button');
    button.type = 'button';
    button.dataset.shape = key;
    button.textContent = shape.label;
    button.addEventListener('click',() => selectShape(key));
    byId('shapes').append(button);
  }
  byId('units').addEventListener('change',updateVolume);
  selectShape(selected);
  for (const [id,name] of fields) {
    const label = document.createElement('label');
    label.textContent = name;
    const input = document.createElement(['object','address','contractor'].includes(id) ? 'input' : 'textarea');
    input.id = 'ppr-' + id;
    if (input.tagName === 'TEXTAREA') input.rows = 2;
    label.append(input);
    byId('ppr-fields').append(label);
  }
  byId('files').addEventListener('change',async event => {
    const version = ++uploadVersion;
    readingFiles = true;
    submit.disabled = true;
    byId('file-status').textContent = 'Чтение файлов…';
    const accepted = [];
    const messages = [];
    const values = new Map();
    for (const file of event.target.files) {
      try {
        if (!/\.(txt|md|csv|json)$/i.test(file.name)) throw Error('неподдерживаемый формат');
        if (file.size > 2_000_000) throw Error('файл больше 2 МБ');
        const text = await file.text();
        if (!text.trim()) throw Error('файл пуст');
        for (const [key,value] of importData(file.name,text)) {
          const id = aliases.get(key.trim().toLowerCase());
          if (id && ['string','number'].includes(typeof value) && String(value).trim()) values.set(id,String(value).trim());
        }
        accepted.push({name:file.name,text:text.trim()});
        messages.push(file.name + ' — загружен');
      } catch (error) {
        messages.push(file.name + ' — ' + error.message);
      }
    }
    if (version !== uploadVersion) return;
    readingFiles = false;
    submit.disabled = false;
    sources = accepted;
    for (const [id,value] of values) {
      const input = byId('ppr-' + id);
      if (!input.value.trim()) input.value = value;
    }
    byId('file-status').textContent = messages.join(' · ') || 'Файлы обрабатываются в браузере.';
  });
  const draft = byId('draft');
  byId('ppr-form').addEventListener('submit',event => {
    event.preventDefault();
    if (readingFiles) return;
    const data = Object.fromEntries(fields.map(([id]) => [id,byId('ppr-' + id).value.trim()]));
    const includeVolume = byId('include-volume').checked;
    const volume = integrated ? (readEngineeringState('volume') ?? latestVolume) : latestVolume;
    if (includeVolume && !volume) {
      byId('file-status').textContent = 'Для включения объёма заполните корректные размеры в калькуляторе.';
      return;
    }
    draft.value = generateDraft(data,sources,includeVolume ? volume : '');
    draft.focus();
  });
}

const searchStopWords = new Set('где какой какая какое какие как чем сколько когда кто что нужно указано указан указана проекте проект согласно есть для это при можно найти скажи из на под по или над по ли в к за'.split(' '));
const words = text => (text.toLowerCase().replaceAll('ё','е').match(/[\p{L}\p{N}]+/gu) || []);
const projectSearchTerms = question => [...new Set(words(question).filter(word =>
  !searchStopWords.has(word) && (word.length > 1 || /^\d$/.test(word))))];

function findProjectPassages(pages,question) {
  const terms = projectSearchTerms(question);
  if (!terms.length) return [];
  const key = word => /^[а-я]{5,}$/.test(word) ? word.slice(0,Math.max(4,word.length-3)) : word;
  const results = [];
  pages.forEach((text,index) => {
    const lines = text.replace(/([а-яё])-\r?\n([а-яё])/gi,'$1$2').split(/\r?\n/).map(line => line.trim()).filter(Boolean);
    let best;
    for (let i=0;i<lines.length;i++) {
      const snippet = lines.slice(i,i+4).join('\n').slice(0,1100);
      const tokens = new Set(words(snippet));
      const exact = terms.filter(term => tokens.has(term)).length;
      const approximate = terms.filter(term => !tokens.has(term) && /^[а-я]{5,}$/.test(term) &&
        [...tokens].some(token => token.length >= 5 && token.startsWith(key(term)) && term.startsWith(key(token)))).length;
      const matched = exact + approximate;
      if (matched < Math.ceil(terms.length * 0.6)) continue;
      const score = exact * 3 + approximate * 2 + (terms.length > 1 && words(snippet).join(' ').includes(terms.join(' ')) ? 1 : 0);
      if (!best || score > best.score) best = {page:index+1,snippet,score};
    }
    if (best) results.push(best);
  });
  return results.sort((a,b) => b.score-a.score || a.page-b.page).slice(0,3);
}

function setupProjectSearch() {
  const input = byId('project-file');
  const status = byId('project-status');
  const form = byId('project-form');
  const results = byId('project-results');
  const query = byId('project-query');
  let pages = [];
  let pdfUrl = '';
  let upload;
  const messages = {
    invalid:'Не удалось прочитать PDF. Проверьте файл.',
    encrypted:'PDF защищён. Загрузите копию без пароля.',
    size:'Размер PDF превышает 50 МБ.',
    busy:'Предыдущий PDF ещё обрабатывается. Повторите загрузку через несколько секунд.',
    reader:'Не удалось обработать PDF. Попробуйте загрузить документ меньшего размера.',
    'page-limit':'В одном PDF поддерживается до 1000 страниц.',
    'text-limit':'В PDF слишком много текста. Загрузите нужный раздел отдельно.'
  };
  input.addEventListener('change',async () => {
    upload?.abort();
    const current = new AbortController();
    upload = current;
    if (pdfUrl) URL.revokeObjectURL(pdfUrl);
    pdfUrl = '';
    form.hidden = true;
    results.replaceChildren();
    pages = [];
    query.value = '';
    const file = input.files[0];
    if (!file) {
      status.textContent = 'Документ обрабатывается локально.';
      return;
    }
    if (!/\.pdf$/i.test(file.name) || file.size > 50*1024*1024) {
      status.textContent = file.size > 50*1024*1024 ? messages.size : 'Выберите файл PDF.';
      return;
    }
    status.textContent = 'Читаем страницы PDF…';
    try {
      const response = await fetch('/api/project-pages',{method:'POST',headers:{'Content-Type':'application/pdf'},body:file,signal:current.signal});
      const payload = await response.json();
      if (current.signal.aborted) return;
      if (!response.ok) {
        status.textContent = messages[payload.error] || messages.reader;
        return;
      }
      pages = payload.pages;
      const searchable = pages.filter(page => words(page).length).length;
      if (!searchable) {
        status.textContent = 'В PDF нет текстового слоя. Для поиска загрузите PDF с распознанным текстом.';
        return;
      }
      pdfUrl = URL.createObjectURL(file.slice(0,file.size,'application/pdf'));
      status.textContent = file.name + ' · страниц с текстом: ' + searchable + ' из ' + pages.length;
      form.hidden = false;
      query.focus();
    } catch (error) {
      if (!current.signal.aborted) status.textContent = messages.reader;
    }
  });
  form.addEventListener('submit',event => {
    event.preventDefault();
    const matches = findProjectPassages(pages,query.value);
    results.replaceChildren();
    if (!matches.length) {
      const message = document.createElement('p');
      message.textContent = 'Подходящего фрагмента не найдено. Попробуйте термин, марку материала или номер из проекта.';
      results.append(message);
      return;
    }
    const heading = document.createElement('h2');
    heading.textContent = 'Фрагменты из проекта';
    results.append(heading);
    const terms = new Set(projectSearchTerms(query.value));
    for (const match of matches) {
      const article = document.createElement('article');
      article.className = 'project-match';
      const link = document.createElement('a');
      link.href = pdfUrl + '#page=' + match.page;
      link.target = '_blank';
      link.rel = 'noopener';
      link.textContent = 'Страница ' + match.page + ' в PDF';
      const excerpt = document.createElement('blockquote');
      for (const part of match.snippet.split(/([\p{L}\p{N}]+)/gu)) {
        if (terms.has(words(part)[0])) {
          const highlight = document.createElement('mark');
          highlight.textContent = part;
          excerpt.append(highlight);
        } else {
          excerpt.append(part);
        }
      }
      article.append(link,excerpt);
      results.append(article);
    }
  });
}

function backfillPit(shape,{a,b,u,v,h}) {
  const lowerArea = a*b;
  if (shape === 'box') return {pit:lowerArea*h,lowerArea};
  if (shape === 'pyramid') return {pit:lowerArea*h/3,lowerArea};
  const upperArea = u*v;
  const middleArea = (a/2+u/2)*(b/2+v/2);
  return {pit:h/6*(lowerArea+4*middleArea+upperArea),lowerArea,middleArea,upperArea};
}

function calculateOccupiedVolumes(blocks,cylinders) {
  if (cylinders.some(([outer,inner]) => inner < 0 || inner >= outer)) return {error:'Внутренний диаметр цилиндра должен быть от нуля до значения меньше наружного.'};
  const blockVolumes = blocks.map(([length,width,height]) => length*width*height);
  const cylinderVolumes = cylinders.map(([outer,inner,height]) => Math.PI/4*(outer-inner)*(outer+inner)*height);
  const occupied = [...blockVolumes,...cylinderVolumes].reduce((sum,volume) => sum+volume,0);
  if (!Number.isFinite(occupied)) return {error:'Проверьте диапазон введённых размеров.'};
  return {occupied,blockVolumes,cylinderVolumes};
}

function calculateBackfill(shape, dimensions, blocks, cylinders) {
  const geometry = backfillPit(shape,dimensions);
  const {pit} = geometry;
  const volumes = calculateOccupiedVolumes(blocks,cylinders);
  if (volumes.error) return volumes;
  const {occupied} = volumes;
  if (!Number.isFinite(pit) || pit <= 0) return {error:'Проверьте диапазон введённых размеров.'};
  if (occupied-pit > 8*Number.EPSILON*pit) return {error:'Объём тел больше объёма котлована.'};
  return {...geometry,...volumes,volume:Math.max(0,pit-occupied)};
}

function drawPitDiagram(canvas, lower, upper, height, angle, {openTop = false, dimensions = [], band = 0} = {}) {
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0,0,canvas.width,canvas.height);
  const scale = Math.max(...lower,...upper,height);
  if (!Number.isFinite(scale) || scale <= 0) return;
  const cos = Math.cos(angle), sin = Math.sin(angle);
  const depth = (x,y) => -x*sin-y*cos;
  const rawPoint = (x,y,z) => [
    (x*cos-y*sin)/scale,
    (depth(x,y)*.4-z)/scale,
    depth(x,y)/scale
  ];
  const base = ([a,b],z) => [[-a/2,b/2],[a/2,b/2],[a/2,-b/2],[-a/2,-b/2]].map(([x,y]) => rawPoint(x,y,z));
  const bottom = base(lower,0);
  const top = base(upper,height);
  const points = [...bottom,...top];
  const min = [0,1].map(axis => Math.min(...points.map(point => point[axis])));
  const max = [0,1].map(axis => Math.max(...points.map(point => point[axis])));
  const availableHeight = canvas.height;
  const factor = Math.min((canvas.width-(dimensions.length ? 200 : 90))/(max[0]-min[0]),(availableHeight-(dimensions.length ? 88 : 40))/(max[1]-min[1]));
  const center = [canvas.width/2,availableHeight/2];
  const project = point => point.slice(0,2).map((value,axis) => center[axis]+(value-(min[axis]+max[axis])/2)*factor);
  const floor = bottom.map(project), rim = top.map(project);
  const sides = bottom.map((point,index) => ({
    index, depth:(point[2]+bottom[(index+1)%4][2])/2
  })).sort((a,b) => a.depth-b.depth);
  const hiddenSides = new Set(sides.slice(0,2).map(side => side.index));
  function trace(points,hidden = false) {
    ctx.beginPath();
    points.forEach(([x,y],index) => index ? ctx.lineTo(x,y) : ctx.moveTo(x,y));
    ctx.lineWidth = hidden ? 1.4 : 2.25;
    ctx.strokeStyle = hidden ? '#65758d' : '#20332a';
    ctx.setLineDash(hidden ? [7,5] : []);
    ctx.stroke();
  }
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  for (const hidden of [true,false]) {
    for (let index = 0; index < 4; index++) {
      const next = (index+1)%4;
      const far = hiddenSides.has(index);
      if (far === hidden) trace([floor[index],floor[next]],hidden);
      if ((far && hiddenSides.has((index+3)%4)) === hidden) trace([floor[index],rim[index]],hidden);
    }
  }
  trace([...rim,rim[0]]);
  if (band) {
    const opening = [upper[0]-2*band,upper[1]-2*band];
    const insideTop = base(opening,height).map(project);
    const insideBottom = base(opening,0).map(project);
    trace([...insideBottom,insideBottom[0]],true);
    insideTop.forEach((point,index) => trace([insideBottom[index],point],true));
    trace([...insideTop,insideTop[0]]);
    const midpoint = ring => [(ring[0][0]+ring[1][0])/2,(ring[0][1]+ring[1][1])/2];
    drawDimensionLine(ctx,midpoint(rim),midpoint(insideTop),'b');
  }
  ctx.restore();
  if (dimensions.length) {
    const focus = center;
    const baseWidth = openTop ? rim : floor;
    function horizontalEdges(corners,first,second,upperEdge) {
      const pick = (a,b) => {
        const sum = pair => corners[pair[0]][1]+corners[pair[1]][1];
        return (sum(a) <= sum(b)) === upperEdge ? a : b;
      };
      const [a,b] = pick([0,1],[3,2]);
      const [c,d] = pick([0,3],[1,2]);
      drawDimensionLine(ctx,corners[a],corners[b],first,19,focus);
      drawDimensionLine(ctx,corners[c],corners[d],second,upperEdge ? 19 : 31,focus);
    }
    horizontalEdges(baseWidth,dimensions[0],dimensions[1],openTop);
    if (dimensions.length > 3) horizontalEdges(rim,dimensions[3],dimensions[4],true);
    const rightEdge = Math.max(...[...floor,...rim].map(point => point[0]));
    const floorLevel = project(rawPoint(0,0,0))[1];
    const rimLevel = project(rawPoint(0,0,height))[1];
    drawDimensionLine(ctx,[rightEdge+12,rimLevel],[rightEdge+12,floorLevel],dimensions[2],24,focus);
  }
}

function setupPitRotation() {
  const canvas = byId('backfill-diagram');
  const controls = [byId('backfill-turn-left'),byId('backfill-turn-right'),byId('backfill-reset-view')];
  const start = -Math.PI/5;
  const step = Math.PI/12;
  let angle = start;
  let geometry;
  let drag;
  function render() {
    if (geometry) {
      const [lower,upper,height,dimensions] = geometry;
      drawPitDiagram(canvas,lower,upper,height,angle,{dimensions});
    }
  }
  controls[0].addEventListener('click',() => {angle -= step;render();});
  controls[1].addEventListener('click',() => {angle += step;render();});
  controls[2].addEventListener('click',() => {angle = start;render();});
  canvas.addEventListener('pointerdown',event => {
    if (!geometry || drag || event.button !== 0) return;
    drag = {id:event.pointerId,x:event.clientX,angle};
    canvas.setPointerCapture(event.pointerId);
    canvas.classList.add('rotating');
  });
  canvas.addEventListener('pointermove',event => {
    if (drag?.id !== event.pointerId) return;
    angle = drag.angle+(event.clientX-drag.x)*.012;
    render();
  });
  canvas.addEventListener('lostpointercapture',event => {
    if (drag?.id !== event.pointerId) return;
    drag = undefined;
    canvas.classList.remove('rotating');
  });
  return function setGeometry(next) {
    geometry = next;
    controls.forEach(button => {button.disabled = !geometry;});
    if (geometry) render();
    else canvas.getContext('2d').clearRect(0,0,canvas.width,canvas.height);
  };
}

function parseBackfillDimensions(text) {
  const data = {blocks:[],cylinders:[]};
  const axes = new Map();
  for (const line of text.split(/\r?\n/)) {
    const axis = line.trim().match(/^(длина|ширина|глубина)(?:\s+выемки)?(?:\s*[:=–—-]\s*|\s+)([\dз]+(?:[,.][\dз]+)?)\s*(мм|см|м)?$/i);
    if (axis) {
      const key = axis[1].toLowerCase();
      const size = Number(axis[2].replace(/з/gi,'3').replace(',','.')) * ({мм:0.001,см:0.01,м:1}[axis[3]?.toLowerCase()] ?? 1);
      axes.set(key, axes.has(key) && axes.get(key) !== size ? NaN : size);
      continue;
    }
    const match = line.trim().match(/^(котлован|пирамида|нижнее основание|верхнее основание|высота|блок|параллелепипед|кольцо|цилиндр)(?:\s*\d+)?\s*[:=–—-]\s*(.+)$/i);
    if (!match) continue;
    const label = match[1].toLowerCase();
    const unit = match[2].match(/\s*(мм|см|м)\s*$/i);
    const raw = unit ? match[2].slice(0,unit.index) : match[2];
    const factor = {мм:0.001,см:0.01,м:1}[unit?.[1].toLowerCase()] ?? 1;
    const values = raw.trim().split(/\s*[xх×*]\s*/i).map(value =>
      /^\d+(?:[,.]\d+)?$/.test(value) ? Number(value.replace(',','.'))*factor : NaN);
    const isCylinder = label === 'кольцо' || label === 'цилиндр';
    if (values.some((value,index) => !Number.isFinite(value) || (isCylinder && values.length === 3 && index === 1 ? value < 0 : value <= 0))) continue;
    if (['котлован','пирамида'].includes(label) && values.length === 3) data.pit = values;
    if (label === 'нижнее основание' && values.length === 2) data.lower = values;
    if (label === 'верхнее основание' && values.length === 2) data.upper = values;
    if (label === 'высота' && values.length === 1) data.height = values[0];
    if (['блок','параллелепипед'].includes(label) && values.length === 3) data.blocks.push(values);
    if (isCylinder && values.length === 3) data.cylinders.push(values);
    if (label === 'цилиндр' && values.length === 2) data.cylinders.push([values[0],0,values[1]]);
  }
  const dimensions = ['длина','ширина','глубина'].map(key => axes.get(key));
  if (dimensions.every(size => Number.isFinite(size) && size > 0)) {
    if (/^\s*прямоугольный котлован\s*$/im.test(text)) data.box = dimensions;
    else data.unclassified = dimensions;
  }
  return data;
}

function setupBackfill() {
  const select = byId('backfill-shape');
  const linked = byId('backfill-link-excavation');
  const dims = byId('backfill-dimensions');
  const compactionFields = ['backfill-compaction','backfill-max-density','backfill-loose-density'].map(byId);
  const material = byId('backfill-material');
  const draw = setupPitRotation();
  const blocks = {label:'Параллелепипед', count:byId('backfill-block-count'), fields:['Длина','Ширина','Высота'], rows:[]};
  const cylinders = {label:'Цилиндр', count:byId('backfill-cylinder-count'), fields:['Наружный диаметр','Внутренний диаметр (0 для сплошного)','Высота'], rows:[]};
  const groups = [blocks,cylinders];
  const pitInputs = new Map();
  let excavationDimensions;
  const pitBaseDefaults = {a:3,b:2,u:6,v:4};
  const frustumPitFields = frustumFields.map(([id,label,value]) => [id,label,pitBaseDefaults[id] ?? value]);
  const pitFields = () => {
    const shape = checkedChoice(select).value;
    if (shape === 'box') return [['a','Длина выемки',10],['b','Ширина выемки',6],['h','Глубина выемки',3]];
    return frustumPitFields;
  };
  function dimension(label,value) {
    const field = document.createElement('label');
    const input = document.createElement('input');
    field.textContent = label;
    input.inputMode = 'decimal';
    input.value = value;
    input.addEventListener('input',update);
    field.append(input);
    return field;
  }
  function renderPit() {
    dims.replaceChildren(...pitFields().map(([id,label,value]) => {
      const field = dimension(label,pitInputs.get(id)?.value ?? value);
      const input = field.querySelector('input');
      input.readOnly = linked.checked;
      pitInputs.set(id,input);
      return field;
    }));
    update();
  }
  function renderBodies() {
    byId('backfill-bodies').replaceChildren(...groups.flatMap(group => {
      const count = Number(group.count.value);
      for (let i=group.rows.length;i<count;i++) {
        const row = document.createElement('fieldset');
        const legend = document.createElement('legend');
        const inputs = document.createElement('div');
        legend.textContent = group.label + ' ' + (i+1);
        inputs.className = 'dimensions';
        inputs.append(...group.fields.map((label,index) => dimension(label,group === cylinders && index === 1 ? '0' : '')));
        const formula = document.createElement('p');
        formula.className = 'formula backfill-body-formula';
        row.append(legend,inputs,formula);
        group.rows.push(row);
      }
      return group.rows.slice(0,count);
    }));
    update();
  }
  function update() {
    const out = byId('backfill-volume');
    const error = byId('backfill-error');
    const details = byId('backfill-details');
    const formula = byId('backfill-formula');
    const compaction = byId('backfill-compaction-result');
    const compactionStatus = byId('backfill-compaction-status');
    compaction.textContent = '';
    compactionStatus.textContent = '';
    const volumeLabel = value => format(value) + ' м³';
    const read = input => {
      const text = input.value.trim().replace(',','.');
      return /^(?:\d+(?:\.\d*)?|\.\d+)$/.test(text) ? Number(text) : NaN;
    };
    const shape = checkedChoice(select).value;
    const values = Object.fromEntries(pitFields().map(([id]) => [id,read(pitInputs.get(id))]));
    const validPit = Object.values(values).every(value => Number.isFinite(value) && value > 0);
    const measurements = figureMeasurements(shape,values,'м');
    if (shape === 'box') measurements[2].name = 'Глубина выемки';
    renderMeasurements('backfill-measurements',measurements);
    if (validPit) {
      const {a,b,u,v,h} = values;
      const top = shape === 'box' ? [a,b] : [u ?? 0,v ?? 0];
      draw([[a,b],top,h,measurements.map(({symbol}) => symbol)]);
    } else {
      draw(null);
    }
    const [blockValues,cylinderValues] = groups.map(group => group.rows.slice(0,Number(group.count.value)).map(row => [...row.querySelectorAll('input')].map(read)));
    details.replaceChildren();
    out.textContent = '—';
    formula.textContent = 'Vзасыпки = Vкотлована − ΣVпараллелепипедов − ΣVцилиндров';
    for (const [group,rows] of [[blocks,blockValues],[cylinders,cylinderValues]]) {
      rows.forEach((values,index) => {
        const line = group.rows[index].querySelector('.backfill-body-formula');
        if (group === blocks) {
          line.textContent = 'V = длина × ширина × высота';
          if (values.every(value => Number.isFinite(value) && value > 0)) {
            line.textContent += '\nV = '+values.map(format).join(' × ')+' = '+volumeLabel(values[0]*values[1]*values[2]);
          }
        } else {
          const [outer,inner,height] = values;
          line.textContent = inner === 0 ? 'V = π / 4 × D² × высота' : 'V = π / 4 × (Dнаруж² − Dвнутр²) × высота';
          if (values.every(Number.isFinite) && outer > inner && inner >= 0 && height > 0) {
            const diameters = inner === 0 ? format(outer)+'²' : '('+format(outer)+'² − '+format(inner)+'²)';
            line.textContent += '\nV = π / 4 × '+diameters+' × '+format(height)+' ≈ '+volumeLabel(Math.PI/4*(outer-inner)*(outer+inner)*height);
          }
        }
      });
    }
    error.textContent = '';
    const positive = value => Number.isFinite(value) && value > 0;
    if ([...Object.values(values),...blockValues.flat()].some(value => !positive(value)) ||
        cylinderValues.some(([outer,inner,height]) => !positive(outer) || !positive(height) || !Number.isFinite(inner) || inner < 0)) {
      error.textContent = 'Введите положительные размеры. Внутренний диаметр сплошного цилиндра — 0.';
      return;
    }
    const result = calculateBackfill(shape,values,blockValues,cylinderValues);
    if (result.error) {
      error.textContent = result.error;
      return;
    }
    function detail(label,volume) {
      const row = document.createElement('div');
      const key = document.createElement('dt');
      const value = document.createElement('dd');
      key.textContent = label;
      value.textContent = volumeLabel(volume);
      row.append(key,value);
      details.append(row);
    }
    detail('Объём котлована',result.pit);
    result.blockVolumes.forEach((volume,index) => detail('Параллелепипед ' + (index+1),volume));
    result.cylinderVolumes.forEach((volume,index) => detail('Цилиндр ' + (index+1),volume));
    detail('Общий занятый объём',result.occupied);
    out.textContent = volumeLabel(result.volume);
    if (shape === 'frustum') {
      const area = value => format(value)+' м²';
      formula.textContent += '\nVкотлована = H / 6 × (Sниз + 4 × Sсередина + Sверх)'+
        '\nSсередина = ((a₁ + a₂) / 2) × ((b₁ + b₂) / 2)'+
        '\nVкотлована = '+format(values.h)+' м / 6 × ('+area(result.lowerArea)+' + 4 × '+area(result.middleArea)+' + '+area(result.upperArea)+') ≈ '+volumeLabel(result.pit);
    } else if (shape === 'box') {
      formula.textContent += '\nVкотлована = '+format(values.a)+' м × '+format(values.b)+' м × '+format(values.h)+' м = '+volumeLabel(result.pit);
    }
    formula.textContent += '\n\n'+format(result.pit)+' − '+format(result.occupied)+' ≈ '+volumeLabel(result.volume);
    const valuesEntered = compactionFields.map(input => input.value.trim());
    if (valuesEntered.some(Boolean)) {
      const inputs = compactionFields.map(read);
      if (valuesEntered.some((value,index) => value && (!Number.isFinite(inputs[index]) || inputs[index] <= 0))) {
        compactionStatus.textContent = 'Для уплотнения введите положительные числа.';
        return;
      }
      if (valuesEntered.some(value => !value)) {
        compactionStatus.textContent = 'Для пересчёта укажите коэффициент и обе сухие плотности.';
        return;
      }
      const [coefficient,maxDensity,looseDensity] = inputs;
      const compactedDensity = coefficient*maxDensity;
      const looseVolume = result.volume*(compactedDensity/looseDensity);
      if (![compactedDensity,looseVolume].every(Number.isFinite)) {
        compactionStatus.textContent = 'Проверьте диапазон плотностей и коэффициента.';
        return;
      }
      compaction.textContent = material.selectedOptions[0].textContent+' до уплотнения ≈ '+volumeLabel(looseVolume)+
        '\nЦелевая сухая плотность = '+format(coefficient)+' × '+format(maxDensity)+' т/м³ ≈ '+format(compactedDensity)+' т/м³'+
        '\nVрыхл = Vзасыпки × ρцелевая / ρрыхлая';
    }
  }
  for (const group of groups) {
    for (let i=0;i<=50;i++) group.count.add(new Option(String(i),String(i)));
    group.count.addEventListener('change',renderBodies);
  }
  select.addEventListener('change',renderPit);
  compactionFields.forEach(input => input.addEventListener('input',update));
  material.addEventListener('change',update);
  function syncExcavation() {
    select.disabled = linked.checked;
    if (linked.checked && excavationDimensions) {
      select.querySelector('[value="box"]').checked = true;
      for (const [id,key] of [['a','length'],['b','width'],['h','depth']]) {
        const value = excavationDimensions[key];
        const input = pitInputs.get(id);
        if (input) input.value = Number.isFinite(value) ? value : '';
      }
    }
    renderPit();
  }
  linked.addEventListener('change',syncExcavation);
  byId('backfill').addEventListener('excavationdimensions',event => {
    excavationDimensions = event.detail;
    if (event.detail.link) linked.checked = true;
    if (linked.checked) syncExcavation();
  });
  renderPit();
  byId('backfill').addEventListener('imagevolumes',event => {
    const data = event.detail;
    const frustum = data.lower && data.upper && data.height;
    if (frustum) {
      linked.checked = false;
      select.disabled = false;
      select.querySelector('[value="frustum"]').checked = true;
      renderPit();
      const values = [...data.lower,...data.upper,data.height];
      pitFields().forEach(([id],index) => { pitInputs.get(id).value = values[index]; });
    }
    for (const [group,values] of [[blocks,data.blocks],[cylinders,data.cylinders]]) {
      if (values.length) group.count.value = values.length;
    }
    renderBodies();
    for (const [group,values] of [[blocks,data.blocks],[cylinders,data.cylinders]]) {
      values.forEach((row,index) => [...group.rows[index].querySelectorAll('input')].forEach((input,column) => { input.value = row[column]; }));
    }
    update();
  });
}

function setupImageVolume() {
  const image = byId('backfill-image');
  const preview = byId('backfill-preview');
  const status = byId('backfill-image-status');
  const recognized = byId('backfill-recognized');
  const transcript = byId('backfill-image-text');
  const dimensionsList = byId('image-dimensions-list');
  const dimensionsStatus = byId('image-dimensions-status');
  const output = byId('image-volume-result');
  const heading = byId('image-volume-heading');
  const formula = byId('image-volume-formula');
  const pageField = byId('image-volume-page-field');
  const pageSelect = byId('image-volume-page');
  let pages = [];
  let previewUrl = '';
  let upload;
  function resetResult() {
    heading.textContent = 'Расчёт объёма';
    output.textContent = '—';
    formula.textContent = '';
  }
  function showDimensions() {
    const {pit,box,unclassified,lower,upper,height,blocks,cylinders} = parseBackfillDimensions(transcript.value);
    const rows = [
      ['Пирамида',pit],
      ['Прямоугольный котлован',box],
      ['Длина × ширина × глубина (укажите форму)',unclassified],
      ['Нижнее основание',lower],
      ['Верхнее основание',upper],
      ['Высота',height ? [height] : null],
      ...blocks.map((sizes,index) => ['Параллелепипед '+(index+1),sizes]),
      ...cylinders.map((sizes,index) => ['Цилиндр '+(index+1)+' · наружный Ø × внутренний Ø × высота',sizes])
    ].filter(([,sizes]) => sizes);
    dimensionsList.replaceChildren(...rows.map(([label,sizes]) => {
      const item = document.createElement('li');
      item.textContent = label+' — '+sizes.map(format).join(' × ')+' м';
      return item;
    }));
    dimensionsList.hidden = !rows.length;
    dimensionsStatus.textContent = rows.length
      ? 'Размеры приведены к метрам. Числа без единицы считаются метрами. Сверьте каждую строку с изображением.'
      : 'Пока нет строк с подходящими подписями и размерами.';
  }
  transcript.addEventListener('input',() => {
    resetResult();
    showDimensions();
  });
  pageSelect.addEventListener('change',() => {
    transcript.value = pages[Number(pageSelect.value)] || '';
    resetResult();
    showDimensions();
    status.textContent = transcript.value.trim() ? 'Проверьте подписи на выбранной странице.' : 'На этой странице подписи не найдены. Введите размеры вручную.';
  });
  const dropZone = byId('image-volume-drop');
  dropZone.addEventListener('dragover',event => {
    if (!Array.from(event.dataTransfer.types).includes('Files')) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = 'copy';
    dropZone.classList.add('is-dragging');
  });
  dropZone.addEventListener('dragleave',event => {
    if (!dropZone.contains(event.relatedTarget)) dropZone.classList.remove('is-dragging');
  });
  dropZone.addEventListener('drop',event => {
    event.preventDefault();
    dropZone.classList.remove('is-dragging');
    const files = event.dataTransfer.files;
    if (files.length !== 1) {
      status.textContent = 'Перетащите один файл.';
      return;
    }
    image.files = files;
    loadImageFile(files[0]);
  });
  image.addEventListener('change',() => loadImageFile(image.files[0]));
  async function loadImageFile(file) {
    upload?.abort();
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    preview.hidden = true;
    recognized.hidden = true;
    pageField.hidden = true;
    pageSelect.replaceChildren();
    pages = [];
    transcript.value = '';
    resetResult();
    if (!file) return;
    const type = file.type || {pdf:'application/pdf',png:'image/png',jpg:'image/jpeg',jpeg:'image/jpeg'}[file.name.split('.').at(-1).toLowerCase()];
    const pdf = type === 'application/pdf';
    const limit = pdf ? 20 : 15;
    if (!['application/pdf','image/png','image/jpeg'].includes(type) || file.size > limit*1024*1024) {
      status.textContent = 'Загрузите PDF до 20 МБ или изображение PNG/JPEG до 15 МБ.';
      return;
    }
    if (!pdf) {
      previewUrl = URL.createObjectURL(file);
      preview.src = previewUrl;
      preview.hidden = false;
    }
    status.textContent = 'Распознаём подписи…';
    const current = new AbortController();
    upload = current;
    try {
      const response = await fetch(pdf ? '/api/table-pdf' : '/api/image-text',{method:'POST',headers:{'Content-Type':type},body:file,signal:current.signal});
      const payload = await response.json();
      if (current.signal.aborted) return;
      if (!response.ok || payload.error) throw Error(payload.error);
      if (pdf) {
        pages = payload.pages;
        pages.forEach((_,index)=>pageSelect.add(new Option('Страница '+(index+1),index)));
        const first = Math.max(0,pages.findIndex(page=>page.trim()));
        pageSelect.value = String(first);
        pageField.hidden = pages.length < 2;
        transcript.value = pages[first] || '';
      } else {
        transcript.value = payload.text || '';
      }
      status.textContent = transcript.value.trim() ? 'Проверьте подписи и внесите поправки перед расчётом.' : 'Подписи не найдены. Введите размеры вручную.';
    } catch (error) {
      if (current.signal.aborted) return;
      status.textContent = ({
        encrypted:'PDF защищён паролем. Загрузите копию без пароля.',
        'page-limit':'Выберите PDF до 30 страниц.',
        busy:'Распознавание занято. Попробуйте загрузить файл ещё раз.'
      })[error.message] || 'Автоматическое распознавание недоступно. Введите размеры вручную.';
    }
    showDimensions();
    recognized.hidden = false;
  }
  function readImageData() {
    const data = parseBackfillDimensions(transcript.value);
    if (data.blocks.length > 50 || data.cylinders.length > 50) {
      status.textContent = 'Поддерживается до 50 тел каждого вида.';
      return;
    }
    const hasFrustum = data.lower && data.upper && data.height;
    if ((data.lower || data.upper || data.height) && !hasFrustum) {
      status.textContent = 'Для усечённой пирамиды нужны размеры обоих оснований и высота.';
      return;
    }
    if (!data.pit && !data.box && !hasFrustum && !data.blocks.length && !data.cylinders.length) {
      status.textContent = data.unclassified ? 'Укажите форму. Для вертикальных стенок добавьте отдельную строку «Прямоугольный котлован».' : 'Размеры не распознаны. Проверьте подписи и оформите строки по примерам.';
      return;
    }
    return data;
  }
  byId('image-volume-calculate').addEventListener('click',() => {
    resetResult();
    const data = readImageData();
    if (!data) return;
    const cubic = value => format(value)+' м³';
    const linear = value => format(value)+' м';
    const {blocks,cylinders} = data;
    const frustum = data.lower && data.upper && data.height;
    const lines = [];
    let result;
    if (frustum || data.pit || data.box) {
      const [length,width,depth] = data.pit || data.box || [];
      const [a,b,u,v,h] = frustum ? [...data.lower,...data.upper,data.height] : [length,width,0,0,depth];
      result = calculateBackfill(frustum ? 'frustum' : data.pit ? 'pyramid' : 'box',{a,b,u,v,h},blocks,cylinders);
      if (!result.error) {
        heading.textContent = blocks.length || cylinders.length ? 'Объём обратной засыпки' :
          frustum ? 'Объём усечённой пирамиды' : data.pit ? 'Объём пирамиды' : 'Объём прямоугольного котлована';
        lines.push(frustum ? 'Vкотлована = H / 6 × (Sниз + 4 × Sсередина + Sверх) = '+cubic(result.pit) :
          'V = '+linear(a)+' × '+linear(b)+' × '+linear(h)+(data.pit ? ' / 3' : '')+' = '+cubic(result.pit));
        if (blocks.length || cylinders.length) lines.push('Vзасыпки = '+cubic(result.pit)+' − '+cubic(result.occupied)+' = '+cubic(result.volume));
      }
    } else {
      const volumes = calculateOccupiedVolumes(blocks,cylinders);
      heading.textContent = 'Общий объём тел';
      result = {...volumes,volume:volumes.occupied};
    }
    if (result.error) {
      status.textContent = result.error;
      return;
    }
    blocks.forEach((dimensions,index) => lines.push('Параллелепипед '+(index+1)+' = '+dimensions.map(linear).join(' × ')+' = '+cubic(result.blockVolumes[index])));
    cylinders.forEach(([outer,inner,height],index) => lines.push('Цилиндр '+(index+1)+' = π / 4 × (('+linear(outer)+')² − ('+linear(inner)+')²) × '+linear(height)+' ≈ '+cubic(result.cylinderVolumes[index])));
    output.textContent = cubic(result.volume);
    formula.textContent = lines.join('\n');
    status.textContent = 'Расчёт выполнен по проверенным подписям.';
  });
  byId('backfill-import').addEventListener('click',() => {
    const data = readImageData();
    if (!data) return;
    if ((data.pit || data.box) && !data.lower) {
      status.textContent = 'Для переноса в обратную засыпку укажите оба основания и высоту усечённой пирамиды.';
      return;
    }
    byId('backfill').dispatchEvent(new CustomEvent('imagevolumes',{detail:data}));
    location.hash = 'backfill';
  });
}

if (typeof document !== 'undefined') {
  setup();
  setupProjectSearch();
  setupBackfill();
  setupImageVolume();
}
if (typeof module !== 'undefined') module.exports = {calculate,generateDraft,importData,findProjectPassages,calculateBackfill,parseBackfillDimensions};
