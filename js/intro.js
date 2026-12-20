/* Hero intro (~3.6 s): fast, cinematic wide-angle flight through a physically true binary star system
   that lands seamlessly on the hero.
   - True binary physics: both suns (molten amber-coffee primary, MU=0.38; radiant peach-gold companion,
     1-MU=0.62) waltz in mutual opposite orbits around their shared empty barycenter. During space flight
     they are compact, convective, volumetric stars; on final approach they dissolve cleanly into the hero's
     exact OKLCH espresso corner and peach radial glow (zero disc artifacts).
   - Cinematic depth & planets: dramatic wide-angle fly-past of a ringed gas giant (with Cassini gap and
     self-shadowed icy rings), a cloud-wrapped ocean world, a cratered rocky world, and the terracotta home
     planet — all obeying Kepler's 3rd law (r^-1.5) with zero artificial orbit lines.
   - Exact 3D ray-sphere occlusion: when the home planet passes behind the coffee-amber star, it is cleanly
     eclipsed by the solid photosphere and emerges bathed in corona glow — never clipping through the sun —
     before settling directly behind the memoji.
   - Deep multi-layered starfield: procedural deep-space star dust + Milky Way nebula + 6,500 full-sphere
     stars with diffraction flares + 1,400 true 3D parallax stars + foreground cosmic bokeh motes. */
