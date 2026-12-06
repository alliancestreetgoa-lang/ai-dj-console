// Page navigation, library filtering and session status. Audio stays in app.js.
const links = [...document.querySelectorAll('.nav a[data-nav]')];
const sections = links.map(link => document.getElementById(link.dataset.nav)).filter(Boolean);
function updateNavigation() {
  const offset = document.querySelector('.top').getBoundingClientRect().height + 50;
  let active = sections[0];
  for (const section of sections) if (section.getBoundingClientRect().top <= offset) active = section;
  for (const link of links) {
    const selected = link.dataset.nav === active?.id;
    link.classList.toggle('on', selected);
    if (selected) link.setAttribute('aria-current', 'location');
    else link.removeAttribute('aria-current');
  }
}
let pending = false;
addEventListener('scroll', () => {
  if (pending) return;
  pending = true;
  requestAnimationFrame(() => { updateNavigation(); pending = false; });
}, { passive: true });
addEventListener('resize', updateNavigation);
updateNavigation();

const search = document.querySelector('#style-search');
search.addEventListener('input', () => {
  const query = search.value.trim().toLocaleLowerCase();
  const cards = [...document.querySelectorAll('#cards .card')];
  for (const card of cards) card.hidden = !card.textContent.toLocaleLowerCase().includes(query);
  document.querySelector('#search-empty').hidden = cards.some(card => !card.hidden);
});

function updateStatus() {
  const dj = window.__dj;
  const live = Boolean(dj && (dj.engine.playing || dj.fam.active));
  const badge = document.querySelector('#live-dot');
  badge.classList.toggle('on', live);
  badge.textContent = live ? 'LIVE' : 'STUDIO';
  document.querySelector('#hero-status').textContent = live ? 'Playing live' : 'Standing by';
  for (const card of document.querySelectorAll('#cards .card')) card.setAttribute('aria-pressed', String(card.classList.contains('sel')));
}
updateStatus();
setInterval(updateStatus, 600);
