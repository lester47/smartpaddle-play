/* SmartPaddle real-paddle core (shared, no DOM).
   Receiver lines (method D, radio group 89): P<id>,<seq>,<x>,<y>,<z>,<take>,<chk>  (chk = (id+seq+x+y+z+take+300000) % 97)
   Countdown marks: PC<id>,<n>  (3,2,1, 0 = start, 255 = stop).
   Stroke detection = the sensor page's continuous mode: tilt θ of the shaft (causal low-pass gravity),
   a stroke is an excursion from level (|θ| < Re) past ±CTh on one side. */
(function(root){
'use strict';
const DEF={CTh:10,Re:3,Peak:500,Tau:0.3,Win:0.2,Axis:'x',Flip:false,Early:true,MinGap:0.25,
  Back:12,BackFrac:0.5,CenterTau:2,CenterMax:35,CenterWarm:4,Quiet:250,CalT:0.4,BaseTau:4,BaseMax:15};
/* v2 (2026-12-03): θ is measured from the paddle's own resting angle (calibrated when the paddle starts sending,
   then slowly while it is held still), and a stroke also ends once the tilt is back below BackFrac (50%) of its
   steepest tilt — it no longer has to come back exactly level. A new stroke on the same side then needs
   the tilt to rise again by Back°. Before v2 (commit b755424), a resting angle a few degrees to one side meant
   consecutive strokes on that side were missed. */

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
  reset(){ this.g=null; this.lt=null; this.tg=0; this.win=[]; this.sum=0; this.ex=null; this.th=0; this.F=0; this.lastFire=-9;
    this.base=(typeof this.P.Base0==='number')?this.P.Base0:null; this.raw=0; this.calN=0; this.calS=0; this.calT=null; this.arm=null; this.lq=null; }
  push(t,x,y,z){
    const P=this.P;
    if(this.lt!==null && (t<=this.lt || t-this.lt>1)) this.reset();
    if(!this.g){ this.g=[x,y,z]; this.tg=t; }
    else { const dt=t-this.lt, a=dt/(P.Tau+dt); for(let k=0;k<3;k++) this.g[k]+=a*([x,y,z][k]-this.g[k]); }
    this.lt=t;
    const [gx,gy,gz]=this.g, along=P.Axis==='x'?gx:gy, other=P.Axis==='x'?gy:gx;
    let raw=Math.atan2(along,Math.hypot(other,gz))*180/Math.PI; if(P.Flip) raw=-raw;
    const f2=(x-gx)**2+(y-gy)**2+(z-gz)**2;
    this.win.push([t,f2]); this.sum+=f2;
    while(this.win.length>1 && t-this.win[0][0]>P.Win) this.sum-=this.win.shift()[1];
    const F=Math.sqrt(Math.max(0,this.sum)/this.win.length);
    this.F=F;
    this.raw=raw;
    if(t-this.tg<P.Tau){ this.th=raw-(this.base??0); return null; }            // let the tilt filter settle
    // resting angle: first quiet CalT seconds, then a slow follow while the paddle is held still
    const quiet=F<P.Quiet && !this.ex;
    if(P.CenterTau>0){
      // v3 (2026-12-03): the centre follows the paddle's average tilt over the last ~CenterTau s, paddling or not.
      // Lester's game run swung between about +35° (right) and 0° (left), i.e. centred near +15°, so many
      // left strokes never reached -10° (49 L vs 76 R). Measured from the moving centre: 75 L / 77 R.
      const dt=t-(this.lq??t);
      if(this.base===null){ this.base=raw; this.c0=t; }
      else { const tau=(P.CenterWarm>0 && t-this.c0<P.CenterWarm)? P.CenterTau*Math.max(0.25,(t-this.c0)/P.CenterWarm) : P.CenterTau; this.base+=Math.min(1,dt/tau)*(raw-this.base); }
      this.base=Math.max(-P.CenterMax,Math.min(P.CenterMax,this.base));
    } else if(this.base===null){
      if(quiet){ if(this.calT===null) this.calT=t; this.calS+=raw; this.calN++;
        if(t-this.calT>=P.CalT){ const m=this.calS/this.calN; this.base=Math.abs(m)<=P.BaseMax?m:0; } }
      else { this.calT=null; this.calS=0; this.calN=0; }
    } else if(quiet){ const dt=t-(this.lq??t); this.base+=Math.min(1,dt/P.BaseTau)*(raw-this.base); this.base=Math.max(-P.BaseMax,Math.min(P.BaseMax,this.base)); }
    this.lq=t;
    const th=raw-(this.base??0); this.th=th;
    const cth=(th>0?P.CThR:P.CThL)??P.CTh;      // per-side threshold from the in-game calibration
    const a=Math.abs(th);
    let ev=null;
    if(a<P.Re){ if(this.ex) ev=this.close(t); this.arm=null; return ev; }
    const side=th>0?'R':'L';
    if(this.ex && side!==this.ex.side && a>=cth) ev=this.close(t);
    // came back far enough from the steepest tilt → this stroke is over even if the shaft is not level yet
    if(this.ex && side===this.ex.side && a<=Math.max(P.Re,P.BackFrac*this.ex.peakTh)){
      ev=this.close(t)||ev; this.arm={side,trough:a}; }
    if(this.arm){ if(this.arm.side!==side) this.arm=null; else this.arm.trough=Math.min(this.arm.trough,a); }
    if(!this.ex && a>=cth && (!this.arm || a>=this.arm.trough+P.Back)){ this.ex={side,t0:t,peak:0,peakTh:0,fired:false}; this.arm=null; }
    const e=this.ex;
    if(e){
      e.peak=Math.max(e.peak,F); e.peakTh=Math.max(e.peakTh,a);
      // early: fire as soon as the stroke is clearly on one side and has real force behind it
      if(P.Early && !e.fired && e.peak>=P.Peak) ev=this.fire(e,t,true)||ev;
    }
    return ev;
  }
  close(t){
    const e=this.ex; this.ex=null;
    if(!e.fired && !this.P.Early && e.peak>=this.P.Peak) return this.fire(e,t,false);
    if(e.fired && this.onEnd) this.onEnd({side:e.side,t,t0:e.t0,peakF:e.peak,peakTh:e.peakTh});   // stroke over: its full strength is known now
    if(!e.fired && this.onMiss) this.onMiss({side:e.side,t,t0:e.t0,peakF:e.peak,peakTh:e.peakTh});   // tilted but too weak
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
        det:new Detector(this.opts.P,ev=>{ ev.id=id; self.opts.onStroke&&self.opts.onStroke(ev); })};
      this.p[id].det.onEnd=ev=>{ ev.id=id; self.opts.onStrokeEnd&&self.opts.onStrokeEnd(ev); }; }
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
