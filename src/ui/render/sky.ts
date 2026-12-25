/**
 * Full-screen WebGL sky: cobalt-to-haze gradient, sun bloom and two layers of
 * drifting fbm clouds with cursor parallax. One quad, one fragment shader;
 * falls back to a CSS gradient if WebGL is unavailable.
 */
const VERT = `attribute vec2 p; void main(){ gl_Position = vec4(p,0.,1.); }`;

const FRAG = `
precision mediump float;
uniform vec2 uRes;
uniform float uTime;
uniform vec2 uPar;
uniform float uMood;   // 0 = attract/daylight, 1 = drill focus (deeper sky)
uniform float uWarm;   // 0..1 golden hour on results
uniform float uFlash;  // hit flash
float hash(vec2 p){ p = fract(p*vec2(123.34, 456.21)); p += dot(p, p+45.32); return fract(p.x*p.y); }
float noise(vec2 p){ vec2 i=floor(p), f=fract(p); vec2 u=f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1,0)),u.x), mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),u.x), u.y); }
float fbm(vec2 p){ float v=0., a=.5; mat2 m=mat2(1.6,1.2,-1.2,1.6); for(int i=0;i<4;i++){ v+=a*noise(p); p=m*p; a*=.5; } return v; }
void main(){
  vec2 uv = gl_FragCoord.xy / uRes;
  float asp = uRes.x / uRes.y;
  vec2 q = vec2(uv.x*asp, uv.y);
  // sky gradient
  vec3 top = mix(vec3(.035,.13,.36), vec3(.02,.07,.2), uMood);
  vec3 mid = mix(vec3(.13,.47,.95), vec3(.07,.27,.62), uMood);
  vec3 low = mix(vec3(.80,.91,1.), vec3(.42,.62,.86), uMood);
  vec3 col = mix(low, mid, smoothstep(.0,.55,uv.y));
  col = mix(col, top, smoothstep(.5,1.,uv.y));
  col = mix(col, col*vec3(1.18,.92,.78)+vec3(.12,.05,0.), uWarm*smoothstep(.75,.0,uv.y));
  // sun
  vec2 sun = vec2(.78*asp, .82);
  float d = length(q - sun);
  col += vec3(1.,.86,.62) * (.55*exp(-d*7.) + .18*exp(-d*2.2)) * (1.-.45*uMood);
  // clouds: far layer + near layer, parallax with cursor
  vec2 w = vec2(uTime*.012, 0.);
  float far = fbm(q*2.2 + w + uPar*.02);
  float near = fbm(q*3.6 + w*2.3 + vec2(0.,uTime*.004) + uPar*.06);
  float band = smoothstep(.95,.15,uv.y);
  float c1 = smoothstep(.5,.72,far) * band;
  float c2 = smoothstep(.52,.7,near) * smoothstep(.75,.0,uv.y);
  vec3 cloudLit = mix(vec3(1.,.98,.95), vec3(1.,.86,.72), uWarm);
  vec3 cloudShade = mix(vec3(.62,.74,.92), vec3(.3,.42,.66), uMood);
  col = mix(col, mix(cloudShade, cloudLit, smoothstep(.45,.85,far)), c1*.7*(1.-.35*uMood));
  col = mix(col, mix(cloudShade, cloudLit, smoothstep(.5,.95,near)), c2*.95*(1.-.3*uMood));
  // vignette + flash
  col *= 1. - .35*pow(length(uv-.5)*1.25, 2.2);
  col += vec3(1.,.55,.3) * uFlash * .12;
  // subtle grain (keeps big gradients from banding on cheap booth monitors)
  col += (hash(gl_FragCoord.xy + fract(uTime)) - .5) * .018;
  gl_FragColor = vec4(col, 1.);
}`;

export class Sky {
  private gl: WebGLRenderingContext | null;
  private prog: WebGLProgram | null = null;
  private u: Record<string, WebGLUniformLocation | null> = {};
  mood = 0;
  warm = 0;
  flash = 0;
  private moodTarget = 0;
  private warmTarget = 0;
  parallax = { x: 0, y: 0 };

  constructor(private readonly canvas: HTMLCanvasElement) {
    this.gl = canvas.getContext('webgl', { antialias: false, alpha: false, powerPreference: 'high-performance', preserveDrawingBuffer: false });
    if (!this.gl) {
      canvas.style.background = 'linear-gradient(#0b2f7a, #2f8cff 55%, #cfe9ff)';
      return;
    }
    this.init(this.gl);
  }

  get ok(): boolean {
    return !!this.gl && !!this.prog;
  }

  setMood(mood: number, warm: number): void {
    this.moodTarget = mood;
    this.warmTarget = warm;
  }

  resize(w: number, h: number, dpr: number): void {
    // The sky is soft: render at reduced resolution and let the GPU upscale.
    const k = Math.min(dpr, 1) * 0.75;
    this.canvas.width = Math.max(1, Math.round(w * k));
    this.canvas.height = Math.max(1, Math.round(h * k));
  }

  render(timeS: number, dtS: number): void {
    const gl = this.gl;
    if (!gl || !this.prog) return;
    const dt = Number.isFinite(dtS) ? Math.min(0.1, Math.max(0, dtS)) : 0;
    const k = 1 - Math.exp(-dt * 3);
    const c01 = (x: number) => (Number.isFinite(x) ? Math.min(1, Math.max(0, x)) : 0);
    this.mood = c01(this.mood + (this.moodTarget - this.mood) * k);
    this.warm = c01(this.warm + (this.warmTarget - this.warm) * k);
    this.flash = c01(this.flash * Math.exp(-dt * 9));
    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    gl.uniform2f(this.u.uRes!, this.canvas.width, this.canvas.height);
    gl.uniform1f(this.u.uTime!, timeS);
    gl.uniform2f(this.u.uPar!, this.parallax.x, this.parallax.y);
    gl.uniform1f(this.u.uMood!, this.mood);
    gl.uniform1f(this.u.uWarm!, this.warm);
    gl.uniform1f(this.u.uFlash!, this.flash);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  private init(gl: WebGLRenderingContext): void {
    const sh = (type: number, src: string) => {
      const s = gl.createShader(type)!;
      gl.shaderSource(s, src);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) ?? 'shader');
      return s;
    };
    try {
      const p = gl.createProgram()!;
      gl.attachShader(p, sh(gl.VERTEX_SHADER, VERT));
      gl.attachShader(p, sh(gl.FRAGMENT_SHADER, FRAG));
      gl.linkProgram(p);
      gl.useProgram(p);
      const buf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
      const loc = gl.getAttribLocation(p, 'p');
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
      for (const n of ['uRes', 'uTime', 'uPar', 'uMood', 'uWarm', 'uFlash']) this.u[n] = gl.getUniformLocation(p, n);
      this.prog = p;
    } catch {
      this.prog = null;
      this.canvas.style.background = 'linear-gradient(#0b2f7a, #2f8cff 55%, #cfe9ff)';
    }
  }
}
