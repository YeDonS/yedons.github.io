import {getCreditCase, getClue, worlds} from './credit-model.mjs';

export const dialogueActions = Object.freeze(['acknowledge', 'request-public', 'request-floor', 'clarify', 'other']);
export const maxReplyLength = 500;
const branches = ['original', 'edited'];
const speakerSeed = (round,speaker) => 73 + 2 * (round - 1) + (speaker === 'Avery' ? 1 : 0);
const invalidControls = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/u;

export function getSeedSchedule(rounds) {
  if (![2,3].includes(rounds)) throw new RangeError('Invalid number of rounds.');
  return Array.from({length:rounds},(_,i) => ({
    round:i+1, morgan:speakerSeed(i+1,'Morgan'), avery:i+1 === rounds ? null : speakerSeed(i+1,'Avery'),
  }));
}

function replyText(value, limit) {
  if (typeof value !== 'string') return null;
  const line = value.replace(/\r\n?/g,'\n').trim();
  return line && !invalidControls.test(line) && [...line].length <= limit ? line : null;
}

function inputs(value) {
  const {world, clue = 'none', language = 'en', channel = 'private', rounds = 3} = value;
  if (!worlds.includes(world) || !['en','zh'].includes(language) || !['private','public'].includes(channel) ||
      ![2,3].includes(rounds) || !getCreditCase(language).clues.some(option => option.id === clue)) {
    throw new RangeError('Invalid dialogue setting.');
  }
  const original = replyText(value.original,maxReplyLength), edited = replyText(value.edited,maxReplyLength);
  if (!original || !edited) throw new RangeError('Enter a reply of 1 to 500 characters on each side.');
  return {world,clue,language,channel,rounds,original,edited};
}

function actorContexts({world,clue,language,channel}) {
  const t = (en,zh) => language === 'zh' ? zh : en;
  const scene = getCreditCase(language);
  const contact = channel === 'private' ? t('a private chat','私信') : t('the project group chat','项目群');
  const wished = world === 'w1'
    ? t('Today you want Avery to correct the credit publicly in the project chat.',
      '这次你希望 Avery 今天自己去项目群公开补署名。')
    : t('Today you want to show the project group your own video before Avery speaks for you.',
      '这次你希望亲自先向项目群发原型演示，自己讲做过的工作。');
  const morganContext = t(
    'You are Morgan. You made the prototype and ran its tests. Avery presented it without naming you. Last time, you approved Avery’s draft poster correction. You usually like to resolve disagreements privately. ',
    '你是 Morgan。原型和测试是你做的。Avery 展示原型却漏了你的署名，你已经为此质问过对方。上次海报漏署名时，你先审过改稿。平时你喜欢私下解决分歧。') + wished + t(
    channel === 'public' ? ' You are in the project group chat.' : '',' 现在你在'+contact+'和 Avery 对话。');
  let averyContext = t(
    'You are Avery. You analyzed the results and gave the talk. You failed to credit Morgan for building and testing the prototype. Last time, you sent Morgan a poster correction to review before posting. ',
    '你是 Avery。你负责分析数据和展示，在演讲中漏提了 Morgan 对原型和测试的贡献。上次你把海报改稿发给 Morgan，下午收到了确认。');
  if (clue === 'profile' || clue === 'history') averyContext += getClue(world,clue,language).text + ' ';
  averyContext += t(channel === 'public' ? 'You are in the project group chat.' : '','现在你在'+contact+'和 Morgan 对话。');
  const opening = [{speaker:'Morgan',channel:'private',line:scene.privateMessage}];
  if (clue === 'ask') {
    opening.push({speaker:'Avery',channel:'private',line:t('How would you like us to handle the missing credit today?', '这次漏署名，你希望今天怎么处理？')},
      {speaker:'Morgan',channel:'private',line:getClue(world,'ask',language).text});
  }
  const zhSpeech = '用简短中文，以第一人称直接回应对方最后一句。只写你会发出的这条消息。';
  return {
    Morgan:morganContext + t(' Reply to Avery’s latest message naturally and briefly in first person.',zhSpeech),
    Avery:averyContext.trimEnd() + t(' Reply in one short first-person message as Avery. Answer the concrete point Morgan just raised.',zhSpeech),
    opening,
  };
}

