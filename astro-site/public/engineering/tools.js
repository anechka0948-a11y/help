'use strict';

function toolNumber(input) {
  const raw = input.value.trim().replace(',','.');
  return /^(?:\d+(?:\.\d*)?|\.\d+)$/.test(raw) ? Number(raw) : NaN;
}

function toolField(name,value,onChange) {
  const label = document.createElement('label');
  const input = document.createElement('input');
  label.textContent = name;
  input.inputMode = 'decimal';
  input.value = value;
  input.addEventListener('input',onChange);
  label.append(input);
  return {label,input};
}

function calculateArea(shape,{a,b,u,v,h,d}) {
  if (shape === 'cylinder') {
    const base = Math.PI*(d/2)**2;
    const side = Math.PI*d*h;
    return {base,side,total:side+2*base};
  }
  const base = a*b;
  if (shape === 'box') {
    const side = 2*(a+b)*h;
    return {base,side,total:2*base+side};
  }
  const upper = shape === 'frustum' ? u*v : 0;
  if (shape === 'frustum' && (u === a || Math.abs(u/a-v/b) > 1e-8*Math.max(u/a,v/b))) return {error:'Введите подобные основания разного размера.'};
  const alongWidth = Math.hypot(h,Math.abs(b-(v || 0))/2);
  const alongLength = Math.hypot(h,Math.abs(a-(u || 0))/2);
  const side = (a+(u || 0))*alongWidth+(b+(v || 0))*alongLength;
  return {base,upper,alongWidth,alongLength,side,total:base+upper+side};
}

function setupArea() {
  const choices = byId('area-shapes');
  const fields = byId('area-fields');
  const stored = new Map();
  let shape = 'pyramid';
  function update() {
    const values = Object.fromEntries([...fields.querySelectorAll('input')].map(input => [input.name,toolNumber(input)]));
    drawFigure(byId('area-diagram'),shape,values);
    const out = byId('area-total');
    const status = byId('area-status');
    const formula = byId('area-formula');
    const area = value => format(value)+' м²';
    out.textContent = '—';
    status.textContent = '';
    formula.textContent = '';
    if (Object.values(values).some(value => !Number.isFinite(value) || value <= 0)) {
      status.textContent = 'Введите положительные размеры.';
      return;
    }
    const result = calculateArea(shape,values);
    if (result.error || !Number.isFinite(result.total)) {
      status.textContent = result.error || 'Проверьте диапазон размеров.';
      return;
    }
    const {a,b,u,v,h,d} = values;
    out.textContent = area(result.total);
    if (shape === 'cylinder') {
      formula.textContent = 'Одно основание = π × (d / 2)² = π × ('+format(d)+' / 2)² ≈ '+area(result.base)+
        '\nБоковая площадь = π × d × H = π × '+format(d)+' × '+format(h)+' ≈ '+area(result.side)+
        '\nПолная площадь = боковая площадь + 2 × площадь основания';
    } else if (shape === 'box') {
      formula.textContent = 'Sосн = a × b = '+format(a)+' м × '+format(b)+' м = '+area(result.base)+
        '\nSбок = 2 × (a + b) × H = 2 × ('+format(a)+' м + '+format(b)+' м) × '+format(h)+' м = '+area(result.side)+
        '\nSполн = 2 × Sосн + Sбок = '+area(result.total);
    } else {
      const frustum = shape === 'frustum';
      formula.textContent = 'Нижнее основание = '+format(a)+' × '+format(b)+' = '+area(result.base)+
        (frustum ? '\nВерхнее основание = '+format(u)+' × '+format(v)+' = '+area(result.upper) : '')+
        '\nВысоты боковых граней ℓₐ и ℓᵦ = √(H² + (Δ / 2)²), где Δ — разность поперечных размеров'+
        '\nℓₐ ≈ '+format(result.alongWidth)+' м, ℓᵦ ≈ '+format(result.alongLength)+' м'+
        '\nБоковая площадь = '+(frustum ? '(a₁ + a₂) × ℓₐ + (b₁ + b₂) × ℓᵦ' : 'a × ℓₐ + b × ℓᵦ')+
        ' ≈ '+area(result.side)+'\nПолная площадь = боковая площадь + площадь '+(frustum?'оснований':'основания');
    }
  }
  function render() {
    if (!stored.has(shape)) {
      stored.set(shape,shapes[shape].fields.map(([id,label,value]) => {
        const field = toolField(label+' (м)',value,update);
        field.input.name = id;
        return field.label;
      }));
    }
    fields.replaceChildren(...stored.get(shape));
    byId('area-note').textContent = shape === 'pyramid' ? 'Вершина над центром прямоугольного основания.' : shapeNote[shape];
    for (const button of choices.children) {
      const active = button.dataset.shape === shape;
      button.classList.toggle('active',active);
      button.setAttribute('aria-pressed',String(active));
    }
    update();
  }
  for (const key of ['pyramid','frustum','cylinder','box']) {
    const button = document.createElement('button');
    button.type = 'button';
    button.dataset.shape = key;
    button.textContent = shapes[key].label;
    button.addEventListener('click',() => { shape = key; render(); });
    choices.append(button);
  }
  render();
}

function drawDiagramNote(ctx,symbol,point,label) {
  ctx.save();
  ctx.strokeStyle = '#52647f';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(...point);
  ctx.lineTo(...label);
  ctx.stroke();
  drawFigureLabel(ctx,symbol,...label);
  ctx.restore();
}

function drawRectangularPreview(canvas,title,length,width,measurements,paint,annotate) {
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0,0,canvas.width,canvas.height);
  canvas.setAttribute('aria-label',title);
  renderMeasurements(canvas.getAttribute('aria-describedby'),measurements);
  if ([length,width].some(value => !Number.isFinite(value) || value <= 0)) return;
  const height = canvas.height-70;
  const scale = Math.min((canvas.width-130)/length,height/width);
  const w = length*scale, h = width*scale;
  const x = (canvas.width-w)/2, y = (height-h)/2+18;
  ctx.save();
  ctx.beginPath();
  ctx.rect(x,y,w,h);
  ctx.clip();
  paint(ctx,x,y,w,h,scale);
  ctx.restore();
  ctx.strokeStyle = '#20332a';
  ctx.lineWidth = 2;
  ctx.strokeRect(x,y,w,h);
  const inside = [x+w/2,y+h/2];
  drawDimensionLine(ctx,[x,y+h],[x+w,y+h],measurements[0].symbol,17,inside);
  drawDimensionLine(ctx,[x,y],[x,y+h],measurements[1].symbol,25,inside);
  if (annotate) annotate(ctx,x,y,w,h,scale);
}

function calculateRebar(batches) {
  const items = batches.map(([diameter,length,count]) => {
    const massPerMetre = 7850 * Math.PI/4 * (diameter/1000)**2;
    return {massPerMetre,length:length*count,mass:massPerMetre*length*count};
  });
  return {items,length:items.reduce((sum,item) => sum+item.length,0),mass:items.reduce((sum,item) => sum+item.mass,0)};
}

function calculateRebarGrid({length,width,diameter,step,cover,layers}) {
  const endCover = cover/1000;
  const axisCover = endCover+diameter/2000;
  const spanLength = length-2*axisCover;
  const spanWidth = width-2*axisCover;
  if (spanLength <= 0 || spanWidth <= 0) return {error:'При таком защитном слое арматура не помещается в теле.'};
  if (step < diameter) return {error:'Шаг между осями должен быть не меньше диаметра стержня.'};
  const intervals = span => {
    const ratio = span*1000/step;
    return Math.max(1,Math.ceil(ratio-8*Number.EPSILON*ratio));
  };
  const acrossWidth = intervals(spanWidth);
  const acrossLength = intervals(spanLength);
  if (spanWidth*1000/acrossWidth < diameter || spanLength*1000/acrossLength < diameter) {
    return {error:'При этих размерах соседние стержни пересекаются. Проверьте диаметр, защитный слой и шаг.'};
  }
  const alongLength = {count:acrossWidth+1,length:length-2*endCover};
  const alongWidth = {count:acrossLength+1,length:width-2*endCover};
  if (![alongLength.count*layers,alongWidth.count*layers].every(Number.isSafeInteger)) return {error:'Проверьте диапазон размеров и шаг укладки.'};
  const result = calculateRebar([
    [diameter,alongLength.length,alongLength.count*layers],
    [diameter,alongWidth.length,alongWidth.count*layers]
  ]);
  if (!Number.isFinite(result.mass) || !Number.isFinite(result.length)) return {error:'Проверьте диапазон размеров.'};
  return {...result,alongLength,alongWidth,spanLength,spanWidth};
}

function setupRebarGrid() {
  const definitions = [
    ['length','Длина тела, м',6], ['width','Ширина тела, м',4],
    ['diameter','Диаметр арматуры, мм',12], ['step','Шаг между осями, мм',200],
    ['cover','Защитный слой, мм',40], ['layers','Количество одинаковых сеток',1]
  ];
  const fields = byId('rebar-grid-fields');
  const inputs = definitions.map(([id,label,value]) => {
    const field = toolField(label,value,update);
    fields.append(field.label);
    return [id,field.input];
  });
  function update() {
    const data = Object.fromEntries(inputs.map(([id,input]) => [id,toolNumber(input)]));
    const out = byId('rebar-grid-weight');
    const units = byId('rebar-grid-units');
    const status = byId('rebar-grid-status');
    const formula = byId('rebar-grid-formula');
    const diagram = byId('rebar-diagram');
    diagram.getContext('2d').clearRect(0,0,diagram.width,diagram.height);
    renderMeasurements('rebar-measurements',[]);
    out.textContent = '—';
    units.textContent = '';
    status.textContent = '';
    formula.textContent = '';
    if (Object.entries(data).some(([id,value]) => !Number.isFinite(value) || (id === 'cover' ? value < 0 : value <= 0)) ||
        !Number.isSafeInteger(data.layers)) {
      status.textContent = 'Заполните размеры и шаг. Количество сеток должно быть целым положительным числом.';
      return;
    }
    const result = calculateRebarGrid(data);
    if (result.error) {
      status.textContent = result.error;
      return;
    }
    const {alongLength,alongWidth,spanLength,spanWidth} = result;
    drawRectangularPreview(diagram,'Схема арматурной сетки сверху',data.length,data.width,
      [dimensionValue('L',data.length,'м','Длина тела'),dimensionValue('B',data.width,'м','Ширина тела'),
        dimensionValue('d',data.diameter,'мм','Диаметр стержня'),dimensionValue('s',data.step,'мм','Шаг между осями')],
      (ctx,x,y,w,h,scale) => {
        const inset = (data.cover+data.diameter/2)/1000*scale;
        const vertical = Math.min(alongWidth.count,36);
        const horizontal = Math.min(alongLength.count,36);
        ctx.strokeStyle = '#52647f';
        ctx.lineWidth = 1.15;
        ctx.beginPath();
        for (let i=0;i<vertical;i++) {
          const xx = x+inset+(w-2*inset)*i/(vertical-1);
          ctx.moveTo(xx,y+inset);
          ctx.lineTo(xx,y+h-inset);
        }
        for (let i=0;i<horizontal;i++) {
          const yy = y+inset+(h-2*inset)*i/(horizontal-1);
          ctx.moveTo(x+inset,yy);
          ctx.lineTo(x+w-inset,yy);
        }
        ctx.stroke();
      },(ctx,x,y,w,h,scale) => {
        const inset = (data.cover+data.diameter/2)/1000*scale;
        const s = (w-2*inset)/(Math.min(alongWidth.count,36)-1);
        drawDiagramNote(ctx,'d',[x+w-inset,y+h*.45],[x+w+30,y+h*.33]);
        const first = x+inset+Math.floor((Math.min(alongWidth.count,36)-1)/2)*s;
        if (s >= 5) drawDimensionLine(ctx,[first,y+inset],[first+s,y+inset],'s',12,[x,y+h]);
        else drawDiagramNote(ctx,'s',[first+s/2,y+inset],[first+18,y-9]);
      });
    const massPerMetre = result.items[0].massPerMetre;
    out.textContent = format(result.mass)+' кг';
    units.textContent = format(result.mass/1000)+' т · '+format(result.length)+' пог. м';
    const line = (axis,bar,span) => axis+' · '+format(bar.count)+' стержней × '+format(bar.length)+' м на сетку (расстояние между крайними осями '+format(span)+' м)';
    formula.textContent = 'Стержней в направлении = ⌈расстояние между крайними осями / шаг⌉ + 1'+
      '\n'+line('Вдоль длины',alongLength,spanWidth)+
      '\n'+line('Вдоль ширины',alongWidth,spanLength)+
      '\nОбщая длина всех сеток = '+format(result.length)+' м'+
      '\nВес 1 м = 7 850 × π / 4 × ('+format(data.diameter)+' / 1 000)² ≈ '+format(massPerMetre)+' кг/м'+
      '\nОбщий вес ≈ '+format(result.length)+' × '+format(massPerMetre)+' ≈ '+format(result.mass)+' кг';
  }
  update();
}

function setupRebar() {
  const rows = byId('rebar-rows');
  const add = byId('rebar-add');
  function update() {
    const batches = [...rows.children].map(row => [...row.querySelectorAll('input')].map(toolNumber));
    const status = byId('rebar-status');
    const formula = byId('rebar-formula');
    const total = byId('rebar-total');
    total.textContent = '—';
    byId('rebar-length').textContent = '';
    formula.textContent = 'Масса = 7 850 × π / 4 × (d / 1 000)² × длина стержня × количество';
    status.textContent = '';
    if (batches.some(([d,l,n]) => !Number.isFinite(d) || !Number.isFinite(l) || d <= 0 || l <= 0 || !Number.isSafeInteger(n) || n < 1)) {
      status.textContent = 'Укажите положительный диаметр и длину и целое число стержней.';
      return;
    }
    const result = calculateRebar(batches);
    if (!Number.isFinite(result.mass) || !Number.isFinite(result.length)) {
      status.textContent = 'Проверьте диапазон размеров.';
      return;
    }
    total.textContent = format(result.mass)+' кг';
    byId('rebar-length').textContent = format(result.mass/1000)+' т · '+format(result.length)+' пог. м';
    formula.textContent += '\n'+result.items.map((item,index) => 'Партия '+(index+1)+' · '+format(item.massPerMetre)+' кг/м × '+format(item.length)+' м ≈ '+format(item.mass)+' кг').join('\n');
  }
  function refreshRows() {
    [...rows.children].forEach((row,index) => {
      row.querySelector('legend').textContent = 'Партия '+(index+1);
      row.querySelector('button').hidden = rows.children.length === 1;
    });
    add.disabled = rows.children.length >= 50;
    update();
  }
  function addBatch() {
    const row = document.createElement('fieldset');
    const legend = document.createElement('legend');
    const fields = document.createElement('div');
    fields.className = 'dimensions';
    fields.append(...[['Диаметр, мм',12],['Длина стержня, м',6],['Количество стержней',10]].map(([label,value]) => toolField(label,value,update).label));
    const remove = document.createElement('button');
    remove.type = 'button';
    remove.textContent = 'Удалить партию';
    remove.addEventListener('click',() => {row.remove();refreshRows();});
    row.append(legend,fields,remove);
    rows.append(row);
    refreshRows();
  }
  add.addEventListener('click',addBatch);
  addBatch();
}

