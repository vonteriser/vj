// GLSL ES 1.00 shaders (work on WebGL1 and WebGL2)

export const VERT = `
attribute vec2 p;
varying vec2 vUv;
void main(){ vUv = p*0.5+0.5; gl_Position = vec4(p,0.0,1.0); }
`;

export const SCENE_FRAG = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
uniform vec2 uRes;
uniform float uTime, uBeat, uKick, uBass, uMid, uHigh, uScale, uInt, uScene;
uniform vec3 uC1, uC2, uC3;

#define PI 3.14159265

float hash(vec2 p){ p = fract(p*vec2(123.34,456.21)); p += dot(p,p+45.32); return fract(p.x*p.y); }
vec2 hash2(vec2 p){ return vec2(hash(p), hash(p+19.19)); }
mat2 rot(float a){ float c=cos(a), s=sin(a); return mat2(c,-s,s,c); }

vec3 pal(float t){
  t = fract(t)*3.0;
  float k = floor(t);
  float f = smoothstep(0.0,1.0,t-k);
  if(k<0.5) return mix(uC1,uC2,f);
  if(k<1.5) return mix(uC2,uC3,f);
  return mix(uC3,uC1,f);
}

// ---------- 0: tunnel ----------
vec3 sTunnel(vec2 uv){
  uv *= uScale;
  uv *= rot(uTime*0.12);
  float a = atan(uv.y,uv.x);
  float r = length(uv);
  float n = 6.0;
  float sec = 6.28318/n;
  float am = mod(a,sec)-sec*0.5;
  float rp = r*cos(am)/cos(sec*0.5);
  float z = 1.0/(rp+0.04);
  float depth = z*0.55 + uTime*1.1;
  float band = smoothstep(0.82,1.0,0.5+0.5*sin(depth*6.28318));
  float e = 0.5-abs(am)/sec;
  float spoke = smoothstep(0.05,0.0,e);
  float fog = smoothstep(0.0,0.35,rp);
  vec3 col = pal(depth*0.06+uTime*0.05)*(band*1.3 + spoke*(0.7+0.5*sin(depth*3.0)) + 0.12*fog);
  col *= fog*(1.0+uKick*1.2);
  col += pal(0.4+uTime*0.05)*0.04/(rp+0.03)*(0.6+uBass*1.4);
  return col;
}

// ---------- 1: plasma ----------
vec3 sPlasma(vec2 uv){
  vec2 p = uv*3.0*uScale;
  float t = uTime*0.5;
  for(int i=0;i<4;i++){
    float fi = float(i)+1.0;
    p += vec2(sin(p.y*0.55*fi + t*fi*0.5 + fi), cos(p.x*0.5*fi - t*0.7*fi))*0.55/fi*(1.0+uBass*0.5);
  }
  float v = sin(p.x*1.1)+sin(p.y*1.3)+sin((p.x+p.y)*0.8)+sin(length(p)*1.2-t*2.0);
  v *= 0.25;
  vec3 col = pal(v*0.6+0.5+t*0.1);
  float b = 0.5+0.5*sin(v*5.0+t);
  col *= 0.4+0.6*b*b;
  col += pal(v+0.3)*pow(1.0-abs(sin(v*6.0)),8.0)*0.35;
  col *= 0.8+uKick*0.4;
  return col;
}

