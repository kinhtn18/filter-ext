import { mountFilterPanel } from './ui/panel';

function init(): void {
  void mountFilterPanel(document);
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', init, { once: true });
} else {
  init();
}
