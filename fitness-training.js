/* Shared reference rules. Actual speed and technique remain the user's stop criteria. */
window.FitnessTraining = {
  kind(name) { return (window.FitnessCatalog||[]).find(m=>m.name===name)?.recordKind||'reps'; },
  canonicalBasis(unit) { return unit==='器械'?'器械配重':unit; },
  loadIn(row, unit) {
    if (row.rawLoad != null && (row.massUnit || 'kg') === unit) return row.rawLoad;
    return unit === 'lb' ? row.kg / 0.45359237 : row.kg;
  },
  halfStep(value) { return Math.round(value * 2) / 2; },
  decimal(value, min, max) {
    const text=String(value).trim();
    if(!/^(?:\d+(?:\.\d{0,2})?|\.\d{1,2})$/.test(text))return null;
    const number=Number(text);
    return Number.isFinite(number)&&number>=min&&number<=max?number:null;
  },
  dialValue(value, steps, step, max) {
    const cents=Math.round(value*100)+steps*Math.round(step*100);
    return Math.min(max,Math.max(0,cents/100));
  },
  dialWindow(value, step, max) {
    return [-1,0,1].map(offset=>{
      const tick=this.dialValue(value,offset,step,max);
      return offset&&tick===value?null:tick;
    });
  },
  dialDefaults(item, last, massUnit, plan) {
    const kind=this.kind(item.name);
    const source=last??plan;
    const load=kind==='cardio'||source?.kg==null?0:this.loadIn(source,massUnit);
    const quantity=kind==='cardio'?Math.round((last?.seconds||0)/60):kind==='seconds'?last?.seconds:last?.reps;
    const [,high]=this.repRange(item);
    const exactMax=kind==='seconds'?3600:kind==='cardio'?180:150;
    const limited=kind==='reps'&&!item.warmup&&!(quantity>high||plan?.reps>high);
    return {weight:Math.round(load*100)/100,quantity:quantity||0,max:limited?high:exactMax,exactMax};
  },
  basisChoices(name, unit) {
    if (name.startsWith('史密斯')) return [...new Set([unit,'每侧挂片','机台总载荷'])];
    if (unit === '器械配重' || unit === '每侧挂片' || unit === '机台总载荷') return [...new Set([unit,'器械配重','每侧挂片','机台总载荷'])];
    return [unit];
  },
  repRange(item) {
    if (item.method === 0) return /硬拉/.test(item.name) ? [2, 4] : [4, 6];
    if (item.method === 1) return [8, 12];
    return [1, 40];
  },
  reference(matches, item, unit) {
    const work = matches.filter(row => !row.warmup && row.reps > 0);
    const usable = work.length ? work : matches;
    const [low] = this.repRange(item);
    const adequate = usable.filter(row => item.method === 2
      ? row.seconds >= 35 && row.seconds <= 45
      : row.reps >= low);
    const last = usable.at(-1), good = adequate.at(-1);
    const assisted = unit === '辅助重量';
    const row = good && (assisted ? good.kg >= last.kg : good.kg <= last.kg) ? good : last;
    return { row, source: row === good ? '上次同条件参考工作组' : '上次实做组 · 建议保守起练' };
  },
  guidance(item, recent) {
    if (!recent) return '';
    if(recent.unit==='辅助重量')return this.progression(item,[recent],recent)?.text||'';
    const [low, high] = this.repRange(item);
    if (item.method === 2) return recent.seconds == null ? '未计时，保持或手动调整重量。' : recent.seconds < 35 ? '时长偏短，恢复后考虑减重。' : '若动作稳定且恢复充分，可尝试小档加重。';
    if (recent.reps < low) return '次数偏少，延长休息或减轻一档。';
    if (recent.reps >= high) return '若速度及动作仍稳定、恢复充分，可手动尝试最小加重档。';
    return '可先保持重量，按现场速度和动作判断。';
  },
  suggestedRest(base, rows, from, to) {
    const samples=[];
    for(let i=0;i<rows.length;i++) {
      const r=rows[i],next=rows[i+1],rest=r.restAfter;
      if(r.skip||r.warmup||r.name!==from.name||r.method!==from.method||r.unit!==from.unit||
         (r.rig||'')!==(from.rig||'')||!Number.isFinite(rest?.actualSec)||rest.endedBy?.startsWith('记组时')||rest.kind!==base.kind||
         rest.nextName!==to.name||rest.nextMethod!==to.method)continue;
      if(from.name===to.name&&from.method===to.method) {
        if(!next||next.day!==r.day||next.name!==r.name||next.method!==r.method||next.skip||next.warmup||next.unit!==r.unit||
           (next.rig||'')!==(r.rig||'')||Math.abs(next.kg-r.kg)>.01||Math.abs(r.kg-from.kg)>.01)continue;
        if(r.method===2&&(r.seconds==null||next.seconds==null))continue;
        samples.push({sec:rest.actualSec,drop:r.method===2?next.seconds<r.seconds-5||next.reps<r.reps:next.reps<r.reps});
      } else samples.push({sec:rest.actualSec,drop:false});
    }
    if(samples.length<3)return base.sec;
    const tail=samples.slice(-5),stable=tail.filter(r=>!r.drop).map(r=>r.sec).sort((a,b)=>a-b);
    const median=stable.length?stable[Math.floor(stable.length/2)]:base.sec;
    const decline=tail.filter(r=>r.drop&&r.sec<=base.sec).length>=2?base.sec+30:base.sec;
    const same=from.name===to.name&&from.method===to.method;
    const lower=same&&stable.length===tail.length&&stable.length>=3&&median<base.sec?Math.max([180,90,60][from.method],base.sec-30):base.sec;
    const proposed=decline>base.sec?Math.max(decline,Math.round(median/30)*30):Math.round(median/30)*30;
    return Math.max(lower,Math.min(base.sec+120,proposed));
  }
};

