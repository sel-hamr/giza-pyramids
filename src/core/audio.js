// All sound is synthesised: wind, a low pad and small interface ticks. Nothing plays until the visitor turns it on.
export class Sound {
  on = false;
  start() {
    const c = (this.ctx = new AudioContext()), len = c.sampleRate * 4, buf = c.createBuffer(1, len, c.sampleRate), d = buf.getChannelData(0); let b = 0;
    for (let i = 0; i < len; i++) { b = (b + 0.02 * (Math.random() * 2 - 1)) / 1.02; d[i] = b * 3.2 * Math.min(1, i / 8000, (len - i) / 8000); }
    this.master = c.createGain(); this.master.gain.value = 0; this.master.connect(c.destination);
    const wind = c.createBufferSource(); wind.buffer = buf; wind.loop = true; this.filter = c.createBiquadFilter(); this.filter.type = "bandpass"; this.filter.frequency.value = 420; this.filter.Q.value = 0.7;
    this.windGain = c.createGain(); this.windGain.gain.value = 0.5; wind.connect(this.filter).connect(this.windGain).connect(this.master); wind.start();
    const pad = c.createGain(); pad.gain.value = 0.035; pad.connect(this.master);
    for (const [f, g] of [[55, 1], [82.41, 0.6], [110.3, 0.5], [164.8, 0.22]]) { const o = c.createOscillator(), a = c.createGain(), l = c.createOscillator(), lg = c.createGain(); o.frequency.value = f; a.gain.value = g; l.frequency.value = 0.05 + g * 0.06; lg.gain.value = g * 0.4; l.connect(lg).connect(a.gain); o.connect(a).connect(pad); o.start(); l.start(); }
  }
  toggle(v = !this.on) { this.on = v; if (v && !this.ctx) this.start(); if (!this.ctx) return; this.ctx.resume(); this.master.gain.setTargetAtTime(v ? 0.8 : 0, this.ctx.currentTime, 0.35); }
  tick(f = 1800, dur = 0.05, vol = 0.05) { if (!this.on) return; const c = this.ctx, o = c.createOscillator(), g = c.createGain(), t = c.currentTime; o.type = "triangle"; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f * 0.6, t + dur); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(1e-4, t + dur); o.connect(g).connect(this.master); o.start(); o.stop(t + dur); }
  update(speed, outdoors) { if (!this.on) return; const t = this.ctx.currentTime; this.filter.frequency.setTargetAtTime(320 + Math.min(1, speed) * 900, t, 0.2); this.windGain.gain.setTargetAtTime(outdoors ? 0.55 : 0.18 + Math.min(1, speed) * 0.3, t, 0.4); }
}