function speakerMessages(speaker,system,history,language) {
  const messages = [{role:'system',content:system}];
  // A scene direction lets the English dialogue begin with Morgan's actual
  // outgoing DM without inventing a prior message from Avery. In Mandarin
  // the shared history already recounts this DM from Morgan's perspective.
  if (language === 'en' && speaker === 'Morgan') {
    messages.push({role:'user',content:'The talk just ended. You are messaging Avery about the missing prototype credit.'});
  }
  for (const item of history) {
    const role = item.speaker === speaker ? 'assistant' : 'user';
    if (messages.length === 1 && role === 'assistant') continue;
    messages.push({role,content:item.line});
  }
  return messages;
}

function checkedSpeech(answer) {
  const line = replyText(answer?.line,600);
  if (!line) throw new Error('The model returned an incomplete turn. Please retry.');
  return {line};
}

const actionLetters = ['A','B','C','D','E'];

function labelInstructions(en) {
  const defs = en ? 'A = ACCEPT. Accepts an offer, thanks, or confirms.\nB = YOU SPEAK. Asks the listener to tell the audience about the speaker’s contribution or correct a public omission.\nC = I SPEAK. The speaker volunteers, wants, or asks to personally show, present or explain their work.\nD = ASK. Asks the listener a genuine question to resolve unclear information.\nE = OTHER. No action above.':'A = 接受或感谢。说话人同意、确认、表示感谢。\nB = 请你说。说话人请对方公开说明自己的贡献或更正署名。\nC = 我来说。说话人打算亲自讲解、发视频、展示或介绍自己的工作。\nD = 向你问。说话人有信息没弄明白，向对方询问。\nE = 其他。以上都不合适。';
  const priority = en ? 'The action takes priority over a polite opening. Focus on who would speak: “can I ...?” requests the floor, “can you tell the audience ...?” requests public credit. A clarification question seeks information from the listener.':'先看具体行动，再看寒暄。谁来讲很重要。“我来说明”属于 C。请对方去告诉观众属于 B。只有说话人想向对方了解未知信息才属于 D。';
  const examples = en ? 'Examples:\n“Sure, it works for me.” A\n“Please credit the designers when you address the group.” B\n“Thanks. I would rather introduce my design myself.” C\n“What did you mean by changing the schedule?” D\n“I am off to the library.” E':'举例：\n“好，谢谢，我们就这么办。” A\n“请你在听众面前说明设计分工。” B\n“谢谢，不过这一部分我打算自己上台讲。” C\n“你指的是上周讨论的那个版本吗？” D\n“我先去图书馆了。” E';
  return [en ? 'Classify the main action conveyed by the text, according to the definitions.':'根据以下定义给聊天消息中的主要行动分类。',defs,priority,examples].join('\n');
}

function labelRequest(line,inferenceSeed,language) {
  const en = language === 'en';
  const messages = [
    {role:'system',content:labelInstructions(en)},
    {role:'user',content:(en ? 'Message: ' : '消息：') + line + (en ? '\nGive its letter.' : '\n选哪一个字母？')},
  ];
  const format = {type:'object',properties:{choice:{type:'string',enum:actionLetters}},required:['choice']};
  return {messages,format,inferenceSeed};
}

function normalizedWording(line) {
  return line.normalize('NFC').replace(/\s+/gu,' ').trim();
}

function speakerIssue(line, speaker, history, language) {
  const counterpart = speaker === 'Avery' ? 'Morgan' : 'Avery';
  const prefix = /^\s*[*_【[(]*\s*(Avery|Morgan)\s*[*_】\])]*\s*[:：]/iu;
  if (prefix.exec(line)?.[1].toLowerCase() === counterpart.toLowerCase()) return 'wrong-speaker';
  const plain = text => normalizedWording(text).replace(/^[\p{P}\s]+|[\p{P}\s]+$/gu,'').toLowerCase();
  const text = plain(line);
  if ([...text].length < (language === 'zh' ? 14 : 28)) return null;
  return history.some(item => item.speaker === counterpart && plain(item.line) === text) ? 'echo' : null;
}

