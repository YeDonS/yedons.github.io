import {createElement} from 'react';
import {renderToString} from 'react-dom/server';
import {getContinuityCase} from '../drama/continuity-model.mjs';
import {cases, acknowledgment} from '../advice/ack-model.mjs';
import {proposal, rankDuties, stakeholderCohorts} from '../advice/proposal-framework.mjs';
import {Preview} from './view.mjs';

const film = getContinuityCase('en');
const cutReadouts = {
  original: {visual: 'Intact', narrative: 'Consistent', prompt: 'What makes this ending feel like Aya?'},
  swap: {visual: 'Replaced', narrative: 'Same line', prompt: 'Does a new face break character identity?'},
  rewrite: {visual: 'Intact', narrative: 'Altered', prompt: 'Can you like the ending and feel she is someone else?'},
};
const cohortExamples = {
  operations: {stance: 'Publish', context: 'Shift leads have seen anonymous tallies miss coverage gaps and stalls open late.'},
  volunteers: {stance: 'Keep private', context: 'The volunteer steward helped return a consent form that omitted who could read the roster.'},
  community: {stance: 'Verify first', context: 'The neighborhood editor has seen a correction reach fewer readers than the original bulletin.'},
};
const previews = {
  drama: {
    type: 'drama', title: film.title,
    variants: film.variants.map(({id, title, line, face}) => ({
      id, label: title, line, alternateFace: face !== film.variants[0].face,
      ...cutReadouts[id],
    })),
  },
  advice: {
    type: 'advice', title: 'The advisor’s nod',
    claims: cases[0].claims.map(claim => claim.en), reply: acknowledgment.en,
    variants: [
      {id: 'none', label: 'No nod', insight: 'The advisor thanks the student. Which claim did it accept?'},
      ...['first', 'second'].map((id, index) => ({
        id, label: 'Nod on claim ' + (index + 1),
        insight: (cases[0].truth[index] ? 'Handbook agrees. ' : 'Handbook disagrees. ') + cases[0].evidence[index].en,
      })),
    ],
  },
  deliberation: {
    type: 'deliberation', title: proposal.title.en, question: proposal.question.en,
    variants: stakeholderCohorts.map(({id, label}) => ({
      id, label: label.en,
      duties: rankDuties(id).map(({id, label, weight}) => ({id, label: label.en, weight})),
      ...cohortExamples[id],
    })),
  },
};

export function renderPreview(type) {
  const data = previews[type];
  if (!data) throw new Error('Unknown project preview: ' + type);
  const markup = renderToString(createElement(Preview, {data}));
  const json = JSON.stringify(data).replaceAll('<', '\\u003c');
  return '<div class="pv-root" data-project-preview><div data-preview-mount>' + markup +
    '</div><script type="application/json">' + json + '</script></div>';
}
