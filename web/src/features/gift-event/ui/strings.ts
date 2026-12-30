export const t = {
  tabs: { hub: 'Главная', rating: 'Рейтинг', gift: 'Призы', profile: 'Профиль' },
  gate: {
    channel: 'Подпишись на канал, чтобы участвовать',
    subscription: 'Нужна активная подписка d3mvpn. Пробная не подходит.',
    unavailable: 'Не удалось проверить участие, попробуй позже',
  },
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
  share: 'Присоединяйся к новогодней тренировке «Подари подарок» от d3mvpn!',
};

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