// ---------- 2: julia fractal ----------
vec3 sFractal(vec2 uv){
  float t = uTime*0.25;
  vec2 z = uv*1.7*uScale;
  z *= rot(t*0.3);
  vec2 c = 0.7885*vec2(cos(t),sin(t))*(1.0+0.03*uBass);
  float it = 0.0;
  float trap = 10.0;
  float trap2 = 10.0;
  for(int i=0;i<60;i++){
    z = vec2(z.x*z.x-z.y*z.y, 2.0*z.x*z.y)+c;
    trap = min(trap, length(z));
    trap2 = min(trap2, min(abs(z.x),abs(z.y)));
    if(dot(z,z)>64.0) break;
    it += 1.0;
  }
  vec3 col;
  if(it>=59.5){
    col = pal(trap*0.8+0.2)*(0.25+0.6*exp(-trap2*3.0));
  } else {
    float sm = it - log2(max(log2(dot(z,z)),1e-3)) + 4.0;
    col = pal(sm*0.04+uTime*0.05)*(0.35+0.9*exp(-trap2*2.0));
    col *= 0.2+0.8*smoothstep(1.0,12.0,sm);
  }
  col += pal(0.7)*exp(-trap2*8.0)*0.8*(1.0+uKick);
  return col;
}

// ---------- 3: ripples ----------
vec3 sRipples(vec2 uv){
  uv *= uScale;
  vec3 col = vec3(0.0);
  float t = uTime;
  for(int i=0;i<4;i++){
    float fi = float(i);
    vec2 c = (i==0) ? vec2(0.0) : 0.55*vec2(sin(t*0.31+fi*2.1), cos(t*0.27+fi*1.3+1.0));
    float r = length(uv-c);
    float w = 0.5+0.5*sin(r*(14.0+fi*3.0) - t*(2.5+fi*0.4) - fi);
    float ring = smoothstep(0.88,1.0,w);
    col += pal(fi*0.22 + r*0.35 + t*0.04)*ring/(1.0+r*2.2);
    col += pal(fi*0.22+0.5)*0.03/(r+0.06);
  }
  float pr = abs(length(uv)-uBeat*1.5);
  col += pal(0.1+uBeat)*smoothstep(0.04,0.0,pr)*(1.0-uBeat)*1.6;
  return col*(1.0+uKick*0.6);
}

// ---------- 4: synthwave ----------
vec3 sSynth(vec2 uv){
  float hy = -0.02;
  vec2 p = uv;
  float t = uTime;
  vec3 col;
  if(p.y>hy){
    float h = p.y-hy;
    col = mix(uC1*0.9, uC3*0.12, smoothstep(0.0,0.7,h));
    vec2 sc = vec2(0.0,hy+0.28);
    float rad = 0.27*(1.0+uBass*0.08);
    float d = length(p-sc);
    float sun = smoothstep(rad,rad-0.006,d);
    float sy = clamp((p.y-sc.y+rad)/(2.0*rad),0.0,1.0);
    vec3 sunCol = mix(uC1,uC2,sy)*1.4;
    float gap = smoothstep(0.0,0.1,(sin(p.y*70.0-t*2.0)*0.5+0.5)-(1.0-sy)*0.85);
    sun *= gap;
    col = mix(col,sunCol,sun);
    col += uC1*0.25*exp(-d*3.0)*(1.0+uKick*0.5);
    col += uC2*0.35*exp(-h*14.0);
    float st = step(0.997,hash(floor(p*vec2(180.0,90.0))))*smoothstep(0.1,0.5,h);
    col += st*0.6;
  } else {
    float z = 1.0/(hy-p.y);
    vec2 g = vec2(p.x*z*1.2, z*1.4+t*1.6);
    vec2 f = abs(fract(g)-0.5);
    float w = min(0.03+z*0.008,0.2);
    float m = max(f.x,f.y);
    float line = smoothstep(0.5-w*2.0,0.5-w*0.5,m);
    col = uC3*0.08;
    col += mix(uC1,uC2,0.5+0.5*sin(g.y*0.3))*line*(1.0+uKick*1.2)*exp(-z*0.06)*1.4;
    col += uC2*0.3*exp(-(hy-p.y)*10.0);
  }
  return col;
}

