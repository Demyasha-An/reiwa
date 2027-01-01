import type { Bootstrap, GameAdapter } from '../types';
import type { GameEvent } from '../core/types';
import { glyph, winter } from './center-art';
import { mountClicker } from './clicker';
import { giftBox } from './gift-box';
import { play } from './gift-game';
import { parcel } from './parcel';
import { logo } from './logo';
import { isTest, ratingPoints, streak, upcomingBonus } from './rewards';
import { beforeStart, mskDate } from './refresh';
import { days, scores, t } from './strings';
import { mountSubscription } from './subscription';
import { CABINET, CHANNEL, safeInvite } from '../links';

type Tab = keyof typeof t.tabs;
type Failure = {
  code?: string;
  reason?: 'channel' | 'subscription' | 'unavailable';
};

export interface MountGiftEventOptions {
  /** Returns to Reiwa. Called from the back button on every game screen. */
  onBack(): void;
  /** Already localized by the cabinet (RU/EN navigation). */
  backLabel: string;
}

const escape = (text: string) =>
  text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
const escapeAttr = (text: string) => escape(text).replaceAll('"', '&quot;');
const date = (value: string) => new Date(value).toLocaleDateString('ru-RU', {
  day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Europe/Moscow',
});

function button(text: string, handler: () => void, style = 'primary') {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = style;
  btn.textContent = text;
  btn.onclick = handler;
  return btn;
}

function copyField(value: string, label: string, later: (fn: () => void, ms: number) => number) {
  const row = document.createElement('div');
  row.className = 'copy';
  const field = document.createElement('input');
  field.readOnly = true;
  field.value = value;
  field.setAttribute('aria-label', label);
  field.onclick = () => field.select();
  let reset: number | undefined;
  const copy = button(label, async () => {
    try {
      await navigator.clipboard.writeText(value);
      copy.textContent = 'Скопировано';
    } catch {
      field.select();
      copy.textContent = document.execCommand('copy') ? 'Скопировано' : 'Выделено';
    }
    if (reset !== undefined) window.clearTimeout(reset);
    reset = later(() => { copy.textContent = label; }, 1800);
  }, 'secondary');
  row.append(field, copy);
  return row;
}

/**
 * Mounts the complete Russian-language gift event inside the supplied root
 * (which lives in the screen's shadow root) and returns its disposer.
 *
 * Everything asynchronous belongs to this mount: the countdown interval,
 * visibility listener, delegated back-button listener, copy/score timers, the
 * clicker and the running round. Once disposed, late network answers are
 * ignored and no timer, frame, animation or listener survives.
 */
