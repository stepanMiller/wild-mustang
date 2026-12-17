// Only injected by Vite into the production website. Never bundled with the single-file game.
const scope = new URL(import.meta.env.BASE_URL, location.origin);
const status = document.querySelector('#settings .sub');
function report(state, text) {
  if (!status) return;
  status.dataset.offline = state;
  status.textContent = text;
}
const unavailable = () => report('unavailable', 'Для загрузки всех файлов открой игру с интернетом.');

async function prepare() {
  const service = navigator.serviceWorker;
  if (!service || !window.isSecureContext) return;
  report('loading', 'Загружаем игру для поездок без интернета…');
  const workerURL = new URL('sw.js', scope);
  const registration = await service.register(workerURL, {scope:scope.href, updateViaCache:'none'})
    .catch(() => service.getRegistration(scope.href));
  if (!registration || registration.scope !== scope.href) return unavailable();

  const update = () => report('update', 'Обновление готово. Закрой все вкладки игры и открой её снова.');
  function watchInstallation() {
    const worker = registration.installing;
    if (!worker) return;
    worker.addEventListener('statechange', () => {
      if (worker.state === 'installed' && registration.active) update();
      if (worker.state === 'redundant' && !registration.active) unavailable();
    });
  }
  registration.addEventListener('updatefound', watchInstallation);
  watchInstallation();
  if (!registration.active && !registration.installing && !registration.waiting) return unavailable();
  const { active } = await service.ready;
  if (!active || active.scriptURL !== workerURL.href) return unavailable();
  if (registration.waiting && registration.active) return update();
  const channel = new MessageChannel();
  channel.port1.onmessage = ({data}) => {
    channel.port1.close();
    if (registration.waiting && registration.active) return update();
    if (data === true) report('ready', 'Все файлы загружены. Можно играть без интернета.');
    else unavailable();
  };
  active.postMessage('check-pack', [channel.port2]);
}

const start = () => prepare().catch(unavailable);
if (document.readyState === 'complete') start();
else window.addEventListener('load', start, {once:true});
window.addEventListener('online', () => {
  if (status?.dataset.offline === 'unavailable') start();
});