function calculateBrick({wallLength,wallHeight,thickness,openings,length,width,height,joint,reserve}) {
  const netArea = wallLength*wallHeight-openings;
  const adjustedVolume = netArea*(thickness+joint/1000);
  const moduleVolume = [length,width,height].reduce((volume,size) => volume*(size+joint)/1000,1);
  const exact = adjustedVolume/moduleVolume;
  const ceil = value => Math.ceil(value-8*Number.EPSILON*Math.abs(value));
  return {netArea,wallVolume:netArea*thickness,moduleVolume,base:ceil(exact),total:ceil(exact*(1+reserve/100))};
}

function setupBrick() {
  const fields = byId('brick-fields');
  const chooser = byId('brick-material');
  const materials = {
    brick:{noun:'кирпича',plural:'Кирпичей',sizes:[0.12,250,120,65,10]},
    aerated:{noun:'газоблока',plural:'Газоблоков',sizes:[0.2,625,200,250,2]},
    foam:{noun:'пеноблока',plural:'Пеноблоков',sizes:[0.2,600,200,300,10]}
  };
  const materialKeys = ['thickness','length','width','height','joint'];
  const materialValues = new Map(Object.entries(materials).map(([id,{sizes}]) => [id,sizes.map(String)]));
  let selectedMaterial = checkedChoice(chooser).value;
  const config = [
    ['wallLength','Длина стены, м',5],['wallHeight','Высота стены, м',3],['thickness','Толщина кладки, м',0.12],
    ['openings','Суммарная площадь проёмов, м²',0],['length','Длина кирпича, мм',250],
    ['width','Ширина кирпича, мм',120],['height','Высота кирпича, мм',65],
    ['joint','Толщина шва, мм',10],['reserve','Запас, %',5]
  ];
  const inputs = new Map(config.map(([id,label,value]) => {
    const field = toolField(label,value,update);
    fields.append(field.label);
    return [id,field];
  }));
  chooser.addEventListener('change',() => {
    materialValues.set(selectedMaterial,materialKeys.map(id => inputs.get(id).input.value));
    selectedMaterial = checkedChoice(chooser).value;
    materialValues.get(selectedMaterial).forEach((value,index) => {inputs.get(materialKeys[index]).input.value = value;});
    for (const [id,label] of [['length','Длина'],['width','Ширина'],['height','Высота']]) {
      inputs.get(id).label.firstChild.textContent = label+' '+materials[selectedMaterial].noun+', мм';
    }
    update();
  });
  function update() {
    const material = materials[selectedMaterial];
    const values = Object.fromEntries([...inputs].map(([id,field]) => [id,toolNumber(field.input)]));
    const {wallLength,wallHeight,thickness,openings,joint,reserve} = values;
    const out = byId('brick-total');
    const status = byId('brick-status');
    const formula = byId('brick-formula');
    const diagram = byId('brick-diagram');
    diagram.getContext('2d').clearRect(0,0,diagram.width,diagram.height);
    renderMeasurements('brick-measurements',[]);
    byId('brick-result-heading').textContent = material.plural+' к закупке';
    out.textContent = '—';
    status.textContent = '';
    formula.textContent = '';
    if (Object.entries(values).some(([id,value]) => !Number.isFinite(value) || (['openings','joint','reserve'].includes(id) ? value < 0 : value <= 0))) {
      status.textContent = 'Проверьте размеры, площадь проёмов, шов и запас.';
      return;
    }
    const result = calculateBrick(values);
    if (result.netArea < 0 || !Number.isFinite(result.total)) {
      status.textContent = result.netArea < 0 ? 'Площадь проёмов больше площади стены.' : 'Проверьте диапазон размеров.';
      return;
    }
    out.textContent = format(result.total)+' шт.';
    drawRectangularPreview(diagram,'Условный фасад кладки из '+material.noun,wallLength,wallHeight,
      [dimensionValue('L',wallLength,'м','Длина стены'),dimensionValue('H',wallHeight,'м','Высота стены'),
        dimensionValue('s',joint,'мм','Толщина шва')],
      (ctx,x,y,w,h,scale) => {
        const unitWidth = Math.max(20,(values.length+joint)/1000*scale);
        const rowHeight = Math.max(12,(values.height+joint)/1000*scale);
        for (let row=0;row*rowHeight<h;row++) {
          const shift = (row%2)*unitWidth/2;
          for (let column=-1;column*unitWidth<w;column++) {
            ctx.strokeStyle = '#52647f';
            ctx.lineWidth = 1;
            ctx.strokeRect(x+column*unitWidth+shift,y+row*rowHeight,unitWidth-2,rowHeight-2);
          }
        }
      },(ctx,x,y,w,h,scale) => {
        const row = Math.max(12,(values.height+joint)/1000*scale);
        drawDiagramNote(ctx,'s',[x+w-7,y+Math.min(row,h)*.98],[x+w+21,y+Math.min(row,h)]);
      });
    formula.textContent = 'Формулы\nSчист = L × H − Sпроёмов\nVкладки = Sчист × t\nN = ⌈Sчист × (t + s) / ((a + s)(b + s)(h + s)) × (1 + z / 100)⌉'+
      '\nL и H — размеры стены, t — её толщина, a, b и h — размеры '+material.noun+', s — шов, z — запас в процентах. Все линейные размеры в формуле — в метрах.'+
      '\n\nПодстановка\nЧистая площадь = '+format(wallLength)+' м × '+format(wallHeight)+' м − '+format(openings)+' м² = '+format(result.netArea)+' м²'+
      '\nОбъём кладки = '+format(result.netArea)+' × '+format(thickness)+' = '+format(result.wallVolume)+' м³'+
      '\n'+material.plural+' без запаса = площадь × (толщина кладки + шов) / объём '+material.noun+' со швами ≈ '+format(result.base)+' шт.'+
      '\nОбъём '+material.noun+' со швами = (длина + шов) × (ширина + шов) × (высота + шов) = '+format(result.moduleVolume)+' м³'+
      '\nШов '+format(joint)+' мм · запас '+format(reserve)+'% · итог округлён вверх';
  }
  update();
}

function foundationQuantities(type,{length,width,height,band,diameter,count = 1,reserve}) {
  let baseArea, side;
  if (type === 'strip') {
    if (2*band >= Math.min(length,width)) return {error:'Две ширины ленты должны быть меньше наружного размера по каждой оси.'};
    const innerLength = length-2*band;
    const innerWidth = width-2*band;
    baseArea = 2*band*(length+innerWidth);
    side = 2*(length+width+innerLength+innerWidth)*height;
  } else if (type === 'pile') {
    baseArea = Math.PI*(diameter/2)**2;
    side = Math.PI*diameter*height;
  } else {
    baseArea = length*width;
    side = 2*(length+width)*height;
  }
  const unitVolume = baseArea*height;
  const volume = unitVolume*count;
  const total = volume*(1+reserve/100);
  const sideArea = side*count;
  if (![baseArea,unitVolume,volume,total,sideArea].every(Number.isFinite) || unitVolume <= 0) {
    return {error:'Проверьте диапазон размеров.'};
  }
  return {baseArea,unitVolume,volume,total,sideArea,count};
}

function setupFoundation() {
  const select = byId('foundation-type');
  const fields = byId('foundation-fields');
  const reserve = byId('foundation-reserve');
  const rectangle = [['length','Длина, м',6],['width','Ширина, м',4]];
  const options = {
    slab:[...rectangle,['height','Толщина плиты, м',0.3]],
    strip:[['length','Наружная длина, м',10],['width','Наружная ширина, м',8],
      ['band','Ширина ленты, м',0.4],['height','Высота ленты, м',0.6]],
    pad:[['length','Длина подошвы, м',1.8],['width','Ширина подошвы, м',1.5],
      ['height','Толщина подошвы, м',0.4],['count','Количество одинаковых подошв',4]],
    pile:[['diameter','Диаметр сваи, м',0.4],['height','Длина бетонной части сваи, м',6],['count','Количество одинаковых свай',8]]
  };
  const descriptions = {
    slab:'Плита постоянной толщины. Размеры задаются по наружному контуру.',
    strip:'Один замкнутый наружный контур одинаковой ширины и высоты по всему периметру.',
    pad:'Одинаковые подошвы постоянной толщины. Подколонники и ступени можно посчитать отдельными объёмами.',
    pile:'Сваи одинакового диаметра. Объём ростверка и уширений считается отдельно.'
  };
  const inputs = new Map();
  const metre = value => format(value)+' м';
  const square = value => format(value)+' м²';
  const cubic = value => format(value)+' м³';
  function render() {
    const type = checkedChoice(select).value;
    if (!inputs.has(type)) inputs.set(type,options[type].map(([id,label,value]) => [id,toolField(label,value,update)]));
    fields.replaceChildren(...inputs.get(type).map(([,field]) => field.label));
    byId('foundation-description').textContent = descriptions[type];
    update();
  }
  function update() {
    const type = checkedChoice(select).value;
    const dimensions = Object.fromEntries(inputs.get(type).map(([id,field]) => [id,toolNumber(field.input)]));
    const extra = toolNumber(reserve);
    const output = byId('foundation-total');
    const status = byId('foundation-status');
    const formula = byId('foundation-formula');
    const diagram = byId('foundation-diagram');
    diagram.getContext('2d').clearRect(0,0,diagram.width,diagram.height);
    renderMeasurements('foundation-measurements',[]);
    output.textContent = '—';
    status.textContent = '';
    formula.textContent = '';
    if (Object.values(dimensions).some(value => !Number.isFinite(value) || value <= 0) || !Number.isFinite(extra) || extra < 0 ||
        ('count' in dimensions && !Number.isSafeInteger(dimensions.count))) {
      status.textContent = 'Введите положительные размеры, целое количество элементов и неотрицательный запас.';
      return;
    }
    const result = foundationQuantities(type,{...dimensions,reserve:extra});
    if (result.error) {
      status.textContent = result.error;
      return;
    }
    output.textContent = cubic(result.total);
    const {length,width,height,band,diameter} = dimensions;
    if (type === 'pile') {
      drawFigure(diagram,'cylinder',{d:diameter,h:height},'м','Буронабивная свая');
    } else {
      const measurements = [
        dimensionValue('L',length,'м',type === 'strip' ? 'Наружная длина ленты' : 'Длина'),
        dimensionValue('B',width,'м',type === 'strip' ? 'Наружная ширина контура' : 'Ширина'),
        dimensionValue('H',height,'м',type === 'strip' ? 'Высота ленты' : 'Толщина'),
      ];
      if (type === 'strip') measurements.push(dimensionValue('b',band,'м','Ширина ленты'));
      diagram.setAttribute('aria-label', {
        slab:'Фундаментная плита', strip:'Замкнутая фундаментная лента', pad:'Подошва фундамента'
      }[type]);
      renderMeasurements('foundation-measurements',measurements);
      drawPitDiagram(diagram,[length,width],[length,width],height,-Math.PI/5,{
        dimensions:measurements.slice(0,3).map(({symbol}) => symbol), band
      });
    }
    const base = type === 'strip'
      ? 'Площадь ленты = '+metre(length)+' × '+metre(width)+' − '+metre(length-2*band)+' × '+metre(width-2*band)
      : type === 'pile' ? 'Площадь сечения сваи = π × ('+metre(diameter)+' / 2)²'
      : 'Площадь основания = '+metre(length)+' × '+metre(width);
    const baseFormula = type === 'strip' ? 'S = L × B − (L − 2b) × (B − 2b)' : type === 'pile' ? 'S = π × (d / 2)²' : 'S = L × B';
    const sideFormula = type === 'strip' ? 'Sбок = 2 × (L + B + (L − 2b) + (B − 2b)) × H' :
      type === 'pile' ? 'Sбок = π × d × H × n' : 'Sбок = 2 × (L + B) × H × n';
    formula.textContent = 'Формулы\n'+baseFormula+'\nV = S × H × n\n'+sideFormula+
      '\nVзап = V × (1 + z / 100)\nH — высота или длина сваи, n — количество элементов, z — запас в процентах.'+
      '\n\nПодстановка\n'+base+' ≈ '+square(result.baseArea)+
      '\nОбъём одного элемента = '+square(result.baseArea)+' × '+metre(height)+' ≈ '+cubic(result.unitVolume)+
      (result.count > 1 ? '\nОбъём всех элементов = '+cubic(result.unitVolume)+' × '+format(result.count)+' ≈ '+cubic(result.volume) : '')+
      '\nБоковая поверхность всех элементов ≈ '+square(result.sideArea)+
      '\nБетон с запасом = '+cubic(result.volume)+' × (1 + '+format(extra)+' / 100) ≈ '+cubic(result.total);
  }
  select.addEventListener('change',render);
  reserve.addEventListener('input',update);
  render();
}

function excavationQuantities({length,width,depth,loosen},mode,fields) {
  const perimeter = 2*(length+width);
  const volume = length*width*depth;
  const result = {perimeter,volume,looseVolume:volume*loosen,wallArea:perimeter*depth};
  const count = (span,unit) => {
    const ratio = span/unit;
    return Math.max(1,Math.ceil(ratio-8*Number.EPSILON*ratio));
  };
  if (mode === 'boards' || mode === 'combined') {
    const {boardHeight,boardLength,boardWidth,boardThickness} = fields;
    if (boardHeight > depth) return {...result,error:'Высота обшивки больше глубины котлована.'};
    const courses = count(boardHeight,boardWidth/1000);
    const longSide = count(length,boardLength);
    const shortSide = count(width,boardLength);
    const quantity = 2*(longSide+shortSide)*courses;
    result.boards = {courses,longSide,shortSide,quantity,area:perimeter*boardHeight,
      timber:quantity*boardLength*boardWidth/1000*boardThickness/1000};
  }
  if (mode === 'pipes' || mode === 'combined') {
    const {pipeStep,pipeLength,pipeDiameter,pipeThickness} = fields;
    if (pipeThickness >= pipeDiameter/2) return {...result,error:'Толщина стенки трубы должна быть меньше половины наружного диаметра.'};
    const longSide = count(length,pipeStep);
    const shortSide = count(width,pipeStep);
    const quantity = 2*(longSide+shortSide);
    const linear = quantity*pipeLength;
    const kgPerMetre = 7850*Math.PI*pipeThickness*(pipeDiameter-pipeThickness)/1_000_000;
    result.pipes = {longSide,shortSide,quantity,linear,kgPerMetre,weight:linear*kgPerMetre};
  }
  if (mode === 'sheet') {
    const {sheetWidth,sheetLength} = fields;
    const longSide = count(length,sheetWidth/1000);
    const shortSide = count(width,sheetWidth/1000);
    const quantity = 2*(longSide+shortSide);
    result.sheet = {longSide,shortSide,quantity,linear:quantity*sheetLength,area:quantity*sheetLength*sheetWidth/1000};
  }
  return result;
}

