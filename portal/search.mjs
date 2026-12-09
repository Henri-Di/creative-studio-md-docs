const input = document.getElementById('documentation-search');
const status = document.getElementById('search-status');

const entries = [
  ...document.querySelectorAll(
    '#search-results [data-search]'
  )
];

function normalize(value) {
  return value
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLocaleLowerCase()
    .trim();
}

const index = entries.map((element) => ({
  element,
  text: normalize(element.dataset.search ?? '')
}));

function filter() {
  const terms = normalize(input.value)
    .split(/\s+/)
    .filter(Boolean);

  let count = 0;

  for (const entry of index) {
    const matches = terms.every(
      (term) => entry.text.includes(term)
    );

    entry.element.hidden = !matches;

    if (matches) count++;
  }

  status.textContent = count === 0
    ? status.dataset.empty
    : status.dataset.results.replace(
        '{count}',
        String(count)
      );
}

if (input && status) {
  input.addEventListener('input', filter);
  filter();
}
