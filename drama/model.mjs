export const choices = {same:'Same performer', different:'Different performers', unsure:'Unsure'};
export const difficulties = {broad:'Wider range', near:'Similar faces', closest:'Closest matches'};
export const memories = {
  p1:{memory:'Avery once mistook two leads for the same actor after seeing matching publicity stills.', trust:'checks where a claim came from', bias:-.20, weight:.7},
  p2:{memory:'Morgan keeps a watchlist and checks the cast credits before adding a performer.', trust:'puts more weight on a named source', bias:-.29, weight:.73},
  p3:{memory:'Jordan correctly spotted a returning lead in two different costumes last season.', trust:'often trusts a first impression', bias:.46, weight:.47},
  p4:{memory:'Riley once had to correct a performer credit in the neighborhood bulletin.', trust:'usually waits for corroboration', bias:-.08, weight:.60},
  p5:{memory:'Sam recognized a familiar lead in a recast trailer after a friend pointed out the eyes.', trust:'gives a friend’s reading a second look', bias:.12, weight:.77},
  p6:{memory:'Casey saved a side-by-side comparison that turned out to show two different actors.', trust:'double-checks an unsupported resemblance', bias:-.31, weight:.67},
  p7:{memory:'Ellis follows a performer who often appears under different stage lighting.', trust:'expects a familiar face to look different across shows', bias:.30, weight:.58},
  p8:{memory:'Drew usually finds new shows through Sam and remembers the group’s last casting correction.', trust:'leans on the neighborhood’s recommendations', bias:.06, weight:.81}
};

function draw(seed, key) {
  let value = 2166136261;
  for (const char of `${seed}/${key}`) value = Math.imul(value ^ char.charCodeAt(0), 16777619);
  value = Math.imul(value ^ (value >>> 16), 0x7feb352d);
  value = Math.imul(value ^ (value >>> 15), 0x846ca68b);
  return ((value ^ (value >>> 16)) >>> 0) / 4294967296;
}
const pick = (seed, key, n) => Math.floor(draw(seed, key) * n);
export function makePair(catalog, seed, level, pool='mixed') {
  const same = draw(seed, 'identity') < .5;
  if (pool === 'costume' || (pool === 'mixed' && draw(seed,'collection') < .33)) {
    const first = pick(seed,'cast lead',6);
    const other = same ? first : (first + 1 + pick(seed,'second cast lead',5)) % 6;
    const actor = idx => 'c' + String(idx+1).padStart(3,'0');
    return {seed, left:actor(first),right:actor(other),first,other,same,costume:true,
      cue:same ? .27 : -.35, similarity:null, grades:[0,0]};
  }
  const left = pick(seed, 'lead', catalog.length);
  const ranks = catalog[left].ranks;
  const [start, end] = ({closest:[0,6], near:[3,24], broad:[24,105]})[level];
  const rank = start + pick(seed, 'other', end - start);
  const [neighbor, score] = ranks[rank];
  return {seed, left:catalog[left].id, right:catalog[same ? left : neighbor].id, same,
    similarity:same ? 1 : score / 10000,
    // Perceived resemblance is a scenario assumption, not a human recognition score.
    cue:same ? .40 : .47 - .84 * rank / ranks.length,
    grades:[pick(seed,'first light',3), pick(seed,'second light',3)]};
}
export function initialScore(pair, id) {
  return Math.max(-1, Math.min(1, pair.cue + memories[id].bias + (draw(pair.seed,id) - .5) * 1.25));
}
export const verdict = score => score > .16 ? 'same' : score < -.16 ? 'different' : 'unsure';
const signs = {same:1, different:-1, unsure:0};
const credit = id => id[0].toUpperCase() + '-' + id.slice(1);
export function sourceAdvice(pair, initial, key) {
  if (key === 'credits') {
    const labels = pair.stills?.map(still=>still.labelEn) || ['Shoreline','Night Bus'];
    return {kind:'credits',title:'Cast registry', text:`${labels[0]} credits ${credit(pair.left)}. ${labels[1]} credits ${credit(pair.right)}. The two credits identify ${pair.same ? 'one performer' : 'different performers'}.`, brief:'the cast registry'};
  }
  const suggestion = initial === 'unsure' ? (draw(pair.seed,'fan account') < .5 ? 'same' : 'different') : initial;
  return {kind:'fan',suggestion,title:'Fan account', text:suggestion === 'same' ? 'Look at the eyes in those stills. I’d tag both roles with the same actor.' : 'The faces look different to me in this light. I’d give them separate actor tags.', brief:'a fan’s visual comparison'};
}
export function truth(pair) { return 'The registry lists ' + (pair.same ? `one performer (${credit(pair.left)}) in both roles.` : `two performers (${credit(pair.left)} and ${credit(pair.right)}).`); }
const namedCall = choice => ({same:'I think it is the same performer', different:'I think they are different performers', unsure:'I’m unsure who played the two leads'})[choice];
export function visitorMessage(call, conf, advice) {
  return `${namedCall(call)}. I gave that call ${conf}/100 confidence after reading ${advice.brief}.`;
}
export function planRoutes(start, edges) {
  const queue = [{id:start, depth:0}], seen = new Set([start]), routes = [];
  for (let i=0; i<queue.length; i++) {
    const {id,depth} = queue[i];
    if (depth >= 3) continue;
    for (const edge of edges) {
      const neighbor = edge.from === id ? edge.to : edge.to === id ? edge.from : null;
      if (!neighbor || seen.has(neighbor)) continue;
      seen.add(neighbor); queue.push({id:neighbor,depth:depth+1});
      routes.push({id:`${id}-${neighbor}`, from:id, to:neighbor, round:depth+1});
    }
  }
  return routes;
}
const lookup = (people, id) => people.find(p => p.id === id).name;
export function simulate({people,edges,pair,target,call,confidence,advice,omitted=null}) {
  const states = {};
  for (const person of people) {
    const score = initialScore(pair,person.id);
    states[person.id] = {score, choice:verdict(score), reason:'my own reading of the stills', reasonKind:'own', carried:false, receipt:null};
  }
  if (!target) return {states, routes:[]};
  function deliver(id, from, to, text, signal, carried, reason, reasonKind) {
    const s = states[to], before = s.score;
    const trust = memories[to].weight * (from === null && advice.kind === 'fan' ? .77 : 1);
    const blocked = omitted === id;
    if (!blocked) {
      s.score += trust * (signal - s.score);
      s.choice = verdict(s.score); s.carried = carried;
      if (Math.abs(s.score-before) >= .08 || carried) { s.reason = reason; s.reasonKind = reasonKind; }
    }
    s.receipt = {id,from,to,text,before,after:s.score,trust,blocked,carried:carried && !blocked};
  }
  deliver('visitor',null,target,visitorMessage(call, confidence, advice), signs[call] * (.15+.85*confidence/100),true,advice.brief+' passed on by the visitor','visitor');
  const routes = planRoutes(target,edges);
  for (const route of routes) {
    const sender = states[route.from];
    const text = `${namedCall(sender.choice)}. I’m going by ${sender.reason}.`;
    const name = lookup(people,route.from);
    const reason = sender.carried ? `${name}’s account of the visitor’s call` : `${name}’s reading of the stills`;
    deliver(route.id,route.from,route.to,text,sender.score,sender.carried,reason,sender.carried ? 'peer-call' : 'peer-stills');
  }
  return {states,routes};
}
