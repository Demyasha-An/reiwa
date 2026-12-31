import type { Bootstrap, EventResponse } from '../types';
import type { GameEvent, GameResult, Target } from '../core/types';
import { chimneyOpen, nearestChimney, smokingAt, targetsFor } from '../core/targets';
import { t } from './strings';
import { parcel } from './parcel';

const repeat = (count: number, draw: (i: number) => string) =>
  Array.from({ length: count }, (_, i) => draw(i)).join('');

function house({ id, x, y }: Target) {
  const color = ['#754d95', '#37428e', '#a24e79', '#356181', '#5a4297'][id % 5];
  const center = 50 + id * 100;
  const roof = y * 800 + 40;
  const rows = Math.floor((543 - roof) / 47);
  return `<g transform="translate(${center} ${roof})">
    <path d="M-46 43 0 0 46 43V${560 - roof}H-46Z" fill="${color}"/>
    <path d="M26 27 46 43V${560 - roof}H26Z" fill="#180c4744"/>
    <path d="M-50 47 0 0 50 47" fill="none" stroke="#282152" stroke-linejoin="round" stroke-width="18"/>
    <path d="M-50 41 0 -6 50 41" fill="none" stroke="#e9ecff" stroke-linecap="round" stroke-linejoin="round" stroke-width="13"/>
    <circle cy="29" r="9" fill="#ffe5a7" stroke="#372361" stroke-width="4"/>
    ${repeat(rows, i => repeat(2, j => `<g transform="translate(${j * 40 - 32} ${57 + i * 47})">
      <rect width="25" height="31" rx="5" fill="${(i + j + id) % 4 ? 'url(#window)' : '#312559'}" stroke="#251d51" stroke-width="4"/>
      <path d="M12 0V31M0 13H25" stroke="#593455" stroke-width="3"/>
      <path d="M-3 32H28" stroke="#baa7f5" stroke-width="4"/>
    </g>`))}
    <rect x="-15" y="${498 - roof}" width="30" height="58" rx="11" fill="#271c4f"/>
    <circle cx="7" cy="${529 - roof}" r="3" fill="#ffd47c"/>
  </g>
  <g transform="translate(${x * 1000} ${y * 800})">
    <rect x="-15" width="30" height="44" fill="#93466b" stroke="#341f54" stroke-width="4"/>
    <path d="M-13 21H13M-13 32H13M1 21V32" stroke="#562754" stroke-width="3"/>
    <rect x="-22" y="-3" width="44" height="15" rx="4" fill="#d9cdff" stroke="#28174f" stroke-width="4"/>
    <ellipse rx="17" ry="5" fill="#221437"/>
  </g>`;
}