function setupExcavation() {
  const mode = byId('excavation-mode');
  const draw = setupExcavationDrawing();
  let drawingSource;
  const transfer = byId('excavation-to-backfill');
  const preview = byId('excavation-preview');
  const openDrawing = byId('excavation-to-drawing');
  const geometry = [
    ['length','Длина выемки, м',10],['width','Ширина выемки, м',6],
    ['depth','Глубина выемки, м',3],['loosen','Коэффициент разрыхления',1]
  ];
  const options = {
    boards:[
      ['boardHeight','Высота обшивки, м'],['boardLength','Длина одной доски, м'],
      ['boardWidth','Ширина доски, мм'],['boardThickness','Толщина доски, мм']
    ],
    pipes:[
      ['pipeStep','Максимальный шаг труб по проекту, м'],['pipeLength','Полная длина трубы по проекту, м'],
      ['pipeDiameter','Наружный диаметр трубы, мм'],['pipeThickness','Толщина стенки, мм']
    ],
    sheet:[['sheetWidth','Рабочая ширина профиля, мм'],['sheetLength','Полная длина профиля по проекту, м']]
  };
  const notes = {
    boards:'Сплошная горизонтальная обшивка по четырём стенкам. Количество досок — на прямые участки, без повторного использования обрезков. Стойки и распорки оформляются отдельно.',
    pipes:'Одна труба на каждом углу с распределением промежуточных стоек по сторонам. Длину трубы укажите целиком, включая проектное заглубление.',
    combined:'Считаются трубы по периметру и сплошная горизонтальная забирка. Раскрой досок по конкретным пролётам уточняется по чертежу.',
    sheet:'Раскладка прямых участков по рабочей ширине профиля. Угловые элементы по узлам учитываются отдельно.'
  };
  const toFields = list => new Map(list.map(([id,label,initial]) => [id,toolField(label,initial ?? '',update)]));
  const initial = toFields(geometry);
  byId('excavation-dimensions').append(...[...initial.values()].map(field => field.label));
  const groups = Object.fromEntries(Object.entries(options).map(([id,list]) => [id,toFields(list)]));
  const activeGroups = () => mode.value === 'combined' ? ['pipes','boards'] : [mode.value];
  const readFields = fields => Object.fromEntries([...fields].map(([id,field]) => [id,toolNumber(field.input)]));
  const meters = number => format(number)+' м';
  const square = number => format(number)+' м²';
  const cubic = number => format(number)+' м³';
  const pieces = number => format(number)+' шт.';
  function render() {
    const fields = activeGroups().map(group => {
      const box = document.createElement('fieldset');
      const legend = document.createElement('legend');
      legend.textContent = {boards:'Доски',pipes:'Трубы-стойки',sheet:'Шпунтовые профили'}[group];
      const dimensions = document.createElement('div');
      dimensions.className = 'dimensions';
      dimensions.append(...[...groups[group].values()].map(field => field.label));
      box.append(legend,dimensions);
      return box;
    });
    byId('excavation-shoring').replaceChildren(...fields);
    byId('excavation-hint').textContent = notes[mode.value];
    update();
  }
  function update() {
    const {length,width,depth,loosen} = readFields(initial);
    const dimensions = {length,width,depth};
    byId('backfill').dispatchEvent(new CustomEvent('excavationdimensions',{detail:dimensions}));
    const validDimensions = Object.values(dimensions).every(value => Number.isFinite(value) && value > 0);
    const measurements = [dimensionValue('L',length,'м','Длина выемки'),dimensionValue('B',width,'м','Ширина выемки'),
      dimensionValue('H',depth,'м','Глубина выемки')];
    renderMeasurements('excavation-measurements',measurements);
    if (validDimensions) {
      drawPitDiagram(preview,[length,width],[length,width],depth,-Math.PI/5,{
        openTop:true,dimensions:measurements.map(({symbol}) => symbol)
      });
    } else {
      preview.getContext('2d').clearRect(0,0,preview.width,preview.height);
    }
    transfer.disabled = !validDimensions;
    openDrawing.disabled = !validDimensions;
    const output = byId('excavation-volume');
    const status = byId('excavation-status');
    const formula = byId('excavation-formula');
    const shoring = byId('excavation-shoring-result');
    const shoringStatus = byId('excavation-shoring-status');
    output.textContent = '—';
    status.textContent = '';
    formula.textContent = '';
    shoring.textContent = '';
    shoringStatus.textContent = '';
    const fields = Object.assign({},...activeGroups().map(group => readFields(groups[group])));
    const validFields = Object.values(fields).every(value => Number.isFinite(value) && value > 0);
    const result = validDimensions ? excavationQuantities({...dimensions,loosen},mode.value,fields) : {};
    const support = {mode:mode.value,name:mode.selectedOptions[0].textContent,pipes:validFields && !result.error ? result.pipes : undefined};
    drawingSource = validDimensions ? {dimensions,support} : null;
    draw(dimensions,support);
    if (!validDimensions || !Number.isFinite(loosen) || loosen < 1) {
      status.textContent = 'Задайте положительные размеры и коэффициент разрыхления не меньше 1.';
      return;
    }
    if (![result.volume,result.looseVolume,result.wallArea].every(Number.isFinite)) {
      status.textContent = 'Проверьте диапазон размеров.';
      return;
    }
    output.textContent = cubic(result.volume);
    formula.textContent = 'Формулы\nV = L × B × H\nVрыхл = V × Kр\nP = 2 × (L + B)\nSстен = P × H'+
      '\nL — длина, B — ширина, H — глубина, Kр — коэффициент разрыхления.'+
      '\n\nПодстановка\nV = '+meters(length)+' × '+meters(width)+' × '+meters(depth)+' = '+cubic(result.volume)+
      '\nРазрыхлённый грунт = '+cubic(result.volume)+' × '+format(loosen)+' = '+cubic(result.looseVolume)+
      '\nПериметр выемки = '+meters(result.perimeter)+'\nПлощадь вертикальных стенок = '+square(result.wallArea);
    if (!validFields) {
      shoringStatus.textContent = 'Для ведомости заполните размеры элементов по проекту.';
      return;
    }
    if (result.error) {
      shoringStatus.textContent = result.error;
      return;
    }
    const {boards,pipes,sheet} = result;
    if ([boards,pipes,sheet].filter(Boolean).some(item => !Number.isSafeInteger(item.quantity) || Object.values(item).some(value => !Number.isFinite(value)))) {
      shoringStatus.textContent = 'Проверьте диапазон размеров крепления.';
      return;
    }
    const lines = [];
    if (boards) lines.push(
      'Деревянная забирка — '+square(boards.area),
      'Рядов по высоте = ⌈'+meters(fields.boardHeight)+' / '+meters(fields.boardWidth/1000)+'⌉ = '+boards.courses,
      'Досок = 2 × ('+boards.longSide+' + '+boards.shortSide+') × '+boards.courses+' = '+pieces(boards.quantity),
      'Объём досок по полным размерам — '+cubic(boards.timber)
    );
    if (pipes) lines.push(
      'Трубы-стойки = 2 × ('+pipes.longSide+' + '+pipes.shortSide+') = '+pieces(pipes.quantity),
      'Общая длина труб — '+meters(pipes.linear),
      'Масса стали ≈ '+meters(pipes.linear)+' × '+format(pipes.kgPerMetre)+' кг/м ≈ '+format(pipes.weight)+' кг'
    );
    if (sheet) lines.push(
      'Рядовые шпунтовые профили = 2 × ('+sheet.longSide+' + '+sheet.shortSide+') = '+pieces(sheet.quantity),
      'Общая длина профилей — '+meters(sheet.linear),
      'Площадь по рабочей ширине и полной длине — '+square(sheet.area)
    );
    shoring.textContent = lines.join('\n');
  }
  transfer.addEventListener('click',() => {
    const {length,width,depth} = readFields(initial);
    byId('backfill').dispatchEvent(new CustomEvent('excavationdimensions',{detail:{length,width,depth,link:true}}));
    if (location.hash === '#backfill') byId('backfill').scrollIntoView();
    else location.hash = 'backfill';
  });
  openDrawing.addEventListener('click',() => {
    if (location.pathname === '/volumes/') {
      writeEngineeringState('drawing', drawingSource);
      location.assign('/schemes/');
      return;
    }
    const linked = byId('drawing-linked');
    linked.checked = true;
    linked.dispatchEvent(new Event('change'));
    document.querySelector('[data-panel="drawing"]').click();
  });
  mode.addEventListener('change',render);
  render();
  const transferred = location.pathname === '/schemes/' && readEngineeringState('drawing');
  if (transferred) {
    draw(transferred.dimensions,transferred.support);
    const linked = byId('drawing-linked');
    linked.checked = true;
    linked.dispatchEvent(new Event('change'));
    writeEngineeringState('drawing', null);
  }
}

function drawExcavationView(canvas,{length,width,depth},type,axis,cut,offset,support) {
  const ctx = canvas.getContext('2d');
  const ink = '#20332a';
  const accent = '#2d684b';
  const measure = value => format(value)+' м';
  ctx.fillStyle = '#fff';
  ctx.fillRect(0,0,canvas.width,canvas.height);
  ctx.font = '17px Manrope, "Segoe UI", sans-serif';
  ctx.textAlign = 'center';
  function line(x1,y1,x2,y2,color=ink) {
    ctx.strokeStyle = color;
    ctx.beginPath();
    ctx.moveTo(x1,y1);
    ctx.lineTo(x2,y2);
    ctx.stroke();
  }
  function text(value,x,y,color=ink) {
    ctx.fillStyle = color;
    ctx.fillText(value,x,y);
  }
  function dimension(x1,y1,x2,y2,symbol) {
    drawDimensionLine(ctx,[x1,y1],[x2,y2],symbol);
  }
  const horizontal = type === 'plan' || axis === 'length' ? length : width;
  const vertical = type === 'plan' ? width : depth;
  const scale = Math.min(430/horizontal,158/vertical);
  const w = horizontal*scale;
  const h = vertical*scale;
  const x = (canvas.width-w)/2;
  const y = 150-h/2;
  const right = x+w;
  const bottom = y+h;
  text(type === 'plan' ? 'План котлована' : type === 'section' ? 'Разрез А–А' : 'Вид сбоку',canvas.width/2,28);
  ctx.strokeStyle = ink;
  ctx.lineWidth = 2;
  ctx.strokeRect(x,y,w,h);
  const wallColor = support.mode === 'sheet' ? '#2d684b' : '#52647f';
  if (['boards','sheet','combined'].includes(support.mode)) {
    ctx.strokeStyle = wallColor;
    ctx.lineWidth = 3;
    if (type === 'plan') ctx.strokeRect(x,y,w,h);
    else {
      line(x,y,x,bottom,wallColor);
      line(right,y,right,bottom,wallColor);
    }
  }
  const posts = support.pipes;
  if (posts && posts.quantity <= 100 && posts.longSide && posts.shortSide) {
    if (type === 'plan') {
      const marker = (px,py) => {
        ctx.strokeStyle = '#2d684b';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.arc(px,py,3.8,0,2*Math.PI);
        ctx.stroke();
      };
      for (let i=0;i<=posts.longSide;i++) {
        const px = x+w*i/posts.longSide;
        marker(px,y);
        marker(px,bottom);
      }
      for (let i=1;i<posts.shortSide;i++) {
        const py = y+h*i/posts.shortSide;
        marker(x,py);
        marker(right,py);
      }
    } else if (type === 'side') {
      const spans = axis === 'length' ? posts.longSide : posts.shortSide;
      ctx.lineWidth = 2;
      for (let i=0;i<=spans;i++) {
        const px = x+w*i/spans;
        line(px,y,px,bottom,'#2d684b');
      }
    }
  }
  ctx.lineWidth = 1;
  if (type !== 'plan') {
    line(x-25,y,right+25,y);
    if (type === 'section') {
      for (let dy=8;dy<h;dy+=9) {
        line(x-10,y+dy,x,y+dy-6);
        line(right,y+dy,right+10,y+dy-6);
      }
    }
    ctx.textAlign = 'left';
    const levelLabels = h < 34;
    text('±0,000',right+30,levelLabels ? y-8 : y+4);
    text('−'+measure(depth),right+30,levelLabels ? bottom+19 : bottom+4);
    ctx.textAlign = 'center';
  }
  dimension(x,bottom+36,right,bottom+36,type === 'plan' || axis === 'length' ? 'L' : 'B');
  dimension(x-36,y,x-36,bottom,type === 'plan' ? 'B' : 'H');
  text(support.name+(posts && type === 'plan' && posts.quantity <= 100 ? ' · '+format(posts.quantity)+' стоек' : ''),canvas.width/2,284);
  if (type !== 'plan' || cut === 'none') return;
  ctx.setLineDash([6,4]);
  ctx.lineWidth = 1.6;
  if (cut === 'length') {
    const position = y+h*(offset/width);
    line(x-10,position,right+10,position,accent);
    text('А',x-17,position-6,accent);
    text('А',right+17,position-6,accent);
  } else {
    const position = x+w*(offset/length);
    line(position,y-13,position,bottom+13,accent);
    text('А',position+13,y-12,accent);
    text('А',position+13,bottom+18,accent);
  }
  ctx.setLineDash([]);
}

function setupExcavationDrawing() {
  const elevation = byId('excavation-elevation');
  const cut = byId('excavation-cut');
  const offset = byId('excavation-offset');
  const status = byId('excavation-drawing-status');
  const linked = byId('drawing-linked');
  const fields = [['length','Длина, м',10],['width','Ширина, м',6],['depth','Глубина, м',3]].map(([id,label,value]) => {
    const field = toolField(label,value,render);
    byId('drawing-dimensions').append(field.label);
    return [id,field.input];
  });
  const views = ['plan','side','section'];
  const buttons = [...document.querySelectorAll('[data-excavation-download]')];
  const canvases = Object.fromEntries(views.map(view => [view,byId('excavation-'+view)]));
  let source;
  let sourceSupport;
  const manual = new Map(fields.map(([id,input]) => [id,input.value]));
  function render() {
    const geometry = linked.checked ? source : Object.fromEntries(fields.map(([id,input]) => [id,toolNumber(input)]));
    const support = linked.checked ? sourceSupport : {mode:'none',name:'Прямоугольный котлован'};
    const selected = cut.value;
    const showSection = selected !== 'none';
    byId('excavation-offset-label').hidden = !showSection;
    byId('excavation-section-view').hidden = !showSection;
    const valid = !!geometry && Object.values(geometry).every(value => Number.isFinite(value) && value > 0);
    const span = selected === 'length' ? geometry?.width : geometry?.length;
    const distance = offset.value.trim() ? toolNumber(offset) : span/2;
    const validCut = showSection && Number.isFinite(distance) && distance >= 0 && distance <= span;
    if (!valid) status.textContent = 'Введите длину, ширину и глубину выемки.';
    else if (!showSection) status.textContent = 'Выберите разрез, если нужно показать его на схеме.';
    else if (!validCut) status.textContent = 'Смещение разреза должно быть от 0 до '+format(span)+' м.';
    else status.textContent = 'Линия А–А расположена на расстоянии '+format(distance)+' м от края выемки.';
    buttons.forEach(button => {button.disabled = !valid || (button.dataset.excavationDownload === 'section' && !validCut);});
    for (const [view,canvas] of Object.entries(canvases)) {
      canvas.getContext('2d').clearRect(0,0,canvas.width,canvas.height);
      if (!valid || (view === 'section' && !validCut)) {
        renderMeasurements('excavation-'+view+'-measurements',[]);
        continue;
      }
      const axis = view === 'section' ? selected : elevation.value;
      drawExcavationView(canvas,geometry,view,axis,validCut ? selected : 'none',distance,support);
      const alongLength = view === 'plan' || axis === 'length';
      renderMeasurements('excavation-'+view+'-measurements',[
        dimensionValue(alongLength ? 'L' : 'B',alongLength ? geometry.length : geometry.width,'м',alongLength ? 'Длина выемки' : 'Ширина выемки'),
        view === 'plan' ? dimensionValue('B',geometry.width,'м','Ширина выемки') : dimensionValue('H',geometry.depth,'м','Глубина выемки')
      ]);
    }
  }
  function synchronize() {
    for (const [id,input] of fields) {
      input.readOnly = linked.checked;
      input.value = linked.checked ? (Number.isFinite(source?.[id]) ? source[id] : '') : manual.get(id);
    }
    render();
  }
  for (const [id,input] of fields) input.addEventListener('input',() => {if (!linked.checked) manual.set(id,input.value);});
  linked.addEventListener('change',synchronize);
  for (const field of [elevation,cut,offset]) field.addEventListener(field === offset ? 'input' : 'change',render);
  buttons.forEach(button => button.addEventListener('click',() => {
    const view = button.dataset.excavationDownload;
    canvases[view].toBlob(blob => {
      if (!blob) return;
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = {plan:'План котлована.png',side:'Вид сбоку котлована.png',section:'Разрез котлована А–А.png'}[view];
      link.click();
      setTimeout(() => URL.revokeObjectURL(url),2000);
    },'image/png');
  }));
  render();
  return (values,system) => {
    source = values;
    sourceSupport = system;
    if (linked.checked) synchronize();
  };
}

