const stretchSvg=(()=>{
  const ink='#142b4b',near='#f1f8ff',far='#97b8d7',warm='#ff8c5a',blue='#7bd0ff';
  const line=(path,color,width)=>`<path d="${path}" stroke="${color}" stroke-width="${width}"/>`;
  const body=path=>`<path d="${path}" fill="#cce3f8" stroke="${ink}" stroke-width="1.5"/>`;
  const limb=(path,width=8,color=near)=>line(path,ink,width+2.5)+line(path,color,width);
  const target=(path,width=8)=>line(path,warm,width);
  const guide=path=>line(path,'#7699bc',2.5);
  const arrow=path=>limb(path,3.5,blue);
  const head=(cx,cy,radius,profile=false)=>`<circle cx="${cx}" cy="${cy}" r="${radius}" fill="${near}"/>`+
    (profile?`<path fill="${near}" d="M${cx-radius+2} ${cy-4}l-5 7h6Z"/>`:'');
  const floor=guide('M12 132H144');
  const wall=guide('M21 132V9M14 24l7 -7M14 48l7 -7M14 72l7 -7M14 96l7 -7M14 120l7 -7');
  const upper=limb('M63 105L59 129M93 105L97 129',17,far)+
    body('M71 32V39L54 43Q46 46 51 61L60 92L56 111Q78 118 100 111L96 92L105 61Q110 46 102 43L85 39V32Z');
  const front=upper+head(78,21,13);
  const standing=limb('M71 70L63 126H55M85 70L93 126H101',9);
  const profile=body('M72 23L71 30Q61 38 68 52L69 71Q77 79 88 71L84 52Q92 34 81 30L80 23Z')+head(75,15,9,true);
  const poses={
    '胸大肌':['正面','转离门框','肩膀放松',
      guide('M133 131V8H98M141 131V8')+front+
      limb('M53 48L41 82L45 112',10,far)+limb('M102 49L130 49V15',10)+
      target('M85 54Q94 49 104 50M85 61L98 56',7)+
      arrow('M100 76Q74 93 47 72M48 83L47 72L58 71')],
    '背阔肌':['侧面','臀部后坐','拉长腋下',
      wall+floor+limb('M104 70L81 96L87 126H77',9,far)+limb('M111 69L94 96L104 126H92',10)+
      limb('M67 47L66 69L86 85',7,far)+body('M59 44L66 37Q82 42 100 56L114 62Q124 70 111 77L94 67Q72 62 59 44Z')+
      line('M62 46L54 43',near,8)+head(49,43,9,true)+limb('M69 43L46 21L24 12V7')+target('M74 51Q83 58 98 62')+
      arrow('M113 48L140 61M129 65L140 61L136 50')],
    '上背肌群':['背面','双肘前送','肩胛分开',
      limb('M53 50Q31 72 58 73M103 50Q125 72 98 73',12,far)+front+
      target('M69 52Q60 60 68 72M87 52Q96 60 88 72',11)+
      limb('M47 46L65 54M109 46L91 54',8)+line('M78 45V80',far,2)+
      arrow('M68 85L38 92M45 82L38 92L49 97M88 85L118 92M111 82L118 92L107 97')],
    '三角肌前束':['侧面','身体转开','手掌贴墙',
      guide('M139 10V131M139 43l7 -7M139 68l7 -7M139 93l7 -7M139 118l7 -7')+
      limb('M68 105L59 128M83 105L91 128',16,far)+limb('M65 50L49 79L48 108',10,far)+
      body('M63 31L64 40Q50 54 60 71L62 108Q74 115 94 108L85 78Q98 46 77 40L76 31Z')+
      head(66,21,13,true)+limb('M78 52L104 71L134 76V63',10)+target('M71 56Q70 45 81 49',10)+
      arrow('M88 87Q58 100 31 78M33 90L31 78L43 78')],
    '三角肌侧束':['正面','斜向对侧腰','避免耸肩',
      front+limb('M53 50L44 78L87 71',10,far)+limb('M103 49L81 80L50 100',11)+
      limb('M74 77Q85 80 89 70',7)+target('M102 46Q110 49 103 59',9)+
      arrow('M92 90L64 109M68 98L64 109L76 109')],
    '三角肌后束':['正面','横拉向胸口','沉肩',
      front+limb('M52 51L68 85L74 46',10,far)+limb('M104 49L68 58L31 55',11)+
      limb('M69 72L74 45',9)+target('M107 56Q113 46 102 44',9)+
      arrow('M63 39L29 39M38 31L29 39L38 47')],
    '股四头肌':['侧面','脚跟靠臀','双膝并拢',
      wall+floor+limb('M73 70L70 98L71 126H60',10,far)+limb('M72 37L46 44L25 35V25',8,far)+profile+
      limb('M81 71L81 99L104 78L115 87',10)+limb('M79 37L99 53L104 78')+
      target('M79 76L79 92')+arrow('M126 89Q130 73 114 63M126 62L114 63L116 74')],
    '腘绳肌':['侧面','从髋部前倾','脚跟着地',
      floor+limb('M98 72L83 100L102 126H90',10,far)+limb('M94 74L61 97L38 126L29 114',10)+
      limb('M61 44L48 67L65 91',7,far)+body('M55 43L63 35Q83 45 104 68Q110 81 93 81L68 61Q56 56 55 43Z')+
      head(49,32,10,true)+limb('M65 46L59 69L71 89')+target('M88 81L68 96')+
      arrow('M45 12Q20 20 21 49M13 40L21 49L30 40')],
    '臀大肌':['正面','屈髋前倾','别压膝盖',
      floor+guide('M32 94H137M47 94L40 131M110 94L118 131')+
      limb('M69 84L54 86L54 126H42',11,far)+
      body('M67 30L49 38L61 85Q78 94 96 85L96 38L81 30Z')+head(70,24,12)+
      limb('M52 42L31 62L36 90M93 42L129 49L133 90',7)+
      limb('M88 85L120 58',13,far)+limb('M120 58L55 75L45 66',10)+target('M85 84Q92 87 98 78',9)+
      arrow('M24 25Q11 42 19 61M10 54L19 61L23 50')],
    '小腿肌群':['侧面','重心前移','后跟贴地',
      wall+floor+limb('M79 75L44 89L43 126H32',10,far)+limb('M53 44L25 55V44',7,far)+
      body('M47 30L56 26Q71 29 72 45L89 70Q88 82 76 78L51 49Z')+head(47,21,9,true)+
      limb('M59 39L25 36V26')+limb('M82 73L106 99L130 126H116',10)+target('M109 101L121 115')+
      arrow('M60 66H30M39 58L30 66L39 74')],
    '腹肌':['正面','躯干侧弯','骨盆稳定',
      floor+standing+body('M55 37L64 31Q88 33 88 70Q79 77 67 70Q71 54 54 47Z')+head(55,25,9)+
      limb('M56 43L49 63L55 86',7,far)+limb('M74 39Q69 13 39 10')+target('M80 45Q85 55 84 65')+
      arrow('M103 43Q98 18 78 10M90 8L78 10L82 22')],
    '腰背':['斜侧面','上身放松','前臂搭腿',
      floor+guide('M75 84H122M82 85L85 131M115 85L121 131')+
      limb('M93 78L43 80L32 126H21',11,far)+limb('M101 78L72 85L76 126H64',11)+
      body('M49 49Q85 18 108 67L111 78Q104 86 91 78Q81 55 60 63L49 59Z')+
      head(39,57,11,true)+target('M89 50Q99 57 102 70',10)+
      limb('M56 55L52 72L29 79',8,far)+limb('M66 52L83 73L55 84')+
      arrow('M113 27Q130 42 129 62M121 53L129 62L137 53')],
    '屈肘肌群':['侧面','手臂后抬','掌心向外',
      limb('M58 106L50 128M73 106L84 128',16,far)+limb('M52 51L37 81L40 111',10,far)+
      body('M50 32L50 40Q34 53 47 76L46 109Q63 114 83 109L72 78Q86 48 64 40L64 31Z')+
      head(52,21,13,true)+limb('M64 51L97 70L131 84',11)+target('M70 57Q79 66 91 69',9)+
      line('M129 81L141 84M129 87L140 90',near,3)+arrow('M114 65Q128 56 132 36M122 43L132 36L138 47')],
    '肱三头肌':['背面','轻托手肘','收住肋骨',
      limb('M66 112L62 130M90 112L94 130',15,far)+body('M72 52L56 59L63 111Q78 118 94 111L100 59L84 52Z')+
      head(78,41,12)+limb('M98 63L111 31L55 17',9,far)+limb('M58 61L51 18L75 60',10)+
      target('M55 54L51 29',9)+limb('M61 17Q49 11 47 21',7)+arrow('M17 22L36 22M28 15L36 22L28 29')],
    '前臂肌群':['斜侧面','手指向下','手肘放松',
      limb('M107 105L98 128M123 105L132 128',16,far)+
      body('M100 34L96 42Q85 48 97 77L96 111Q112 116 133 110L128 79Q143 49 115 40L114 32Z')+
      head(105,23,13,true)+limb('M100 51L72 89L29 78',10,far)+
      limb('M117 52L71 52L28 52L24 75',10)+target('M64 50L36 50',8)+
      limb('M39 80L22 76',7)+arrow('M13 41Q5 58 12 74M5 68L12 74L17 65')],
    '髋屈肌群':['侧面','骨盆前移','收腹不塌腰',
      floor+limb('M73 71L40 90L39 126H27',10,far)+limb('M70 37L55 51L69 61',7,far)+profile+
      limb('M80 71L98 105L130 123L122 128',10)+target('M76 67L84 82',9)+
      limb('M80 36L96 52L83 61',7)+arrow('M61 68H29M38 60L29 68L38 76')],
    '髋内收肌':['正面','向屈膝侧移','两脚贴地',
      floor+limb('M58 77L28 91L28 126H17',10,far)+limb('M68 77L103 102L133 126H121',10)+
      body('M47 39L34 45L49 80Q64 86 77 76L60 40Z')+line('M50 43L47 35',near,8)+head(45,29,10)+
      limb('M38 47L25 66L39 84M59 46L79 62L72 69',7)+target('M73 84L97 102')+
      arrow('M120 66H90M99 58L90 66L99 74')],
    '髋外展肌':['正面','臀部靠墙','近墙脚在后',
      floor+guide('M132 8V132M132 22l7 -7M132 46l7 -7M132 70l7 -7M132 94l7 -7M132 118l7 -7')+
      limb('M94 72L73 99L54 126H45',9,far)+limb('M79 72L84 99L87 126H97',10)+
      body('M62 32L81 32Q79 50 100 68L96 78L75 77L62 53Z')+line('M71 35L70 26',near,8)+head(70,19,10)+
      limb('M79 36L104 45L128 34V24M62 37L47 58L73 66',7)+target('M91 61Q102 70 92 79')+
      arrow('M105 69H124M116 62L124 69L116 76')],
    '轻活动':['侧面','原地慢走','轻摆双臂',
      floor+limb('M72 70L49 91L61 113H51',10,far)+limb('M72 37L94 54L110 59',8,far)+profile+
      limb('M82 72L86 98L86 126H74',10)+limb('M79 37L62 60L40 52')+
      target('M69 74L54 87')+target('M76 41L65 56',7)+
      arrow('M36 108Q27 98 32 82M23 89L32 82L38 92M59 73Q34 70 27 48M23 59L27 48L38 53')]
  };
  return (muscle,mirror=false)=>{
    const [view,direction,tip,pose]=poses[muscle];
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 260 140" fill="none" stroke-linecap="round" stroke-linejoin="round">
      <g${mirror?' transform="translate(156 0) scale(-1 1)"':''}>${pose}</g>
      <path d="M157 20V120" stroke="#385475"/>
      <g text-anchor="middle" font-family="sans-serif" font-size="14" font-weight="bold">
        <text x="209" y="29" font-size="12" font-weight="normal" fill="#bfd4ed">${view}</text>
        <text x="209" y="54" fill="${warm}">${muscle}</text>
        <text x="209" y="87" fill="${blue}">${direction}</text>
        <text x="209" y="111" fill="${near}">${tip}</text>
      </g>
    </svg>`;
  };
})();

/* Shared reference rules. Actual speed and technique remain the user's stop criteria. */
window.FitnessTraining = {
  kind(name) { return (window.FitnessCatalog||[]).find(m=>m.name===name)?.recordKind||'reps'; },
  canonicalBasis(unit) { return unit==='器械'?'器械配重':unit; },
  barPresets:{奥杆:20,小曲杆:10,史密斯杆:10,女子杆:15,'纯挂片/无杆':0},
  defaultBar(item) {
    const move=window.FitnessCatalog?.find(entry=>entry.name===item.name);
    const smith=move?.capability==='smith'||item.name.includes('史密斯');
    const custom=!move&&(item.usesBar||item.useBar||item.barPreset||['用杆','杠铃总重','每侧挂片'].includes(item.unit));
    if(!smith&&move?.capability!=='barbell'&&!custom)return null;
    const barPreset=smith?'史密斯杆':/曲杆|^坐姿杠铃颈[前后]推举$|^杠铃弯举$/.test(item.name)?'小曲杆':'奥杆';
    return {barPreset,barKg:this.barPresets[barPreset]};
  },
  barFor(state,item,gymId=state.currentGymId) {
    const action=state.actions.find(entry=>entry.name===item.name);
    const bar=this.defaultBar(action||item);
    if(!bar)return null;
    const saved=state.bars?.[JSON.stringify([gymId,item.name])];
    return saved&&Number.isFinite(saved.barKg)&&saved.barKg>=0?saved:bar;
  },
  total(plate,barKg) { return Number((plate*2+barKg).toFixed(4)); },
  resistance(row) {
    if(row.unit!=='每侧挂片')return row.kg;
    return row.totalLoad??this.total(row.kg,row.barKg??this.defaultBar(row)?.barKg??0);
  },
  plateFor(total,barKg,step=1.25) {
    return Math.max(0,Math.round((total-barKg)/(2*step))*step);
  },
  barItem(item,bar) {
    if(!bar)return item;
    const result={...item,unit:'每侧挂片',massUnit:'kg'};
    if(item.kg!=null){
      const oldTotal=['杠铃总重','机台总载荷'].includes(item.unit);
      result.kg=result.rawLoad=oldTotal?this.plateFor(item.kg,bar.barKg,.25):item.kg;
    }
    return result;
  },
  planLoad(state,item,gymId) {
    const bar=this.barFor(state,item,gymId);
    if(!bar)return item;
    const action=state.actions.find(entry=>entry.name===item.name);
    return this.barItem({...item,unit:item.unit??action?.legacyUnit},bar);
  },
  suggestedLoad(row,context) {
    if(context.barKg==null)return this.loadIn(row,context.massUnit);
    if(row.barKg===context.barKg||row.barKg==null)return row.kg;
    return this.plateFor(this.resistance(row),context.barKg);
  },
  warmupFor(base,context) {
    if(base==null)return {base:null,weight:0};
    if(context.barKg!=null){
      const weight=this.plateFor(base*.625,context.barKg);
      return {base,weight,totalLoad:this.total(weight,context.barKg)};
    }
    return {base,weight:this.halfStep(base*.625)};
  },
  nextPlate(row,barKg,step=1.25) {
    const total=this.resistance(row);
    const target=this.plateFor(total+2*step,barKg);
    return this.total(target,barKg)>total?target:target+1.25;
  },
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
    if (this.defaultBar({name,unit})) return ['每侧挂片'];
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
    const row = good && (assisted ? good.kg >= last.kg : this.resistance(good) <= this.resistance(last)) ? good : last;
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
           (next.rig||'')!==(r.rig||'')||Math.abs(this.resistance(next)-this.resistance(r))>.01||Math.abs(this.resistance(r)-this.resistance(from))>.01)continue;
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
    return rows.filter(r => !r.skip && !r.skipped && !r.warmup && (r.recordKind || 'reps') === 'reps' && r.reps > 0 && Number.isFinite(r.kg) && this.sameLoadContext(r, item, context));
  },
  freeWeight(item) {
    const move=window.FitnessCatalog?.find(entry=>entry.name===item.name);
    if(move)return ['barbell','dumbbell'].includes(move.capability);
    return !/史密斯|机台|器械|专机|辅助|绳索|龙门架/.test(item.name)&&
      (item.unit==='哑铃单只'||!!this.defaultBar(item));
  },
  loadHistory(sessions,day,item,context,includeToday=true) {
    const local=[],other=[];
    for(const date of Object.keys(sessions).sort()){
      if(date>day||!includeToday&&date===day)continue;
      const session=sessions[date];
      for(const entry of session.logs){
        if(entry.name!==item.name)continue;
        const gymId=entry.gymId||session.planGymId||session.plan?.gymId||(context.gymId?'gym-default':'');
        const row={...entry,gymId,day:date},here=gymId===(context.gymId||'');
        const match=here?context:{...context,gymId,rig:row.rig,rigId:row.rigId};
        if(this.compatibleRows([row],item,match).length)(here?local:other).push(row);
      }
    }
    const foreign=local.length?null:other.at(-1);
    const cross=!!foreign&&this.freeWeight({...item,unit:context.unit});
    const rows=cross?other.filter(row=>row.gymId===foreign.gymId):local;
    const last=rows.at(-1),latest=rows.filter(row=>row.day===last.day);
    const recommended=last?this.reference(latest,item,context.unit).row:null;
    const maximum=latest.reduce((best,row)=>!best||this.resistance(row)>this.resistance(best)?row:best,null);
    return {rows,last,recommended,maximum,foreign,cross};
  },
  warmupLoad(sessions, day, item, context, plan) {
    const {maximum}=this.loadHistory(sessions,day,item,context,false);
    const reference=maximum||plan;
    const meta=context.unit==='每侧挂片'?{...this.defaultBar(item),...context}:context;
    const base=!reference?null:meta.barKg!=null?this.resistance({...item,...meta,...reference}):this.loadIn(reference,meta.massUnit);
    return {day:maximum?.day||'',...this.warmupFor(base,meta)};
  },
  progression(item, rows, row) {
    if (!row || row.skip || row.warmup || this.kind(item.name) !== 'reps') return null;
    const [low, high] = this.repRange(item);
    const comparable=entry=>Math.abs(this.resistance(entry)-this.resistance(row))<.0002;
    const same = rows.filter(comparable);
    const upper = r => item.method === 2 ? this.enduranceReady(r) : r.reps >= high;
    if (item.method === 2 && !Number.isFinite(row.seconds)) return {kind:'hold', text:'未计时，暂无法判断耐力进阶条件。'};
    const assisted = row.unit === '辅助重量';
    if (item.method === 2 ? row.seconds < 35 : row.reps < low) return {kind:'reduce',text:assisted?'本组表现低于参考，先恢复，必要时增加一档辅助量。':'本组表现低于参考，先恢复，必要时降低阻力一档。'};
    if (!upper(row)) return {kind:'hold',text:'保持当前负荷，继续观察可比工作组。'};
    const stable = same.length >= 2 && rows.slice(-2).every(r=>comparable(r)&&upper(r)) && (item.method !== 2 || Math.abs(same.at(-1).reps - same.at(-2).reps) <= 2);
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
    const corrected={...row,massUnit,rawLoad,kg:massUnit==='lb'?Math.round(rawLoad*0.45359237*10000)/10000:rawLoad,reps:quantity};
    if(row.barKg!=null&&corrected.kg!==row.kg)corrected.totalLoad=this.total(corrected.kg,row.barKg);
    return corrected;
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
  stretchCards:[
    ['胸大肌','门框开胸','前臂轻贴门框，肩膀放松，身体缓慢转离。','呼气时轻转躯干。'],
    ['背阔肌','扶墙侧伸','一手扶高处，臀部向后坐，腋下向外延伸。','吸气时扩张侧肋。'],
    ['上背肌群','抱肩展背','双臂环抱肩膀，手肘向前送，肩胛骨分开。','吸气时感受背部展开。',false],
    ['三角肌前束','扶墙展肩','手掌在身侧略靠后贴墙，肘微屈，身体轻轻转开。','呼气时沉肩。'],
    ['三角肌侧束','体前引臂','手臂斜向对侧腰部，另一手托住上臂轻拉，避免耸肩。','呼气时放松肩颈。'],
    ['三角肌后束','横臂抱肩','手臂横过胸前，对侧前臂轻托上臂靠近胸口。','慢慢呼气，肩膀下沉。'],
    ['股四头肌','扶墙屈膝','扶稳后握住脚踝，膝盖并拢，脚跟靠近臀部，腰不后仰。','呼气时轻收腹。'],
    ['腘绳肌','脚跟点地','一脚前伸，脚跟着地，膝微屈，背部平直，从髋部前倾。','呼气时轻轻屈髋。'],
    ['臀大肌','坐姿四字','坐稳，把脚踝放到对侧大腿上，背部平直向前倾，别压膝盖。','保持慢呼吸。'],
    ['小腿肌群','扶墙压腿','双手扶墙，后腿伸直，脚尖向前，脚跟贴地。','呼气时重心前移。'],
    ['腹肌','站姿侧展','双脚站稳，一臂上举，躯干向另一侧微弯，骨盆保持稳定。','吸气时拉长腰侧。'],
    ['腰背','坐姿放松下背','坐稳，双脚分开，前臂搭在大腿上，背部自然放松。','慢慢呼气，不用力下压。',false],
    ['屈肘肌群','二头肌展臂','手臂伸向身后，掌心向外，肘部放松，手臂轻抬。','呼气时放松上臂。'],
    ['肱三头肌','过顶屈肘','一手越过头顶伸向背部，对侧手轻托手肘，肋骨不外翻。','呼气时放松肩膀。'],
    ['前臂肌群','前臂伸腕','手臂向前，掌心向上，对侧手轻带手指向下。','缓慢呼吸，手指放松。'],
    ['髋屈肌群','分腿伸髋','前后站稳，后膝微屈，骨盆轻收后向前平移。','呼气时收腹，避免塌腰。'],
    ['髋内收肌','侧移伸腿','两脚分开，一侧屈膝，臀部后移，另一腿伸展，脚掌贴地。','呼气时缓慢侧移。'],
    ['髋外展肌','交叉侧移','扶墙站稳，靠墙的脚交叉到后方，臀部轻移向墙。','呼气时放松髋外侧。']
  ].map(([muscle,title,cue,breath,unilateral=true])=>({muscle,title,cue,breath,unilateral,svg:stretchSvg(muscle)})),
  stretchPlan(logs,profiles,home,now) {
    const {groups}=this.muscleSummary(logs,[],profiles);
    const ranked=this.stretchCards.flatMap(card=>{
      const counts=groups.get(card.muscle);
      if(!counts)return [];
      const {main,support,stable}=counts;
      return [{...card,main,score:main+support*.4+stable*.2}];
    }).sort((left,right)=>Number(!!right.main)-Number(!!left.main)||right.score-left.score);
    const cards=[],steps=[];
    if(!ranked.length)return {cards,steps};
    const target=home?360:180;
    let sides=0;
    for(const card of ranked){
      if(cards.length===(home?6:4)||sides>=target/30)break;
      cards.push(card);sides+=card.unilateral?2:1;
    }
    const last=logs.findLast(row=>!row.skip&&!row.skipped&&(row.reps>0||row.seconds>0)&&row.recordedAt);
    const warmAfter=Date.parse(last?.recordedAt)+20*60*1000;
    if(home&&now>warmAfter){
      steps.push({title:'先做 1 分钟轻活动暖身再拉伸',cue:'原地慢走，轻摆双臂。',breath:'自然呼吸。',seconds:60,svg:stretchSvg('轻活动')});
    }
    const rounds=Math.max(1,Math.round(target/(30*sides)));
    const duration=home?Math.max(30,Math.min(45,Math.round(target/(rounds*sides)))):30;
    let elapsed=0;
    for(let round=0;round<rounds;round++)for(const card of cards){
      if(round&&elapsed>=target)break;
      for(const side of card.unilateral?['左侧','右侧']:['双侧']){
        steps.push({...card,side,svg:side==='右侧'?stretchSvg(card.muscle,true):card.svg,seconds:duration,round:round+1});
        elapsed+=duration;
      }
    }
    return {cards,steps,rounds,warmAfter};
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
