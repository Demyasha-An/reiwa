import type { Bootstrap, EventResponse } from '../types';
import { isTest, streak } from './rewards';
import { days, scores, transferNote } from './strings';
import { logo } from './logo';

export type Later = (fn: () => void, ms: number) => number;

/**
 * Smallest gap between tap requests. Taps are queued on the server and the
 * cabinet shares a 600 requests/minute limit, so a fast tapping hand must not
 * turn every pointerdown into a request.
 */
export const TAP_MIN_INTERVAL_MS = 115;

export function mountClicker(
  body: HTMLElement,
  data: Bootstrap,
  tap: () => Promise<EventResponse>,
  error: (e: unknown) => void,
  later: Later,
) {
  const { goal, days: reward } = data.content.tapper;
  const test = isTest(data);
  const card = document.createElement('section');
  card.className = 'card clicker';
  card.innerHTML = `<div class="row"><h2>Волшебный шар</h2><b class="reward">${test ? 'Тренировка' : `+${days(reward)}`}</b></div>
    <button type="button" class="sphere" aria-label="Нажать на ёлочный шар"><i class="string" aria-hidden="true"></i>${logo}</button>
    <div class="row count"><span></span><b></b></div><progress max="${goal}" aria-label="Прогресс до цели"></progress>
    <p class="note"></p>
    <div class="streak"><b class="streak-title"></b>
      <ol class="streak-line" aria-label="Ускорение по дням">
        <li><i></i>День 1<em>Старт</em></li><li><i></i>День 2<em>+10%</em></li><li><i></i>День 3+<em>+20%</em></li>
      </ol><p class="streak-note"></p></div>`;
  body.append(card);
  const sphere = card.querySelector<HTMLButtonElement>('button')!;
  const note = card.querySelector<HTMLElement>('.note')!;
  const series = card.querySelector<HTMLElement>('.streak')!;
  const line = card.querySelector<HTMLElement>('.streak-line')!;
  function update() {
    const { count, doneDate } = data.state.tapper;
    const done = doneDate === data.config.today;
    const total = count === goal && !done ? 0 : count;
    sphere.disabled = done || !data.config.campaignActive;
    card.querySelector('.count span')!.textContent = done ? 'Готово' : 'Нажимай на шар';
    card.querySelector('.count b')!.textContent = `${total} / ${goal}`;
    card.querySelector('progress')!.value = total;
    const progress = done ? 'Цель выполнена. Заявка сохранена в профиле.'
      : `${goal} на шкале — заявка на +${days(reward)} раз в сутки по МСК. Незавершённый прогресс сохраняется.`;
    note.textContent = !data.config.campaignActive ? 'Нажатия сейчас недоступны.'
      : test ? 'Тренировка: дни не начисляются, прогресс в турнир не переносится.'
      : `${progress} ${transferNote(data.subscription)}`;
    const now = streak(data.state, data.config.today);
    const reached = Math.min(now.days, 3);
    line.style.setProperty('--fill', String(reached > 1 ? (reached - 1) / 2 : 0));
    // «Прервана» пишем только когда серия действительно была вчера и сгорела;
    // до первого визита серия просто ещё не начата.
    const title = now.days ? `Серия: ${days(now.days)}` : now.started ? 'Серия прервана' : 'Серия пока не начата';
    series.querySelector('.streak-title')!.textContent = title;
    line.querySelectorAll('li').forEach((point, index) => {
      point.classList.toggle('on', index < reached);
      point.classList.toggle('now', now.counted && index === reached - 1);
    });
    series.querySelector('.streak-note')!.textContent = now.boost
      ? `Каждое ${now.boost === 20 ? '5-е' : '10-е'} нажатие считается за два.`
      : 'Пропуск сбросит серию, но не прогресс.';
  }
  update();
  let last = -Infinity;
  sphere.onclick = async () => {
    const now = performance.now();
    if (now - last < TAP_MIN_INTERVAL_MS) return;
    last = now;
    try {
      const { result, state } = await tap();
      if (!card.isConnected) return;
      update();
      const speed = streak(state, data.config.today).boost;
      const doubled = speed && state.tapper.todayTaps % (100 / speed) === 0;
      const float = document.createElement('strong');
      // В тестовом режиме дни не начисляются, поэтому показываем только шаг прогресса.
      float.textContent = result.ratingGained > 0 ? `+${scores(result.ratingGained)}`
        : result.tapperDone && !test ? 'Готово' : doubled ? '+2' : '+1';
      float.style.left = `${35 + Math.random() * 30}%`;
      sphere.append(float);
      later(() => float.remove(), 600);
    } catch (e) {
      if (card.isConnected) error(e);
    }
  };
}