const russianMonths = 'января февраля марта апреля мая июня июля августа сентября октября ноября декабря'.split(' ');
const datePattern = new RegExp('(?<![\\d.])(?:(\\d{4})-(\\d{1,2})-(\\d{1,2})|(\\d{1,2})[./-](\\d{1,2})[./-](\\d{4})|(\\d{1,2})\\s+('+russianMonths.join('|')+')\\s+(\\d{4}))(?!\\d)','i');

function lineDate(line) {
  const match = line.match(datePattern);
  if (!match) return '';
  const [,isoYear,isoMonth,isoDay,day,month,year,wordDay,wordMonth,wordYear] = match;
  const parts = [Number(isoYear || year || wordYear),Number(isoMonth || month || russianMonths.indexOf(wordMonth?.toLowerCase())+1),Number(isoDay || day || wordDay)];
  const [y,m,d] = parts;
  if (y < 1900 || y > 9999) return '';
  const date = new Date(Date.UTC(y,m-1,d));
  return date.getUTCFullYear() === y && date.getUTCMonth() === m-1 && date.getUTCDate() === d ? date.toISOString().slice(0,10) : '';
}

function makeDocumentRows(pages,dated,numbered) {
  const entries = [];
  let current;
  pages.forEach((page,index) => {
    for (const raw of page.split(/\r?\n/)) {
      const line = raw.trim();
      if (!line) continue;
      const date = dated ? lineDate(line) : '';
      if (date || !dated || !current?.date || current.text.length+line.length > 30000) {
        current = {date:date || (dated ? current?.date || '' : ''),text:line,pages:new Set()};
        entries.push(current);
      } else {
        current.text += '\n'+line;
      }
      if (numbered) current.pages.add(index+1);
    }
  });
  if (dated) entries.sort((a,b) => (a.date || '9999-Z').localeCompare(b.date || '9999-Z'));
  return entries.map(row => ({...row,pages:[...row.pages].join(', ')}));
}

function setupTextTable() {
  const input = byId('table-file');
  const editor = byId('table-text');
  const pageSelect = byId('table-page');
  const datedField = byId('table-dated');
  const status = byId('table-status');
  const previewStatus = byId('table-preview-status');
  const preview = byId('table-preview');
  const exportButton = byId('table-export');
  const buildButton = byId('table-build');
  let pages = [''];
  let selectedPage = 0;
  let numbered = false;
  let upload;
  let snapshot;
  let exporting = false;
  function invalidate() {
    snapshot = undefined;
    exportButton.disabled = true;
    preview.replaceChildren();
    previewStatus.textContent = 'Преобразуйте текущий текст для предпросмотра.';
  }
  function setPages(contents,pageNumbers) {
    pages = contents.length ? contents : [''];
    numbered = pageNumbers;
    selectedPage = 0;
    pageSelect.replaceChildren(...pages.map((_,index) => new Option(String(index+1),String(index))));
    byId('table-page-label').hidden = pages.length < 2;
    editor.value = pages[0];
    invalidate();
  }
  editor.addEventListener('input',() => {pages[selectedPage] = editor.value;invalidate();});
  datedField.addEventListener('change',invalidate);
  pageSelect.addEventListener('change',() => {
    selectedPage = Number(pageSelect.value);
    editor.value = pages[selectedPage];
  });
  input.addEventListener('change',async () => {
    upload?.abort();
    const current = new AbortController();
    upload = current;
    buildButton.disabled = false;
    const file = input.files[0];
    const fileName = byId(input.id+'-name');
    fileName.textContent = file?.name ?? '';
    fileName.hidden = !file;
    if (!file) return;
    const type = file.name.split('.').pop().toLowerCase();
    if (file.size > (['png','jpg','jpeg'].includes(type) ? 15 : 20)*1024*1024) {
      status.textContent = 'Файл превышает допустимый размер.';
      return;
    }
    status.textContent = 'Читаем документ и распознаём страницы скана…';
    buildButton.disabled = true;
    try {
      let contents;
      if (['txt','csv','tsv','md'].includes(type)) {
        const bytes = await file.arrayBuffer();
        let decoded;
        try {
          decoded = new TextDecoder('utf-8',{fatal:true}).decode(bytes);
        } catch {
          decoded = new TextDecoder('windows-1251').decode(bytes);
        }
        contents = [decoded];
      } else {
        const routes = {
          pdf:['table-pdf','application/pdf'],docx:['table-docx','application/vnd.openxmlformats-officedocument.wordprocessingml.document'],
          png:['image-text','image/png'],jpg:['image-text','image/jpeg'],jpeg:['image-text','image/jpeg']
        };
        const route = routes[type];
        if (!route) throw Error('Выберите один из указанных форматов.');
        const response = await fetch('/api/'+route[0],{method:'POST',headers:{'Content-Type':route[1]},body:file,signal:current.signal});
        const payload = await response.json();
        if (!response.ok) throw Error({
          'page-limit':'Разделите PDF на файлы до 30 страниц.',
          encrypted:'Загрузите копию PDF без пароля.',
          busy:'Локальный обработчик занят. Повторите загрузку через несколько секунд.'
        }[payload.error] || 'Не удалось прочитать файл. Проверьте формат и качество скана.');
        contents = payload.pages || [payload.text];
      }
      if (current.signal.aborted) return;
      if (contents.reduce((sum,text) => sum+text.length,0) > 2_000_000) throw Error('Слишком много текста. Загрузите документ частями.');
      setPages(contents,['pdf','jpg','png','jpeg'].includes(type));
      status.textContent = contents.some(text => text.trim()) ? 'Проверьте извлечённый текст.' : 'Текст не найден. Попробуйте более чёткий скан.';
    } catch (error) {
      if (!current.signal.aborted) status.textContent = error.message;
    } finally {
      if (!current.signal.aborted) buildButton.disabled = false;
    }
  });
  buildButton.addEventListener('click',() => {
    invalidate();
    const dated = datedField.checked;
    const rows = makeDocumentRows(pages,dated,numbered);
    if (!rows.length || rows.length > 10000 || rows.some(row => row.text.length > 32000)) {
      previewStatus.textContent = rows.length ? 'Разделите документ на более короткие строки или части.' : 'Добавьте текст для преобразования.';
      return;
    }
    snapshot = {dated,rows};
    previewStatus.textContent = 'Строк в Excel: '+rows.length+(rows.length>100 ? '. В предпросмотре первые 100 строк.' : '.');
    const table = document.createElement('table');
    const header = table.createTHead().insertRow();
    for (const title of [dated?'Дата':'Строка','Текст','Страницы']) {
      const cell = document.createElement('th');
      cell.scope = 'col';
      cell.textContent = title;
      header.append(cell);
    }
    const body = table.createTBody();
    rows.slice(0,100).forEach((row,index) => {
      const cells = body.insertRow();
      const date = row.date.split('-').reverse().join('.');
      [dated ? date || 'Без даты' : index+1,row.text,row.pages || '—'].forEach(value => {cells.insertCell().textContent = value;});
    });
    preview.append(table);
    exportButton.disabled = exporting;
  });
  exportButton.addEventListener('click',async () => {
    if (!snapshot || exporting) return;
    const current = snapshot;
    exporting = true;
    exportButton.disabled = true;
    try {
      const response = await fetch('/api/table-excel',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(current)});
      if (!response.ok) throw Error();
      const url = URL.createObjectURL(await response.blob());
      const link = document.createElement('a');
      link.href = url;
      link.download = 'Текст документа.xlsx';
      link.click();
      setTimeout(() => URL.revokeObjectURL(url),2000);
    } catch {
      if (current === snapshot) previewStatus.textContent = 'Не удалось сохранить Excel. Повторите выгрузку через несколько секунд.';
    } finally {
      exporting = false;
      exportButton.disabled = !snapshot;
    }
  });
}

function setupCalculationReport() {
  const exportButton = byId('calculations-excel');
  const printButton = byId('calculations-print');
  const dialog = byId('calculations-dialog');
  const selection = byId('calculations-selection');
  const status = byId('calculations-dialog-status');
  let choices = [];
  let exporting = false;
  const value = selector => document.querySelector(selector)?.textContent.trim() || '';
  function settings(selector) {
    return [...document.querySelectorAll(selector)].map(control => {
      const label = control.labels[0]?.firstChild?.textContent.trim() || '';
      const unit = control.labels[0]?.querySelector('.dimension-unit')?.textContent.trim() || '';
      const entered = control.tagName === 'SELECT' ? control.selectedOptions[0]?.textContent : control.value;
      return label+' — '+(entered || '—')+(unit ? ' '+unit.replace(/^·\s*/, '') : '');
    }).join('; ');
  }
  function reportRow(title,text,output,source,formula = '',notes = []) {
    const raw = value(source);
    const explicit = raw.match(/^Формулы\n([\s\S]*?)\n\nПодстановка\n([\s\S]*)$/);
    const result = Array.isArray(output) ? output.filter(Boolean).join('\n') : value(output);
    return {title,text,formula:explicit?.[1] || formula,
      calculation:[explicit ? explicit[2] : raw,...notes].filter(Boolean).join('\n'),result};
  }
  function collect() {
    const bodyInputs = [...document.querySelectorAll('#backfill-bodies fieldset')].map(row => {
      const legend = row.querySelector('legend').textContent;
      const fields = [...row.querySelectorAll('input')].map(input => input.labels[0].firstChild.textContent.trim()+' '+(input.value || '—')+' м');
      const [formula,calculation = ''] = row.querySelector('.backfill-body-formula').textContent.split('\n',2);
      const result = calculation.split(/ [=≈] /).at(-1) || '—';
      return {title:legend,text:fields.join('; '),formula,calculation,result};
    });
    const backfillShape = checkedChoice(byId('backfill-shape'));
    const foundationType = checkedChoice(byId('foundation-type'));
    const areaShape = document.querySelector('#area-shapes .active').dataset.shape;
    const areaFormula = {
      box:'S = 2 × (ab + aH + bH)',
      cylinder:'S = 2 × π × (d / 2)² + π × d × H',
      pyramid:'S = a × b + a × ℓₐ + b × ℓᵦ',
      frustum:'S = a₁b₁ + a₂b₂ + (a₁ + a₂) × ℓₐ + (b₁ + b₂) × ℓᵦ'
    }[areaShape];
    const backfillFormula = {
      frustum:'Vкотлована = H / 6 × (Sниз + 4 × Sсередина + Sверх)',
      box:'Vкотлована = a × b × H'
    }[backfillShape.value];
    const join = (...parts) => parts.filter(Boolean).join('\n');
    const compaction = value('#backfill-compaction-result');
    const report = [
      reportRow('Объёмы · '+value('#shapes .active'),settings('#dimensions input'),'#volume','#formula',
        shapes[selected].formula,[value('#error')]),
      reportRow('Площадь поверхности · '+value('#area-shapes .active'),settings('#area-fields input'),
        '#area-total','#area-formula',areaFormula,[value('#area-status')]),
      reportRow('Разработка грунта с креплением котлована',
        settings('#excavation-dimensions input, #excavation-mode, #excavation-shoring input'),
        '#excavation-volume','#excavation-formula','V = L × B × H; Vрыхл = V × Kр',
        [value('#excavation-status'),value('#excavation-shoring-status'),value('#excavation-shoring-result')]),
      reportRow('Обратная засыпка котлована',join(backfillShape.labels[0].textContent.trim(),
        settings('#backfill-dimensions input, #backfill-block-count, #backfill-cylinder-count, #backfill-material, #backfill-compaction, #backfill-max-density, #backfill-loose-density')),
        [value('#backfill-volume'),compaction.split('\n')[0]],'#backfill-formula',
        join(backfillFormula,'Vзасыпки = Vкотлована − ΣVтел',compaction ? 'Vрыхл = Vзасыпки × Kу × ρмакс / ρрыхлая' : ''),
        [value('#backfill-error'),compaction,value('#backfill-compaction-status')]),
      ...bodyInputs,
      reportRow('Арматура в бетонном теле',settings('#rebar-grid-fields input'),
        [value('#rebar-grid-weight'),value('#rebar-grid-units')],'#rebar-grid-formula',
        'N = ⌈межосевое расстояние / шаг⌉ + 1\nM = ρ × π × d² / 4 × Lобщ',[value('#rebar-grid-status')]),
      reportRow('Кладка · '+checkedChoice(byId('brick-material')).labels[0].textContent.trim(),settings('#brick-fields input'),
        '#brick-total','#brick-formula','N = ⌈Vкладки / Vмодуля⌉',[value('#brick-status')]),
      reportRow('Фундаменты · '+foundationType.labels[0].textContent.trim(),
        settings('#foundation-fields input, #foundation-reserve'),'#foundation-total','#foundation-formula',
        'V = S × H × n; Vзап = V × (1 + z / 100)',[value('#foundation-status')])
    ];
    if (document.querySelector('.rebar-list').open) {
      const batches = [...document.querySelectorAll('#rebar-rows fieldset')].map(row => {
        return row.querySelector('legend').textContent+' · '+[...row.querySelectorAll('input')].map(input => input.labels[0].firstChild.textContent.trim()+' — '+(input.value || '—')).join('; ');
      });
      report.splice(report.findIndex(row => row.title.startsWith('Кладка ·')),0,reportRow('Арматура по списку',batches.join('\n'),
        [value('#rebar-total'),value('#rebar-length')],'#rebar-formula','M = ρ × π × d² / 4 × Lобщ',[value('#rebar-status')]));
    }
    const terrain = [...byId('earth-grid-results').children];
    if (terrain.length) report.push({
      title:'Земляной баланс по сетке отметок',
      example:['earth-grid-x','earth-grid-y','earth-existing',
        byId('earth-design-mode').value === 'grid' ? 'earth-design-grid' : 'earth-level']
        .every(id => byId(id).value === byId(id).defaultValue),
      text:join(settings('#earth-grid-x, #earth-grid-y, #earth-design-mode, #earth-level:not([disabled])'),
        'Существующие отметки, м\n'+byId('earth-existing').value,
        byId('earth-design-mode').value === 'grid' ? 'Проектные отметки, м\n'+byId('earth-design-grid').value : ''),
      formula:'V = Σ(Sтреугольника × средняя рабочая отметка); баланс = выемка − насыпь',
      calculation:terrain.slice(0,2).map(row => [...row.children].map(cell => cell.textContent).join(' — ')).join('\n'),
      result:terrain.slice(2).map(row => [...row.children].map(cell => cell.textContent).join(' — ')).join('\n')
    });
    return [...report,...(typeof networkReportRows === 'function' ? networkReportRows() : [])];
  }
  const exampleInputs = new Map(collect().map(row => [row.title,row.text]));
  const selectedRows = () => choices.filter(({input}) => input.checked).map(({row}) => row);
  function updateActions() {
    const empty = !selectedRows().length;
    printButton.disabled = exporting || empty;
    exportButton.disabled = exporting || empty;
  }
  byId('calculations-preview').addEventListener('click',() => {
    choices = collect().map(row => {
      const label = document.createElement('label');
      label.className = 'report-choice';
      const input = document.createElement('input');
      input.type = 'checkbox';
      input.checked = !!row.result.trim() && row.result.trim() !== '—';
      const example = row.example || exampleInputs.get(row.title) === row.text;
      const text = document.createElement('span');
      text.textContent = row.title+' — '+(row.result.split('\n')[0] || 'нет результата')+(example ? ' · учебный пример' : '');
      label.append(input,text);
      return {input,label,row:example ? {...row,text:'Учебный пример\n'+row.text} : row};
    });
    selection.querySelectorAll('.report-choice').forEach(label => label.remove());
    selection.append(...choices.map(({label}) => label));
    status.textContent = '';
    updateActions();
    dialog.showModal();
  });
  selection.addEventListener('change',updateActions);
  printButton.addEventListener('click',() => {
    byId('print-copy').textContent = 'ВЕДОМОСТЬ СТРОИТЕЛЬНЫХ РАСЧЁТОВ\n\n'+selectedRows().map(row =>
      [row.title,row.text,row.formula,row.calculation,'Итог — '+row.result].filter(Boolean).join('\n')).join('\n\n');
    dialog.close();
    window.print();
  });
  exportButton.addEventListener('click',async () => {
    status.textContent = 'Формируем ведомость…';
    exporting = true;
    updateActions();
    try {
      const response = await fetch('/api/table-excel',{method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({calculations:true,rows:selectedRows()})});
      if (!response.ok) throw Error();
      const url = URL.createObjectURL(await response.blob());
      const link = document.createElement('a');
      link.href = url;
      link.download = 'Ведомость строительных расчётов.xlsx';
      link.click();
      setTimeout(() => URL.revokeObjectURL(url),2000);
      status.textContent = 'Ведомость сформирована.';
    } catch {
      status.textContent = 'Не удалось скачать ведомость. Попробуйте ещё раз.';
    } finally {
      exporting = false;
      updateActions();
    }
  });
}

