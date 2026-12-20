import { normal } from './geo';
export function sphere(n: number) {
  const vertices = [],
    indices = [],
    h = n / 2;
  for (let j = 0; j <= h; j++)
    for (let i = 0; i <= n; i++) {
      const u = i / n,
        v = j / h;
      vertices.push(...normal({ longitude: u * 360 - 180, latitude: 90 - v * 180 }), u, v);
      const a = j * (n + 1) + i;
      if (j < h && i < n) indices.push(a, a + n + 1, a + 1, a + 1, a + n + 1, a + n + 2);
    }
  return { vertices: new Float32Array(vertices), indices: new Uint16Array(indices) };
}
export const vertex = `
attribute vec3 position;
attribute vec2 tex;
uniform mat3 camera;
uniform vec2 zoom;
varying vec3 N;
varying vec2 uv;
void main(){
 N=position; uv=tex;
 vec3 p=camera*position;
 gl_Position=vec4(p.xy*zoom,-p.z*.7,1.);
}`;
export const fragment = `
precision highp float;
varying vec3 N;
varying vec2 uv;
uniform sampler2D surface,lights,clouds,field0,field1;
uniform vec3 sun,eye,air,tint,city,fieldMix;
uniform vec4 grade,options;
uniform float drift;
void main(){
 vec3 n=normalize(N);
 float s=dot(n,sun),mu=max(0.,dot(n,eye));
 float day=smoothstep(-.155,.18,s);
 float lit=sqrt(max(0.,s));
 vec3 base=texture2D(surface,uv).rgb;
 float ocean=smoothstep(.02,.14,base.b-max(base.r,.94*base.g))*(1.-smoothstep(.32,.6,base.g));
 vec3 sea=vec3(.012,.054,.115)+base*vec3(.24,.58,.8);
 vec3 land=pow(base,vec3(1.08))*vec3(1.16,1.07,.94);
 vec3 color=mix(land,sea,ocean)*(.054+day*(.22+.93*lit));
 vec3 h=normalize(sun+eye+vec3(.00001));
 float glossy=pow(max(0.,dot(n,h)),mix(9.,58.,ocean));
 color+=vec3(1.,.94,.82)*glossy*mix(.018,.24,ocean)*smoothstep(0.,.16,s);
 float night=1.-smoothstep(-.24,.025,s);
 float lamp=texture2D(lights,uv).r;
 color+=options.x*night*city*(lamp*1.23+sqrt(lamp)*.24);
 float dusk=exp(-abs(s)*13.);
 vec3 warm=vec3(1.,.39,.105)*dusk;
 if(options.y>0.){
 // Intersect a higher shell along the orthographic view ray.
 vec3 q=normalize(n+eye*(sqrt(mu*mu+.004)-mu));
 vec2 coord=vec2(.5+atan(q.x,q.z)/6.2831853+drift,.5-asin(clamp(q.y,-1.,1.))/3.14159265);
 float cloud=texture2D(clouds,coord).r;
 if(options.w>1.5)color*=1.-.28*texture2D(clouds,coord+vec2(.0015,.0008)).r*day;
 color=mix(color,vec3(.038,.054,.09)+day*(.26+.78*lit)+warm*.17,cloud*.85);
 }
 if(fieldMix.y>0.){
 // Calculated prayer regions, premultiplied: a light veil on the day side, a soft glow on the night side.
 vec4 f=mix(texture2D(field0,uv),texture2D(field1,uv),fieldMix.x)*fieldMix.y;
 color=color*(1.-f.a*.42)+f.rgb*(.42+.5*(1.-day));
 }
 float horizon=1.-mu;
 float depth=options.w<.5?horizon*horizon:1.-exp(-.095/max(.014,mu*mu+.01));
 vec3 scatter=air*(.035+.70*depth)*(.12+.88*day)+warm*(.05+.33*depth);
 if(options.w>1.5)scatter+=vec3(1.,.89,.72)*pow(max(0.,-dot(eye,sun)),8.)*depth*.18;
 color+=scatter*options.z;
 float gray=dot(color,vec3(.25,.64,.11));
 color=mix(color,vec3(gray),grade.y);
 color=mix(color,color*(.48+1.25*tint),grade.z);
 gl_FragColor=vec4(color*grade.x,1.);
}`;
export const spaceVertex = `
attribute vec2 point;
varying vec2 xy;
uniform vec2 zoom;
void main(){xy=point/zoom;gl_Position=vec4(point,.99,1.);}`;
export const spaceFragment = `
precision highp float;
varying vec2 xy;
uniform vec3 air,light;
uniform float strength;
void main(){
 float r=length(xy);
 float s=dot(light.xy,xy);
 float glow=exp(-abs(r-1.)*72.)*(.1+.7*smoothstep(-.24,.38,s));
 vec3 c=mix(air,vec3(.98,.41,.15),.55*exp(-abs(s)*12.));
 gl_FragColor=vec4(c,glow*strength*(1.-smoothstep(1.046,1.08,r)));
}`;
