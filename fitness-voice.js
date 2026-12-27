(function (root) {
  'use strict';

  function targetSeconds(value) {
    const seconds = Math.floor(Number(value));
    return value === '' || value == null || !Number.isFinite(seconds) ? 60 : Math.max(1, Math.min(60, seconds));
  }

  function timeline(play) {
    let origin = null, latest = -Infinity, restUntil = null;

    function timer(start, now, target) {
      if (start !== origin) {
        origin = start;
        latest = -Infinity;
      }
      if (start == null) return false;
      const second = Math.floor((now - start) / 1000);
      const limit = targetSeconds(target);
      if (second <= latest || latest >= limit) return latest >= limit;
      latest = second;
      if (second > limit) play('finish');
      else if (second === limit) play(`up_${limit}`, 'finish');
      else if (second > 0) play(`up_${second}`);
      else if (second === 0) play('start');
      else if (second >= -15) play(`prep_${-second}`);
      return second >= limit;
    }

    function rest(until, now) {
      if (until != null && until === restUntil && now >= until) play('finish');
      restUntil = until > now ? until : null;
    }

    return { timer, rest };
  }

  function create({ mode, onModeChange = () => {} } = {}) {
    const playing = new Set();
    let context, resumed, generation = 0;

    function stop() {
      generation++;
      for (const source of playing) source.stop();
      playing.clear();
    }

    function select(value) {
      mode = value === 'mute' ? 'mute' : 'beep';
      onModeChange(mode);
    }

    function unlock() {
      try {
        context ??= new root.AudioContext();
        if (context.state !== 'running') resumed = context.resume().catch(() => {});
      } catch {}
    }

    function startSource(source, when) {
      playing.add(source);
      source.onended = () => playing.delete(source);
      source.start(when);
    }

    function beep(name) {
      const tone = context.createOscillator(), gain = context.createGain();
      const now = context.currentTime, length = name === 'finish' ? .45 : name === 'start' ? .24 : .11;
      tone.frequency.value = name === 'finish' ? 1040 : name === 'start' ? 820 : 620;
      tone.connect(gain);
      gain.connect(context.destination);
      gain.gain.value = .12;
      gain.gain.exponentialRampToValueAtTime(.001, now + length);
      startSource(tone, now);
      tone.stop(now + length);
    }

    async function play(...names) {
      stop();
      if (mode === 'mute' || !context) return;
      const playbackGeneration = generation, requested = Date.now();
      if (context.state !== 'running') await resumed;
      if (playbackGeneration !== generation || context.state !== 'running' || Date.now() - requested >= 1000) return;
      beep(names.at(-1));
    }

    select(mode);
    return {
      unlock, stop, play,
      change(value) { stop(); unlock(); select(value); },
      preview() { unlock(); return play('start'); }
    };
  }

  root.FitnessVoice = { targetSeconds, timeline, create };
})(globalThis);