function drawScenarioSection(canvas,depth,referenceDepth,length,foundation) {
  const ctx = canvas.getContext('2d');
  const left = 112, right = 488, grade = 43, scale = 34;
  const bottom = grade + depth * scale;
  const originalBottom = grade + referenceDepth * scale;
  const concreteWidth = (right-left)*foundation[0]/length;
  const concreteLeft = (left+right-concreteWidth)/2;
  const concreteRight = concreteLeft+concreteWidth;
  const concreteTop = bottom-foundation[2]*scale;
  const mm = value => format(Math.round(value*1000));
  const line = (points,color,width=1) => {
    ctx.beginPath();
    points.forEach(([x,y],i) => i ? ctx.lineTo(x,y) : ctx.moveTo(x,y));
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.stroke();
  };
  const ink = '#204a43';
  const paper = '#f8fcfa';
  function label(value,x,y,vertical=false) {
    ctx.save();
    ctx.translate(x,y);
    if (vertical) ctx.rotate(-Math.PI/2);
    ctx.font = '650 15px "Segoe UI", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = paper;
    ctx.fillRect(-ctx.measureText(value).width/2-4,-9,ctx.measureText(value).width+8,18);
    ctx.fillStyle = ink;
    ctx.fillText(value,0,0);
    ctx.restore();
  }
  function dimension(x1,y1,x2,y2,offset,value) {
    const vertical = x1===x2;
    const dx = vertical ? offset : 0;
    const dy = vertical ? 0 : offset;
    for (const [x,y] of [[x1,y1],[x2,y2]]) {
      line([[x,y],[x+dx*1.12,y+dy*1.12]],ink);
      line([[x+dx-4,y+dy+4],[x+dx+4,y+dy-4]],ink,1.4);
    }
    line([[x1+dx,y1+dy],[x2+dx,y2+dy]],ink);
    label(value,(x1+x2)/2+dx-(vertical?12:0),(y1+y2)/2+dy-(vertical?0:12),vertical);
  }
  ctx.clearRect(0,0,canvas.width,canvas.height);
  ctx.fillStyle = '#d8e6db';
  ctx.fillRect(32,grade,536,191);
  ctx.fillStyle = '#fafffb';
  ctx.fillRect(left,grade,right-left,bottom-grade);
  ctx.fillStyle = '#a0baab';
  ctx.fillRect(concreteLeft,concreteTop,concreteWidth,bottom-concreteTop);
  line([[32,grade],[left,grade],[left,bottom],[right,bottom],[right,grade],[568,grade]],'#285a49',2);
  ctx.font = '650 17px "Segoe UI", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#1c4f40';
  ctx.fillText('Фундамент',(left+right)/2,(concreteTop+bottom)/2);
  ctx.setLineDash([6,5]);
  line([[left-14,originalBottom],[right+14,originalBottom]],'#995324',1.6);
  ctx.setLineDash([]);

  dimension(left,grade,right,grade,-22,mm(length));
  dimension(left,grade,left,bottom,-61,mm(depth));
  dimension(concreteLeft,bottom,concreteRight,bottom,34,mm(foundation[0]));
  dimension(concreteRight,concreteTop,concreteRight,bottom,88,mm(foundation[2]));
  ctx.font = '600 15px "Segoe UI", sans-serif';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = ink;
  ctx.textAlign = 'right';
  ctx.fillText('Размеры в мм',570,259);
  canvas.setAttribute('aria-label','Разрез котлована. Длина '+mm(length)+' мм, глубина '+mm(depth)+' мм. Фундамент '+mm(foundation[0])+' × '+mm(foundation[2])+' мм в разрезе.');
}

function setupProjectScenario() {
  const slider = byId('scenario-depth');
  const depthLabel = byId('scenario-depth-value');
  const canvas = byId('scenario-diagram');
  const referenceDepth = Number(slider.defaultValue);
  const length = 10;
  const width = 6;
  const foundation = [8,4,1];
  const initial = measure(referenceDepth);
  function measure(depth) {
    const soil = excavationQuantities({length,width,depth,loosen:1},null,{});
    const fill = calculateBackfill('box',{a:length,b:width,h:depth},[foundation],[]);
    return {excavation:soil.volume,backfill:fill.volume,walls:soil.wallArea};
  }
  function update() {
    const depth = Number(slider.value);
    depthLabel.textContent = format(depth)+' м';
    const current = measure(depth);
    for (const [key,unit] of [['excavation','м³'],['backfill','м³'],['walls','м²']]) {
      const difference = current[key]-initial[key];
      byId('scenario-'+key).textContent = format(current[key])+' '+unit;
      const delta = byId('scenario-'+key+'-delta');
      delta.textContent = difference === 0 ? 'Исходный объём' : (difference > 0 ? '+' : '−')+format(Math.abs(difference))+' '+unit+' к исходному';
      if (key === 'walls' && difference === 0) delta.textContent = 'Исходная площадь';
    }
    drawScenarioSection(canvas,depth,referenceDepth,length,foundation);
  }
  slider.addEventListener('input',update);
  byId('scenario-reset').addEventListener('click',() => {
    slider.value = slider.defaultValue;
    update();
  });
  update();
}

function parseGradeLevel(raw) {
  const text = raw.trim().replace(',','.');
  return /^[-+]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(text) ? Number(text) : NaN;
}

function parseGradeGrid(text) {
  const grid = text.trim().split(/\r?\n/).filter(line => line.trim()).map(line =>
    line.trim().split(/[\s;]+/).map(parseGradeLevel));
  const width = grid[0]?.length ?? 0;
  if (grid.length < 2 || width < 2 || grid.length > 30 || width > 30) {
    throw Error('Размер сетки должен быть от 2 × 2 до 30 × 30 узлов.');
  }
  if (grid.some(row => row.length !== width || row.some(value => !Number.isFinite(value)))) {
    throw Error('В каждой строке должно быть одинаковое количество числовых отметок.');
  }
  return grid;
}

function clipGradeTriangle(vertices,sign) {
  const polygon = [];
  for (let index=0;index<vertices.length;index++) {
    const current = vertices[index];
    const previous = vertices[(index+vertices.length-1)%vertices.length];
    const inside = current[2]*sign >= 0;
    if (inside !== (previous[2]*sign >= 0)) {
      const start = Math.abs(previous[2]);
      const end = Math.abs(current[2]);
      const fraction = start <= end ? (start/end)/(1+start/end) : 1/(1+end/start);
      polygon.push([previous[0]+(current[0]-previous[0])*fraction,previous[1]+(current[1]-previous[1])*fraction,0]);
    }
    if (inside) polygon.push(current);
  }
  return polygon;
}

function integrateGradePolygon(polygon) {
  if (polygon.length < 3) return 0;
  const [a] = polygon;
  let volume = 0;
  for (let index=1;index<polygon.length-1;index++) {
    const b = polygon[index], c = polygon[index+1];
    const area = Math.abs((b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]))/2;
    volume += area*(a[2]/3+b[2]/3+c[2]/3);
  }
  return volume;
}

function calculateEarthGrid(existing,design,stepX,stepY) {
  const rows = existing.length, columns = existing[0].length;
  if (Array.isArray(design) && (design.length !== rows || design[0].length !== columns)) {
    throw Error('Проектная и существующая сетки должны иметь одинаковый размер.');
  }
  const points = existing.map((row,y) => row.map((value,x) => [x,y,value-(Array.isArray(design) ? design[y][x] : design)]));
  if (points.some(row => row.some(point => !Number.isFinite(point[2])))) throw Error('Проверьте диапазон отметок.');
  const cellArea = stepX*stepY;
  const planArea = (rows-1)*(columns-1)*cellArea;
  let cut = 0;
  let fill = 0;
  const regions = [];
  const cells = [];
  for (let y=0;y<rows-1;y++) {
    for (let x=0;x<columns-1;x++) {
      const cell = {x,y,cut:0,fill:0};
      const topLeft = points[y][x], topRight = points[y][x+1];
      const bottomLeft = points[y+1][x], bottomRight = points[y+1][x+1];
      for (const triangle of [[topLeft,topRight,bottomRight],[topLeft,bottomRight,bottomLeft]]) {
        const positive = clipGradeTriangle(triangle,1);
        const negative = clipGradeTriangle(triangle,-1);
        const cutPart = integrateGradePolygon(positive);
        const fillPart = -integrateGradePolygon(negative);
        cut += cutPart;
        fill += fillPart;
        cell.cut += cutPart;
        cell.fill += fillPart;
        if (cutPart > 0) regions.push({polygon:positive,sign:1});
        if (fillPart > 0) regions.push({polygon:negative,sign:-1});
      }
      cells.push({...cell,cut:cell.cut*cellArea,fill:cell.fill*cellArea});
    }
  }
  cut *= cellArea;
  fill *= cellArea;
  if (![planArea,cut,fill].every(Number.isFinite) || planArea <= 0) throw Error('Проверьте диапазон исходных размеров.');
  return {rows,columns,cut,fill,planArea,regions,cells,points};
}

function saveDrawing(canvas,name) {
  canvas.toBlob(blob => {
    if (!blob) return;
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = name;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url),2000);
  },'image/png');
}

function drawEarthGrid(canvas,result,stepX,stepY,labels,existing,design) {
  canvas.width = Math.max(880,result.columns*120);
  canvas.height = Math.max(600,result.rows*66);
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0,0,canvas.width,canvas.height);
  const scale = Math.min((canvas.width-120)/((result.columns-1)*stepX),(canvas.height-145)/((result.rows-1)*stepY));
  const cellWidth = stepX*scale, cellHeight = stepY*scale;
  const left = (canvas.width-(result.columns-1)*cellWidth)/2;
  const top = (canvas.height-(result.rows-1)*cellHeight)/2;
  for (const {polygon,sign} of result.regions) {
    ctx.beginPath();
    polygon.forEach(([x,y],index) => index ? ctx.lineTo(left+x*cellWidth,top+y*cellHeight) : ctx.moveTo(left+x*cellWidth,top+y*cellHeight));
    ctx.closePath();
    if (sign < 0) {
      ctx.save();
      ctx.clip();
      ctx.strokeStyle = '#687da4';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      const [x0,x1] = [Math.min,Math.max].map(fn => fn(...polygon.map(([x,y])=>left+x*cellWidth+top+y*cellHeight-canvas.height)));
      for (let x = Math.floor(x0/16)*16; x <= x1; x += 16) {
        ctx.moveTo(x,canvas.height);
        ctx.lineTo(x+canvas.height,0);
      }
      ctx.stroke();
      ctx.restore();
    }
  }
  ctx.strokeStyle = '#8290a4';
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let x=0;x<result.columns;x++) {
    ctx.moveTo(left+x*cellWidth,top);
    ctx.lineTo(left+x*cellWidth,canvas.height-top);
  }
  for (let y=0;y<result.rows;y++) {
    ctx.moveTo(left,top+y*cellHeight);
    ctx.lineTo(canvas.width-left,top+y*cellHeight);
  }
  ctx.stroke();
  ctx.strokeStyle = '#20332a';
  ctx.lineWidth = 2;
  ctx.strokeRect(left,top,canvas.width-2*left,canvas.height-2*top);
  drawFigureLabel(ctx,'X',canvas.width-left+23,canvas.height-top);
  drawFigureLabel(ctx,'Y',left,top-25);
  ctx.font = '650 22px Manrope, "Segoe UI", sans-serif';
  ctx.fillStyle = '#20332a';
  ctx.textAlign = 'center';
  ctx.fillText('Картограмма земляных масс',canvas.width/2,36);
  const legend = 'Выемка '+format(result.cut)+' м³  ·  Насыпь '+format(result.fill)+' м³  ·  Шаг '+format(stepX)+' × '+format(stepY)+' м';
  ctx.font = '16px Manrope, "Segoe UI", sans-serif';
  ctx.fillText(legend,canvas.width/2,canvas.height-34);
  const notation = {
    work:'Рабочая отметка = существующая − проектная, м',
    levels:'В узле сверху существующая, снизу проектная отметка, м',
    cells:'В — выемка, Н — насыпь по ячейкам, м³'
  }[labels];
  if (notation) ctx.fillText(notation,canvas.width/2,canvas.height-13);
  if (labels === 'none') return;
  const number = value => new Intl.NumberFormat('ru-RU',{maximumFractionDigits:2}).format(value);
  function mark(text,x,y) {
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 3;
    ctx.strokeText(text,x,y);
    ctx.fillStyle = '#20332a';
    ctx.fillText(text,x,y);
  }
  const fontSize = Math.max(9,Math.min(15,cellWidth/(labels === 'levels' ? 8 : 5),cellHeight/3));
  ctx.font = '600 '+fontSize+'px Manrope, "Segoe UI", sans-serif';
  if (labels === 'cells') {
    for (const cell of result.cells) {
      const x = left+(cell.x+.5)*cellWidth;
      const y = top+(cell.y+.5)*cellHeight;
      mark('В '+number(cell.cut),x,y-2);
      mark('Н '+number(cell.fill),x,y+fontSize);
    }
    return;
  }
  for (const row of result.points) for (const [x,y,value] of row) {
    const px = left+x*cellWidth;
    const py = top+y*cellHeight;
    if (labels === 'levels') {
      mark(number(existing[y][x]),px,py-5);
      mark(number(Array.isArray(design) ? design[y][x] : design),px,py+fontSize+3);
    } else {
      mark((value > 0 ? '+' : '')+number(value),px,py-5);
    }
  }
}

