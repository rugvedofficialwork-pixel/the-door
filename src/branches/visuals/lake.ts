/**
 * The underground lake, as a full-screen wet-glass layer (26 Nov, after the author's reference): you are seen through
 * moving water. The camera picture is bent by a liquid surface that covers the whole screen, mostly dark, with glossy
 * white highlights where the surface curves towards the light, like melted glass over a photograph.
 *
 *   drops    each drop sends rings out across the glass, fading
 *   churn    0 to 1: how disturbed the water is: stronger bending, choppier streaks, more highlights
 *   reflect  0 to 1: how clearly you show through it (still water: clearer)
 *   lights   points of light (the cave lighting up) seen through the water, as soft wavering glows
 *
 * `horizon` is kept for the effects that place things relative to it; the water itself now covers everything.
 */
import { lazyShader, type ShaderCanvas } from './shader';
import { getEngine } from '../../audio/spatial';

const MAX_DROPS = 8;
const MAX_LIGHTS = 24;

const WATER = `precision highp float;
varying vec2 uv;
uniform sampler2D tex;
uniform float t; uniform float churn; uniform float reflect; uniform float vis; uniform float aspect;
uniform float hasTex;
uniform float shade; // (26 Nov) 0 .. 1: how far the room behind is darkened (the cave lighting up needs the dark)
uniform vec3 hand; // the hand in the water: x, y (0 to 1 of the screen), strength
uniform vec3 pulse; // the glowing ripple from your palm: x, y, its age in seconds (below 0: none)
uniform float vox; uniform float voy; uniform float vdw; uniform float vdh;
uniform vec3 drops[${MAX_DROPS}];
uniform vec3 lights[${MAX_LIGHTS}];
// smooth value noise for the water: quintic easing (no flat bands at the cell edges, so no grid in the light),
// and each octave turned, so nothing lines up
float sq(float v){ return v * v; }
float lhash(vec2 p){ p = fract(p * vec2(0.1031, 0.1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
float lnoise(vec2 p){
  vec2 i = floor(p), f = fract(p); vec2 u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  return mix(mix(lhash(i), lhash(i + vec2(1.0, 0.0)), u.x), mix(lhash(i + vec2(0.0, 1.0)), lhash(i + vec2(1.0, 1.0)), u.x), u.y);
}
float fbm(vec2 p){ float s = 0.0, a = 0.5; mat2 m = mat2(1.6, 1.2, -1.2, 1.6); for (int i = 0; i < 4; i++){ s += a * lnoise(p); p = m * p + vec2(1.7, 9.2); a *= 0.5; } return s; }
// the liquid's height at a point of the screen (x across, y down; both 0 to 1)
// (26 Nov, the author's note) your palm gently disperses the filter: the water's pattern is pushed outward from it
// (as hand.z eases in, so it spreads out slowly), and near it the bending and the shine thin away (see main)
vec2 deform(vec2 p){
  if (hand.z <= 0.0) return p;
  vec2 d = (p - hand.xy) * vec2(aspect, 1.0);
  float r = length(d);
  float push = hand.z * 0.07 * exp(-r * r / 0.05) * smoothstep(0.0, 0.08, r); // none at the very centre: no pinch
  return p - normalize(d + 1e-5) / vec2(aspect, 1.0) * push;
}
float calmAt(vec2 p){
  vec2 d = (p - hand.xy) * vec2(aspect, 1.0);
  return hand.z * exp(-dot(d, d) / 0.035);
}
float height(vec2 p){
  p = deform(p);
  vec2 q = vec2(p.x * aspect, p.y);
  // slow, warped flowing streaks (domain-warped noise): the melted-glass look
  vec2 w = vec2(fbm(q * 2.2 + vec2(t * 0.05, -t * 0.04)), fbm(q * 2.2 + vec2(5.2, 1.3) - t * 0.045));
  float hgt = (fbm(q * 3.0 + w * 1.8 + vec2(0.0, t * 0.06)) - 0.5) * (0.22 + 0.3 * churn);
  // finer ripples riding on it, stronger as it churns
  hgt += (fbm(q * 9.0 + w * 2.0 - vec2(t * 0.25, t * 0.18)) - 0.5) * (0.02 + 0.1 * churn);
  // the rings from each drop
  for (int i = 0; i < ${MAX_DROPS}; i++){
    vec3 d = drops[i];
    if (d.z < 0.0 || d.z > 9.0) continue;
    float r = length((p - d.xy) * vec2(aspect, 1.0));
    float front = d.z * 0.08; // (26 Nov: half the speed)
    float env = exp(-sq((r - front) / 0.05)) * exp(-d.z * 0.4);
    hgt += sin((r - front) * 90.0) * env * 0.12;
  }
  // the glowing ripple's swell, bending the picture as it passes
  if (pulse.z >= 0.0) {
    float r = length((p - pulse.xy) * vec2(aspect, 1.0)), front = pulse.z * 0.3;
    hgt += sin((r - front) * 40.0) * exp(-sq((r - front) / 0.06)) * exp(-pulse.z * 0.3) * 0.08;
  }
  return hgt;
}
void main(){
  vec2 p = vec2(uv.x, 1.0 - uv.y);
  float e = 0.0025;
  float h0 = height(p);
  vec2 grad = vec2(height(p + vec2(e, 0.0)) - h0, height(p + vec2(0.0, e)) - h0) / e;
  // the surface normal, and the light from above left
  vec3 n = normalize(vec3(-grad * 0.09, 1.0));
  vec3 L = normalize(vec3(-0.45, -0.55, 0.7));
  float diff = clamp(dot(n, L), 0.0, 1.0);
  vec3 hv = normalize(L + vec3(0.0, 0.0, 1.0));
  float spec = pow(clamp(dot(n, hv), 0.0, 1.0), 60.0);
  // what is behind the glass: the camera picture, bent by the surface
  float clear = 1.0 - 0.85 * calmAt(p); // round your palm the filter thins away
  vec2 bent = p + grad * (0.004 + 0.008 * churn) * clear; // bent, but you stay recognisable
  vec3 img = vec3(0.0);
  if (hasTex > 0.5) {
    vec2 tv = vec2(1.0 - (bent.x - vox) / vdw, (bent.y - voy) / vdh);
    if (tv.x > 0.0 && tv.x < 1.0 && tv.y > 0.0 && tv.y < 1.0) img = texture2D(tex, tv).rgb;
  }
  // dark and warm, with more contrast: the shadows fall to black
  float lum = dot(img, vec3(0.3, 0.59, 0.11));
  img = mix(vec3(lum), img, 0.75) * vec3(1.0, 0.93, 0.85);
  img = pow(img, vec3(1.15)) * (0.6 + 0.55 * reflect) * (0.85 + 0.3 * diff) * (1.0 - shade);
  vec3 col = img + vec3(0.01, 0.015, 0.018);
  // the lights, seen through the water
  for (int i = 0; i < ${MAX_LIGHTS}; i++){
    vec3 l = lights[i];
    if (l.z <= 0.0) continue;
    vec2 dd = (bent - l.xy) * vec2(aspect, 1.0);
    col += vec3(1.0, 0.8, 0.5) * exp(-dot(dd, dd) / 0.0015) * l.z * 0.9;
  }
  // the glowing ripple: a soft blue ring of light going out through the whole lake, a fainter one behind it
  if (pulse.z >= 0.0) {
    float r = length((p - pulse.xy) * vec2(aspect, 1.0)), front = pulse.z * 0.3, fade = exp(-pulse.z * 0.32) * smoothstep(0.0, 0.4, pulse.z);
    float ring = exp(-sq((r - front) / 0.022)) * 0.7 + exp(-sq((r - front) / 0.1)) * 0.22
               + exp(-sq((r - front + 0.09) / 0.02)) * 0.3;
    col += vec3(0.32, 0.62, 1.0) * ring * fade;
  }
  // glossy highlights on the curves of the liquid, brighter where there is light behind
  float edge = smoothstep(0.5, 3.0, length(grad));
  col += vec3(0.95, 0.97, 1.0) * (spec * (0.55 + 0.9 * churn) + edge * 0.05) * (0.45 + 0.8 * lum) * clear;
  gl_FragColor = vec4(col * vis, vis);
}`;
const waterGL = lazyShader(WATER, 640, 400);

