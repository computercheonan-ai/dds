const menu = document.querySelector('#site-menu');
const menuToggle = document.querySelector('.menu-toggle');

let closingTransition;

function isMenuOpen() {
  return menuToggle.getAttribute('aria-expanded') === 'true';
}

function setMenuOpen(open) {
  closingTransition = undefined;
  if (open && menu.hidden) {
    menu.hidden = false;
    // Establish the collapsed frame before changing the expanded state.
    menu.getBoundingClientRect();
  }
  menuToggle.setAttribute('aria-expanded', String(open));
  menuToggle.setAttribute('aria-label', open ? '메뉴 닫기' : '메뉴 열기');
  menu.inert = !open;
  if (open) return;

  const animation = menu.getAnimations().find((item) => item.transitionProperty === 'clip-path');
  closingTransition = animation;
  if (!animation) {
    menu.hidden = true;
    return;
  }

  const hideClosedMenu = () => {
    if (closingTransition === animation && !isMenuOpen()) menu.hidden = true;
  };
  animation.finished.then(hideClosedMenu, hideClosedMenu);
}

menuToggle.addEventListener('click', () => setMenuOpen(!isMenuOpen()));

menu.addEventListener('click', (event) => {
  const link = event.target.closest('a');
  if (!link) return;

  setMenuOpen(false);
  document.querySelector(link.hash).focus({ preventScroll: true });
});

document.querySelectorAll('main section, footer').forEach((section) => {
  section.tabIndex = -1;
});

document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && isMenuOpen()) {
    setMenuOpen(false);
    menuToggle.focus();
  }
});

const gallery = document.querySelector('#gallery');
const gallerySources = document.querySelector('#gallery-sources');
const cardTemplate = document.querySelector('#gallery-card');
const cards = document.createDocumentFragment();
const sources = document.createDocumentFragment();

for (const item of window.ITEMS) {
  const card = cardTemplate.content.cloneNode(true);
  const url = new URL('https://www.museum.go.kr/MUSEUM/contents/M0502000000.do');
  url.search = new URLSearchParams({
    schM: 'view',
    searchId: 'search',
    relicId: String(item.relicId),
  }).toString();

  card.querySelector('a').href = url.href;
  const image = card.querySelector('.asset-image');
  image.alt = item.name + ', ' + item.era;
  image.src = item.img;
  card.querySelector('.asset-path').textContent = item.img;
  card.querySelector('.card-number').textContent = item.n;
  card.querySelector('.card-name').textContent = item.name;
  card.querySelector('.card-meta').textContent = item.era + ' · ' + item.cat;
  cards.append(card);

  const source = document.createElement('li');
  source.textContent = item.name + ' (' + item.no + ')';
  sources.append(source);
}

gallery.append(cards);
gallerySources.append(sources);

for (const image of document.querySelectorAll('.asset-image')) {
  const frame = image.parentElement;
  const showImage = () => frame.classList.add('is-loaded');
  const showPlaceholder = () => frame.classList.remove('is-loaded');
  image.addEventListener('load', showImage);
  image.addEventListener('error', showPlaceholder);
  if (image.complete && image.naturalWidth > 0) showImage();
}

const header = document.querySelector('.site-header');
const accentSections = document.querySelectorAll('#hero, #puzzle');

function updateHeaderTone() {
  const { top, height } = header.getBoundingClientRect();
  const sampleY = top + height / 2;
  const overAccent = Array.from(accentSections).some((section) => {
    const { top, bottom } = section.getBoundingClientRect();
    return top <= sampleY && bottom > sampleY;
  });
  header.dataset.tone = overAccent ? 'accent' : 'dark';
}

updateHeaderTone();
window.addEventListener('scroll', updateHeaderTone, { passive: true });
window.addEventListener('resize', updateHeaderTone);
window.addEventListener('pageshow', updateHeaderTone);
