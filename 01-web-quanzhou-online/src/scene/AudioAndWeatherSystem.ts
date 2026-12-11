import * as THREE from 'three';

export type WeatherKind = 'clear' | 'drizzle' | 'rain';

/**
 * 拟真车载引擎换挡声浪、车载闽南五声音阶电台 + 动态晴雨天气系统（对标《网上南宁》EngineSound & WeatherTransition）：
 * - 纯 Web Audio API 实时合成（零外部音频文件依赖）：
 *   1) V8/GT 跑车与小电驴动态转速声浪（随 D1~D6 换挡真实回落转速、松油门低频怠速）
 *   2) 车载电台「FM 90.4 刺桐夜航音乐台」柔和五声音阶轻音乐合成器
 *   3) 雨天环境白噪淅沥声 + 接到乘客/金币到账清脆提示音
 * - 3D 动态降雨粒子雨丝跟随相机 + 路面湿度与反射强度平滑过渡
 */
export class AudioAndWeatherSystem {
  public readonly rainGroup = new THREE.Group();
  public weather: WeatherKind = 'drizzle'; // 默认雨后微湿晚霞
  public soundMuted = false;
  public radioPlaying = false;

  private rainPoints: THREE.Points;
  private rainMat: THREE.PointsMaterial;
  private rainCount = 2400;
  private rainOffsets: Float32Array;

  // Web Audio 节点
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private engineOsc1: OscillatorNode | null = null;
  private engineOsc2: OscillatorNode | null = null;
  private engineFilter: BiquadFilterNode | null = null;
  private engineGain: GainNode | null = null;
  private rainNoiseGain: GainNode | null = null;

  private lastGear = 'D1';
  private shiftDipTimer = 0;
  private radioTimer = 0;
  private radioStep = 0;

  constructor() {
    this.rainGroup.name = 'DynamicWeatherRain';
    this.rainOffsets = new Float32Array(this.rainCount * 3);
    const geo = new THREE.BufferGeometry();
    for (let i = 0; i < this.rainCount; i++) {
      this.rainOffsets[i * 3] = (Math.random() - 0.5) * 95;
      this.rainOffsets[i * 3 + 1] = Math.random() * 44;
      this.rainOffsets[i * 3 + 2] = (Math.random() - 0.5) * 95;
    }
    geo.setAttribute('position', new THREE.BufferAttribute(this.rainOffsets, 3));

    this.rainMat = new THREE.PointsMaterial({
      color: 0xdbeafe,
      size: 0.18,
      transparent: true,
      opacity: 0.0,
      depthWrite: false,
    });
    this.rainPoints = new THREE.Points(geo, this.rainMat);
    this.rainPoints.visible = false;
    this.rainPoints.frustumCulled = false;
    this.rainPoints.userData.excludePlanarReflection = true;
    this.rainGroup.add(this.rainPoints);

    window.addEventListener('pointerdown', this.unlockAudioOnce, { once: true });
    window.addEventListener('keydown', this.unlockAudioOnce, { once: true });
  }

  private unlockAudioOnce = () => {
    this.ensureAudioContext();
  };

