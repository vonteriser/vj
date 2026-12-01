import { FrameState, Renderer, SCENE_INDEX } from "./params";
import { POST_FRAG, SCENE_FRAG, VERT } from "./shaders";
import { makeTextCanvas } from "./text";

export interface GPUProbe {
  available: boolean;
  webgl2: boolean;
  renderer: string;
  software: boolean;
}

let probed: GPUProbe | null = null;

export function probeGPU(): GPUProbe {
  if (probed) return probed;
  const none: GPUProbe = { available: false, webgl2: false, renderer: "none", software: false };
  try {
    const c = document.createElement("canvas");
    let gl = c.getContext("webgl2") as WebGLRenderingContext | null;
    const webgl2 = !!gl;
    if (!gl) gl = (c.getContext("webgl") || c.getContext("experimental-webgl")) as WebGLRenderingContext | null;
    if (!gl) {
      probed = none;
      return none;
    }
    const ext = gl.getExtension("WEBGL_debug_renderer_info");
    const renderer = String(ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER));
    const software = /swiftshader|llvmpipe|softpipe|software|basic render/i.test(renderer);
    gl.getExtension("WEBGL_lose_context")?.loseContext();
    probed = { available: true, webgl2, renderer, software };
    return probed;
  } catch {
    probed = none;
    return none;
  }
}

interface Prog {
  p: WebGLProgram;
  u: Record<string, WebGLUniformLocation | null>;
}

export class GPURenderer implements Renderer {
  kind = "gpu" as const;
  info = "";
  lost = false;

  private gl: WebGLRenderingContext;
  private scn: Prog;
  private post: Prog;
  private fbo: WebGLFramebuffer;
  private tex: WebGLTexture;
  private txt: WebGLTexture;
  private sw = 0;
  private sh = 0;
  private lastText = "\u0000";
  private hasText = false;
  private onLost = (e: Event) => {
    e.preventDefault();
    this.lost = true;
  };

  constructor(private canvas: HTMLCanvasElement) {
    const opts: WebGLContextAttributes = {
      antialias: false,
      alpha: false,
      depth: false,
      stencil: false,
      preserveDrawingBuffer: true,
      powerPreference: "high-performance",
    };
    const gl = (canvas.getContext("webgl2", opts) || canvas.getContext("webgl", opts)) as WebGLRenderingContext | null;
    if (!gl) throw new Error("WebGL is not available");
    this.gl = gl;
    canvas.addEventListener("webglcontextlost", this.onLost as EventListener);
    const ext = gl.getExtension("WEBGL_debug_renderer_info");
    this.info = String(ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER));

    this.scn = this.program(VERT, SCENE_FRAG);
    this.post = this.program(VERT, POST_FRAG);

    const buf = gl.createBuffer()!;
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

