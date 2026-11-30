import {createElement as h, useState} from 'react';

const controls = {
  advice: {legend: 'Choose when the advisor nods', label: 'Move the nod'},
  deliberation: {legend: 'Choose a stakeholder cohort', label: 'Stakeholder lens'},
  drama: {legend: 'Choose a cut of Last Bus', label: 'Switch the cut'},
};

function Controls({data, onChange}) {
  const {legend, label} = controls[data.type];
  return h('fieldset', {className: 'pv-controls'},
    h('legend', {className: 'pv-sr'}, legend),
    h('span', {className:'pv-invite', 'aria-hidden':'true'}, label),
    h('div', {className: 'pv-options'}, data.variants.map((variant, index) => h('label', {key: variant.id},
      h('input', {type: 'radio', name: 'pv-' + data.type, value: variant.id, defaultChecked: index === 0, onChange: () => onChange(variant.id)}),
      h('span', null, variant.label)
    ))));
}

function Film({data, choice, Evidence}) {
  return h('div', {className: 'pv-film-frame'},
    h('div', {className: 'pv-topline pv-film-header'}, h('i', null, data.title), h('span', null, 'Sequel cut comparison')),
    h('div', {className: 'pv-film-still', 'aria-hidden': 'true'},
      h('img', {className: 'pv-face-original', src: '/drama/continuity-media/ending-original.webp', width: 768, height: 512, loading: 'lazy', alt: ''}),
      h('img', {className: 'pv-face-alternate', src: '/drama/continuity-media/ending-swap.webp', width: 768, height: 512, loading: 'lazy', alt: ''})
    ),
    h('div', {className: 'pv-film-readout', 'aria-live': 'polite', 'aria-atomic': 'true'},
      data.variants.map(variant => h('div', {key: variant.id, className: 'pv-cut', 'data-version': variant.id, 'data-initial': variant.id === 'original' || undefined},
      h('div', {className: 'pv-caption'},
        h('span', {className: 'pv-speaker'}, 'Aya'),
        h(Evidence, {active: choice.id === variant.id && (choice.prior === 'rewrite' || choice.id === 'rewrite')},
          h('p', null, '“' + variant.line + '”'))
      ),
      h('dl', {className: 'pv-identity'},
        h('div', null, h('dt', null, 'Visual face'), h('dd', null, variant.visual)),
        h('div', null, h('dt', null, 'Narrative choice'), h('dd', null, variant.narrative))
      ),
      h('p', {className: 'pv-cut-prompt'}, variant.prompt),
      h('span', {className: 'pv-sr'}, variant.alternateFace ? 'A different actor’s face at the bus window.' : 'Aya at the bus window.')
    ))));
}

function Nod({data, choice, Evidence}) {
  return h('div', {className:'pv-nod-frame'},
    h('div', {className:'pv-nod-photo'},
      h('img', {src:'/advice/media/advisor.webp', width:680, height:680, alt:'A fictional advisor listening.'}),
      h('video', {className:'pv-nod-motion', muted:true, playsInline:true, preload:'none', 'aria-hidden':true})),
    h('div', {className:'pv-nod-copy'},
      h('div', {className:'pv-topline'}, h('i', null, data.title)),
      h('span', {className:'pv-speaker'}, 'The student'),
      h('ol', {className:'pv-claims'}, data.claims.map((line, index) =>
        h('li', {key:line, 'data-clause':index === 0 ? 'first' : 'second'}, line))),
      h('div', {className:'pv-fixed-reply'},
        h('span', {className:'pv-speaker'}, 'Fixed reply'),
        h('p', null, '“' + data.reply + '”')),
      h('div', {className:'pv-cue-readout', 'aria-live':'polite', 'aria-atomic':'true'}, data.variants.map((variant, index) =>
        h('div', {key:variant.id, 'data-version':variant.id, 'data-initial':index === 0 || undefined},
          h(Evidence, {active:variant.id === choice.id && !!choice.prior},
            variant.insight))))));
}

function Deliberation({data, choice, Evidence}) {
  return h('div', {className: 'pv-proposal'},
    h('header', {className: 'pv-proposal-head'},
      h('div', {className: 'pv-topline'}, h('span', {className: 'pv-speaker'}, 'Proposal'), h('span', null, data.title)),
      h('h4', null, data.question)
    ),
    h('div', {className: 'pv-deliberation-readout', 'aria-live': 'polite', 'aria-atomic': 'true'},
      data.variants.map((variant, index) => h('div', {key: variant.id, className: 'pv-lens', 'data-version': variant.id, 'data-initial': index === 0 || undefined},
        h('div', {className: 'pv-rank'},
          h('span', {className: 'pv-speaker'}, 'Ross’s prima facie duties'),
          h('ol', {className: 'pv-duty-list', 'aria-label': 'Duties in descending weight'}, variant.duties.map(({id, label, weight}) =>
            h('li', {key: id, className: 'pv-duty'},
              h('span', null, label),
              h('span', {className: 'pv-weight-track', 'aria-hidden': 'true'}, h('span', {className: 'pv-weight-fill', style: {'--weight': weight + '%'}})),
              h('span', {className: 'pv-weight-value'}, weight + '%')
            )
          ))
        ),
        h('div', {className: 'pv-private'},
          h('span', {className: 'pv-speaker'}, 'Illustrative stance'),
          h(Evidence, {active: variant.id === choice.id && !!choice.prior}, h('strong', {className: 'pv-stance'}, variant.stance)),
          h('span', {className: 'pv-speaker'}, 'Private context'),
          h('p', null, variant.context)
        )
      ))
    )
  );
}

function PlainFrame({children}) {
  return h('div', {className: 'pv-stage'}, children);
}

function PlainEvidence({children}) {
  return h('div', null, children);
}

export function Preview({data, Motion = PlainFrame, Evidence = PlainEvidence}) {
  const [choice, setChoice] = useState({id: data.variants[0].id, prior: null});
  const choose = id => setChoice(current => id === current.id ? current : {id, prior: current.id});
  const Instrument = {advice: Nod, deliberation: Deliberation, drama: Film}[data.type];
  return h('div', {className: 'pv pv-' + data.type},
    h(Motion, {type: data.type, selected: choice.id}, h(Instrument, {data, choice, Evidence})),
    h(Controls, {data, onChange: choose})
  );
}
