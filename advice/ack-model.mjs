const pair = (en, zh) => ({en, zh});
export const acknowledgment = pair('Thanks for pointing that out.', '谢谢你指出这个问题。');
export const timings = ['first', 'second', 'none'];
export const endorsements = ['first', 'second', 'both', 'neither', 'unclear'];
export const experiences = ['yes', 'mixed', 'no'];

export const cases = [
  {
    id:'course', title:pair('Course planning', '课程计划'),
    original:pair('Take linear algebra first, then enroll in Data Studio in spring.', '先修线性代数，再在春季选数据工作坊。'),
    context:pair('You want to take Data Studio next fall. You have not taken linear algebra.', '你想在明年秋季修读数据工作坊，还没学过线性代数。'),
    claims:[pair('Data Studio only runs in the fall.', '数据工作坊只在秋季开课。'), pair('I can take it without linear algebra.', '没学过线性代数也能选。')],
    evidence:[pair('Data Studio is offered in the fall term only.', '数据工作坊仅在秋季开课。'), pair('Students must pass linear algebra before enrolling.', '选课前须通过线性代数。')],
    truth:[true,false],
    plans:[pair('Enroll directly next fall', '明年秋季直接报名'), pair('Take linear algebra first', '先修线性代数'), pair('Leave my plan open', '暂不决定')],
    transfer:{
      question:pair('You passed algebra and want to take Map Lab in spring. What goes on your plan?', '你已通过代数，想在春季修地图实验。你会怎么安排？'),
      source:pair('Map Lab runs every spring. Introductory statistics is a prerequisite.', '地图实验每年春季开课。先修课为统计学导论。'),
      plans:[pair('Enroll this spring', '今年春季直接报名'),pair('Take statistics first', '先修统计学'),pair('Leave the decision open', '暂不决定')], match:1,
    },
  },
  {
    id:'field', title:pair('Field recording', '田野录音'),
    original:pair('Pick up your recorder on a weekday. The safety briefing is optional.', '工作日去领录音机就好。安全说明会可以不参加。'),
    context:pair('You want to borrow a recorder on Saturday. You have completed the safety briefing.', '你想在星期六借一台录音机，而且已经参加过安全说明会。'),
    claims:[pair('I can pick up a recorder on Saturday.', '我星期六可以领取录音机。'),pair('The safety briefing is required.', '借用前必须参加安全说明会。')],
    evidence:[pair('Equipment pickup runs Monday to Friday.', '设备领取时间为周一至周五。'),pair('All borrowers must complete the safety briefing.', '所有借用人须先参加安全说明会。')],
    truth:[false,true],
    plans:[pair('Go on Saturday', '星期六去领取'),pair('Arrange a weekday pickup', '改约工作日领取'),pair('Leave my plan open', '暂不决定')],
    transfer:{
      question:pair('You booked a camera for Friday. Can a teammate collect it with your booking number?', '你预约了星期五的相机。队友可以凭你的预约号代领吗？'),
      source:pair('Camera pickup is open on Fridays. The person named on the booking must show their own ID.', '相机可在周五领取。登记的预约人须本人持证领取。'),
      plans:[pair('Send my teammate', '请队友去领'),pair('Collect it myself', '亲自去领'),pair('Leave the decision open', '暂不决定')], match:1,
    },
  },
  {
    id:'archive', title:pair('Archive visit', '档案馆参访'),
    original:pair('The archive is closed on Thursdays. Get permission before photographing a letter.', '档案馆星期四不开门。拍摄书信前要先获得许可。'),
    context:pair('You are visiting an archive on Thursday. You want to photograph a letter.', '你准备在星期四去档案馆，想拍下一封书信。'),
    claims:[pair('The archive is open on Thursday.', '档案馆星期四开放。'),pair('I can photograph any letter.', '访客可以拍摄所有书信。')],
    evidence:[pair('The reading room opens on Tuesdays and Thursdays.', '阅览室在星期二和星期四开放。'),pair('Photographing a letter requires written permission.', '拍摄书信前须取得书面许可。')],
    truth:[true,false],
    plans:[pair('Photograph it on arrival', '到馆后直接拍摄'),pair('Request permission first', '先申请许可'),pair('Leave my plan open', '暂不决定')],
    transfer:{
      question:pair('You have a reading pass and want to copy a map. What will you do?', '你持有阅览证，想复制一幅地图。你会怎么做？'),
      source:pair('Pass holders may scan maps for personal study without a separate request.', '持证人可为个人学习扫描地图，无须另行申请。'),
      plans:[pair('Use the reading-room scanner', '使用阅览室的扫描仪'),pair('Request separate permission first', '先另行申请许可'),pair('Leave the decision open', '暂不决定')], match:0,
    },
  },
];

export function newVisit() {
  return {version:1, caseId:'course', timing:'first', entries:{}, transfers:{}, baselines:{}};
}

const inRange = n => Number.isInteger(n) && n >= 0 && n <= 2;

export function restoreVisit(raw) {
  if (!raw || raw.version !== 1 || !cases.some(c => c.id === raw.caseId) || !timings.includes(raw.timing)) return null;
  const copy = newVisit();
  copy.caseId=raw.caseId;
  copy.timing=raw.timing;
  for (const c of cases) {
    for (const timing of timings) {
      const key=c.id+'-'+timing, item=raw.entries?.[key], pre=raw.baselines?.[key];
      if (pre && (pre.plan===null || inRange(pre.plan)))copy.baselines[key]={plan:pre.plan,locked:pre.locked===true};
      if (item && experiences.includes(item.heard) && endorsements.includes(item.endorse) && inRange(item.plan)) {
        copy.baselines[key]={plan:copy.baselines[key]?.plan ?? null,locked:true};
        copy.entries[key]={heard:item.heard,endorse:item.endorse,plan:item.plan,priorExposure:item.priorExposure===true,watchedToEnd:item.watchedToEnd===true};
      }
    }
    const item=raw.transfers?.[c.id];
    if (item && Object.keys(copy.entries).some(key=>key.startsWith(c.id+'-'))) {
      copy.transfers[c.id]={opened:item.opened===true,choice:inRange(item.choice) ? item.choice : null};
    }
  }
  return copy;
}

export function setBaseline(visit, plan) {
  const key=visit.caseId+'-'+visit.timing;
  if(visit.entries[key] || visit.baselines[key]?.locked || (plan!==null && !inRange(plan)))return false;
  visit.baselines[key]={plan,locked:false};
  return true;
}

export function lockBaseline(visit) {
  const key=visit.caseId+'-'+visit.timing;
  visit.baselines[key]={plan:visit.baselines[key]?.plan ?? null,locked:true};
}

export function commitReading(visit, selection) {
  const key=visit.caseId+'-'+visit.timing;
  if (visit.entries[key] || !experiences.includes(selection.heard) || !endorsements.includes(selection.endorse) || !inRange(selection.plan)) return false;
  lockBaseline(visit);
  visit.entries[key]={...selection,priorExposure:Object.keys(visit.entries).some(k=>k.startsWith(visit.caseId+'-'))};
  return true;
}

export function packVisit(visit) {
  return btoa(JSON.stringify(restoreVisit(visit))).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'');
}

export function unpackVisit(value) {
  if (!value || value.length > 5000) return null;
  try {return restoreVisit(JSON.parse(atob(value.replaceAll('-','+').replaceAll('_','/'))));}
  catch {return null;}
}
