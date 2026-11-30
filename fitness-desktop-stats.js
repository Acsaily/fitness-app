(function () {
  'use strict';

  const dayMs = 24 * 60 * 60 * 1000;
  const methods = ['8 秒短组力量', '增肌', '40 秒力量耐力'];

  function shiftDay(day, days) {
    return new Date(Date.parse(day + 'T00:00:00Z') + days * dayMs).toISOString().slice(0, 10);
  }

  function daysInPeriod(period, selected) {
    const date = new Date(selected + 'T00:00:00Z');
    if (!Number.isFinite(date.getTime())) return [];
    if (period === 'week') {
      const start = shiftDay(selected, -((date.getUTCDay() + 6) % 7));
      return Array.from({ length: 7 }, (_, index) => shiftDay(start, index));
    }
    const first = selected.slice(0, 7) + '-01';
    date.setUTCDate(1);
    date.setUTCMonth(date.getUTCMonth() + 1);
    const count = (date.getTime() - Date.parse(first + 'T00:00:00Z')) / dayMs;
    return Array.from({ length: count }, (_, index) => shiftDay(first, index));
  }

  function summarize(rows, days) {
    const daily = new Map(days.map(day => [day, { day, rows: [], reps: 0 }]));
    const exercises = new Map();
    const series = new Map();
    let sets = 0;
    let reps = 0, cardioSeconds=0, holdSeconds=0;
    for (const row of rows) {
      const day = daily.get(row.day);
      if (!day || row.skipped || row.warmup) continue;
      day.rows.push(row);
      day.reps += row.reps ?? 0;
      if(row.recordKind==='cardio')cardioSeconds+=row.seconds||0;else sets++;
      if(row.recordKind==='seconds')holdSeconds+=row.seconds||0;
      reps += row.reps ?? 0;
      const exercise = exercises.get(row.name) ?? { name: row.name, sets: 0, reps: 0, timedKind:row.recordKind,seconds:0 };
      exercise.sets++;exercise.seconds+=row.seconds||0;
      exercise.reps += row.reps ?? 0;
      exercises.set(row.name, exercise);
      const usesMachine = ['器械配重','器械','辅助重量','每侧挂片','机台总载荷'].includes(row.loadBasis);
      if(['seconds','cardio'].includes(row.recordKind)){const key=JSON.stringify([row.name,row.recordKind,row.side||'',row.rig||'']);const trend=series.get(key)??{label:[row.name,row.recordKind==='cardio'?'每日累计时长':'单组最长保持',row.side,row.rig].filter(Boolean).join(' · '),unit:'秒',timedKind:row.recordKind,points:new Map()};const previous=trend.points.get(row.day)||0;trend.points.set(row.day,row.recordKind==='cardio'?previous+(row.seconds||0):Math.max(previous,row.seconds||0));series.set(key,trend);continue;}
      if (!Number.isFinite(row.load) || (usesMachine && (!row.rig || row.rig === '未标机台'))) continue;
      const dimensions = [row.name, methods[row.method], row.loadBasis, row.rig ?? '', row.massUnit];
      const key = JSON.stringify(dimensions);
      const assistance = row.loadBasis === '辅助重量';
      const trend = series.get(key) ?? { label: dimensions.filter(Boolean).join(' · '), unit: row.massUnit, assistance, points: new Map() };
      const previous = trend.points.get(row.day);
      trend.points.set(row.day, previous === undefined ? row.load : (assistance ? Math.min : Math.max)(previous, row.load));
      series.set(key, trend);
    }
    const ordered = [...daily.values()];
    for (const day of ordered) day.rows.sort((a, b) => a.number - b.number);
    return { daily: ordered, trainingDays: ordered.filter(day => day.rows.length).length, sets, reps, cardioSeconds,holdSeconds,exercises: [...exercises.values()], series };
  }

  function mount(host, { today, onAdd, onPeriodChange, startPeriod = 'month', emptyMessage = '这段时间暂无训练实绩。' }) {
    const doc = host.ownerDocument;
    const node = (tag, value, className) => {
      const item = doc.createElement(tag);
      if (value !== undefined) item.textContent = value;
      if (className) item.className = className;
      return item;
    };
    const button = (text, action) => {
      const element = node('button', text);
      element.type = 'button';
      element.onclick = action;
      return element;
    };
    const range = node('div', undefined, 'fitness-stats-range');
    const month = node('input');
    month.type = 'month';
    month.value = today.slice(0, 7);
    month.setAttribute('aria-label', '统计月份');
    month.id = 'statMonth';
    const weekDate = node('input');
    weekDate.type = 'date';
    weekDate.value = today;
    weekDate.setAttribute('aria-label', '统计周内日期');
    const week = button('周视图', () => changePeriod('week'));
    const monthly = button('月视图', () => changePeriod('month'));
    const previous = button('‹', () => move(-1));
    const next = button('›', () => move(1));
    const dateLabel = node('p', undefined, 'fitness-stats-dates');
    dateLabel.setAttribute('role', 'status');
    range.append(week, monthly, previous, weekDate, month, next);
    if (onAdd) range.append(button('补记一组', () => onAdd()));

    const totals = node('div', undefined, 'fitness-stats-totals');
    const charts = node('div', undefined, 'fitness-stats-charts');
    const load = node('section', undefined, 'fitness-stats-panel');
    const loadHeader = node('div', undefined, 'fitness-stats-range');
    const seriesInput = node('select');
    seriesInput.setAttribute('aria-label', '选择动作、机台和重量口径');
    loadHeader.append(node('h3', '动作负荷轨迹'), seriesInput);
    const plot = node('div');
    load.append(loadHeader, plot);

    const exerciseList = node('tbody');
    const byExercise = node('details', undefined, 'fitness-stats-panel');
    byExercise.open = true;
    const table = node('table');
    const tableHead = node('thead');
    const columns = node('tr');
    for (const label of ['动作', '实做组/段', '次数/时长']) {
      const heading = node('th', label);
      heading.scope = 'col';
      columns.append(heading);
    }
    tableHead.append(columns);
    table.append(tableHead, exerciseList);
    byExercise.append(node('summary', '按动作汇总'), table);

    const detail = node('section', undefined, 'fitness-stats-panel');
    const list = node('div');
    detail.append(node('h3', '逐组实绩'), list);
    host.classList.add('fitness-stats');
    host.replaceChildren(range, dateLabel, totals, charts, load, byExercise, detail);

    let rows = [];
    let period = startPeriod;
    let periodDays = [];
    let availableSeries = new Map();
    let userChangedDate = false;
    const openedDays = new Set();

    function changePeriod(value) {
      if (value !== period) {
        if (value === 'month') month.value = weekDate.value.slice(0, 7);
        else if (month.value !== weekDate.value.slice(0, 7)) weekDate.value = month.value + '-01';
      }
      period = value;
      render();
    }

    function move(amount) {
      if (!periodDays.length) return;
      if (period === 'week') weekDate.value = shiftDay(periodDays[0], amount * 7);
      else {
        const date = new Date(periodDays[0] + 'T00:00:00Z');
        date.setUTCMonth(date.getUTCMonth() + amount);
        month.value = date.toISOString().slice(0, 7);
      }
      userChangedDate = true;
      render();
    }

    function chart(title, unit, values, showValues = false) {
      const section = node('section', undefined, 'fitness-stats-panel fitness-stats-chart');
      const bars = node('div', undefined, 'fitness-stats-bars');
      const axis = node('div', undefined, 'fitness-stats-axis');
      const peak = Math.max(0, ...values.map(value => value ?? 0));
      bars.setAttribute('aria-hidden', 'true');
      for (const [index, value] of values.entries()) {
        const bar = node('i');
        bar.style.height = (value && peak ? Math.max(2, value / peak * 100) : 0) + '%';
        bar.title = periodDays[index] + (value == null ? ' · 无记录' : ' · ' + value + ' ' + unit);
        bars.append(bar);
      }
      axis.append(node('span', periodDays[0].slice(5)), node('span', periodDays.at(-1).slice(5)));
      section.append(node('h3', title), bars, axis);
      if (showValues) {
        const summary = values.flatMap((value, index) => value == null ? [] : [periodDays[index].slice(5) + ' · ' + value + ' ' + unit]);
        section.append(node('p', summary.join('　/　'), 'fitness-stats-values'));
      }
      return section;
    }

    function renderLoad() {
      const series = availableSeries.get(seriesInput.value);
      if (!series) {
        plot.replaceChildren(node('p', '有可比较的动作实绩后，这里会显示重量。器械记录需要填写机台。', 'fitness-stats-dates'));
        return;
      }
      const points=[...series.points].sort(([a],[b])=>a.localeCompare(b));
      const graph=node('section',undefined,'fitness-stats-panel fitness-stats-chart');
      graph.append(node('h3',series.timedKind==='cardio'?'训练日累计有氧时长':series.timedKind==='seconds'?'训练日单组最长保持':series.assistance?'训练日最少辅助量':'训练日最高实做重量'));
      const svg=doc.createElementNS('http://www.w3.org/2000/svg','svg');svg.setAttribute('viewBox','0 0 600 160');svg.style.width='100%';svg.setAttribute('role','img');svg.setAttribute('aria-label','按实际训练日等距排列的重量趋势');
      const values=points.map(([,v])=>v),min=Math.min(...values),max=Math.max(...values),interval=Math.max(1,max-min);
      function shape(tag,attrs,text){const child=doc.createElementNS(svg.namespaceURI,tag);for(const [k,v] of Object.entries(attrs))child.setAttribute(k,v);if(text!=null)child.textContent=text;svg.append(child);return child}
      const x=i=>points.length===1?300:60+500*i/(points.length-1),y=v=>120-85*(v-min)/interval;
      for(const v of new Set([min,max])){shape('line',{x1:55,x2:570,y1:y(v),y2:y(v),stroke:'currentColor',opacity:.16});shape('text',{x:48,y:y(v)+4,'text-anchor':'end',fill:'currentColor','font-size':12},v)}
      if(points.length>1)shape('polyline',{points:points.map(([,v],i)=>x(i)+','+y(v)).join(' '),stroke:'#4e9def','stroke-width':3,fill:'none'});
      points.forEach(([d,v],i)=>{const dot=shape('circle',{cx:x(i),cy:y(v),r:4.5,fill:'#4e9def'});const tip=doc.createElementNS(svg.namespaceURI,'title');tip.textContent=d+' · '+v+' '+series.unit;dot.append(tip);if(i===0||i===points.length-1)shape('text',{x:x(i),y:145,'text-anchor':'middle',fill:'currentColor','font-size':11},d.slice(5))});
      graph.append(svg,node('p',points.map(([d,v])=>d.slice(5)+' · '+v+' '+series.unit).join('　/　'),'fitness-stats-values'));
      plot.replaceChildren(graph);
    }

    function render() {
      previous.setAttribute('aria-label', period === 'week' ? '上一周' : '上一月');
      next.setAttribute('aria-label', period === 'week' ? '下一周' : '下一月');
      week.setAttribute('aria-pressed', String(period === 'week'));
      monthly.setAttribute('aria-pressed', String(period === 'month'));
      month.hidden = period !== 'month';
      weekDate.hidden = period !== 'week';
      const selected = period === 'week' ? weekDate.value : month.value + '-01';
      periodDays = daysInPeriod(period, selected);
      previous.disabled = next.disabled = !periodDays.length;
      if (!periodDays.length) {
        dateLabel.textContent = '选择日期后查看统计。';
        totals.hidden = charts.hidden = load.hidden = byExercise.hidden = detail.hidden = true;
        return;
      }
      totals.hidden = charts.hidden = load.hidden = byExercise.hidden = detail.hidden = false;
      dateLabel.textContent = periodDays[0] + ' 至 ' + periodDays.at(-1);
      onPeriodChange?.(periodDays[0],periodDays.at(-1));
      const report = summarize(rows, periodDays);
      totals.replaceChildren();
      for (const [caption, value] of [['训练天数', report.trainingDays], ['实做工作组', report.sets], ['合计次数', report.reps],...(report.cardioSeconds?[['有氧分钟',Math.round(report.cardioSeconds/60)]]:[]),...(report.holdSeconds?[['保持秒数',report.holdSeconds]]:[])]) {
        const card = node('div', undefined, 'fitness-stats-panel');
        card.append(node('span', caption), node('strong', String(value)));
        totals.append(card);
      }
      charts.replaceChildren(
        chart('每日完成组数', '组', report.daily.map(day => day.rows.filter(r=>r.recordKind!=='cardio').length)),
        chart('每日实际次数', '次', report.daily.map(day => day.reps)),
      );
      const preferred = seriesInput.value;
      availableSeries = report.series;
      seriesInput.replaceChildren();
      for (const [key, value] of availableSeries) {
        const option = node('option', value.label);
        option.value = key;
        seriesInput.append(option);
      }
      if (availableSeries.has(preferred)) seriesInput.value = preferred;
      seriesInput.hidden = !availableSeries.size;
      renderLoad();

      exerciseList.replaceChildren();
      for (const exercise of report.exercises.sort((a, b) => b.sets - a.sets || a.name.localeCompare(b.name, 'zh-CN'))) {
        const row = node('tr');
        for (const value of [exercise.name, exercise.sets+(exercise.timedKind==='cardio'?' 段':''),['seconds','cardio'].includes(exercise.timedKind)?exercise.seconds+' 秒':exercise.reps]) row.append(node('td', value));
        exerciseList.append(row);
      }
      byExercise.hidden = !report.exercises.length;
      for (const element of list.querySelectorAll('details')) {
        if (element.open) openedDays.add(element.dataset.day);
        else openedDays.delete(element.dataset.day);
      }
      list.replaceChildren();
      for (const day of [...report.daily].reverse()) {
        if (!day.rows.length) continue;
        const group = node('details', undefined, 'fitness-stats-records');
        group.dataset.day = day.day;
        group.open = openedDays.has(day.day);
        group.append(node('summary', day.day + '　' + day.rows.filter(r=>r.recordKind!=='cardio').length + ' 组 · ' + day.reps + ' 次'+(day.rows.some(r=>r.recordKind==='cardio')?' · 有氧':'')));
        const entries = node('ol');
        for (const row of day.rows) {
          const item = node('li');
          const weight = Number.isFinite(row.load) ? ' · ' + row.load + ' ' + row.massUnit : '';
          item.append(node('strong', row.name + (row.recordKind==='seconds'||row.recordKind==='cardio' ? ' · '+row.seconds+' 秒' : weight+' × '+row.reps+' 次')));
          const context = [methods[row.method], row.loadBasis, row.rig, row.seconds == null ? '未计时' : row.seconds + ' 秒'];
          if (row.planVersion) context.push('开练课表第 ' + row.planVersion + ' 版');
          item.append(node('p', context.filter(Boolean).join(' · '), 'fitness-stats-dates'));
          entries.append(item);
        }
        group.append(entries);
        list.append(group);
      }
      if (!report.sets) list.append(node('p', emptyMessage, 'fitness-stats-dates'));
    }

    month.onchange = weekDate.onchange = () => { userChangedDate = true; render(); };
    seriesInput.onchange = renderLoad;
    render();
    return {
      setRows(nextRows, { showLatest = false } = {}) {
        const firstDisplay = !rows.length && !userChangedDate;
        rows = nextRows;
        if (showLatest && firstDisplay && rows.length) {
          const newest = rows.reduce((latest, row) => !row.skipped && row.day > latest ? row.day : latest, '');
          if (newest) {
            weekDate.value = newest;
            month.value = newest.slice(0, 7);
          }
        }
        render();
      },
      selectDay(day) {
        weekDate.value = day;
        month.value = day.slice(0, 7);
        render();
      },
      selectWeek(day) {
        period = 'week';
        this.selectDay(day);
      },
      dateForEntry() {
        return period === 'week' ? weekDate.value || today :
          month.value && month.value !== today.slice(0, 7) ? month.value + '-01' : today;
      },
    };
  }

  window.FitnessDesktopStats = { mount };
})();