export class Lake {
  /** The waterline, 0 to 1 of the screen height. */
  horizon = 0.62;
  /** 0 calm .. 1 churning (set by the acceptance effect; a little by default). */
  churn = 0.06;
  /** How much the surface reflects the picture above (0 to 1). */
  reflect = 0.2;
  /** Overall visibility (fades in and out). */
  vis = 0;
  private visTarget = 1;
  private drops: { x: number; y: number; at: number }[] = [];
  /** Lights above the water to reflect (x, y as 0 to 1 of the screen, strength). */
  lights: { x: number; y: number; a: number }[] = [];
  /** The hand in the water (the water gives a little round it), or null. */
  hand: { x: number; y: number; k: number } | null = null;
  private handK = 0;
  private nextDrip = performance.now() + 2000;
  private lastT = performance.now();
  /** Drops fall by themselves now and then (the cave's dripping), more often while it churns. */
  dripping = true;
  /** (26 Nov) The gap between drops (ms, from .. to) when set; else it follows the churn. */
  dripMs: [number, number] | null = null;
  /** (26 Nov) 0 .. 1: the room seen through the water, darkened this much (a very dark veil for the cave's lights). */
  shade = 0;
  private shadeK = 0;

  /** A drop lands at x (0 to 1 across), y (0 near the top of the water .. 1 near the bottom of the screen). */
  drop(x = 0.2 + Math.random() * 0.6, y = 0.15 + Math.random() * 0.5, big = false): void {
    this.drops.push({ x, y: 0.15 + y * 0.7, at: performance.now() });
    // and its sound, where it lands (every ripple you see is heard; `big`: the first drop, clearer and closer)
    try { getEngine()?.cueControl('br.lake.water', 'drop', { x, y, big }); } catch { /* no sound running */ }
    if (this.drops.length > MAX_DROPS) this.drops.shift();
  }
  private pulseAt: { x: number; y: number; at: number } | null = null;
  /** (26 Nov) calm: a blue glowing ripple sent out through the whole lake from (x, y), as the water settles. */
  pulse(x: number, y: number): void {
    this.pulseAt = { x, y, at: performance.now() };
    try { getEngine()?.cueControl('br.lake.water', 'pulse', { x, y }); } catch { /* no sound running */ }
  }
  show(on: boolean): void { this.visTarget = on ? 1 : 0; }
  get done(): boolean { return this.visTarget === 0 && this.vis < 0.01; }

