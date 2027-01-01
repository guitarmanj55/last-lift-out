// Settings: switches that work at once, the backup code, and starting again.
const $ = id => document.getElementById(id);
const SWITCHES = [['sound', 'Sound'], ['shake', 'Screen shake'], ['blood', 'Blood'], ['shadows', 'Shadows'], ['swapSticks', 'Swap thumbs']];

/** Puts text on the clipboard. The first way needs a secure address; over home Wi-Fi only the second works. */
async function copy(text) {
  try { await navigator.clipboard.writeText(text); return true; } catch { /* try the older way */ }
  const t = document.createElement('textarea');
  t.value = text; t.readOnly = true; t.style.cssText = 'position:fixed;top:0;left:0;opacity:0;font-size:16px;user-select:text;-webkit-user-select:text';
  document.body.append(t); t.select(); t.setSelectionRange(0, text.length);
  let done = false;
  try { done = document.execCommand('copy'); } catch { /* not allowed */ }
  t.remove();
  return done;
}

export class Settings {
  /** on: { apply(settings), replaced(), close(from) } */
  constructor(save, on) {
    Object.assign(this, { save, on, from: 'menu' });
    $('switches').innerHTML = SWITCHES.map(([key, name]) => `<button type="button" role="switch" data-key="${key}"><span>${name}</span><span class="state"></span></button>`).join('');
    $('switches').onclick = e => { const key = e.target.closest('[data-key]')?.dataset.key; if (key) { save.setSetting(key, !save.data.settings[key]); this.show(); } };
    $('settingsBack').onclick = () => on.close(this.from);
    $('copyCode').onclick = async () => {
      const code = save.exportCode();
      if (await copy(code)) this.note('Copied. Paste it somewhere safe, like Notes');
      else this.ask({ title: 'Your backup code', text: 'Copying was blocked. Select the code and copy it yourself.', code, yes: 'Done', go: () => this.close() });
    };
    $('pasteCode').onclick = () => this.ask({ title: 'Paste your backup code', text: 'It replaces everything on this phone, including a day in progress.', code: '', yes: 'Replace', go: () => this.restore() });
    $('eraseBtn').onclick = () => this.ask({ title: 'Erase everything?', text: 'This deletes your cards, records, settings and any day in progress.', yes: 'Continue', go: () => this.eraseForGood() });
    $('askNo').onclick = () => this.close();
    $('askYes').onclick = () => this.go();
    this.show();
  }

  open(from) { this.from = from; this.note(''); this.close(); }
  note(text) { $('settingsNote').textContent = text; }
  close() { $('ask').hidden = true; $('askCode').blur(); }

  show() {
    const { settings } = this.save.data;
    for (const b of $('switches').children) { const yes = settings[b.dataset.key]; b.setAttribute('aria-checked', yes); b.lastElementChild.textContent = yes ? 'On' : 'Off'; }
    this.on.apply(settings);
  }

  /** code: undefined for no box, or the text to start it with. danger: this answer can't be undone, so it sits far from where the last tap was. */
  ask({ title, text, code, yes, go, danger = false }) {
    $('askTitle').textContent = title; $('askText').textContent = text; $('askError').textContent = ''; $('askYes').textContent = yes;
    $('askYes').className = danger ? 'go danger' : 'go';
    $('askCode').hidden = code === undefined; $('askCode').value = code ?? ''; $('askCode').readOnly = Boolean(code);
    this.go = go; $('ask').hidden = false;
  }

  restore() {
    if (!this.save.importCode($('askCode').value)) { $('askError').textContent = !$('askCode').value.trim() ? 'Paste the code first.' : this.save.status === 'blocked' ? "Saving isn't working on this phone, so nothing was replaced." : "That code isn't complete. Copy all of it and try again."; return; }
    this.close(); this.show(); this.on.replaced();
  }

  eraseForGood() {
    const { dayNo, gold } = this.save.data, levels = Object.values(gold).reduce((a, b) => a + b, 0);
    this.ask({
      title: "This can't be undone", text: `You are on day ${dayNo} with ${levels} gold ${levels === 1 ? 'level' : 'levels'}. Only a backup code could bring them back.`, yes: 'Erase for good', danger: true,
      go: () => { if (!this.save.eraseAll()) { $('askError').textContent = "This phone wouldn't let the game erase its save."; return; } this.close(); this.show(); this.on.replaced(); },
    });
  }
}
