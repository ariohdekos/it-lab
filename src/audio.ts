class SoundEngine {
  private ctx: AudioContext | null = null
  private master: GainNode | null = null
  private hum: OscillatorNode | null = null
  private humGain: GainNode | null = null
  private enabled = false
  private humOn = false
  private failed = false

  private ensure() {
    if (this.ctx || this.failed) return
    try {
      const ctx = new AudioContext()
      const master = ctx.createGain(); master.gain.value = 0; master.connect(ctx.destination)
      const humGain = ctx.createGain(); humGain.gain.value = 0; humGain.connect(master)
      const hum = ctx.createOscillator(); hum.type = 'sine'; hum.frequency.value = 74
      hum.connect(humGain); hum.start()
      this.ctx = ctx; this.master = master; this.humGain = humGain; this.hum = hum
    } catch { this.failed = true }
  }
  private applyHum(on: boolean) {
    if (!this.ctx || !this.humGain || !this.master) return
    if (on !== this.humOn) {
      this.humOn = on
      this.humGain.gain.cancelScheduledValues(this.ctx.currentTime)
      this.humGain.gain.setTargetAtTime(on ? .006 : 0, this.ctx.currentTime, .12)
    }
  }
  setEnabled(on: boolean) {
    this.enabled = on
    if (on) {
      this.ensure()
      if (this.ctx && this.master) {
        void this.ctx.resume().catch(() => {})
        this.master.gain.cancelScheduledValues(this.ctx.currentTime)
        this.master.gain.setTargetAtTime(1, this.ctx.currentTime, .03)
        this.tone(523.25, 523.25, .14, .02, 'triangle')
      }
    } else if (this.ctx && this.master) {
      this.master.gain.cancelScheduledValues(this.ctx.currentTime)
      this.master.gain.setTargetAtTime(0, this.ctx.currentTime, .05)
      this.applyHum(false)
    }
  }
  update(enabled: boolean, powered: boolean) {
    if (enabled !== this.enabled) this.setEnabled(enabled)
    this.applyHum(enabled && powered && !document.hidden)
  }
  private tone(start: number, end: number, duration: number, volume: number, type: OscillatorType = 'sine') {
    if (!this.enabled || !this.ctx || !this.master) return
    const ctx = this.ctx, oscillator = ctx.createOscillator(), gain = ctx.createGain(), now = ctx.currentTime
    oscillator.type = type
    oscillator.frequency.setValueAtTime(start, now)
    oscillator.frequency.exponentialRampToValueAtTime(end, now + duration * .7)
    gain.gain.setValueAtTime(0, now)
    gain.gain.linearRampToValueAtTime(volume, now + .02)
    gain.gain.exponentialRampToValueAtTime(.0001, now + duration)
    oscillator.connect(gain); gain.connect(this.master)
    oscillator.onended = () => { oscillator.disconnect(); gain.disconnect() }
    oscillator.start(now); oscillator.stop(now + duration + .02)
  }
  boot() { this.tone(392, 523.25, .42, .02) }
  click() { this.tone(660, 880, .09, .008, 'triangle') }
  dispose() {
    try { this.hum?.stop() } catch { /* already stopped */ }
    this.hum?.disconnect(); this.humGain?.disconnect(); this.master?.disconnect()
    if (this.ctx) void this.ctx.close().catch(() => {})
    this.ctx = null; this.master = null; this.hum = null; this.humGain = null
  }
}
export const sound = new SoundEngine()
