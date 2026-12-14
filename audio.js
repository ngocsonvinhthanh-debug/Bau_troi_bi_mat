/**
 * audio.js — Nhạc nền chữa lành kiểu Felt Piano + Stereo Hall Reverb (thuần Web Audio API).
 * Tự động đánh vòng hợp âm trầm lắng, sâu sắc (Fmaj7 - Cmaj7/E - Dm9 - Bbmaj7 - Am7 - Gm9 - C9sus4)
 * kèm giai điệu ngẫu hứng dịu dàng và hiệu ứng chuông pha lê hòa quyện vào không gian vang.
 */
(function (global) {
  let ctx = null;
  let enabled = false;
  let masterGain = null;
  let dryBus = null;
  let reverbNode = null;
  let wetBus = null;
  let musicTimer = null;
  let chordIndex = 0;

  // Bảng tần số các nốt nhạc (Hz) trong giọng Fa trưởng / Rê thứ đầy hoài niệm
  const NOTE = {
    G2: 98.00, A2: 110.00, Bb2: 116.54, C3: 130.81, D3: 146.83, E3: 164.81, F3: 174.61,
    G3: 196.00, A3: 220.00, Bb3: 233.08, B3: 246.94, C4: 261.63, D4: 293.66, E4: 329.63,
    F4: 349.23, G4: 392.00, A4: 440.00, Bb4: 466.16, C5: 523.25, D5: 587.33, E5: 659.25,
    F5: 698.46, G5: 783.99, A5: 880.00, C6: 1046.50,
  };

  // Vòng hợp âm chữa lành kiểu phim anime / piano đêm khuya
  const PROGRESSION = [
    { bass: NOTE.F3,  arp: [NOTE.C4, NOTE.E4, NOTE.A4, NOTE.G4], melody: [NOTE.A5, NOTE.G5, NOTE.F5, NOTE.C5] },
    { bass: NOTE.E3,  arp: [NOTE.C4, NOTE.G4, NOTE.C5, NOTE.E4], melody: [NOTE.G5, NOTE.E5, NOTE.D5, NOTE.C5] },
    { bass: NOTE.D3,  arp: [NOTE.A3, NOTE.E4, NOTE.F4, NOTE.A4], melody: [NOTE.F5, NOTE.E5, NOTE.D5, NOTE.A4] },
    { bass: NOTE.Bb2, arp: [NOTE.F3, NOTE.C4, NOTE.D4, NOTE.A4], melody: [NOTE.D5, NOTE.F5, NOTE.A5, NOTE.G5] },
    { bass: NOTE.A2,  arp: [NOTE.E3, NOTE.C4, NOTE.G4, NOTE.E4], melody: [NOTE.E5, NOTE.G5, NOTE.C5, NOTE.D5] },
    { bass: NOTE.G2,  arp: [NOTE.D3, NOTE.A3, NOTE.Bb3, NOTE.F4], melody: [NOTE.D5, NOTE.C5, NOTE.A4, NOTE.F5] },
    { bass: NOTE.C3,  arp: [NOTE.G3, NOTE.Bb3, NOTE.D4, NOTE.G4], melody: [NOTE.E5, NOTE.D5, NOTE.C5, NOTE.G4] },
    { bass: NOTE.C3,  arp: [NOTE.G3, NOTE.C4, NOTE.E4, NOTE.A4], melody: [NOTE.G5, NOTE.E5, NOTE.C5, NOTE.A4] },
  ];

  // Tạo Impulse Response cho phòng hòa nhạc (Stereo Hall Reverb ấm áp)
  function createReverbImpulse(audioCtx, duration = 3.4, decay = 2.6) {
    const rate = audioCtx.sampleRate;
    const length = Math.floor(rate * duration);
    const buffer = audioCtx.createBuffer(2, length, rate);

    for (let ch = 0; ch < 2; ch++) {
      const data = buffer.getChannelData(ch);
      let prev = 0;
      for (let i = 0; i < length; i++) {
        const env = Math.pow(1 - i / length, decay);
        // Lọc nhiễu trắng thành nhiễu mềm ấm để tiếng vang không bị chói
        const white = Math.random() * 2 - 1;
        prev = prev * 0.72 + white * 0.28;
        data[i] = prev * env;
      }
    }
    return buffer;
  }

  function ensureContext() {
    if (!ctx) {
      const AudioCtx = global.AudioContext || global.webkitAudioContext;
      if (!AudioCtx) return null;
      ctx = new AudioCtx();

      masterGain = ctx.createGain();
      masterGain.gain.value = 0.0001;
      masterGain.connect(ctx.destination);

      dryBus = ctx.createGain();
      dryBus.gain.value = 0.52;
      dryBus.connect(masterGain);

      reverbNode = ctx.createConvolver();
      reverbNode.buffer = createReverbImpulse(ctx, 3.6, 2.5);

      wetBus = ctx.createGain();
      wetBus.gain.value = 0.58;
      reverbNode.connect(wetBus);
      wetBus.connect(masterGain);
    }
    if (ctx.state === 'suspended') {
      ctx.resume();
    }
    return ctx;
  }

  /**
   * Đánh một nốt Felt Piano (âm búa nỉ êm dịu, ấm và giàu cảm xúc)
   */
  function playFeltPianoNote(freq, delay = 0, duration = 3.4, velocity = 0.14) {
    if (!enabled) return;
    const audioCtx = ensureContext();
    if (!audioCtx) return;

    const start = audioCtx.currentTime + delay;

    const filter = audioCtx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(Math.min(2200, freq * 4.2), start);
    filter.frequency.exponentialRampToValueAtTime(Math.max(320, freq * 1.4), start + duration * 0.85);
    filter.Q.value = 0.6;

    const noteGain = audioCtx.createGain();
    noteGain.gain.setValueAtTime(0.0001, start);
    noteGain.gain.linearRampToValueAtTime(velocity, start + 0.032);
    noteGain.gain.exponentialRampToValueAtTime(velocity * 0.35, start + duration * 0.35);
    noteGain.gain.exponentialRampToValueAtTime(0.0001, start + duration);

    // Âm cơ bản (ấm)
    const osc1 = audioCtx.createOscillator();
    osc1.type = 'sine';
    osc1.frequency.setValueAtTime(freq, start);

    // Họa âm bậc 2 rất dịu (tạo chất gỗ piano)
    const osc2 = audioCtx.createOscillator();
    osc2.type = 'triangle';
    osc2.frequency.setValueAtTime(freq * 2, start);
    const g2 = audioCtx.createGain();
    g2.gain.value = 0.16;

    // Họa âm nhẹ hơi lệch tần số (detune) tạo cảm giác dây đàn thật
    const osc3 = audioCtx.createOscillator();
    osc3.type = 'sine';
    osc3.frequency.setValueAtTime(freq, start);
    osc3.detune.value = 3.5;
    const g3 = audioCtx.createGain();
    g3.gain.value = 0.38;

    osc1.connect(filter);
    osc2.connect(g2);
    g2.connect(filter);
    osc3.connect(g3);
    g3.connect(filter);

    filter.connect(noteGain);
    noteGain.connect(dryBus);
    noteGain.connect(reverbNode);

    osc1.start(start);
    osc2.start(start);
    osc3.start(start);

    const stopAt = start + duration + 0.08;
    osc1.stop(stopAt);
    osc2.stop(stopAt);
    osc3.stop(stopAt);
  }

  /**
   * Lớp đệm hơi ấm (soft warm pad) thoáng qua mỗi khi đổi hợp âm
   */
  function playSoftPad(freq, duration = 5.4, volume = 0.038) {
    if (!enabled) return;
    const audioCtx = ensureContext();
    if (!audioCtx) return;

    const start = audioCtx.currentTime;
    const osc = audioCtx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, start);

    const gain = audioCtx.createGain();
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.linearRampToValueAtTime(volume, start + 1.6);
    gain.gain.linearRampToValueAtTime(volume * 0.7, start + duration - 1.6);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);

    osc.connect(gain);
    gain.connect(reverbNode);
    osc.start(start);
    osc.stop(start + duration + 0.1);
  }

  /**
   * Chuông pha lê / hộp nhạc nhẹ cho tương tác chạm sao
   */
  function playBell(freq, delay = 0, duration = 2.0, volume = 0.11) {
    if (!enabled) return;
    const audioCtx = ensureContext();
    if (!audioCtx) return;

    const start = audioCtx.currentTime + delay;
    const osc = audioCtx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, start);

    const gain = audioCtx.createGain();
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.linearRampToValueAtTime(volume, start + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);

    osc.connect(gain);
    gain.connect(dryBus);
    gain.connect(reverbNode);

    osc.start(start);
    osc.stop(start + duration + 0.05);
  }

  function scheduleNextBar() {
    if (!enabled) return;
    const bar = PROGRESSION[chordIndex % PROGRESSION.length];
    chordIndex++;

    // 1. Nốt trầm piano + lớp pad siêu nhẹ
    playFeltPianoNote(bar.bass, 0.0, 4.8, 0.15);
    playSoftPad(bar.bass * 2, 5.2, 0.032);

    // 2. Rải hợp âm dịu dàng (có độ lệch tự nhiên như tay người đánh)
    bar.arp.forEach((freq, idx) => {
      const jitter = (Math.random() - 0.5) * 0.08;
      const t = 0.55 + idx * 0.78 + jitter;
      playFeltPianoNote(freq, Math.max(0.05, t), 3.3, 0.095 + Math.random() * 0.025);
    });

    // 3. Điểm 1–2 nốt giai điệu ngân cao ở nửa sau ô nhịp
    const mel1 = bar.melody[Math.floor(Math.random() * bar.melody.length)];
    playFeltPianoNote(mel1, 1.45 + Math.random() * 0.35, 3.8, 0.085);

    if (Math.random() < 0.75) {
      const mel2 = bar.melody[Math.floor(Math.random() * bar.melody.length)];
      playFeltPianoNote(mel2, 3.1 + Math.random() * 0.45, 3.5, 0.07);
    }

    musicTimer = setTimeout(scheduleNextBar, 4600);
  }

  function startMusic() {
    const audioCtx = ensureContext();
    if (!audioCtx) return;

    const now = audioCtx.currentTime;
    masterGain.gain.cancelScheduledValues(now);
    masterGain.gain.setValueAtTime(Math.max(masterGain.gain.value, 0.0001), now);
    masterGain.gain.linearRampToValueAtTime(0.75, now + 1.2);

    clearTimeout(musicTimer);
    scheduleNextBar();
  }

  function stopMusic() {
    clearTimeout(musicTimer);
    musicTimer = null;
    if (!ctx || !masterGain) return;
    const now = ctx.currentTime;
    masterGain.gain.cancelScheduledValues(now);
    masterGain.gain.setValueAtTime(Math.max(masterGain.gain.value, 0.0001), now);
    masterGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.7);
  }

  global.SkyAudio = {
    isEnabled() {
      return enabled;
    },

    toggle() {
      enabled = !enabled;
      if (enabled) {
        startMusic();
      } else {
        stopMusic();
      }
      return enabled;
    },

    playStarClick() {
      if (!enabled) return;
      const pool = [NOTE.C5, NOTE.D5, NOTE.E5, NOTE.F5, NOTE.G5, NOTE.A5, NOTE.C6];
      const f = pool[Math.floor(Math.random() * pool.length)];
      playBell(f, 0, 2.2, 0.11);
      playBell(f * 1.5, 0.06, 1.6, 0.04);
    },

    playLaunch() {
      if (!enabled) return;
      const harp = [NOTE.F4, NOTE.A4, NOTE.C5, NOTE.E5, NOTE.G5, NOTE.A5, NOTE.C6];
      harp.forEach((n, i) => {
        playBell(n, i * 0.11, 2.0, 0.085);
      });
    },

    playBloom() {
      if (!enabled) return;
      playFeltPianoNote(NOTE.F4, 0, 3.6, 0.14);
      playFeltPianoNote(NOTE.C5, 0.05, 3.6, 0.11);
      playBell(NOTE.A5, 0.1, 3.0, 0.1);
      playBell(NOTE.C6, 0.18, 2.8, 0.07);
    },

    playHug() {
      if (!enabled) return;
      playBell(NOTE.F5, 0, 1.4, 0.09);
      playBell(NOTE.A5, 0.11, 1.8, 0.1);
    },
  };
})(window);