export function mountGiftEvent(
  root: HTMLElement,
  adapter: GameAdapter,
  options: MountGiftEventOptions,
): () => void {
  let data: Bootstrap | undefined;
  let current: Tab = 'hub';
  let day = mskDate();
  let busy = false;
  let closedDrawAt: string | undefined;
  let disposed = false;
  let queue: Promise<unknown> = Promise.resolve();
  let clock: number | undefined;
  let activeCleanup: (() => void) | undefined;
  const timers = new Set<number>();
  const cleanups = new Set<() => void>();

  const later = (fn: () => void, ms: number) => {
    const id = window.setTimeout(() => {
      timers.delete(id);
      if (!disposed) fn();
    }, ms);
    timers.add(id);
    return id;
  };

  const onVisibility = () => {
    if (!document.hidden && !busy && data && day !== mskDate()) void load();
  };
  const onRootClick = (event: Event) => {
    const target = event.target as Element | null;
    if (target && typeof target.closest === 'function' && target.closest('[data-gift-back]')) {
      event.preventDefault();
      dispose();
      options.onBack();
    }
  };
  document.addEventListener('visibilitychange', onVisibility);
  cleanups.add(() => document.removeEventListener('visibilitychange', onVisibility));
  root.addEventListener('click', onRootClick);
  cleanups.add(() => root.removeEventListener('click', onRootClick));

  const back = (className = '') =>
    `<button type="button" class="back${className ? ` ${className}` : ''}" data-gift-back aria-label="${escapeAttr(options.backLabel)}" title="${escapeAttr(options.backLabel)}">${glyph('back')}</button>`;

  /** Stops everything owned by the view that is about to be replaced. */
  function clearScreenEffects() {
    window.clearInterval(clock);
    clock = undefined;
    const cleanup = activeCleanup;
    activeCleanup = undefined;
    cleanup?.();
    for (const id of timers) window.clearTimeout(id);
    timers.clear();
  }

  function setScreen(html: string) {
    clearScreenEffects();
    root.innerHTML = html;
    root.scrollTop = 0;
  }

  const live = () => data?.config.trainingOnly === false;
  const endedTitle = () => live() ? 'Турнир завершён' : data ? 'Тренировка завершена' : 'Игра завершена';
  function closed() {
    if (!data) return false;
    const { drawAt } = data.config;
    return closedDrawAt === drawAt || Date.parse(drawAt) <= Date.now();
  }

  function activeRound() {
    const round = data!.state.game.round;
    return round && round.date === data!.config.today &&
      round.started + data!.content.game.duration * 1000 > Date.now();
  }

  function refreshHome() {
    current = 'hub';
    void load();
  }

  function untilEnd() {
    const left = Date.parse(data!.config.drawAt) - Date.now();
    if (!(left > 0)) return live() ? 'завершён' : 'завершена';
    const seconds = Math.floor(left / 1000);
    const daysLeft = Math.floor(seconds / 86400);
    const time = [Math.floor(seconds / 3600) % 24, Math.floor(seconds / 60) % 60, seconds % 60]
      .map(n => String(n).padStart(2, '0')).join(':');
    return daysLeft ? `${daysLeft} дн. ${time}` : time;
  }

  function failure(error: unknown, retry: () => void) {
    if (disposed) return;
    const e = (error ?? {}) as Failure;
    if (e.code === 'draw_closed' || e.code === 'campaign_over' || e.code === 'round_active') {
      const ended = e.code !== 'round_active';
      if (ended) closedDrawAt = data?.config.drawAt;
      setScreen(`<div class="ny-gate">${back('corner')}<section class="card gate">
        ${logo}<h1>${ended ? endedTitle() : 'Раунд ещё идёт'}</h1>
        <p>${ended ? 'Новые попытки и нажатия больше недоступны.' : 'Дождись окончания текущего раунда и нажми «Обновить».'}</p></section></div>`);
      const panel = root.querySelector<HTMLElement>('section');
      if (!panel) return;
      panel.append(button('Обновить', refreshHome));
      if (ended && data) panel.append(live()
        ? button('Призы и итоги', () => show('gift'), 'plain')
        : button('Посмотреть статистику', () => show('hub'), 'plain'));
      return;
    }
    if (e.code === 'event_disabled') {
      setScreen(`<div class="ny-gate">${back('corner')}<section class="card gate">
        ${logo}<h1>Игра недоступна</h1><p>Новогодняя игра сейчас не проводится. Загляните позже.</p></section></div>`);
      const panel = root.querySelector<HTMLElement>('section');
      if (!panel) return;
      panel.append(button('Обновить', () => void load()));
      return;
    }
    const gate = e.code === 'not_eligible';
    const reason = e.reason === 'channel' || e.reason === 'subscription' ? e.reason : 'unavailable';
    setScreen(`<div class="ny-gate">${back('corner')}<section class="card gate">
      ${logo}<h1>${gate ? 'Участие' : t.error}</h1>${gate ? `<p>${t.gate[reason]}</p>` : ''}</section></div>`);
    const panel = root.querySelector<HTMLElement>('section');
    if (!panel) return;
    if (gate) {
      panel.append(button('Подписаться на канал', () => adapter.openUrl(CHANNEL), reason === 'channel' ? 'primary' : 'secondary'));
      panel.append(button('Открыть кабинет', () => adapter.openUrl(CABINET), reason === 'subscription' ? 'primary' : 'secondary'));
    }
    panel.append(button(gate ? 'Проверить ещё раз' : t.retry, gate ? () => void load() : retry, gate ? 'plain' : 'primary'));
    if (!gate && data) panel.append(button('На главную', refreshHome, 'plain'));
  }

  async function load() {
    if (disposed) return;
    if (busy) return;
    setScreen(`<div class="ny-gate">${back('corner')}<div role="status">Загрузка…</div></div>`);
    busy = true;
    try {
      await queue;
      if (disposed) return;
      const fresh = await adapter.bootstrap();
      if (disposed) return;
      data = { ...fresh };
      day = mskDate();
      show(current);
    } catch (e) {
      if (!disposed) failure(e, () => void load());
    } finally {
      busy = false;
    }
  }

  function displayScore(value: number) {
    if (disposed) return;
    for (const counter of root.querySelectorAll('.balance b, [data-rating]')) counter.textContent = String(value);
  }

  // Ответы на быстрые нажатия не должны перезаписывать более новое состояние.
  function send(event: GameEvent) {
    const pending = queue.then(async () => {
      if (disposed) throw new Error('disposed');
      if (closed()) throw Object.assign(new Error('draw_closed'), { code: 'draw_closed' });
      const response = await adapter.send(event, data?.config).catch((error: unknown) => {
        // A tap may still be in flight when the player opens another tab or
        // starts a round. Invalidate queued writes before the next one runs.
        if (!disposed && (error as Failure | null)?.code === 'draw_closed') {
          closedDrawAt = data?.config.drawAt;
        }
        throw error;
      });
      if (!disposed && data) {
        data.state = response.state;
        displayScore(ratingPoints(data.state));
      }
      return response;
    });
    queue = pending.then(() => undefined, () => undefined);
    return pending;
  }

  function shell(tab: Tab) {
    current = tab;
    const period = live() ? 'турнира' : 'тренировки';
    setScreen(`<div class="layout"><header>${back()}<div class="brand">${logo}d3mvpn</div>
      <div class="countdown" role="timer" aria-live="off" aria-label="Время до конца ${period}"><span>До конца ${period}</span><b></b></div>
      <button type="button" class="balance" aria-label="Очки рейтинга, открыть рейтинг">${glyph('rating')}<b>${ratingPoints(data!.state)}</b></button>
      </header><main></main><nav aria-label="Разделы"></nav></div>`);
    const balance = root.querySelector<HTMLElement>('.balance');
    if (balance) balance.onclick = () => show('rating');
    const timer = root.querySelector<HTMLElement>('.countdown')!;
    if (closed()) {
      timer.outerHTML = `<div class="countdown"><b>${endedTitle()}</b></div>`;
    } else {
      const left = timer.querySelector('b')!;
      const tick = () => { left.textContent = untilEnd(); };
      tick();
      clock = window.setInterval(() => {
        if (!left.isConnected || disposed) return window.clearInterval(clock);
        if (closed()) return show('hub');
        if (!busy && day !== mskDate()) return void load();
        tick();
      }, 1000);
    }
    const nav = root.querySelector<HTMLElement>('nav');
    if (nav) {
      if (closed() && !live()) nav.style.gridTemplateColumns = 'repeat(3, 1fr)';
      for (const key of Object.keys(t.tabs) as Tab[]) {
        if (closed() && !live() && key === 'gift') continue;
        const item = button(t.tabs[key], () => show(key), 'tab');
        item.insertAdjacentHTML('afterbegin', glyph(key));
        if (key === tab) item.setAttribute('aria-current', 'page');
        nav.append(item);
      }
    }
    return root.querySelector<HTMLElement>('main')!;
  }

  function remaining() {
    const game = data!.state.game;
    return data!.content.game.attemptsPerDay - (game.date === data!.config.today ? game.attempts : 0);
  }

  function playAction(panel: HTMLElement, label: string) {
    if (closed()) return;
    if (data!.config.campaignActive && activeRound()) {
      panel.insertAdjacentHTML('beforeend', '<p>Дождись окончания текущего раунда и нажми «Обновить».</p>');
      panel.append(button('Обновить', refreshHome));
      return;
    }
    if (remaining() > 0 && data!.config.campaignActive) {
      const playButton = button(label, () => {
        if (!playButton.isConnected || busy) return;
        playButton.disabled = true;
        void start();
      });
      panel.append(playButton);
    } else {
      const msg = document.createElement('p');
      msg.textContent = data!.config.campaignActive ? t.limit : beforeStart(data!.config)
        ? `Старт ${live() ? 'турнира' : 'тренировки'} — ${date(data!.config.startDate)}` : endedTitle();
      panel.append(msg);
    }
  }

  function home(body: HTMLElement) {
    if (closed()) {
      const { state, content } = data!;
      body.innerHTML = `<section class="card result">${parcel}<h1>${endedTitle()}</h1>
        <p>Очки рейтинга: ${ratingPoints(state)}</p>
        <p>Волшебный шар: ${state.tapper.count} из ${content.tapper.goal}</p></section>`;
      const panel = body.querySelector('section')!;
      if (live()) panel.append(button('Призы и итоги', () => show('gift')));
      panel.append(button('Обновить', refreshHome, 'secondary'));
      return;
    }
    body.className = 'home';
    mountClicker(
      body,
      data!,
      () => send({ type: 'tap', now: Date.now(), date: data!.config.today }),
      e => {
        if ((e as Failure).code !== 'rate_limited' && body.isConnected && !disposed) failure(e, () => void load());
      },
      later,
    );
    const game = document.createElement('section');
    game.className = 'card preview';
    const today = data!.config.today;
    const bonus = upcomingBonus(data!.state, today);
    const test = isTest(data!);
    game.innerHTML = `<div class="panorama">${winter()}<div>${parcel}</div></div>
      <h2>${t.game}</h2><p>${t.hint}</p>
      <div class="stats"><div>Попыток сегодня<b>${remaining()} из ${data!.content.game.attemptsPerDay}</b></div>
      <div>Очки рейтинга<b data-rating>${ratingPoints(data!.state)}</b></div></div>
      <p class="bonus">${test ? 'Тренировка: результаты не участвуют в турнире и не приносят наград.'
        : bonus ? `Бонус дня: +${bonus} за первую завершённую попытку с попаданием`
        : data!.state.game.bonusDate === today ? 'Бонус дня получен' : 'Бонус дня: со 2-го дня серии'}</p>`;
    playAction(game, t.play);
    body.append(game);
  }

  async function start() {
    const boot = data;
    if (disposed || busy || !boot) return;
    if (closed()) return show('hub');
    if (day !== mskDate()) return load();
    busy = true;
    setScreen(`<div class="ny-gate">${back('corner')}<div role="status">Готовим подарки…</div></div>`);
    try {
      // Let earlier hub actions settle before timing the round-start request.
      await queue;
      if (disposed) return;
      // The server starts its round clock when roundStart arrives. Measure from
      // just before sending and treat half the response wait as the outbound
      // leg to approximate the server start without relying on clock sync.
      const sentAt = performance.now();
      await send({ type: 'roundStart', now: Date.now(), date: boot.config.today, seed: 1 });
      const receivedAt = performance.now();
      if (disposed) return;
      if (closed()) {
        busy = false;
        return show('hub');
      }
      const roundStartedAt = sentAt + (receivedAt - sentAt) / 2;
      setScreen(`<main class="arena">${back('arena-back')}</main>`);
      const arena = root.querySelector<HTMLElement>('main.arena');
      if (!arena) throw new Error('no_arena');
      activeCleanup = play(
        arena,
        boot,
        send,
        game => {
          if (disposed) return;
          busy = false;
          if (closed()) return show('hub');
          const body = shell('hub');
          body.innerHTML = `<section class="card result">${parcel}
            <h1>Попытка завершена</h1>
            <h2>Попаданий: ${game.catches}</h2>${game.bonus ? `<p>Бонус за серию: +${game.bonus}</p>` : ''}
            <p>Очки рейтинга: ${ratingPoints(data!.state)}</p>
            <p>Осталось попыток: ${remaining()}</p></section>`;
          const panel = body.querySelector<HTMLElement>('section');
          if (!panel) return;
          playAction(panel, t.replay);
          panel.append(button('Посмотреть рейтинг', () => show('rating'), 'secondary'));
        },
        error => {
          if (disposed) return;
          busy = false;
          failure(error, refreshHome);
        },
        roundStartedAt,
      );
    } catch (e) {
      if (disposed) return;
      busy = false;
      failure(e, () => void load());
    }
  }

  async function rating(body: HTMLElement) {
    await queue;
    if (disposed || !body.isConnected) return;
    const { top, me } = await adapter.leaderboard();
    if (disposed || !body.isConnected) return;
    displayScore(me?.catches ?? ratingPoints(data!.state));
    body.innerHTML = `<h1>Рейтинг</h1><section class="card">
      <div class="row"><h2>Моё место</h2><b>${me ? `№ ${me.place}` : '—'}</b></div>
      <p>${me ? `Очков: ${me.catches}` : closed() ? 'Нет завершённых попыток.' : data!.player.superuser
        ? 'Этот аккаунт не участвует в рейтинге.' : 'Заверши попытку, чтобы попасть в рейтинг.'}</p>
      <p class="rule">${!live() ? 'Тренировочные очки и бонусы серии не переносятся в турнир.' : 'Складываем очки всех завершённых попыток, бонусы серии и очки за друзей.'} При равенстве выше тот, кто набрал сумму раньше.</p></section>
      <section class="card"><h2>Топ-20</h2>${top.length ? `<table><thead><tr><th>Место</th><th>Игрок</th><th>Очки</th></tr></thead>
      <tbody>${top.slice(0, 20).map(p => `<tr class="${me?.place === p.place ? 'mine' : ''}"><td>${p.place}</td>
      <td>${escape(p.name)}</td><td>${p.catches}</td></tr>`).join('')}</tbody></table>` : '<p>Нет результатов.</p>'}</section>`;
    const panel = body.querySelector<HTMLElement>('section');
    if (panel) playAction(panel, remaining() === data!.content.game.attemptsPerDay ? t.play : t.replay);
  }

  async function showPrizes(body: HTMLElement) {
    await queue;
    if (disposed || !body.isConnected) return;
    const { drawn, mine, drawAt, list } = await adapter.prizes();
    if (disposed || !body.isConnected) return;
    if (closed() && !live()) return show('hub');
    // Первые три места — на пьедестале из подарочных коробок, остальные — таблицей.
    const podium = [2, 1, 3].map(place => list.find(p => p.places[0] === place && p.places[1] === place))
      .filter(p => p !== undefined)
      .map(p => `<div class="step place-${p.places[0]}${mine?.place === p.places[0] ? ' mine' : ''}">
        <div class="prize"><b>${p.places[0]} место</b><p>${escape(p.title)}</p></div>
        <div class="gift" aria-hidden="true">${giftBox(p.places[0])}</div></div>`).join('');
    const rest = list.filter(p => p.places[0] > 3 || p.places[1] !== p.places[0]);
    const at = new Date(drawAt).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Moscow' });
    body.innerHTML = `<h1>Призы турнира</h1><section class="card draw">
      <h2>${drawn ? 'Итоги турнира' : closed() ? 'Подводим итоги' : 'Розыгрыш турнира'}</h2>
      <p class="when"><time datetime="${escapeAttr(drawAt)}">${date(drawAt).replace(' г.', '')}</time><span>${at} МСК</span></p>
      <p class="rule">${live() ? 'Призы распределяются по рейтингу после повторной проверки условий участия. Победители увидят здесь промокод.' : 'Призы — только за турнир. Результаты тренировки не учитываются.'}</p></section>
      ${podium ? `<section class="card podium-card"><h2>Главные призы турнира</h2><div class="podium">${podium}</div></section>` : ''}
      <section class="card"><h2>Остальные призы турнира</h2><table><thead><tr><th>Место</th><th>Приз</th></tr></thead>
      <tbody>${rest.map(({ places: [a, b], title }) => `<tr class="${mine && mine.place >= a && mine.place <= b ? 'mine' : ''}">
        <td>${a === b ? a : `${a}–${b}`}</td><td>${escape(title)}</td></tr>`).join('')}</tbody></table></section>`;
    if (!live()) return;
    if (!drawn) {
      if (closed()) body.querySelector('section')!.append(button('Обновить', () => show('gift')));
      return;
    }
    const panel = body.querySelector<HTMLElement>('section');
    if (!panel) return;
    const place = mine?.place ?? (await adapter.leaderboard()).me?.place;
    if (disposed || !body.isConnected) return;
    panel.insertAdjacentHTML('beforeend', `<b>Моё место: ${place ?? '—'}</b>`);
    if (mine) panel.append(copyField(mine.code, 'Скопировать код', later));
    else panel.insertAdjacentHTML('beforeend', '<p>В этот раз без приза.</p>');
  }

  async function profile(body: HTMLElement) {
    await queue;
    if (disposed || !body.isConnected) return;
    const fresh = await adapter.bootstrap();
    if (disposed || !body.isConnected) return;
    const wasLive = live();
    data = { ...fresh };
    if (wasLive !== live()) return show('hub');
    if (closed() && root.querySelector('.countdown[role="timer"]')) return show('hub');
    displayScore(ratingPoints(data.state));
    const { player, config, state, codes, pendingPoints, earnedDays, pendingDays, content } = data;
    const { inviter, invited, minTaps, maxFriends } = content.referral;
    const series = streak(state, config.today);
    body.innerHTML = `<h1>Профиль</h1><section class="card"><h2>${escape(player.name)}</h2>
      ${!live() ? '<p>Тренировка без проверки подписки и выдачи наград.</p>' : `
      <div class="row">Дней к подписке<b>${earnedDays ?? 0}</b></div>
      <div class="row">На подтверждении<b>${pendingDays ?? 0}</b></div>
      <p>Дни добавятся к подписке после подтверждения администратором.</p>`}
      <div class="row">Серия<b>${series.days ? `${days(series.days)}${series.boost ? ` · +${series.boost}%` : ''}` : series.started ? 'прервана' : 'не начата'}</b></div>
      <div class="row">Очки рейтинга<b>${ratingPoints(state)}</b></div></section>
      ${live() && (state.points > 0 || (pendingPoints ?? 0) > 0) ? `<section class="card"><h2>Архив начислений</h2>
      <p>Эти баллы d3mvpn не входят в рейтинг.</p>
      <div class="row">Всего<b>${state.points}</b></div>
      <div class="row">Ожидают переноса в кабинет<b>${pendingPoints ?? 0}</b></div></section>` : ''}`;
    if (!live()) return;
    mountSubscription(body, CABINET, adapter);
    const inviteUrl = safeInvite(config.inviteUrl);
    if (!closed()) {
      const friends = document.createElement('section');
      friends.className = 'card';
      friends.innerHTML = `<div class="row"><h2>Друзья</h2><b>${state.referrals} из ${maxFriends}</b></div>`;
      if (inviteUrl && config.campaignActive && state.referrals < maxFriends) {
        friends.insertAdjacentHTML('beforeend', `<p>В рейтинг: тебе +${scores(inviter)}, другу +${scores(invited)}. Вы оба должны выполнять условия участия, а друг — нажать на шар ${minTaps} раз. Бонусные нажатия не считаются.</p>`);
        friends.append(button('Пригласить друга', () => adapter.share(`${t.share} Если мы оба выполним условия участия, за ${minTaps} обычных нажатий на шар тебе добавят ${scores(invited)} в рейтинг.`, inviteUrl)), copyField(inviteUrl, 'Скопировать ссылку', later));
      } else friends.insertAdjacentHTML('beforeend', '<p>Приглашения пока недоступны.</p>');
      body.append(friends);
    }
    const history = document.createElement('section');
    history.className = 'card';
    history.innerHTML = '<h2>Полученные коды</h2>';
    for (const value of Object.values(codes ?? {})) history.append(copyField(value, 'Скопировать код', later));
    if (!history.querySelector('input')) history.insertAdjacentHTML('beforeend', '<p>Кодов пока нет.</p>');
    body.append(history);
    if (player.superuser && adapter.reset) {
      body.append(button('Сбросить прогресс', async () => {
        if (!confirm('Сбросить весь прогресс?')) return;
        try {
          const freshData = await adapter.reset!();
          if (disposed) return;
          data = freshData;
          show('hub');
        } catch (e) {
          if (!disposed) failure(e, () => void load());
        }
      }, 'secondary'));
    }
  }

  function show(tab: Tab) {
    if (disposed || !data) return;
    if (closed() && !live() && tab === 'gift') tab = 'hub';
    current = tab;
    const body = shell(tab);
    if (tab === 'hub') return home(body);
    body.innerHTML = '<p role="status">Загрузка…</p>';
    void ({ rating, gift: showPrizes, profile })[tab](body).catch(e => {
      if (body.isConnected && !disposed) failure(e, () => show(tab));
    });
  }

  void load();

  function dispose() {
    if (disposed) return;
    disposed = true;
    clearScreenEffects();
    for (const remove of cleanups) remove();
    cleanups.clear();
    for (const id of timers) window.clearTimeout(id);
    timers.clear();
    queue = Promise.resolve();
    data = undefined;
    root.replaceChildren();
  }
  return dispose;
}
