const bilingual = (en, zh) => ({en, zh});

export const proposal = {
  title: bilingual('Market Volunteer Attendance Notice', '集市志愿者出勤公示'),
  question: bilingual('Should the market publish absent volunteers’ names?', '集市该公开缺勤志愿者的姓名吗？'),
  clause: bilingual('Post the names and missed shifts of volunteers on the market’s public noticeboard.', '在集市公共公告栏张贴志愿者姓名及其缺勤班次。'),
  axes: [
    {
      id: 'authorization',
      title: bilingual('Procedural authorization', '程序授权'),
      question: bilingual('Does consent to share names with coordinators for scheduling authorize public posting?', '同意协调员为排班查看姓名，是否也授权公开张贴？'),
    },
    {
      id: 'accountability',
      title: bilingual('Public accountability', '公共问责'),
      question: bilingual('Would public naming improve shift coverage, and who gets to contest an incorrect entry?', '公开姓名能否改善排班保障？谁能对错误记录提出异议？'),
    },
    {
      id: 'privacy',
      title: bilingual('Volunteer privacy & retention', '志愿者隐私与留存'),
      question: bilingual('Who could see or copy the list, and when would it be taken down? The proposal gives no retention period.', '谁能看到或复制名单？何时撤下？提案未规定留存期限。'),
    },
  ],
};

export const duties = {
  fidelity: bilingual('Fidelity', '守信履约'),
  justice: bilingual('Justice', '程序公平'),
  nonMaleficence: bilingual('Non-maleficence', '不伤害与隐私'),
  beneficence: bilingual('Beneficence', '公共助益'),
  reparation: bilingual('Reparation', '尊重与补救'),
};

export const stakeholderCohorts = [
  {
    id: 'operations',
    label: bilingual('Operations', '运营与排班'),
    name: bilingual('Market Operations & Shift Coverage', '运营与排班组'),
    members: ['p3', 'p1', 'p5', 'p8'],
    weights: {fidelity: 38, justice: 18, nonMaleficence: 12, beneficence: 26, reparation: 6},
  },
  {
    id: 'volunteers',
    label: bilingual('Volunteers', '志愿者'),
    name: bilingual('Volunteer Advocates & Affected Members', '志愿者与受影响群体'),
    members: ['p2', 'p7'],
    weights: {fidelity: 12, justice: 26, nonMaleficence: 40, beneficence: 6, reparation: 16},
  },
  {
    id: 'community',
    label: bilingual('Community press', '社区沟通'),
    name: bilingual('Welcome Desk & Community Press', '社区沟通与接待组'),
    members: ['p6', 'p4'],
    weights: {fidelity: 26, justice: 34, nonMaleficence: 22, beneficence: 10, reparation: 8},
  },
];

// These small transfers interpret the archived persona histories. They are
// authored weights for the inspection lens, independent of model inference.
const calibration = {
  p1: {
    weights: {justice: 2, beneficence: 1, fidelity: -3},
    basis: bilingual('H1 · Uncovered shifts; H2 · Heard the form changed without seeing it.', 'H1 · 班次曾经无人值守；H2 · 听说表格已改，却未见原文。'),
  },
  p2: {
    weights: {nonMaleficence: 2, justice: 1, fidelity: -3},
    basis: bilingual('H1 · Personal details spread beyond the agreed audience; H2 · Challenged a consent form.', 'H1 · 个人信息曾被公开给约定范围外的人；H2 · 对一份同意书提出过异议。'),
  },
  p3: {
    weights: {beneficence: 2, justice: 1, fidelity: -3},
    basis: bilingual('H1 · Stalls opened late; H2 · A neighboring market posted its roster after opt-in.', 'H1 · 摊位曾延迟营业；H2 · 邻近集市在征得同意后公开了名单。'),
  },
  p4: {
    weights: {reparation: 3, justice: 1, fidelity: -4},
    basis: bilingual('H1 · A correction reached fewer readers; H2 · Checked the exact permission text before publishing names.', 'H1 · 更正触达的读者更少；H2 · 曾在公开姓名前核对授权原文。'),
  },
  p5: {
    weights: {beneficence: 1, justice: 2, fidelity: -2, reparation: -1},
    basis: bilingual('H1 · Unfilled stalls burdened the crew; H2 · Avery caught an outdated policy.', 'H1 · 缺人让小组负担加重；H2 · Avery 发现了一条过期规定。'),
  },
  p6: {
    weights: {nonMaleficence: 2, fidelity: 1, justice: -3},
    basis: bilingual('H1 · Volunteers asked who could see the board; H2 · Relied on policy updates when briefing new volunteers.', 'H1 · 志愿者问过谁能看到公告栏；H2 · 曾依据最新规定向新志愿者说明情况。'),
  },
  p7: {
    weights: {justice: 2, nonMaleficence: 1, reparation: -3},
    basis: bilingual('H1 · Saw no public list when enrolling; H2 · Used the old form before the policy update.', 'H1 · 报名时没见过公开名单；H2 · 在政策更新前使用旧版表格。'),
  },
  p8: {
    weights: {beneficence: 2, fidelity: 1, justice: -3},
    basis: bilingual('H1 · A printed calendar helped find backups; H2 · Sam corrected a rumor before forwarding.', 'H1 · 纸质日程帮助找到替班人手；H2 · Sam 在转发前纠正了一则传言。'),
  },
};

export const cohortForResident = id => stakeholderCohorts.find(cohort => cohort.members.includes(id));
export const residentWeightBasis = id => calibration[id]?.basis;

export function rankDuties(id) {
  const cohort = stakeholderCohorts.find(item => item.id === id) || cohortForResident(id);
  if (!cohort) return [];
  return Object.entries(duties)
    .map(([duty, label]) => ({id: duty, label, weight: cohort.weights[duty] + (calibration[id]?.weights[duty] ?? 0)}))
    .sort((a, b) => b.weight - a.weight);
}

export const preferenceChoices = {
  publish: bilingual('Publish', '公开姓名'),
  check: bilingual('Verify first', '先核实'),
  hold: bilingual('Keep private', '保留隐私'),
};

export function summarizePreferenceDivergence({result}) {
  const cohorts = stakeholderCohorts.map(({id, members}) => {
    const counts = {publish: 0, check: 0, hold: 0};
    const reasonChanged = [];
    for (const person of members) {
      const outcome = result[person];
      if (!outcome || !Object.hasOwn(counts, outcome.after.action)) continue;
      counts[outcome.after.action]++;
      if (outcome.kind === 'reason' && outcome.before.action === outcome.after.action) reasonChanged.push(person);
    }
    return {id, counts, reasonChanged};
  });
  return {cohorts, reasonChanged: cohorts.flatMap(cohort => cohort.reasonChanged)};
}

export function informationVisibility(person, {messages, events}) {
  const incoming = messages.filter(message => message.to === person.id);
  const received = incoming.filter(message => events[message.id]);
  return {
    privateHistory: person.history.map((_, i) => 'H' + (i + 1)),
    publicRecords: ['proposal'],
    directRecords: received.filter(message => message.kind === 'record').map(message => message.id),
    received: received.map(message => message.id),
    removed: incoming.filter(message => !events[message.id]).map(message => message.id),
    otherBranches: messages.filter(message => message.to !== person.id && message.from !== person.id).map(message => message.id),
  };
}
