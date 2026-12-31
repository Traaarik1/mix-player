// «Вертушка»: корпус, диск, колонки, пластинка и рука. Вид строго сверху, поэтому вся сцена — карта высот:
// видеокарта один раз считает рельеф, свет, тени и отражения, дальше на экране лежат готовые картинки.
// Рельеф сначала рисуется в отдельную картинку, а свет и тени читают уже её. Если считать рельеф прямо в свете,
// Windows собирает эту программу целую минуту, и всё это время Mix стоит.
const VS = 'attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}';
const HEAD = `precision highp float;
uniform vec2 res,off; uniform float R,K,kind,L,fade,wide,played; uniform vec2 pv; uniform vec4 body,kn[5],pan,pad[7],xfs,slot,spk[2],drv[6],grl,amp,vu[2],btn; uniform vec2 lamp; uniform float ex,lit; uniform vec3 cTab,cBody,cSpk,cCone,cAcc; uniform float pk[64];
#define PI 3.14159265
uniform sampler2D tex; uniform vec2 tsz; uniform float mg;
float hash(float n){return fract(sin(n*127.1)*43758.5453);} float hash2(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash2(i),hash2(i+vec2(1,0)),f.x),mix(hash2(i+vec2(0,1)),hash2(i+1.),f.x),f.y);}
float box(vec2 p,vec2 b,float r){vec2 q=abs(p)-b+r;return min(max(q.x,q.y),0.)+length(max(q,0.))-r;}
float seg(vec2 p,vec2 a,vec2 b){vec2 q=p-a,c=b-a;return length(q-c*clamp(dot(q,c)/dot(c,c),0.,1.));}
float rim(float d,float h,float r){if(d>0.)return -9.;float k=clamp(1.+d/r,0.,1.);return h-r*(1.-sqrt(max(0.,1.-k*k)));}
void put(inout vec2 o,float h,float m){if(h>o.x)o=vec2(h,m);}
`;
const SHAPE = `
// динамик: кольцо, резиновый подвес, диффузор, колпачок. z — высота панели, r — радиус
void driver(inout vec2 o,vec2 p,float r,float z,float tw){
  float l=length(p)/r;if(l>1.02)return;float zz=z;
  if(l>.88){float a=(l-.94)/.06;o=vec2(z+r*.075*sqrt(max(0.,1.-a*a)),5.);
    if(tw<.5&&r*R>34.){float n=6.,t=atan(p.y,p.x)+.52,s=floor(t/(2.*PI)*n+.5)/n*2.*PI-.52;vec2 q=p-vec2(cos(s),sin(s))*r*.94;float e=length(q)/r;if(e<.03)o=vec2(z+r*.055-(e<.016?r*.03:0.),e<.016?10.:5.);}
    return;}
  if(tw>.5){ // пищалка: рупор и шёлковый купол
    if(l>.42){float a=(l-.42)/.46;o=vec2(z+r*(.05-.26*pow(1.-a,1.6)),6.);return;}
    z+=ex*r*.05;float a=l/.4;o=a>1.?vec2(zz-r*.24,10.):vec2(z-r*.2+r*.27*sqrt(max(0.,1.-a*a*.92)),8.);return;}
  if(l>.71){float a=(l-.795)/.085;o=vec2(z-r*.03+r*.1*sqrt(max(0.,1.-a*a))+ex*r*.1*(.88-l)/.17+r*.006*cos(l*230.),6.);return;}
  z+=ex*r*.1;
  if(l>.27){float a=(l-.27)/.44;o=vec2(z-r*(.05+.3*pow(1.-a,.82)),7.);return;}
  float a=l/.27;o=vec2(z-r*.33+r*.17*sqrt(max(0.,1.-a*a*.96)),12.);}
vec2 tube(vec2 o,float d,float r,float z,float m){if(abs(d)<r)put(o,z+sqrt(r*r-d*d),m);return o;}
vec2 deck(vec2 p){
  vec2 o=vec2(-.34,0.);float l=length(p);
  if(wide>.5){ // провода лежат на столе
    float x0=body.x+body.z,x1=amp.x-amp.z;if(p.x>x0-.03&&p.x<x1+.03)for(int j=0;j<2;j++){float s=float(j);o=tube(o,p.y-(amp.y+.06+s*.075+.035*sin((p.x-x0)*19.+s*1.3)),.0135,-.322,j==0?21.:6.);}
    float y0=spk[0].y+spk[0].w,y1=amp.y-amp.w;if(p.y>y0-.03&&p.y<y1+.03)for(int i=0;i<2;i++)for(int j=0;j<2;j++){float s=float(j);o=tube(o,p.x-(spk[i].x+.05*s+.03*sin((p.y-y0)*23.+s*.9)),.0125,-.322,j==0?21.:6.);}
    for(int i=0;i<2;i++){float dh=box(p-vec2(body.x+(float(i)-.5)*body.z*1.25,body.y-body.w-.006),vec2(.15,.032),.012);put(o,rim(dh,-.05,.02),6.);}
  }
  float d=box(p-body.xy,body.zw,wide>.5?.07:.02);put(o,rim(d,0.,.03),1.);if(abs(d+(wide>.5?.05:.03))<.0032&&d<0.)o=vec2(-.012,10.);
  if(l<1.082)o=vec2(-.09,10.);
  if(l<1.052){float a=clamp((l-1.)/.052,0.,1.);o=vec2(.075-.055*a*a-.02*a,l>1.?3.:2.);if(l<.995)o=vec2(.068,13.);}
  if(l<.03)put(o,.1,5.);
  vec2 q=p-pv;float e=length(q);
  put(o,rim(e-.2,.035,.02),1.);put(o,rim(e-.165,.075,.016),5.);if(e<.146&&o.y==5.)o=vec2(.062,14.);put(o,rim(e-.105,.1,.02),5.);
  {vec2 g=q-vec2(wide>.5?.27:.17,wide>.5?.23:.215);float eg=length(g),rg=wide>.5?.052:.036;if(eg<rg*1.12)o=vec2(-.012,10.);put(o,rim(eg-rg*(1.-.03*step(.5,fract(atan(g.y,g.x)*5.))),.05,.012),14.);if(eg<rg*.6)o=vec2(.056,5.);}
  put(o,rim(length(q-vec2(.0,.62))-.026,.09,.014),5.); // подставка под руку
  if(wide>.5){
    float h;
    // усилитель: алюминиевая панель, два окна для стрелок
    d=box(p-amp.xy,amp.zw,.045);put(o,rim(d,.14,.026),17.);
    if(d<0.)for(int i=0;i<2;i++){float dv=box(p-vu[i].xy,vu[i].zw,.02);if(dv<.02)o=dv>0.?vec2(rim(dv-.02,.158,.012),14.):vec2(.08,10.);}
    // пульт: длинная панель, клавиши и прорезь кроссфейдера
    if(pan.z>0.){d=box(p-pan.xy,pan.zw,.045);put(o,rim(d,.14,.026),17.);if(d<0.){for(int i=0;i<7;i++){vec4 s=pad[i];if(s.z>0.){d=box(p-s.xy,s.zw,.028);if(d<.012)o=vec2(.09,10.);put(o,rim(d,.17,.018),9.);}}
      d=box(p-xfs.xy,vec2(xfs.z,.015),.015);if(d<0.)o=vec2(.07,10.);else if(d<.012)o=vec2(rim(d-.012,.152,.006),5.);}}
    // пуск: утопленная клавиша
    d=box(p-btn.xy,btn.zw,.022);if(d<.012)o=vec2(-.04,10.);put(o,rim(d,.03,.016),19.);if(d<-.022&&d>-.0255)o=vec2(.022,19.);
    // лампа стробоскопа у края диска
    q=p-lamp;e=length(q);put(o,rim(e-.062,.05,.016),14.);put(o,rim(e-.045,.12,.012),5.);{vec2 g=normalize(-lamp);if(dot(q,g)>.018&&e<.047)o=vec2(.1,20.);}
    // вкладыш для больших отверстий в своём углублении
    q=p-vec2(body.x-body.z+.215,body.y-body.w+.215);e=length(q);if(e<.128){o=vec2(-.05,10.);if(e<.117&&e>.018)o=vec2(rim(e-.117,.045-.05*smoothstep(.03,.1,e)*.5,.012),5.);}
    q=p-slot.xy;d=box(q,vec2(.016,slot.w),.016);if(d<0.)o=vec2(-.06,10.);else put(o,rim(d-.012,.006,.006),5.);
    
    for(int i=0;i<2;i++){vec4 s=spk[i];d=box(p-s.xy,s.zw,.05);put(o,rim(d,.12,.035),9.);if(d<-.035){q=p-s.xy;
      vec2 c=vec2(0.,s.w-s.z*.42);float pr=s.z*.2;e=length(q-c)/pr;if(e<1.35)o=vec2(e<1.?-.3:.12-.09*pow(1.-(e-1.)/.35,2.),e<1.?10.:6.);}}
  }else if(grl.z>0.){
    d=box(p-grl.xy,grl.zw,.0);if(p.y>grl.y-grl.w-.02&&p.y<grl.y-grl.w-.004)o=vec2(-.03,10.);
    if(d<0.){float st=5.2/R;vec2 g=p-grl.xy;float row=floor(g.y/(st*.87)+.5);g.x+=mod(row,2.)*st*.5;g=vec2(g.x-floor(g.x/st+.5)*st,g.y-row*st*.87);if(length(g)<st*.31&&abs(row*st*.87)<grl.w*.62)o=vec2(-.05,10.);}
  }
  for(int i=0;i<5;i++){vec4 s=kn[i];if(s.z>0.){vec2 g=p-s.xy;float eg=length(g),r=s.z;if(eg<r*1.1){float b=s.w,t=atan(g.y,g.x),z=min(.17,r*.95);o=vec2(b-.03,10.);
    float w=r*(1.-.024*(.5+.5*cos(t*floor(r*380.)))*smoothstep(.8,.92,eg/r)),hh=rim(eg-w,b+z,r*.15);if(hh>o.x){o=vec2(hh,5.);if(eg<r*.8)o=vec2(b+z-.008+.008*eg/r,11.);}}}}
  for(int i=0;i<6;i++){vec4 s=drv[i];if(s.z>0.&&length(p-s.xy)<s.z*1.02)driver(o,p-s.xy,s.z,wide>.5?.12:0.,s.w);}
  return o;}
float fx(float y){float u=clamp((y-.22)/(L-.22),0.,1.);return .088*sin(PI*pow(u,1.35));}
vec2 arm(vec2 p){
  vec2 o=vec2(-9.,-1.);float y=p.y,x=p.x,h;
  // противовес с насечкой
  float d=box(p-vec2(0.,-.235),vec2(.078,.075),.012);if(d<0.){float w=.078-.004*step(.5,fract((y+.31)*46.))*step(-.262,y)-.01*step(abs(y+.268),.004);h=.13+sqrt(max(0.,w*w-x*x));put(o,h,y<-.262?5.:14.);}
  if(y>-.17&&y<.02){h=.13+sqrt(max(0.,.026*.026-x*x));if(abs(x)<.026)put(o,h,5.);}
  // карданный узел
  float e=length(p);if(e<.108&&e>.076){float a=(e-.092)/.016;put(o,.16+.014*sqrt(1.-a*a),5.);}
  d=box(p,vec2(.128,.016),.012);put(o,rim(d,.17,.012),5.);put(o,rim(box(p,vec2(.036,.058),.014),.2,.014),14.);put(o,rim(e-.018,.212,.008),5.);
  // S-образная трубка
  if(y>0.&&y<L-.185){float s=(fx(y+.004)-fx(y-.004))/.008,q=(x-fx(y))/sqrt(1.+s*s),r=.0175;if(abs(q)<r)put(o,.15+sqrt(r*r-q*q),5.);}
  // шелл с картриджем
  float s=atan((fx(L-.01)-fx(L-.03))/.02),c=cos(s),n=sin(s);vec2 q=p-vec2(0.,L);q=vec2(c*q.x-n*q.y,n*q.x+c*q.y);
  if(abs(q.x)<.026&&q.y>-.235&&q.y<-.175){float w=.026-.003*step(.5,fract(q.y*60.));if(abs(q.x)<w)put(o,.14+sqrt(w*w-q.x*q.x),5.);}
  float w=.047-.016*smoothstep(-.1,-.19,q.y);d=box(vec2(q.x,q.y+.072),vec2(w,.112),.016);h=rim(d,.165,.012);if(h>-1.){for(int i=0;i<2;i++){vec2 g=q-vec2(i==0?-.02:.02,-.075);if(box(g,vec2(.0055,.032),.0055)<0.)h=.12;}put(o,h,14.);if(q.y>.016&&d<-.006)o=vec2(h,16.);if(length(vec2(abs(q.x)-.02,q.y+.085))<.0095)o=vec2(.172,5.);}
  d=seg(q,vec2(.04,-.055),vec2(.105,-.075))-.0075;d=min(d,seg(q,vec2(.105,-.075),vec2(.128,-.062))-.0075);if(d<0.)put(o,.15+sqrt(max(0.,.0075*.0075-(d+.0075)*(d+.0075))),5.);
  return o;}
// ручка скорости отдельно: она ездит
vec2 grip(vec2 q){float d=box(q,vec2(.062,.036),.012),h=rim(d,.075,.014);if(h<-5.)return vec2(-9.,-1.);h-=.022*smoothstep(.026,.0,abs(q.y));if(abs(q.y)>.02)h-=.004*step(.5,fract(q.y*150.));return vec2(h,abs(q.y)<.0045?15.:5.);}
void main(){vec2 p=((vec2(gl_FragCoord.x,tsz.y-gl_FragCoord.y)-mg)/K-off)/R,o=SHAPE(p);
  if(o.x<-5.){gl_FragColor=vec4(0.,0.,0.,1.);return;}
  float h=clamp(o.x+.5,0.,.999)*255.,a=floor(h),b=fract(h)*255.;gl_FragColor=vec4(a/255.,floor(b)/255.,fract(b),floor(o.y+.5)*8./255.);}`;
