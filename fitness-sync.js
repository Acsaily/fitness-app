(function () {
  'use strict';
  const device = window.WorkoutSync;
  const phone = window.WorkoutDevice;
  const offersPairing = phone?.offersFitnessPairing?.() === true;
  if (!device && !offersPairing) return;

  const calls = new Map();
  let scheduleSync = () => {};

  function request(action, day = '', data) {
    const key = crypto.randomUUID();
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        calls.delete(key);
        reject(Error('等待电脑响应超时。'));
      }, 12000);
      calls.set(key, (status, raw) => {
        clearTimeout(timer);
        if (status === 0) { reject(Error('电脑暂不可达，稍后重试。')); return; }
        try {
          const result = JSON.parse(raw);
          if (status >= 200 && status < 300) resolve(result);
          else reject(Error(result.message || '同步暂未完成。'));
        } catch { reject(Error('电脑返回了无法读取的响应。')); }
      });
      device.request(key, action, day, data === undefined ? '' : JSON.stringify(data));
    });
  }

  function mount(root, { data, write, started, refresh }) {
    const daily = offersPairing || device?.isDaily?.() === true;
    const section = document.createElement('section');
    section.className = 'panel';
    section.id = 'fitness-sync-panel';
    const title = Object.assign(document.createElement('h2'), { textContent: daily ? '知我同步' : '知我同步试验' });
    const status = Object.assign(document.createElement('p'), { textContent: '等待连接电脑。', id: 'fitnessSyncStatus' });
    status.setAttribute('role', 'status');
    section.append(title, status);
    root.insertBefore(section, root.children[1] ?? null);
    if (offersPairing) {
      const pair = Object.assign(document.createElement('button'), { textContent: device ? '更新电脑连接' : '连接知我' });
      pair.onclick = () => phone.pairFitness();
      section.append(pair);
    }
    if (!device) {
      status.textContent = '手机照常记录。连接电脑后，在家中 Wi-Fi 打开 App 就会同步。';
      return;
    }
    let checkpoint;
    try {
      checkpoint = JSON.parse(device.loadState() || '{"revision":0,"sent":{},"removed":{},"pending":null}');
      if (!Number.isSafeInteger(checkpoint.revision) || checkpoint.revision < 0 || !checkpoint.sent || !checkpoint.removed) throw Error();
    } catch {
      status.textContent = '同步进度无法读取，手机训练记录可照常使用。';
      return;
    }
    const button = Object.assign(document.createElement('button'), { textContent: '现在检查同步' });
    const plans = document.createElement('div');
    plans.id = 'fitnessSyncPlans';
    section.append(button, plans);
    let busy = false;
    let queued = false;
    let planStatus = '';

    function save(next) {
      if (!device.saveState(JSON.stringify(next))) throw Error('手机暂时无法保存同步进度。');
      checkpoint = next;
    }

    function pendingBatch() {
      const state = data();
      const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
      const removed = [...new Set(state.fitnessRemovedSets || [])].filter(id => !checkpoint.removed[id]).slice(0, 64);
      const willRemove = new Set(state.fitnessRemovedSets || []);
      const rows = Object.entries(state.sessions).flatMap(([day, session]) =>
        session.logs.map((set, index) => ({ day, number: index + 1, timeZone, planVersion: session.fitnessPlanVersion ?? null, set })));
      const sets = rows.filter(row => row.set.id && !willRemove.has(row.set.id) && checkpoint.sent[row.set.id] !== JSON.stringify(row))
        .slice(0, 64 - removed.length).map(row => structuredClone(row));
      if (!sets.length && !removed.length) return null;
      return { format: 'fitness-sync', version: 1, batchId: crypto.randomUUID(), baseRevision: checkpoint.revision, sets, removed };
    }

    async function pushPending() {
      if (!checkpoint.pending) {
        const next = pendingBatch();
        if (!next) return;
        save({ ...checkpoint, pending: next });
      }
      const batch = checkpoint.pending;
      const result = await request('push', '', batch);
      if (result.revision !== batch.baseRevision + 1) throw Error('电脑回执版本无效，手机记录已保留。');
      const sent = { ...checkpoint.sent };
      const removed = { ...checkpoint.removed };
      for (const row of batch.sets) sent[row.set.id] = JSON.stringify(row);
      for (const id of batch.removed) { delete sent[id]; removed[id] = true; }
      save({ revision: result.revision, sent, removed, pending: null });
      if (pendingBatch()) queued = true;
    }

    function accept(entry) {
      const state = data();
      const lesson = state.sessions[entry.day];
      if (started(lesson)) {
        planStatus = '这一天已经开练。原课表已保留。';
        status.textContent = planStatus;
        return;
      }
      const oldPlan = state.plans[entry.day];
      const oldVersion = state.fitnessPlanVersions?.[entry.day];
      const oldLesson = lesson ? { plan: lesson.plan, version: lesson.fitnessPlanVersion } : null;
      const oldRest = state.restDays?.[entry.day];
      state.plans[entry.day] = structuredClone(entry.plan);
      (state.fitnessPlanVersions ??= {})[entry.day] = entry.version;
      if (state.restDays) delete state.restDays[entry.day];
      if (lesson) {
        lesson.plan = structuredClone(entry.plan);
        lesson.fitnessPlanVersion = entry.version;
      }
      if (!write()) {
        if (oldPlan) state.plans[entry.day] = oldPlan; else delete state.plans[entry.day];
        if (oldVersion) state.fitnessPlanVersions[entry.day] = oldVersion; else delete state.fitnessPlanVersions[entry.day];
        if (oldRest) state.restDays[entry.day] = oldRest;
        if (lesson) { lesson.plan = oldLesson.plan; lesson.fitnessPlanVersion = oldLesson.version; }
        return;
      }
      planStatus = `${entry.day} 第 ${entry.version} 版课表已保存。`;
      status.textContent = planStatus;
      refresh();
      scheduleSync();
    }

    async function showPlans(items) {
      const state = data();
      plans.replaceChildren(Object.assign(document.createElement('h3'), { textContent: '电脑课表' }));
      if (!items.length) {
        plans.append(Object.assign(document.createElement('p'), { textContent: '暂无已发布课表。' }));
        return;
      }
      for (const entry of items) {
        const saved = state.fitnessPlanVersions?.[entry.day];
        const row = document.createElement('div');
        row.className = 'log';
        row.append(Object.assign(document.createElement('strong'), {
          textContent: `${entry.day} · ${entry.plan.name} · 第 ${entry.version} 版`,
        }));
        if (saved === entry.version) {
          if (!entry.receivedAtMs) await request('receipt', entry.day, { version: entry.version });
          row.append(Object.assign(document.createElement('p'), { textContent: '已保存到手机课表，电脑已收到回执。' }));
        } else if (started(state.sessions[entry.day])) {
          row.append(Object.assign(document.createElement('p'), { textContent: '当天已开练，保留原课表。' }));
        } else {
          const apply = Object.assign(document.createElement('button'), { textContent: '收下并应用课表' });
          apply.onclick = () => accept(entry);
          row.append(apply);
        }
        plans.append(row);
      }
    }

    let archiveAck = '';
    async function pushArchive() {
      if (checkpoint.pending || pendingBatch()) return;
      const current = JSON.stringify(data());
      if (current === archiveAck) return;
      const archive = {format:'fitness-mobile',version:1,exportedAt:new Date().toISOString(),data:JSON.parse(current)};
      try {
        await request('archive','',{revision:checkpoint.revision,archive});
        archiveAck=current;
        return ' · 完整存档已备份';
      } catch (error) {
        return ' · 完整存档待备份';
      }
    }
    async function sync() {
      if (document.hidden) return;
      if (busy) { queued = true; return; }
      busy = true;
      try {
        await pushPending();
        const { items } = await request('plans');
        await showPlans(items);
        const archiveStatus=await pushArchive();
        status.textContent = `已连接电脑 · 训练回执第 ${checkpoint.revision} 版${planStatus ? ' · ' + planStatus : ''}${archiveStatus||''}`;
      } catch (error) {
        status.textContent = '手机记录已保存。' + error.message;
      } finally {
        busy = false;
        if (queued) { queued = false; setTimeout(sync, 400); }
      }
    }
    scheduleSync = () => setTimeout(sync, 100);
    button.onclick = sync;
    document.addEventListener('visibilitychange', sync);
    window.addEventListener('online', sync);
    setInterval(sync, daily ? 30000 : 6000);
    scheduleSync();
  }

  function correction(set, write, refresh) {
    const area = document.createElement('div');
    const label = Object.assign(document.createElement('label'), { textContent: '更正次数' });
    const field = Object.assign(document.createElement('input'), {
      type: 'number', min: '1', max: '150', step: '1', required: true, value: String(set.reps),
    });
    label.append(field);
    const confirm = Object.assign(document.createElement('button'), { textContent: '保存更正' });
    confirm.onclick = () => {
      if (!field.reportValidity()) return;
      const before = set.reps;
      set.reps = Number(field.value);
      if (write()) refresh();
      else set.reps = before;
    };
    area.append(label, confirm);
    return area;
  }

  window.FitnessTrialSync = {
    mount, correction, onLocalSave: () => scheduleSync(),
    receive(key, status, raw) {
      const fn = calls.get(key);
      calls.delete(key);
      if (fn) fn(status, raw);
    },
  };
})();