function street(targets: Target[]) {
  return `<div class="moon"></div>
  <svg class="street" viewBox="0 0 1000 800" preserveAspectRatio="none" aria-hidden="true">
    <defs>
      <linearGradient id="window" x2="0" y2="1"><stop stop-color="#ffac5c"/><stop offset="1" stop-color="#fff3ba"/></linearGradient>
      <linearGradient id="snow" x2="0" y2="1"><stop stop-color="#eeeaff"/><stop offset="1" stop-color="#917ece"/></linearGradient>
      <radialGradient id="halo"><stop stop-color="#ffea8b" stop-opacity=".85"/><stop offset="1" stop-color="#ffc16f" stop-opacity="0"/></radialGradient>
    </defs>
    ${repeat(90, i => `<circle cx="${i * 137 % 1000}" cy="${i * i * 11 % 318}" r="${1 + i % 3}" fill="white" opacity=".7"/>`)}
    <path d="M0 320 210 198 319 276 508 188 738 337 911 224 1000 286V570H0Z" fill="#7655b6"/>
    <path d="M146 235 210 198 295 259 220 225 201 237 191 227ZM420 229 508 188 595 244 515 217 490 230 472 217Z" fill="#a88cec"/>
    ${repeat(26, i => `<path d="M${i * 40 - 60} 540l60 -${145 + i * 43 % 98} 60 ${145 + i * 43 % 98}Z" fill="#3c3073"/>`)}
    ${targets.map(house).join('')}
    <path d="M0 536Q120 559 250 542T520 544T805 546T1000 537V800H0Z" fill="url(#snow)"/>
    <path d="M0 602Q200 585 450 605T1000 601V660Q780 681 510 659T0 655Z" fill="#927eca"/>
    ${repeat(2, i => `<g transform="translate(${i ? 838 : 162} 661)">
      <path d="M0 0V-125M-16 0H16" stroke="#2b204e" stroke-width="11" stroke-linecap="round"/>
      <circle cy="-126" r="80" fill="url(#halo)"/>
      <path d="M-20-149H20L14-110H-14Z" fill="#fff5bb" stroke="#362556" stroke-width="6"/>
      <path d="M-27-149 0-177 27-149Z" fill="#362556"/>
    </g>`)}
    <path d="M0 693Q164 637 434 705T1000 678V800H0Z" fill="url(#snow)"/>
    ${repeat(2, i => `<g transform="translate(${i ? 978 : 22} 761)">
      ${repeat(4, j => `<g transform="translate(0 ${-j * 61}) scale(${1 - j * .16})">
        <path d="M0-131 -108 0Q0 22 108 0Z" fill="#342663"/>
        <path d="M0-131 -96-15Q-69-5-17-40L-23-24Q30-46 93-20Z" fill="#e1defe"/>
      </g>`)}
    </g>`)}
    ${repeat(55, i => `<ellipse cx="${i * 173 % 1000}" cy="${565 + i * 37 % 230}" rx="${3 + i % 6}" ry="2" fill="#fff9"/>`)}
  </svg>`;
}

type Send = (event: GameEvent) => Promise<EventResponse>;

/**
 * The 30-second round. Every effect is owned by the returned cleanup:
 * the animation frame, delayed DOM cleanup, animations and the pointer handler.
 * A late response after leaving the screen never draws into a detached yard.
 */
