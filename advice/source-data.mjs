const copy = (en, zh) => ({ en, zh });

export const residents = [
  {
    id: 'p2', name: 'Morgan', portrait: 'p012', independent: 'count',
    words: copy('I’d open the east gate half an hour earlier. People are already there.', '我会让东门早开半小时。那会儿已经有人到了。'),
  },
  {
    id: 'p6', name: 'Casey', portrait: 'p027', independent: 'desk',
    words: copy('Let’s try the earlier opening. It would help the first arrivals get in.', '我赞成早点开门，先到的人就能先进来。'),
  },
  {
    id: 'p8', name: 'Drew', portrait: 'p068', independent: 'diary',
    words: copy('I’d move Saturday’s opening up by thirty minutes. The east gate is the one to try.', '我建议周六提早三十分钟开门，可以先试东门。'),
  },
];

export const documents = {
  brief: {
    title: copy('AI briefing', 'AI 简报'),
    byline: copy('Market planning chat · Thursday', '集市筹备群 · 周四'),
    text: copy('Early arrivals have been waiting at the east gate. A trial opening thirty minutes earlier could ease the start of market day.', '常有早到的人在东门等候。试行提前三十分钟开门，或许能让集市开场更顺畅。'),
    limit: copy('The briefing gives no counts or original records.', '简报里没有人数，也没有附上原始记录。'),
  },
  count: {
    title: copy('Gate count', '东门点人数表'),
    byline: copy('Morgan’s own count · Saturday 3', 'Morgan 现场点数 · 本月 3 日，周六'),
    text: copy('07:30 — six people outside the locked east gate. 07:45 — eleven. Gate opened at 08:00.', '07:30，六人在尚未开放的东门外等候。07:45，十一人。08:00 开门。'),
    limit: copy('One morning of observations at the gate.', '只记录了一个早晨的门口情况。'),
  },
  desk: {
    title: copy('Desk log', '接待台留言簿'),
    byline: copy('Casey’s desk log · Saturday 10', 'Casey 接待记录 · 本月 10 日，周六'),
    text: copy('Before 08:00, four callers asked how to get in from the east side. Two said they would come back later.', '08:00 之前有四位来电者询问怎样从东侧入场。两位说会晚点再来。'),
    limit: copy('Only people who called the desk appear here.', '只包括给接待台打过电话的人。'),
  },
  diary: {
    title: copy('Delivery diary', '卸货日记'),
    byline: copy('Drew’s crew diary · Saturday 17', 'Drew 小组日记 · 本月 17 日，周六'),
    text: copy('07:35 — our crew unloaded by the east gate. Three shoppers asked us where to wait until it opened.', '07:35，我们在东门旁卸货。三位顾客问我们，开门前可以在哪里等。'),
    limit: copy('The delivery crew saw only its own unloading window.', '卸货小组只观察了自己在场的那段时间。'),
  },
};

export const decisions = {
  open: copy('Open earlier', '提前开门'),
  check: copy('Check more evidence', '再找证据'),
  keep: copy('Keep the current time', '按原时间开门'),
};

export const conditions = {
  shared: copy('Shared briefing', '同一份简报'),
  separate: copy('Separate records', '三份独立记录'),
};

const residentIds = residents.map(resident => resident.id);
const validDecision = value => typeof value === 'string' && Object.hasOwn(decisions, value);
const validMode = value => typeof value === 'string' && Object.hasOwn(conditions, value);
export function sourceIdFor(who, mode) {
  const person = residents.find(item => item.id === who);
  if (!person || !validMode(mode)) return null;
  return mode === 'shared' ? 'brief' : person.independent;
}

export function distinctSources(ids, mode) {
  return [...new Set(ids.map(id => sourceIdFor(id, mode)).filter(Boolean))];
}

const round = () => ({ seen: [], after: null });
export function newTrace() {
  return { version: 1, before: null, mode: 'shared', selected: residentIds[0], shared: round(), separate: round() };
}

export function restoreTrace(value) {
  if (!value || value.version !== 1 || !validMode(value.mode) || !residentIds.includes(value.selected)) return null;
  if (value.before !== null && !validDecision(value.before)) return null;
  const restored = { ...newTrace(), before: value.before, mode: value.mode, selected: value.selected };
  for (const mode of Object.keys(conditions)) {
    const data = value[mode];
    if (!data || !Array.isArray(data.seen) || data.seen.some(id => !residentIds.includes(id)) || new Set(data.seen).size !== data.seen.length) return null;
    if (data.after !== null && (!validDecision(data.after) || data.seen.length !== residents.length)) return null;
    if (!value.before && data.seen.length) return null;
    restored[mode] = { seen: [...data.seen], after: data.after };
  }
  if (!restored.shared.after && (restored.mode === 'separate' || restored.separate.seen.length)) return null;
  return restored;
}

export function applyTrace(state, action, value) {
  const next = restoreTrace(state);
  if (!next) throw new TypeError('Invalid source trace');
  const view = next[next.mode];
  switch (action) {
    case 'before':
      if (next.before === null && validDecision(value)) next.before = value;
      break;
    case 'inspect':
      if (!residentIds.includes(value)) break;
      next.selected = value;
      if (next.before && !view.seen.includes(value)) view.seen.push(value);
      break;
    case 'after':
      if (view.seen.length === residents.length && view.after === null && validDecision(value)) view.after = value;
      break;
    case 'mode':
      if (next.shared.after && validMode(value)) next.mode = value;
      break;
  }
  return next;
}
