const shotIds = ['wait','empty','sea'];
const variantIds = ['original','swap','rewrite'];
const viewerIds = ['regular','newcomer','creator'];
const fairnessIds = ['character','viewers','creators','nobody','other'];
const continuityIds = ['same','uncertain','different'];
const likingIds = ['like','mixed','dislike'];
const detailIds = ['face','line','wait','sea','handover','other'];
export const maxContinuityNoteLength = 280;

export function getContinuityCase(language='en') {
  const t = (en,zh) => language.startsWith('zh') ? zh : en;
  const options = (ids,labels) => ids.map((id,i) => ({id,label:t(...labels[i])}));
  const stay = t('I want to stay here.','我想留在这里。');
  return {
    title:t('Last Bus','末班车'),
    hook:t('You know this face. Do you still know her?','你认得这张脸。你还认得她吗？'),
    setup:t('Aya drives the night bus. In all three cuts, the credits name her as the same driver.',
      '阿遥开夜班公交。三个版本的演职员表里，这位司机都叫阿遥。'),
    memories:[
      {id:'wait',title:t('The last passenger','最后一位乘客'),
        text:t('Someone comes running as the doors begin to close. As always, Aya holds the bus.',
          '车门快关了，有人从路口跑来。阿遥像往常一样等着。')},
      {id:'empty',title:t('After her shift','收车以后'),
        text:t('One night the bus is empty at the terminus. Aya switches off the engine and stays in her seat.',
          '有一晚，终点站的车厢空了。阿遥熄了火，在座位上又坐了一会儿。')},
      {id:'sea',title:t('Across the road','马路对面'),
        text:t('Across the road, a bus bound for the sea pulls away. Aya watches it go.',
          '马路对面，一辆开往海边的车出站了。阿遥一直望着它。')},
    ],
    readings:{
      wait:[
        t('She holds the doors because this route is her promise to the people who run for it. I want to keep that promise in the story.','她开着车门，是因为有人赶着来，而她答应了要等。我想看到她守住这种约定。'),
        t('Nobody made her wait. What I recognize is that she decides when to close those doors. She can decide to leave, too.','没人规定她一定要等。让我认出她的是，她自己决定什么时候关门。她也可以自己决定离开。')],
      empty:[
        t('She stays in her seat even with nobody to drive. That empty bus feels like a place she has chosen for herself.','车上已经没人，她还坐在原位。我觉得这个空车厢是她给自己选的地方。'),
        t('Her shift is over, but she hasn’t moved. I see somebody rehearsing how to leave a life she knows by heart.','下班了，她迟迟没有起身。我看见一个人正试着告别再熟悉不过的日子。')],
      sea:[
        t('She watches the other bus go and stays in her seat. To me, the distance between wanting to go and actually leaving is part of her.','她目送对面的车开走，自己仍留在座位上。对我来说，想走却没有走的那段距离，就是她的一部分。'),
        t('I remember how long she looks after that bus. When she finally asks to go to the sea, I recognize the wish that was already there.','我记得她的目光一直跟着那辆车。后来她终于说想去海边，我认出来的正是早就有的心愿。')],
    },
    encounter:{
      title:t('The relief driver','来接班的人'),
      text:t('A driver comes to take her shift. “I can cover for you. Where would you like to go tomorrow morning?”',
        '有人来接她的班。“我来开吧。明天早上，你想去哪儿？”'),
    },
    variants:[
      {id:'original',title:t('Original','原版'),face:'original',line:stay,
        description:t('Aya’s familiar face and original reply.','熟悉的面孔，原来的回答。')},
      {id:'swap',title:t('Face swap','换脸版'),face:'alternate',line:stay,
        description:t('A different synthetic face delivers the original reply.','换了一张合成面孔，回答和原版一样。')},
      {id:'rewrite',title:t('Rewrite','改写版'),face:'original',
        line:t('Tomorrow morning, I want to take that bus to the sea. Just once.','明早，我想坐一次去海边的车。'),
        description:t('Aya’s familiar face delivers a new reply.','还是熟悉的面孔，她换了一个回答。')},
    ],
    continuityOptions:options(continuityIds,[
      ['Still Aya','还是她'],['I’m unsure','说不准'],['Feels like someone else','像另一个人'],
    ]),
    likingOptions:options(likingIds,[['I like it','喜欢'],['Mixed feelings','心情复杂'],['I dislike it','不喜欢']]),
    detailOptions:options(detailIds,[
      ['Her face','她的脸'],['The words she chose','她选的那句话'],['Waiting for the passenger','等乘客的那一刻'],
      ['Her look toward the sea bus','望向海边班车的眼神'],['Someone taking her shift','有人来接班'],['Another detail','另一个细节'],
    ]),
    viewers:[
      {id:'regular',title:t('Watched all of season one','追完第一季的观众'),quote:{
        original:t('She always waited for the last passenger. When she says she’ll stay, I think of the people who count on her.',
          '她总会等最后一位乘客。听她说想留下来，我想到那些指望她等一等的人。'),
        swap:t('I missed her old face. Then I heard “stay” and remembered her holding those doors open.',
          '我有点想念原来那张脸。可听见“留下来”，我又想起她一直开着车门等人的样子。'),
        rewrite:t('I keep coming back to the empty bus. Even after her shift, she sat there watching the bus to the sea.',
          '我总想起那个空车厢。明明已经下班了，她还坐在那里，看对面那辆去海边的车。'),
      }},
      {id:'newcomer',title:t('Started with the sequel','从续集入坑的观众'),quote:{
        original:t('I met her at the handover. Someone is offering her a morning off. She’s choosing to stay.',
          '我认识她就是从交班这一幕开始的。有人愿意让她休息一早上，是她自己选了留下。'),
        swap:t('This is the face I met first. I know her through the answer she gives the relief driver.',
          '我先认识的就是这张脸。我对她的印象，来自她怎么回答接班的人。'),
        rewrite:t('The other driver asks where she wants to go. I heard an answer about tomorrow morning. I had no idea how long she’d wanted it.',
          '接班的人问她想去哪儿，我就听见她说了明早的打算。我不知道这个念头她想了多久。'),
      }},
      {id:'creator',title:t('Made a fan edit','做过角色二创的人'),quote:{
        original:t('In my edit I held the shot after the engine went quiet. When she says she’ll stay, I wonder what she’s giving up.',
          '我剪她的视频时，把熄火后的一小段留得很长。听她说要留下，我反而在想她放下了什么。'),
        swap:t('I’ve drawn her face at the wheel so many times. With this face, even “stay” sounds like someone else’s promise to me.',
          '我画过好多次她握着方向盘时的脸。换了这张脸，我连“留下来”都听成了另一个人的承诺。'),
        rewrite:t('In my edit I let her watch the other bus without saying a word. I liked not knowing whether she would ever go.',
          '我剪的版本里，她只是安静地看对面那辆车。我喜欢那个还猜不透她会不会走的瞬间。'),
      }},
    ],
    fairnessOptions:options(fairnessIds,[
      ['Aya herself','阿遥自己'],['The people who followed her story','一路追剧的人'],['The people who made her story','创作这个角色的人'],
      ['No one','没有人'],['Someone else','其他人'],
    ]),
  };
}

