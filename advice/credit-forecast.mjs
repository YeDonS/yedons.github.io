import {lang,tr} from '../lab-ui/language.mjs';
import {getClue,getCreditCase,getOutcome} from './credit-model.mjs';
import {conditionKey} from './credit-observations.mjs';

let archive;
let review;
function loadArchive() {
  // A release that changes the stimuli also changes their model responses.
  const url = new URL('./credit-forecasts-v1.json',import.meta.url);
  url.search = new URL(import.meta.url).search;
  archive ??= fetch(url).then(response => {
    if (!response.ok) throw Error('Forecast archive unavailable');
    return response.json();
  }).catch(error => { archive=undefined; throw error; });
  return archive;
}

export async function getRecordedComparisons({world,first,clue,final}) {
  const data = await loadArchive();
  function lookup(info, choice) {
    const key = conditionKey(world,info,choice.action);
    const forecast = data.cases[key];
    if (!forecast) throw Error('Forecast missing');
    const scripted = getOutcome(world,choice.action,'en',info).signal;
    return {condition:key, clue:info, action:choice.action, ...forecast, scripted, matchesScript:forecast.prediction === scripted};
  }
  return {model:data.model,digest:data.digest,languageOfInput:data.language,
    first:lookup('none',first), final:lookup(clue,final)};
}

function element(tag, text, className) {
  const el = document.createElement(tag);
  if (text) el.textContent=text;
  if (className) el.className=className;
  return el;
}

function keepDisclosure(details, view, key) {
  details.open = !!view[key];
  details.addEventListener('toggle',() => { if (details.isConnected) view[key]=details.open; });
  return details;
}

function researchNotes() {
  const details = element('details','','credit-comparison');
  details.append(element('summary',tr('How would this be tested with real partners?','怎样用真人搭档检验？')));
  details.append(element('p',tr(
    'A proposed study would invite adult pairs to do a low-stakes joint task. Before the next turn, a model would predict a visible response or ask for clarification. On held-out pairs, compare the last message, a personality profile and the pair’s history against a most-common-response baseline. Check how often confident predictions come true.',
    '计划邀请自愿参加的成年搭档完成低风险合作任务。模型须在下一轮发生前预测可观察的回应，或提出澄清问题。在未见过的搭档上，比较只看末句、加入性格简介、加入互动史三种条件，以及只猜最常见回应的基线，再检验有把握的预测是否更常应验。')));
  details.append(element('p',tr(
    'Randomly assign one reply strategy per pair and ask the recipient whether they had a say in the repair. Compare outcomes across pairs. Whether trust changes over time needs follow-up. This case has no observations from real partners.',
    '每对搭档随机采用一种回应策略，再请接收者自己报告，他们对补救方式有多少发言权。两种策略的效果要跨搭档比较，信任是否改变还需随访。本案例暂无真人搭档数据。')));
  const links = [
    ['Social World Models','https://arxiv.org/abs/2509.00559'],
    ['Interaction World Models','https://www.media.mit.edu/projects/interaction-world-models/overview/'],
    [tr('AI agreement and conflict repair','AI 迎合与冲突修复'),'https://pubmed.ncbi.nlm.nih.gov/41886588/'],
  ];
  const references = element('p');
  for (const [title,url] of links) {
    if (references.childElementCount) references.append(' · ');
    const a = element('a',title); a.href=url; references.append(a);
  }
  details.append(references);
  return details;
}