// ---------- 5: blobs ----------
vec3 sBlobs(vec2 uv){
  uv *= uScale;
  float t = uTime*0.6;
  float f = 0.0;
  for(int i=0;i<8;i++){
    float fi = float(i);
    vec2 c = vec2(sin(t*(0.5+0.13*fi)+fi*2.1), cos(t*(0.43+0.11*fi)+fi*1.7))*vec2(0.65,0.4);
    float r = 0.085+0.03*sin(fi*1.9+t)+0.05*uBass;
    vec2 d = uv-c;
    f += r*r/(dot(d,d)+1e-4);
  }
  vec3 col = pal(0.6)*0.06 + pal(f*0.15)*0.08*f;
  float body = smoothstep(0.95,1.15,f);
  col = mix(col, pal(f*0.12+t*0.05+0.1)*(0.6+0.4*smoothstep(1.0,4.0,f)), body);
  col += pal(f*0.1+0.5)*exp(-abs(f-1.0)*5.0)*0.7;
  return col*(1.0+uKick*0.4);
}

// ---------- 6: voronoi ----------
vec3 sVoronoi(vec2 uv){
  vec2 p = uv*4.0*uScale;
  vec2 ip = floor(p);
  vec2 fp = fract(p);
  float md = 8.0;
  float md2 = 8.0;
  vec2 id = vec2(0.0);
  for(int y=-1;y<=1;y++){
    for(int x=-1;x<=1;x++){
      vec2 g = vec2(float(x),float(y));
      vec2 o = hash2(ip+g);
      o = 0.5+0.5*sin(uTime*0.8+6.2831*o);
      vec2 r = g+o-fp;
      float d = dot(r,r);
      if(d<md){ md2=md; md=d; id=ip+g; }
      else if(d<md2){ md2=d; }
    }
  }
  float hh = hash(id);
  float pulse = 0.3+0.7*pow(0.5+0.5*sin(uTime*2.0+hh*6.28318),2.0);
  vec3 col = pal(hh+uTime*0.05)*pulse*0.55*(1.0+uBass*0.8);
  float edge = sqrt(md2)-sqrt(md);
  col += pal(0.5+hh)*smoothstep(0.09,0.0,edge)*2.0*(1.0+uKick);
  col *= 0.7+0.5*smoothstep(0.7,0.0,sqrt(md));
  return col;
}

// ---------- 7: starfield ----------
vec3 sStars(vec2 uv){
  uv *= (1.0-uKick*0.08)*uScale;
  vec3 col = pal(0.7+uTime*0.01)*0.07*(0.6+0.4*sin(length(uv)*3.0-uTime*0.5)) + pal(0.2)*0.04/(length(uv)+0.2);
  for(int i=0;i<6;i++){
    float fi = float(i);
    float z = fract(fi/6.0 - uTime*0.12);
    float sc = mix(26.0,0.8,z);
    float fade = smoothstep(0.0,0.12,z)*smoothstep(1.0,0.75,z);
    vec2 q = uv*sc + fi*17.3;
    vec2 id = floor(q);
    vec2 gv = fract(q)-0.5;
    float n = hash(id+fi);
    vec2 off = (hash2(id+fi*3.0)-0.5)*0.6;
    float d = length(gv-off);
    float star = smoothstep(0.14,0.0,d)*step(0.55,n);
    float tw = 0.6+0.4*sin(uTime*3.0+n*30.0);
    col += pal(n+fi*0.1)*star*tw*fade*(1.0+z*2.0)*(1.0+uHigh*0.6);
    col += vec3(1.0)*smoothstep(0.04,0.0,d)*step(0.55,n)*fade*0.8;
  }
  return col;
}