  private ensureAudioContext() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      return;
    }
    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      this.ctx = ctx;

      this.masterGain = ctx.createGain();
      this.masterGain.gain.value = this.soundMuted ? 0 : 0.32;
      this.masterGain.connect(ctx.destination);

      // 双振荡器 + 低通排气消音滤波模拟跑车浑厚低吼声浪
      this.engineFilter = ctx.createBiquadFilter();
      this.engineFilter.type = 'lowpass';
      this.engineFilter.frequency.value = 180;
      this.engineFilter.Q.value = 2.4;

      this.engineGain = ctx.createGain();
      this.engineGain.gain.value = 0.0;

      this.engineOsc1 = ctx.createOscillator();
      this.engineOsc1.type = 'sawtooth';
      this.engineOsc1.frequency.value = 48;

      this.engineOsc2 = ctx.createOscillator();
      this.engineOsc2.type = 'triangle';
      this.engineOsc2.frequency.value = 72;

      this.engineOsc1.connect(this.engineFilter);
      this.engineOsc2.connect(this.engineFilter);
      this.engineFilter.connect(this.engineGain);
      this.engineGain.connect(this.masterGain);
      this.engineOsc1.start();
      this.engineOsc2.start();

      // 雨声粉红滤波白噪通道
      const bufSize = ctx.sampleRate * 2;
      const noiseBuf = ctx.createBuffer(1, bufSize, ctx.sampleRate);
      const data = noiseBuf.getChannelData(0);
      for (let i = 0; i < bufSize; i++) {
        data[i] = (Math.random() * 2 - 1) * 0.35;
      }
      const noiseSrc = ctx.createBufferSource();
      noiseSrc.buffer = noiseBuf;
      noiseSrc.loop = true;

      const rainFilter = ctx.createBiquadFilter();
      rainFilter.type = 'bandpass';
      rainFilter.frequency.value = 1150;
      rainFilter.Q.value = 0.7;

      this.rainNoiseGain = ctx.createGain();
      this.rainNoiseGain.gain.value = 0.0;

      noiseSrc.connect(rainFilter);
      rainFilter.connect(this.rainNoiseGain);
      this.rainNoiseGain.connect(this.masterGain);
      noiseSrc.start();
    } catch {
      // 浏览器禁用音频上下文时静默降级
    }
  }

  public setWeather(next: WeatherKind) {
    this.weather = next;
    this.rainPoints.visible = next === 'rain';
    this.rainMat.opacity = next === 'rain' ? 0.58 : 0.0;
  }

  public cycleWeather(): WeatherKind {
    const order: WeatherKind[] = ['clear', 'drizzle', 'rain'];
    const next = order[(order.indexOf(this.weather) + 1) % order.length];
    this.setWeather(next);
    return next;
  }

  public toggleMute(): boolean {
    this.ensureAudioContext();
    this.soundMuted = !this.soundMuted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.soundMuted ? 0 : 0.32, this.ctx.currentTime, 0.05);
    }
    return this.soundMuted;
  }

  public toggleRadio(): boolean {
    this.ensureAudioContext();
    this.radioPlaying = !this.radioPlaying;
    return this.radioPlaying;
  }

  /**
   * 播放清脆单机交互音效（金币奖励 / 乘客上车 / 街头南音五声音阶彩蛋）
   */
  public playChime(kind: 'coin' | 'pickup' | 'nanyin') {
    this.ensureAudioContext();
    if (!this.ctx || !this.masterGain || this.soundMuted) return;

    const notes =
      kind === 'nanyin'
        ? [261.63, 293.66, 329.63, 392.0, 440.0, 523.25, 440.0, 392.0] // 宫商角徵羽闽南古韵
        : kind === 'pickup'
        ? [392.0, 523.25]
        : [523.25, 659.25, 783.99];

    const now = this.ctx.currentTime;
    const stepSec = kind === 'nanyin' ? 0.24 : 0.09;
    notes.forEach((freq, idx) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = kind === 'nanyin' ? 'sine' : 'triangle';
      osc.frequency.setValueAtTime(freq, now + idx * stepSec);
      g.gain.setValueAtTime(0.001, now + idx * stepSec);
      g.gain.exponentialRampToValueAtTime(0.22, now + idx * stepSec + 0.02);
      g.gain.exponentialRampToValueAtTime(0.001, now + idx * stepSec + stepSec * 1.4);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(now + idx * stepSec);
      osc.stop(now + idx * stepSec + stepSec * 1.5);
    });
  }

  public update(
    dt: number,
    cameraPos: THREE.Vector3,
    vehicleKind: 'walk' | 'scooter' | 'xiaobai' | 'car' | 'tank' | 'warship',
    speedKmh: number,
    gearLabel: string
  ) {
    // 1. 雨天 3D 雨滴跟随相机高速下落
    if (this.weather === 'rain') {
      this.rainPoints.visible = true;
      const posAttr = this.rainPoints.geometry.attributes.position as THREE.BufferAttribute;
      const fall = 36 * dt;
      for (let i = 0; i < this.rainCount; i++) {
        let y = posAttr.getY(i) - fall;
        let x = posAttr.getX(i) - 3.5 * dt;
        if (y < -4) {
          y = 40;
          x = (Math.random() - 0.5) * 95;
        }
        posAttr.setXY(i, x, y);
      }
      posAttr.needsUpdate = true;
      this.rainGroup.position.set(cameraPos.x, Math.max(0, cameraPos.y - 12), cameraPos.z);
    }

    // 2. 动态引擎换挡转速声浪与雨声更新
    if (this.ctx && this.ctx.state === 'running' && !this.soundMuted) {
      const now = this.ctx.currentTime;
      if (gearLabel !== this.lastGear) {
        this.lastGear = gearLabel;
        if (speedKmh > 15) this.shiftDipTimer = 0.16; // 升挡瞬间回火转速微降
      }
      if (this.shiftDipTimer > 0) this.shiftDipTimer = Math.max(0, this.shiftDipTimer - dt);

      const inMotor = vehicleKind === 'car' || vehicleKind === 'tank' || vehicleKind === 'scooter' || vehicleKind === 'xiaobai';
      if (inMotor && this.engineOsc1 && this.engineOsc2 && this.engineFilter && this.engineGain) {
        // 计算当前挡位内的模拟转速比 (0..1)
        const gearIdx = gearLabel.startsWith('D') ? Math.max(1, Number(gearLabel.slice(1)) || 1) : 1;
        const gearSpan = 30;
        const inGearSpeed = Math.max(0, speedKmh - (gearIdx - 1) * 24);
        const rpmNorm = Math.min(1, inGearSpeed / gearSpan) * (this.shiftDipTimer > 0 ? 0.68 : 1.0);

        const baseHz = vehicleKind === 'scooter' || vehicleKind === 'xiaobai' ? 88 : 44;
        const maxAddHz = vehicleKind === 'car' ? 105 : 65;
        const targetHz = baseHz + rpmNorm * maxAddHz + speedKmh * 0.24;

        this.engineOsc1.frequency.setTargetAtTime(targetHz, now, 0.04);
        this.engineOsc2.frequency.setTargetAtTime(targetHz * 1.505, now, 0.04);
        this.engineFilter.frequency.setTargetAtTime(160 + rpmNorm * 680 + speedKmh * 3.2, now, 0.05);
        const vol = speedKmh > 1 ? 0.16 + Math.min(0.16, speedKmh * 0.0012) : 0.045;
        this.engineGain.gain.setTargetAtTime(vol, now, 0.06);
      } else if (this.engineGain) {
        this.engineGain.gain.setTargetAtTime(0.0, now, 0.08);
      }

      if (this.rainNoiseGain) {
        const rainVol = this.weather === 'rain' ? 0.20 : this.weather === 'drizzle' ? 0.03 : 0.0;
        this.rainNoiseGain.gain.setTargetAtTime(rainVol, now, 0.2);
      }

      // 3. 车载「刺桐夜航电台 FM90.4」轻柔闽南五声合成器律动
      if (this.radioPlaying && this.masterGain) {
        this.radioTimer -= dt;
        if (this.radioTimer <= 0) {
          this.radioTimer = 0.42;
          const scale = [261.63, 293.66, 329.63, 392.0, 440.0, 523.25, 587.33, 440.0];
          const freq = scale[this.radioStep % scale.length];
          this.radioStep++;
          const osc = this.ctx.createOscillator();
          const g = this.ctx.createGain();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(freq, now);
          g.gain.setValueAtTime(0.001, now);
          g.gain.exponentialRampToValueAtTime(0.085, now + 0.04);
          g.gain.exponentialRampToValueAtTime(0.001, now + 0.38);
          osc.connect(g);
          g.connect(this.masterGain);
          osc.start(now);
          osc.stop(now + 0.4);
        }
      }
    }
  }

  public dispose() {
    window.removeEventListener('pointerdown', this.unlockAudioOnce);
    window.removeEventListener('keydown', this.unlockAudioOnce);
    this.rainPoints.geometry.dispose();
    this.rainMat.dispose();
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
  }
}