// The plan slot survives execution reordering; a completed log keeps its existing ID.
Object.assign(window.FitnessTraining, {
  sameLoadContext(row, item, context) {
    return row.name === item.name && row.method === item.method &&
      (row.gymId || '') === (context.gymId || '') &&
      (row.rigId || '') === (context.rigId || '') &&
      this.canonicalBasis(row.unit) === this.canonicalBasis(context.unit) &&
      (row.rig || '未标机台') === (context.rig || '未标机台') &&
      (row.side || '') === (context.side || '');
  },
  compatibleRows(rows, item, context) {
    return rows.filter(r => !r.skip && !r.warmup && (r.recordKind || 'reps') === 'reps' && r.reps > 0 && Number.isFinite(r.kg) && this.sameLoadContext(r, item, context));
  },
  warmupLoad(sessions, day, item, context, plan) {
    let latestDay = '', maximum = null;
    for (const [date, { logs }] of Object.entries(sessions)) {
      if (date >= day || date < latestDay) continue;
      for (const row of logs) {
        if (row.skip || row.warmup || !Number.isFinite(row.kg) || !this.sameLoadContext(row, item, context)) continue;
        if (date > latestDay || row.kg > maximum.kg) {
          latestDay = date;
          maximum = row;
        }
      }
    }
    const reference = maximum || plan;
    const base = reference ? this.loadIn(reference, context.massUnit) : null;
    return { day: latestDay, base, weight: this.halfStep((base ?? 0) * 0.625) };
  },
  progression(item, rows, row) {
    if (!row || row.skip || row.warmup || this.kind(item.name) !== 'reps') return null;
    const [low, high] = this.repRange(item);
    const same = rows.filter(r => Math.abs(r.kg - row.kg) < .0002);
    const upper = r => item.method === 2 ? this.enduranceReady(r) : r.reps >= high;
    if (item.method === 2 && !Number.isFinite(row.seconds)) return {kind:'hold', text:'未计时，暂无法判断耐力进阶条件。'};
    const assisted = row.unit === '辅助重量';
    if (item.method === 2 ? row.seconds < 35 : row.reps < low) return {kind:'reduce',text:assisted?'本组表现低于参考，先恢复，必要时增加一档辅助量。':'本组表现低于参考，先恢复，必要时降低阻力一档。'};
    if (!upper(row)) return {kind:'hold',text:'保持当前负荷，继续观察可比工作组。'};
    const stable = same.length >= 2 && rows.slice(-2).every(r=>Math.abs(r.kg-row.kg)<.0002&&upper(r)) && (item.method !== 2 || Math.abs(same.at(-1).reps - same.at(-2).reps) <= 2);
    if (item.method !== 0 && !stable) return {kind:'observe',text:item.method === 1?'本组达到次数上限，再观察同重量下一组。':'达到参考时长，继续观察同负荷、相近节奏的表现。'};
    if(assisted&&row.kg===0)return {kind:'hold',text:'已达纯自重（0 辅助），保持稳定后可手动切换为额外负重。'};
    return {kind:'increase',stable,text:`${stable?'连续可比组达标':'本组达到短组参考上限'}。若动作、速度与恢复均合适，可尝试${assisted?'减少辅助量':'增加阻力'}的最小可用档。`};
  },
  enduranceReady(row) { return Number.isFinite(row.seconds) && row.seconds >= 35 && row.seconds <= 45 && row.pace !== '掉速'; },
  slotQueue(order) {
    const seen = new Set();
    return order.map((row,index) => {
      let id = row.slotId || `slot-${row.itemIndex}-${row.warmup?'w':'s'}-${row.round}`;
      if (seen.has(id)) id += `-legacy-${index}`;
      seen.add(id);
      return row.slotId===id?row:{...row,slotId:id,cardId:row.cardId??`plan-${row.itemIndex}`};
    });
  },
  sameQueueMovement(left, right) {
    return this.cardKey(left)===this.cardKey(right);
  },
  cardKey(slot) {
    return JSON.stringify([slot.cardId??`plan-${slot.itemIndex}`,slot.name,slot.method]);
  },
  pendingDrafts(order,completed,drafts) {
    return Object.fromEntries(order.slice(completed).flatMap(slot=>{
      const draft=drafts[slot.slotId];
      return draft?.name===slot.name&&draft.method===slot.method?[[slot.slotId,draft]]:[];
    }));
  },
  cardChange(order, completed, targetIndex, change, id) {
    const target=order[targetIndex],prefix=order.slice(0,completed),tail=order.slice(completed);
    const same=slot=>this.sameQueueMovement(slot,target);
    const create=(item,sets,warmups,itemIndex,cardId)=>Array.from({length:sets+warmups},(_,offset)=>({
      ...item,sets,warmupSets:warmups,itemIndex,cardId,slotId:`${id}-${offset+1}`,
      warmup:offset<warmups,round:offset<warmups?offset+1:offset-warmups+1
    }));
    const nextIndex=order.reduce((max,slot)=>Math.max(max,slot.itemIndex??-1),-1)+1;
    if(change.type==='append'){
      if(!Number.isInteger(change.item.sets)||change.item.sets<1||change.item.sets>30||order.length+change.item.sets>1000)return order;
      return [...order,...create(change.item,change.item.sets,0,nextIndex,id)];
    }
    if(!target)return order;
    const done=prefix.filter(same),pending=tail.filter(same);
    const work=order.filter(slot=>same(slot)&&!slot.warmup);
    if(change.type==='add'){
      if(work.length>=30||order.length>=1000)return order;
      const slot={...target,round:work.length+1,sets:work.length+1,warmup:false,slotId:`${id}-1`};
      return [...order,slot];
    }
    if(change.type==='less'){
      if(work.length<=1||!pending.includes(work.at(-1)))return order;
      return order.filter(slot=>slot!==work.at(-1));
    }
    if(change.type==='method'){
      if(done.length||change.method===target.method||![0,1,2].includes(change.method))return order;
      return [...prefix,...tail.map(slot=>same(slot)?{...slot,method:change.method,target:change.method===1?8:null}:slot)];
    }
    const method=change.method??target.method;
    if(change.type!=='replace'||![0,1,2].includes(method)||change.item.name===target.name&&method===target.method)return order;
    const sets=work.length||target.sets,warmups=done.length||this.kind(change.item.name)!=='reps'?0:pending.length-work.length;
    if(order.length-pending.length+sets+warmups>1000)return order;
    const item={...change.item,method,target:method===1?8:null};
    const fresh=create(item,sets,warmups,done.length?nextIndex:target.itemIndex,done.length?id:target.cardId??`plan-${target.itemIndex}`);
    const result=[...prefix];
    if(done.length&&change.mode!=='循环'){
      const position=tail.findIndex(same);
      const others=tail.filter(slot=>!same(slot));
      others.splice(position<0?others.length:position,0,...fresh);
      return [...prefix,...others];
    }
    for(const slot of tail){
      if(!same(slot))result.push(slot);
      else if(fresh.length)result.push(fresh.shift());
    }
    return [...result,...fresh];
  },
  groupDayLogs(logs) {
    const groups=[];
    for(const row of logs){
      let group=groups.at(-1);
      if(!group||group.name!==row.name||group.method!==row.method){
        group={name:row.name,method:row.method,rows:[],warmups:0,skipped:0};
        groups.push(group);
      }
      group.rows.push(row);
      if(row.skip)group.skipped++;
      else if(row.warmup)group.warmups++;
    }
    return groups;
  },
  correctLoggedSet(row, {rawLoad, quantity}) {
    if(!row?.id||row.skip)return null;
    const kind=row.recordKind||'reps',max=kind==='seconds'?3600:kind==='cardio'?180:150;
    if(!Number.isFinite(quantity)||quantity<=0||quantity>max||(kind!=='cardio'&&!Number.isInteger(quantity)))return null;
    if(kind==='seconds'||kind==='cardio'){
      const seconds=kind==='cardio'?Math.round(quantity*60):quantity;
      return seconds>0?{...row,seconds}:null;
    }
    const massUnit=row.massUnit==='lb'?'lb':'kg';
    if(!Number.isFinite(rawLoad)||rawLoad<0||rawLoad>(massUnit==='lb'?1102.5:500))return null;
    return {...row,massUnit,rawLoad,kg:massUnit==='lb'?Math.round(rawLoad*0.45359237*10000)/10000:rawLoad,reps:quantity};
  },
  appendMovement(order, completed, item, idPrefix) {
    const {sets,warmupSets}=item;
    if(!Number.isInteger(sets)||sets<1||sets>15||!Number.isInteger(warmupSets)||warmupSets<0||warmupSets>5)return order;
    const current=order[completed];
    const position=current?order.findLastIndex(slot=>this.sameQueueMovement(slot,current))+1:order.length;
    const itemIndex=order.reduce((max,slot)=>Math.max(max,slot.itemIndex??-1),-1)+1;
    const added=Array.from({length:warmupSets+sets},(_,offset)=>({
      ...item,itemIndex,cardId:idPrefix,round:offset+1,warmup:offset<warmupSets,slotId:`${idPrefix}-${offset+1}`,extra:true,
    }));
    return [...order.slice(0,position),...added,...order.slice(position)];
  },
  removeMovement(order, completed, targetIndex) {
    const target=order[targetIndex];
    if(!target||targetIndex<completed)return order;
    return order.filter((slot,index)=>index<completed||!this.sameQueueMovement(slot,target));
  },
  sessionDisplayQueue(session, sequence=FitnessPlan.create(()=>window.FitnessCatalog||[]).sequence) {
    const order=this.slotQueue(session.runtimeQueue??sequence(session.plan));
    return order.map((slot,index)=>{
      const row=session.logs[index];
      if(!row)return slot;
      const same=slot.name===row.name&&slot.method===row.method;
      const basis=slot.unit===row.unit;
      const {kg,rawLoad,massUnit,rig,...position}=slot;
      if(!same)delete position.restSec;
      const reference=same&&basis?slot:position;
      return {...reference,name:row.name,method:row.method,unit:row.unit,warmup:!!row.warmup,
        target:same?slot.target:row.method===1?8:null};
    });
  },
  sessionPlanGroups(order, logs, mode, cards=false) {
    const groups=[],stations=new Map();
    for(const [index,slot] of order.entries()){
      const key=cards?this.cardKey(slot):JSON.stringify([slot.itemIndex,slot.name,slot.method,slot.unit,slot.target]);
      let group=cards||mode==='循环'?stations.get(key):groups.at(-1)?.key===key?groups.at(-1):null;
      if(!group){
        group={key,item:slot,firstIndex:index,firstPending:-1,sets:0,warmupSets:0,done:0,warmDone:0,skipped:0,completed:[]};
        groups.push(group);stations.set(key,group);
      }
      if(slot.warmup)group.warmupSets++;else group.sets++;
      if(logs[index]?.skip)group.skipped++;
      else if(logs[index]){group.done++;group.completed.push(logs[index]);if(slot.warmup)group.warmDone++;}
      else if(group.firstPending<0)group.firstPending=index;
    }
    return groups;
  },
  effectiveSessionPlan(session, sequence=FitnessPlan.create(()=>window.FitnessCatalog||[]).sequence) {
    const original=sequence(session.plan),order=this.sessionDisplayQueue(session,sequence);
    const fields=['itemIndex','name','method','unit','target','warmup','round','restSec','kg','rawLoad','massUnit','rig'];
    if(order.length===original.length&&order.every((slot,index)=>fields.every(field=>slot[field]===original[index][field])))return session.plan;
    const items=this.sessionPlanGroups(order,session.logs,session.plan.mode).map(group=>{
      const {itemIndex,round,warmup,slotId,cardId,extra,...item}=group.item;
      return {...item,sets:group.sets,warmupSets:group.warmupSets};
    });
    return {...session.plan,items};
  },
  reusableSessionPlan(plan) {
    const items=[];
    for(const item of plan.items){
      let sets=item.sets,warmups=item.warmupSets||0;
      if(!sets&&warmups){sets=1;warmups--;}
      while(warmups>5){items.push({...item,sets:1,warmupSets:5});warmups-=6;}
      while(sets>30){items.push({...item,sets:30,warmupSets:warmups});sets-=30;warmups=0;}
      if(sets)items.push({...item,sets,...(item.warmupSets==null?{}:{warmupSets:warmups})});
    }
    return items.length&&items.length<=20?{...plan,items}:null;
  },
  reorder(order, completed, mode, command, targetIndex=completed) {
    const next=this.slotQueue(order),prefix=next.slice(0,completed),tail=next.slice(completed);
    if(!tail.length||targetIndex<completed||targetIndex>=next.length)return next;
    const current=tail[0],selected=next[targetIndex];
    const same=(a,b)=>this.sameQueueMovement(a,b);
    const section=(a,b)=>a.round===b.round&&!!a.warmup===!!b.warmup;
    if(command==='next'&&mode==='循环') {
      // Keep a station's own earlier warm-up/work slots ahead of its later slots.
      const index=tail.findIndex(r=>same(r,selected));if(index<=0)return next;
      const [row]=tail.splice(index,1);return [...prefix,row,...tail];
    }
    if(mode==='传统组'||command==='later') {
      const group=tail.filter(r=>same(r,selected)),others=tail.filter(r=>!same(r,selected));
      return [...prefix,...(command==='next'?[...group,...others]:[...others,...group])];
    }
    const end=tail.findIndex((r,i)=>i>0&&!section(r,current));
    const roundEnd=end<0?tail.length:end;
    if(roundEnd>1){return [...prefix,...tail.slice(1,roundEnd),current,...tail.slice(roundEnd)]}
    const group=tail.filter(r=>same(r,current)),others=tail.filter(r=>!same(r,current));
    return [...prefix,...others,...group];
  },
  muscleProfile(name, profiles) {
    const original=profiles?.get(name)||(window.FitnessCatalog||[]).find(m=>m.name===name)?.profile;
    if(!original)return null;
    const main=[...original.main],support=[...original.support],stable=[];
    // The original labels combine synergists and support. Separate common static roles for the map.
    const fixed={
      '正手高位下拉':{main:['背阔肌'],support:['屈肘肌群','握持']},'反握高位下拉':{main:['背阔肌'],support:['屈肘肌群','握持']},'对握引体向上':{main:['背阔肌'],support:['屈肘肌群','握持']},
      '坐姿杠铃颈前推举':{main:['三角肌前束','三角肌侧束'],support:['肱三头肌']},'哑铃肩举':{main:['三角肌前束','三角肌侧束'],support:['肱三头肌']},'坐姿杠铃颈后推举':{main:['三角肌侧束','三角肌前束'],support:['肱三头肌']}
    }[name];
    if(fixed){main.splice(0,main.length,...fixed.main);support.splice(0,support.length,...fixed.support)}
    for(let i=support.length-1;i>=0;i--){const m=support[i];if(['握持','腰背支撑','腹肌'].includes(m)||['平板支撑','侧平板支撑','鸟狗式'].includes(name)){stable.push(m);support.splice(i,1)}}
    return {main:[...new Set(main)],support:[...new Set(support.filter(m=>!main.includes(m)))],stable:[...new Set(stable.filter(m=>!main.includes(m)))],conditional:!!original.conditional};
  },
  muscleSummary(rows, plans, profiles) {
    const groups=new Map(),seen=new Set();let unknown=0,uncertain=0;
    const region = m => ({'握持':'前臂肌群','腰背支撑':'腰背','肩胛后缩肌群':'上背肌群'}[m]||m);
    function add(row,planned){
      if(this.kind(row.name)==='cardio'||row.recordKind==='cardio'||row.warmup||row.skip||row.skipped)return;
      if(!planned&&(!row.reps&&!row.seconds))return;
      const id=row.id||row.sourceId;if(!planned&&id){if(seen.has(id))return;seen.add(id)}
      const p=this.muscleProfile(row.name,profiles);if(!p){if(!planned)unknown++;return}if(p.conditional&&!planned)uncertain++;
      const count=planned?Math.max(0,Number(row.sets)||0):1;
      for(const [role,labels] of Object.entries({main:p.main,support:p.support,stable:p.stable}))for(const name of new Set(labels.map(region))){
        const g=groups.get(name)||{main:0,support:0,stable:0,plan:0,actions:new Map(),last:null,sides:{左:0,右:0,未分侧:0}};groups.set(name,g);
        if(planned){if(role==='main')g.plan+=count;continue}
        g[role]+=count;const k=row.name+' · '+({main:'主练',support:'协同',stable:'支撑'}[role]);g.actions.set(k,(g.actions.get(k)||0)+count);
        if(role==='main')g.sides[['左','右'].includes(row.side)?row.side:'未分侧']+=count;
        if(row.day&&(!g.last||row.day>g.last))g.last=row.day;
      }
    }
    rows.forEach(r=>add.call(this,r,false));plans.forEach(p=>add.call(this,p,true));return {groups,unknown,uncertain};
  }
});

