/* 3. Graphics — Same refraction, precision, lighting and 40-step raymarch. */
const FS=`precision highp float;uniform vec2 r;uniform vec4 balls[4];uniform float t,s,f;uniform vec3 low,high;
// Liquid blend — Join spheres with the original smooth union.
float smn(float a,float b,float k){float h=clamp(.5+.5*(b-a)/k,0.,1.);return mix(b,a,h)-k*h*(1.-h);}
// Distance field — Sample the four precomputed spheres.
float map(vec3 p){float d=length(p-balls[0].xyz)-balls[0].w;
 for(int i=1;i<4;i++){d=smn(d,length(p-balls[i].xyz)-balls[i].w,.45);}return d;}
// Background — Preserve the original moving pastel palette.
vec3 bgc(vec2 q){vec2 w=q*2.-1.;float a=t*.15+s*.0006;
 vec3 A=vec3(.80,.72,1.),B=vec3(1.,.83,.76),C=vec3(.74,.95,.86),D=vec3(.75,.88,1.);
 float x=sin(w.x*1.6+a*3.+sin(w.y*2.+a*2.))*.5+.5,y=sin(w.y*1.4-a*2.5+cos(w.x*2.3-a))*.5+.5;
 return mix(mix(mix(A,B,x),mix(C,D,x),y),vec3(.985,.972,1.),.38);}
// The DOM heading sits above the canvas; the shader samples only the background.
vec3 scene(vec2 q){return bgc(q);}
// Bounds — Reject impossible rays without changing any candidate march steps.
bool possibleHit(vec3 origin,vec3 direction){
 float first=0.,last=6.;
 for(int axis=0;axis<3;axis++){
  if(abs(direction[axis])<.000001){if(origin[axis]<low[axis]||origin[axis]>high[axis])return false;}
  else{float a=(low[axis]-origin[axis])/direction[axis],b=(high[axis]-origin[axis])/direction[axis];first=max(first,min(a,b));last=min(last,max(a,b));}
 }
 // The smooth union can expand by at most 3 * .45/4. Reject empty space
 // between distant bubbles before evaluating the distance field.
 if(last<first)return false;
 for(int i=0;i<4;i++){
   vec3 v=balls[i].xyz-origin;
   vec3 delta=v-direction*dot(v,direction);
   float radius=balls[i].w+.35;
   if(dot(delta,delta)<=radius*radius)return true;
 }
 return false;
}
// Final pixel — Original raymarch, refraction, iridescence and grain.
void main(){vec2 q=gl_FragCoord.xy/r,p=(gl_FragCoord.xy*2.-r)/r.y;
 vec3 ro=vec3(0,0,3.),rd=normalize(vec3(p,-1.6));float d,tt=0.;bool hit=false;
 if(f>.01&&possibleHit(ro,rd))for(int i=0;i<40;i++){d=map(ro+rd*tt);if(d<.002){hit=true;break;}tt+=d;if(tt>6.)break;}
 vec3 col;
 if(hit){vec3 P=ro+rd*tt;vec2 e=vec2(.004,0);
  vec3 n=normalize(vec3(map(P+e.xyy)-map(P-e.xyy),map(P+e.yxy)-map(P-e.yxy),map(P+e.yyx)-map(P-e.yyx)));
  float ar=min(1.,r.x/r.y);vec2 o=(refract(rd,n,.72).xy-rd.xy)*vec2(r.y/r.x,1.)*(.3*ar);
  col=vec3(scene(q+o).r,scene(q+o*1.08).g,scene(q+o*1.16).b);
  float fr=pow(1.+dot(rd,n),3.);
  vec3 ir=.5+.5*cos(6.283*(dot(n,vec3(.3,.5,.7))*.8+vec3(0.,.33,.67)+t*.05));
  col=mix(col,col*ir*1.15,.28)+fr*.55+pow(max(dot(reflect(rd,n),normalize(vec3(.5,.8,.6))),0.),40.)*.9;}else{col=scene(q);}

 col+=(fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453)-.5)/255.;gl_FragColor=vec4(col,1.);}`;

