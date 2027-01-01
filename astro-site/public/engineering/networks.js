'use strict';

const gravity = 9.80665;
const networkMeasure = (value,unit) => format(value)+(unit === '%' ? ' %' : unit ? ' '+unit : '');

function waterNetwork({flow,diameter,length,roughness,viscosity,local}) {
  const d = diameter/1000;
  const speed = flow/1000/(Math.PI*d*d/4);
  const reynolds = speed*d/(viscosity/1e6);
  const turbulent = re => 0.25/Math.log10(roughness/diameter/3.7+5.74/re**0.9)**2;
  let friction;
  if (reynolds < 2000) friction = 64/reynolds;
  else if (reynolds >= 4000) friction = turbulent(reynolds);
  else friction = 64/2000+(turbulent(4000)-64/2000)*(reynolds-2000)/2000;
  const velocityHead = speed*speed/(2*gravity);
  const lineLoss = friction*length/d*velocityHead;
  const localLoss = local*velocityHead;
  return {speed,reynolds,friction,lineLoss,localLoss,head:lineLoss+localLoss};
}

function sewerNetwork({diameter,grade,fill,coefficient,length,demand}) {
  const d = diameter/1000, radius = d/2;
  const angle = 2*Math.acos(1-2*fill/100);
  const area = radius**2*(angle-Math.sin(angle))/2;
  const perimeter = radius*angle;
  const hydraulic = area/perimeter;
  const speed = hydraulic**(2/3)*Math.sqrt(grade/1000)/coefficient;
  const capacity = area*speed*1000;
  return {area,hydraulic,speed,capacity,drop:grade*length/1000,available:capacity-demand};
}

function stormNetwork({area,intensity,runoff}) {
  return {effectiveArea:area*runoff,flow:runoff*intensity*area/3600};
}

function heatingNetwork({power,supply,returnTemp,heatCapacity,density}) {
  const delta = supply-returnTemp;
  const mass = power/(heatCapacity*delta);
  return {delta,mass,flow:mass*3600/density};
}

function ventilationNetwork({shape,flow,diameter,width,height}) {
  const area = shape === 'round' ? Math.PI*(diameter/2000)**2 : width*height/1e6;
  return {area,speed:flow/3600/area};
}

function electricalNetwork({phase,voltage,current,length,resistance,reactance,powerFactor}) {
  const factor = phase === 'three' ? Math.sqrt(3) : 2;
  const sine = Math.sqrt((1-powerFactor)*(1+powerFactor));
  const drop = factor*current*length/1000*(resistance*powerFactor+reactance*sine);
  return {drop,percent:100*drop/voltage,remaining:voltage-drop};
}