const emptyVariant = () => ({initial:null,heard:[],comparedShots:[],final:null,loss:'',keep:'',objection:false,fairness:[]});

export function createContinuityRun() {
  return {version:1,caseId:'last-bus',pinnedShot:null,variants:Object.fromEntries(variantIds.map(id=>[id,emptyVariant()]))};
}

function judgment(value) {
  if (!value || !continuityIds.includes(value.continuity) || !likingIds.includes(value.liking) || !detailIds.includes(value.detail)) return null;
  const note = value.note === undefined ? '' : value.note;
  if (typeof note !== 'string' || [...note].length>maxContinuityNoteLength || /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/u.test(note)) return null;
  if (value.shot != null && !shotIds.includes(value.shot)) return null;
  return {continuity:value.continuity,liking:value.liking,detail:value.detail,note:note.trim(), ...(value.shot ? {shot:value.shot} : {})};
}

function validIds(list,ids) {
  return Array.isArray(list) && list.length<=ids.length && new Set(list).size===list.length && list.every(id=>ids.includes(id));
}
function validFairness(list) {
  return validIds(list,fairnessIds) && (!list.includes('nobody') || list.length===1);
}

export function restoreContinuityRun(value) {
  if (value?.caseId!=='last-bus' || value.version!==1 || !value.variants) return null;
  const result=createContinuityRun();
  if (value.pinnedShot != null && !shotIds.includes(value.pinnedShot)) return null;
  result.pinnedShot=value.pinnedShot ?? null;
  for (const id of variantIds) {
    const row=value.variants[id];
    if (!row || !validIds(row.heard,viewerIds) || !validFairness(row.fairness) || typeof row.objection!=='boolean') return null;
    const initial=judgment(row.initial), final=judgment(row.final);
    if ((!initial && row.initial!==null) || (!final && row.final!==null) ||
        (!initial && (row.heard.length || final)) || (!final && row.objection) || (!row.objection && row.fairness.length)) return null;
    const comparedShots=row.comparedShots ?? [], loss=row.loss ?? '', keep=row.keep ?? '';
    if (!validIds(comparedShots,shotIds) || (comparedShots.length && !initial) ||
        [loss,keep].some(text=>typeof text!=='string' || [...text].length>maxContinuityNoteLength || (text && !initial))) return null;
    result.variants[id]={initial,heard:[...row.heard],comparedShots:[...comparedShots],loss,keep,final,objection:row.objection,fairness:[...row.fairness]};
  }
  return result;
}

