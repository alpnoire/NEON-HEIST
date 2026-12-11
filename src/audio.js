export function createGameAudio() {
  let context;
  let master;
  let musicBus;
  let sfxBus;
  let muted = false;
  let musicVolume = 0.35;
  let sfxVolume = 0.65;
  let currentMood = 'ambient';
  let musicTimer = null;
  let step = 0;
  let activeOscillators = [];

  function init() {
    if (context) return;

    context = new (window.AudioContext || window.webkitAudioContext)();

    master = context.createGain();
    musicBus = context.createGain();
    sfxBus = context.createGain();

    musicBus.gain.value = musicVolume;
    sfxBus.gain.value = sfxVolume;

    musicBus.connect(master);
    sfxBus.connect(master);
    master.connect(context.destination);

    updateMaster();
  }

  function updateMaster() {
    if (master) {
      master.gain.setTargetAtTime(
        muted ? 0 : 0.8,
        context.currentTime,
        0.05
      );
    }
  }

  function tone(frequency, duration, type = 'sawtooth', volume = 0.15, bus = sfxBus) {
    if (!context) return;

    const osc = context.createOscillator();
    const gain = context.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(frequency, context.currentTime);

    gain.gain.setValueAtTime(volume, context.currentTime);
    gain.gain.exponentialRampToValueAtTime(
      0.001,
      context.currentTime + duration
    );

    osc.connect(gain);
    gain.connect(bus);

    osc.start();
    osc.stop(context.currentTime + duration);
  }

  function noise(duration = 0.12, volume = 0.2) {
    if (!context) return;

    const length = Math.floor(context.sampleRate * duration);
    const buffer = context.createBuffer(1, length, context.sampleRate);
    const data = buffer.getChannelData(0);

    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }

    const source = context.createBufferSource();
    const gain = context.createGain();

    source.buffer = buffer;
    gain.gain.value = volume;

    source.connect(gain);
    gain.connect(sfxBus);
    source.start();
  }

  const patterns = {
    ambient: {
      bpm: 75,
      notes: [55, 65.41, 73.42, 82.41],
      bass: 55
    },
    combat: {
      bpm: 112,
      notes: [55, 65.41, 82.41, 98],
      bass: 41.2
    },
    boss: {
      bpm: 140,
      notes: [41.2, 49, 55, 65.41],
      bass: 36.7
    }
  };

  function musicTick() {
    if (!context) return;

    const pattern = patterns[currentMood];
    const beatDuration = 60 / pattern.bpm;

    const note = pattern.notes[step % pattern.notes.length];

    tone(note * 2, 0.3, 'sawtooth', 0.035, musicBus);

    if (step % 2 === 0) {
      tone(pattern.bass, 0.4, 'triangle', 0.12, musicBus);
    }

    if (currentMood !== 'ambient' && step % 2 === 0) {
      // Percussion
      const length = Math.floor(context.sampleRate * 0.07);
      const buffer = context.createBuffer(1, length, context.sampleRate);
      const data = buffer.getChannelData(0);

      for (let i = 0; i < length; i++) {
        data[i] = Math.random() * 2 - 1;
      }

      const source = context.createBufferSource();
      const gain = context.createGain();

      source.buffer = buffer;
      gain.gain.value = 0.06;

      source.connect(gain);
      gain.connect(musicBus);
      source.start();
    }

    step++;
    musicTimer = setTimeout(musicTick, beatDuration * 500);
  }

  function start() {
    init();

    if (context.state === 'suspended') {
      context.resume();
    }

    if (!musicTimer) {
      step = 0;
      musicTick();
    }
  }

  function setMood(mood) {
    if (!patterns[mood]) return;

    currentMood = mood;
    step = 0;

    if (musicTimer) {
      clearTimeout(musicTimer);
      musicTimer = null;
    }

    if (context && musicTimer === null && currentMood) {
      musicTick();
    }
  }

  function setMusicVolume(value) {
    musicVolume = Math.max(0, Math.min(1, value));

    if (musicBus) {
      musicBus.gain.setTargetAtTime(
        musicVolume,
        context.currentTime,
        0.05
      );
    }
  }

  function setSfxVolume(value) {
    sfxVolume = Math.max(0, Math.min(1, value));

    if (sfxBus) {
      sfxBus.gain.setTargetAtTime(
        sfxVolume,
        context.currentTime,
        0.05
      );
    }
  }

  function toggleMute() {
    muted = !muted;
    updateMaster();
  }

  function gunshot() {
    init();

    // Layered plasma-rifle shot: a crisp crack, descending energy pulse,
    // deep impact and a short electrical tail. Entirely synthesized offline.
    const now = context.currentTime;

    // Sharp firing transient.
    const crackLength = Math.floor(context.sampleRate * 0.055);
    const crackBuffer = context.createBuffer(1, crackLength, context.sampleRate);
    const crackData = crackBuffer.getChannelData(0);
    for (let i = 0; i < crackLength; i++) {
      crackData[i] = (Math.random() * 2 - 1) * (1 - i / crackLength);
    }
    const crack = context.createBufferSource();
    const crackFilter = context.createBiquadFilter();
    const crackGain = context.createGain();
    crack.buffer = crackBuffer;
    crackFilter.type = 'highpass';
    crackFilter.frequency.setValueAtTime(900, now);
    crackGain.gain.setValueAtTime(0.24, now);
    crackGain.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
    crack.connect(crackFilter);
    crackFilter.connect(crackGain);
    crackGain.connect(sfxBus);
    crack.start(now);

    // Descending energy core.
    const pulse = context.createOscillator();
    const pulseGain = context.createGain();
    pulse.type = 'sawtooth';
    pulse.frequency.setValueAtTime(520, now);
    pulse.frequency.exponentialRampToValueAtTime(105, now + 0.13);
    pulseGain.gain.setValueAtTime(0.13, now);
    pulseGain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
    pulse.connect(pulseGain);
    pulseGain.connect(sfxBus);
    pulse.start(now);
    pulse.stop(now + 0.16);

    // Heavy low-end punch.
    const thump = context.createOscillator();
    const thumpGain = context.createGain();
    thump.type = 'triangle';
    thump.frequency.setValueAtTime(92, now);
    thump.frequency.exponentialRampToValueAtTime(38, now + 0.19);
    thumpGain.gain.setValueAtTime(0.25, now);
    thumpGain.gain.exponentialRampToValueAtTime(0.001, now + 0.21);
    thump.connect(thumpGain);
    thumpGain.connect(sfxBus);
    thump.start(now);
    thump.stop(now + 0.22);

    // Brief metallic/electrical tail.
    tone(1850, 0.045, 'square', 0.035);
    tone(740, 0.09, 'sine', 0.045);
  }

  function emp() {
    init();
    tone(120, 0.5, 'sawtooth', 0.2);
    tone(60, 0.7, 'triangle', 0.2);
    noise(0.4, 0.2);
  }

  function shield() {
    init();
    tone(440, 0.25, 'sine', 0.2);
    tone(660, 0.4, 'sine', 0.15);
  }

  function hit() {
    init();
    tone(75, 0.18, 'square', 0.2);
    noise(0.08, 0.15);
  }

  function victory() {
    init();
    setMood('ambient');
    [440, 554, 659, 880].forEach((f, i) => {
      setTimeout(() => tone(f, 0.7, 'sine', 0.15), i * 180);
    });
  }

  function defeat() {
    init();
    [220, 185, 146, 110].forEach((f, i) => {
      setTimeout(() => tone(f, 0.6, 'triangle', 0.2), i * 250);
    });
  }

  function stop() {
    if (musicTimer) {
      clearTimeout(musicTimer);
      musicTimer = null;
    }
  }

  return {
    start,
    setMood,
    setMusicVolume,
    setSfxVolume,
    toggleMute,
    gunshot,
    emp,
    shield,
    hit,
    victory,
    defeat,
    stop
  };
}