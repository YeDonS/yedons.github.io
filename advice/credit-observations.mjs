import {getClue, getCreditCase, getOutcome} from './credit-model.mjs';

export function conditionKey(world, clue, action) {
  return [clue === 'ask' ? world : 'shared', clue, action].join('/');
}

// A model gets exactly the items Avery could consult. The model never receives
// the world identifier, the visitor's prediction, Morgan's scripted reply or
// the counterfactual result.
export function forecastInput(world, clue, action) {
  const scene = getCreditCase('en');
  const records = [
    {source:'record', text:scene.record},
    {source:'message', text:scene.privateMessage},
  ];
  if (clue !== 'none') records.push({source:clue, text:getClue(world,clue,'en').text});
  return {
    people:{Avery:scene.roles.avery, Morgan:scene.roles.morgan},
    records,
    proposedReply:{channel:action === 'public' ? 'project group' : 'private message',
      text:getOutcome(world,action,'en',clue).outgoing},
    responseOptions:scene.predictions.map(({id,label}) => ({id, label})),
  };
}