(function () {
  const R = document.documentElement;
  if (!R.classList.contains("hero-intro")) return;
  clearTimeout(window.__introFS);
  const hero = document.querySelector(".hero"),
    ava = document.getElementById("heroAva"),
    vid = ava && ava.querySelector("video");
  const qs = new URLSearchParams(location.search),
    freeze = qs.has("intro-t") ? parseFloat(qs.get("intro-t")) : null,
    showFps = qs.has("intro-fps");

  // Crisp, elegant real-time timeline: 3.55s silky flight + 0.30s poise -> land at 3.85s
  const ARRIVE = 3.55,
    LAND = 3.85;
  if (vid) {
    vid.removeAttribute("autoplay");
    vid.autoplay = false;
    try {
      vid.pause();
    } catch (e) {}
  }

  const cv = document.createElement("canvas");
  cv.className = "intro-sky";
  cv.setAttribute("aria-hidden", "true");
  const skipBtn = document.createElement("button");
  skipBtn.type = "button";
  skipBtn.className = "intro-skip";
  skipBtn.innerHTML = '<span lang="de">Intro überspringen</span><span lang="en">Skip intro</span>';
  let done = false,
    gone = false,
    gl = null,
    stats = [],
    landed,
    vidWarmed = false;
  window.__introDone = new Promise((r) => (landed = r));
  function warmVid() {
    if (vidWarmed || !vid) return;
    vidWarmed = true;
    vid.preload = "auto";
    try {
      vid.load();
    } catch (e) {}
  }
  function land(fast) {
    if (done) return;
    done = true;
    landed();
    ["wheel", "touchmove", "keydown"].forEach((n) => removeEventListener(n, skip, true));
    removeEventListener("resize", size);
    cv.style.transitionDuration = fast ? ".3s" : ".42s";
    cv.classList.add("out");
    skipBtn.classList.add("out");
    hero.classList.add("landing");
    R.classList.remove("hero-intro");
    R.classList.add("intro-live");
    if (vid) {
      try {
        if (!vidWarmed) {
          vidWarmed = true;
          vid.preload = "auto";
        }
        vid.currentTime = 0;
        const p = vid.play();
        if (p && p.catch) p.catch(() => {});
      } catch (e) {}
    }
    setTimeout(
      () => {
        gone = true;
        cv.remove();
        skipBtn.remove();
        if (gl) {
          const x = gl.getExtension("WEBGL_lose_context");
          x && x.loseContext();
        }
      },
      fast ? 400 : 550,
    );
    setTimeout(() => hero.classList.remove("landing"), 6000);
    if (showFps) report();
  }
  function skip(e) {
    if (e.type === "keydown" && /^(Shift|Control|Alt|Meta|Tab)$/.test(e.key)) return;
    land(true);
  }
  document.body.appendChild(cv);
  try {
    gl = cv.getContext("webgl2", {
      antialias: false,
      alpha: true,
      premultipliedAlpha: true,
      depth: false,
      stencil: false,
      preserveDrawingBuffer: freeze !== null,
      powerPreference: "high-performance",
    });
  } catch (e) {}
  if (!gl) {
    land(true);
    return;
  }

  /* ---------------- shaders ---------------- */
  const VS = `#version 300 es
in vec2 a;void main(){gl_Position=vec4(a,0.,1.);}`;

  const FS = `#version 300 es
precision highp float;out vec4 o;
uniform vec2 uRes;uniform float uPxS,uTan,uT,uFade,uHero,uFx,uMorph,uSky;
uniform vec3 uCamP,uCamR,uCamU,uCamF;
uniform vec4 uPl[4];uniform mat3 uPM[4];
uniform vec4 uCo;uniform float uCoL;uniform mat3 uCoM,uCoM2;
uniform vec4 uPe;uniform mat3 uPeM;uniform vec3 uPeScr;
uniform vec3 uGNR;
uniform vec4 uComP;uniform vec3 uComI,uComD;
uniform sampler2D tRock,tRockH,tHome,tHomeH,tEarth,tGiant,tSun;
uniform vec3 uBgS;uniform vec4 uGlow;uniform vec4 uHeroR;
const vec3 PEACH=vec3(242.,180.,138.)/255.;
const vec3 COF=vec3(78.,38.,18.)/255.;

vec3 aces(vec3 x){return clamp(x*(2.51*x+.03)/(x*(2.43*x+.59)+.14),0.,1.);}
vec3 toS(vec3 x){return pow(aces(max(x,0.)),vec3(1./2.2));}
vec2 eq(vec3 d){return vec2(atan(d.z,d.x)/6.2831853+.5,asin(clamp(d.y,-1.,1.))/3.1415927+.5);}

// Fast 3D hash & value noise (used for pole-free 3D solar plasma, Milky Way dust & ultra-deep micro-stars)
float h31(vec3 p){p=fract(p*.1031);p+=dot(p,p.yzx+33.33);return fract((p.x+p.y)*p.z);}
vec3 h33(vec3 p){p=fract(p*vec3(.1031,.1030,.0973));p+=dot(p,p.yxz+33.33);return fract((p.xxy+p.yxx)*p.zyx);}
float vn3(vec3 p){
  vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
  return mix(
    mix(mix(h31(i),h31(i+vec3(1,0,0)),f.x),mix(h31(i+vec3(0,1,0)),h31(i+vec3(1,1,0)),f.x),f.y),
    mix(mix(h31(i+vec3(0,0,1)),h31(i+vec3(1,0,1)),f.x),mix(h31(i+vec3(0,1,1)),h31(i+vec3(1,1,1)),f.x),f.y),f.z);
}
float fbm3(vec3 p){float v=0.,a=.52;for(int i=0;i<3;i++){v+=a*vn3(p);p=p*2.09+vec3(13.1,7.7,5.3);a*=.48;}return v;}
float fbm4(vec3 p){float v=0.,a=.50;for(int i=0;i<4;i++){v+=a*vn3(p);p=p*2.13+vec3(9.3,5.1,11.7);a*=.48;}return v;}

// Procedural ultra-crisp deep-field background stars (stays sharp and dense at ANY zoom level!)
vec3 microStars(vec3 rd,float scale){
  vec3 p=rd*scale,id=floor(p),f=fract(p)-.5;
  vec3 r=h33(id);
  vec3 off=(r-.5)*.68;
  float d=length(f-off);
  float thresh=step(.80,h31(id+19.3));
  float mag=pow(r.z,3.4);
  float sz=.045+.095*mag;
  float glow=exp(-d*d/(sz*sz))*thresh*(.35+1.35*mag);
  float tw=.78+.22*sin(uT*(2.1+r.x*3.)+r.y*6.28);
  vec3 tint=mix(vec3(.76,.87,1.),vec3(1.,.86,.70),r.y);
  return tint*glow*tw;
}

// Hero CSS gradients (exact OKLCH espresso corner + radial peach glow)
float espW(float t){t=clamp(t,0.,.42);return t<.16?1.:t<.22?mix(1.,.88,(t-.16)/.06):t<.28?mix(.88,.62,(t-.22)/.06):t<.35?mix(.62,.32,(t-.28)/.07):mix(.32,.12,(t-.35)/.07);}
float espA(float t){return t<.42?1.:1.-clamp((t-.42)/.10,0.,1.);}
float glowA(float r){return r<.45?mix(.85,.25,r/.45):mix(.25,0.,clamp((r-.45)/.27,0.,1.));}
vec3 s2l(vec3 c){return mix(c/12.92,pow((c+.055)/1.055,vec3(2.4)),step(.04045,c));}
vec3 l2s(vec3 c){c=max(c,0.);return mix(c*12.92,1.055*pow(c,vec3(1./2.4))-.055,step(.0031308,c));}
vec3 toLch(vec3 c){c=s2l(c);
  vec3 l=pow(max(mat3(.4122214708,.2119034982,.0883024619,.5363325363,.6806995451,.2817188376,.0514459929,.1073969566,.6299787005)*c,0.),vec3(1./3.));
  vec3 q=mat3(.2104542553,1.9779984951,.0259040371,.7936177850,-2.4285922050,.7827717662,-.0040720468,.4505937099,-.8086757660)*l;
  return vec3(q.x,length(q.yz),atan(q.z,q.y));}
vec3 fromLch(vec3 q){vec3 w=vec3(q.x,q.y*cos(q.z),q.y*sin(q.z));
  vec3 l=mat3(1.,1.,1.,.3963377774,-.1055613458,-.0894841775,.2158037573,-.0638541728,-1.2914855480)*w;
  return l2s(mat3(4.0767416621,-1.2684380046,-.0041960863,-3.3077115913,2.6097574011,-.7034186147,.2309699292,-.3413193965,1.7076147010)*(l*l*l));}
vec3 lchMix(vec3 a,vec3 b,float w){vec3 A=toLch(a),B=toLch(b);float dh=B.z-A.z;dh-=6.2831853*floor((dh+3.1415927)/6.2831853);
  return fromLch(vec3(mix(A.xy,B.xy,w),A.z+dh*w));}
vec3 heroCss(vec2 p){
  vec3 c=mix(uBgS,PEACH,glowA(length(p-uGlow.xy)/uGlow.z));
  vec2 D=vec2(-.8987940,.4383711);float L=uHeroR.z*.8987940+uHeroR.w*.4383711;
  float t=dot(p-uHeroR.xy-uHeroR.zw*.5,D)/L+.5;
  return mix(c,lchMix(uBgS,COF,espW(t)),espA(t));}

// Shade any of the 4 planets at surface point P, normal N, radius rr, ray dir rd, distance tm
vec3 shadePlanet(int id,vec3 P,vec3 N,float rr,vec3 rd,float tm,float px){
  vec3 V=-rd,l=uPM[id]*N,Nb=N,alb,atm=vec3(0);float fill=.07,spec=0.;vec2 uv=eq(l);
  float lod=clamp(log2(1024.*px*tm/(rr*6.2831853*max(dot(N,V),.2))),0.,8.);
  vec3 east=normalize(vec3(-l.z,0.,l.x)+1e-5),north=cross(l,east);
  if(id==0||id==3){
    vec2 e=vec2(1./1024.,0.);float h0,h1,h2;
    if(id==0){
      alb=textureLod(tRock,uv,lod-1.).rgb;
      h0=textureLod(tRockH,uv,lod-1.).r;h1=textureLod(tRockH,uv+e.xy,lod-1.).r;h2=textureLod(tRockH,uv+e.yx*2.,lod-1.).r;
      atm=vec3(.78,.74,.70)*.22;fill=.06;
    }else{
      alb=textureLod(tHome,uv,lod).rgb;
      h0=textureLod(tHomeH,uv,lod).r;h1=textureLod(tHomeH,uv+e.xy,lod).r;h2=textureLod(tHomeH,uv+e.yx*2.,lod).r;
      atm=vec3(1.,.58,.36)*.65;fill=.035;
    }
    float gx=(h1-h0)*11.5,gy=(h2-h0)*5.8;
    Nb=normalize(transpose(uPM[id])*normalize(l-(east*gx+north*gy)*.95));
  }else if(id==1){
    alb=textureLod(tEarth,uv,lod).rgb;
    float cloud=textureLod(tSun,uv+vec2(uT*.01,0.),lod).b;
    float ocean=smoothstep(.26,.12,alb.r)*smoothstep(.15,.35,alb.b);
    alb=mix(alb,vec3(.96,.98,1.),cloud*.88);
    atm=vec3(.22,.56,1.)*.92;fill=.08;spec=ocean*(1.-cloud*.85);
  }else{
    alb=textureLod(tGiant,uv,lod).rgb;
    atm=vec3(.96,.72,.50)*.72;fill=.065;
  }
  vec3 lit=vec3(0),rl=vec3(0),sp=vec3(0);
  float rim=pow(1.-max(dot(N,V),0.),2.6);
  // Dual-star colored lighting; keep home planet relief rich terracotta-copper (not washed out!)
  float wrap=id==3?mix(.12,-.52,uHero):.10;
  float ex=id==3?.62:1.0;
  for(int i=0;i<2;i++){
    vec3 spos=i==0?uPe.xyz:uCo.xyz;
    vec3 toS=normalize(spos-P);
    vec3 L=normalize(toS+V*wrap);
    float g=dot(N,L);
    vec3 sc=(i==0?vec3(1.12,.84,.64)*1.85:vec3(1.15,.50,.20)*1.35)*ex;
    lit+=sc*max(dot(Nb,L),0.)*smoothstep(-.08,.18,g);
    float bk=pow(max(dot(rd,toS),0.),3.2)*.95;
    rl+=sc*(clamp(g*1.2+.32,0.,1.)+bk);
    if(spec>.01){vec3 H=normalize(L+V);sp+=sc*pow(max(dot(Nb,H),0.),44.)*spec*smoothstep(-.04,.16,g)*.72;}
  }
  lit+=vec3(.26,.40,.72)*.038+vec3(1.,.9,.82)*fill*(.28+.72*max(dot(Nb,V),0.));
  // Gas giant ring shadow onto the gas giant sphere
  if(id==2){
    vec3 toP=normalize(uPe.xyz-P);float dn=dot(toP,uGNR);
    if(abs(dn)>1e-4){float tr=dot(uPl[2].xyz-P,uGNR)/dn;
      if(tr>0.){float rr2=length(P+toP*tr-uPl[2].xyz)/rr;
        float sh=smoothstep(1.36,1.44,rr2)*(1.-smoothstep(2.30,2.40,rr2))*(1.-.85*smoothstep(1.88,1.93,rr2)*(1.-smoothstep(1.98,2.03,rr2)));
        lit*=1.-sh*.48;}}}
  return alb*lit+sp+atm*rim*rl*.65;
}

// Shade Star A (Molten Copper-Amber / Coffee giant) — 100% 3D pole-free boiling solar plasma!
vec3 shadeStarA(vec3 P,vec3 N,vec3 rd,float R0){
  vec3 V=-rd;float mu=max(dot(N,V),0.);
  vec3 q1=uCoM*N*4.4+vec3(uT*.16,0.,-uT*.10);
  vec3 q2=uCoM2*N*9.2-vec3(0.,uT*.20,uT*.14);
  float w=fbm3(q1*1.45);
  float gran=fbm4(q1+vec3(w*1.2))+fbm3(q2)*.36;
  gran=clamp((gran-.36)*1.4,0.,1.);
  // Rich molten roasted-copper / burnt-amber solar palette (no butter-yellow washout!)
  vec3 darkSpot=vec3(.09,.020,.005);
  vec3 copper=vec3(.65,.16,.032);
  vec3 amber=vec3(1.48,.46,.095);
  vec3 flare=vec3(2.15,.92,.26);
  vec3 surf=mix(darkSpot,copper,smoothstep(.14,.48,gran));
  surf=mix(surf,amber,smoothstep(.45,.78,gran));
  surf=mix(surf,flare,smoothstep(.76,.96,gran));
  float limb=pow(mu,.72);
  vec3 starCol=surf*(.24+1.02*limb)+vec3(1.35,.40,.09)*pow(1.-mu,2.8)*.88;
  float faceP=pow(max(dot(N,normalize(uPe.xyz-uCo.xyz)),0.),2.2);
  starCol+=vec3(1.1,.76,.54)*.18*faceP*limb;
  return starCol;
}

// Shade Star B (Radiant Peach-White companion) — 3D pole-free convective incandescent plasma!
vec3 shadeStarB(vec3 P,vec3 N,vec3 rd,float R0){
  vec3 V=-rd;float mu=max(dot(N,V),0.);
  vec3 q=uPeM*N*5.5+vec3(-uT*.32,uT*.21,0.);
  float gran=fbm3(q);
  vec3 limbC=vec3(1.35,.72,.42);
  vec3 midC=vec3(2.2,1.52,1.05);
  vec3 coreC=vec3(3.4,2.95,2.45);
  vec3 surf=mix(limbC,midC,pow(mu,.52));
  surf=mix(surf,coreC,pow(mu,.85)*(.65+.5*gran));
  surf+=vec3(1.6,.98,.64)*pow(1.-mu,2.6)*.65;
  return surf;
}

void main(){
  vec2 q=(gl_FragCoord.xy*2.-uRes)/uRes.y;
  vec3 rd=normalize(uCamF+q.x*uTan*uCamR+q.y*uTan*uCamU),ro=uCamP;
  float px=2.*uTan/uRes.y;

  // ---- Deep velvety cosmic sky + tilted Milky Way nebula + crisp procedural micro-stars
  float gal=abs(dot(rd,normalize(vec3(.30,.85,-.42))));
  float band=exp(-gal*gal*5.5);
  float n1=fbm3(rd*3.4+vec3(1.4,2.1,.7));
  float n2=vn3(rd*7.6-vec3(2.5,1.1,3.4));
  float dust=smoothstep(.24,.80,n1)*(.55+.45*n2);
  float darkRift=smoothstep(.42,.72,n2)*exp(-gal*gal*20.);
  vec3 deepBg=vec3(.0022,.0042,.014);
  vec3 spaceSky=mix(deepBg,s2l(uBgS),uSky);
  vec3 mwCol=mix(vec3(.036,.060,.15),vec3(.12,.080,.066),smoothstep(.42,.80,n1));
  spaceSky+=mwCol*band*dust*(1.-darkRift*.68)*(.92*uFx);
  if(uHero<.96){
    float sVis=(1.-uHero)*smoothstep(0.,.25,uFade);
    spaceSky+=microStars(rd,96.)*.95*sVis*(.55+.75*band);
  }

  // ---- True 3D ray-sphere intersection across ALL 6 solid bodies (4 planets + 2 stars)
  // Both stars dissolve cleanly into volumetric glow BEFORE uHero ramps up -> ZERO disc edge!
  float starFade=1.-smoothstep(0.,.44,uMorph);
  int id1=-1,id2=-1;float t1=1e9,t2=1e9,a1=0.,a2=0.;
  for(int i=0;i<6;i++){
    vec4 sp=(i<4)?uPl[i]:(i==4?uCo:uPe);
    vec3 oc=ro-sp.xyz;float b=dot(oc,rd);
    if(-b<=0.)continue;
    float c2=dot(oc,oc)-b*b,r=sp.w;
    float d=sqrt(max(c2,0.));
    float aa=px*(-b)*1.4;
    if(d<r+aa){
      float h=r*r-c2;
      float th=h>0.?-b-sqrt(h):-b;
      float al=clamp((r-d)/max(aa,1e-5)+.5,0.,1.);
      if(i>=4)al*=starFade;
      if(al>.002){
        if(th<t1){id2=id1;t2=t1;a2=a1;id1=i;t1=th;a1=al;}
        else if(th<t2){id2=i;t2=th;a2=al;}
      }
    }
  }

  // ---- Gas giant Saturn-like translucent ice/dust ring (planet id==2)
  float tRing=1e9;vec4 ringC=vec4(0);
  {
    float dn=dot(rd,uGNR);
    if(abs(dn)>1e-4){
      float tr=dot(uPl[2].xyz-ro,uGNR)/dn;
      if(tr>0.){
        vec3 rp=ro+rd*tr;float rr=length(rp-uPl[2].xyz)/uPl[2].w;
        if(rr>1.32&&rr<2.48){
          float env=smoothstep(1.32,1.44,rr)*(1.-smoothstep(2.28,2.48,rr));
          float cassini=1.-.88*smoothstep(1.87,1.91,rr)*(1.-smoothstep(1.98,2.03,rr));
          float bands=.54+.22*sin(rr*48.)+.15*sin(rr*118.+1.4)+.09*sin(rr*240.);
          // Crisp shadow cast by the gas giant onto its own rings from Peach Star
          vec3 toP=normalize(uPe.xyz-rp);
          vec3 oc=rp-uPl[2].xyz;float b=dot(oc,toP),sh=1.;
          if(b<0.){float d2=dot(oc,oc)-b*b,pr=uPl[2].w;sh=smoothstep(pr*.94,pr*1.06,sqrt(max(d2,0.)));}
          // Forward-scatter warm dual-star light through icy dust rings
          vec3 rTint=mix(vec3(.82,.68,.55),vec3(1.,.88,.74),clamp(bands,0.,1.));
          vec3 rLit=(vec3(1.18,.88,.68)*(sh*.95+.07)+vec3(.95,.46,.22)*.42);
          float ra=clamp(env*cassini*bands*.76,0.,1.);
          tRing=tr;ringC=vec4(rTint*rLit,ra);
        }
      }
    }
  }

  // ---- Shade solid bodies
  vec3 col=spaceSky;float vis=1.;
  vec3 c2=vec3(0),c1=vec3(0);
  if(id2>=0){
    vec4 sp=(id2<4)?uPl[id2]:(id2==4?uCo:uPe);
    vec3 P=ro+rd*t2,N=normalize(P-sp.xyz);
    c2=(id2<4)?shadePlanet(id2,P,N,sp.w,rd,t2,px):(id2==4?shadeStarA(P,N,rd,sp.w):shadeStarB(P,N,rd,sp.w));
  }
  if(id1>=0){
    vec4 sp=(id1<4)?uPl[id1]:(id1==4?uCo:uPe);
    vec3 P=ro+rd*t1,N=normalize(P-sp.xyz);
    c1=(id1<4)?shadePlanet(id1,P,N,sp.w,rd,t1,px):(id1==4?shadeStarA(P,N,rd,sp.w):shadeStarB(P,N,rd,sp.w));
  }

  float homeMask=0.;vec3 homeHdr=vec3(0);
  bool ringBehind1=tRing>t1,ringBehind2=tRing>t2;
  if(ringC.a>.001&&ringBehind2&&ringBehind1){col=mix(col,ringC.rgb,ringC.a);vis*=1.-ringC.a*.75;}
  if(id2>=0&&a1<.999){
    col=mix(col,c2,a2);vis*=1.-a2;
    if(id2==3){homeMask=a2*(1.-a1);homeHdr=c2;}
  }
  if(ringC.a>.001&&!ringBehind2&&ringBehind1){col=mix(col,ringC.rgb,ringC.a);vis*=1.-ringC.a*.75;}
  if(id1>=0){
    col=mix(col,c1,a1);vis*=1.-a1;
    if(id1==3){homeMask=a1;homeHdr=c1;}
  }
  if(ringC.a>.001&&!ringBehind1){col=mix(col,ringC.rgb,ringC.a);vis*=1.-ringC.a*.75;}

  // ---- Volumetric additive coronas & refined anamorphic lens flare (tight exponential falloff: deep velvety sky, ZERO washout or disc edge!)
  // Star A (Molten Amber-Coffee) fiery corona
  {
    vec3 so=uCo.xyz-ro;float sb=dot(so,rd);
    if(sb>0.){
      vec3 cl=rd*sb-so;float d=length(cl),x=d/uCo.w;
      float outMask=mix(smoothstep(.84,1.06,x),1.,smoothstep(0.,.38,uMorph));
      float ang=atan(dot(cl,uCamU),dot(cl,uCamR));
      float rays=1.+.15*sin(ang*7.+uT*.45)*cos(ang*5.-uT*.3)*smoothstep(1.02,1.35,x)*(1.-uMorph);
      float limbHalo=exp(-x*x*1.65)*outMask*rays;
      float midHalo=exp(-x*1.75)*outMask;
      float wideHalo=exp(-x*x*.42);
      vec3 corona=(vec3(1.50,.44,.10)*limbHalo*1.12+vec3(.68,.20,.05)*midHalo*.50+vec3(.24,.08,.03)*wideHalo*.22)*(1.-uMorph*.90);
      float occ=(id1>=0&&id1!=4&&t1<sb)?(1.-a1):1.;
      col+=corona*occ;
    }
  }
  // Star B (Radiant Peach-Gold) clean exponential volumetric corona + refined warm cinematic anamorphic flare
  {
    vec3 po=uPe.xyz-ro;float pb=dot(po,rd);
    if(pb>0.){
      vec3 cl=rd*pb-po;float d=length(cl),x=d/uPe.w;
      float outMask=mix(smoothstep(.80,1.05,x),1.,smoothstep(0.,.36,uMorph));
      float inner=exp(-x*x*1.25)*outMask;
      float mid=exp(-x*1.55)*outMask;
      float wide=exp(-x*x*.38);
      vec3 corona=(vec3(1.55,1.02,.68)*inner*.85*(1.-uMorph*.8)+PEACH*mid*.46*(1.-uMorph*.6)+PEACH*wide*.18)*(1.-uMorph*.72);
      float occ=(id1>=0&&id1!=5&&t1<pb)?(1.-a1):1.;
      col+=corona*occ;
      // Refined, shorter horizontal cinema lens flare (fades cleanly before landing)
      if(uPeScr.z>0.&&uFx>0.){
        vec2 dp=q-uPeScr.xy;
        float streak=exp(-abs(dp.y)*64.)*exp(-abs(dp.x)*4.4);
        float streak2=exp(-abs(dp.y)*18.)*exp(-abs(dp.x)*9.5);
        col+=(vec3(1.12,.84,.64)*streak*.48+vec3(1.,.90,.78)*streak2*.20)*uFx*uPeScr.z;
      }
    }
  }

  // ---- Distant Halley's Comet (far deep-space background: delicate icy coma + anti-solar blue ion tail + curved ivory dust tail)
  if(uFx>0.&&uComP.w>0.){
    vec3 cp=uComP.xyz-ro;float cb=dot(cp,rd);
    if(cb>0.){
      float cOcc=(id1>=0&&t1<cb)?(1.-a1):1.;
      if(cOcc>.005){
        float hR=uComP.w;
        vec3 cl=rd*cb-cp;float hd=length(cl)/hR;
        // 1. Delicate icy cyan-white nucleus & soft turquoise coma
        float nuc=exp(-hd*hd*6.8);
        float coma=exp(-hd*1.35)*.58+exp(-hd*.52)*.16;
        vec3 comCol=vec3(1.45,1.82,2.15)*nuc+vec3(.36,.80,1.18)*coma;
        // Project tail directions onto the sky plane perpendicular to rd so distant tails aren't foreshortened down-barrel!
        vec3 ionP=uComI-rd*dot(uComI,rd);vec3 tI=ionP/max(length(ionP),1e-4);
        vec3 trP=uComD-rd*dot(uComD,rd);vec3 tTr=trP/max(length(trP),1e-4);
        // Realistic ~18 deg Halley / Hale-Bopp twin-tail fan (straighter gaseous blue ion + gently curved ivory dust)
        vec3 tD=normalize(mix(tI,tTr,.34));
        // 2. Delicate, ethereal blue ion/plasma tail pointing strictly away from the binary suns
        float li=dot(cl,tI);
        if(li>0.){
          float iLen=hR*68.;
          float uI=li/iLen;
          if(uI<1.3){
            float dI=length(cl-tI*li);
            float wI=hR*(.52+3.6*uI);
            float fI=exp(-(dI*dI)/(wI*wI))*exp(-uI*2.6)*smoothstep(0.,.05,uI);
            float wisp=.86+.14*sin(uI*18.-uT*2.2);
            comCol+=vec3(.30,.72,1.25)*fI*wisp*.48;
          }
        }
        // 3. Broader, softer, gently curved warm ivory dust tail fanning ~18 deg toward the orbital trail
        float ld=dot(cl,tD);
        if(ld>0.){
          float dLen=hR*50.;
          float uD=ld/dLen;
          if(uD<1.3){
            vec3 sDiff=tD-tI;vec3 bendDir=sDiff/max(length(sDiff),1e-4);
            vec3 curvePt=tD*ld+bendDir*(uD*uD*hR*5.5);
            float dD=length(cl-curvePt);
            float wD=hR*(.65+4.6*uD);
            float fD=exp(-(dD*dD)/(wD*wD))*exp(-uD*2.5)*smoothstep(0.,.05,uD);
            comCol+=vec3(1.05,.92,.78)*fD*.48;
          }
        }
        col+=comCol*cOcc*uFx;
      }
    }
  }

  // ---- Subtle warm inter-binary luminous dust glow between the two waltzing stars
  if(uFx>0.){
    vec3 mid=(uCo.xyz+uPe.xyz)*.5;vec3 mo=mid-ro;float mb=dot(mo,rd);
    if(mb>0.){
      float md=length(rd*mb-mo)/max(length(uPe.xyz-uCo.xyz),1e-4);
      float occ=(id1>=0&&t1<mb)?(1.-a1):1.;
      col+=vec3(.26,.12,.06)*exp(-md*md*3.2)*.18*uFx*occ;
    }
  }

  // ---- Filmic ACES tonemap -> sRGB, then seamless cross-fade to exact CSS hero backdrop
  vec3 srgb=toS(col);
  if(uHero>0.){
    vec2 css=vec2(gl_FragCoord.x,uRes.y-gl_FragCoord.y)/uPxS;
    vec3 hCol=heroCss(css);
    vec3 base=mix(srgb,hCol,uHero);
    if(homeMask>.001){
      vec3 hPl=toS(homeHdr);
      srgb=mix(base,hPl,homeMask);
    }else srgb=base;
  }
  srgb*=uFade;
  srgb+=(fract(52.9829189*fract(dot(gl_FragCoord.xy+uT*37.,vec2(.06711056,.00583715))))-.5)/255.;
  o=vec4(srgb,vis);
}`;

  // Layer 1: Full-sphere glittering starfield & hero constellations (1:1 camera rotation)
  const PVS = `#version 300 es
in vec4 s;in vec4 c;uniform mat3 uSM;uniform float uTan,uAsp,uPt,uT,uK;out vec4 vC;out float vSz;
void main(){
  vec3 v=uSM*s.xyz;
  if(v.z>=-.01){gl_Position=vec4(2.,2.,2.,1.);gl_PointSize=0.;vC=vec4(0);vSz=0.;return;}
  gl_Position=vec4(v.x/(-v.z*uTan*uAsp),v.y/(-v.z*uTan),0.,1.);
  float tw=.74+.26*sin(uT*(2.1+fract(c.a)*1.8)+c.a);
  vSz=s.w*uPt;gl_PointSize=vSz;vC=vec4(c.rgb,uK*tw);
}`;

  const PFS = `#version 300 es
precision mediump float;in vec4 vC;in float vSz;out vec4 o;
void main(){
  vec2 p=gl_PointCoord-.5;float d=length(p)*2.;
  float core=exp(-d*d*10.);
  float halo=exp(-d*d*2.3)*.48;
  float spk=0.;
  if(vSz>3.4){
    float sx=exp(-abs(p.y)*24.)*exp(-abs(p.x)*4.4);
    float sy=exp(-abs(p.x)*24.)*exp(-abs(p.y)*4.4);
    spk=(sx+sy)*.55*clamp((vSz-3.4)/3.,0.,1.);
  }
  float g=(core+halo+spk)*smoothstep(1.,.62,d);
  o=vec4(vC.rgb*vC.a*g,0.);
}`;

  // Layer 2: True 3D parallax stars & foreground cosmic bokeh motes
  const DVS = `#version 300 es
in vec4 s;in vec4 c;
uniform vec3 uCamP,uCamR,uCamU,uCamF;uniform float uTan,uAsp,uPt,uT,uK,uRefD;
out vec4 vC;out float vSoft;
void main(){
  vec3 rel=s.xyz-uCamP;
  float vz=dot(rel,uCamF);
  if(vz<=.03){gl_Position=vec4(2.,2.,2.,1.);gl_PointSize=0.;vC=vec4(0);vSoft=0.;return;}
  float vx=dot(rel,uCamR),vy=dot(rel,uCamU);
  gl_Position=vec4(vx/(vz*uTan*uAsp),vy/(vz*uTan),0.,1.);
  float pScale=clamp(uRefD/vz,.38,4.5);
  float nearFade=smoothstep(.04,.32,vz/uRefD);
  float tw=.78+.22*sin(uT*2.4+c.a);
  gl_PointSize=clamp(s.w*pScale*uPt,1.2,17.);
  vSoft=clamp((pScale-1.45)/2.4,0.,1.);
  vC=vec4(c.rgb,uK*nearFade*tw);
}`;

  const DFS = `#version 300 es
precision mediump float;in vec4 vC;in float vSoft;out vec4 o;
void main(){
  float d=length(gl_PointCoord-.5)*2.;
  float sharp=exp(-d*d*6.8)+exp(-d*d*2.0)*.44;
  float bokeh=smoothstep(1.,.12,d)*.68*exp(-d*d*.95);
  float g=mix(sharp,bokeh,vSoft)*smoothstep(1.,.68,d);
  o=vec4(vC.rgb*vC.a*g,0.);
}`;

  const LVS = `#version 300 es
in vec4 s;in vec2 c;uniform mat3 uSM;uniform float uTan,uAsp;out vec3 vL;
void main(){vec3 v=uSM*s.xyz;gl_Position=vec4(v.x/(uTan*uAsp),v.y/uTan,0.,-v.z);vL=vec3(s.w,c);}`;
  const LFS = `#version 300 es
precision mediump float;in vec3 vL;uniform float uT,uK;out vec4 o;
void main(){float rev=smoothstep(vL.x-.03,vL.x+.03,(uT-vL.y)/.45);o=vec4(vec3(1.,.925,.84)*rev*uK*vL.z,0.);}`;

  function sh(t, s) {
    const x = gl.createShader(t);
    gl.shaderSource(x, s);
    gl.compileShader(x);
    return x;
  }
  function prog(vs, f, attrs) {
    const v = sh(gl.VERTEX_SHADER, vs),
      g = sh(gl.FRAGMENT_SHADER, f),
      p = gl.createProgram();
    gl.attachShader(p, v);
    gl.attachShader(p, g);
    attrs.forEach((n, i) => gl.bindAttribLocation(p, i, n));
    gl.linkProgram(p);
    p.sh = [v, g];
    return p;
  }
  const PX = gl.getExtension("KHR_parallel_shader_compile");
  const pMain = prog(VS, FS, ["a"]),
    pPts = prog(PVS, PFS, ["s", "c"]),
    pDep = prog(DVS, DFS, ["s", "c"]),
    pLin = prog(LVS, LFS, ["s", "c"]);
  const PROGS = [pMain, pPts, pDep, pLin];
  const progsDone = () =>
    !PX || PROGS.every((p) => gl.getProgramParameter(p, PX.COMPLETION_STATUS_KHR));
  const progsOk = () =>
    PROGS.every((p) => {
      if (gl.getProgramParameter(p, gl.LINK_STATUS)) return true;
      p.sh.forEach((x) => {
        const l = gl.getShaderInfoLog(x);
        l && console.warn(l);
      });
      console.warn(gl.getProgramInfoLog(p));
      return false;
    });
  const quad = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, quad);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

  const aniso = gl.getExtension("EXT_texture_filter_anisotropic");
  const TEX_FILES = [
    ["tRock", "assets/intro/rock-rgb.webp"],
    ["tRockH", "assets/intro/rock-h.webp"],
    ["tHome", "assets/intro/home-rgb.webp"],
    ["tHomeH", "assets/intro/home-h.webp"],
    ["tEarth", "assets/intro/earth.webp"],
    ["tGiant", "assets/intro/giant.webp"],
    ["tSun", "assets/intro/sun-clouds.webp"],
  ];
  function loadImg(url) {
    return new Promise((res, rej) => {
      const img = new Image();
      img.decoding = "async";
      img.src = url;
      const ok = () => res(img);
      img.onload = () => {
        if (img.decode) img.decode().then(ok, ok);
        else ok();
      };
      img.onerror = rej;
    });
  }
  function uploadTex(img) {
    const t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, img);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    if (aniso) gl.texParameterf(gl.TEXTURE_2D, aniso.TEXTURE_MAX_ANISOTROPY_EXT, 4);
    return t;
  }
  const TX = [];
  function prepare() {
    const t0 = performance.now();
    let doneN = 0,
      totalN = TEX_FILES.length + 1;
    const setP = (v) => R.style.setProperty("--il-p", Math.min(1, Math.max(0.14, v)).toFixed(3));
    const bump = () => {
      doneN++;
      setP(0.16 + 0.8 * (doneN / totalN));
    };
    setP(0.18);
    const imgsP = Promise.all(
      TEX_FILES.map(([n, u]) =>
        loadImg(u).then((img) => {
          bump();
          return [n, img];
        }),
      ),
    );
    const shP = new Promise((res) => {
      const step = () => {
        if (gone) return res(false);
        if (freeze === null && performance.now() - t0 > 7000) return res(false);
        if (!progsDone()) return requestAnimationFrame(step);
        const ok = progsOk();
        if (ok) bump();
        res(ok);
      };
      step();
    });
    const toP =
      freeze === null ? new Promise((r) => setTimeout(() => r(null), 7000)) : new Promise(() => {});
    return Promise.race([Promise.all([shP, imgsP]), toP])
      .then((r) => {
        if (!r || gone || !r[0]) return false;
        r[1].forEach(([n, img]) => TX.push([n, uploadTex(img)]));
        setP(1);
        window.__introPrep = performance.now() - t0;
        return true;
      })
      .catch(() => false);
  }

  const UL = {},
    U = (n) => UL[n] || (UL[n] = gl.getUniformLocation(pMain, n));

  /* ---------------- 3D vector helpers & true binary star system ---------------- */
  const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]],
    sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
    mul = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
    cross = (a, b) => [
      a[1] * b[2] - a[2] * b[1],
      a[2] * b[0] - a[0] * b[2],
      a[0] * b[1] - a[1] * b[0],
    ];
  const len = (a) => Math.hypot(a[0], a[1], a[2]),
    nrm = (a) => mul(a, 1 / len(a)),
    lerp = (a, b, x) => a + (b - a) * x;
  const cl01 = (x) => Math.min(1, Math.max(0, x)),
    sm = (a, b, x) => {
      x = cl01((x - a) / (b - a));
      return x * x * (3 - 2 * x);
    },
    sm5 = (x) => {
      x = cl01(x);
      return x * x * x * (x * (x * 6 - 15) + 10);
    };

  /* True binary star astrophysics — regal, unhurried waltz:
     MU = 0.38 (~1.63 : 1 mass ratio) -> BOTH suns visibly orbit their shared empty barycenter!
     TURNS = 0.42 (~150 deg): graceful, unmistakable mutual arc without frantic spinning.
     Planets: [orbit radius in S, visual radius in S (or 0 -> exact memoji rH), initial angle offset from camera p0]
     0 = cratered rock, 1 = cloud-wrapped ocean world, 2 = ringed gas giant (foreground-left), 3 = rocky home planet */
  const MU = 0.38,
    RATIO = 3.4,
    KC = 0.5,
    DIR = 1,
    CAMDIR = -1,
    TURNS = 0.42,
    KAP = 0.48;
  const PLAN = [
    [2.75, 0.11, 1.15],
    [3.25, 0.15, 0.46],
    [3.55, 0.32, -2.52],
    [2.35, 0, 0],
  ];
  const E0 = (25 * Math.PI) / 180,
    SWEEP = 0.62,
    HSPIN = 0.72;

  let TAN_END = 0.09,
    TAN_START = 0.36,
    S = 1,
    Bc = [0, 0, -1],
    Mn = [0, 1, 0],
    E1 = [1, 0, 0],
    E2 = [0, 0, 1],
    GNR = [0, 1, 0];
  let co = { R0: 1, Lw: 1 },
    pe = { R: 1 },
    rH = 0.01,
    thF = [0, 0, 0, 0];
  let cam = { rf: 1, ef: 0, pf: 0, e0: 0, Z: 5, X: [0, 0, -1] },
    comet = { p0: [0, 0, -10], v: [0, 0, 0], r: 0.01 },
    heroR = [0, 0, 1, 1],
    glowCss = [0, 0, 1],
    glowEnd = [0, 0, 1];
  let nFar = 0,
    nCon = 0,
    nSeg = 0,
    nPar = 0,
    nDust = 0;

  function glowAt(p) {
    const gw = glowCss[2] * 2;
    return [glowCss[0] + gw * 0.06 * p, glowCss[1] - gw * 0.035 * p, glowCss[2] * (1 + 0.12 * p)];
  }
  function glowPhase(ms) {
    const x = (ms / 9000) % 2,
      y = x > 1 ? 2 - x : x;
    return y < 0.5 ? 2 * y * y : 1 - Math.pow(-2 * y + 2, 2) / 2;
  }
  function glowNow() {
    try {
      const m = new DOMMatrix(getComputedStyle(hero, "::before").transform),
        gw = glowCss[2] * 2;
      return [glowCss[0] + gw * 0.5 + m.e, glowCss[1] + m.f, glowCss[2] * m.a];
    } catch (e) {
      return glowEnd;
    }
  }
  function svgPts(svg) {
    const vb = svg.viewBox.baseVal,
      r = svg.getBoundingClientRect();
    if (!r.width) return null;
    const s = Math.min(r.width / vb.width, r.height / vb.height),
      ox = r.left + (r.width - vb.width * s) / 2,
      oy = r.top + (r.height - vb.height * s) / 2;
    let dy = 0;
    const rv = svg.closest(".reveal");
    if (rv) {
      const m = new DOMMatrix(getComputedStyle(rv).transform);
      dy = m.f;
    }
    return (x, y) => [ox + (x - vb.x) * s, oy + (y - vb.y) * s - dy];
  }
  function maskOf(svg) {
    const r = svg.getBoundingClientRect(),
      L = (r.width + r.height) * Math.SQRT1_2,
      ramp = (x, a, b) => cl01((x - a) / (b - a));
    const t = (x, y) =>
      ((x - r.left - r.width / 2) * -Math.SQRT1_2 + (y - r.top - r.height / 2) * Math.SQRT1_2) / L +
      0.5;
    if (svg.classList.contains("hero-stars"))
      return (x, y) => {
        const a = t(x, y),
          g = a < 0.42 ? 0.3 * ramp(a, 0.22, 0.42) : lerp(0.3, 1, ramp(a, 0.42, 0.64));
        const e = Math.hypot(
          (x - r.left - 0.28 * r.width) / (0.75 * r.width),
          (y - r.top - 1.28 * r.height) / (0.65 * r.height),
        );
        return g * ramp(e, 0.35, 0.92);
      };
    if (svg.classList.contains("hero-crux"))
      return (x, y) => 0.45 * lerp(0.35, 1, ramp(t(x, y), 0, 0.75));
    return () => 1;
  }

  const vaoFar = gl.createVertexArray(),
    vbufFar = gl.createBuffer();
  const vaoDep = gl.createVertexArray(),
    vbufDep = gl.createBuffer();

  function skyGeometry(W, H, dirOf) {
    // 1. Rich 6,500-star full-sphere field (with denser clustering along the Milky Way band!)
    const d = [];
    let seed = 17;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const galN = nrm([0.3, 0.85, -0.42]),
      galU = nrm(cross(galN, [1, 0, 0])),
      galV = cross(galN, galU);
    const n = 6500;
    for (let i = 0; i < n; i++) {
      let v;
      if (i < 2800) {
        // Milky Way band stars: lush concentrated galactic stream
        const th = rnd() * 6.2831853,
          lat = (rnd() + rnd() + rnd() - 1.5) * 0.32;
        const cl = Math.cos(lat);
        v = nrm(
          add(
            add(mul(galU, Math.cos(th) * cl), mul(galV, Math.sin(th) * cl)),
            mul(galN, Math.sin(lat)),
          ),
        );
      } else {
        const u = rnd() * 2 - 1,
          th = rnd() * 6.2831853,
          sr = Math.sqrt(Math.max(0, 1 - u * u));
        v = [sr * Math.cos(th), u, sr * Math.sin(th)];
      }
      const m = Math.pow(rnd(), 3.0),
        w = rnd();
      const b = 0.25 + 1.15 * m;
      const c =
        w < 0.24
          ? [0.74, 0.86, 1]
          : w < 0.58
            ? [0.96, 0.98, 1]
            : w < 0.84
              ? [1, 0.93, 0.82]
              : [1, 0.78, 0.62];
      const sz = 1.6 + 6.2 * m;
      d.push(v[0], v[1], v[2], sz, c[0] * b, c[1] * b, c[2] * b, rnd() * 6.28);
    }
    nFar = n;

    // Hero's exact SVG constellations
    const segs = [];
    nCon = 0;
    [...hero.querySelectorAll(".hero-stars,.hero-crux,.belt svg")]
      .filter((s) => s.getBoundingClientRect().width > 0)
      .forEach((svg) => {
        const P = svgPts(svg),
          M = maskOf(svg);
        if (!P) return;
        svg.querySelectorAll("circle.st,circle.bs").forEach((c) => {
          const [x, y] = P(+c.getAttribute("cx"), +c.getAttribute("cy")),
            k = Math.min(1, +c.getAttribute("r") / (c.classList.contains("bs") ? 1.7 : 0.95)),
            b = (0.55 + 0.55 * k) * M(x, y);
          const v = dirOf(x, y);
          d.push(v[0], v[1], v[2], 3.4 + 2.8 * k, b, b * 0.93, b * 0.84, nCon * 1.9);
          nCon++;
        });
        svg.querySelectorAll("path").forEach((pa) => {
          let cur = null,
            cm = 0;
          (pa.getAttribute("d") || "").replace(/([ML])\s*([-\d.]+)[ ,]([-\d.]+)/g, (_, c, x, y) => {
            const q = P(+x, +y),
              pt = dirOf(q[0], q[1]),
              mk = M(q[0], q[1]);
            if (c === "L" && cur) segs.push([cur, pt, cm, mk]);
            cur = pt;
            cm = mk;
          });
        });
      });
    nSeg = segs.length;
    segs.forEach((s, i) => {
      const st = ARRIVE - 0.95 + i * 0.022;
      d.push(...s[0], 0, st, s[2], 0, 0, ...s[1], 1, st, s[3], 0, 0);
    });
    gl.bindVertexArray(vaoFar);
    gl.bindBuffer(gl.ARRAY_BUFFER, vbufFar);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(d), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 32, 0);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 4, gl.FLOAT, false, 32, 16);

    // 2. True 3D Parallax stars (1,400 mid-field) + 320 near foreground luminous dust motes!
    const dp = [];
    const nMid = 1400,
      nNear = 320;
    for (let i = 0; i < nMid; i++) {
      const u = rnd() * 2 - 1,
        th = rnd() * 6.2831853,
        sr = Math.sqrt(Math.max(0, 1 - u * u));
      const dist = (6.5 + Math.pow(rnd(), 1.3) * 28) * S;
      const pos = add(Bc, [sr * Math.cos(th) * dist, u * dist, sr * Math.sin(th) * dist]);
      const m = Math.pow(rnd(), 2.3),
        w = rnd();
      const b = 0.42 + 1.05 * m;
      const c = w < 0.28 ? [0.76, 0.88, 1] : w < 0.68 ? [1, 0.95, 0.88] : [1, 0.8, 0.64];
      dp.push(pos[0], pos[1], pos[2], 2.1 + 4.4 * m, c[0] * b, c[1] * b, c[2] * b, rnd() * 6.28);
    }
    nPar = nMid;
    for (let i = 0; i < nNear; i++) {
      const u = rnd() * 2 - 1,
        th = rnd() * 6.2831853,
        sr = Math.sqrt(Math.max(0, 1 - u * u));
      const dist = (2.8 + rnd() * 10.5) * S;
      const pos = add(Bc, [sr * Math.cos(th) * dist, u * dist * 0.72, sr * Math.sin(th) * dist]);
      const m = rnd(),
        w = rnd();
      const b = 0.26 + 0.52 * m;
      const c = w < 0.55 ? [1, 0.88, 0.74] : [0.76, 0.88, 1];
      dp.push(pos[0], pos[1], pos[2], 2.4 + 3.8 * m, c[0] * b, c[1] * b, c[2] * b, rnd() * 6.28);
    }
    nDust = nNear;
    gl.bindVertexArray(vaoDep);
    gl.bindBuffer(gl.ARRAY_BUFFER, vbufDep);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(dp), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 32, 0);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 4, gl.FLOAT, false, 32, 16);

    gl.bindVertexArray(null);
    gl.bindBuffer(gl.ARRAY_BUFFER, quad);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  }

  function layout() {
    const W = innerWidth,
      H = innerHeight,
      asp = W / H,
      hr = hero.getBoundingClientRect();
    const Q = (x, y) => [((x / W) * 2 - 1) * asp, 1 - (y / H) * 2];
    heroR = [hr.left, hr.top, hr.width, hr.height];
    const gw = Math.min(900, 1.2 * hr.width);
    glowCss = [hr.left + 0.24 * hr.width, hr.top + hr.height * 1.3 - gw / 2, gw / 2];
    let ms = performance.now();
    try {
      const an = hero.getAnimations({ subtree: true }).find((a) => a.animationName === "glow");
      if (an && an.currentTime != null) ms = +an.currentTime;
    } catch (e) {}
    glowEnd = glowAt(glowPhase(ms + Math.max(0, ARRIVE - tNow) * 1000));

    const L = hr.width * 0.898794 + hr.height * 0.4383711,
      qc = Q(hr.right + KC * L * 0.898794, hr.top - KC * L * 0.4383711),
      qp = Q(glowEnd[0], glowEnd[1]);
    TAN_END = 1 / (RATIO * Math.hypot(qc[0] - qp[0], qc[1] - qp[1]));
    TAN_START = Math.max(TAN_END * 2.45, 0.25); // Intimate, sleek cinema lens (no rushed wide-angle distortion)
    const at = (q, z) => [q[0] * TAN_END * z, q[1] * TAN_END * z, -z],
      wpp = (2 * TAN_END) / H;
    const C = at(qc, 1),
      P = at(qp, 1);
    S = len(sub(P, C));
    Bc = add(C, mul(sub(P, C), MU));
    co = { R0: KC * L * wpp, Lw: L * wpp };
    pe = { R: glowEnd[2] * wpp };

    const b = ava.getBoundingClientRect(),
      hd = [...Q(b.left + b.width / 2, b.top + b.height / 2).map((v) => v * TAN_END), -1],
      ah = PLAN[3][0] * S;
    const hb = dot(hd, Bc),
      h2 = dot(hd, hd),
      hq = Math.sqrt(Math.max(hb * hb - h2 * (dot(Bc, Bc) - ah * ah), 0)),
      zH = (hb + hq) / h2,
      Hm = mul(hd, zH);
    rH = (b.width / 2) * wpp * zH;

    Mn = nrm(cross(sub(P, Bc), sub(Hm, Bc)));
    if (Mn[1] < 0) Mn = mul(Mn, -1);
    E1 = nrm(sub(P, Bc));
    E2 = cross(Mn, E1);
    // Tilt the gas giant's ring plane ~28 deg for dramatic 3D Saturn silhouette from the sweeping camera!
    GNR = nrm(add(Mn, add(mul(E1, 0.42), mul(E2, -0.32))));

    const ang = (v) => Math.atan2(dot(v, E2), dot(v, E1)),
      v = mul(Bc, -1),
      rf = len(v),
      ef = Math.asin(dot(v, Mn) / rf),
      pf = ang(v);

    // Start noticeably closer: binary suns & ringed giant feel grand, intimate, and majestic right from frame 1!
    const aout = PLAN[2][0] * S,
      d0 = Math.max(
        (0.78 * aout) / (TAN_START * Math.min(asp, 1.5)),
        (0.96 * aout * Math.sin(E0)) / TAN_START,
        5.1 * S,
      );
    cam = {
      rf,
      ef,
      pf,
      e0: (ef < 0 ? -1 : 1) * E0,
      Z: Math.max(d0 / rf, 1.95),
      X: [0, 0, -1],
    };
    simTable();

    // Choreograph initial angles (at t=0) relative to starting camera azimuth p0, while obeying exact Kepler r^-1.5!
    const p0 = pf - CAMDIR * SWEEP;
    thF = PLAN.map((p, i) => {
      if (i === 3) return ang(sub(Hm, Bc));
      const keplerAdvance = DIR * TURNS * 6.2831853 * Math.pow(p[0], -1.5);
      return p0 + p[2] + keplerAdvance;
    });

    // Distant Halley's Comet gliding high & far across the upper deep-space sky (balancing the ringed giant)
    const c0 = pose(0),
      comDist = 22 * S;
    comet = {
      p0: add(c0.p, add(mul(c0.f, comDist), add(mul(c0.r, 3.7 * S), mul(c0.up, 3.35 * S)))),
      v: add(mul(c0.r, -1.35 * S), add(mul(c0.up, 0.08 * S), mul(c0.f, -0.4 * S))),
      r: 0.056 * S,
    };

    const dirOf = (x, y) => nrm([...Q(x, y).map((v) => v * TAN_END), -1]);
    skyGeometry(W, H, dirOf);
  }

  // Silky, poised ease-in-out approach: graceful glide with feather-soft deceleration
  const prog01 = (t) => {
    const x = cl01(t / ARRIVE);
    return lerp(1 - Math.pow(1 - x, 1.85), sm5(x), 0.42);
  };
  const tanAt = (t) => lerp(TAN_START, TAN_END, sm5(cl01(t / ARRIVE)));

  function pose(t) {
    const x = cl01(t / ARRIVE),
      u = prog01(t);
    const r = cam.rf * Math.pow(cam.Z, 1 - u);
    const e = lerp(cam.e0, cam.ef, sm5(cl01(x / 0.84)));
    const p = cam.pf - CAMDIR * SWEEP * (1 - sm5(x));
    const pos = add(
      Bc,
      mul(
        add(
          mul(add(mul(E1, Math.cos(p)), mul(E2, Math.sin(p))), Math.cos(e)),
          mul(Mn, Math.sin(e)),
        ),
        r,
      ),
    );

    const w = sm5(cl01((x - 0.2) / 0.76)),
      tg = add(Bc, mul(sub(cam.X, Bc), w)),
      f = nrm(sub(tg, pos));
    const k = sm5(cl01((x - 0.12) / 0.86));
    let up = nrm([lerp(Mn[0], 0, k), lerp(Mn[1], 1, k), lerp(Mn[2], 0, k)]);
    let rt = nrm(cross(f, up));
    up = cross(rt, f);

    // Subtle, luxurious ~5 deg cinema bank into the turn, leveling smoothly to 0 on arrival
    const bank = Math.sin(x * Math.PI) * (1 - x) * 0.095;
    if (Math.abs(bank) > 1e-4) {
      const cb = Math.cos(bank),
        sb = Math.sin(bank);
      const r2 = add(mul(rt, cb), mul(up, sb)),
        u2 = sub(mul(up, cb), mul(rt, sb));
      rt = r2;
      up = u2;
    }
    return { p: pos, r: rt, up, f, tan: tanAt(t) };
  }

  let TAU = [],
    tNow = 0;
  function simTable() {
    TAU = [0];
    const steps = 500,
      maxT = 5.0,
      dt = maxT / steps;
    for (let i = 1; i <= steps; i++) {
      const t = i * dt;
      TAU.push(
        TAU[i - 1] + dt * Math.pow(cam.Z, -KAP * prog01(t)) * (1 - sm(ARRIVE - 0.75, LAND, t)),
      );
    }
  }
  const tau = (t) => {
    const x = cl01(t / 5.0) * 500,
      i = Math.min(499, Math.floor(x));
    return lerp(TAU[i], TAU[i + 1], x - i);
  };

  function bodies(t) {
    const dT = tau(LAND) - tau(Math.min(t, LAND)),
      wb = (TURNS * 6.2831853) / Math.max(tau(LAND), 1e-5);
    const on = (a, r) => add(Bc, add(mul(E1, Math.cos(a) * r), mul(E2, Math.sin(a) * r)));
    const ab = -DIR * wb * dT;
    const out = {
      ab,
      C: on(ab + Math.PI, MU * S),
      P: on(ab, (1 - MU) * S),
      pl: [],
      an: [],
    };
    PLAN.forEach((p, i) => {
      const a = thF[i] - DIR * wb * Math.pow(p[0], -1.5) * dT;
      out.an.push(a);
      out.pl.push([...on(a, p[0] * S), i === 3 ? rH : p[1] * S]);
    });
    return out;
  }

  function spinM(axis, a) {
    const y = nrm(axis),
      x0 = nrm(sub(E1, mul(y, dot(E1, y)))),
      z0 = cross(x0, y),
      c = Math.cos(a),
      s = Math.sin(a);
    const x = add(mul(x0, c), mul(z0, -s)),
      z = add(mul(x0, s), mul(z0, c));
    return [x[0], y[0], z[0], x[1], y[1], z[1], x[2], y[2], z[2]];
  }
  const tilt = (a, b) => nrm(add(Mn, add(mul(E1, a), mul(E2, b))));
  function camRotM(c) {
    return [c.r[0], c.up[0], -c.f[0], c.r[1], c.up[1], -c.f[1], c.r[2], c.up[2], -c.f[2]];
  }

  const hexRGB = (v) => {
    const m = (v || "").trim().match(/^#?([0-9a-f]{6})$/i),
      n = m ? parseInt(m[1], 16) : 0x14234b;
    return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
  };
  const bgS = hexRGB(getComputedStyle(R).getPropertyValue("--hero-bg"));

  let scale = Math.min(devicePixelRatio || 1, 1.35);
  function applyScale() {
    const W = innerWidth,
      H = innerHeight;
    let s = scale;
    if (W * H * s * s > 2.1e6) s = Math.sqrt(2.1e6 / (W * H));
    cv.width = Math.max(1, Math.round(W * s));
    cv.height = Math.max(1, Math.round(H * s));
  }
  function size() {
    applyScale();
    layout();
  }
  size();
  addEventListener("resize", size);

  const PU = {},
    DU = {},
    PL = {};
  const pu = (n) => PU[n] || (PU[n] = gl.getUniformLocation(pPts, n));
  const du = (n) => DU[n] || (DU[n] = gl.getUniformLocation(pDep, n));
  const lu = (n) => PL[n] || (PL[n] = gl.getUniformLocation(pLin, n));

  function draw(t) {
    tNow = t;
    const c = pose(t),
      bd = bodies(t),
      asp = cv.width / cv.height;
    // Stars stay compact & fiery through t=2.25s, then smoothly dissolve into exact hero CSS gradients!
    const morph = sm(ARRIVE - 1.05, ARRIVE - 0.05, t);
    const heroMix = sm(ARRIVE - 0.9, ARRIVE + 0.04, t);
    const fx = 1 - sm(ARRIVE - 1.2, ARRIVE - 0.1, t);

    // Keep BOTH star photospheres compact (zero giant expanding flat disc artifact!)
    const rCo = 0.205 * S;
    const rPe = 0.142 * S;

    // Project Star B onto NDC-y space for refined horizontal anamorphic flare (occluded if planet crosses front)
    const dpB = sub(bd.P, c.p),
      zB = dot(dpB, c.f);
    let peScr = [0, 0, 0];
    if (zB > 0.05) {
      const sx = dot(dpB, c.r) / (zB * c.tan),
        sy = dot(dpB, c.up) / (zB * c.tan);
      if (Math.abs(sx) < asp * 1.3 && Math.abs(sy) < 1.3) {
        let visB = 1;
        const rdB = nrm(dpB);
        for (let i = 0; i < 4; i++) {
          const pl = bd.pl[i],
            oc = sub(c.p, pl),
            b = dot(oc, rdB);
          if (-b > 0 && -b < zB) {
            const d = Math.sqrt(Math.max(dot(oc, oc) - b * b, 0));
            visB *= sm(pl[3] * 0.9, pl[3] * 1.15, d);
          }
        }
        peScr = [sx, sy, visB];
      }
    }

    gl.viewport(0, 0, cv.width, cv.height);
    gl.disable(gl.BLEND);
    gl.useProgram(pMain);
    gl.bindVertexArray(null);
    gl.uniform2f(U("uRes"), cv.width, cv.height);
    gl.uniform1f(U("uPxS"), cv.width / innerWidth);
    gl.uniform3fv(U("uCamP"), c.p);
    gl.uniform3fv(U("uCamR"), c.r);
    gl.uniform3fv(U("uCamU"), c.up);
    gl.uniform3fv(U("uCamF"), c.f);
    gl.uniform1f(U("uTan"), c.tan);
    gl.uniform1f(U("uT"), t);
    gl.uniform1f(U("uFade"), sm(0, 0.2, t));
    gl.uniform1f(U("uHero"), heroMix);
    gl.uniform1f(U("uFx"), fx);
    gl.uniform1f(U("uMorph"), morph);
    gl.uniform1f(U("uSky"), lerp(0, 1, sm(1.3, ARRIVE - 0.3, t)));
    gl.uniform4fv(U("uPl"), bd.pl.flat());
    const hs = 0.4 + t * HSPIN;
    gl.uniformMatrix3fv(U("uPM"), false, [
      ...spinM(tilt(0.22, 0.12), t * 0.45 + 0.8),
      ...spinM(tilt(-0.28, 0.22), t * 0.55 + 2.1),
      ...spinM(tilt(0.08, -0.06), t * 0.65 + 0.5),
      ...spinM(tilt(0.18, 0.1), hs),
    ]);
    gl.uniform4f(U("uCo"), ...bd.C, rCo);
    gl.uniform1f(U("uCoL"), co.Lw);
    gl.uniformMatrix3fv(U("uCoM"), false, spinM(tilt(0.12, 0.06), t * 0.24 + 1));
    gl.uniformMatrix3fv(U("uCoM2"), false, spinM(tilt(-0.08, 0.14), -t * 0.16 + 2.3));
    gl.uniform4f(U("uPe"), ...bd.P, rPe);
    gl.uniformMatrix3fv(U("uPeM"), false, spinM(tilt(-0.14, -0.08), t * 0.38 + 1.7));
    gl.uniform3fv(U("uPeScr"), peScr);
    gl.uniform3fv(U("uGNR"), GNR);
    const comPos = add(comet.p0, mul(comet.v, t));
    const comIon = nrm(sub(comPos, Bc));
    const comDust = nrm(add(mul(comIon, 0.72), mul(nrm(comet.v), -0.68)));
    gl.uniform4f(U("uComP"), comPos[0], comPos[1], comPos[2], comet.r);
    gl.uniform3fv(U("uComI"), comIon);
    gl.uniform3fv(U("uComD"), comDust);
    gl.uniform3fv(U("uBgS"), bgS);
    const g = heroMix > 0 && freeze === null ? glowNow() : glowEnd;
    gl.uniform4f(U("uGlow"), g[0], g[1], g[2], 0);
    gl.uniform4fv(U("uHeroR"), heroR);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    // ---- Stars & Constellations passes
    gl.enable(gl.BLEND);
    gl.blendFuncSeparate(gl.DST_ALPHA, gl.ONE, gl.ZERO, gl.ONE);
    const sM = camRotM(c),
      fd = sm(0, 0.3, t),
      con = sm(ARRIVE - 1.15, ARRIVE - 0.35, t),
      rest = sm(ARRIVE - 0.1, LAND + 0.3, t);
    const ptScale = cv.height / 840;

    // Pass A: Full-sphere glittering starfield + hero constellations
    gl.bindVertexArray(vaoFar);
    gl.useProgram(pPts);
    gl.uniformMatrix3fv(pu("uSM"), false, sM);
    gl.uniform1f(pu("uTan"), c.tan);
    gl.uniform1f(pu("uAsp"), asp);
    gl.uniform1f(pu("uPt"), ptScale);
    gl.uniform1f(pu("uT"), t);
    gl.uniform1f(pu("uK"), 1.38 * fd * (1 - heroMix));
    gl.drawArrays(gl.POINTS, 0, nFar);
    gl.uniform1f(pu("uK"), fd * (0.45 + 0.7 * con - 0.45 * rest));
    gl.drawArrays(gl.POINTS, nFar, nCon);

    // Pass B: Constellation lines
    gl.useProgram(pLin);
    gl.uniformMatrix3fv(lu("uSM"), false, sM);
    gl.uniform1f(lu("uTan"), c.tan);
    gl.uniform1f(lu("uAsp"), asp);
    gl.uniform1f(lu("uT"), t);
    gl.uniform1f(lu("uK"), 0.32 * (1 - 0.72 * rest));
    gl.drawArrays(gl.LINES, nFar + nCon, nSeg * 2);

    // Pass C: True 3D parallax mid-field stars + near foreground cosmic dust motes
    gl.bindVertexArray(vaoDep);
    gl.useProgram(pDep);
    gl.uniform3fv(du("uCamP"), c.p);
    gl.uniform3fv(du("uCamR"), c.r);
    gl.uniform3fv(du("uCamU"), c.up);
    gl.uniform3fv(du("uCamF"), c.f);
    gl.uniform1f(du("uTan"), c.tan);
    gl.uniform1f(du("uAsp"), asp);
    gl.uniform1f(du("uPt"), ptScale);
    gl.uniform1f(du("uT"), t);
    gl.uniform1f(du("uRefD"), cam.rf * 1.85);
    gl.uniform1f(du("uK"), 1.35 * fd * (1 - heroMix));
    gl.drawArrays(gl.POINTS, 0, nPar);
    gl.blendFuncSeparate(gl.ONE, gl.ONE, gl.ZERO, gl.ONE);
    gl.uniform1f(du("uK"), 0.62 * fd * fx);
    gl.drawArrays(gl.POINTS, nPar, nDust);

    gl.disable(gl.BLEND);
    gl.bindVertexArray(null);
    gl.colorMask(false, false, false, true);
    gl.clearColor(0, 0, 0, 1);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.colorMask(true, true, true, true);
  }

  function report() {
    if (!stats.length) return;
    const s = stats.slice().sort((a, b) => a - b),
      avg = stats.reduce((a, b) => a + b, 0) / s.length;
    let rn = "";
    try {
      const x = gl.getExtension("WEBGL_debug_renderer_info");
      rn = x ? gl.getParameter(x.UNMASKED_RENDERER_WEBGL) : "";
    } catch (e) {}
    const el = document.createElement("div");
    el.style.cssText =
      "position:fixed;left:12px;bottom:12px;z-index:400;padding:8px 12px;border-radius:8px;background:rgba(0,0,0,.75);color:#fff;font:12px/1.5 monospace;max-width:90vw";
    el.textContent = `intro: ${(1000 / avg).toFixed(0)} fps avg (${avg.toFixed(1)} ms), prep ${(window.__introPrep || 0).toFixed(0)} ms, slowest 5% ${s[Math.floor(s.length * 0.95)].toFixed(1)} ms, ${s.length} frames, ${cv.width}x${cv.height} | ${rn}`;
    window.__introStats = {
      prep: window.__introPrep,
      avg,
      p95: s[Math.floor(s.length * 0.95)],
      frames: s.length,
      w: cv.width,
      h: cv.height,
      renderer: rn,
    };
    document.body.appendChild(el);
  }

  prepare().then((ok) => {
    if (!ok) {
      land(true);
      return;
    }
    gl.useProgram(pMain);
    TX.forEach(([n, t], i) => {
      gl.activeTexture(gl.TEXTURE0 + i);
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.uniform1i(U(n), i);
    });
    if (freeze !== null) {
      draw(freeze);
      R.classList.add("intro-live");
      window.__introDraw = (t) => {
        draw(t);
      };
      window.__introSize = () => size();
      window.__introDbg = (TS) => {
        const W = innerWidth,
          H = innerHeight,
          asp = W / H;
        const out = {
          TAN_START,
          TAN_END,
          fovStartDeg: +((Math.atan(TAN_START) * 360) / Math.PI).toFixed(1),
          fovEndDeg: +((Math.atan(TAN_END) * 360) / Math.PI).toFixed(1),
          MU,
          S,
          camDistS: +(cam.rf / S).toFixed(2),
          zoom: +cam.Z.toFixed(2),
          ARRIVE,
          LAND,
        };
        const proj = (X, t) => {
          const c = pose(t),
            d = sub(X, c.p),
            z = dot(d, c.f);
          return [
            +(dot(d, c.r) / (z * c.tan * asp)).toFixed(2),
            +(dot(d, c.up) / (z * c.tan)).toFixed(2),
            +z.toFixed(2),
          ];
        };
        out.track = (TS || [0, 0.4, 0.8, 1.2, 1.6, 2.0, 2.4, 2.8, 3.1, ARRIVE]).map((t) => {
          const b = bodies(t);
          return {
            t,
            u: +prog01(t).toFixed(3),
            coffee: proj(b.C, t),
            peach: proj(b.P, t),
            rock: proj(b.pl[0], t),
            earth: proj(b.pl[1], t),
            giant: proj(b.pl[2], t),
            home: proj(b.pl[3], t),
          };
        });
        return out;
      };
      return;
    }
    document.body.appendChild(skipBtn);
    skipBtn.addEventListener("click", () => land(true));
    ["wheel", "touchmove", "keydown"].forEach((n) =>
      addEventListener(n, skip, { capture: true, passive: true }),
    );
    let t = 0,
      last = null,
      frames = 0,
      win = [],
      drops = 0;
    function frame(now) {
      if (gone) return;
      if (last !== null) {
        const dt = (now - last) / 1000;
        t += Math.min(dt, 1 / 24);
        frames++;
        if (frames > 3) stats.push(dt * 1000);
        if (t > 1.0 && !vidWarmed) warmVid();
        if (frames > 4 && dt < 0.15) {
          win.push(dt);
          if (win.length === 12) {
            win.sort((a, b) => a - b);
            const med = win[6];
            win = [];
            if (med > 0.025 && drops < 4 && scale > 0.42) {
              drops++;
              scale = Math.max(0.4, scale * 0.75);
              applyScale();
            } else if (med > 0.125 && scale <= 0.42 && frames < 120) {
              land(true);
              return;
            }
          }
        }
      }
      last = now;
      draw(Math.min(t, LAND + 0.5));
      if (frames === 1) R.classList.add("intro-live");
      if (t >= LAND) land(false);
      requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
  });
})();
