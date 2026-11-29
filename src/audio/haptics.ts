class HapticsEngine {
  private enabled = true;

  public setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    if (!enabled && typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      try {
        navigator.vibrate(0);
      } catch {
        // Ignore browser vibration errors
      }
    }
  }

  public isEnabled(): boolean {
    return this.enabled;
  }

  private pulse(pattern: number | number[]): void {
    if (!this.enabled) return;
    if (typeof navigator === 'undefined' || typeof navigator.vibrate !== 'function') return;
    try {
      navigator.vibrate(pattern);
    } catch {
      // Gracefully ignore when blocked by browser autoplay/gesture policies
    }
  }

  public tap(): void {
    this.pulse(12);
  }

  public fire(): void {
    this.pulse([16, 26, 20]);
  }

  public boostEngage(): void {
    this.pulse([20, 14, 32]);
  }

  public collect(): void {
    this.pulse([16, 20, 26]);
  }

  public warning(): void {
    this.pulse([42, 28, 42]);
  }

  public victory(): void {
    this.pulse([22, 24, 22, 24, 54]);
  }

  public cannonBurst(): void {
    this.pulse(9);
  }

  public missileLaunch(): void {
    this.pulse([14, 18, 30]);
  }

  public bombDrop(): void {
    this.pulse([26, 16, 18]);
  }

  public rollEvade(): void {
    this.pulse([12, 14, 12]);
  }

  public escortPing(): void {
    this.pulse([14, 22, 16]);
  }

  public refuelPulse(): void {
    this.pulse([12, 18, 24]);
  }
}

export const hapticsEngine = new HapticsEngine();
