import { renderPreview } from './showcase/static.mjs';

function escape(value) {
  if (typeof value !== 'string') throw new TypeError('Expected a text value.');
  return value.replace(/[&<>"']/g, (char) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[char]);
}

function timelineEntry({ organization, role, dates, detail }) {
  return `<article class="entry">
    <p class="entry-date">${escape(dates)}</p>
    <div class="entry-body">
      <h3>${escape(organization)}</h3>
      <p class="entry-role">${escape(role)}</p>
      ${detail ? `<p class="entry-detail">${escape(detail)}</p>` : ''}
    </div>
  </article>`;
}

function publicationEntry({ id, title, authors, venue, url, summary, project }) {
  let heading = escape(title);
  if (url) {
    const destination = new URL(url);
    if (!['https:', 'http:'].includes(destination.protocol)) {
      throw new Error('Publication URLs must start with https:// or http://.');
    }
    heading = `<a href="${escape(destination.href)}">${heading}</a>`;
  }
  return `<article class="publication"${id ? ` id="${escape(id)}"` : ''}>
    <h3>${heading}</h3>
    ${authors ? `<p class="authors">${escape(authors)}</p>` : ''}
    <p class="venue">${escape(venue)}</p>
    ${summary ? `<p class="paper-summary">${escape(summary)}</p>` : ''}
    ${project ? `<a class="paper-project" href="${escape(project.href)}">${escape(project.label)} <span aria-hidden="true">↑</span></a>` : ''}
  </article>`;
}

function interestEntry({ title, demo }) {
  return `<li>${demo ? `<a href="${escape(demo)}">${escape(title)}</a>` : escape(title)}</li>`;
}

function projectEntry({
  title, category, method, status, studyType, findings, paper, action, question, description, demo,
  image, filmPair, imageAlt, imageWidth = 1536, imageHeight = 1024, github, preview,
  secondaryActions = [], showcase, contribution, bridge, availability, film, live,
}, index) {
  const featured = index === undefined;
  const label = featured ? 'Featured' : String(index + 1).padStart(2, '0');
  let visual;
  if (['advice', 'deliberation', 'drama'].includes(showcase)) {
    visual = renderPreview(showcase);
  } else if (filmPair) {
    visual = `<a class="film-diptych" href="${escape(demo)}" aria-label="${escape(imageAlt)}">${filmPair.map(src =>
      `<span><img src="${escape(src)}" width="1536" height="1024" alt=""></span>`).join('')}</a>`;
  } else {
    visual = image
      ? `<a class="project-image" href="${escape(demo)}" tabindex="-1" aria-label="Open ${escape(title)}"><img src="${escape(image)}" width="${Number(imageWidth)}" height="${Number(imageHeight)}" alt="${escape(imageAlt)}"></a>`
      : preview ? `<div class="decision-preview"><strong>${escape(preview.question)}</strong><p>${preview.voices.map(escape).join(' · ')}</p><span>${escape(preview.decision)}</span></div>` : '';
  }
  return `${bridge ? `<aside class="project-bridge" aria-label="Connection between projects">
    <a href="#project-${escape(showcase)}">${escape(bridge.label)} <span aria-hidden="true">↓</span></a>
    <p>${escape(bridge.text)}</p>
  </aside>` : ''}<article class="project${featured ? ' project-featured' : ''}"${showcase ? ` id="project-${escape(showcase)}"` : ''}>
    <div class="project-narrative"><header class="project-heading">
      <p class="project-meta">${[label, category].filter(Boolean).map(escape).join(' <span aria-hidden="true">·</span> ')}</p>
      <h3><a href="${escape(demo)}">${escape(title)}</a></h3>
      ${question ? `<p class="question">${escape(question)}</p>` : ''}</header>
    <div class="project-foot">
    ${contribution ? `<p class="project-summary">${escape(contribution)}</p>` : description ? `<p>${escape(description)}</p>` : ''}
    ${studyType || method || status ? `<dl class="project-details">
      ${studyType ? `<div><dt>Study type</dt><dd>${escape(studyType)}</dd></div>` : ''}
      ${method ? `<div><dt>Method</dt><dd>${escape(method)}</dd></div>` : ''}
      ${status ? `<div><dt>Status</dt><dd>${escape(status)}</dd></div>` : ''}
    </dl>` : ''}
    ${findings ? `<section class="project-findings"><h4>Empirical findings</h4><p>${escape(findings)}</p></section>` : ''}
    <div class="actions"><a class="primary" href="${escape(demo)}">${escape(action ?? 'Try the demo')} <span aria-hidden="true">→</span></a>
    ${film ? `<a class="project-film" href="${escape(film.href)}"><span>${escape(film.label)}</span> <small>${escape(film.duration)}</small></a>` : ''}
    ${paper ? `<a class="project-paper" href="${escape(paper.href)}">${escape(paper.label)}</a>` : ''}
    ${secondaryActions.length ? `<ul class="related-activities">${secondaryActions.map(({label, type, href}) => `<li><a href="${escape(href)}"><span>${escape(label)}</span> <small>${escape(type)}</small></a></li>`).join('')}</ul>` : ''}
    ${github ? `<a href="${escape(github)}">GitHub</a>` : ''}</div>
    ${availability ? `<p class="project-availability">${live ? `<a href="${escape(live.href)}">${escape(live.label)} →</a>　` : ''}${escape(availability)}</p>` : ''}
    </div></div><div class="project-visual">${visual}</div></article>`;
}

function systemsEntry(work) {
  if (!work) return '';
  return `<aside class="systems-work" aria-labelledby="systems-heading"><h3 id="systems-heading">Selected systems work</h3>
    <p><strong>${escape(work.title)}</strong> ${escape(work.detail)} <a href="${escape(work.link.href)}">${escape(work.link.label)}</a></p></aside>`;
}

export function renderHome(profile, template) {
  const homepageUrl = new URL(profile.homepageUrl);
  if (homepageUrl.protocol !== 'https:' || homepageUrl.search || homepageUrl.hash) {
    throw new Error('homepageUrl must be a stable HTTPS address without a query or fragment.');
  }

  const values = {
    NAME: escape(profile.name),
    HOMEPAGE_URL: escape(homepageUrl.href),
    INITIALS: escape(profile.initials),
    BIO: escape(profile.background ? profile.bio + ' ' + profile.background : profile.bio),
    RESEARCH_INTRO: escape(profile.bio),
    BACKGROUND: profile.background ? `<p>${escape(profile.background)}</p>` : '',
    CONTACT: `<div class="contact-links">${[
      ...(profile.email ? [{label:profile.email, href:'mailto:' + profile.email}] : []),
      ...(profile.profileLinks ?? []),
    ].map(({label, href}) => `<a class="contact-link" href="${escape(href)}">${escape(label)}</a>`).join('<span aria-hidden="true">·</span>')}</div>`,
  };

  const navigation = [];
  for (const [id, title, render] of [
    ['projects', 'Projects', projectEntry],
    ['interests', 'Research interests', interestEntry],
    ['manuscripts', 'Manuscripts under review', entry => publicationEntry({...entry, url: undefined})],
    ['experience', 'Experience', timelineEntry],
    ['education', 'Education', timelineEntry],
    ['publications', 'Publications', publicationEntry],
    ['preprints', 'Preprints', publicationEntry],
  ]) {
    const entries = profile[id];
    if (!Array.isArray(entries)) throw new TypeError(`${id} must be a list.`);
    const token = id.toUpperCase();
    values[token] = '';
    const featured = id === 'projects' && profile.featuredProject ? projectEntry(profile.featuredProject) : '';
    if (!featured && entries.length === 0) continue;
    const position = template.indexOf(`{{${token}}}`);
    if (position < 0) throw new Error(`Missing {{${token}}} in the template.`);
    const navLabel = {interests: 'Research', manuscripts: 'Manuscripts'}[id] ?? title;
    navigation.push({ position, link: `<a href="#${id}">${navLabel}</a>` });
    const body = featured + entries.map(render).join('\n');
    const sectionTitle = `<h2 class="section-heading" id="${id}-heading">${title}</h2>`;
    values[token] = `<section class="cv-section" id="${id}" aria-labelledby="${id}-heading">
    ${sectionTitle}
    ${id === 'interests' ? `<ul class="topic-list">${body}</ul>` : `<div class="entry-list">${body}</div>`}
    ${id === 'projects' ? systemsEntry(profile.systemsWork) : ''}
  </section>`;
  }
  values.NAV = navigation.sort((a, b) => a.position - b.position).map(({ link }) => link).join('\n');
  return template.replace(/{{([A-Z_]+)}}/g, (_match, token) => {
    if (!Object.hasOwn(values, token)) throw new Error(`Unknown template field {{${token}}}.`);
    return values[token];
  }).replace(/^[ \t]+$/gm, '');
}