  draw(g: CanvasRenderingContext2D, w: number, h: number, now: number): void {
    const dt = Math.min(80, now - this.lastT); this.lastT = now;
    this.vis += (this.visTarget - this.vis) * (1 - Math.exp(-dt / 1500));
    if (this.vis < 0.005) return;
    if (this.dripping && now > this.nextDrip) {
      this.drop();
      this.nextDrip = now + (this.dripMs ? this.dripMs[0] + Math.random() * (this.dripMs[1] - this.dripMs[0]) : this.churn > 0.3 ? 900 + Math.random() * 1100 : 3000 + Math.random() * 4500); // fewer while it churns (26 Nov: it was too busy)
    }
    const sh: ShaderCanvas | null = waterGL();
    if (!sh) {
      // without WebGL: a plain dark veil over everything
      g.fillStyle = `rgba(4,8,10,${0.8 * this.vis})`; g.fillRect(0, 0, w, h);
      return;
    }
    // where the camera image sits on screen (object-fit: cover), as fractions of the screen
    const v = document.getElementById('video') as HTMLVideoElement | null;
    const vw = v?.videoWidth || 640, vh = v?.videoHeight || 480;
    const sc = Math.max(w / vw, h / vh), dw = vw * sc, dh = vh * sc;
    const hasTex = v && v.readyState >= 2 ? sh.texture(v) : false;
    const d = new Float32Array(MAX_DROPS * 3).fill(-1);
    this.drops.forEach((p, i) => { d[i * 3] = p.x; d[i * 3 + 1] = p.y; d[i * 3 + 2] = (now - p.at) / 1000; });
    this.drops = this.drops.filter((p) => now - p.at < 9000);
    const L = new Float32Array(MAX_LIGHTS * 3);
    this.lights.slice(0, MAX_LIGHTS).forEach((l, i) => { L[i * 3] = l.x; L[i * 3 + 1] = l.y; L[i * 3 + 2] = l.a; });
    const img = sh.render({
      t: now / 2000 /* (26 Nov) the water moves at half the speed */, churn: this.churn, reflect: this.reflect, vis: this.vis, aspect: w / Math.max(1, h),
      hasTex: hasTex ? 1 : 0,
      shade: (this.shadeK += (this.shade - this.shadeK) * (1 - Math.exp(-dt / 1500))),
      hand: new Float32Array([this.hand?.x ?? 0.5, this.hand?.y ?? 0.5, (this.handK += ((this.hand ? this.hand.k : 0) - this.handK) * (1 - Math.exp(-dt / 1200)))]),
      vox: (w - dw) / 2 / w, voy: (h - dh) / 2 / h, vdw: dw / w, vdh: dh / h,
      drops: d, lights: L,
      pulse: new Float32Array(this.pulseAt && now - this.pulseAt.at < 9000 ? [this.pulseAt.x, this.pulseAt.y, (now - this.pulseAt.at) / 1000] : [0.5, 0.5, -1]),
    });
    g.drawImage(img, 0, 0, w, h);
  }
}

/** The one lake (the cave route places it; the cave words' effects work its water). */
export const theLake = new Lake();