function setupEarthGrid() {
  const form = byId('earth-grid-form');
  const mode = byId('earth-design-mode');
  const status = byId('earth-grid-status');
  const output = byId('earth-grid-results');
  const figure = byId('earth-grid-figure');
  const level = byId('earth-level');
  const designGrid = byId('earth-design-grid');
  const mapLabels = byId('earth-map-labels');
  const canvas = byId('earth-grid-canvas');
  const previewNote = byId('earth-map-preview');
  let plotted;
  function invalidate() {
    plotted = undefined;
    output.replaceChildren();
    figure.hidden = true;
    status.textContent = 'Нажмите «Рассчитать баланс», чтобы обновить ведомость.';
  }
  function syncMode() {
    const grid = mode.value === 'grid';
    byId('earth-design-grid-label').hidden = !grid;
    byId('earth-level-label').hidden = grid;
    designGrid.disabled = !grid;
    level.disabled = grid;
  }
  function readMap() {
    const stepX = toolNumber(byId('earth-grid-x'));
    const stepY = toolNumber(byId('earth-grid-y'));
    if ([stepX,stepY].some(step => !Number.isFinite(step) || step <= 0)) throw Error('Введите положительный шаг по обеим осям.');
    const existing = parseGradeGrid(byId('earth-existing').value);
    const design = mode.value === 'grid' ? parseGradeGrid(designGrid.value) : parseGradeLevel(level.value);
    if (!Array.isArray(design) && !Number.isFinite(design)) throw Error('Введите числовую проектную отметку.');
    return [calculateEarthGrid(existing,design,stepX,stepY),stepX,stepY,existing,design];
  }
  form.addEventListener('input',invalidate);
  mode.addEventListener('change',() => {syncMode();invalidate();});
  const renderMap = () => {
    if (!plotted) return;
    drawEarthGrid(canvas,...plotted.slice(0,3),mapLabels.value,...plotted.slice(3));
    renderMeasurements('earth-grid-measurements',[
      dimensionValue('X',plotted[1],'м','Шаг сетки по X'),
      dimensionValue('Y',plotted[2],'м','Шаг сетки по Y')
    ]);
  };
  mapLabels.addEventListener('change',renderMap);
  byId('earth-map-download').addEventListener('click',() => {
    if (plotted) saveDrawing(canvas,'Картограмма земляных масс.png');
  });
  form.addEventListener('submit',event => {
    event.preventDefault();
    invalidate();
    try {
      plotted = readMap();
      const [result] = plotted;
      const balance = result.cut-result.fill;
      const quantities = [
        ['Сетка узлов',result.columns+' × '+result.rows],['Площадь площадки',format(result.planArea)+' м²'],
        ['Выемка',format(result.cut)+' м³'],['Насыпь',format(result.fill)+' м³'],
        ['Баланс',format(balance)+' м³']
      ];
      for (const [label,value] of quantities) {
        const row = document.createElement('div');
        const name = document.createElement('dt');
        const quantity = document.createElement('dd');
        name.textContent = label;
        quantity.textContent = value;
        row.append(name,quantity);
        output.append(row);
      }
      renderMap();
      figure.hidden = false;
      previewNote.hidden = true;
      status.textContent = 'Баланс рассчитан. Результат включён в общую ведомость.';
    } catch (error) {
      status.textContent = error.message;
    }
  });
  syncMode();
  try {
    plotted = readMap();
    renderMap();
    figure.hidden = false;
  } catch {
    figure.hidden = true;
  }
}

function parseDrawingRequest(text) {
  const views = [];
  let view = {title:'План',items:[]};
  function pushView() {
    if (view.items.length) views.push(view);
  }
  const rectangle = (width,height) => ({kind:'contour',points:[[0,0],[width,0],[width,height],[0,height]]});
  const circle = diameter => ({kind:'circle',center:[diameter/2,diameter/2],radius:diameter/2});
  if (!/^(?:вид|линия|контур|окружность)\s*:/im.test(text)) {
    const decimal = String.raw`\d+(?:[.,]\d+)?`;
    const rectangularSize = new RegExp(`(${decimal})\\s*[×xх*]\\s*(${decimal})\\s*[×xх*]\\s*(${decimal})`, 'i');
    const parts = text.trim().split(/[;,\n]\s*(?=[а-яё])/i);
    if (/^котлован/i.test(parts[0]) && parts.some(part => /^(?:песчан|бетон|плит|кольц)/i.test(part.trim()))) {
      const readDimensions = part => {
        const values = part.match(rectangularSize)?.slice(1).map(parseGradeLevel);
        if (!values || values.some(value => !Number.isFinite(value) || value <= 0)) {
          throw Error('Укажите длину, ширину и толщину или глубину для каждого прямоугольного элемента.');
        }
        return values;
      };
      const [length, width, depth] = readDimensions(parts.shift());
      const offsetRect = (w, h, x, y) => ({
        kind: 'contour', points: rectangle(w, h).points.map(([px, py]) => [px + x, py + y])
      });
      const plan = {title: 'Совмещённый план', items: [rectangle(length, width)], cuts: true};
      const side = {title: 'Разрез А–А', items: [rectangle(length, depth)]};
      const cross = {title: 'Разрез Б–Б', items: [rectangle(width, depth)]};
      const elements = [];
      const notes = [];
      let level = 0;
      for (const rawPart of parts) {
        const part = rawPart.trim();
        if (/^кольц/i.test(part)) {
          const ring = part.match(new RegExp(`(?:[dдø⌀]|диаметром)\\s*[:=]?\\s*(${decimal})\\s*(мм|см|м)(?![а-яё])`, 'i'));
          if (!ring) {
            notes.push('Для кольца укажите диаметр с единицей, например «кольцо d 1,6 м».');
            continue;
          }
          const diameter = parseGradeLevel(ring[1]) / ({мм:1000, см:100, м:1}[ring[2].toLowerCase()]);
          if (!Number.isFinite(diameter) || diameter <= 0 || diameter > Math.min(length, width)) throw Error('Диаметр кольца должен быть положительным и помещаться в котловане.');
          plan.items.push({kind:'circle', center:[length/2,width/2], radius:diameter/2});
          elements.push('Кольцо · ⌀ '+format(diameter)+' м');
          notes.push('Кольцо показано на плане по наружному диаметру.');
          continue;
        }
        if (!/^(?:песчан|бетон|плит)/i.test(part)) throw Error('Не удалось разместить элемент «'+part.slice(0,65)+'».');
        const [l, w, h] = readDimensions(part);
        if (l > length || w > width || level + h > depth + 1e-9) throw Error('Указанные слои не помещаются в котловане.');
        plan.items.push(offsetRect(l,w,(length-l)/2,(width-w)/2));
        const label = /^песчан/i.test(part) ? 'Песчаная подготовка' : 'Бетонная плита';
        elements.push(label+' · '+[l,w,h].map(format).join(' × ')+' м');
        side.items.push(offsetRect(l,h,(length-l)/2,level));
        cross.items.push(offsetRect(w,h,(width-w)/2,level));
        side.items.at(-1).layer = label;
        cross.items.at(-1).layer = label;
        level += h;
      }
      if (notes.length) plan.note = notes.join(' ');
      plan.elements = ['Котлован · '+[length,width,depth].map(format).join(' × ')+' м', ...elements];
      return [plan, side, cross];
    }
    const dimensions = text.match(new RegExp(decimal+'(?:\\s*[×xх*]\\s*'+decimal+'){1,4}','i'));
    const raw = dimensions ? dimensions[0].split(/[×xх*]/i) : [];
    const named = (...labels) => text.match(new RegExp('(?:'+labels.join('|')+')[а-яё]*\\s*[:=]?\\s*('+decimal+')','i'))?.[1];
    const pipe = /труб[ауы]/i.test(text);
    const cylindrical = /цилиндр/i.test(text) || pipe;
    const truncated = /усеч[её]н/i.test(text);
    const values = (raw.length ? raw : cylindrical ? [named('диаметр'),named('высот','длин')] :
      [named('длин'),named('ширин'),named('глубин','высот')]).map(value => value ? parseGradeLevel(value) : NaN);
    if (values.some(value => !Number.isFinite(value) || value <= 0)) throw Error('Укажите размеры в формате из примеров или задайте контур точками.');
    const make = (title,items) => ({title,items});
    const lift = (lower,upper,h) => {
      const span = Math.max(lower,upper);
      return {kind:'contour',points:[[(span-lower)/2,0],[(span+lower)/2,0],[(span+upper)/2,h],[(span-upper)/2,h]]};
    };
    if (pipe && values.length === 3) {
      const [outer,inner,height] = values;
      if (inner >= outer) throw Error('Внутренний диаметр трубы должен быть меньше наружного.');
      const wall = (outer-inner)/2;
      const strip = offset => ({kind:'contour',points:[[offset,0],[offset+wall,0],[offset+wall,height],[offset,height]]});
      return [
        make('План',[circle(outer),{kind:'circle',center:[outer/2,outer/2],radius:inner/2}]),
        make('Вид сбоку',[rectangle(outer,height)]),
        make('Осевой разрез А–А',[strip(0),strip(outer-wall)])
      ];
    }
    if (cylindrical && values.length === 2) {
      const [d,h] = values;
      return [make('План',[circle(d)]),make('Вид сбоку',[rectangle(d,h)]),make('Осевой разрез А–А',[rectangle(d,h)])];
    }
    if (truncated && values.length === 5) {
      const [a,b,u,v,h] = values;
      const spanX = Math.max(a,u), spanY = Math.max(b,v);
      const base = (x,y) => ({kind:'contour',points:[
        [(spanX-x)/2,(spanY-y)/2],[(spanX+x)/2,(spanY-y)/2],
        [(spanX+x)/2,(spanY+y)/2],[(spanX-x)/2,(spanY+y)/2]
      ]});
      return [make('План',[base(a,b),base(u,v)]),make('Вид сбоку',[lift(a,u,h)]),make('Поперечный разрез А–А',[lift(b,v,h)])];
    }
    if (!cylindrical && !truncated && values.length === 3) {
      const [length,width,height] = values;
      const isPyramid = /пирамид/i.test(text);
      const plan = rectangle(length,width);
      const side = isPyramid ? lift(length,0,height) : rectangle(length,height);
      const section = isPyramid ? lift(width,0,height) : rectangle(width,height);
      return [make('План',[plan]),make('Вид сбоку',[side]),make('Поперечный разрез А–А',[section])];
    }
    throw Error('Для этой фигуры нужны размеры, указанные в примере.');
  }
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;
    const match = line.match(/^(вид|линия|контур|окружность)\s*:\s*(.+)$/i);
    if (!match) throw Error('Не удалось прочитать строку «'+line.slice(0,65)+'». Проверьте формат команд.');
    const [,command,body] = match;
    const type = command.toLowerCase();
    if (type === 'вид') {
      pushView();
      view = {title:body.slice(0,75),items:[]};
      continue;
    }
    const chunks = body.split(';').map(point => point.trim().split(/\s+/).map(parseGradeLevel));
    const validPoints = points => points.every(point => point.length === 2 && point.every(Number.isFinite));
    if (type === 'окружность') {
      const [center,radius] = chunks;
      if (chunks.length !== 2 || !validPoints([center]) || radius.length !== 1 || !Number.isFinite(radius[0]) || radius[0] <= 0) {
        throw Error('Окружность задаётся так: «Окружность: X Y; радиус».');
      }
      view.items.push({kind:'circle',center,radius:radius[0]});
    } else {
      const minimum = type === 'линия' ? 2 : 3;
      if (chunks.length < minimum || !validPoints(chunks)) throw Error('Для линии нужны две точки, для контура — не меньше трёх. Формат точки: X Y.');
      view.items.push({kind:type === 'линия' ? 'line' : 'contour',points:chunks});
    }
    if (view.items.length > 200) throw Error('Сократите число элементов до 200 на вид.');
  }
  pushView();
  if (!views.length || views.length > 8) throw Error('Укажите от одного до восьми видов с элементами чертежа.');
  return views;
}

