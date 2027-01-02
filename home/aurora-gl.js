// The northern lights, drawn by the laptop's graphics chip instead of its processor: smooth, and far less work, so the fans can rest.
// The same shapes as the hand-drawn ones in scenes.js, which are still there for a laptop whose graphics chip isn't helping.
window.jarvisAurora = (canvas) => {
  const g = canvas.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, powerPreference: 'low-power' }); if (!g) return null;
  const info = g.getExtension('WEBGL_debug_renderer_info'), chip = info ? String(g.getParameter(info.UNMASKED_RENDERER_WEBGL)) : ''; if (/swiftshader|llvmpipe|software/i.test(chip) && !window.jarvisAuroraAnyway) return null;
  const V = 'attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}', F = `precision highp float;
uniform vec2 size;uniform float sea,t;uniform vec3 low,mid,high;
vec4 lights(float u,float y){                       // u across 0..1, y down 0..96, as in the drawn one
  vec4 sum=vec4(0.);
  for(int i=0;i<3;i++){float k=float(i);
    float base=60.-k*13.+13.*sin(u*5.2+t*.11+k*2.1)+6.*sin(u*13.-t*.17+k);
    float ray=.55+.25*sin(u*61.+t*.5+k*4.)+.2*sin(u*137.-t*.83);
    float tall=(30.+22.*sin(u*3.1-t*.09+k*1.7))*(.6+.6*ray),s=sin(u*2.3+t*.06+k*1.3);
    float p=.42*ray*(.35+.65*s*s)*(1.-k*.2),q=(y-base+tall)/(tall+5.);
    if(q>0.&&q<1.){float a=q<.45?mix(0.,.6,q/.45):q<.88?mix(.6,1.,(q-.45)/.43):1.-smoothstep(.88,1.,q);
      vec3 c=q<.45?mix(high,mid,q/.45):mix(mid,low,min(1.,(q-.45)/.43));sum+=vec4(c*a*p,a*p);}}
  return min(sum,vec4(1.));}
void main(){
  vec2 f=vec2(gl_FragCoord.x*2.,size.y-gl_FragCoord.y*2.);vec4 o=vec4(0.);
  if(f.y<sea-40.)o=lights(f.x/size.x,f.y/(sea-40.)*96.);
  else if(f.y>sea){float d=(f.y-sea)/10.;if(d<24.)o=.34*lights((f.x+8.+sin(t*1.3+d*.9)*(1.5+d*.35))/(size.x+16.),96.*(1.-d/24.));}
  gl_FragColor=o;}`;
  const made = (kind, text) => { const s = g.createShader(kind); g.shaderSource(s, text); g.compileShader(s); return s; }, prog = g.createProgram(); g.attachShader(prog, made(g.VERTEX_SHADER, V)); g.attachShader(prog, made(g.FRAGMENT_SHADER, F)); g.linkProgram(prog); if (!g.getProgramParameter(prog, g.LINK_STATUS)) return null;
  g.useProgram(prog); g.bindBuffer(g.ARRAY_BUFFER, g.createBuffer()); g.bufferData(g.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), g.STATIC_DRAW); const p = g.getAttribLocation(prog, 'p'); g.enableVertexAttribArray(p); g.vertexAttribPointer(p, 2, g.FLOAT, false, 0, 0);
  const at = {}; for (const n of ['size', 'sea', 't', 'low', 'mid', 'high']) at[n] = g.getUniformLocation(prog, n);
  const rgb = (h, s, l) => { const f = (n) => { const k = (n + (((h % 360) + 360) % 360) / 30) % 12; return l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(k - 3, 9 - k, 1)); }; return [f(0), f(8), f(4)]; };
  let lost = false; canvas.addEventListener('webglcontextlost', () => { lost = true; });
  /** False if the graphics chip has stopped answering (after sleep, say), and then the drawn one takes over. */
  return (w, h, sea, t, hue) => {
    if (lost) return false; const z = 0.5, W = Math.round(w * z), H = Math.round(h * z); if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H; } g.viewport(0, 0, W, H);   // soft light, so half size is plenty
    g.uniform2f(at.size, w, h); g.uniform1f(at.sea, sea); g.uniform1f(at.t, t % 7200); g.uniform3fv(at.low, rgb(hue, 0.9, 0.6)); g.uniform3fv(at.mid, rgb(hue + 60, 0.75, 0.55)); g.uniform3fv(at.high, rgb(hue + 95, 0.8, 0.55)); g.drawArrays(g.TRIANGLES, 0, 3); return true;
  };
};
