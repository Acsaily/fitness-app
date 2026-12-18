(function (root) {
  'use strict';

  function elapsed(session, now) {
    if (session.start === null) return session.seconds;
    return now < session.start ? null : Math.floor((now - session.start) / 1000);
  }

  function remainingRest(session, now) {
    return session.rest ? Math.max(0, Math.ceil((session.rest.until - now) / 1000)) : 0;
  }

  function startTimer(session, delay, now) {
    if (delay) session.beforeCountdown = session.seconds;
    session.start = now + delay * 1000;
    session.seconds = null;
  }

  function stopTimer(session, now) {
    session.seconds = now < session.start ? session.beforeCountdown ?? null : elapsed(session, now);
    delete session.beforeCountdown;
    session.start = null;
    if (!session.logs.some(row => !row.skip)) delete session.locked;
  }

  function captureRest(session, at, reason) {
    const rest = session.rest;
    if (!rest) return;
    const row = session.logs.at(-1);
    if (row && !row.skip) {
      row.restAfter = {
        ...row.restAfter,
        kind: rest.kind,
        sec: rest.sec,
        baseSec: rest.baseSec,
        source: rest.source,
        nextName: rest.nextName,
        nextMethod: rest.nextMethod,
        adjustedSec: Math.round((rest.until - rest.started) / 1000),
        actualSec: Math.max(0, Math.round((at - rest.started) / 1000)),
        endedAt: new Date(at).toISOString(),
        endedBy: reason,
      };
    }
    delete session.rest;
  }

  function extendRest(session, delta, now) {
    const rest = session.rest;
    if (!rest) return false;
    const until = Math.max(now, rest.until + delta * 1000);
    rest.extra = Math.round((until - rest.started) / 1000) - rest.sec;
    rest.until = until;
    return true;
  }

  function recordSet(session, item, entry) {
    const { restAfter, id, recordedAt, unit, load, kind, side, cardio, reps, seconds, skip } = entry;
    const row = {
      restAfter, id, slotId: item.slotId, recordedAt,
      name: item.name, method: item.method, round: item.round, unit,
      ...(skip ? { kg: null } : load),
      recordKind: kind,
      ...(item.warmup ? { warmup: true } : {}),
      ...(side ? { side } : {}),
      ...cardio,
      reps: skip || kind !== 'reps' ? null : reps,
      seconds: skip ? null : seconds,
      skip,
    };
    if (!skip) session.locked = true;
    session.logs.push(row);
    if (session.setDrafts) delete session.setDrafts[item.slotId];
    return row;
  }

  function clearTimer(session) {
    delete session.beforeCountdown;
    session.start = null;
    session.seconds = null;
  }

  function undo(session) {
    if (!session.logs.length) return null;
    const removed = session.logs.pop();
    if (!session.logs.some(row => !row.skip)) delete session.locked;
    delete session.setFeedback;
    delete session.rest;
    clearTimer(session);
    return removed;
  }

  root.FitnessSession = { elapsed, remainingRest, startTimer, stopTimer, captureRest, extendRest, recordSet, clearTimer, undo };
})(globalThis);