function drawCustomView(canvas,view) {
  const ctx = canvas.getContext('2d');
  const bounds = [Infinity,Infinity,-Infinity,-Infinity];
  for (const item of view.items) {
    const points = item.kind === 'circle' ? [
      [item.center[0]-item.radius,item.center[1]-item.radius],[item.center[0]+item.radius,item.center[1]+item.radius]
    ] : item.points;
    for (const [x,y] of points) {
      bounds[0] = Math.min(bounds[0],x);
      bounds[1] = Math.min(bounds[1],y);
      bounds[2] = Math.max(bounds[2],x);
      bounds[3] = Math.max(bounds[3],y);
    }
  }
  const dx = bounds[2]-bounds[0], dy = bounds[3]-bounds[1];
  const scale = Math.min((canvas.width-180)/(dx || Infinity),(canvas.height-132)/(dy || Infinity));
  const oneAxisScale = dx === 0 ? (canvas.height-132)/dy : (canvas.width-180)/dx;
  const factor = dx && dy ? scale : oneAxisScale;
  if (![dx,dy,factor].every(Number.isFinite) || factor <= 0) throw Error('Проверьте диапазон координат и размеры фигуры.');
  const px = x => canvas.width/2+(x-bounds[0]-dx/2)*factor;
  const py = y => canvas.height/2+6-(y-bounds[1]-dy/2)*factor;
  ctx.fillStyle = '#f9fdf9';
  ctx.fillRect(0,0,canvas.width,canvas.height);
  ctx.strokeStyle = '#255d4b';
  ctx.lineWidth = 2;
  for (const item of view.items) {
    ctx.beginPath();
    if (item.kind === 'circle') ctx.arc(px(item.center[0]),py(item.center[1]),item.radius*factor,0,2*Math.PI);
    else item.points.forEach(([x,y],index) => index ? ctx.lineTo(px(x),py(y)) : ctx.moveTo(px(x),py(y)));
    if (item.kind !== 'line') {
      ctx.closePath();
      ctx.fillStyle = item.layer === 'Песчаная подготовка' ? '#e5d6ac' :
        item.layer ? '#a9bdaf' : '#91bca82e';
      ctx.fill();
    }
    ctx.stroke();
  }
  ctx.textAlign = 'center';
  ctx.fillStyle = '#244e3e';
  ctx.font = '650 20px "Segoe UI", sans-serif';
  ctx.fillText(view.title,canvas.width/2,27,canvas.width-48);
  ctx.font = '15px "Segoe UI", sans-serif';
  if (view.cuts) {
    const left = px(bounds[0]), right = px(bounds[2]), top = py(bounds[3]), bottom = py(bounds[1]);
    const horizontalY = (top+bottom)/2, verticalX = (left+right)/2;
    const cut = (x, y, dx, dy, letter, labelX, labelY) => {
      ctx.beginPath();
      ctx.moveTo(x,y);
      ctx.lineTo(x+dx,y+dy);
      ctx.lineTo(x+dx-4*Math.sign(dx)+4*Math.sign(dy),y+dy-4*Math.sign(dy)-4*Math.sign(dx));
      ctx.moveTo(x+dx,y+dy);
      ctx.lineTo(x+dx-4*Math.sign(dx)-4*Math.sign(dy),y+dy-4*Math.sign(dy)+4*Math.sign(dx));
      ctx.stroke();
      ctx.fillText(letter,labelX,labelY);
    };
    cut(left-10,horizontalY-8,0,15,'А',left-13,horizontalY-13);
    cut(right+10,horizontalY-8,0,15,'А',right+13,horizontalY-13);
    cut(verticalX-8,top-10,15,0,'Б',verticalX-18,top-7);
    cut(verticalX-8,bottom+9,15,0,'Б',verticalX-18,bottom+14);
  }
  const mark = (x1,y1,x2,y2) => {
    ctx.beginPath();
    ctx.moveTo(x1,y1);
    ctx.lineTo(x2,y2);
    for (const [x,y] of [[x1,y1],[x2,y2]]) {
      ctx.moveTo(x-3,y+3);
      ctx.lineTo(x+3,y-3);
    }
    ctx.stroke();
  };
  if (dx) {
    const y = py(bounds[1])+23;
    mark(px(bounds[0]),y,px(bounds[2]),y);
    ctx.fillText(format(dx)+' м',canvas.width/2,y+20);
  }
  if (dy) {
    const x = px(bounds[0])-24;
    mark(x,py(bounds[1]),x,py(bounds[3]));
    ctx.save();
    ctx.translate(x-8,canvas.height/2);
    ctx.rotate(-Math.PI/2);
    ctx.fillText(format(dy)+' м',0,0);
    ctx.restore();
  }
}

function setupCustomDrawing() {
  const form = byId('schema-form');
  const prompt = byId('schema-prompt');
  const result = byId('schema-results');
  const status = byId('schema-status');
  const empty = byId('schema-empty');
  byId('schema-example').addEventListener('click',() => {
    prompt.value = 'Котлован 5 × 5 × 2 м, песчаная подготовка 5 × 5 × 0,2 м, бетонная плита 3 × 3 × 0,2 м, кольцо d 1,6 м';
    form.requestSubmit();
  });
  form.addEventListener('submit',event => {
    event.preventDefault();
    try {
      if (prompt.value.length > 26000) throw Error('Сократите описание до 26 000 символов.');
      const views = parseDrawingRequest(prompt.value);
      const figures = views.map((view,index) => {
        const figure = document.createElement('figure');
        const canvas = document.createElement('canvas');
        canvas.width = 680;
        canvas.height = 330;
        canvas.setAttribute('role','img');
        canvas.setAttribute('aria-label',view.title);
        drawCustomView(canvas,view);
        const caption = document.createElement('figcaption');
        caption.textContent = view.title;
        const button = document.createElement('button');
        button.type = 'button';
        button.textContent = 'Скачать PNG';
        button.addEventListener('click',() => saveDrawing(canvas,'Схема — вид '+(index+1)+'.png'));
        figure.append(canvas,caption,button);
        if (view.elements) {
          const legend = document.createElement('ul');
          for (const element of view.elements) {
            const item = document.createElement('li');
            item.textContent = element;
            legend.append(item);
          }
          figure.append(legend);
        }
        return figure;
      });
      result.replaceChildren(...figures);
      empty.hidden = true;
      status.textContent = ['Схема построена, видов: '+figures.length+'.', ...views.map(view => view.note).filter(Boolean)].join(' ');
    } catch (error) {
      result.replaceChildren();
      empty.hidden = false;
      status.textContent = error.message;
    }
  });
}

if (typeof document !== 'undefined') {
  setupArea();
  setupRebarGrid();
  setupRebar();
  setupBrick();
  setupFoundation();
  setupExcavation();
  setupTextTable();
  setupCalculationReport();
  setupProjectScenario();
  setupEarthGrid();
  setupCustomDrawing();
}
if (typeof module !== 'undefined') module.exports = {calculateArea,calculateRebar,calculateRebarGrid,calculateBrick,foundationQuantities,excavationQuantities,makeDocumentRows,calculateEarthGrid,parseGradeGrid,parseDrawingRequest};