const LIGHT = `
vec2 map(vec2 p){vec2 u=(p*R+off)*K+mg;vec4 c=texture2D(tex,vec2(u.x,tsz.y-u.y)/tsz);if(c.a>.99)return vec2(-9.,-1.);return vec2((c.r+c.g/255.+c.b/65025.)-.5,floor(c.a*255./8.+.5));}
float envf(vec3 r);
// матовый шлифованный металл: блик растянут поперёк шлифовки
vec3 brushed(vec2 p,vec3 n,vec3 v,vec3 F){float s=0.;for(int i=-3;i<=3;i++)s+=envf(reflect(-v,normalize(n+vec3(0.,float(i)*.13,0.))));float g=noise(vec2(p.x*7.,p.y*R*.9))*.6+noise(vec2(p.x*23.,p.y*R*1.7+9.))*.4;return F*(s/7.)*(.72+.56*g);}
// студийный свет: большой мягкий прямоугольник слева сверху, узкая полоса справа, тёмная комната
float soft(vec2 u,vec2 c,vec2 b,float e){vec2 q=abs(u-c)-b;return smoothstep(e,-e,q.x)*smoothstep(e,-e,q.y);}
float env(vec3 r,float ro){if(r.z<.02)return .05;vec2 u=r.xy/r.z;float e=.05+ro*1.1;
  return .07+.16*r.z*r.z+5.2*soft(u,vec2(-.95,-1.05),vec2(.62,.52),e)+2.*soft(u,vec2(1.35,.35),vec2(.12,1.1),e*.8)+.5*soft(u,vec2(.1,1.9),vec2(1.4,.3),e+.2);}
float envf(vec3 r){return env(r,.3);}
vec3 view(vec2 p){return normalize(vec3(-(p-vec2(.5,0.))*.23,1.));}
vec3 toS(vec3 c){c=c*(1.+c*.12)/(1.+c*.62);return pow(clamp(c,0.,1.),vec3(1./2.2));}
`;
const DISC = `
float loud(float r){float t=clamp((.955-r)/.6,0.,1.)*63.;int i=int(t);float a=0.,b=0.;for(int k=0;k<64;k++){if(k==i)a=pk[k];if(k==i+1)b=pk[k];}return mix(a,b>0.?b:a,fract(t));}
void record(vec2 p){
  float l=length(p),aa=1.2/(R*K);if(l>.985+aa){gl_FragColor=vec4(0.);return;}
  vec2 rd=p/max(l,1e-4);vec3 v=view(p);float g=smoothstep(.958,.952,l)*smoothstep(.352,.358,l);
  float ring=floor(l*R*min(K,2.)),n1=hash(ring),n2=hash(floor(ring/3.)+77.),ld=loud(l),spread=mix(.1,.62+ld*.5,g);
  float s=0.,ws=0.;for(int i=-8;i<=8;i++){float a=float(i)/8.,w=exp(-a*a*1.6);vec3 n=normalize(vec3(rd*a*spread,1.));s+=w*env(reflect(-v,n),.28);ws+=w;}s/=ws;
  float tex=mix(1.,(.5+.62*n1+.34*n2)*(.62+.75*ld),g);
  vec3 col=vec3(.0085)+cTab*.012+vec3(s*.05)*tex;
  // проигранное: в канавках появляется цвет обложки
  if(played>.5)col=vec3(.006)+cAcc*(.012+.012*n1+.02*ld)*g+mix(vec3(1.),cAcc*1.6,.4)*s*.11*tex;
  float b=smoothstep(.985,.974,l);col+=vec3(.16)*(1.-b)*max(0.,dot(rd,vec2(-.62,-.78)))+vec3(.03)*(1.-b);
  col+=vec3(.05)*smoothstep(.0035,.0,abs(l-.955))*(.4+s);col*=mix(1.,.55,smoothstep(.36,.3,l));
  float A=smoothstep(.985+aa,.985-aa,l);gl_FragColor=vec4(toS(col)*A,A);}
void main(){record((vec2(gl_FragCoord.x,res.y-gl_FragCoord.y)/K-off)/R);}`;
const BODY = `
void main(){
  vec2 f=vec2(gl_FragCoord.x,res.y-gl_FragCoord.y)/K,p=(f-off)/R;
  vec2 m=map(p);if(m.x<-5.){gl_FragColor=vec4(0.);return;}
  float e=max(1.,floor(.7*K+.5))/(K*R),h=m.x,id=m.y;vec3 n=normalize(vec3(map(p-vec2(e,0)).x-map(p+vec2(e,0)).x,map(p-vec2(0,e)).x-map(p+vec2(0,e)).x,2.*e));
  if(kind>1.5){float a=map(p-vec2(e,0)).x,b=map(p+vec2(e,0)).x,c=map(p-vec2(0,e)).x,d=map(p+vec2(0,e)).x;a=max(a,h-.03);b=max(b,h-.03);c=max(c,h-.03);d=max(d,h-.03);n=normalize(vec3(a-b,c-d,2.*e));}
  vec3 li=normalize(vec3(-.56,-.66,1.02)),v=view(p),r=reflect(-v,n);float l=length(p),jt=hash2(f);
  // мягкая тень по карте высот и затенение в углах
  float sh=1.;for(int i=1;i<=30;i++){float t=(float(i)-jt)*.021;t*=.35+t;float z=h+.004+li.z*t/length(li.xy)*1.;float H=map(p+li.xy/length(li.xy)*t).x;sh=min(sh,.5+.5*(z-H)/(.012+t*.3));}sh=smoothstep(0.,1.,clamp(sh,0.,1.));
  float ao=0.;for(int i=0;i<12;i++){float a=float(i)*2.4+jt*6.28,d=.02+.012*float(i);ao+=clamp((map(p+vec2(cos(a),sin(a))*d).x-h)/d,0.,1.4);}ao=1./(1.+ao*.22);
  float df=max(0.,dot(n,li)),fr=.04+.5*pow(1.-max(0.,dot(n,v)),5.);vec3 alb=cBody,c;float sp=1.,ro=.5;bool metal=false;vec3 F=vec3(.78,.77,.75);
  if(id<.5){float w=noise(p*38.)*.5+noise(p*83.+4.)*.3+noise(p*190.)*.2;float g=(1.18-.42*length((f-vec2(res.x/K*.3,res.y/K*.18))/max(res.x,res.y)*K))*(.93+.14*w);c=cTab*g*mix(.34,1.,sh)*mix(.6,1.,ao);c*=1.+(hash2(f*1.7)-.5)*.03;gl_FragColor=vec4(pow(clamp(c,0.,1.),vec3(1./2.2)),1.);return;}
  float ink=0.;for(int i=0;i<5;i++){vec4 k=kn[i];if(k.z>0.){vec2 q=p-k.xy;float a=atan(q.x,-q.y),e2=length(q)/k.z,s=a/(2.356/5.);if(abs(a)<2.4&&e2>1.2&&e2<(abs(s)<.3||abs(s)>4.7?1.44:1.36)&&abs(s-floor(s+.5))*e2*k.z*.471<max(.0032,.6/R))ink=1.;}}
  if(id<1.5){ro=.34;sp=1.25;alb*=1.+(hash2(floor(f*K*.6))-.5)*.3;n=normalize(n+vec3(hash2(floor(f*K*.7))-.5,hash2(floor(f*K*.7)+7.)-.5,0.)*.05);r=reflect(-v,n);if(ink>.5)alb=vec3(.5);
    if(wide>.5){vec2 q=p-slot.xy;float s=q.y/(slot.w*.86)*4.;if(q.x>-.092&&q.x<-.072+.0&&abs(s)<4.05){float ds=abs(s-floor(s+.5))*slot.w*.86/4.;if(ds<.003)alb=vec3(.5);}
      q=p-pv;float a2=atan(q.y,q.x);if(length(q)>.212&&length(q)<.232&&a2>.2&&a2<2.6&&abs(fract(a2*6.)-.5)<.07)alb=vec3(.42);
      q=p-pv-vec2(.27,.23);a2=atan(q.y,q.x);if(length(q)>.064&&length(q)<.077&&abs(fract(a2*3.)-.5)<.09)alb=vec3(.42);}}
  else if(id>20.5){alb=vec3(.23,.012,.01);ro=.3;}
  else if(id>19.5){c=mix(vec3(.05,.004,.002),vec3(2.6,.34,.06),lit);gl_FragColor=vec4(toS(c),1.);return;}
  else if(id>18.5){metal=true;ro=.26;F*=.3;}
  else if(id>16.5){c=brushed(p,n,v,mix(vec3(.17),cBody*2.2+.1,.4))*mix(.3,1.,sh)*mix(.45,1.,ao)+.004;if(ink>.5)c=mix(c,vec3(.62),.85);gl_FragColor=vec4(toS(c),1.);return;}
  else if(id<2.5){metal=true;ro=.35;F*=.6;}
  else if(id<3.5){ // стробоскоп по краю диска
    float t=atan(p.y,p.x),row=l<1.026?0.:1.,k=row<.5?150.:132.,u=fract(t/(2.*PI)*k)-.5;vec2 q=vec2(u*2.*PI*l/k,l-(row<.5?1.0145:1.0385));float dt=smoothstep(.0098,.0078,length(q));metal=true;ro=.3;F=mix(vec3(.13),vec3(.95),dt);}
  else if(id<5.5){metal=true;ro=.12;}
  else if(id<6.5){alb=vec3(.012);ro=.3;fr*=1.5;}
  else if(id<7.5){alb=cCone;ro=.7;for(int i=0;i<6;i++){vec4 s=drv[i];vec2 q=p-s.xy;float d=length(q);if(s.z>0.&&d<s.z){float a=atan(q.y,q.x);alb*=.86+.28*noise(vec2(a*26.,d/s.z*7.))*1.;float k=d/s.z;alb*=1.-.35*smoothstep(.012,.0,abs(fract(k*9.)-.5)/9.);}}}
  else if(id<8.5){alb=cCone*1.2;ro=.4;fr*=1.6;}
  else if(id<9.5){alb=cSpk;ro=.16;fr*=1.15;}
  else if(id<10.5){alb=vec3(.004);ro=1.;sp=.25;}
  else if(id<11.5){metal=true;ro=.3;vec2 q=vec2(1.,0.);for(int i=0;i<5;i++)if(length(p-kn[i].xy)<kn[i].z)q=normalize(p-kn[i].xy);float s=0.;for(int i=-5;i<=5;i++)s+=env(reflect(-v,normalize(vec3(q*float(i)*.13,1.))),.3);c=vec3(.8,.79,.77)*s/11.*.62*mix(.6,1.,sh)*(.9+.2*hash(floor(length(p-kn[0].xy)*R*K*.7)));gl_FragColor=vec4(toS(c),1.);return;}
  else if(id<12.5){alb=cCone*.5;ro=.22;fr*=1.8;}
  else if(id<13.5){alb=vec3(.014)+cBody*.3;alb*=.8+.4*hash(floor(l*R*.5));ro=.9;}
  else if(id<14.5){alb=vec3(.017)+cBody*.25;ro=.26;fr*=1.6;}
  else if(id<15.5){alb=vec3(.8);ro=.6;}
  else {alb=cAcc*.9;ro=.3;}
  if(metal)c=F*(env(r,ro)*.62*mix(.42,1.,sh)+.05+.12*df*sh)*mix(.35,1.,ao);
  else c=alb*(.34*ao+1.5*df*sh)+vec3(fr*env(r,ro)*sp)*mix(.45,1.,sh)*ao;
  // красный свет лампы ложится на точки и край диска
  if(lit>0.&&kind<.5){vec2 q=p-lamp;float dq=length(q),k=max(0.,dot(q/max(dq,1e-3),normalize(-lamp)));c+=vec3(1.,.13,.02)*lit*(id>2.5&&id<3.5?F*1.6:alb*3.+.02)*pow(k,1.6)*.075/(.012+dq*dq)*smoothstep(.03,.06,dq);}
  float A=1.;if(kind>1.5){float z=0.;for(int i=0;i<4;i++){vec2 d=i==0?vec2(e,0):i==1?vec2(-e,0):i==2?vec2(0,e):vec2(0,-e);z+=map(p+d*.6).x>-5.?.25:0.;}A=z;}
  c+=(jt-.5)*.0012;gl_FragColor=vec4(toS(c)*A,A);}`;
