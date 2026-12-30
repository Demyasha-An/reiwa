import type { GameAdapter, Subscription } from '../types';

function describe(info: Subscription) {
  switch (info.status) {
    case 'disabled': return 'Проверка подписки сейчас недоступна.';
    case 'unavailable': return 'Не удалось проверить подписку.';
    case 'missing': return 'Подписка для этого аккаунта не найдена.';
    case 'inactive': return 'Подписка неактивна';
    case 'active': {
      if (info.trial) return 'Пробный период';
      if (!info.expiresAt) return 'Подписка активна';
      const date = new Date(info.expiresAt).toLocaleDateString('ru-RU', {
        day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Europe/Moscow',
      });
      return `Подписка активна до ${date}`;
    }
  }
}

export function mountSubscription(body: HTMLElement, cabinetUrl: string, adapter: GameAdapter) {
  const card = document.createElement('section');
  card.className = 'card subscription';
  const title = document.createElement('h2');
  title.textContent = 'Подписка d3mvpn';
  const status = document.createElement('p');
  status.setAttribute('role', 'status');
  status.textContent = 'Проверяем подписку…';
  card.append(title, status);
  if (cabinetUrl.startsWith('https://')) {
    const link = document.createElement('button');
    link.type = 'button';
    link.className = 'secondary wide';
    link.textContent = 'Открыть кабинет ↗';
    link.onclick = () => adapter.openUrl(cabinetUrl);
    card.append(link);
  }
  body.append(card);
  void adapter.subscription().then(info => {
    if (status.isConnected) status.textContent = describe(info);
  }).catch(() => {
    if (status.isConnected) status.textContent = describe({ status: 'unavailable' });
  });
}
