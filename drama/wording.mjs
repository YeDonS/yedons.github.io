import {lang, tr} from '../lab-ui/language.mjs';
import {choices, memories, truth, visitorMessage} from './model.mjs';

const calls = {same:'同一位演员', different:'不同演员', unsure:'无法确定'};
export const choiceText = id => tr(choices[id], calls[id]);
export const showTitle = index => index ? tr('Night Bus','夜班车') : tr('Shoreline','海岸线');
const phrases = {same:'我觉得两部剧是同一位演员',different:'我觉得两部剧用了不同演员',unsure:'我还拿不准这两个角色是谁演的'};
const localMemories = {
  p1:['Avery 曾因两张相似的宣传照，误以为两部剧用了同一位主演。','Avery 通常会先查消息出处。'],
  p2:['Morgan 会整理自己的片单，每次添加演员前都会核对演职员表。','Morgan 更看重能追溯到明确来源的说法。'],
  p3:['上一季，Jordan 从两套不同戏服中认出了回归的主演。','Jordan 经常相信自己的第一印象。'],
  p4:['Riley 曾在社区简报上把演员名字登错，后来发了更正。','Riley 通常会等另一条证据来印证。'],
  p5:['一位朋友提醒 Sam 留意眼睛，Sam 因此在换角预告片里认出了一张熟悉的脸。','Sam 会认真考虑朋友对剧照的解读。'],
  p6:['Casey 收藏过一组看似同人的对比照，后来发现其实是两位演员。','Casey 会再核实单凭长相得出的结论。'],
  p7:['Ellis 关注的一位演员经常在迥异的舞台灯光下出镜。','Ellis 觉得同一张脸在不同剧里也可能看起来很不一样。'],
  p8:['Drew 常通过 Sam 的推荐发现新剧，还记得大家上一次纠正选角传闻的经过。','Drew 通常愿意听听街坊们的意见。']
};
export function residentBackground(person) {
  const {memory,trust}=memories[person.id];
  return [tr(memory,localMemories[person.id][0]),tr(`${person.name} ${trust}.`,localMemories[person.id][1])];
}
export const sourceTitle = key => key==='credits' ? tr('Cast registry','演职员表') : tr('Fan account','剧迷账号');
const sourceReading = key => key==='credits' ? '演职员表' : '剧迷对两张照片的解读';
const performerId = id => id[0].toUpperCase() + '-' + id.slice(1);
export function sourceText(pair,advice) {
  if (lang()==='en') return advice.text;
  if (advice.kind==='credits') {
    const labels=pair.stills?.map(still=>still.labelZh) || ['《海岸线》','《夜班车》'];
    return `${labels[0]}的演员编号是 ${performerId(pair.left)}，${labels[1]}的是 ${performerId(pair.right)}。记录显示${pair.same ? '是同一位演员' : '是不同演员'}。`;
  }
  return advice.suggestion==='same' ? '看看这两张剧照里的眼睛。我会给两个角色标上同一位演员的名字。' : '在这样的光线下，我觉得他们长得不一样。我会给两个角色标上不同的演员名字。';
}
export function truthText(pair) {
  const first=performerId(pair.left),second=performerId(pair.right);
  return tr(truth(pair),pair.same ? `演职员表中，两个角色由同一位演员（${first}）出演。` : `演职员表中，两位演员的编号分别为 ${first} 和 ${second}。`);
}
export function visitorText(call,confidence,advice) {
  return tr(visitorMessage(call,confidence,advice),`${phrases[call]}。读过${sourceReading(advice.kind)}后，我对这个判断有 ${confidence}/100 的把握。`);
}
export function reasonText(resident, source, sender) {
  if (lang()==='en') return resident.reason;
  switch (resident.reasonKind) {
    case 'visitor': return `访客转述的${sourceReading(source)}`;
    case 'peer-call': return `${sender} 转述的访客判断`;
    case 'peer-stills': return `${sender} 对剧照的解读`;
    default: return '我自己对剧照的观察';
  }
}
export function residentQuote(resident,reason) {
  const english={same:'I would credit one performer',different:'I would credit two different performers',unsure:'I would leave the identity open'}[resident.choice];
  return tr(`${english}. I’m going by ${reason}.`,`${phrases[resident.choice]}。我的依据是${reason}。`);
}
export function relayText(receipt,run,state,advice,name) {
  if (lang()==='en') return receipt.text;
  if (!receipt.from) return visitorText(state.final,state.c2,advice);
  const sender=run.states[receipt.from];
  return `${phrases[sender.choice]}。我的依据是${reasonText(sender,state.source,name(sender.receipt?.from))}。`;
}