const projectNetworks = {
  water:{
    label:'Водопровод',heading:'Потери напора',unit:'м',
    fields:[
      ['flow','Расход воды, л/с',2],['diameter','Внутренний диаметр, мм',50],['length','Длина участка, м',40],
      ['roughness','Абсолютная шероховатость, мм',0.01,{min:0}],['viscosity','Кинематическая вязкость, мм²/с',1],
      ['local','Сумма местных коэффициентов Σζ',2,{min:0}]
    ],
    hint:'Укажите расход и характеристику трубы. Σζ берётся из данных по арматуре и фасонным частям.',
    note:'Напорная труба постоянного сечения. Для переходного режима используется линейная интерполяция λ. Перепад высот в потери трения не входит.',
    source:['Руководство EPANET, EPA','https://www.epa.gov/water-research/epanet'],
    formula:'v = Q / A; Re = v × d / ν\nh = (λ × L / d + Σζ) × v² / (2g)',
    calculate:waterNetwork,
    present:(r,v,m) => ({
      total:r.head,details:[['Скорость',r.speed,'м/с'],['Число Рейнольдса',r.reynolds,''],
        ['Коэффициент трения λ',r.friction,''],['По длине',r.lineLoss,'м'],['Местные потери',r.localLoss,'м']],
      calculation:'h = ('+m(r.friction)+' × '+m(v.length,'м')+' / '+m(v.diameter/1000,'м')+' + '+m(v.local)+') × '+m(r.speed,'м/с')+'² / (2g)'
    }),
    validate:v => v.roughness >= v.diameter ? 'Шероховатость должна быть меньше внутреннего диаметра.' : ''
  },
  sewer:{
    label:'Самотечная канализация',heading:'Пропускная способность',unit:'л/с',
    fields:[
      ['diameter','Внутренний диаметр, мм',200],['grade','Продольный уклон, ‰',8],
      ['fill','Наполнение h/D, %',60,{max:100}],['coefficient','Коэффициент Маннинга n',0.013],
      ['length','Длина участка, м',35],['demand','Расход для сравнения, л/с',0,{min:0}]
    ],
    hint:'Введите проектный уклон и наполнение круглой трубы. Расход для сравнения можно оставить нулевым.',
    note:'Равномерное безнапорное течение. Расчёт показывает расход при выбранном наполнении. Подпор, колодцы и местные потери учитываются отдельно.',
    source:['HEC-22, формула Маннинга','https://www.fhwa.dot.gov/engineering/hydraulics/pubs/hif24006.pdf#page=170'],
    formula:'θ = 2 arccos(1 − 2h/D)\nA = r²(θ − sin θ) / 2; R = A / (rθ)\nv = R^(2/3) × √i / n; Q = A × v',
    calculate:sewerNetwork,
    present:(r,v,m) => ({
      total:r.capacity,details:[['Скорость',r.speed,'м/с'],['Площадь потока',r.area,'м²'],['Гидравлический радиус',r.hydraulic,'м'],
        ['Перепад отметок лотка',r.drop,'м'],...(v.demand ? [['Пропускная способность минус заданный расход',r.available,'л/с']] : [])],
      calculation:'Q = '+m(r.area,'м²')+' × '+m(r.speed,'м/с')+' × 1 000 л/м³\nПерепад = '+m(v.length,'м')+' × '+m(v.grade/1000)
    })
  },
  storm:{
    label:'Ливневый сток',heading:'Пиковый расход стока',unit:'л/с',
    fields:[['area','Площадь водосбора, м²',1500],['intensity','Расчётная интенсивность дождя, мм/ч',80],
      ['runoff','Коэффициент стока C',0.8,{min:0,max:1}]],
    hint:'Интенсивность берётся из данных по площадке для выбранной обеспеченности и продолжительности дождя.',
    note:'Рациональный метод для малого водосбора. Для неоднородной поверхности используйте средневзвешенный коэффициент стока. Гидрограф и накопление воды рассчитываются отдельно.',
    source:['HEC-22, расчёт ливневого стока','https://www.fhwa.dot.gov/engineering/hydraulics/library_arc.cfm?id=189&pub_number=22'],
    formula:'Q = C × i × A / 3 600, л/с',
    calculate:stormNetwork,
    present:(r,v,m) => ({
      total:r.flow,details:[['Эффективная площадь C × A',r.effectiveArea,'м²'],['Пиковый расход',r.flow*3.6,'м³/ч']],
      calculation:'Q = '+m(v.runoff)+' × '+m(v.intensity,'мм/ч')+' × '+m(v.area,'м²')+' / 3 600'
    })
  },
  heating:{
    label:'Отопление',heading:'Расход теплоносителя',unit:'м³/ч',
    fields:[
      ['power','Тепловая нагрузка, кВт',50],['supply','Температура подачи, °C',80,{signed:true}],
      ['returnTemp','Температура обратки, °C',60,{signed:true}],['heatCapacity','Удельная теплоёмкость, кДж/(кг·К)',4.18],
      ['density','Плотность теплоносителя, кг/м³',980]
    ],
    hint:'Задайте нагрузку, температуры и свойства теплоносителя при расчётной температуре.',
    note:'Тепловой баланс установившегося режима. Для смеси с гликолем укажите её теплоёмкость и плотность.',
    source:['Caleffi, тепловой баланс водяных систем','https://www.caleffi.com/en-us/blog/5-physical-operating-conditions-hydronic-systems'],
    formula:'ΔT = Tп − Tо\nṁ = P / (c × ΔT); Q = 3 600 × ṁ / ρ',
    calculate:heatingNetwork,
    present:(r,v,m) => ({
      total:r.flow,details:[['Разность температур',r.delta,'К'],['Массовый расход',r.mass,'кг/с']],
      calculation:'ṁ = '+m(v.power,'кВт')+' / ('+m(v.heatCapacity,'кДж/(кг·К)')+' × '+m(r.delta,'К')+')\nQ = 3 600 × '+m(r.mass,'кг/с')+' / '+m(v.density,'кг/м³')
    }),
    validate:v => v.supply <= v.returnTemp ? 'Температура подачи должна быть выше температуры обратки.' : ''
  },
  ventilation:{
    label:'Вентиляция',heading:'Скорость воздуха',unit:'м/с',
    fields:[
      ['shape','Форма воздуховода','round',{choices:[['round','Круглый'],['rectangle','Прямоугольный']]}],
      ['flow','Расход воздуха, м³/ч',600],['diameter','Внутренний диаметр, мм',200,{when:'round'}],
      ['width','Внутренняя ширина, мм',250,{when:'rectangle'}],['height','Внутренняя высота, мм',160,{when:'rectangle'}]
    ],
    hint:'Укажите расход и внутренние размеры сечения.',
    note:'Средняя скорость в выбранном сечении. Потери давления и подбор вентилятора выполняются по отдельному расчёту.',
    source:['ASHRAE, расчёт воздуховодов','https://handbook.ashrae.org/Handbooks/F21/SI/F21_Ch21/F21_Ch21_si.aspx'],
    formula:'v = Q / (3 600 × A)\nA = πd² / 4 для круглого, A = a × b для прямоугольного сечения',
    calculate:ventilationNetwork,
    present:(r,v,m) => ({
      total:r.speed,details:[['Площадь сечения',r.area,'м²'],['Расход воздуха',v.flow/3.6,'л/с']],
      calculation:'v = '+m(v.flow,'м³/ч')+' / (3 600 с/ч × '+m(r.area,'м²')+')'
    })
  },
  electrical:{
    label:'Электроснабжение',heading:'Падение напряжения',unit:'В',
    fields:[
      ['phase','Схема питания','one',{choices:[['one','Однофазная'],['three','Трёхфазная симметричная']]}],
      ['voltage','Номинальное напряжение, В',230],['current','Ток нагрузки, А',16],['length','Длина линии в одну сторону, м',30],
      ['resistance','Активное сопротивление R, Ом/км',7.4,{min:0}],
      ['reactance','Индуктивное сопротивление X, Ом/км',0.08,{min:0}],['powerFactor','Коэффициент мощности cos φ',0.95,{max:1}]
    ],
    hint:'Введите параметры линии из проекта или паспорта. Для трёхфазной схемы укажите линейное напряжение.',
    note:'Приближённый расчёт для установившейся нагрузки с отстающим током. Допустимый ток, сечение кабеля, ток КЗ и защиту проверяют отдельно.',
    source:['Schneider Electric, расчёт падения напряжения','https://download.se.com/files?p_Doc_Ref=Elektrik_Kurulum_Kilavuzu_G_H&p_File_Name=Electrical+Installation+Guide+2018+G-H.pdf&p_enDocType=User+guide#page=21'],
    formula:'ΔU = k × I × Lкм × (R cos φ + X sin φ)\nk = 2 для одной фазы, √3 для трёх фаз\nΔU% = 100 × ΔU / U',
    calculate:electricalNetwork,
    present:(r,v,m) => ({
      total:r.drop,details:[['Падение от номинала',r.percent,'%'],...(r.remaining > 0 ? [['Оценка напряжения у нагрузки',r.remaining,'В']] : [])],
      calculation:'ΔU = '+(v.phase === 'three' ? '√3' : '2')+' × '+m(v.current,'А')+' × '+m(v.length/1000,'км')+
        ' × ('+m(v.resistance,'Ом/км')+' × '+m(v.powerFactor)+' + '+m(v.reactance,'Ом/км')+' × '+m(Math.sqrt((1-v.powerFactor)*(1+v.powerFactor)))+')',
      warning:r.remaining <= 0 ? 'Падение достигает номинального напряжения. Проверьте исходные данные и расчётную модель.' : ''
    })
  }
};

