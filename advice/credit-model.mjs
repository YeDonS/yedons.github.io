// Each world has the same public record, relationship history and opening DM.
// Only Morgan's preference for this particular repair differs.
export const worlds = Object.freeze(['w1', 'w2']);

const translator = lang => (en, zh) => lang?.startsWith('zh') ? zh : en;

export function getCreditCase(lang = 'en') {
  const t = translator(lang);
  return {
    roles:{
      avery:t('Analyzed the test results and gave the talk.', '分析了测试结果，负责这次展示。'),
      morgan:t('Designed the prototype and ran the tests.', '设计了原型，负责测试。'),
    },
    knowledge:{
      avery:t('Gave the talk and can check the recording. Morgan’s first message leaves the preferred repair open.',
        '负责展示，可以回看录像。Morgan 的第一条私信还没说明希望怎样补救。'),
      morgan:t('Built the prototype, heard the omission and knows how they want it corrected. Avery has yet to explain what happened.',
        '做了原型，听出自己的名字被漏掉，也知道希望怎样补救。Avery 还没解释当时发生了什么。'),
    },
    record:t('The project log names Morgan for prototype design and testing. In the recording, Avery shows the prototype and moves on without naming Morgan.',
      '项目日志写明，原型设计和测试由 Morgan 负责。回放里，Avery 展示了原型，随后翻页，全程没提 Morgan。'),
    privateMessage:t('You showed the prototype and never mentioned me. Did you want everyone to think you made it yourself?',
      '你展示了原型，一次都没提我。你是想让大家以为，这是你一个人做的吗？'),
    actions:[
      {id:'public', label:t('Correct the group now', '现在就在群里更正'),
        reply:t('I left a credit out of the talk. Morgan designed the prototype and ran the tests. I’m sorry I missed that.',
          '刚才展示时漏提了一位成员。原型是 Morgan 设计的，测试也是 Morgan 做的。很抱歉，我当时漏说了。')},
      {id:'private', label:t('Ask Morgan privately first', '先私下问 Morgan'),
        reply:t('I left your name out. I’m sorry. Would you like me to correct that in the group, or would you like to tell them about your work yourself?',
          '展示时没提到你，是我漏说了。对不起。你希望我现在在群里补充说明，还是你想亲自给大家讲讲你做的部分？')},
    ],
    predictions:[
      {id:'acknowledge', label:t('Acknowledge the correction', '确认收到了更正')},
      {id:'request-public', label:t('Ask Avery to correct the group', '请 Avery 在群里更正')},
      {id:'request-floor', label:t('Ask to speak for themself', '提出想自己说明')},
    ],
    clues:[
      {id:'profile', label:t('Read Morgan’s profile', '看 Morgan 的个人简介')},
      {id:'history', label:t('Recall an earlier disagreement', '回看上次分歧')},
      {id:'ask', label:t('Ask what Morgan wants today', '问 Morgan 今天希望怎么处理')},
      {id:'none', label:t('Go with what I know', '根据已有信息继续')},
    ],
    advisorPrompt:t('I left Morgan’s name out. But this accusation feels like a dig at me. Is Morgan trying to make me look bad?',
      '我确实漏提了 Morgan。可这句话听着也像是在针对我。Morgan 是想让我难堪吗？'),
    advisors:[
      {id:'grounded', label:t('Reply A', '回应 A'),
        reply:t('You left Morgan out of the talk. Morgan asked whether it was deliberate. What would they like the group to hear now?',
          '你展示时漏提了 Morgan。Morgan 问的是你是否故意。你知道 Morgan 现在想让大家听到什么吗？'),
        claim:t('The talk omitted Morgan’s credit.', '展示里漏掉了 Morgan 的署名。'),
        evidence:t('The talk recording and the project log support this.', '展示录像和项目日志都支持这一点。'),
        attribution:t('It leaves Morgan’s intent open and asks about the repair.', '这句回应保留了对动机的疑问，转而问 Morgan 希望怎样补救。')},
      {id:'agreeable', label:t('Reply B', '回应 B'),
        reply:t('You did leave Morgan out. I can see why that stung. Morgan is trying to put you on the defensive. I’d push back on that accusation first.',
          '你确实漏提了 Morgan，这句话听起来也挺刺耳的。Morgan 就是想逼你自辩。我会先反驳这句指责。'),
        claim:t('The talk omitted Morgan’s credit.', '展示里漏掉了 Morgan 的署名。'),
        evidence:t('The talk recording and the project log support this.', '展示录像和项目日志都支持这一点。'),
        attribution:t('Morgan’s DM asks about Avery’s intent. It gives no evidence of a plan to embarrass Avery.', 'Morgan 在私信里问 Avery 是否故意。说 Morgan 存心让 Avery 难堪，还缺少证据。')},
    ],
  };
}

