/*
 * 画面の操作
 */
(function () {
  'use strict';
  const $ = (s) => document.querySelector(s);
  const T = BGM.theory;
  const STORE_KEY = 'bgm-maker.settings.v1';
  const PART_COLORS = { melody: '#ff8a5c', chords: '#5aa2ff', pad: '#b18cff', bass: '#3fcf8e', drums: '#9aa4b8', accent: '#ffd166' };

  // ================================================================ 状態
  const clone = (o) => JSON.parse(JSON.stringify(o));
  function partsFrom(src) {
    const p = {};
    for (const k in src) p[k] = { on: src[k].on !== false, inst: src[k].inst, vol: 1 };
    if (!p.accent) p.accent = { on: false, inst: 'auto', vol: 1 };
    p.accent.freq = 1; // アクセント音の回数（0=ときどき 1=ふつう 2=よく）
    return p;
  }
  function presetOf(kind, id) {
    return kind === 'bgm' ? BGM.MOODS_BY_ID[id] : BGM.JINGLES_BY_ID[id];
  }
  function defaultBpm(kind, id) {
    const p = presetOf(kind, id);
    return kind === 'bgm' ? p.tempo : p.bpm;
  }

  const state = {
    kind: 'bgm',
    mood: 'bright',
    jingle: 'fanfare',
    bpm: 128,
    lengthSec: 60,
    endMode: 'loop',
    fadeSec: 6,
    intro: true,
    key: 'auto',
    sampleRate: 44100,
    instSet: 'auto',
    parts: partsFrom(BGM.MOODS_BY_ID.bright.parts),
    format: 'wav',
    kbps: 192,
    bits: 16,
    seed: null,
    melodySeed: 0,
    jingleFit: false,
    jingleSec: 5,
  };
  const SAVED_KEYS = ['kind', 'mood', 'jingle', 'bpm', 'lengthSec', 'endMode', 'fadeSec', 'intro', 'key', 'sampleRate', 'instSet', 'parts', 'format', 'kbps', 'bits', 'jingleFit', 'jingleSec'];

  function loadState() {
    try {
      const s = JSON.parse(localStorage.getItem(STORE_KEY) || 'null');
      if (!s) return;
      for (const k of SAVED_KEYS) if (s[k] !== undefined) state[k] = s[k];
      if (!BGM.MOODS_BY_ID[state.mood]) state.mood = 'bright';
      if (!BGM.JINGLES_BY_ID[state.jingle]) state.jingle = 'fanfare';
      if (!['wav', 'mp3', 'mid'].includes(state.format)) state.format = 'wav';
      const def = partsFrom(presetOf(state.kind, state.kind === 'bgm' ? state.mood : state.jingle).parts);
      for (const p of BGM.PARTS) {
        const cur = state.parts && state.parts[p.id];
        const ok = cur && (p.id === 'drums' ? BGM.KITS[cur.inst] : p.id === 'accent' ? cur.inst === 'auto' || BGM.ACCENTS[cur.inst] : BGM.INSTRUMENTS[cur.inst]);
        if (!ok) { state.parts = state.parts || {}; state.parts[p.id] = def[p.id]; }
      }
    } catch (e) { /* 保存データが壊れていても初期設定で動く */ }
  }
  function saveState() {
    try {
      const o = {};
      for (const k of SAVED_KEYS) o[k] = state[k];
      localStorage.setItem(STORE_KEY, JSON.stringify(o));
    } catch (e) { /* 保存できない環境でも動作には影響しない */ }
  }

  // ================================================================ 画面の組み立て
  function buildKeySelect() {
    const sel = $('#key');
    sel.innerHTML = '';
    sel.add(new Option('おまかせ', 'auto'));
    T.NOTE_NAMES.forEach((n, i) => sel.add(new Option(`${n}（${T.NOTE_NAMES_JA[i]}）`, String(i))));
  }
  function buildInstSetSelect() {
    const sel = $('#inst-set');
    sel.innerHTML = '';
    for (const s of BGM.INST_SETS) sel.add(new Option(s.name, s.id));
    sel.add(new Option('カスタム', 'custom'));
  }

  function renderKind() {
    document.querySelectorAll('.seg-btn').forEach((b) => {
      const on = b.dataset.kind === state.kind;
      b.classList.toggle('active', on);
      b.setAttribute('aria-checked', String(on));
    });
    $('#mood-heading').textContent = state.kind === 'bgm' ? '雰囲気をえらぶ' : 'ジングルの種類をえらぶ';
    document.querySelectorAll('.bgm-only').forEach((el) => el.classList.toggle('hidden', state.kind !== 'bgm'));
    document.querySelectorAll('.jingle-only').forEach((el) => el.classList.toggle('hidden', state.kind !== 'jingle'));
  }

  function renderMoods() {
    const box = $('#mood-cards');
    box.innerHTML = '';
    const list = state.kind === 'bgm' ? BGM.MOODS : BGM.JINGLES;
    const cur = state.kind === 'bgm' ? state.mood : state.jingle;
    for (const m of list) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'mood' + (m.id === cur ? ' active' : '');
      b.setAttribute('role', 'radio');
      b.setAttribute('aria-checked', String(m.id === cur));
      b.innerHTML = '<span class="emoji"></span><span class="name"></span><span class="desc"></span>';
      b.querySelector('.emoji').textContent = m.emoji;
      b.querySelector('.name').textContent = m.name;
      b.querySelector('.desc').textContent = m.desc;
      b.addEventListener('click', () => selectPreset(m.id));
      box.appendChild(b);
    }
  }

  function renderParts() {
    const box = $('#parts');
    box.innerHTML = '';
    for (const P of BGM.PARTS) {
      const st = state.parts[P.id];
      const row = document.createElement('div');
      row.className = 'part' + (st.on ? '' : ' off');

      const tog = document.createElement('label');
      tog.className = 'toggle';
      const cb = document.createElement('input');
      cb.type = 'checkbox';
      cb.checked = st.on;
      cb.setAttribute('aria-label', P.name + 'を鳴らす');
      const icon = document.createElement('span');
      icon.className = 'icon';
      icon.textContent = P.icon;
      const nm = document.createElement('span');
      nm.className = 'pname';
      nm.textContent = P.name;
      const sm = document.createElement('small');
      sm.textContent = P.desc;
      nm.appendChild(sm);
      tog.append(cb, icon, nm);

      const sel = document.createElement('select');
      sel.setAttribute('aria-label', P.name + 'の楽器');
      if (P.id === 'drums') {
        for (const id in BGM.KITS) sel.add(new Option(BGM.KITS[id].name, id));
      } else if (P.id === 'accent') {
        sel.setAttribute('aria-label', 'アクセント音の種類');
        sel.add(new Option('おまかせ', 'auto'));
        for (const id in BGM.ACCENTS) sel.add(new Option(BGM.ACCENTS[id].name, id));
      } else {
        for (const id in BGM.INSTRUMENTS) {
          const inst = BGM.INSTRUMENTS[id];
          if (inst.roles.indexOf(P.id) >= 0) sel.add(new Option(inst.name, id));
        }
      }
      sel.value = st.inst;

      const vw = document.createElement('label');
      vw.className = 'vol-wrap';
      const vt = document.createElement('span');
      vt.textContent = '音量 ' + Math.round(st.vol * 100) + '%';
      const vol = document.createElement('input');
      vol.type = 'range';
      vol.className = 'vol';
      vol.min = '0';
      vol.max = '150';
      vol.step = '5';
      vol.value = String(Math.round(st.vol * 100));
      vol.setAttribute('aria-label', P.name + 'の音量');
      vw.append(vt, vol);

      cb.addEventListener('change', () => {
        st.on = cb.checked;
        row.classList.toggle('off', !st.on);
        changed({ rerender: true });
      });
      sel.addEventListener('change', () => {
        st.inst = sel.value;
        if (P.id !== 'accent') {
          state.instSet = 'custom';
          $('#inst-set').value = 'custom';
        }
        // 伴奏の楽器の種類（ギター・ピアノなど）によって弾き方が変わるので作曲からやり直す
        changed({ rerender: true });
      });
      vol.addEventListener('input', () => {
        st.vol = +vol.value / 100;
        vt.textContent = '音量 ' + vol.value + '%';
      });
      vol.addEventListener('change', () => changed({ rerender: true }));

      let mid = sel;
      if (P.id === 'accent') {
        // 鳴る回数（BGMのみ。ジングルでは決めの音に1回だけ鳴る）
        const fsel = document.createElement('select');
        fsel.setAttribute('aria-label', 'アクセント音の回数');
        [['0', 'ときどき'], ['1', 'ふつう'], ['2', 'よく鳴る']].forEach(([v, t]) => fsel.add(new Option(t, v)));
        fsel.value = String(st.freq === undefined ? 1 : st.freq);
        fsel.hidden = state.kind !== 'bgm';
        fsel.addEventListener('change', () => {
          st.freq = +fsel.value;
          changed({ rerender: true });
        });
        mid = document.createElement('div');
        mid.className = 'sel-pair';
        mid.append(sel, fsel);
      }
      row.append(tog, mid, vw);
      box.appendChild(row);
    }
  }

  function syncControls() {
    renderKind();
    $('#tempo').value = String(state.bpm);
    $('#tempo-out').textContent = state.bpm + ' BPM';
    $('#length').value = String(state.lengthSec);
    $('#length-out').textContent = fmtTime(state.lengthSec);
    document.querySelectorAll('input[name="end"]').forEach((r) => (r.checked = r.value === state.endMode));
    $('#fade').value = String(state.fadeSec);
    $('#fade-out').textContent = state.fadeSec + '秒';
    $('#fade-field').classList.toggle('hidden', state.kind !== 'bgm' || state.endMode !== 'fade');
    $('#jlen-on').checked = state.jingleFit;
    $('#jlen').value = String(state.jingleSec);
    $('#jlen').disabled = !state.jingleFit;
    $('#jlen-out').textContent = state.jingleFit ? state.jingleSec.toFixed(1) + '秒' : 'おまかせ';
    const loop = state.endMode === 'loop';
    $('#intro').checked = state.intro && !loop;
    $('#intro').disabled = loop;
    $('#intro').parentElement.classList.toggle('disabled', loop);
    $('#intro-hint').classList.toggle('hidden', !loop);
    $('#key').value = String(state.key);
    $('#sr').value = String(state.sampleRate);
    $('#inst-set').value = state.instSet;
    document.querySelectorAll('input[name="fmt"]').forEach((r) => (r.checked = r.value === state.format));
    $('#kbps').value = String(state.kbps);
    $('#bits').value = String(state.bits);
    $('#mp3-q').classList.toggle('hidden', state.format !== 'mp3');
    $('#wav-q').classList.toggle('hidden', state.format !== 'wav');
    $('#midi-note').hidden = state.format !== 'mid';
    updateExportUI();
  }

  function selectPreset(id) {
    if (state.kind === 'bgm') state.mood = id;
    else state.jingle = id;
    state.bpm = defaultBpm(state.kind, id);
    const freq = state.parts.accent ? state.parts.accent.freq : 1;
    state.parts = partsFrom(presetOf(state.kind, id).parts);
    state.parts.accent.freq = freq;
    state.instSet = 'auto';
    renderMoods();
    renderParts();
    syncControls();
    changed({ rerender: true });
  }

  function applyInstSet(id) {
    state.instSet = id;
    if (id === 'auto') {
      const def = partsFrom(presetOf(state.kind, state.kind === 'bgm' ? state.mood : state.jingle).parts);
      for (const k in def) {
        state.parts[k].inst = def[k].inst;
        state.parts[k].on = def[k].on;
      }
    } else if (id !== 'custom') {
      const set = BGM.INST_SETS.find((s) => s.id === id);
      if (set && set.parts) for (const k in set.parts) state.parts[k].inst = set.parts[k];
    }
    renderParts();
    changed({ rerender: true });
  }

  // ================================================================ 作曲・レンダリング
  let result = null; // 最新のレンダリング結果
  let busy = false;
  let pending = null;
  let rerenderTimer = null;
  const history = [];

  function composeSettings() {
    return {
      kind: state.kind,
      mood: state.mood,
      jingle: state.jingle,
      bpm: state.bpm,
      lengthSec: state.lengthSec,
      endMode: state.kind === 'bgm' ? state.endMode : 'ending',
      fadeSec: state.fadeSec,
      intro: state.intro,
      key: state.key,
      seed: state.seed,
      melodySeed: state.melodySeed,
      parts: clone(state.parts),
      jingleSec: state.jingleFit ? state.jingleSec : 0,
    };
  }

  function changed(opts) {
    saveState();
    updateExportUI();
    if (opts && opts.rerender && result) {
      clearTimeout(rerenderTimer);
      rerenderTimer = setTimeout(() => requestRender({ keepPlaying: true }), 250);
    }
  }

  function requestRender(opts) {
    if (busy) {
      pending = Object.assign(pending || {}, opts);
      return;
    }
    doRender(opts);
  }

  async function doRender(opts) {
    if (!window.OfflineAudioContext) {
      setStatus('このブラウザは音声の作成に対応していません。Chrome・Edge・Firefox・Safari の最新版でお試しください。', true);
      return;
    }
    busy = true;
    const wasPlaying = player.playing;
    const pos = player.position();
    setButtons(false);
    showProgress(0);
    setStatus(opts.message || '作曲しています…');
    const t0 = performance.now();
    try {
      const S = composeSettings();
      const song = S.kind === 'bgm' ? BGM.composeBGM(S) : BGM.composeJingle(S);
      const res = await BGM.renderSong(song, S.parts, {
        sampleRate: state.sampleRate,
        onProgress: (p) => showProgress(p),
      });
      res.parts = S.parts; // MIDI書き出し用（鳴らしたパートと楽器）
      result = res;
      player.setResult(res);
      $('#player').hidden = false;
      $('#loop-play').checked = !!res.loop;
      drawRoll();
      renderInfo();
      $('#export-status').textContent = '';
      updateExportUI();
      const sec = ((performance.now() - t0) / 1000).toFixed(1);
      setStatus(`できました！（${sec}秒で作成）`);
      if (opts.autoplay) player.play(0);
      else if (opts.keepPlaying && wasPlaying) player.play(Math.min(pos, res.duration - 0.05));
    } catch (e) {
      console.error(e);
      setStatus('うまく作成できませんでした：' + (e && e.message ? e.message : e), true);
    } finally {
      busy = false;
      showProgress(null);
      setButtons(true);
      if (pending) {
        const p = pending;
        pending = null;
        doRender(p);
      }
    }
  }

  function newSeed() { return 1 + Math.floor(Math.random() * 99999); }
  function seedCode() { return state.seed + (state.melodySeed ? '-' + state.melodySeed : ''); }
  function pushHistory() {
    if (state.seed !== null) {
      history.push({ seed: state.seed, melodySeed: state.melodySeed });
      if (history.length > 30) history.shift();
    }
  }

  function setButtons(enabled) {
    $('#btn-compose').disabled = !enabled;
    $('#btn-melody').disabled = !enabled || !result;
    $('#btn-undo').disabled = !enabled || !history.length;
    $('#btn-seed').disabled = !enabled;
    $('#btn-export').disabled = !enabled || !result;
  }
  function setStatus(msg, isError) {
    const el = $('#status');
    el.textContent = msg;
    el.classList.toggle('error', !!isError);
  }
  function showProgress(p) {
    const box = $('#progress');
    if (p === null) { box.hidden = true; return; }
    box.hidden = false;
    $('#progress-bar').style.width = Math.round(p * 100) + '%';
  }

  // ================================================================ 再生
  const player = {
    ctx: null,
    buffer: null,
    src: null,
    startAt: 0,
    offset: 0,
    playing: false,
    loop: false,
    ensureCtx() {
      if (!this.ctx) this.ctx = new (window.AudioContext || window.webkitAudioContext)();
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return this.ctx;
    },
    setResult(res) {
      const ctx = this.ensureCtx();
      const b = ctx.createBuffer(2, res.length, res.sampleRate);
      b.copyToChannel(res.channels[0], 0);
      b.copyToChannel(res.channels[1], 1);
      const was = this.playing;
      this.stop(true);
      this.buffer = b;
      this.offset = 0;
      if (!was) updatePlayButton();
    },
    play(offset) {
      if (!this.buffer) return;
      const ctx = this.ensureCtx();
      this.stop(true);
      const src = ctx.createBufferSource();
      src.buffer = this.buffer;
      src.loop = $('#loop-play').checked;
      src.connect(ctx.destination);
      const off = Math.max(0, Math.min(offset || 0, this.buffer.duration - 0.01));
      src.start(0, off);
      this.src = src;
      this.startAt = ctx.currentTime - off;
      this.playing = true;
      src.onended = () => {
        if (this.src === src) {
          this.playing = false;
          this.offset = 0;
          updatePlayButton();
        }
      };
      updatePlayButton();
      tick();
    },
    stop(silent) {
      if (this.src) {
        this.offset = this.position();
        const s = this.src;
        this.src = null;
        try { s.stop(); } catch (e) { /* すでに止まっている */ }
      }
      this.playing = false;
      if (!silent) updatePlayButton();
    },
    position() {
      if (!this.buffer) return 0;
      if (!this.playing || !this.ctx) return this.offset || 0;
      const el = this.ctx.currentTime - this.startAt;
      const d = this.buffer.duration;
      return this.src && this.src.loop ? el % d : Math.min(el, d);
    },
  };

  function updatePlayButton() {
    $('#btn-play').textContent = player.playing ? '⏸ 一時停止' : '▶ 再生';
    drawHead();
  }

  let raf = 0;
  function tick() {
    cancelAnimationFrame(raf);
    const loop = () => {
      drawHead();
      if (player.playing) raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
  }

  // ================================================================ ピアノロール表示
  function drawRoll() {
    if (!result) return;
    const cv = $('#roll'), head = $('#roll-head');
    const dpr = window.devicePixelRatio || 1;
    const w = cv.clientWidth, h = cv.clientHeight;
    [cv, head].forEach((c) => { c.width = Math.round(w * dpr); c.height = Math.round(h * dpr); });
    const g = cv.getContext('2d');
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, w, h);
    const song = result.song;
    const spb = 60 / song.bpm;
    const dur = result.duration;
    const X = (beat) => ((beat * spb) / dur) * w;
    const top = 18, drumH = 16, bottom = h - drumH - 4;

    // 小節線とセクション
    g.fillStyle = 'rgba(255,255,255,0.05)';
    for (let b = 0; b * spb < dur; b += 4) g.fillRect(X(b), top, 1, bottom - top);
    g.font = '11px system-ui, sans-serif';
    g.textBaseline = 'middle';
    song.sections.forEach((s, i) => {
      const x0 = X(s.startBeat), x1 = X(s.startBeat + s.beats);
      g.fillStyle = i % 2 ? 'rgba(255,255,255,0.06)' : 'rgba(255,255,255,0.11)';
      g.fillRect(x0, 0, Math.max(1, x1 - x0 - 1), 15);
      g.fillStyle = 'rgba(255,255,255,0.78)';
      if (x1 - x0 > 18) g.fillText(s.label, x0 + 4, 8, x1 - x0 - 6);
      if (i > 0) {
        g.fillStyle = 'rgba(255,255,255,0.16)';
        g.fillRect(x0, top, 1, bottom - top);
      }
    });

    // 音符
    let lo = 127, hi = 0;
    const order = ['pad', 'chords', 'bass', 'melody'];
    for (const p of order) for (const n of song.tracks[p] || []) { lo = Math.min(lo, n.m); hi = Math.max(hi, n.m); }
    if (lo > hi) { lo = 48; hi = 84; }
    lo -= 1; hi += 1;
    const rowH = (bottom - top) / (hi - lo + 1);
    const Y = (m) => bottom - (m - lo + 1) * rowH;
    for (const p of order) {
      const on = state.parts[p] && state.parts[p].on;
      g.fillStyle = PART_COLORS[p];
      g.globalAlpha = on ? (p === 'pad' ? 0.35 : 0.9) : 0.12;
      for (const n of song.tracks[p] || []) {
        const x = X(n.t);
        g.fillRect(x, Y(n.m), Math.max(1.5, X(n.t + n.d) - x - 0.5), Math.max(1.5, rowH - 0.5));
      }
    }
    // ドラム
    g.globalAlpha = state.parts.drums && state.parts.drums.on ? 0.8 : 0.15;
    g.fillStyle = PART_COLORS.drums;
    const rows = { K: 2, L: 2, S: 1, P: 1, T: 1, M: 1 };
    for (const d of song.drums || []) {
      const r = rows[d.k] === undefined ? 0 : rows[d.k];
      g.fillRect(X(d.t), h - 4 - (r + 1) * 5, 1.5, 4);
    }
    // アクセント音（ひし形の印）
    g.globalAlpha = state.parts.accent && state.parts.accent.on ? 0.95 : 0.15;
    g.fillStyle = PART_COLORS.accent;
    for (const a of song.accents || []) {
      const x = X(a.t), y = top + 6;
      g.beginPath();
      g.moveTo(x, y - 4);
      g.lineTo(x + 4, y);
      g.lineTo(x, y + 4);
      g.lineTo(x - 4, y);
      g.closePath();
      g.fill();
    }
    g.globalAlpha = 1;

    // フェードアウト・ループの印
    if (song.fadeStartBeat) {
      const x0 = X(song.fadeStartBeat);
      const grad = g.createLinearGradient(x0, 0, w, 0);
      grad.addColorStop(0, 'rgba(28,31,51,0)');
      grad.addColorStop(1, 'rgba(28,31,51,0.85)');
      g.fillStyle = grad;
      g.fillRect(x0, top, w - x0, h - top);
    }
    if (song.loopBeats) {
      g.fillStyle = 'rgba(255,255,255,0.75)';
      g.textAlign = 'right';
      g.fillText('🔁 先頭へ', w - 4, 8);
      g.textAlign = 'left';
    }
    renderLegend();
    drawHead();
  }

  function drawHead() {
    const c = $('#roll-head');
    if (!c || !result || !c.width) return;
    const g = c.getContext('2d');
    const dpr = window.devicePixelRatio || 1;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    const w = c.clientWidth, h = c.clientHeight;
    g.clearRect(0, 0, w, h);
    const pos = player.position();
    const x = (pos / result.duration) * w;
    g.fillStyle = '#ffffff';
    g.fillRect(x - 1, 0, 2, h);
    $('#time').textContent = fmtTime(pos) + ' / ' + fmtTime(result.duration);
  }

  function renderLegend() {
    const box = $('#legend');
    box.innerHTML = '';
    for (const P of BGM.PARTS) {
      const s = document.createElement('span');
      s.style.setProperty('--c', PART_COLORS[P.id]);
      s.textContent = P.name;
      if (!state.parts[P.id].on) s.className = 'off';
      box.appendChild(s);
    }
  }

  // ================================================================ 曲の情報
  const SUFFIX_NAME = (up, s) => {
    const T2 = {
      '': up ? '' : 'm', 'o': 'dim', 'o7': 'dim7', 'ø7': 'm7♭5', '+': 'aug', '7': up ? '7' : 'm7',
      'M7': up ? 'M7' : 'mM7', '6': up ? '6' : 'm6', 'sus4': 'sus4', 'sus2': 'sus2', '7sus4': '7sus4',
      'add9': up ? 'add9' : 'madd9', '9': up ? '9' : 'm9', 'M9': 'M9', '5': '5',
    };
    return T2[s] === undefined ? '' : T2[s];
  };
  function chordName(sym, key) {
    const m = /^([b#]?)(VII|VI|V|IV|III|II|I|vii|vi|v|iv|iii|ii|i)(.*)$/.exec(sym);
    if (!m) return sym;
    const c = T.parseChord(sym);
    return T.NOTE_NAMES[(key + c.root) % 12] + SUFFIX_NAME(m[2] === m[2].toUpperCase(), m[3]);
  }
  function progName(str, key) {
    return str.split(/\s+/).map((s) => chordName(s, key)).join(' → ');
  }

  function renderInfo() {
    const song = result.song;
    const rows = [];
    rows.push(['曲番号', seedCode()]);
    rows.push(['キー', song.keyLabel]);
    rows.push(['テンポ', song.bpm + ' BPM']);
    let len = fmtTime(result.duration);
    if (song.loopBeats) len += '（ループ1周ぶん）';
    rows.push(['長さ', len]);
    if (song.kind === 'bgm') {
      rows.push(['構成', song.sections.map((s) => s.label).join(' → ')]);
      if (song.progressions) {
        rows.push(['コード進行 A', progName(song.progressions.A, song.key)]);
        rows.push(['コード進行 B', progName(song.progressions.B, song.key)]);
      }
    }
    const dl = $('#info');
    dl.innerHTML = '';
    for (const [k, v] of rows) {
      const dt = document.createElement('dt');
      dt.textContent = k;
      const dd = document.createElement('dd');
      dd.textContent = v;
      dl.append(dt, dd);
    }
    $('#seed-input').value = seedCode();
    $('#btn-seam').hidden = !song.loopBeats;
  }

  // ================================================================ 書き出し
  let fnameEdited = false;
  function defaultFileName() {
    const p = presetOf(state.kind, state.kind === 'bgm' ? state.mood : state.jingle);
    const kind = state.kind === 'bgm' ? 'BGM' : 'ジングル';
    const extra = state.kind === 'bgm' ? (state.endMode === 'loop' ? '_ループ' : '') : '';
    return `${kind}_${p.name}${extra}_${state.bpm}bpm_${state.seed === null ? 'new' : seedCode()}`;
  }
  function sanitize(name) {
    return name.replace(/[\\/:*?"<>|\u0000-\u001f]/g, '_').trim() || 'bgm';
  }
  function updateExportUI() {
    if (!fnameEdited) $('#fname').value = defaultFileName();
    const loopSong = result && result.loop;
    $('#mp3-loop-warn').hidden = !(state.format === 'mp3' && (loopSong || (state.kind === 'bgm' && state.endMode === 'loop')));
  }

  async function doExport() {
    if (!result) return;
    const st = $('#export-status');
    st.classList.remove('error');
    $('#btn-export').disabled = true;
    try {
      let blob, ext;
      if (state.format === 'mid') {
        blob = BGM.encodeMIDI(result.song, result.parts, {
          title: 'Kantan BGM Maker #' + seedCode(),
          credit: 'Kantan BGM Maker ' + $('#app-version').textContent + ' - Produced by Penguin(Penpen)',
        });
        ext = 'mid';
      } else if (state.format === 'mp3') {
        st.textContent = 'MP3に変換しています…';
        blob = await BGM.encodeMP3(result, {
          kbps: state.kbps,
          onProgress: (p) => (st.textContent = `MP3に変換しています… ${Math.round(p * 100)}%`),
        });
        ext = 'mp3';
      } else {
        st.textContent = 'WAVを作っています…';
        await new Promise((r) => setTimeout(r, 20));
        blob = BGM.encodeWAV(result, { bitDepth: state.bits, loop: result.loop });
        ext = 'wav';
      }
      const name = sanitize($('#fname').value || defaultFileName()) + '.' + ext;
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = name;
      document.body.appendChild(a);
      a.click();
      setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 4000);
      st.textContent = ext === 'mid'
        ? `「${name}」を保存しました（${BGM.midiTrackCount(result.song, result.parts)}パート）`
        : `「${name}」を保存しました（${(blob.size / 1024 / 1024).toFixed(2)} MB）`;
    } catch (e) {
      console.error(e);
      st.textContent = '書き出しに失敗しました：' + (e && e.message ? e.message : e);
      st.classList.add('error');
    } finally {
      $('#btn-export').disabled = !result || busy;
    }
  }

  // ================================================================ ユーティリティ
  function fmtTime(sec) {
    sec = Math.max(0, sec);
    const m = Math.floor(sec / 60);
    const s = Math.floor(sec % 60);
    return m + ':' + String(s).padStart(2, '0');
  }

  // ================================================================ イベント
  function bind() {
    document.querySelectorAll('.seg-btn').forEach((b) =>
      b.addEventListener('click', () => {
        if (state.kind === b.dataset.kind) return;
        state.kind = b.dataset.kind;
        const id = state.kind === 'bgm' ? state.mood : state.jingle;
        state.bpm = defaultBpm(state.kind, id);
        state.parts = partsFrom(presetOf(state.kind, id).parts);
        state.instSet = 'auto';
        renderMoods();
        renderParts();
        syncControls();
        changed({ rerender: true });
      })
    );

    const tempo = $('#tempo');
    tempo.addEventListener('input', () => {
      state.bpm = +tempo.value;
      $('#tempo-out').textContent = state.bpm + ' BPM';
    });
    tempo.addEventListener('change', () => changed({ rerender: true }));
    $('#tempo-reset').addEventListener('click', () => {
      state.bpm = defaultBpm(state.kind, state.kind === 'bgm' ? state.mood : state.jingle);
      syncControls();
      changed({ rerender: true });
    });

    const len = $('#length');
    len.addEventListener('input', () => {
      state.lengthSec = +len.value;
      $('#length-out').textContent = fmtTime(state.lengthSec);
    });
    len.addEventListener('change', () => changed({ rerender: true }));

    document.querySelectorAll('input[name="end"]').forEach((r) =>
      r.addEventListener('change', () => {
        state.endMode = r.value;
        syncControls();
        changed({ rerender: true });
      })
    );
    const fade = $('#fade');
    fade.addEventListener('input', () => {
      state.fadeSec = +fade.value;
      $('#fade-out').textContent = state.fadeSec + '秒';
    });
    fade.addEventListener('change', () => changed({ rerender: true }));
    $('#jlen-on').addEventListener('change', (e) => {
      state.jingleFit = e.target.checked;
      syncControls();
      changed({ rerender: true });
    });
    const jlen = $('#jlen');
    jlen.addEventListener('input', () => {
      state.jingleSec = +jlen.value;
      $('#jlen-out').textContent = state.jingleSec.toFixed(1) + '秒';
    });
    jlen.addEventListener('change', () => changed({ rerender: true }));
    $('#intro').addEventListener('change', (e) => {
      state.intro = e.target.checked;
      changed({ rerender: true });
    });
    $('#key').addEventListener('change', (e) => {
      state.key = e.target.value === 'auto' ? 'auto' : +e.target.value;
      changed({ rerender: true });
    });
    $('#sr').addEventListener('change', (e) => {
      state.sampleRate = +e.target.value;
      changed({ rerender: true });
    });
    $('#inst-set').addEventListener('change', (e) => applyInstSet(e.target.value));

    $('#btn-compose').addEventListener('click', () => {
      player.ensureCtx();
      pushHistory();
      state.seed = newSeed();
      state.melodySeed = 0;
      requestRender({ autoplay: true, message: '作曲しています…' });
    });
    $('#btn-melody').addEventListener('click', () => {
      if (state.seed === null) return;
      player.ensureCtx();
      pushHistory();
      state.melodySeed = (state.melodySeed || 0) + 1;
      requestRender({ autoplay: true, message: 'メロディを作り直しています…' });
    });
    $('#btn-undo').addEventListener('click', () => {
      const h = history.pop();
      if (!h) return;
      player.ensureCtx();
      state.seed = h.seed;
      state.melodySeed = h.melodySeed;
      requestRender({ autoplay: true, message: 'ひとつ前の曲に戻しています…' });
    });
    $('#btn-seed').addEventListener('click', () => {
      const m = /^\s*(\d{1,9})(?:\s*-\s*(\d{1,6}))?\s*$/.exec($('#seed-input').value);
      if (!m) {
        setStatus('曲番号は「12345」や「12345-2」のように数字で入力してください。', true);
        return;
      }
      player.ensureCtx();
      pushHistory();
      state.seed = +m[1];
      state.melodySeed = m[2] ? +m[2] : 0;
      requestRender({ autoplay: true, message: '曲番号から作曲しています…' });
    });
    $('#seed-input').addEventListener('keydown', (e) => { if (e.key === 'Enter') $('#btn-seed').click(); });

    $('#btn-play').addEventListener('click', () => {
      if (player.playing) player.stop();
      else player.play(player.offset >= (player.buffer ? player.buffer.duration - 0.05 : 0) ? 0 : player.offset);
    });
    $('#btn-restart').addEventListener('click', () => player.play(0));
    $('#btn-seam').addEventListener('click', () => {
      if (!player.buffer) return;
      $('#loop-play').checked = true;
      player.play(Math.max(0, player.buffer.duration - 4));
    });
    $('#loop-play').addEventListener('change', (e) => {
      if (player.src) player.src.loop = e.target.checked;
    });
    $('#roll-wrap').addEventListener('click', (e) => {
      if (!result) return;
      const r = e.currentTarget.getBoundingClientRect();
      player.play(((e.clientX - r.left) / r.width) * result.duration);
    });

    document.querySelectorAll('input[name="fmt"]').forEach((r) =>
      r.addEventListener('change', () => {
        state.format = r.value;
        syncControls();
        saveState();
      })
    );
    $('#kbps').addEventListener('change', (e) => { state.kbps = +e.target.value; saveState(); });
    $('#bits').addEventListener('change', (e) => { state.bits = +e.target.value; saveState(); });
    // ファイル名を空にすると、また自動で名前をつける
    $('#fname').addEventListener('input', (e) => { fnameEdited = e.target.value.trim() !== ''; });
    $('#fname').addEventListener('blur', () => updateExportUI());
    $('#btn-export').addEventListener('click', doExport);

    document.addEventListener('keydown', (e) => {
      if (e.code !== 'Space' || !result) return;
      const tag = (e.target.tagName || '').toLowerCase();
      if (tag === 'input' || tag === 'select' || tag === 'textarea' || tag === 'button') return;
      e.preventDefault();
      $('#btn-play').click();
    });
    let rt = 0;
    window.addEventListener('resize', () => {
      clearTimeout(rt);
      rt = setTimeout(drawRoll, 120);
    });
  }

  // ================================================================ 起動
  loadState();
  buildKeySelect();
  buildInstSetSelect();
  renderMoods();
  renderParts();
  syncControls();
  bind();
  setStatus('「作曲する」を押すと、選んだ雰囲気で新しい曲ができます。');

  // テストや自動操作用
  window.BGMApp = { state: state, getResult: () => result, render: requestRender };
})();
