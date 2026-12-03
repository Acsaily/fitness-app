(function(root){
  'use strict';
  function create(getActions){
    const shortNames=['短','肌','耐'];
    function courseCode(p){
     const methods=shortNames.filter((_,i)=>p.items.some(x=>x.method===i&&FitnessTraining.kind(x.name)==='reps'));
     if(p.items.some(x=>FitnessTraining.kind(x.name)==='seconds'))methods.push('时');if(p.items.some(x=>FitnessTraining.kind(x.name)==='cardio'))methods.push('氧');
     const n=new Set(p.items.map(x=>x.name)).size;
     return (p.mode==='循环'?'循环':'传统')+'-'+(methods.join('+')||'待编')+'-'+n;
    }
    function ex(name='杠铃深蹲',method=0){return {name,method,sets:2,warmupSets:(window.FitnessCatalog||[]).find(m=>m.name===name)?.recordKind==='reps'?1:0,target:method===1?8:null,kg:null}}
    function draft(){return {name:'全身训练 A',mode:'传统组',items:[ex(),ex('反握高位下拉',2),ex('对握引体向上',1)]}}
    function count(p){return p.items.reduce((n,i)=>n+i.sets+(i.warmupSets||0),0)}
    function asUnit(name){return getActions().find(a=>a.name===name)?.unit||'器械配重'}
    function sequence(p){
     const sets=p.items.map(x=>Number.isInteger(x.sets)?Math.max(0,Math.min(30,x.sets)):0);
     const warmups=p.items.map(x=>Number.isInteger(x.warmupSets)?Math.max(0,Math.min(5,x.warmupSets)):0);
     const order=[];
     function push(i,r,warmup=false){order.push({...p.items[i],itemIndex:i,round:r+1,warmup,unit:p.items[i].unit||asUnit(p.items[i].name)})}
     if(p.mode==='循环'){
      for(let r=0;r<Math.max(0,...warmups);r++)p.items.forEach((_,i)=>{if(r<warmups[i])push(i,r,true)});
      for(let r=0;r<Math.max(0,...sets);r++)p.items.forEach((_,i)=>{if(r<sets[i])push(i,r)});
     }else p.items.forEach((_,i)=>{for(let r=0;r<warmups[i];r++)push(i,r,true);for(let r=0;r<sets[i];r++)push(i,r)});
     return order;
    }
    
    const movementProfiles=new Map([
     ['正手高位下拉',{main:['背阔肌','屈肘肌群'],support:['握持'],note:'正手颈前下拉，记录机器配重牌'}],
     ['坐姿器械推胸',{main:['胸大肌'],support:['三角肌前束','肱三头肌'],note:'平推、上斜、下斜共用一个动作；机台和座椅档位可分别记录'}],
     ['硬拉',           {main:['臀大肌','腘绳肌','股四头肌'], support:['腰背支撑','握持'], note:'常规杠铃硬拉'}],
     ['杠铃深蹲',       {main:['股四头肌','臀大肌'],support:['腰背支撑'], note:'杠铃背蹲'}],
     ['山羊挺身',       {main:['臀大肌','腘绳肌'],support:['腰背支撑'],note:'按挺身凳髋伸版本'}],
     ['坐姿杠铃颈前推举',{main:['三角肌前束','肱三头肌'],support:[],note:'坐姿颈前上推'}],
     ['哑铃肩举',       {main:['三角肌前束','肱三头肌'],support:[], note:'按坐姿肩推；站姿还需躯干稳定',conditional:true}],
     ['哑铃推举',       {main:['胸大肌'],support:['三角肌前束','肱三头肌'],note:'暂按平卧哑铃推胸，请核对变式',conditional:true}],
     ['俯身哑铃飞鸟',   {main:['三角肌后束','肩胛后缩肌群'],support:['腰背支撑'],note:'按无胸托的俯身版本'}],
     ['反握高位下拉',   {main:['背阔肌','屈肘肌群'],support:['握持'],note:'反握下拉'}],
     ['对握引体向上',   {main:['背阔肌','屈肘肌群'],support:['握持'],note:'对握引体'}],
     ['屈臂撑',         {main:['肱三头肌','胸大肌'],support:['三角肌前束'],note:'暂按双杠臂屈伸，请核对器械',conditional:true}],
     ['举腿',           {main:['髋屈肌群','腹肌'],support:['握持'],note:'按悬垂举腿；仰卧举腿没有握持需求',conditional:true}],
     ['坐姿杠铃颈后推举',{main:['三角肌前束','肱三头肌'],support:[],note:'颈后路线请按已掌握的变式手选',conditional:true}]
    ]);
    for(const m of window.FitnessCatalog||[])if(m.profile&&!movementProfiles.has(m.name))movementProfiles.set(m.name,m.profile);
    for(const [name,original] of movementProfiles){const refined=FitnessTraining.muscleProfile(name,movementProfiles);if(refined)movementProfiles.set(name,{...original,main:refined.main,support:[...refined.support,...refined.stable]});}
    function pairAdvice(a,b,plan){
     const left=movementProfiles.get(a.name),right=movementProfiles.get(b.name);
     if(!left||!right)return {level:3,reason:'动作标签待补，暂由你核对发力部位和姿势。'};
     const main=left.main.filter(m=>right.main.includes(m));
     const support=[...new Set([...left.main,...left.support])].filter(m=>!main.includes(m)&&(right.main.includes(m)||right.support.includes(m)));
     const shared=[...main,...support].join('、');
     if(!shared)return {level:0,reason:b.name+'主要练'+right.main.join('、')+'，与前一动作的主要发力和持续支撑需求错开。'};
     const manual=Number.isFinite(a.restSec);
     const dense=manual?a.restSec<90:plan.spacing==='紧凑衔接'||(plan.mode==='循环'&&plan.spacing!=='充分休息');
     const speed=b.method===0,back=support.includes('腰背支撑');
     const shortRecovery=speed&&(!manual||a.restSec<baseRest(b));
     const needsRecovery=(main.length>0&&(dense||shortRecovery))||(back&&dense);
     const level=needsRecovery?2:1;
     let reason='连续使用'+shared+'。';if(manual)reason+='前项已设休息 '+restText(a.restSec)+'。';
     if(speed)reason+='进入短组前确认速度和姿势已恢复，必要时延长休息。';
     else if(dense)reason+='若两站衔接很紧，可间隔一个不同发力的动作，或在换站时休息。';
     else if(main.length)reason+='若本来就想集中练这里，可以保留；依据后续次数、速度和现场恢复调整重量或休息。';
     else reason+='留意这个部位是否先于目标肌群疲劳。';
     return {level,reason};
    }
    // 按每站实际参与的轮数展开，轮末到下一轮轮首同样算相邻；传统组只评换动作。
    function transitions(plan){
     const items=plan.items;
     if(plan.mode!=='循环')return items.slice(1).map((_,j)=>({from:j,to:j+1,wrap:false}));
     const edges=new Map();
     const rounds=items.map(x=>Number.isInteger(x.sets)?Math.max(0,Math.min(30,x.sets)):0);
     let prev=-1,lastRound=-1;
     for(let r=0;r<Math.max(0,...rounds);r++){
      items.forEach((_,i)=>{
       if(r>=rounds[i])return;
       const wrap=r!==lastRound;
       if(prev!==-1&&prev!==i)edges.set([prev,i,wrap].join('/'),{from:prev,to:i,wrap});
       prev=i;lastRound=r;
      });
     }
     return [...edges.values()];
    }
    const adviceLabels=['可优先考虑','留意局部疲劳','建议留出恢复','资料待补'];
    function evaluateAppend(plan,item){
     const index=plan.items.length,next={...plan,items:[...plan.items,item]};
     const edges=transitions(next).filter(e=>e.from===index||e.to===index);
     let worst=null;
     for(const edge of edges){
      const a=next.items[edge.from],b=next.items[edge.to];
      const advice=pairAdvice(a,b,plan);
      if(!worst||advice.level>worst.level)worst={...advice,context:(edge.wrap?'跨轮 ':'')+a.name+' → '+b.name};
     }
     return worst||{level:movementProfiles.has(item.name)?0:3,reason:'优先选择本课最想练好、最需要保持表现的动作。',context:''};
    }
    
    const areaMuscles={
     胸:['胸大肌'],背:['背阔肌','肩胛后缩肌群'],肩:['三角肌前束','三角肌后束','三角肌侧束'],手臂:['肱三头肌','屈肘肌群'],
     臀腿:['臀大肌','股四头肌','腘绳肌','髋外展肌','髋内收肌','小腿肌群'],腹:['腹肌']
    };
    function bodyAreas(name){
     const muscles=movementProfiles.get(name)?.main||[];
     return Object.keys(areaMuscles).filter(area=>areaMuscles[area].some(m=>muscles.includes(m)));
    }
    function scopeText(p){return p.focus?.length?p.focus.join('＋'):'全身'}
    
    const demanding=new Set(['硬拉','杠铃深蹲','对握引体向上','屈臂撑']);
    const compound=new Set(['正手高位下拉','坐姿器械推胸','反握高位下拉','哑铃推举','哑铃肩举','坐姿杠铃颈前推举','坐姿杠铃颈后推举']);
    for(const m of window.FitnessCatalog||[]){if(m.compound)compound.add(m.name);if(m.demanding)demanding.add(m.name)}
    function baseRest(x){
     if(x.warmup)return 90;
     const method=x.method??0;
     if(demanding.has(x.name))return [240,180,180][method];
     if(compound.has(x.name))return [180,120,150][method];
     return [180,90,120][method];
    }
    function restBetween(plan,from,to){
     if(!to)return null;
     const circuit=plan.mode==='循环',wrap=circuit&&to.round>from.round;
     const kind=wrap?'轮间':circuit&&from.name!==to.name?'站间':from.name===to.name?'组间':'换动作';
     if(Number.isFinite(from.restSec))return {kind,sec:from.restSec};
     let sec=baseRest(from);
     if(circuit&&from.name!==to.name){
      const full=plan.spacing==='充分休息';
      const nextShort=to.method===0,shared=pairAdvice(from,to,plan).level>0;
      sec=wrap?150:plan.spacing==='紧凑衔接'?45:60;
      if(shared)sec=Math.max(sec,90);
      if(full||nextShort)sec=Math.max(sec,baseRest(to));
      if(shared&&from.method===0)sec=Math.max(sec,baseRest(from));
     }else if(to.method===0)sec=Math.max(sec,baseRest(to));
     return {kind,sec};
    }
    function restText(sec){const m=Math.floor(sec/60),s=sec%60;return (m?m+' 分':'')+(s?s+' 秒':'')||'0 秒'}
    
    function classify(plan,item,history){
     const profile=movementProfiles.get(item.name),areas=bodyAreas(item.name),focus=plan.focus||[];
     const covered=new Set(plan.items.flatMap(x=>bodyAreas(x.name)));
     const matched=areas.filter(a=>!focus.length||focus.includes(a)),fresh=matched.filter(a=>!covered.has(a));
     const advice=evaluateAppend(plan,item);
     const recent=history.filter(h=>areas.some(a=>h.totals[a]));
     const repeat=plan.items.some(x=>x.name===item.name);
     const suitable=Boolean(profile&&matched.length&&advice.level<2&&!repeat&&item.name!=='坐姿杠铃颈后推举');
     const recentSets=recent.filter(h=>h.ago<=2).reduce((sum,h)=>sum+Math.max(...areas.map(a=>h.totals[a]||0)),0);
     return {item,profile,areas,matched,fresh,advice,recent,repeat,suitable,recentSets};
    }
    return {courseCode,ex,draft,count,asUnit,sequence,movementProfiles,pairAdvice,transitions,adviceLabels,evaluateAppend,areaMuscles,bodyAreas,scopeText,baseRest,restBetween,restText,classify,demanding,compound};
  }
  root.FitnessPlan={create};
})(globalThis);
