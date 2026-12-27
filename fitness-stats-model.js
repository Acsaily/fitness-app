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

  function dayDifference(from, to) {
    return (Date.parse(to + 'T00:00:00Z') - Date.parse(from + 'T00:00:00Z')) / dayMs;
  }

  function restIntervals(trainingDays, today = trainingDays.at(-1)) {
    const intervals = [];
    const start = today && shiftDay(today, -29);
    let total = 0, count = 0;
    for (const [index, to] of trainingDays.entries()) {
      if (to > today) break;
      const from = trainingDays[index - 1];
      if (!from || from === to) continue;
      const restDays = dayDifference(from, to) - 1;
      intervals.push({ from, to, restDays });
      if (from >= start) {
        total += restDays;
        count++;
      }
    }
    return { intervals, average30: count ? total / count : null };
  }

  function daysSinceLastTraining(trainingDays, today) {
    const last = trainingDays.findLast(day => day <= today);
    return last ? Math.max(0, dayDifference(last, today) - 1) : null;
  }

  function periodTrainingCounts(allRows, today, refDate = today) {
    const days = new Set();
    for (const entry of allRows) {
      const row = entry.r ?? entry;
      const day = entry.d ?? row.day;
      if (day <= today && !row.skip && !row.skipped && !row.warmup && (row.reps > 0 || row.seconds > 0)) days.add(day);
    }
    const count = period => daysInPeriod(period, refDate).filter(day => days.has(day)).length;
    return { weekDays: count('week'), monthDays: count('month') };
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

  window.FitnessStatsModel = { methods, daysInPeriod, shiftDay, restIntervals, daysSinceLastTraining, periodTrainingCounts, summarize };
})();
