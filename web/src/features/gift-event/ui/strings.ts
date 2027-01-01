import type { Subscription } from '../types';

export const t = {
  tabs: { hub: 'Главная', rating: 'Рейтинг', gift: 'Призы', profile: 'Профиль' },
  gate: {
    channel: 'Подпишись на канал @d3mvpn в Telegram. Для игры не нужны ни VPN-подписка, ни пробный период.',
    subscription: 'Для игры достаточно подписаться на канал @d3mvpn в Telegram. Проверь подписку на канал и попробуй снова.',
    unavailable: 'Не удалось проверить участие, попробуй позже',
  },
  transfer: 'Администратор переносит дни только на активную платную подписку после подтверждения заявки.',
  game: 'Подари подарок',
  play: 'Играть',
  replay: 'Играть ещё раз',
  hint: 'Попадание — 1 очко. Дым блокирует бросок без потери подарка. Если труба задымит в полёте, подарок сгорит.',
  hit: 'Попадание! +1',
  missRoof: 'Мимо — подарок упал на крышу.',
  missSnow: 'Мимо — подарок упал в снег.',
  missBurned: 'Печь разгорелась — подарок сгорел.',
  hotBlocked: 'Печь горит! Подарок остался у тебя.',
  failed: 'Бросок не засчитан. Попробуй ещё раз.',
  limit: 'Новые попытки завтра',
  retry: 'Повторить',
  error: 'Не удалось загрузить данные',
  share: 'Присоединяйся к турниру «Подари подарок» от d3mvpn!',
};

export function transferNote(info?: Subscription) {
  if (info?.status === 'active' && !info.trial) return t.transfer;
  return 'Заявка сохранится и без VPN-подписки. Чтобы получить дни, купи подписку. После одобрения заявки администратор добавит дни к активной платной подписке.';
}

function plural(n: number, forms: [string, string, string]) {
  const end = n % 10;
  const unit = n % 100 >= 11 && n % 100 <= 14 ? forms[2]
    : end === 1 ? forms[0] : end >= 2 && end <= 4 ? forms[1] : forms[2];
  return `${n} ${unit}`;
}


export function days(n: number) {
  return plural(n, ['день', 'дня', 'дней']);
}

export function scores(n: number) {
  return plural(n, ['очко', 'очка', 'очков']);
}
