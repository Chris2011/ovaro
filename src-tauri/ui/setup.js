/** Asks for the address of the Ovaro server and hands it to the app (`connect` in src/lib.rs). */
const GERMAN = {
  title: 'Öffne dein Ovaro',
  intro: 'Ovaro läuft auf einem Server – deinem eigenen oder dem deines Teams. Wo ist er?',
  label: 'Adresse des Servers',
  connect: 'Verbinden',
  error: 'Das ist keine gültige Adresse.',
};
const german = navigator.language.startsWith('de');
if (german) {
  document.documentElement.lang = 'de';
  for (const el of document.querySelectorAll('[data-text]')) {
    el.textContent = GERMAN[el.dataset.text];
  }
}
const error = document.getElementById('error');
document.querySelector('form').addEventListener('submit', async (e) => {
  e.preventDefault();
  error.textContent = '';
  try {
    await window.__TAURI__.core.invoke('connect', { address: document.getElementById('address').value });
  } catch (reason) {
    error.textContent = reason === 'address' ? (german ? GERMAN.error : 'This is not a valid address.') : String(reason);
  }
});