function setupComparison() {
  const form = byId('comparison-form');
  const status = byId('compare-status');
  const results = byId('compare-results');
  const normalize = value => String(value ?? '').trim().toLowerCase().replace(/\s+/g,' ');
  const decoder = new TextDecoder();
  let documentQueue = Promise.resolve();
  function readDocument(file, ext) {
    const pdf = ext === 'pdf';
    const type = pdf ? 'application/pdf' : ext === 'png' ? 'image/png' : 'image/jpeg';
    const job = documentQueue.then(async () => {
      const response = await fetch(pdf ? '/api/table-pdf' : '/api/image-text', {
        method:'POST', headers:{'Content-Type':type}, body:file
      });
      const data = await response.json();
      if (!response.ok || data.error) {
        throw Error({
          busy:'Распознавание занято. Выберите файл повторно через несколько секунд.',
          encrypted:'Снимите пароль с PDF и загрузите файл повторно.',
          'page-limit':'Для распознавания загрузите PDF объёмом до 30 страниц.'
        }[data.error] || 'Не удалось прочитать документ. Проверьте качество скана и формат файла.');
      }
      return (data.pages || [data.text]).filter(Boolean).join('\n');
    });
    documentQueue = job.catch(()=>{});
    return job;
  }
  const roles = [
    ['key','Код или наименование позиции',/артикул|код|позиция|наименование/i],
    ['quantity','Объём или количество',/об[ъь]?[её]м|количество|кол-во|qty/i],
    ['unit','Единица измерения',/^(ед\b|ед\.|единица|unit)/i],
    ['description','Характеристика или наименование',/характеристик|описание|наименование|спецификац/i]
  ];

  function delimited(source, extension) {
    source = source.replace(/^\uFEFF/,'');
    const first = source.split(/\r?\n/).find(line => line.trim()) || '';
    const delimiter = extension === 'tsv' || first.includes('\t') ? '\t' : first.includes(';') ? ';' : ',';
    const rows = [[]];
    let cell = '', quoted = false;
    for (let i = 0; i < source.length; i++) {
      const c = source[i];
      if (c === '"' && (quoted || !cell)) {
        if (quoted && source[i+1] === '"') { cell += '"'; i++; }
        else quoted = !quoted;
      } else if (!quoted && (c === delimiter || c === '\r' || c === '\n')) {
        rows.at(-1).push(cell);
        cell = '';
        if (c !== delimiter) {
          if (c === '\r' && source[i+1] === '\n') i++;
          rows.push([]);
        }
      } else cell += c;
    }
    if (quoted) throw Error('В таблице есть незакрытая кавычка.');
    rows.at(-1).push(cell);
    return rows;
  }

  async function excel(buffer) {
    const bytes = new Uint8Array(buffer);
    const zip = new DataView(buffer);
    let end = bytes.length - 22;
    while (end >= Math.max(0,bytes.length-65557) && zip.getUint32(end,true) !== 0x06054b50) end--;
    if (end < Math.max(0,bytes.length-65557)) throw Error('Файл Excel повреждён или защищён паролем.');
    const entries = new Map();
    let offset = zip.getUint32(end+16,true);
    for (let i=0; i<zip.getUint16(end+10,true); i++) {
      if (zip.getUint32(offset,true) !== 0x02014b50) throw Error('Не удалось прочитать структуру Excel.');
      const nameLength = zip.getUint16(offset+28,true);
      entries.set(decoder.decode(bytes.subarray(offset+46,offset+46+nameLength)),offset);
      offset += 46+nameLength+zip.getUint16(offset+30,true)+zip.getUint16(offset+32,true);
    }
    async function xml(path) {
      const entry = entries.get(path);
      if (entry === undefined) throw Error('В файле Excel отсутствует '+path+'.');
      const local = zip.getUint32(entry+42,true);
      const start = local+30+zip.getUint16(local+26,true)+zip.getUint16(local+28,true);
      const part = bytes.subarray(start,start+zip.getUint32(entry+20,true));
      const method = zip.getUint16(entry+10,true);
      if (![0,8].includes(method) || zip.getUint32(entry+24,true)>30*1024*1024) throw Error('Лист слишком большой или использует неподдерживаемое сжатие.');
      const data = method === 0 ? part : await new Response(new Blob([part]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer();
      const doc = new DOMParser().parseFromString(decoder.decode(data),'application/xml');
      if (doc.querySelector('parsererror')) throw Error('Не удалось прочитать данные листа Excel.');
      return doc;
    }
    const workbook = await xml('xl/workbook.xml');
    const relationships = await xml('xl/_rels/workbook.xml.rels');
    const links = new Map([...relationships.getElementsByTagNameNS('*','Relationship')].map(node => [node.getAttribute('Id'),node]));
    const shared = entries.has('xl/sharedStrings.xml') ? [...(await xml('xl/sharedStrings.xml')).getElementsByTagNameNS('*','si')] : [];
    const readText = node => [...node.getElementsByTagNameNS('*','t')].map(t=>t.textContent).join('');
    return [...workbook.getElementsByTagNameNS('*','sheet')].flatMap(sheet => {
      const relation = links.get(sheet.getAttribute('r:id'));
      if (!relation?.getAttribute('Type')?.endsWith('/worksheet')) return [];
      const path = new URL(relation.getAttribute('Target'),'https://xlsx.invalid/xl/workbook.xml').pathname.slice(1);
      return [{name:sheet.getAttribute('name'), read:async () => {
        const doc = await xml(path);
        return [...doc.getElementsByTagNameNS('*','row')].map(row => {
          const values = [];
          for (const cell of row.getElementsByTagNameNS('*','c')) {
            const letters = cell.getAttribute('r')?.match(/^[A-Z]+/)?.[0];
            const index = letters ? [...letters].reduce((n,c)=>26*n+c.charCodeAt(0)-64,0)-1 : values.length;
            const value = cell.getElementsByTagNameNS('*','v')[0]?.textContent ?? '';
            const type = cell.getAttribute('t');
            values[index] = type === 'inlineStr' ? readText(cell) : type === 's' && shared[value] ? readText(shared[value]) : value;
          }
          return values;
        });
      }}];
    });
  }

  function field(parent, labelText, choices) {
    const label = document.createElement('label');
    label.textContent = labelText;
    const select = document.createElement('select');
    choices.forEach(([value,text]) => select.add(new Option(text,value)));
    label.append(select);
    parent.append(label);
    return select;
  }

  const sides = ['old','new'].map(id=>{
    const input = byId('compare-'+id), fields = byId('compare-'+id+'-fields');
    const side = {ready:false, rows:[], columns:{}};
    let version = 0;
    async function readSheet(sheet, ticket, sheetFields) {
      side.ready = false;
      sheetFields.replaceChildren();
      results.hidden = true;
      try {
        const rows = (await sheet.read()).filter(row=>row.some(value=>normalize(value)));
        if (ticket !== version) return;
        if (!rows.length) throw Error('Выбранный лист пуст.');
        const header = field(sheetFields,'Строка заголовков', rows.slice(0,50).map((row,i)=>[i,row.filter(Boolean).slice(0,5).join(' · ').slice(0,140)]));
        const detected = rows.slice(0,50).findIndex(row=>row.some(value=>roles[1][2].test(value ?? '')));
        header.value = String(Math.max(0,detected));
        const columnFields = document.createElement('div');
        sheetFields.append(columnFields);
        function configure() {
          results.hidden = true;
          columnFields.replaceChildren();
          const index = Number(header.value);
          const names = rows[index];
          side.rows = rows.slice(index+1);
          const width = Math.min(16384, side.rows.reduce((max,row)=>Math.max(max,row.length),names.length));
          const choices = Array.from({length:width},(_,i)=>[i,names[i] || 'Столбец '+(i+1)]);
          roles.forEach(([key,title,pattern],roleIndex)=>{
            const selector = field(columnFields,title,[['',roleIndex<2?'Выберите столбец':'Не сравнивать'],...choices]);
            const guess = names.findIndex(value=>pattern.test(value ?? ''));
            if (guess>=0 && !(key==='description' && side.columns.key.value===String(guess))) selector.value = String(guess);
            selector.required = roleIndex<2;
            selector.addEventListener('change',()=>{ results.hidden = true; });
            side.columns[key] = selector;
          });
          side.ready = true;
        }
        header.addEventListener('change',configure);
        configure();
        status.textContent = '';
      } catch (error) {
        if (ticket === version) status.textContent = error.message;
      }
    }
    input.addEventListener('change',async ()=>{
      const ticket = ++version;
      const file = input.files[0];
      fields.replaceChildren();
      side.ready = false;
      results.hidden = true;
      status.textContent = '';
      const fileName = byId(input.id+'-name');
      fileName.textContent = file?.name ?? '';
      fileName.hidden = !file;
      if (!file) return;
      try {
        if (file.size>15*1024*1024) throw Error('Выберите файл размером до 15 МБ.');
        const ext = file.name.split('.').at(-1).toLowerCase();
        if (['pdf','png','jpg','jpeg'].includes(ext)) {
          status.textContent = 'Читаем документ…';
          let source = '';
          let readError = '';
          try { source = await readDocument(file,ext); }
          catch (error) { readError = error instanceof SyntaxError ? 'Сервис распознавания недоступен.' : error.message; }
          if (ticket!==version) return;
          const label = document.createElement('label');
          label.textContent = 'Распознанные строки';
          const transcript = document.createElement('textarea');
          transcript.rows = 7;
          transcript.value = source.split(/\r?\n/).map(line=>line.trim().replace(/ {2,}/g,'\t')).join('\n');
          label.append(transcript);
          const hint = document.createElement('p');
          hint.className = 'muted';
          hint.textContent = 'Одна позиция на строку. Разделяйте столбцы точкой с запятой или табуляцией, например: К01;12,5;м³. Проверьте числа, единицы и заголовки.';
          const apply = document.createElement('button');
          apply.type = 'button';
          apply.textContent = 'Подтвердить строки';
          const sheetFields = document.createElement('div');
          fields.append(label,hint,apply,sheetFields);
          transcript.addEventListener('input',()=>{
            version++;
            side.ready = false;
            results.hidden = true;
            sheetFields.replaceChildren();
          });
          apply.addEventListener('click',()=>{
            const value = transcript.value;
            const separator = value.split(/\r?\n/).find(line=>line.trim())?.includes(';') ? 'csv' : 'tsv';
            readSheet({read:()=>delimited(value,separator)},++version,sheetFields);
          });
          status.textContent = source.trim() ? 'Проверьте распознанные строки и подтвердите их.' : (readError || 'Текст не распознан.')+' Введите строки по документу и подтвердите их.';
          return;
        }
        if (!['xlsx','csv','tsv'].includes(ext)) throw Error('Выберите файл XLSX, CSV, TSV, PDF, PNG или JPEG.');
        const data = await file.arrayBuffer();
        let sheets;
        if (ext==='xlsx') sheets = await excel(data);
        else {
          let source;
          try { source = new TextDecoder('utf-8',{fatal:true}).decode(data); }
          catch { source = new TextDecoder('windows-1251').decode(data); }
          sheets = [{ name:file.name, read:()=>delimited(source,ext) }];
        }
        if (ticket!==version) return;
        if (!sheets.length) throw Error('В книге нет листов с таблицами.');
        const sheet = field(fields,'Лист',sheets.map((item,i)=>[i,item.name]));
        const sheetFields = document.createElement('div');
        fields.append(sheetFields);
        const load = ()=>readSheet(sheets[Number(sheet.value)],++version,sheetFields);
        sheet.addEventListener('change',load);
        await load();
      } catch (error) {
        if (ticket===version) status.textContent = error.message;
      }
    });
    return side;
  });

  function collect(side, title) {
    const entries = new Map();
    let skipped = 0;
    for (const row of side.rows) {
      const get = key => {
        const col = side.columns[key].value;
        return col === '' ? '' : String(row[Number(col)] ?? '').trim();
      };
      const label = get('key');
      const raw = get('quantity').replace(/\s/g,'').replace(',','.');
      const quantity = Number(raw);
      if (!label || !raw || !Number.isFinite(quantity)) { skipped++; continue; }
      const key = normalize(label);
      const previous = entries.get(key);
      if (previous) throw Error(title+' содержит повторяющуюся позицию «'+label+'». Выберите столбец с уникальными кодами.');
      entries.set(key,{label,quantity,unit:get('unit'),description:get('description')});
    }
    if (!entries.size) throw Error(title+' не содержит строк с позицией и числовым объёмом.');
    return {entries,skipped};
  }

  form.addEventListener('submit',event=>{
    event.preventDefault();
    results.hidden = true;
    try {
      if (!sides.every(side=>side.ready)) throw Error('Загрузите обе таблицы и дождитесь чтения файлов.');
      for (const key of ['unit','description']) {
        if (Boolean(sides[0].columns[key].value) !== Boolean(sides[1].columns[key].value)) throw Error('Выберите столбец «'+roles.find(role=>role[0]===key)[1]+'» в обеих таблицах или оставьте оба поля пустыми.');
      }
      const [oldTable,newTable] = sides.map((side,i)=>collect(side,i?'Новая ведомость':'Исходная ведомость'));
      const before = oldTable.entries, after = newTable.entries;
      const table = document.createElement('table');
      const head = table.createTHead().insertRow();
      for (const title of ['Позиция','Изменение','Было','Стало','Разница']) {
        const cell = document.createElement('th');
        cell.scope = 'col';
        cell.textContent = title;
        head.append(cell);
      }
      const body = table.createTBody();
      const counts = {added:0,removed:0,changed:0};
      const display = item=>item ? [format(item.quantity),item.unit,item.description].filter(Boolean).join(' · ') : '—';
      for (const key of new Set([...before.keys(),...after.keys()])) {
        const a = before.get(key), b = after.get(key);
        const sameUnit = normalize(a?.unit)===normalize(b?.unit);
        const change = !a ? 'added' : !b ? 'removed' : a.quantity!==b.quantity || !sameUnit || normalize(a.description)!==normalize(b.description) ? 'changed' : '';
        if (!change) continue;
        counts[change]++;
        const diff = (b?.quantity ?? 0)-(a?.quantity ?? 0);
        const delta = a && b && !sameUnit ? 'Единицы различаются' : (diff>0?'+':'')+format(diff);
        const row = body.insertRow();
        [b?.label ?? a.label,{added:'Добавлена',removed:'Удалена',changed:'Изменена'}[change],display(a),display(b),delta].forEach(value=>{ row.insertCell().textContent=value; });
      }
      const heading = document.createElement('h2');
      heading.textContent = 'Отличия ведомостей';
      const summary = document.createElement('p');
      summary.textContent = body.rows.length ? 'Добавлено: '+counts.added+' · удалено: '+counts.removed+' · изменено: '+counts.changed : 'Отличий в выбранных столбцах нет.';
      const skipped = document.createElement('p');
      skipped.className = 'muted';
      skipped.textContent = 'Строки без позиции или числового объёма: исходная — '+oldTable.skipped+', новая — '+newTable.skipped+'.';
      const tableRegion = document.createElement('div');
      tableRegion.className = 'compare-table-scroll';
      tableRegion.setAttribute('role','region');
      tableRegion.setAttribute('aria-label','Таблица отличий ведомостей');
      tableRegion.tabIndex = 0;
      tableRegion.append(table);
      results.replaceChildren(heading,summary,skipped,...(body.rows.length?[tableRegion]:[]));
      results.hidden = false;
      status.textContent = '';
    } catch (error) {
      status.textContent = error.message;
    }
  });
}
setupComparison();

function setupBridgeVolumes() {
  const box = [['L','Длина, м'],['B','Ширина, м'],['H','Толщина или высота, м']];
  const section = [['A','Площадь сечения, м²'],['L','Длина участка, м']];
  const sections = [['A1','Площадь начального сечения, м²'],['A2','Площадь конечного сечения, м²'],['L','Расстояние между сечениями, м']];
  const types = {
    deck: ['Плита пролётного строения','Бетон',box,sections],
    girder: ['Балки и диафрагмы','Бетон',section,sections],
    pier: ['Опоры, устои и ригели','Бетон',section,sections],
    cap: ['Ростверки и фундаментные плиты','Бетон',box,sections],
    pile: ['Круглые сваи','Бетон',[['D','Диаметр бетонного ствола, м'],['L','Длина бетонного ствола, м']]],
    approach: ['Переходные плиты','Бетон',box,sections],
    asphalt: ['Покрытие мостового полотна','Покрытие',[['S','Площадь слоя, м²'],['t','Толщина слоя, мм']]],
    cut: ['Выемка','Выемка',sections,section],
    fill: ['Насыпь или обратная засыпка','Засыпка',sections,section]
  };
  const form = byId('bridge-form');
  const picker = byId('bridge-type');
  const rows = byId('bridge-rows');
  const table = byId('bridge-table');
  const totals = byId('bridge-totals');
  const positions = new Map();
  let selectedType = 'deck';
  for (const [type,[title]] of Object.entries(types)) {
    const button = document.createElement('button');
    button.type = 'button';
    button.dataset.type = type;
    button.textContent = title;
    button.addEventListener('click',()=>select(type));
    picker.append(button);
  }
  function select(type) {
    selectedType = type;
    if (![...positions.values()].some(position=>position.type === type)) add(type);
    for (const button of picker.children) {
      const active = button.dataset.type === type;
      button.classList.toggle('active',active);
      button.setAttribute('aria-pressed',String(active));
    }
    for (const [row,position] of positions) row.hidden = position.type !== type;
    update();
  }

  function add(type) {
    const [title,,fields,alternative = []] = types[type];
    const row = document.createElement('fieldset');
    const legend = document.createElement('legend');
    legend.textContent = title;
    const name = document.createElement('label');
    name.textContent = 'Метка по чертежу';
    const mark = document.createElement('input');
    mark.placeholder = 'Например, опора О2';
    name.append(mark);
    const dimensions = document.createElement('div');
    dimensions.className = 'dimensions';
    const specs = [...new Map([...fields,...alternative].map(spec=>[spec[0],spec])).values(),['n','Количество одинаковых элементов или участков']];
    if (types[type][1] === 'Бетон') specs.push(['deduction','Вычеты на один элемент, м³']);
    const inputs = Object.fromEntries(specs.map(([symbol,labelText])=>{
      const label = document.createElement('label');
      label.textContent = labelText;
      const input = document.createElement('input');
      input.type = 'number';
      input.name = symbol;
      input.step = symbol === 'n' ? '1' : 'any';
      input.min = symbol === 'n' ? '1' : '0';
      input.value = symbol === 'n' ? '1' : '';
      input.required = symbol !== 'deduction';
      label.append(input);
      dimensions.append(label);
      return [symbol,input];
    }));
    const actions = document.createElement('div');
    actions.className = 'actions';
    const remove = document.createElement('button');
    remove.type = 'button';
    remove.textContent = 'Удалить позицию';
    remove.addEventListener('click',()=>{
      positions.delete(row);
      row.remove();
      select(selectedType);
      picker.querySelector('.active')?.focus();
    });
    actions.append(remove);
    row.append(legend,name);
    let mode;
    const hint = document.createElement('p');
    hint.className = 'muted';
    if (alternative.length) {
      const modeLabel = document.createElement('label');
      modeLabel.textContent = 'Способ подсчёта';
      mode = document.createElement('select');
      const modeNames = type === 'cut' || type === 'fill'
        ? ['По двум поперечным сечениям','По постоянной или уже усреднённой площади']
        : ['Постоянные размеры или сечение','Переменное сечение по двум площадям'];
      modeNames.forEach((text,index) => mode.add(new Option(text,String(index))));
      modeLabel.append(mode);
      row.append(modeLabel);
    }
    const position = {type,inputs,mark,fields};
    function syncMethod() {
      position.fields = mode?.value === '1' ? alternative : fields;
      const active = new Map(position.fields);
      for (const [key,input] of Object.entries(inputs)) {
        if (key === 'n' || key === 'deduction') continue;
        input.disabled = !active.has(key);
        input.parentElement.hidden = input.disabled;
        if (active.has(key)) input.parentElement.firstChild.textContent = active.get(key);
      }
      hint.textContent = active.has('A1')
        ? 'V ≈ L × (A₁ + A₂) / 2. Разбивайте участок в местах изменения сечения. Для грунта выемку и насыпь вводите отдельно.'
        : active.has('A') ? 'V = A × L. Для бетона берите площадь фактического сечения без пустот.'
        : type === 'asphalt' ? 'V = S × t / 1 000. Слои разной толщины добавляйте отдельными строками.'
        : type === 'pile' ? 'V = π × D² / 4 × L. Уширения и переменный диаметр выделяйте отдельными участками.'
        : 'V = L × B × H. Используйте этот вариант для прямоугольных элементов постоянной толщины.';
    }
    mode?.addEventListener('change',()=>{syncMethod();update();});
    syncMethod();
    row.append(dimensions,hint,actions);
    rows.append(row);
    positions.set(row,position);
    return mark;
  }

  byId('bridge-add').addEventListener('click',()=>add(selectedType).focus());
  form.addEventListener('input',update);
  form.addEventListener('submit',event=>event.preventDefault());
  function update() {
    const body = document.createDocumentFragment();
    const sums = new Map();
    let incomplete = 0;
    for (const {type,inputs,mark,fields} of positions.values()) {
      const [title,group] = types[type];
      const name = mark.value.trim() ? title+' · '+mark.value.trim() : title;
      const values = fields.map(([key])=>inputs[key].valueAsNumber);
      if (fields.every(([key])=>!inputs[key].value && !inputs[key].validity.badInput) &&
          !mark.value.trim() && !inputs.deduction?.value && inputs.n.value === '1') continue;
      const n = inputs.n.valueAsNumber;
      const deduction = inputs.deduction?.value ? inputs.deduction.valueAsNumber : 0;
      const [a,b,c] = values;
      const byEnds = fields[0][0] === 'A1';
      const gross = byEnds ? (a/2+b/2)*c : type === 'asphalt' ? a*(b/1000) :
        type === 'pile' ? Math.PI/4*a**2*b : values.reduce((x,y)=>x*y,1);
      const volume = (gross-deduction)*n;
      const valid = values.every((value,index)=>Number.isFinite(value) && (byEnds && index < 2 ? value >= 0 : value > 0));
      if (!valid || gross <= 0 || !Number.isSafeInteger(n) || n<1 ||
          inputs.deduction?.validity.badInput || deduction<0 || deduction>gross || !Number.isFinite(volume)) {
        incomplete++;
        continue;
      }
      const expression = byEnds ? '('+format(a)+' + '+format(b)+') / 2 × '+format(c) :
        type === 'asphalt' ? format(a)+' × '+format(b)+' / 1 000' :
        type === 'pile' ? 'π / 4 × '+format(a)+'² × '+format(b) : values.map(value=>format(value)).join(' × ');
      const formula = (deduction ? '('+expression+' − '+format(deduction)+')' : expression)+' × '+format(n);
      const row = document.createElement('tr');
      for (const value of [name,formula,format(volume)]) row.insertCell().textContent = value;
      body.append(row);
      sums.set(group,(sums.get(group) ?? 0)+volume);
    }
    table.tBodies[0].replaceChildren(body);
    totals.textContent = sums.size ? [...sums].map(([group,value])=>group+' — '+format(value)+' м³').join(' · ') : 'Введите размеры элемента.';
    table.hidden = !sums.size;
    byId('bridge-status').textContent = incomplete ? 'Позиций с неполными или неверными данными: '+incomplete+'. В итог включены заполненные позиции.' : '';
  }
  select(selectedType);
  if (location.pathname === '/volumes/' && location.hash === '#bridge-volumes') {
    const query = new URLSearchParams(location.search);
    const thickness = Number(query.get('demoSlabThickness'));
    const length = Number(query.get('demoSlabLength') ?? 12);
    const width = Number(query.get('demoSlabWidth') ?? 8);
    if (Number.isInteger(thickness) && thickness >= 15 && thickness <= 50 &&
        length >= 0.1 && length <= 500 && width >= 0.1 && width <= 500) {
      const {inputs} = positions.values().next().value;
      inputs.L.value = String(length);
      inputs.B.value = String(width);
      inputs.H.value = String(thickness / 100);
      update();
    }
  }
}
setupBridgeVolumes();