// disableGraphics: Restore real text immediately when graphics are unavailable.
function disableGraphics(error) {
  ok = false;
  H.classList.remove('gl');
  if (error) console.warn('Portfolio graphics fallback:', error);
}

// initGraphics: Check every GPU resource before replacing the visible heading.
function initGraphics() {
  try {
    gl = cv.getContext('webgl', { antialias: false, alpha: false });
    if (!gl) return disableGraphics();
    const compile = function (type, source) {
      const shader = gl.createShader(type);
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
        const message = gl.getShaderInfoLog(shader);
        gl.deleteShader(shader);
        throw new Error(message || 'Shader compilation failed');
      }
      return shader;
    };
    const vertex = compile(gl.VERTEX_SHADER, 'attribute vec2 a;void main(){gl_Position=vec4(a,0,1);}');
    const fragment = compile(gl.FRAGMENT_SHADER, FS);
    program = gl.createProgram();
    gl.attachShader(program, vertex);
    gl.attachShader(program, fragment);
    gl.linkProgram(program);
    gl.deleteShader(vertex);
    gl.deleteShader(fragment);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program) || 'Shader linking failed');
    gl.useProgram(program);
    buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const attribute = gl.getAttribLocation(program, 'a');
    gl.enableVertexAttribArray(attribute);
    gl.vertexAttribPointer(attribute, 2, gl.FLOAT, false, 0, 0);
    ['r', 't', 's', 'f', 'low', 'high', 'balls[0]'].forEach(function (key) { U[key] = gl.getUniformLocation(program, key); });
    ok = true;
    invalidateLayout();
  } catch (error) { disableGraphics(error); }
}

// Compute the same padded ray bounds once per frame, in float32.
const lower = new Float32Array(3), upper = new Float32Array(3);
function updateBounds() {
  lower.fill(Infinity);
  upper.fill(-Infinity);
  for (let i = 0; i < 16; i += 4) {
    for (let axis = 0; axis < 3; axis++) {
      lower[axis] = Math.min(lower[axis], spheres[i + axis] - spheres[i + 3]);
      upper[axis] = Math.max(upper[axis], spheres[i + axis] + spheres[i + 3]);
    }
  }
  for (let axis = 0; axis < 3; axis++) {
    lower[axis] -= Math.fround(.35);
    upper[axis] += Math.fround(.35);
  }
  gl.uniform3fv(U.low, lower);
  gl.uniform3fv(U.high, upper);
}

// renderGraphics: Calculate shared sphere motion once, instead of per shader sample.
function renderGraphics(time, amount, entrance) {
  gl.uniform1f(U.t, time);
  gl.uniform1f(U.s, Math.round(cur * dpr));
  gl.uniform1f(U.f, amount);
  if (amount <= .01) {
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    return;
  }
  spheres[0] = mx * 1.875;
  spheres[1] = my * 1.875;
  spheres[2] = 0;
  spheres[3] = .55 * amount;
  for (let i = 0; i < 3; i++) {
    const angle = time * .5 + i * 2.094;
    const offset = (i + 1) * 4;
    spheres[offset] = Math.cos(angle * 1.3) * .95;
    spheres[offset + 1] = Math.sin(angle * 1.7) * .55;
    spheres[offset + 2] = Math.sin(angle) * .4;
    spheres[offset + 3] = (.38 + .08 * Math.sin(time + i)) * amount;
  }
  gl.uniform4fv(U['balls[0]'], spheres);
  updateBounds();
  gl.drawArrays(gl.TRIANGLES, 0, 3);
}

cv.addEventListener('webglcontextlost', function (event) {
  event.preventDefault();
  disableGraphics();
  wake();
});
cv.addEventListener('webglcontextrestored', function () { initGraphics(); wake(); });

