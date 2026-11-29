import { FACTIONS, type CraftType, type FactionId, type OrdnanceType } from '../geo/factions';
import type { EraId } from '../geo/eras';

export type SoundboardClipId =
  | 'afterburner'
  | 'vulcan'
  | 'lock'
  | 'missile'
  | 'bomb'
  | 'roll'
  | 'escort'
  | 'refuel';

class SoundEngine {
  private ctx: AudioContext | null = null;
  private muted = false;
  private musicMuted = false;
  private musicTimer: number | null = null;
  private musicStep = 0;
  private musicIntensity = 0.5;

  // Continuous engine / helicopter rotor synthesis nodes
  private loopInitialized = false;
  private loopActive = false;
  private engineGain: GainNode | null = null;
  private engineFilter: BiquadFilterNode | null = null;
  private engineOsc: OscillatorNode | null = null;
  private engineSubOsc: OscillatorNode | null = null;
  private rotorLfo: OscillatorNode | null = null;
  private rotorLfoGain: GainNode | null = null;
  private rotorThumpGain: GainNode | null = null;

  private ensureContext(): AudioContext | null {
    if (this.muted) return null;
    if (!this.ctx && typeof window !== 'undefined') {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private ensureFlightLoop(ctx: AudioContext): void {
    if (this.loopInitialized) return;
    this.loopInitialized = true;

    this.engineFilter = ctx.createBiquadFilter();
    this.engineFilter.type = 'lowpass';
    this.engineFilter.frequency.value = 340;
    this.engineFilter.Q.value = 1.6;

    this.engineGain = ctx.createGain();
    this.engineGain.gain.value = 0.0001;

    this.engineOsc = ctx.createOscillator();
    this.engineOsc.type = 'sawtooth';
    this.engineOsc.frequency.value = 92;

    this.engineSubOsc = ctx.createOscillator();
    this.engineSubOsc.type = 'triangle';
    this.engineSubOsc.frequency.value = 46;

    // Helicopter blade-slap LFO modulating a dedicated low-pass pulse path
    this.rotorThumpGain = ctx.createGain();
    this.rotorThumpGain.gain.value = 0.0001;

    this.rotorLfo = ctx.createOscillator();
    this.rotorLfo.type = 'sine';
    this.rotorLfo.frequency.value = 15.5;

    this.rotorLfoGain = ctx.createGain();
    this.rotorLfoGain.gain.value = 0.0;

    this.engineOsc.connect(this.engineFilter);
    this.engineSubOsc.connect(this.engineFilter);
    this.engineFilter.connect(this.engineGain);
    this.engineGain.connect(ctx.destination);

    this.engineSubOsc.connect(this.rotorThumpGain);
    this.rotorLfo.connect(this.rotorLfoGain);
    this.rotorLfoGain.connect(this.rotorThumpGain.gain);
    this.rotorThumpGain.connect(ctx.destination);

    this.engineOsc.start();
    this.engineSubOsc.start();
    this.rotorLfo.start();
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (muted) {
      this.stopFlightAudio();
      this.stopSoundtrack();
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public setMusicMuted(muted: boolean): void {
    this.musicMuted = muted;
    if (muted) {
      this.stopSoundtrack();
    }
  }

  public isMusicMuted(): boolean {
    return this.musicMuted;
  }

  public setSoundtrackIntensity(intensity: number): void {
    this.musicIntensity = Math.max(0.2, Math.min(1, intensity));
  }

  public startSoundtrack(): void {
    if (this.muted || this.musicMuted) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    if (this.musicTimer !== null) return;

    // Driving D-minor arcade tactical synthwave progression (D2 -> Bb1 -> C2 -> A1)
    const bassRoots = [73.42, 73.42, 58.27, 65.41];
    const arpOffsets = [2, 3, 4, 6, 4, 3, 2, 4];

    this.musicTimer = window.setInterval(() => {
      if (this.muted || this.musicMuted || !this.ctx || this.ctx.state !== 'running') {
        return;
      }
      const now = this.ctx.currentTime;
      const step = this.musicStep++;
      const bar = Math.floor(step / 8) % bassRoots.length;
      const root = bassRoots[bar];
      const intensity = this.musicIntensity;

      // Pulsing 16th-style sub-bass
      const bassOsc = this.ctx.createOscillator();
      const bassFilter = this.ctx.createBiquadFilter();
      const bassGain = this.ctx.createGain();
      bassOsc.type = 'sawtooth';
      bassOsc.frequency.setValueAtTime(step % 2 === 0 ? root : root * 2, now);
      bassFilter.type = 'lowpass';
      bassFilter.frequency.setValueAtTime(240 + intensity * 320, now);
      bassGain.gain.setValueAtTime(0.0001, now);
      bassGain.gain.exponentialRampToValueAtTime(0.028 + intensity * 0.014, now + 0.012);
      bassGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.13);
      bassOsc.connect(bassFilter);
      bassFilter.connect(bassGain);
      bassGain.connect(this.ctx.destination);
      bassOsc.start(now);
      bassOsc.stop(now + 0.14);

      // Lead synthwave arpeggio on alternating beats
      if (step % 2 === 0 || intensity > 0.65) {
        const arpMult = arpOffsets[step % arpOffsets.length];
        const leadOsc = this.ctx.createOscillator();
        const leadGain = this.ctx.createGain();
        leadOsc.type = 'triangle';
        leadOsc.frequency.setValueAtTime(root * arpMult, now);
        leadGain.gain.setValueAtTime(0.0001, now);
        leadGain.gain.exponentialRampToValueAtTime(0.015 + intensity * 0.012, now + 0.01);
        leadGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.15);
        leadOsc.connect(leadGain);
        leadGain.connect(this.ctx.destination);
        leadOsc.start(now);
        leadOsc.stop(now + 0.16);
      }
    }, 150);
  }

  public stopSoundtrack(): void {
    if (this.musicTimer !== null) {
      window.clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
  }

  public stopFlightAudio(): void {
    if (!this.ctx || !this.loopInitialized || !this.engineGain || !this.rotorThumpGain || !this.rotorLfoGain) {
      this.loopActive = false;
      return;
    }
    const now = this.ctx.currentTime;
    this.engineGain.gain.cancelScheduledValues(now);
    this.engineGain.gain.setTargetAtTime(0.0001, now, 0.06);
    this.rotorThumpGain.gain.cancelScheduledValues(now);
    this.rotorThumpGain.gain.setTargetAtTime(0.0001, now, 0.06);
    this.rotorLfoGain.gain.setTargetAtTime(0.0, now, 0.06);
    this.loopActive = false;
  }

  /**
   * Continuous engine / helicopter rotor hum tailored per country, era, craft type & boost.
   */
  public updateFlightAudio(
    active: boolean,
    craftType: CraftType,
    boosting: boolean,
    eraId: EraId,
    factionId: FactionId,
    altitudeKm: number,
    turbulence: number
  ): void {
    if (!active || this.muted) {
      if (this.loopActive) this.stopFlightAudio();
      return;
    }
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running') return;
    this.ensureFlightLoop(ctx);
    if (
      !this.engineGain ||
      !this.engineFilter ||
      !this.engineOsc ||
      !this.engineSubOsc ||
      !this.rotorLfo ||
      !this.rotorLfoGain ||
      !this.rotorThumpGain
    ) {
      return;
    }

    this.loopActive = true;
    const now = ctx.currentTime;
    const sig = FACTIONS[factionId].audioSignature;
    const isPiston = eraId === 'past_ww1' || eraId === 'past_ww2';
    const altFade = Math.max(0.45, 1 - Math.max(0, altitudeKm - 25) * 0.008);

    if (craftType === 'helicopter') {
      const bladeHz = sig.rotorBladeHz + (boosting ? 4.2 : 0) + turbulence * 1.4;
      this.engineOsc.frequency.setTargetAtTime(sig.engineBaseHz * 0.85, now, 0.1);
      this.engineSubOsc.frequency.setTargetAtTime(sig.engineBaseHz * 0.42, now, 0.1);
      this.engineFilter.frequency.setTargetAtTime(boosting ? 420 : 280, now, 0.12);
      this.engineGain.gain.setTargetAtTime((boosting ? 0.022 : 0.015) * altFade, now, 0.1);
      this.rotorLfo.frequency.setTargetAtTime(bladeHz, now, 0.08);
      this.rotorThumpGain.gain.setTargetAtTime((boosting ? 0.024 : 0.018) * altFade, now, 0.08);
      this.rotorLfoGain.gain.setTargetAtTime(boosting ? 0.021 : 0.016, now, 0.08);
    } else if (craftType === 'airliner') {
      const fanBase = 112 * (boosting ? 1.24 : 0.92);
      this.engineOsc.frequency.setTargetAtTime(fanBase, now, 0.16);
      this.engineSubOsc.frequency.setTargetAtTime(fanBase * 0.5, now, 0.16);
      this.engineFilter.frequency.setTargetAtTime(boosting ? 460 : 250, now, 0.18);
      this.engineGain.gain.setTargetAtTime((boosting ? 0.017 : 0.01) * altFade, now, 0.12);
      this.rotorThumpGain.gain.setTargetAtTime(0.0001, now, 0.08);
      this.rotorLfoGain.gain.setTargetAtTime(0.0, now, 0.08);
    } else if (isPiston) {
      const propRpmHz = sig.engineBaseHz * (boosting ? 0.92 : 0.68);
      this.engineOsc.frequency.setTargetAtTime(propRpmHz, now, 0.1);
      this.engineSubOsc.frequency.setTargetAtTime(propRpmHz * 0.5, now, 0.1);
      this.engineFilter.frequency.setTargetAtTime(boosting ? 390 : 240, now, 0.12);
      this.engineGain.gain.setTargetAtTime((boosting ? 0.026 : 0.017) * altFade, now, 0.1);
      this.rotorLfo.frequency.setTargetAtTime(18, now, 0.1);
      this.rotorThumpGain.gain.setTargetAtTime(0.008 * altFade, now, 0.1);
      this.rotorLfoGain.gain.setTargetAtTime(0.006, now, 0.1);
    } else {
      const jetBase = sig.engineBaseHz * (boosting ? 1.48 : 1.04) + (eraId === 'future_ww3' ? 14 : 0);
      this.engineOsc.frequency.setTargetAtTime(jetBase, now, 0.12);
      this.engineSubOsc.frequency.setTargetAtTime(jetBase * 0.5, now, 0.12);
      this.engineFilter.frequency.setTargetAtTime(boosting ? 820 : 380, now, 0.14);
      this.engineGain.gain.setTargetAtTime((boosting ? 0.03 : 0.014) * altFade, now, 0.1);
      this.rotorThumpGain.gain.setTargetAtTime(0.0001, now, 0.08);
      this.rotorLfoGain.gain.setTargetAtTime(0.0, now, 0.08);
    }
  }

  public playFactionLaunch(factionId: FactionId, craftType: CraftType = 'jet'): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const sig = FACTIONS[factionId].audioSignature;
    const [n1, n2, n3] = sig.radioNotesHz;

    [n1, n2, n3].forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = craftType === 'helicopter' ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(freq, now + idx * 0.065);
      gain.gain.setValueAtTime(0.0001, now + idx * 0.065);
      gain.gain.exponentialRampToValueAtTime(0.075, now + idx * 0.065 + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.065 + 0.18);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.065);
      osc.stop(now + idx * 0.065 + 0.2);
    });

