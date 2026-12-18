/* =========================================================================
   Kesh — Nada dering (dibuat langsung di HP, tanpa file suara)
   • Dipakai aplikasi kasir (pesanan masuk) dan toko online (kabar pesanan)
   • Suara disintesis → dipadatkan (soft-clip) agar terdengar nyaring → WAV
   • Diputar lewat <audio> (volume penuh); cadangan lewat Web Audio
   ========================================================================= */
'use strict';

const Nada = {
  LIST: [
    ['dingdong', 'Ding-dong bel'],
    ['kasir', 'Kaching kasir'],
    ['telepon', 'Dering telepon'],
    ['alarm', 'Alarm nyaring'],
    ['marimba', 'Marimba ceria'],
    ['bip', 'Bip bip']
  ],
  RATE: 32000,
  _cache: {},
  _el: null,
  _ac: null,

  nama(id) { const x = this.LIST.find((n) => n[0] === id); return x ? x[1] : this.LIST[0][1]; },
  valid(id) { return this.LIST.some((n) => n[0] === id) ? id : 'dingdong'; },

  // ---------------------------------------------------------------- sintesis
  synth(id) {
    const R = this.RATE, dur = { dingdong: 1.7, kasir: 1.1, telepon: 1.25, alarm: 1.05, marimba: 1.05, bip: 0.72 }[id] || 1.5;
    const n = Math.ceil(R * dur), y = new Float32Array(n);
    const add = (t0, len, fn) => { const a = Math.max(0, Math.floor(t0 * R)), b = Math.min(n, Math.floor((t0 + len) * R)); for (let i = a; i < b; i++) y[i] += fn((i - a) / R); };
    const env = (t, atk, dec) => (t < atk ? t / atk : Math.exp(-(t - atk) * dec));
    const bell = (f, t0, len, amp) => add(t0, len, (t) => amp * env(t, 0.003, 0) * (
      Math.sin(2 * Math.PI * f * t) * Math.exp(-t * 2.6) + 0.55 * Math.sin(2 * Math.PI * f * 2.0 * t) * Math.exp(-t * 4) +
      0.38 * Math.sin(2 * Math.PI * f * 2.76 * t) * Math.exp(-t * 6) + 0.22 * Math.sin(2 * Math.PI * f * 5.4 * t) * Math.exp(-t * 10)));
    const sq = (f, t) => { const p = 2 * Math.PI * f * t; return Math.sin(p) + Math.sin(3 * p) / 3 + Math.sin(5 * p) / 5; };   // kotak lembut: nyaring tapi tidak kasar
    const beep = (f, t0, len, amp, shape) => add(t0, len, (t) => amp * Math.min(1, t / 0.004, (len - t) / 0.006) * (shape === 'sq' ? sq(f, t) : Math.sin(2 * Math.PI * f * t)));
    if (id === 'dingdong') { bell(1318.5, 0, 0.9, 1); bell(1046.5, 0.46, 1.24, 1); }
    else if (id === 'kasir') {
      add(0, 0.05, (t) => (Math.random() * 2 - 1) * Math.exp(-t * 70) * 0.9);                       // "ka"
      bell(2637, 0.07, 1, 0.8); bell(3136, 0.11, 1, 0.7); bell(1568, 0.07, 1, 0.5);                   // "ching"
    } else if (id === 'telepon') {
      [0, 0.66].forEach((t0) => add(t0, 0.5, (t) => Math.min(1, t / 0.005, (0.5 - t) / 0.01) * (Math.floor(t * 40) % 2 ? 0.25 : 1) * (Math.sin(2 * Math.PI * 1150 * t) + Math.sin(2 * Math.PI * 1450 * t)) * 0.6));
    } else if (id === 'alarm') { for (let i = 0; i < 8; i++) beep(i % 2 ? 1050 : 1500, i * 0.13, 0.11, 0.8, 'sq'); }
    else if (id === 'marimba') {
      [1046.5, 1318.5, 1568, 2093].forEach((f, i) => add(i * 0.14, 0.6, (t) => env(t, 0.002, 7) * (Math.sin(2 * Math.PI * f * t) + 0.18 * Math.sin(2 * Math.PI * f * 4 * t) * Math.exp(-t * 30))));
    } else { [988, 784, 988].forEach((f, i) => beep(f, i * 0.22, 0.19, 1)); }
    // padatkan & normalkan → terdengar lebih keras pada volume HP yang sama
    let pk = 0; for (let i = 0; i < n; i++) pk = Math.max(pk, Math.abs(y[i]));
    const k = id === 'bip' ? 1.2 : 2.4, tk = Math.tanh(k);
    for (let i = 0; i < n; i++) y[i] = 0.97 * Math.tanh(k * y[i] / (pk || 1)) / tk;
    return y;
  },
  wav(parts) {
    const R = this.RATE, len = parts.reduce((s, p) => s + p.length, 0), buf = new ArrayBuffer(44 + len * 2), v = new DataView(buf);
    const w = (o, s) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
    w(0, 'RIFF'); v.setUint32(4, 36 + len * 2, true); w(8, 'WAVE'); w(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
    v.setUint32(24, R, true); v.setUint32(28, R * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); w(36, 'data'); v.setUint32(40, len * 2, true);
    let o = 44; parts.forEach((p) => { for (let i = 0; i < p.length; i++, o += 2) v.setInt16(o, Math.max(-1, Math.min(1, p[i])) * 32767, true); });
    return new Blob([buf], { type: 'audio/wav' });
  },
  samples(id, times) {
    const key = id + 'x' + times;
    if (this._cache[key]) return this._cache[key];
    const one = this._cache[id + 'x1'] ? this._cache[id + 'x1'].y : this.synth(id), gap = new Float32Array(Math.round(this.RATE * 0.35)), parts = [];
    for (let i = 0; i < times; i++) { parts.push(one); if (i < times - 1) parts.push(gap); }
    const y = new Float32Array(parts.reduce((s, p) => s + p.length, 0)); let o = 0; parts.forEach((p) => { y.set(p, o); o += p.length; });
    return (this._cache[key] = { y, url: URL.createObjectURL(this.wav([y])) });
  },

  // ---------------------------------------------------------------- putar
  play(id, times = 1) {
    id = this.valid(id); times = Math.max(1, Math.min(5, times | 0));
    let s; try { s = this.samples(id, times); } catch (e) { return; }
    const viaCtx = () => {
      try {
        const C = this._ac || (this._ac = new (window.AudioContext || window.webkitAudioContext)());
        if (C.state === 'suspended') C.resume();
        const b = C.createBuffer(1, s.y.length, this.RATE); b.getChannelData(0).set(s.y);
        const src = C.createBufferSource(); src.buffer = b; src.connect(C.destination); src.start();
      } catch (e) { /* audio tidak tersedia */ }
    };
    try {
      const a = this._el || (this._el = new Audio());
      a.pause(); a.src = s.url; a.volume = 1; a.currentTime = 0;
      const p = a.play(); if (p && p.catch) p.catch(viaCtx);
    } catch (e) { viaCtx(); }
  },
  stop() { try { if (this._el) this._el.pause(); } catch (e) { /* abaikan */ } },
  // Browser hanya mengizinkan bunyi setelah layar pernah disentuh → siapkan pemutar pada sentuhan pertama
  unlock() {
    const go = () => {
      document.removeEventListener('pointerdown', go, true); document.removeEventListener('keydown', go, true);
      try { const C = this._ac || (this._ac = new (window.AudioContext || window.webkitAudioContext)()); if (C.state === 'suspended') C.resume(); } catch (e) { /* abaikan */ }
      try { const a = this._el || (this._el = new Audio()); a.muted = true; a.src = this.samples('bip', 1).url; const p = a.play(); const back = () => { a.pause(); a.muted = false; }; if (p && p.then) p.then(back, back); else back(); } catch (e) { /* abaikan */ }
    };
    document.addEventListener('pointerdown', go, true); document.addEventListener('keydown', go, true);
  }
};
Nada.unlock();
