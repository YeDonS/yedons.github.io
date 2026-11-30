import { writeFile } from 'node:fs/promises';
import { PDFDocument, PDFString, StandardFonts, rgb } from 'pdf-lib';

// Use only the public profile. Editing an entry on the homepage also updates
// the downloadable CV the next time the site is built.
export async function buildPublicCV(profile, destination) {
  const doc = await PDFDocument.create({ updateMetadata: false });
  doc.setTitle(`${profile.name} — Curriculum vitae`);
  doc.setAuthor(profile.name);
  doc.setLanguage('en-US');
  const [serif, sans, bold] = await Promise.all([
    StandardFonts.TimesRoman, StandardFonts.Helvetica, StandardFonts.HelveticaBold,
  ].map(font => doc.embedFont(font)));
  const ink = rgb(0.10, 0.15, 0.16);
  const muted = rgb(0.27, 0.32, 0.34);
  const teal = rgb(0.08, 0.32, 0.32);
  const rule = rgb(0.80, 0.84, 0.83);
  const margin = 53;
  const width = 612 - 2 * margin;
  const top = 739;
  let page = doc.addPage([612, 792]);
  let y = top;

  function ensureSpace(height) {
    if (y - height >= 44) return;
    page = doc.addPage([612, 792]);
    y = top;
  }

  function link(x, baseline, w, size, url) {
    const annotation = doc.context.obj({
      Type: 'Annot', Subtype: 'Link', Rect: [x, baseline - 3, x + w, baseline + size],
      Border: [0, 0, 0], A: { S: 'URI', URI: PDFString.of(url) },
    });
    page.node.addAnnot(doc.context.register(annotation));
  }

  function lines(content, font, size) {
    const result = [];
    let row = '';
    for (const word of content.trim().split(/\s+/)) {
      const joined = row ? row + ' ' + word : word;
      if (row && font.widthOfTextAtSize(joined, size) > width) {
        result.push(row);
        row = word;
      } else {
        row = joined;
      }
    }
    if (row) result.push(row);
    return result;
  }

  function text(content, font = sans, size = 10.5, color = ink, url) {
    if (!content) return;
    for (const row of lines(content, font, size)) {
      ensureSpace(size + 4);
      page.drawText(row, { x: margin, y, size, font, color });
      if (url) link(margin, y, font.widthOfTextAtSize(row, size), size, url);
      y -= size + 4;
    }
  }

  function section(title) {
    y -= 12;
    ensureSpace(72);
    page.drawText(title, { x: margin, y, size: 17, font: serif, color: ink });
    page.drawLine({
      start: { x: margin, y: y - 6 }, end: { x: margin + width, y: y - 6 },
      thickness: 0.6, color: rule,
    });
    y -= 24;
  }

  function appointments(title, entries) {
    if (!entries?.length) return;
    section(title);
    for (const entry of entries) {
      ensureSpace(46);
      text(entry.organization, bold);
      text([entry.role, entry.dates].filter(Boolean).join('  ·  '));
      text(entry.detail, sans, 10, muted);
      y -= 7;
    }
  }

  page.drawText('Curriculum vitae', {
    x: margin + width - sans.widthOfTextAtSize('Curriculum vitae', 10),
    y: y + 1, font: sans, size: 10, color: muted,
  });
  text(profile.name, serif, 34);
  const homepage = new URL(profile.homepageUrl);
  const contacts = [
    { label: profile.email, href: 'mailto:' + profile.email },
    { label: homepage.host, href: homepage.href },
    ...(profile.profileLinks ?? []).filter(item => /^https?:\/\//.test(item.href)),
  ];
  let x = margin;
  for (const { label, href } of contacts) {
    const size = 10;
    const w = sans.widthOfTextAtSize(label, size);
    if (x + w > margin + width) { x = margin; y -= 16; }
    page.drawText(label, { x, y, size, font: sans, color: teal });
    link(x, y, w, size, href);
    x += w + 16;
  }
  y -= 25;

  text(profile.bio, serif, 13);
  y -= 3;
  if (profile.interests?.length) {
    text(profile.interests.map(interest => interest.title).join('  ·  '));
  }
  appointments('Education', profile.education);
  appointments('Research experience', profile.experience);

  for (const [heading, entries] of [
    ['Manuscripts under review', profile.manuscripts],
    ['Publications', profile.publications], ['Preprints', profile.preprints],
  ]) {
    if (!entries?.length) continue;
    section(heading);
    for (const item of entries) {
      ensureSpace(46);
      text(item.title, bold);
      text(item.authors, sans, 10);
      text(item.venue, sans, 10, muted);
      y -= 8;
    }
  }

  if (profile.projects?.length) {
    section('Interactive research projects');
    for (const project of profile.projects) {
      ensureSpace(48);
      text(project.title, bold, 11, teal, new URL(project.demo, homepage).href);
      text(project.question);
      text([project.category, project.method].filter(Boolean).join('  ·  '), sans, 10, muted);
      y -= 7;
    }
  }
  await writeFile(destination, await doc.save());
}