// In this comparison the public message is literally identical across the
// four records, including after a direct question. Only the clue changes.
function evidenceComparison(data, world, options, view) {
  const details = element('details','','credit-comparison');
  details.append(element('summary',tr('Keep the reply fixed and change the evidence','保持同一句回复，只换模型看到的线索')));
  const fixed = options.actions.find(item => item.id === 'public');
  details.append(element('p',tr('Avery posts this correction in the group.','Avery 在项目群发出同一句更正。')),
    element('blockquote',fixed.reply));
  const field = element('label',tr('What can the model see? ','让模型看到哪条线索？ '));
  const picker = element('select');
  const names = {none:tr('Original record and DM','仅展示记录和私信'),profile:tr('Add the profile','加上性格简介'),
    history:tr('Add past interaction','加上过往互动'),ask:tr('Add Morgan’s direct answer','加上 Morgan 本人的答复')};
  for (const [id,name] of Object.entries(names)) {
    const option = element('option',name); option.value=id; picker.append(option);
  }
  picker.value = view.clue;
  const report = element('div','','credit-forecast-row');
  report.setAttribute('aria-live','polite');
  function show() {
    const clue = picker.value;
    view.clue=clue;
    const forecast = data.cases[conditionKey(world,clue,'public')];
    const item = getClue(world,clue,lang());
    const prediction = options.predictions.find(p => p.id === forecast.prediction);
    const matched = forecast.prediction === getOutcome(world,'public',lang(),clue).signal;
    report.replaceChildren(element('p',item.text),
      element('strong',tr('Model forecast · ','模型预判 · ')+prediction.label),
      element('p',matched ? tr('Matches this scripted turn.','与本版剧本的下一步相符。') : tr('Differs from this scripted turn.','与本版剧本的下一步不同。')));
  }
  picker.addEventListener('change',show);
  field.append(picker); details.append(field,report); show();
  return keepDisclosure(details,view,'evidenceOpen');
}

export async function renderRecordedForecast(host, state) {
  const signature = JSON.stringify([state.world,state.first,state.clue,state.final]);
  if (review?.signature !== signature) review={signature,clue:'none'};
  const view=review;
  const details = element('details','','credit-comparison');
  details.append(element('summary',tr('What did the language model predict?','语言模型事先预测了什么？')));
  const body = element('div',tr('Loading recorded predictions…','正在读取预测记录…'));
  details.append(body);
  host.replaceChildren(keepDisclosure(details,view,'predictionsOpen'),keepDisclosure(researchNotes(),view,'researchOpen'));
  try {
    const result = await getRecordedComparisons(state);
    if (!host.isConnected) return;
    const options = getCreditCase(lang());
    const label = (key,id) => options[key].find(item => item.id === id).label;
    const intro = element('p',tr(
      'Qwen saw the English project record, private message, proposed reply and any clue you chose. These predictions were recorded before you played. The two advisor replies and your notes were outside its input.',
      'Qwen 读到的是英文展示记录、私信、拟发送的回应和你选到的线索。这些预测在你开始前已生成。两条顾问示例和你的笔记均未输入模型。'));
    const render = (entry, title) => {
      const section = element('div','','credit-forecast-row');
      section.append(element('h3',title));
      section.append(element('p',label('predictions',entry.prediction)+' · '+(entry.matchesScript ? tr('matches this script','与本版剧本相符') : tr('differs from this script','与本版剧本不同'))));
      const reason = lang() === 'zh' ? entry.reasonZh.replaceAll('摩根','Morgan').replaceAll('艾弗里','Avery') : entry.reasonEn;
      section.append(element('blockquote',reason));
      const material = entry.basis === 'record' ? tr('project record','展示记录') : entry.basis === 'message' ? tr('private message','开场私信') : getClue(state.world,entry.basis,lang()).source;
      section.append(element('small',tr('Source the model cited: ','模型引用的来源：')+material+' · '+
        (entry.askFirst ? tr('Model would ask for clarification','模型建议先澄清') : tr('Model would proceed','模型认为可以直接回应'))));
      return section;
    };
    body.replaceChildren(intro);
    if (result.first.condition === result.final.condition) {
      body.append(render(result.final,tr('Same input for both forecasts','两次预测的输入相同')));
    } else {
      body.append(render(result.first,tr('Before checking','求证前')),render(result.final,tr('After checking','求证后')));
    }
    body.append(element('small',result.model+' · '+tr('Recorded model output. Match is scored against the authored next turn.','模型预先生成，核对对象为剧本中的下一步。')));
    const data = await loadArchive();
    if (host.isConnected) details.after(evidenceComparison(data,state.world,options,view));
  } catch {
    body.textContent = tr('The model predictions could not be loaded. Your run is still available.','模型预测暂时无法加载。你的回合记录仍可查看。');
  }
}