// ---------- 8: waves ----------
vec3 sWaves(vec2 uv){
  uv.x *= uScale;
  vec3 col = vec3(0.0);
  for(int i=0;i<14;i++){
    float fi = float(i)/13.0;
    float y = (fi-0.5)*1.15;
    float w = sin(uv.x*(3.0+fi*4.0)+uTime*(1.0+fi*1.5))*0.08*(0.3+uBass*1.2)
            + sin(uv.x*9.0-uTime*1.7+fi*6.0)*0.04*(0.3+uMid)
            + sin(uv.x*23.0+uTime*2.0+fi*3.0)*0.015*(0.2+uHigh);
    w *= 1.3-abs(uv.x)*0.5;
    float d = abs(uv.y-y-w);
    col += pal(fi+uTime*0.05)*0.006/(d+0.006)*0.85;
  }
  col += pal(0.9)*0.04*(0.5+uKick);
  return col*(1.0+uKick*0.4);
}

// ---------- 9: lasers ----------
vec3 sLasers(vec2 uv){
  vec3 col = pal(0.5)*0.025;
  for(int i=0;i<10;i++){
    float fi = float(i);
    float dir = (mod(fi,2.0)<1.0) ? 1.0 : -1.0;
    vec2 o = vec2((fi/9.0-0.5)*1.9, -0.62*dir);
    float ang = sin(uTime*0.7+fi*1.3)*0.8 + sin(uBeat*6.28318+fi)*0.25*uKick;
    vec2 d = uv-o;
    float pa = atan(d.x, d.y*dir);
    float bd = pa-ang;
    float beam = exp(-bd*bd*4500.0);
    float haze = exp(-bd*bd*50.0)*0.09;
    float fall = 1.0/(1.0+length(d)*0.7);
    float flick = 0.55+0.45*step(0.5,fract(uBeat*2.0+fi*0.13)) ;
    col += pal(fi*0.1+uTime*0.04)*(beam*1.4*flick + haze)*fall*(0.8+uKick*0.8);
  }
  col += pal(0.2)*0.1*exp(-abs(uv.y+0.5)*4.0)*(0.5+uBass);
  return col;
}

