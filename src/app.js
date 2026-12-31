import { makeStore, addItem } from './store.js';

const store = makeStore(localStorage);
const $ = (id) => document.getElementById(id);
let items = store.get('items', []);

function render() {
  $('empty').hidden = items.length > 0;
  $('items').replaceChildren(...items.map((it) => {
    const li = document.createElement('li');
    const span = document.createElement('span');
    span.textContent = it.text;
    const time = document.createElement('time');
    time.dateTime = new Date(it.at).toISOString();
    time.textContent = new Date(it.at).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
    li.append(span, time);
    return li;
  }));
}

function showNetwork() {
  const off = !navigator.onLine;
  $('net').textContent = off ? 'Offline' : 'Online';
  $('net').classList.toggle('offline', off);
}

$('add').addEventListener('submit', (e) => {
  e.preventDefault();
  items = addItem(items, $('text').value);
  store.set('items', items);
  $('text').value = '';
  render();
});

window.addEventListener('online', showNetwork);
window.addEventListener('offline', showNetwork);
document.addEventListener('gesturestart', (e) => e.preventDefault()); // no pinch-zoom

render();
showNetwork();

// Ask the browser not to evict this app's data under storage pressure.
navigator.storage?.persist?.().catch(() => {});

if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
  // When a new release's worker takes over, reload once so its files are used straight away.
  // Skipped on the very first install, when there was no worker before.
  if (navigator.serviceWorker.controller) {
    navigator.serviceWorker.addEventListener('controllerchange', () => location.reload(), { once: true });
  }
  navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then((reg) => {
    // The home-screen app often resumes instead of relaunching, so check for a release on return.
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') reg.update().catch(() => {});
    });
  }).catch(() => {});
}