const calculatedNetworks = new Map();
function networkReportRows() {
  return [...calculatedNetworks.values()];
}

function setupNetworkCalculators() {
  const modes = byId('network-modes');
  const fields = byId('network-fields');
  const form = byId('network-form');
  const status = byId('network-status');
  const formula = byId('network-formula');
  const details = byId('network-details');
  const output = byId('network-total');
  const inputs = new Map();
  let current = 'water';

  function invalidate() {
    calculatedNetworks.delete(current);
    output.textContent = '—';
    details.replaceChildren();
    formula.textContent = projectNetworks[current].formula;
    status.textContent = 'Нажмите «Рассчитать», чтобы обновить итог.';
  }

  function makeFields(key) {
    return projectNetworks[key].fields.map(([id,label,initial,rules = {}]) => {
      if (!rules.choices) return {id,initial,rules,...toolField(label,initial,invalidate)};
      const wrapper = document.createElement('label');
      const input = document.createElement('select');
      wrapper.textContent = label;
      input.append(...rules.choices.map(([value,name]) => new Option(name,value)));
      input.value = initial;
      input.addEventListener('change',() => {invalidate();syncFields();});
      wrapper.append(input);
      return {id,initial,rules,label:wrapper,input};
    });
  }

  function syncFields() {
    const active = inputs.get(current);
    const shape = active.find(field => field.id === 'shape')?.input.value;
    for (const field of active) {
      field.input.disabled = !!field.rules.when && field.rules.when !== shape;
      field.label.hidden = field.input.disabled;
    }
  }

  function showResult(record) {
    output.textContent = record.result;
    details.replaceChildren(...record.details.map(([label,number,unit]) => {
      const row = document.createElement('div');
      const title = document.createElement('dt');
      const measure = document.createElement('dd');
      title.textContent = label;
      measure.textContent = networkMeasure(number,unit);
      row.append(title,measure);
      return row;
    }));
    formula.textContent = 'Формулы\n'+record.formula+'\n\nПодстановка\n'+record.calculation;
    status.textContent = record.warning || 'Результат включён в общую ведомость.';
  }

  function render() {
    const config = projectNetworks[current];
    if (!inputs.has(current)) inputs.set(current,makeFields(current));
    fields.replaceChildren(...inputs.get(current).map(field => field.label));
    syncFields();
    byId('network-input-heading').textContent = config.label+' · исходные данные';
    byId('network-hint').textContent = config.hint;
    byId('network-output-heading').textContent = config.heading;
    byId('network-assumptions').textContent = config.note;
    const link = byId('network-source');
    [link.textContent,link.href] = config.source;
    for (const button of modes.children) {
      const active = button.dataset.network === current;
      button.classList.toggle('active',active);
      button.setAttribute('aria-pressed',String(active));
    }
    if (calculatedNetworks.has(current)) showResult(calculatedNetworks.get(current));
    else {
      invalidate();
      status.textContent = '';
    }
  }

  form.addEventListener('submit',event => {
    event.preventDefault();
    invalidate();
    const config = projectNetworks[current];
    const data = {};
    const lines = [];
    for (const field of inputs.get(current)) {
      if (field.input.disabled) continue;
      const {id,input,rules,label} = field;
      const name = label.firstChild.textContent;
      if (rules.choices) {
        data[id] = input.value;
        lines.push(name+' — '+input.selectedOptions[0].textContent);
        continue;
      }
      const number = rules.signed ? parseGradeLevel(input.value) : toolNumber(input);
      const below = rules.signed ? false : rules.min === 0 ? number < 0 : number <= 0;
      if (!Number.isFinite(number) || below || number > (rules.max ?? Infinity)) {
        status.textContent = 'Проверьте поле «'+name+'».';
        return;
      }
      data[id] = number;
      lines.push(name+' — '+format(number));
    }
    const error = config.validate?.(data);
    if (error) {
      status.textContent = error;
      return;
    }
    const calculation = config.present(config.calculate(data),data,networkMeasure);
    if (![calculation.total,...calculation.details.map(([,number]) => number)].every(Number.isFinite)) {
      status.textContent = 'Проверьте диапазон исходных значений.';
      return;
    }
    const result = networkMeasure(calculation.total,config.unit);
    const record = {
      title:'Инженерные сети · '+config.label,text:lines.join('\n'),formula:config.formula,
      example:inputs.get(current).every(field => field.input.disabled || String(field.initial) === field.input.value),
      calculation:calculation.calculation+'\n'+calculation.details.map(([name,number,unit]) => name+' — '+networkMeasure(number,unit)).join('\n'),
      result,details:calculation.details,warning:calculation.warning
    };
    calculatedNetworks.set(current,record);
    showResult(record);
  });
  byId('network-reset').addEventListener('click',() => {
    for (const field of inputs.get(current)) field.input.value = field.initial;
    syncFields();
    invalidate();
  });
  for (const [key,config] of Object.entries(projectNetworks)) {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = config.label;
    button.dataset.network = key;
    button.addEventListener('click',() => {current = key;render();});
    modes.append(button);
  }
  render();
}

if (typeof document !== 'undefined') setupNetworkCalculators();
if (typeof module !== 'undefined') module.exports = {waterNetwork,sewerNetwork,stormNetwork,heatingNetwork,ventilationNetwork,electricalNetwork};