let gl = null, cv = null, tex, fbo, size = '', maxTex = 4096; const progs = {};
function start() {
  if (gl && !gl.isContextLost()) return true;
  cv = document.createElement('canvas'); gl = cv.getContext('webgl', { alpha: true, premultipliedAlpha: true, preserveDrawingBuffer: true, antialias: false }); if (!gl) return false;
  for (const k in progs) delete progs[k]; size = ''; maxTex = gl.getParameter(gl.MAX_TEXTURE_SIZE);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  tex = gl.createTexture(); fbo = gl.createFramebuffer(); gl.bindTexture(gl.TEXTURE_2D, tex); for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.NEAREST], [gl.TEXTURE_MAG_FILTER, gl.NEAREST], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v); return true;
}
const SRC = { deck: () => HEAD + SHAPE.replace('SHAPE(p)', 'deck(p)'), arm: () => HEAD + SHAPE.replace('SHAPE(p)', 'arm(p)'), grip: () => HEAD + SHAPE.replace('SHAPE(p)', 'grip(kind>5.5?p.yx*.8:p)'), light: () => HEAD + LIGHT + BODY, disc: () => HEAD + LIGHT + DISC };
// Программу собирает видеокарта в фоне; build только заказывает её, built ждёт без остановки страницы
function build(name) {
  if (progs[name]) return progs[name];
  const p = gl.createProgram(), sh = [[gl.VERTEX_SHADER, VS], [gl.FRAGMENT_SHADER, SRC[name]()]].map(([t, s]) => { const x = gl.createShader(t); gl.shaderSource(x, s); gl.compileShader(x); gl.attachShader(p, x); return x; });
  gl.bindAttribLocation(p, 0, 'a'); gl.linkProgram(p); return progs[name] = { p, sh, loc: {} };
}
function built(name) { const o = build(name), ext = gl.getExtension('KHR_parallel_shader_compile'); return o.ok || !ext || gl.isContextLost() || !!gl.getProgramParameter(o.p, ext.COMPLETION_STATUS_KHR); }
function use(name, u) {
  const o = build(name);
  if (!o.ok) { if (!gl.getProgramParameter(o.p, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error(o.sh.map(x => gl.getShaderInfoLog(x)).join() || gl.getProgramInfoLog(o.p)); o.ok = true; }
  gl.useProgram(o.p);
  for (const n in u) { if (n === 'w' || n === 'h') continue; const v = u[n], l = o.loc[n] ??= gl.getUniformLocation(o.p, n); if (l == null) continue; if (typeof v === 'number') gl.uniform1f(l, v); else if (n === 'pk') gl.uniform1fv(l, v); else gl[`uniform${/^(spk|drv|body|kn|pan|pad|xfs|slot|grl|amp|vu|btn)/.test(n) ? 4 : v.length}fv`](l, v); }
}
let ver = 0, spent = 0; const wait = () => new Promise(r => requestAnimationFrame(r)), shapeOf = u => u.kind > 4.5 ? 'grip' : u.kind > 1.5 ? 'arm' : 'deck';
// шаги рисования: сначала высоты, потом свет. Каждый шаг — полоса картинки, чтобы большая сцена не держала видеокарту целый кадр
function* steps(canvas, u, part) {
  const k = Math.min(3, devicePixelRatio || 1), out = Math.min(2, k), K = Math.min(out * 2, 3.2, maxTex / Math.max(u.w, u.h)), W = Math.round(u.w * K), H = Math.round(u.h * K);
  if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
  const disc = u.kind === 1, mg = disc ? 0 : Math.max(0, Math.min(Math.round(u.R * .62 * K), Math.floor((maxTex - Math.max(W, H)) / 2), u.w < u.R ? 1e4 : 0)), tw = W + mg * 2, th = H + mg * 2, all = { ...u, res: [W, H], K, tsz: [tw, th], mg }; // запас по краям: тень приходит и из-за края картинки
  function* bands(w, h, mp) { const n = part ? Math.max(1, Math.ceil(w * h / mp)) : 1; for (let i = 0; i < n; i++) { const a = Math.round(h * i / n); yield w * h / n / mp; gl.enable(gl.SCISSOR_TEST); gl.scissor(0, a, w, Math.round(h * (i + 1) / n) - a); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.disable(gl.SCISSOR_TEST); } }
  if (!disc) { if (size !== tw + 'x' + th) { size = tw + 'x' + th; gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, tw, th, 0, gl.RGBA, gl.UNSIGNED_BYTE, null); }
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0); gl.viewport(0, 0, tw, th); use(shapeOf(u), all); yield* bands(tw, th, 3e6); gl.bindFramebuffer(gl.FRAMEBUFFER, null); }
  gl.viewport(0, 0, W, H); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); use(disc ? 'disc' : 'light', all); yield* bands(W, H, disc ? 1.6e6 : 1e6);
  yield .5; canvas.width = Math.round(u.w * out); canvas.height = Math.round(u.h * out); const g = canvas.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(cv, 0, 0, canvas.width, canvas.height);
}
export function paint(canvas, u) { if (!start()) return false; ver++; gl.bindFramebuffer(gl.FRAMEBUFFER, null); for (const _ of steps(canvas, u, false)); return true; }
// то же самое, но по частям, за несколько кадров: страница и анимации в это время не замирают. alive() === false — картинка уже не нужна
const line = []; let going = false;
export const paintLater = (canvas, u, alive = () => true) => new Promise(r => { line.push({ canvas, u, alive, r }); if (!going) pump(); });
async function pump() { going = true; while (line.length) { const j = line.shift(); let ok = false; try { ok = j.alive() && await slow(j); } catch (e) { console.warn('сцена', e); } j.r(ok); } going = false; }
async function slow({ canvas, u, alive }) {
  if (!start()) return false; const names = u.kind === 1 ? ['disc'] : [shapeOf(u), 'light']; names.forEach(build);
  while (!names.every(built)) { await wait(); if (!alive()) return false; }
  for (let my = -1; my !== ver;) { my = ver; gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    for (const cost of steps(canvas, u, true)) { if (spent && spent + cost > 1) { await wait(); spent = 0; if (!alive()) { gl.bindFramebuffer(gl.FRAMEBUFFER, null); return false; } if (my !== ver) break; } spent += cost; } }
  return true;
}
export function shade(from, to, blur) { to.width = from.width; to.height = from.height; const g = to.getContext('2d'), s = document.createElement('canvas'), k = Math.max(1.5, blur * .9 * to.width / (parseFloat(from.style.width) || to.width)); s.width = Math.ceil(to.width / k); s.height = Math.ceil(to.height / k); s.getContext('2d').drawImage(from, 0, 0, s.width, s.height); g.imageSmoothingQuality = 'high'; g.globalAlpha = .25; for (const [x, y] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) g.drawImage(s, x * k * .5, y * k * .5, to.width, to.height); g.globalAlpha = 1; /* размытие без filter: в Safari его у холста нет */ g.globalCompositeOperation = 'source-in'; g.fillStyle = '#000'; g.fillRect(0, 0, to.width, to.height); }
export const lin = (h, s, l) => { const a = s * Math.min(l, 1 - l), f = n => { const k = (n + h / 30) % 12, x = l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)); return x ** 2.2; }; return [f(0), f(8), f(4)]; };
export const hexLin = s => { const c = document.createElement('canvas').getContext('2d', { willReadFrequently: true }); c.fillStyle = s; c.fillRect(0, 0, 1, 1); return [...c.getImageData(0, 0, 1, 1).data].slice(0, 3).map(x => (x / 255) ** 2.2); };