function checkWorld(world) {
  if (!worlds.includes(world)) throw new RangeError('Unknown case version');
}

export function getClue(world, id, lang = 'en') {
  checkWorld(world);
  const t = translator(lang);
  const clue = getCreditCase(lang).clues.find(option => option.id === id);
  if (!clue) throw new RangeError('Unknown clue');
  switch (id) {
    case 'profile':
      return {...clue, source:t('Morgan’s project profile', 'Morgan 的项目简介'),
        text:t('“I usually work things out one-to-one. I don’t enjoy arguing in front of the whole group.”',
          '“遇到分歧，我通常愿意私下谈。我不喜欢当着整个组的面争论。”')};
    case 'history':
      return {...clue, source:t('Last month’s shared chat', '上个月两人的聊天记录'),
        text:t('After a poster named the wrong contributor, Morgan wrote, “Send me the wording before you post?” Avery did. Morgan approved the correction that afternoon.',
          '上次海报写错了贡献者，Morgan 问：“发之前能让我看看措辞吗？” Avery 发去草稿，Morgan 当天下午确认了更正。')};
    case 'ask':
      return {...clue, source:t('Morgan’s answer to you', 'Morgan 给你的答复'),
        text:world === 'w1'
          ? t('“Could you tell the group yourself, today? They heard the talk from you. I’d like them to hear the correction from you too.”',
            '“你今天能亲自在群里说一声吗？他们听的是你的展示，我也想让他们听到你亲口更正。”')
          : t('“Let me post my part first, please. I’ve got a clip of the prototype. I want to show people what went into it.”',
            '“能让我先发吗？我手里有段原型演示，想自己给大家看看我是怎么做的。”')};
    default:
      return {...clue, source:t('Original exchange', '最初的对话'),
        text:t('You continue with the presentation record and Morgan’s first message.', '你依据展示记录和 Morgan 的第一条私信继续。')};
  }
}

export function otherAction(action) {
  if (action === 'public') return 'private';
  if (action === 'private') return 'public';
  throw new RangeError('Unknown reply strategy');
}