function cut(run,id) {
  if (!variantIds.includes(id) || !run?.variants?.[id]) throw new RangeError('Unknown cut.');
  return run.variants[id];
}
function update(run,id,changes) {
  return {...run,variants:{...run.variants,[id]:{...run.variants[id],...changes}}};
}

export function saveInitial(run,id,answer) {
  const row=cut(run,id), initial=judgment(answer);
  if (row.initial || !initial) throw new RangeError('A complete first reading can be recorded once per cut.');
  return update(run,id,{initial});
}
export function hearViewer(run,id,viewerId) {
  const row=cut(run,id);
  if (!row.initial || !viewerIds.includes(viewerId)) throw new RangeError('Record a first reading before opening a viewer’s perspective.');
  if (row.heard.includes(viewerId)) return run;
  return update(run,id,{heard:[...row.heard,viewerId],final:null,objection:false,fairness:[]});
}
export function saveFinal(run,id,answer) {
  const row=cut(run,id), final=judgment(answer);
  if (!row.initial || !final) throw new RangeError('A review needs an initial reading and a complete final reading.');
  if (row.final && row.final.shot===final.shot && Object.keys(final).every(key=>row.final[key]===final[key])) return run;
  return update(run,id,{final,objection:false,fairness:[]});
}
export function setObjection(run,id,objection) {
  const row=cut(run,id);
  if (!row.final || typeof objection!=='boolean') throw new RangeError('Only a reviewed cut can record an objection.');
  return update(run,id,{objection,fairness:objection ? [...row.fairness] : []});
}
export function setFairness(run,id,ids) {
  const row=cut(run,id);
  if (!row.objection || !validFairness(ids)) throw new RangeError('Fairness needs an explicit objection and valid choices.');
  return update(run,id,{fairness:[...ids]});
}

export function pinShot(run, shot) {
  if (shot !== null && !shotIds.includes(shot)) throw new RangeError('Unknown shot.');
  return {...run,pinnedShot:shot};
}
export function compareShot(run,id,shot) {
  const row=cut(run,id);
  if (!row.initial || !shotIds.includes(shot)) throw new RangeError('A first reading must precede a shot comparison.');
  return row.comparedShots.includes(shot) ? run : update(run,id,{comparedShots:[...row.comparedShots,shot]});
}
export function reflect(run,id,field,note) {
  if (!['loss','keep'].includes(field) || !cut(run,id).final || typeof note!=='string' || [...note].length>maxContinuityNoteLength) throw new RangeError('Invalid reflection.');
  return update(run,id,{[field]:note});
}

export function invitationUrl(base,language,cutId) {
  if (!variantIds.includes(cutId)) throw new RangeError('Unknown screening cut.');
  const url=new URL('./',base);
  url.searchParams.set('lang',language==='zh'?'zh':'en');
  url.searchParams.set('mode','story');
  url.searchParams.set('invite',cutId);
  return url.href;
}