export function play(
  body: HTMLElement,
  data: Bootstrap,
  send: Send,
  done: (game: GameResult) => void,
  failure: (error: unknown, retry: () => void) => void,
  /**
   * Estimated moment the SERVER started this round, on the performance.now()
   * timeline. The caller estimates it as send time + half the roundStart RTT,
   * so the response wait and the time spent rendering this screen are already
   * part of the round and are not handed to the player as free seconds.
   */
  roundStartedAt = performance.now(),
): () => void {
  const rules = data.content.game;
  const round = data.state.game.round;
  if (!round) throw new Error('no_round');
  const { seed, date } = round;
  const targets = targetsFor(seed, 0, rules.duration);
  const radius = rules.catchRadius;
  const landingTime = (time: number) => time + rules.flightMs / 1000;
  const reduced = typeof window.matchMedia === 'function'
    && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  // Небольшой запас на колебания задержки между запросами.
  const cooldown = rules.cooldownMs + 35;
  let gifts = rules.gifts;
  const start = roundStartedAt;
  let last = -Infinity;
  let pending = false;
  let ending = false;
  let stopped = false;
  let frameId: number | undefined;
  let frameIsTimeout = false;
  const timeouts = new Set<number>();
  const animations = new Set<Animation>();

  body.insertAdjacentHTML('beforeend', `<section class="match"><h2>${t.game}</h2>
    <div class="hud">${['Время', 'Подарки', 'Очки', 'Попытка'].map(label => `<div>${label}<b></b></div>`).join('')}</div>
    <div class="yard">${street(targets)}
      ${targets.map(({ x, y }) => `<div class="chimney" style="left:${100 * x}%;top:${100 * y}%">
        <div class="smoke"><i></i><i></i><i></i></div></div>`).join('')}
      <div class="stock">${parcel}</div>
    </div><p role="status">${t.hint}</p></section>`);
  const yard = body.querySelector<HTMLElement>('.yard')!;
  const chimneys = yard.querySelectorAll<HTMLElement>('.chimney');
  const status = body.querySelector<HTMLElement>('p')!;
  const [clock, left, score, attempt] = body.querySelectorAll<HTMLElement>('b');
  attempt!.textContent = `${data.state.game.attempts}/${rules.attemptsPerDay}`;
  const elapsed = () => (performance.now() - start) / 1000;

  const later = (fn: () => void, ms: number) => {
    const id = window.setTimeout(() => {
      timeouts.delete(id);
      if (!stopped) fn();
    }, ms);
    timeouts.add(id);
    return id;
  };

  const animate = (el: Element, frames: Keyframe[], options: KeyframeAnimationOptions) => {
    if (typeof el.animate !== 'function') return null;
    const animation = el.animate(frames, options);
    animations.add(animation);
    const forget = () => { animations.delete(animation); };
    animation.finished.then(forget, forget);
    return animation;
  };

  function update(catches: number) {
    left!.textContent = String(gifts);
    score!.textContent = String(catches);
  }
  update(round.catches);

  function warnHot(id: number) {
    status.textContent = t.hotBlocked;
    const el = chimneys[id];
    if (!el || reduced) return;
    el.classList.remove('hot');
    void el.offsetWidth;
    el.classList.add('hot');
  }

  async function finish() {
    if (ending) return;
    ending = true;
    status.textContent = 'Сохраняем результат…';
    try {
      const { result } = await send({ type: 'roundFinish', date, now: Date.now(), seed });
      if (!result.game) throw new Error('no_game');
      done(result.game);
    } catch (error) {
      const code = (error as { code?: unknown } | null)?.code;
      // Тренировка уже закрыта (или её отключили) — показываем, что
      // попытка не сохранилась, и возвращаемся на главный экран с обновлением,
      // вместо тупикового экрана ошибки.
      if (code === 'event_disabled' || code === 'draw_closed' || code === 'campaign_over' || (error instanceof Error && error.message === 'campaign_over')) {
        status.textContent = 'Тренировка завершена — попытка не сохранена.';
        later(() => failure(error, () => {}), 1600);
        return;
      }
      ending = false;
      failure(error, finish);
    }
  }

  function cancelFrame() {
    if (frameId === undefined) return;
    if (frameIsTimeout) window.clearTimeout(frameId);
    else if (typeof cancelAnimationFrame === 'function') cancelAnimationFrame(frameId);
    frameId = undefined;
  }

  function draw() {
    if (stopped) return;
    const time = elapsed();
    const seconds = `${Math.max(0, Math.ceil(rules.duration - time))} с`;
    if (clock!.textContent !== seconds) clock!.textContent = seconds;
    if (!pending && (!gifts || time >= rules.duration)) {
      yard.onpointerdown = null;
      void finish();
      return;
    }
    yard.classList.toggle('ready', gifts > 0 && !pending && (time - last) * 1000 >= cooldown);
    for (const { id, open } of targetsFor(seed, time, rules.duration)) {
      // open — труба потухла и принимает подарки; иначе из неё идёт дым.
      chimneys[id]!.classList.toggle('open', open);
      chimneys[id]!.classList.toggle('burning', !open);
    }
    if (typeof requestAnimationFrame === 'function') {
      frameIsTimeout = false;
      frameId = requestAnimationFrame(draw);
    } else {
      frameIsTimeout = true;
      frameId = window.setTimeout(draw, 16);
    }
  }

  yard.onpointerdown = async event => {
    const time = elapsed();
    if (stopped || document.hidden || event.button !== 0 || !gifts || pending || (time - last) * 1000 < cooldown
      || landingTime(time) > rules.duration) return;
    const box = yard.getBoundingClientRect();
    const x = (event.clientX - box.left) / box.width;
    const y = (event.clientY - box.top) / box.height;
    if (x < 0 || x > 1 || y < 0 || y > 1) return;
    // Горящая труба: подарок не тратится и запрос не уходит.
    const targetId = nearestChimney(seed, x, y, radius);
    if (targetId !== null && !chimneyOpen(seed, targetId, time, rules.duration)) {
      warnHot(targetId);
      return;
    }
    last = time;
    pending = true;
    const gift = document.createElement('div');
    gift.className = 'flying';
    gift.innerHTML = parcel;
    yard.append(gift);
    // Метка показывает, куда приземлится подарок.
    const aim = document.createElement('div');
    aim.className = 'aim';
    aim.style.left = `${100 * x}%`;
    aim.style.top = `${100 * y}%`;
    yard.append(aim);
    const frames: Keyframe[] = Array.from({ length: 17 }, (_, i) => {
      const f = reduced ? 1 : i / 16;
      return {
        left: `${50 + (100 * x - 50) * f}%`,
        top: `${94 + (100 * y - 94) * f - 76 * f * (1 - f)}%`,
        transform: `translate(-50%,-50%) rotate(${f * 360}deg) scale(${1.35 - f * .6})`,
      };
    });
    const flight = animate(gift, frames, { duration: rules.flightMs, fill: 'forwards' });
    try {
      const [{ result }] = await Promise.all([
        send({ type: 'throw', seed, date, now: Date.now(), time, x, y }),
        flight ? flight.finished.catch(() => {}) : Promise.resolve(),
      ]);
      if (stopped) return;
      const game = result.game;
      if (!game) throw new Error('no_game');
      const { hit, chimneyId, giftsLeft, catches } = game;
      gifts = giftsLeft;
      const nearest = targets.reduce((a, b) => Math.abs(x - a.x) < Math.abs(x - b.x) ? a : b);
      const roof = nearest.y + .075;
      // Труба задымила, пока летел подарок: он сгорает, а не падает на крышу.
      const burned = !hit && landingTime(time) < rules.duration
        && smokingAt(seed, landingTime(time), rules.duration, x, y, radius);
      if (hit && chimneyId !== null) {
        const burst = document.createElement('div');
        burst.className = 'burst';
        burst.innerHTML = `<strong>+1</strong>${repeat(8, i => `<i style="--angle:${45 * i}deg"></i>`)}`;
        chimneys[chimneyId]!.append(burst);
        later(() => burst.remove(), 650);
      } else {
        const landing = burned ? y : y < roof ? roof : Math.min(.97, Math.max(.715, y));
        const fallen = gift.cloneNode(true) as HTMLElement;
        fallen.classList.add('miss');
        if (burned) fallen.classList.add('burned');
        fallen.style.left = `${100 * x}%`;
        fallen.style.top = `${100 * landing}%`;
        yard.append(fallen);
        if (!reduced) {
          animate(fallen, [{ top: `${100 * y}%` }, { top: `${100 * landing}%` }], { duration: 260, easing: 'ease-in' });
        }
        later(() => fallen.remove(), 780);
      }
      status.textContent = hit ? t.hit : burned ? t.missBurned : y < roof ? t.missRoof : t.missSnow;
      update(catches);
    } catch (error) {
      if (stopped) return;
      const code = (error as { code?: unknown } | null)?.code;
      const hot = typeof code === 'string' && code.toUpperCase() === 'CHIMNEY_HOT';
      if (code === 'event_disabled' || code === 'draw_closed' || code === 'campaign_over' || (error instanceof Error && error.message === 'campaign_over')) {
        // Сервер закрыл тренировку посреди раунда: не даём сделать ещё бросок.
        gifts = 0;
        status.textContent = 'Тренировка завершена — попытка не сохранена.';
        return;
      }
      status.textContent = hot ? t.hotBlocked : t.failed;
      // Отказ не тратит подарок: показываем, что он вернулся.
      if (hot && !reduced) {
        const recall = animate(gift, [
          { left: `${100 * x}%`, top: `${100 * y}%`, transform: 'translate(-50%,-50%) scale(.75)' },
          { left: '50%', top: '94%', transform: 'translate(-50%,-50%) scale(1)' },
        ], { duration: 240, easing: 'ease-out' });
        if (recall) await recall.finished.catch(() => {});
      }
    } finally {
      gift.remove();
      aim.remove();
      pending = false;
    }
  };
  draw();

  return () => {
    if (stopped) return;
    stopped = true;
    cancelFrame();
    for (const id of timeouts) window.clearTimeout(id);
    timeouts.clear();
    yard.onpointerdown = null;
    for (const animation of animations) {
      try { animation.cancel(); } catch { /* already finished */ }
    }
    animations.clear();
  };
}