    if (craftType === 'helicopter') {
      // Rotor spool-up whoosh
      for (let i = 0; i < 4; i++) {
        const thump = ctx.createOscillator();
        const tGain = ctx.createGain();
        thump.type = 'triangle';
        thump.frequency.setValueAtTime(72 + i * 8, now + i * 0.085);
        tGain.gain.setValueAtTime(0.0001, now + i * 0.085);
        tGain.gain.exponentialRampToValueAtTime(0.065, now + i * 0.085 + 0.015);
        tGain.gain.exponentialRampToValueAtTime(0.0001, now + i * 0.085 + 0.075);
        thump.connect(tGain);
        tGain.connect(ctx.destination);
        thump.start(now + i * 0.085);
        thump.stop(now + i * 0.085 + 0.08);
      }
    }
  }

  public playCollect(combo: number = 1, factionId: FactionId = 'usa'): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const baseFreq = FACTIONS[factionId].audioSignature.radioNotesHz[0] * Math.pow(1.05, Math.min(combo, 8));
    const notes = [baseFreq, baseFreq * 1.25, baseFreq * 1.5];

    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + idx * 0.055);
      gain.gain.setValueAtTime(0.0001, now + idx * 0.055);
      gain.gain.exponentialRampToValueAtTime(0.1, now + idx * 0.055 + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.055 + 0.22);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.055);
      osc.stop(now + idx * 0.055 + 0.24);
    });
  }

  public playGpsLock(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    [660, 880].forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + idx * 0.09);
      gain.gain.setValueAtTime(0.0001, now + idx * 0.09);
      gain.gain.exponentialRampToValueAtTime(0.08, now + idx * 0.09 + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.09 + 0.16);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.09);
      osc.stop(now + idx * 0.09 + 0.18);
    });
  }

  public playCrash(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(160, now);
    osc.frequency.exponentialRampToValueAtTime(42, now + 0.35);
    gain.gain.setValueAtTime(0.14, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.38);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.4);
  }

  public playSamLaunch(factionId: FactionId = 'usa'): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const base = FACTIONS[factionId].audioSignature.ordnancePitchHz * 1.9;
    [base, base * 1.26, base].forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'square';
      osc.frequency.setValueAtTime(freq, now + idx * 0.065);
      gain.gain.setValueAtTime(0.0001, now + idx * 0.065);
      gain.gain.exponentialRampToValueAtTime(0.042, now + idx * 0.065 + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.065 + 0.055);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.065);
      osc.stop(now + idx * 0.065 + 0.06);
    });
  }

  public playSamImpact(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(210, now);
    osc.frequency.exponentialRampToValueAtTime(48, now + 0.28);
    gain.gain.setValueAtTime(0.16, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.3);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.32);
  }

  public playLevelUp(factionId: FactionId = 'usa'): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const [n1, n2, n3] = FACTIONS[factionId].audioSignature.radioNotesHz;
    [n1, n2, n3, n1 * 2].forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + idx * 0.07);
      gain.gain.setValueAtTime(0.0001, now + idx * 0.07);
      gain.gain.exponentialRampToValueAtTime(0.1, now + idx * 0.07 + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.07 + 0.25);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.07);
      osc.stop(now + idx * 0.07 + 0.28);
    });
  }

  public playOrbitalStrike(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(1400, now);
    osc.frequency.exponentialRampToValueAtTime(320, now + 0.24);
    gain.gain.setValueAtTime(0.09, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.26);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.28);
  }

  public playAsatFire(factionId: FactionId = 'russia'): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const base = FACTIONS[factionId].audioSignature.ordnancePitchHz;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(base * 0.85, now);
    osc.frequency.exponentialRampToValueAtTime(base * 3.4, now + 0.22);
    gain.gain.setValueAtTime(0.09, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.24);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.25);
  }

  public playSatelliteDestroy(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    [220, 140].forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + idx * 0.04);
      osc.frequency.exponentialRampToValueAtTime(42, now + 0.36);
      gain.gain.setValueAtTime(0.14, now + idx * 0.04);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.38);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.04);
      osc.stop(now + 0.4);
    });
  }

  public playFactionOrdnance(
    factionId: FactionId,
    mode: OrdnanceType,
    craftType: CraftType = 'jet'
  ): void {
    if (mode === 'flare' || craftType === 'airliner') {
      const ctx = this.ensureContext();
      if (!ctx) return;
      const now = ctx.currentTime;
      [0, 0.07, 0.14].forEach((delay, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(980 + idx * 140, now + delay);
        osc.frequency.exponentialRampToValueAtTime(320, now + delay + 0.08);
        gain.gain.setValueAtTime(0.055, now + delay);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + delay + 0.09);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + delay);
        osc.stop(now + delay + 0.1);
      });
      return;
    }
    if (craftType === 'helicopter') {
      const ctx = this.ensureContext();
      if (!ctx) return;
      const now = ctx.currentTime;
      const base = FACTIONS[factionId].audioSignature.ordnancePitchHz;
      // Twin-rocket / ATGM salvo burst
      [0, 0.085].forEach((delay, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(base * (0.7 + idx * 0.12), now + delay);
        osc.frequency.exponentialRampToValueAtTime(base * 2.1, now + delay + 0.12);
        gain.gain.setValueAtTime(0.075, now + delay);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + delay + 0.14);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + delay);
        osc.stop(now + delay + 0.15);
      });
      return;
    }
    if (mode === 'bomb') {
      this.playBombDrop(factionId);
    } else {
      this.playAgmLaunch(factionId);
    }
  }

  public playBombDrop(factionId: FactionId = 'usa'): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const base = FACTIONS[factionId].audioSignature.ordnancePitchHz * 1.1;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(base, now);
    osc.frequency.exponentialRampToValueAtTime(140, now + 0.32);
    gain.gain.setValueAtTime(0.08, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.34);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.35);
  }

  public playAgmLaunch(factionId: FactionId = 'eu'): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const base = FACTIONS[factionId].audioSignature.ordnancePitchHz * 0.55;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(base, now);
    osc.frequency.exponentialRampToValueAtTime(base * 3.1, now + 0.2);
    gain.gain.setValueAtTime(0.085, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.22);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.24);
  }

  public playLowFuelWarning(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    [540, 410].forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + idx * 0.11);
      gain.gain.setValueAtTime(0.0001, now + idx * 0.11);
      gain.gain.exponentialRampToValueAtTime(0.07, now + idx * 0.11 + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.11 + 0.1);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.11);
      osc.stop(now + idx * 0.11 + 0.11);
    });
  }

  public playSamLockWarning(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(920, now);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.035, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.09);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.1);
  }

  public playRadioChirp(factionId: FactionId = 'usa'): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const [, n2, n3] = FACTIONS[factionId].audioSignature.radioNotesHz;
    [n2 * 1.4, n3 * 1.4].forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + idx * 0.045);
      gain.gain.setValueAtTime(0.0001, now + idx * 0.045);
      gain.gain.exponentialRampToValueAtTime(0.055, now + idx * 0.045 + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.045 + 0.075);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.045);
      osc.stop(now + idx * 0.045 + 0.08);
    });
  }

  public playFriendlyFireWarning(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    [220, 180].forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq, now + idx * 0.12);
      gain.gain.setValueAtTime(0.0001, now + idx * 0.12);
      gain.gain.exponentialRampToValueAtTime(0.065, now + idx * 0.12 + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.12 + 0.11);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.12);
      osc.stop(now + idx * 0.12 + 0.12);
    });
  }

  public playRescuePickup(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    [523.25, 659.25, 783.99].forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + idx * 0.07);
      gain.gain.setValueAtTime(0.0001, now + idx * 0.07);
      gain.gain.exponentialRampToValueAtTime(0.08, now + idx * 0.07 + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.07 + 0.18);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.07);
      osc.stop(now + idx * 0.07 + 0.2);
    });
  }

  public playRescueComplete(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    [587.33, 739.99, 880, 1174.66].forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + idx * 0.075);
      gain.gain.setValueAtTime(0.0001, now + idx * 0.075);
      gain.gain.exponentialRampToValueAtTime(0.09, now + idx * 0.075 + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.075 + 0.22);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.075);
      osc.stop(now + idx * 0.075 + 0.24);
    });
  }

  public playSupplyPickup(kind: 'fuel' | 'ammo' | 'bonus'): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const f = kind === 'fuel' ? 540 : kind === 'ammo' ? 680 : 820;
    [f, f * 1.33].forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + idx * 0.055);
      gain.gain.setValueAtTime(0.0001, now + idx * 0.055);
      gain.gain.exponentialRampToValueAtTime(0.075, now + idx * 0.055 + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.055 + 0.14);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.055);
      osc.stop(now + idx * 0.055 + 0.15);
    });
  }

  private lastCannonMs = 0;

  public playCannonBurst(factionId: FactionId = 'usa'): void {
    const perfNow = typeof performance !== 'undefined' ? performance.now() : Date.now();
    if (perfNow - this.lastCannonMs < 65) return;
    this.lastCannonMs = perfNow;

    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const pitchBase = FACTIONS[factionId].audioSignature.ordnancePitchHz * 0.38;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(Math.max(150, pitchBase * 2.1), now);
    osc.frequency.exponentialRampToValueAtTime(58, now + 0.055);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.068, now + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.06);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.065);
  }

  public playFlakBurst(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(240, now);
    osc.frequency.exponentialRampToValueAtTime(46, now + 0.12);
    gain.gain.setValueAtTime(0.052, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.13);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.14);
  }

  public playMissileIntercept(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    [760, 1140].forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + idx * 0.035);
      osc.frequency.exponentialRampToValueAtTime(freq * 0.65, now + idx * 0.035 + 0.09);
      gain.gain.setValueAtTime(0.0001, now + idx * 0.035);
      gain.gain.exponentialRampToValueAtTime(0.075, now + idx * 0.035 + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.035 + 0.1);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.035);
      osc.stop(now + idx * 0.035 + 0.11);
    });
  }

  public playEscortRadio(factionId: FactionId = 'usa'): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const [n1, , n3] = FACTIONS[factionId].audioSignature.radioNotesHz;
    [n1, n3, n1 * 1.5].forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + idx * 0.06);
      gain.gain.setValueAtTime(0.0001, now + idx * 0.06);
      gain.gain.exponentialRampToValueAtTime(0.075, now + idx * 0.06 + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.06 + 0.14);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.06);
      osc.stop(now + idx * 0.06 + 0.15);
    });
  }

  public playRefuelTransfer(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    [440, 554.37, 659.25, 880].forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + idx * 0.055);
      gain.gain.setValueAtTime(0.0001, now + idx * 0.055);
      gain.gain.exponentialRampToValueAtTime(0.065, now + idx * 0.055 + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.055 + 0.15);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.055);
      osc.stop(now + idx * 0.055 + 0.16);
    });
  }

  public playRollSwoosh(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(220, now);
    osc.frequency.exponentialRampToValueAtTime(640, now + 0.16);
    osc.frequency.exponentialRampToValueAtTime(190, now + 0.34);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.08, now + 0.12);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.36);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.38);
  }

  public playAfterburnerRoar(factionId: FactionId = 'usa'): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const base = FACTIONS[factionId].audioSignature.engineBaseHz;
    const osc = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(base * 0.9, now);
    osc.frequency.exponentialRampToValueAtTime(base * 1.9, now + 0.35);
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(360, now);
    filter.frequency.exponentialRampToValueAtTime(1150, now + 0.35);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.095, now + 0.08);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.48);
    osc.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.5);
  }

  public playSoundboardClip(clip: SoundboardClipId, factionId: FactionId = 'usa'): void {
    switch (clip) {
      case 'afterburner':
        this.playAfterburnerRoar(factionId);
        break;
      case 'vulcan':
        this.lastCannonMs = 0;
        this.playCannonBurst(factionId);
        window.setTimeout(() => {
          this.lastCannonMs = 0;
          this.playCannonBurst(factionId);
        }, 70);
        window.setTimeout(() => {
          this.lastCannonMs = 0;
          this.playCannonBurst(factionId);
        }, 140);
        break;
      case 'lock':
        this.playSamLockWarning();
        break;
      case 'missile':
        this.playAgmLaunch(factionId);
        break;
      case 'bomb':
        this.playBombDrop(factionId);
        break;
      case 'roll':
        this.playRollSwoosh();
        break;
      case 'escort':
        this.playEscortRadio(factionId);
        break;
      case 'refuel':
        this.playRefuelTransfer();
        break;
    }
  }
}

export const soundEngine = new SoundEngine();