// The picker groups the existing ranked recommendations without changing their eligibility.
Object.assign(window.FitnessTraining, {
  arrangementEquipment(name, unit) {
    const known=(window.FitnessCatalog||[]).find(m=>m.name===name);
    if(known?.equipmentType)return known.equipmentType;
    if(name.startsWith('史密斯'))return '史密斯架';
    const byUnit={'杠铃总重':'杠铃','哑铃单只':'哑铃','额外负重':'自重','器械配重':'固定器械','器械':'固定器械','辅助重量':'固定器械','每侧挂片':'固定器械','机台总载荷':'固定器械','有氧时长':'有氧器械'};
    return byUnit[unit]||'待分类';
  },
  arrangementGroups(entries, focus, muscle, unitFor) {
    const areaOrder=['胸','背','肩','手臂','臀腿','腹','有氧','待分类'];
    const labels={胸:'胸部',背:'背部',肩:'肩部',手臂:'手臂',臀腿:'臀腿',腹:'核心',有氧:'有氧',待分类:'待分类'};
    const extraAreas={'髋屈肌群':'臀腿','腰背':'背','上背肌群':'背','前臂肌群':'手臂'};
    const equipmentOrder=['固定器械','绳索','哑铃','杠铃','史密斯架','自重','有氧器械','待分类'];
    const groups=new Map();
    for(const entry of entries){
      const name=entry.item.name;
      let areas=[...new Set([...entry.areas,...(entry.profile?.main||[]).map(m=>extraAreas[m]).filter(Boolean)])];
      if(this.kind(name)==='cardio')areas=['有氧'];
      if(!areas.length)areas=['待分类'];
      if(muscle){const selectedArea=extraAreas[muscle]||({'胸大肌':'胸','背阔肌':'背','肩胛后缩肌群':'背','三角肌前束':'肩','三角肌侧束':'肩','三角肌后束':'肩','屈肘肌群':'手臂','肱三头肌':'手臂','臀大肌':'臀腿','股四头肌':'臀腿','腘绳肌':'臀腿','髋外展肌':'臀腿','髋内收肌':'臀腿','小腿肌群':'臀腿','腹肌':'腹'}[muscle]);if(areas.includes(selectedArea))areas=[selectedArea];}
      const equipment=this.arrangementEquipment(name,unitFor(name));
      for(const area of areas){
        if(!groups.has(area))groups.set(area,{key:area,label:labels[area]||area,entries:[],equipment:new Map()});
        const group=groups.get(area);group.entries.push(entry);
        if(!group.equipment.has(equipment))group.equipment.set(equipment,[]);
        group.equipment.get(equipment).push(entry);
      }
    }
    const priority=area=>focus.includes(area)?0:1;
    return [...groups.values()].sort((a,b)=>priority(a.key)-priority(b.key)||areaOrder.indexOf(a.key)-areaOrder.indexOf(b.key)).map(group=>({...group,equipment:[...group.equipment].sort((a,b)=>equipmentOrder.indexOf(a[0])-equipmentOrder.indexOf(b[0]))}));
  },
  renderArrangementGroups(box, entries, host, key, focus, muscle, unitFor, renderEntry) {
    const groups=this.arrangementGroups(entries,focus,muscle,unitFor);
    const state=host._arrangementPicker||(host._arrangementPicker={});
    const selection=state[key]||(state[key]={area:null,equipment:{},muscle:''});
    if(selection.muscle!==muscle){selection.muscle=muscle;selection.area=muscle?groups[0]?.key:null;selection.equipment={};}
    const category=(parent,label,count,open,cls)=>{
      const details=document.createElement('details');details.className=cls;details.open=!!open;
      const summary=document.createElement('summary');summary.textContent=`${label} · ${count}`;details.append(summary);parent.append(details);return details;
    };
    for(const group of groups){
      const area=category(box,group.label,group.entries.length,selection.area===group.key,'moveArea');
      area.querySelector('summary').onclick=()=>{selection.area=area.open?null:group.key;for(const sibling of box.querySelectorAll(':scope > .moveArea'))if(sibling!==area)sibling.open=false;};
      for(const [equipment,items] of group.equipment){
        const equipmentBox=category(area,equipment,items.length,selection.equipment[group.key]===equipment,'moveEquipment');
        equipmentBox.querySelector('summary').onclick=()=>{selection.equipment[group.key]=equipmentBox.open?null:equipment;for(const sibling of area.querySelectorAll(':scope > .moveEquipment'))if(sibling!==equipmentBox)sibling.open=false;};
        for(const entry of items)equipmentBox.append(renderEntry(entry));
      }
    }
  }
});