    this.tex = gl.createTexture()!;
    this.txt = gl.createTexture()!;
    this.fbo = gl.createFramebuffer()!;
    gl.bindTexture(gl.TEXTURE_2D, this.txt);
    this.setupTex();
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
  }

  private setupTex() {
    const gl = this.gl;
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  }

  private program(vs: string, fs: string): Prog {
    const gl = this.gl;
    const compile = (type: number, src: string) => {
      const s = gl.createShader(type)!;
      gl.shaderSource(s, src);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
        throw new Error("Shader error: " + gl.getShaderInfoLog(s));
      }
      return s;
    };
    const p = gl.createProgram()!;
    gl.attachShader(p, compile(gl.VERTEX_SHADER, vs));
    gl.attachShader(p, compile(gl.FRAGMENT_SHADER, fs));
    gl.bindAttribLocation(p, 0, "p");
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error("Link error: " + gl.getProgramInfoLog(p));
    const u: Record<string, WebGLUniformLocation | null> = {};
    const re = /uniform\s+\w+\s+([^;]+);/g;
    let m: RegExpExecArray | null;
    while ((m = re.exec(fs))) {
      for (const n of m[1].split(",")) {
        const name = n.trim();
        u[name] = gl.getUniformLocation(p, name);
      }
    }
    return { p, u };
  }

  resize(cw: number, ch: number, q: number) {
    const gl = this.gl;
    if (this.canvas.width !== cw || this.canvas.height !== ch) {
      this.canvas.width = cw;
      this.canvas.height = ch;
    }
    const sw = Math.max(2, Math.round(cw * q));
    const sh = Math.max(2, Math.round(ch * q));
    if (sw === this.sw && sh === this.sh) return;
    this.sw = sw;
    this.sh = sh;
    gl.bindTexture(gl.TEXTURE_2D, this.tex);
    this.setupTex();
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, sw, sh, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.tex, 0);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }

  private updateText(text: string) {
    if (text === this.lastText) return;
    this.lastText = text;
    const c = makeTextCanvas(text);
    this.hasText = !!c;
    if (!c) return;
    const gl = this.gl;
    gl.bindTexture(gl.TEXTURE_2D, this.txt);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
  }

  render(f: FrameState) {
    if (this.lost || this.sw === 0) return;
    const gl = this.gl;
    const L = f.look;
    this.updateText(L.text);

    // pass 1: scene -> offscreen texture
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo);
    gl.viewport(0, 0, this.sw, this.sh);
    let s = this.scn;
    gl.useProgram(s.p);
    gl.uniform2f(s.u.uRes, this.sw, this.sh);
    gl.uniform1f(s.u.uTime, f.time);
    gl.uniform1f(s.u.uBeat, f.beat);
    gl.uniform1f(s.u.uKick, f.kick);
    gl.uniform1f(s.u.uBass, f.bass);
    gl.uniform1f(s.u.uMid, f.mid);
    gl.uniform1f(s.u.uHigh, f.high);
    gl.uniform1f(s.u.uScale, L.scale);
    gl.uniform1f(s.u.uInt, L.intensity);
    gl.uniform1f(s.u.uScene, SCENE_INDEX[L.scene]);
    gl.uniform3fv(s.u.uC1, L.colors[0]);
    gl.uniform3fv(s.u.uC2, L.colors[1]);
    gl.uniform3fv(s.u.uC3, L.colors[2]);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

    // pass 2: post effects -> screen
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    s = this.post;
    gl.useProgram(s.p);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.tex);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, this.txt);
    gl.uniform1i(s.u.uScn, 0);
    gl.uniform1i(s.u.uTxt, 1);
    gl.uniform2f(s.u.uRes, this.canvas.width, this.canvas.height);
    gl.uniform1f(s.u.uTime, f.time);
    gl.uniform1f(s.u.uKick, f.kick);
    gl.uniform1f(s.u.uBass, f.bass);
    gl.uniform1f(s.u.uSym, L.symmetry);
    gl.uniform1f(s.u.uWarp, L.warp);
    gl.uniform1f(s.u.uGlitch, L.glitch);
    gl.uniform1f(s.u.uRgb, L.rgb);
    gl.uniform1f(s.u.uBloom, L.bloom);
    gl.uniform1f(s.u.uPix, L.pixel);
    gl.uniform1f(s.u.uStrobe, L.strobe);
    gl.uniform1f(s.u.uBlack, f.black);
    gl.uniform1f(s.u.uTrans, f.trans);
    gl.uniform1f(s.u.uFlash, f.flash);
    gl.uniform1f(s.u.uHasText, this.hasText ? 1 : 0);
    const tc = L.colors[0];
    gl.uniform3f(s.u.uTextCol, tc[0], tc[1], tc[2]);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    gl.activeTexture(gl.TEXTURE0);
  }

  dispose() {
    this.canvas.removeEventListener("webglcontextlost", this.onLost as EventListener);
    try {
      this.gl.getExtension("WEBGL_lose_context")?.loseContext();
    } catch {
      /* ignore */
    }
  }
}