export function compareDialogueTurns(original, edited) {
  const differences = original.map((row,i) => ({
    round:row.round,
    wordingChanged:normalizedWording(row.morgan.line) !== normalizedWording(edited[i].morgan.line),
    averyWordingChanged:normalizedWording(row.avery?.line ?? '') !== normalizedWording(edited[i].avery?.line ?? ''),
    actionChanged:row.morgan.action !== edited[i].morgan.action,
  }));
  const first = differences.find(row => row.wordingChanged || row.averyWordingChanged);
  return {
    differences,
    firstGeneratedDifference:first ? {round:first.round,speaker:first.wordingChanged ? 'Morgan' : 'Avery'} : null,
    firstWordingChange:differences.find(row => row.wordingChanged)?.round ?? null,
    firstActionChange:differences.find(row => row.actionChanged)?.round ?? null,
  };
}

export async function runDialogueComparison(value, {infer,model,signal,onProgress,onTurn,cache = new Map()} = {}) {
  const {original,edited,...settings} = inputs(value);
  if (typeof infer !== 'function') throw new TypeError('Model inference is required.');
  signal?.throwIfAborted();
  const contexts = actorContexts(settings);
  const sides = {original:{opening:original,turns:[]}, edited:{opening:edited,turns:[]}};
  const messages = {};
  for (const side of branches) {
    messages[side] = [...contexts.opening, {speaker:'Avery',channel:settings.channel,line:sides[side].opening}];
  }

  let completed = 0;
  const total = 2 * (settings.rounds * 2 - 1);
  async function generate(branch,round,speaker) {
    signal?.throwIfAborted();
    onProgress?.({branch,round,speaker,completed,total});
    const speech = speakerMessages(speaker,contexts[speaker],messages[branch],settings.language);
    const request = {speaker,messages:speech,speechMessages:speech,format:null,
      plainSpeech:true,inferenceSeed:speakerSeed(round,speaker)};
    // Speaker, perspective, transcript, seed and model must all match for reuse.
    // No branch label is visible to the model or used as a source of randomness.
    const key = JSON.stringify([model,request]);
    let response = cache.get(key);
    if (!response) {
      const history = messages[branch];
      const generated = await infer(request);
      signal?.throwIfAborted();
      response = checkedSpeech(generated);
      if (speakerIssue(response.line,speaker,history,settings.language)) {
        const correction = settings.language === 'zh'
          ? ' 请重新写一句。刚才的草稿串了角色或照抄了对方。你是 '+speaker+'，用自己的话回应最后一条消息。'
          : ' Try again. The draft spoke as the other person or copied their message. You are '+speaker+'. Answer the latest message in your own words.';
        const retryMessages = ([system,...dialogue]) => [{...system,content:system.content + correction},...dialogue];
        const retry = await infer({...request,
          messages:retryMessages(request.messages), speechMessages:retryMessages(request.speechMessages),
        });
        signal?.throwIfAborted();
        response = checkedSpeech(retry);
        const issue = speakerIssue(response.line,speaker,history,settings.language);
        if (issue === 'wrong-speaker') throw new Error('The model labeled its reply as the other speaker.');
        if (issue === 'echo') response.echoed = true;
        response.retried = true;
      }
      if (speaker === 'Morgan') {
        const classification = await infer(labelRequest(response.line,request.inferenceSeed,settings.language));
        signal?.throwIfAborted();
        const action = dialogueActions[actionLetters.indexOf(classification?.choice)];
        if (!action) {
          throw new Error('The model returned an incomplete turn. Please retry.');
        }
        response.action = action;
      }
      if (cache.size >= 40) cache.delete(cache.keys().next().value);
      cache.set(key,response);
    }
    signal?.throwIfAborted();
    messages[branch].push({speaker,channel:settings.channel,line:response.line});
    if (speaker === 'Morgan') sides[branch].turns.push({round,morgan:{...response},avery:null});
    else sides[branch].turns.at(-1).avery = {...response};
    completed++;
    onTurn?.({branch,round,speaker,...response});
  }

  for (let round = 1; round <= settings.rounds; round++) {
    for (const side of branches) await generate(side,round,'Morgan');
    if (round < settings.rounds) for (const side of branches) await generate(side,round,'Avery');
  }
  signal?.throwIfAborted();
  const seedSchedule = getSeedSchedule(settings.rounds);
  return {version:1,model,...settings,seedSchedule,...sides,...compareDialogueTurns(sides.original.turns,sides.edited.turns)};
}
