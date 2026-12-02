/* SmartPaddle real-paddle core (shared, no DOM).
   Receiver lines (method D, radio group 89): P<id>,<seq>,<x>,<y>,<z>,<take>,<chk>  (chk = (id+seq+x+y+z+take+300000) % 97)
   Countdown marks: PC<id>,<n>  (3,2,1, 0 = start, 255 = stop).
   Stroke detection = the sensor page's continuous mode: tilt θ of the shaft (causal low-pass gravity),
   a stroke is an excursion from level (|θ| < Re) past ±CTh on one side. */
(function(root){
'use strict';
const DEF={CTh:10,Re:3,Peak:500,Tau:0.3,Win:0.2,Axis:'x',Flip:false,Early:true,MinGap:0.25};

function parseLine(line){
  const L=line.trim(); let m;
  if((m=L.match(/^P(\d+),(\d+),(-?\d+),(-?\d+),(-?\d+),(\d+),(\d+)$/))){
    const [id,seq,x,y,z,take]=m.slice(1,7).map(Number);
    if((id+seq+x+y+z+take+300000)%97!==+m[7]) return {type:'bad'};
    if(seq>65535||Math.max(Math.abs(x),Math.abs(y),Math.abs(z))>8000) return {type:'bad'};
    return {type:'sample',id,seq,x,y,z,take};
  }
  if((m=L.match(/^PC(\d+),(\d+)$/))) return {type:'mark',id:+m[1],n:+m[2]};
  if((m=L.match(/^P(\d+),([LR]),(\d+)$/))) return {type:'model',id:+m[1],side:m[2],seq:+m[3]};
  if(/^P\d/.test(L)) return {type:'bad'};
  return {type:'other'};
}

/* One paddle: feed samples (t seconds, x/y/z mg). Calls onStroke({side:'L'|'R', t, early}) */
class Detector{
  constructor(P,onStroke){ this.P=Object.assign({},DEF,P||{}); this.onStroke=onStroke||(()=>{}); this.reset(); }
  reset(){ this.g=null; this.lt=null; this.tg=0; this.win=[]; this.sum=0; this.ex=null; this.th=0; this.F=0; this.lastFire=-9; }
  push(t,x,y,z){
    const P=this.P;
    if(this.lt!==null && (t<=this.lt || t-this.lt>1)) this.reset();
    if(!this.g){ this.g=[x,y,z]; this.tg=t; }
    else { const dt=t-this.lt, a=dt/(P.Tau+dt); for(let k=0;k<3;k++) this.g[k]+=a*([x,y,z][k]-this.g[k]); }
    this.lt=t;
    const [gx,gy,gz]=this.g, along=P.Axis==='x'?gx:gy, other=P.Axis==='x'?gy:gx;
    let th=Math.atan2(along,Math.hypot(other,gz))*180/Math.PI; if(P.Flip) th=-th;
    const f2=(x-gx)**2+(y-gy)**2+(z-gz)**2;
    this.win.push([t,f2]); this.sum+=f2;
    while(this.win.length>1 && t-this.win[0][0]>P.Win) this.sum-=this.win.shift()[1];
    const F=Math.sqrt(Math.max(0,this.sum)/this.win.length);
    this.th=th; this.F=F;
    if(t-this.tg<P.Tau) return null;            // let the tilt filter settle
    const a=Math.abs(th);
    let ev=null;
    if(a<P.Re){ if(this.ex) ev=this.close(t); return ev; }
    const side=th>0?'R':'L';
    if(this.ex && side!==this.ex.side && a>=P.CTh) ev=this.close(t);
    if(!this.ex && a>=P.CTh) this.ex={side,t0:t,peak:0,fired:false};
    const e=this.ex;
    if(e){
      e.peak=Math.max(e.peak,F);
      // early: fire as soon as the stroke is clearly on one side and has real force behind it
      if(P.Early && !e.fired && e.peak>=P.Peak) ev=this.fire(e,t,true)||ev;
    }
    return ev;
  }
  close(t){
    const e=this.ex; this.ex=null;
    if(!e.fired && !this.P.Early && e.peak>=this.P.Peak) return this.fire(e,t,false);
    return null;
  }
  fire(e,t,early){
    e.fired=true;
    if(t-this.lastFire<this.P.MinGap && e.side===this.lastSide) return null;
    this.lastFire=t; this.lastSide=e.side;
    const ev={side:e.side,t,t0:e.t0,early}; this.onStroke(ev); return ev;
  }
}

/* Receiver stream for one or more paddles: dedupe/sequence → time, per-paddle Detector */
class Stream{
  constructor(opts){
    this.opts=opts||{}; this.buf=''; this.p={}; this.bad=0; this.lines=0;
  }
  paddle(id){
    if(!this.p[id]){ const self=this;
      this.p[id]={id,lastSeq:null,base:0,wrap:0,take:null,got:0,lost:0,lastAt:0,
        det:new Detector(this.opts.P,ev=>{ ev.id=id; self.opts.onStroke&&self.opts.onStroke(ev); })}; }
    return this.p[id];
  }
  feed(chunk){
    this.buf+=chunk; let k;
    while((k=this.buf.search(/\r?\n/))>=0){ const line=this.buf.slice(0,k); this.buf=this.buf.slice(k+(this.buf[k]==='\r'?2:1)); this.line(line); }
    if(this.buf.length>500) this.buf='';
  }
  line(line){
    if(!line.trim()) return; this.lines++;
    const r=parseLine(line);
    if(r.type==='bad'){ this.bad++; return; }
    if(r.type==='mark'){ const p=this.paddle(r.id); if(r.n===0){ p.lastSeq=null; p.det.reset(); } this.opts.onMark&&this.opts.onMark(r); return; }
    if(r.type==='model'){ this.opts.onModel&&this.opts.onModel(r); return; }
    if(r.type!=='sample') return;
    const p=this.paddle(r.id);
    if(p.take!==null && r.take!==p.take){ p.lastSeq=null; p.det.reset(); }
    p.take=r.take;
    if(p.lastSeq===null){ p.base=r.seq; p.wrap=0; }
    else { const gap=(r.seq-p.lastSeq+65536)%65536; if(gap===0||gap>=32768) return; if(gap>1) p.lost+=gap-1; if(r.seq<p.lastSeq) p.wrap++; }
    p.lastSeq=r.seq; p.got++; p.lastAt=(typeof performance!=='undefined'?performance.now():Date.now());
    const t=(p.wrap*65536+r.seq-p.base)*0.02;
    p.det.push(t,r.x,r.y,r.z);
    this.opts.onSample&&this.opts.onSample(p,r);
  }
}
const api={DEF,parseLine,Detector,Stream};
if(typeof module!=='undefined'&&module.exports) module.exports=api; else root.SPPaddle=api;
})(typeof window!=='undefined'?window:globalThis);