/* Shared, offline, interactive anatomical region map. Geometry is schematic. */
window.FitnessTraining.mountMuscleMap = function(host, { data, onPlan }) {
  if(host._muscleMap){host._muscleMap.refresh=data;host._muscleMap.update();return host._muscleMap;}
  const el=(tag,text,cls)=>{const n=document.createElement(tag);if(text!=null)n.textContent=text;if(cls)n.className=cls;return n};
  const button=(text,fn)=>{const n=el('button',text);n.type='button';n.onclick=fn;return n};
  const root=el('div',null,'muscle-panel'),tools=el('div',null,'muscle-tools'),period=el('div',null,'muscle-tools'),detail=el('div',null,'muscle-detail');
  const ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg');svg.setAttribute('viewBox','0 0 440 366');svg.setAttribute('aria-label','人体正反面肌群分布');
  const legend=el('div',null,'muscle-legend'),colors=['#34474d','#659980','#89bfa0','#e7bb7d'];
  ['0组','1–2组','3–5组','6组及以上'].forEach((label,i)=>{const span=el('span'),dot=el('i');dot.style.background=colors[i];span.append(dot,document.createTextNode(label));legend.append(span)});
  const rangeLabel=el('p',null,'cue');
  const modes=[['main','实际主练'],['support','动态协同'],['stable','稳定支撑'],['plan','计划主练']],modeButtons=new Map(),rangeButtons=new Map();let mode='main',days=7,chosen='胸大肌';
  for(const [value,label] of modes){const b=button(label,()=>{mode=value;update()});modeButtons.set(value,b);tools.append(b)}
  for(const n of [7,28]){const b=button(n===7?'本周':'最近28天',()=>{days=n;update()});rangeButtons.set(n,b);period.append(b)}
  const base='M 77 58 Q 62 58 53 70 L 39 117 L 29 161 L 22 186 Q 22 196 29 197 L 38 171 L 52 131 L 63 107 L 66 145 L 56 184 L 59 230 L 63 280 L 67 328 L 76 336 L 91 336 L 91 329 L 86 320 L 90 277 L 93 231 L 100 190 L 107 231 L 110 277 L 113 320 L 109 329 L 109 336 L 124 336 L 133 328 L 137 280 L 141 230 L 144 184 L 134 145 L 137 107 L 148 131 L 162 171 L 171 197 Q 178 196 178 186 L 171 161 L 161 117 L 147 70 Q 138 58 123 58 L 114 50 L 114 37 L 86 37 L 86 50 Z';
  const front={'三角肌前束':'M77 62 Q65 62 59 77 L67 96 Q81 90 82 67Z','三角肌侧束':'M64 63 Q53 66 51 84 L56 97 L66 89Z','胸大肌':'M84 65 L99 67 L99 102 Q84 104 70 96 Q75 79 84 65Z','屈肘肌群':'M54 95 Q66 100 60 126 L45 148 L42 132Z','前臂肌群':'M44 148 L55 131 L42 172 L31 184 L34 165Z','腹肌':'M99 107 L82 103 L72 119 L73 151 L85 167 L99 173Z','髋屈肌群':'M76 157 L98 175 L95 190 L70 178Z','髋内收肌':'M99 192 L96 229 L90 255 L85 222 L89 203Z','股四头肌':'M69 180 L94 193 L83 255 L65 255 L62 212Z','小腿肌群':'M66 261 L88 262 L86 309 L74 321 L69 298Z'};
  const back={'上背肌群':'M90 53 L99 60 L99 105 L78 89 L73 66Z','三角肌后束':'M75 61 Q63 60 58 77 L66 100 L82 81Z','三角肌侧束':'M62 63 Q53 66 51 84 L56 97 L64 87Z','肱三头肌':'M54 95 L66 105 L58 130 L44 149 L42 132Z','前臂肌群':'M44 149 L57 135 L42 173 L31 184 L34 165Z','背阔肌':'M79 91 L99 105 L99 139 L83 153 L69 132 L72 108Z','腰背':'M99 142 L86 141 L77 163 L98 177Z','髋外展肌':'M67 158 L77 167 L71 184 L61 193 L59 181Z','臀大肌':'M77 169 L99 181 L99 204 Q84 220 66 202 L70 187Z','腘绳肌':'M64 208 L91 207 L89 258 L66 259Z','小腿肌群':'M66 262 Q83 255 88 267 L86 307 L73 321 L67 294Z'};
  function shape(tag,attrs,parent){const n=document.createElementNS(ns,tag);for(const [k,v] of Object.entries(attrs))n.setAttribute(k,v);parent.append(n);return n}
  function person(x,map,label){const g=shape('g',{transform:`translate(${x} 0)`},svg);shape('ellipse',{cx:100,cy:26,rx:22,ry:25,class:'muscle-body'},g);shape('path',{d:base,class:'muscle-body'},g);for(const [muscle,d] of Object.entries(map)){const area=shape('g',{'data-muscle':muscle,role:'button',tabindex:'0','aria-label':muscle},g);shape('title',{},area).textContent=muscle;shape('path',{d,class:'muscle-region'},area);shape('path',{d,class:'muscle-region',transform:'translate(200 0) scale(-1 1)'},area);area.onclick=()=>{chosen=muscle;update()};area.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();chosen=muscle;update()}}}shape('text',{x:100,y:356,fill:'#d7e4dc','text-anchor':'middle','font-size':13},g).textContent=label}
  person(5,front,'正面');person(235,back,'背面');
  const picker=el('select');picker.setAttribute('aria-label','查看肌群');picker.onchange=()=>{chosen=picker.value;update()};
  root.append(period,rangeLabel,tools,svg,legend,picker,detail);host.replaceChildren(root);
  const api={refresh:data,update};host._muscleMap=api;
  function update(){
    const result=api.refresh(days);rangeLabel.textContent=result.start&&result.end?result.start+' 至 '+result.end:'';const summary=window.FitnessTraining.muscleSummary(result.rows,result.plans,result.profiles);
    const names=[...new Set([...Object.keys(front),...Object.keys(back),...summary.groups.keys()])];
    picker.replaceChildren(...names.map(n=>new Option(n,n)));picker.value=chosen;
    for(const [key,b] of modeButtons)b.setAttribute('aria-pressed',String(key===mode));for(const [key,b] of rangeButtons)b.setAttribute('aria-pressed',String(key===days));
    for(const area of svg.querySelectorAll('[data-muscle]')){const n=summary.groups.get(area.dataset.muscle)?.[mode]||0;for(const path of area.querySelectorAll('path')){path.setAttribute('fill',colors[n===0?0:n<=2?1:n<=5?2:3]);path.classList.toggle('chosen',chosen===area.dataset.muscle)}}
    const v=summary.groups.get(chosen)||{main:0,support:0,stable:0,plan:0,actions:new Map(),last:null,sides:{左:0,右:0,未分侧:0}};
    detail.replaceChildren(el('b',chosen),el('div',(v[mode]||0)+' '+({'main':'主练','support':'协同','stable':'支撑','plan':'计划主练'}[mode])+'组','muscle-count'),el('p',`实际 ${v.main} 主练 · ${v.support} 协同 · ${v.stable} 支撑 · 计划 ${v.plan} 主练`),el('p',v.last?'最近记录 '+v.last:'当前范围暂无实绩'));if(v.sides.左||v.sides.右)detail.append(el('p',`主练侧别：左 ${v.sides.左} · 右 ${v.sides.右} · 双侧／未分侧 ${v.sides.未分侧}`));
    const list=el('ul');for(const [action,count] of v.actions)list.append(el('li',action+' '+count+' 组'));if(v.actions.size)detail.append(list);
    if(summary.unknown||summary.uncertain)detail.append(el('p',`未标注 ${summary.unknown} 组 · 变式待核 ${summary.uncertain} 组`,'cue'));
    detail.append(el('p','颜色按当前口径组数，主练、协同与支撑分别计数。','cue'));if(onPlan)detail.append(button('按此肌群编排',()=>onPlan(chosen)));
  }
  update();return api;
};