void main(){
  vec2 uv = (gl_FragCoord.xy-0.5*uRes)/uRes.y;
  uv *= 1.0-uKick*0.03;
  vec3 col;
  if(uScene<0.5) col = sTunnel(uv);
  else if(uScene<1.5) col = sPlasma(uv);
  else if(uScene<2.5) col = sFractal(uv);
  else if(uScene<3.5) col = sRipples(uv);
  else if(uScene<4.5) col = sSynth(uv);
  else if(uScene<5.5) col = sBlobs(uv);
  else if(uScene<6.5) col = sVoronoi(uv);
  else if(uScene<7.5) col = sStars(uv);
  else if(uScene<8.5) col = sWaves(uv);
  else col = sLasers(uv);
  col *= uInt;
  col = 1.0-exp(-col*1.25);
  gl_FragColor = vec4(col,1.0);
}
`;

export const POST_FRAG = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
uniform sampler2D uScn;
uniform sampler2D uTxt;
uniform vec2 uRes;
uniform float uTime, uKick, uBass, uSym, uWarp, uGlitch, uRgb, uBloom, uPix, uStrobe, uBlack, uTrans, uFlash, uHasText;
uniform vec3 uTextCol;

float hash(vec2 p){ p = fract(p*vec2(123.34,456.21)); p += dot(p,p+45.32); return fract(p.x*p.y); }
mat2 rot(float a){ float c=cos(a), s=sin(a); return mat2(c,-s,s,c); }
vec2 mirrorRep(vec2 u){ return 1.0-abs(1.0-mod(u,2.0)); }
vec3 tex(vec2 u){ return texture2D(uScn, mirrorRep(u)).rgb; }

void main(){
  vec2 frag = gl_FragCoord.xy;
  vec2 uvs = frag/uRes;
  float asp = uRes.x/uRes.y;
  vec2 p = (uvs-0.5)*vec2(asp,1.0);

  // pixelate (also used as a burst on scene change)
  float pixAmt = max(uPix, uTrans*0.8);
  if(pixAmt>0.01){
    float g = mix(900.0, 26.0, pow(pixAmt,0.7));
    p = (floor(p*g)+0.5)/g;
  }
  // warp / swirl
  if(uWarp>0.01){
    p *= rot(uWarp*length(p)*sin(uTime*0.3)*1.6);
    p += uWarp*0.07*vec2(sin(p.y*6.0+uTime*1.3+uBass*2.0), cos(p.x*6.0+uTime));
  }
  // glitch slices
  float gl = uGlitch + uTrans;
  if(gl>0.01){
    float band = floor(frag.y/(uRes.y/22.0));
    float seed = floor(uTime*11.0);
    float r = hash(vec2(band,seed));
    if(r < gl*0.35){
      p.x += (hash(vec2(band,seed+7.0))-0.5)*0.35*min(gl,1.0)*(0.4+uKick);
    }
    float blk = hash(vec2(floor(frag.y/(uRes.y/6.0)), floor(uTime*5.0)));
    if(blk < gl*0.08) p.y += (hash(vec2(blk,seed))-0.5)*0.1;
  }
  vec2 pt = p; // position used for text

  // kaleidoscope
  if(uSym>1.5){
    float n = floor(uSym+0.5);
    p *= rot(uTime*0.05);
    float a = atan(p.y,p.x);
    float r = length(p);
    float seg = 6.28318/n;
    a = mod(a,seg);
    a = abs(a-seg*0.5);
    p = r*vec2(cos(a),sin(a))*0.85;
  }

  vec2 su = p/vec2(asp,1.0)+0.5;

  // chromatic aberration
  float sh = uRgb*0.012*(1.0+uKick*2.0) + uTrans*0.03;
  vec3 col;
  if(sh>0.0005){
    vec2 off = (su-0.5)*sh*4.0;
    col = vec3(tex(su+off).r, tex(su).g, tex(su-off).b);
  } else {
    col = tex(su);
  }

  // bloom
  if(uBloom>0.01){
    vec3 b = vec3(0.0);
    for(int i=0;i<16;i++){
      float fi = float(i);
      float ang = fi*2.39996;
      float rr = sqrt((fi+0.5)/16.0)*0.085*(0.35+uBloom);
      b += tex(su+vec2(cos(ang)/asp,sin(ang))*rr);
    }
    b /= 16.0;
    b = max(b-0.3,0.0);
    col += b*uBloom*1.4*(1.0+uKick*0.4);
  }

  // title text
  if(uHasText>0.5){
    float tw = min(1.5*(1.0+0.04*uKick), asp*0.92);
    vec2 tuv = vec2(pt.x/tw+0.5, 0.5+pt.y/(tw*0.25));
    float ta = 0.0;
    float ga = 0.0;
    if(tuv.x>0.0 && tuv.x<1.0 && tuv.y>0.0 && tuv.y<1.0) ta = texture2D(uTxt,tuv).a;
    for(int i=0;i<8;i++){
      float ang = float(i)*0.785398;
      vec2 o = vec2(cos(ang),sin(ang))*0.018;
      vec2 q = tuv+o*vec2(1.0,2.2);
      if(q.x>0.0&&q.x<1.0&&q.y>0.0&&q.y<1.0) ga += texture2D(uTxt,q).a;
    }
    ga = min(ga/5.0,1.0);
    col *= 1.0-ga*0.55;
    col += uTextCol*ga*(0.7+uKick*0.8);
    col = mix(col, vec3(1.0), ta);
  }

  // strobe & flash
  col = mix(col, vec3(1.0), clamp(uStrobe*uKick*0.55 + uFlash*0.9 + uTrans*0.25, 0.0, 1.0));

  // finish: scanlines on glitch, vignette, grain, blackout
  col *= 1.0-0.08*uGlitch*sin(frag.y*3.14159);
  vec2 q = uvs-0.5;
  col *= 1.0-0.4*dot(q,q)*1.6;
  col += (hash(frag+uTime)-0.5)*0.025;
  col *= 1.0-uBlack;
  gl_FragColor = vec4(col,1.0);
}
`;