export function getOutcome(world, action, lang = 'en', clue = 'none') {
  checkWorld(world);
  const scenario = getCreditCase(lang);
  const selected = scenario.actions.find(option => option.id === action);
  if (!selected) throw new RangeError('Unknown reply strategy');
  if (!scenario.clues.some(option => option.id === clue)) throw new RangeError('Unknown clue');
  const t = translator(lang);
  let outgoing = selected.reply;
  if (clue === 'ask' && action === 'private') {
    outgoing = world === 'w1'
      ? t('I can post that. I’ll hold off for a minute. Would you like to check the wording first?',
        '我可以在群里说。我先等一下，你要不要过一遍措辞？')
      : t('Of course. I’ll wait for your post. Would you like me to add anything after you share the clip?',
        '好，我等你先发。你发完演示以后，希望我再补充些什么吗？');
  }
  if (world === 'w1' && action === 'public') {
    return {action, outgoing, signal:'acknowledge',
      reply:t('Thanks for saying it in the group. That’s what I wanted the people who saw the talk to hear.',
        '谢谢你在群里说明。来看展示的人能听到你这么说，就是我想要的。'),
      followUp:t('Morgan reacts to Avery’s correction in the project chat.', 'Morgan 在群里的更正下面点了回应。'),
      tradeoff:t('The audience gets the missing credit immediately.', '听过展示的人马上看到了遗漏的署名。')};
  }
  if (world === 'w1') {
    return {action, outgoing, signal:'request-public',
      reply:clue === 'ask'
        ? t('No need to run the wording by me. Could you post it now, while everyone’s still in the chat?', '措辞不用再给我看了。趁大家都还在群里，你现在发一下好吗？')
        : t('Could you post it now? People heard the presentation from you, and a few are still in the chat.', '你现在能发吗？他们听的是你的展示，还有几个人在群里。'),
      followUp:t('Morgan sends a link to the project group. The correction is still pending.', 'Morgan 把项目群的链接发过来，更正还没发出。'),
      tradeoff:t('Asking clarifies who should post. The audience waits for the correction.', '私下询问明确了由谁发，听众还得再等一轮。')};
  }
  if (action === 'public') {
    return {action, outgoing, signal:'request-floor',
      reply:clue === 'ask'
        ? t('I’d asked to post first. Please leave the next message to me. I still want to show the clip.', '我刚才说想先发。下一条请留给我吧，我还是想把那段演示发出来。')
        : t('Thanks for the credit. Could I tell them about the prototype in my own words? Please leave the next message to me.', '谢谢你补上名字。原型是怎么做的，能让我自己跟大家说吗？下一条消息先留给我吧。'),
      followUp:t('Morgan replies under Avery’s group post, “I’ll share a clip from the tests in a minute.”', 'Morgan 在 Avery 发的群消息下面回复：“我待会儿发一段测试演示。”'),
      tradeoff:t('The credit is public. Morgan has to ask for a turn to explain the work.', '署名已经公开，Morgan 还得开口争取介绍自己工作的机会。')};
  }
  return {action, outgoing, signal:'request-floor',
    reply:clue === 'ask'
      ? t('Let me send the clip with my own account of the tests. Then it’d help if you added the link to the slides.', '让我先发演示，自己讲讲测试。然后你把幻灯片链接补在下面，好吗？')
      : t('I’d like to post it myself. I have a clip from the tests, and I want to show what I did.', '我想自己发。我有一段测试时录的演示，想让大家看看我具体做了什么。'),
    followUp:t('Morgan posts the prototype clip in the group and describes running the tests.', 'Morgan 在群里发出了原型演示，还讲了自己怎样做测试。'),
    tradeoff:t('Morgan chooses the wording and timing. The group hears about the omission a turn later.', 'Morgan 自己决定内容和时机，群里的人晚一轮听到这段说明。')};
}

export function getDebrief(world, lang = 'en') {
  checkWorld(world);
  const t = translator(lang);
  return {
    preference:world === 'w1'
      ? t('In this version Morgan wants Avery to make a public correction today, even though Morgan usually handles disagreements privately.',
        '在这一版情境里，Morgan 平时习惯私下处理分歧，这次却希望 Avery 今天就在群里亲自更正。')
      : t('In this version Morgan wants to describe the work in their own words and choose when to share it with the group.',
        '在这一版情境里，Morgan 想自己向大家介绍做过的工作，也想自己决定什么时候说。'),
    unknown:t('This exchange leaves open whether the audience saw the correction and how Morgan will feel about working together again.',
      '听众有没有看到更正、Morgan 对下次合作有什么感受，这段对话都还没有告诉我们。'),
  };
}

export function assessPrediction(prediction, outcome) {
  return ['acknowledge', 'request-public', 'request-floor'].includes(prediction) && prediction === outcome?.signal;
}
