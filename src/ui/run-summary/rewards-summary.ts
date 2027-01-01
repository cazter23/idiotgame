import { DAY_SHIFT_CAMPAIGN } from '../../sim/campaigns';
import { getLevel } from '../../sim/level';
import {
  CHRONO_SKINS,
  CITATIONS,
  SHRINE_MONUMENTS,
  citationTrophyLabel,
  type ChronoSkinId,
  type CitationId,
  type ClimbStarPayout,
  type GarySkinId,
  type PromotionEvent,
  type ShrineMonumentId,
} from '../../sim/citations';
import { GARY_SKIN_META } from '../../sim/gary-skin-meta';
import type { SpotPowerKind } from '../../sim/powers';
import type { AffordableItemSummary, LockerFocusTarget } from '../campaign-cta';
import { renderChronoSkinIcon, renderShrineIcon, renderSkinTileIcon } from '../wardrobe-icons';
import { icon } from '../art';
import { HR_RANKS, caseNumberForLevel } from '../../sim/progression';
import { escapeHtml, PROMO_POWER_LABELS } from './helpers';

let posterRenderSeq = 0;

export interface RewardsCompletion {
  isFirstCampaignClear?: boolean;
  newlyAffordable?: readonly AffordableItemSummary[];
}

export interface RewardsSummaryHooks {
  onEquipSkin: (skinId: GarySkinId) => boolean;
  getEquippedChrono?: () => ChronoSkinId;
  onEquipChrono?: (id: ChronoSkinId) => boolean;
  onEquipShrine?: (shrineId: ShrineMonumentId) => boolean;
  onOpenWardrobe: (focus?: LockerFocusTarget) => void;
  onOpenCareer?: (focus?: LockerFocusTarget) => void;
  onTakeAssignment?: (levelId: string) => void;
  onCue?: (cue: 'paper' | 'stamp') => void;
  onLayoutChange?: () => void;
  getEquippedSkin?: () => GarySkinId;
  getEquippedShrine?: () => ShrineMonumentId;
}

export interface MountedRewards {
  promotionBanner: HTMLElement | null;
  assignmentCard: HTMLElement | null;
  earnedStrip: HTMLElement | null;
  affordableStrip: HTMLElement | null;
  stipendStrip: HTMLElement | null;
  unlockStrip: HTMLElement | null;
}

export interface RewardsSummaryContext {
  root: HTMLElement;
  latestUnlocks: readonly CitationId[];
  latestStipend: ClimbStarPayout | null;
  latestPromotions: readonly PromotionEvent[];
  completion: RewardsCompletion;
  hooks: RewardsSummaryHooks;
  mounted: MountedRewards;
  equipButtons: Array<{ skinId: GarySkinId; button: HTMLButtonElement }>;
  chronoEquipButtons: Map<ChronoSkinId, HTMLButtonElement>;
  shrineEquipButtons: Array<{ shrineId: ShrineMonumentId; button: HTMLButtonElement }>;
  selectPage: (page: string, userInitiated?: boolean) => void;
  syncEquippedSkin: (skinId: GarySkinId) => void;
  syncEquippedChrono: (id: ChronoSkinId) => void;
  syncEquippedShrine: (shrineId: ShrineMonumentId) => void;
}

export interface RewardsSummaryResult {
  promotionBanner: HTMLElement | null;
  assignmentCard: HTMLElement | null;
  earnedStrip: HTMLElement | null;
  affordableStrip: HTMLElement | null;
  stipendStrip: HTMLElement | null;
  unlockStrip: HTMLElement | null;
}

export function renderRewardsSummary(ctx: RewardsSummaryContext): RewardsSummaryResult {
  const renderToken = ++posterRenderSeq;
  const { root, latestUnlocks, latestStipend, latestPromotions, completion, hooks } = ctx;
  const { equipButtons, chronoEquipButtons, shrineEquipButtons } = ctx;
  let {
    promotionBanner,
    assignmentCard,
    earnedStrip,
    affordableStrip,
    stipendStrip,
    unlockStrip,
  } = ctx.mounted;
  promotionBanner?.remove();
  promotionBanner = null;
  assignmentCard?.remove();
  assignmentCard = null;
  earnedStrip?.remove();
  earnedStrip = null;
  affordableStrip?.remove();
  affordableStrip = null;
  stipendStrip?.remove();
  stipendStrip = null;
  unlockStrip?.remove();
  unlockStrip = null;
  equipButtons.length = 0;
  shrineEquipButtons.length = 0;
  chronoEquipButtons.clear();

  /** Rewards fill the payroll pane of the folder when it exists (plain roots in tests have none). */
  const rewardsHost = (): HTMLElement => {
    const pane = root.querySelector?.<HTMLElement>('[data-pane="pay"]');
    return pane ?? root;
  };

  const newlyAffordable = completion.newlyAffordable ?? [];
  const trophyCount = latestUnlocks.filter((id) => Boolean(CITATIONS.find((c) => c.id === id)?.trophyReward)).length;
  const summitPane = root.querySelector?.<HTMLElement>('[data-pane="summit"]') ?? null;

  if (summitPane && (latestUnlocks.length > 0 || trophyCount > 0 || newlyAffordable.length > 0)) {
    const strip = document.createElement('div');
    strip.className = 'summary-earned-strip';
    strip.setAttribute('aria-label', 'Run rewards summary');
    const parts: string[] = [];
    if (latestUnlocks.length > 0) {
      parts.push(latestUnlocks.length === 1 ? '1 new citation' : `${latestUnlocks.length} new citations`);
    }
    if (trophyCount > 0) {
      parts.push(trophyCount === 1 ? '1 trophy unlocked' : `${trophyCount} trophies unlocked`);
    }
    if (newlyAffordable.length > 0) {
      parts.push(newlyAffordable.length === 1 ? '1 item now affordable' : `${newlyAffordable.length} items now affordable`);
    }
    const summaryBtn = document.createElement('button');
    summaryBtn.type = 'button';
    summaryBtn.className = 'summary-earned-link';
    summaryBtn.innerHTML = `<span>★ ${escapeHtml(parts.join(' · '))}</span><b>View Rewards ›</b>`;
    summaryBtn.addEventListener('click', () => ctx.selectPage('pay', true));
    strip.appendChild(summaryBtn);

    if (latestUnlocks.length > 0) {
      const pills = document.createElement('div');
      pills.className = 'summary-earned-citations';
      pills.setAttribute('aria-label', 'Earned citations this run');
      const shown = latestUnlocks.slice(0, 3);
      for (const id of shown) {
        const citation = CITATIONS.find((entry) => entry.id === id);
        if (!citation) continue;
        const pill = document.createElement('button');
        pill.type = 'button';
        pill.className = `summary-earned-citation-pill${citation.trophyReward ? ' is-trophy' : ''}`;
        pill.dataset.summaryCitation = id;
        const iconMark = citation.trophyReward ? '🏆' : '★';
        pill.innerHTML =
          `<span class="sec-mark" aria-hidden="true">${iconMark}</span>` +
          `<span class="sec-title">${escapeHtml(citation.title)}</span>` +
          `<b class="sec-stars">+${citation.rewardStars} ★</b>`;
        pill.addEventListener('click', () => {
          if (hooks.onOpenCareer) {
            hooks.onOpenCareer({ tab: 'citations', citationId: id, citationFilter: 'all' });
          } else {
            ctx.selectPage('pay', true);
          }
        });
        pills.appendChild(pill);
      }
      if (latestUnlocks.length > shown.length) {
        const more = document.createElement('button');
        more.type = 'button';
        more.className = 'summary-earned-citation-more';
        more.textContent = `+${latestUnlocks.length - shown.length} more ›`;
        more.addEventListener('click', () => ctx.selectPage('pay', true));
        pills.appendChild(more);
      }
      strip.appendChild(pills);
    }

    summitPane.appendChild(strip);
    earnedStrip = strip;
  }

  if (latestPromotions.length > 0 && typeof root.appendChild === 'function') {
    const first = latestPromotions[0];
    const last = latestPromotions[latestPromotions.length - 1];
    const prevRank = HR_RANKS[Math.max(0, first.rank.rank - 1)] ?? HR_RANKS[0];
    const totalBonus = latestPromotions.reduce((sum, item) => sum + item.bonusStars, 0);

    // Feature newly unlocked campaign mountain directly on the main Results page.
    const unlockedLevels = latestPromotions
      .map((p) => p.unlockedLevelId)
      .filter((id): id is string => Boolean(id));
    const unlockedPowers = latestPromotions
      .map((p) => p.unlockedPower)
      .filter((p): p is SpotPowerKind => Boolean(p));
    const dayShiftFinaleId = DAY_SHIFT_CAMPAIGN.levelIds[DAY_SHIFT_CAMPAIGN.levelIds.length - 1];
    const featuredLevelId = unlockedLevels.includes(dayShiftFinaleId)
      ? dayShiftFinaleId
      : unlockedLevels[unlockedLevels.length - 1];
    const featuredLevel = featuredLevelId ? getLevel(featuredLevelId) : undefined;
    if (featuredLevel && (summitPane ?? root)) {
      const isFirst = Boolean(completion.isFirstCampaignClear);
      const card = document.createElement('section');
      card.className = `summary-assignment-card${isFirst ? ' is-secondary-cta' : ''}`;
      card.dataset.assignmentLevel = featuredLevel.id;
      card.setAttribute('aria-label', `New assignment available: ${featuredLevel.name}`);
      const caseCode = caseNumberForLevel(featuredLevel.id) ?? 'NEW CASE';
      const poster = document.createElement('div');
      poster.className = 'summary-assignment-poster';
      poster.setAttribute('aria-hidden', 'true');
      const posterEntry = {
        id: `summary-${featuredLevel.id}`,
        name: featuredLevel.name,
        posterTheme: featuredLevel.posterTheme,
        altitudeM: featuredLevel.altitudeM,
      };
      void import('../level-posters')
        .then(({ renderLevelPoster }) => {
          if (renderToken !== posterRenderSeq || poster.isConnected === false) return;
          poster.innerHTML = renderLevelPoster(posterEntry, { mode: 'casual', skinId: 'classic', variant: 0 });
        })
        .catch(() => {});

      const body = document.createElement('div');
      body.className = 'summary-assignment-body';
      const eyebrow = document.createElement('div');
      eyebrow.className = 'summary-assignment-eyebrow';
      eyebrow.textContent = featuredLevel.id === dayShiftFinaleId ? 'FINALE AUTHORISED' : 'NEW ASSIGNMENT AVAILABLE';
      const name = document.createElement('div');
      name.className = 'summary-assignment-name';
      name.textContent = featuredLevel.name.toUpperCase();
      const code = document.createElement('div');
      code.className = 'summary-assignment-code';
      code.textContent = caseCode.toUpperCase();
      body.append(eyebrow, name, code);

      if (unlockedPowers.length > 0) {
        const powerRow = document.createElement('div');
        powerRow.className = 'summary-assignment-powers';
        for (const p of [...new Set(unlockedPowers)]) {
          const pill = document.createElement('span');
          pill.className = 'summary-assignment-power';
          pill.innerHTML = `${icon(p)}<span>+ ${escapeHtml(PROMO_POWER_LABELS[p])}</span>`;
          powerRow.appendChild(pill);
        }
        body.appendChild(powerRow);
      }

      if (hooks.onTakeAssignment) {
        const take = document.createElement('button');
        take.type = 'button';
        take.className = `summary-assignment-cta${isFirst ? ' is-secondary' : ''}`;
        take.textContent = isFirst ? `Start ${featuredLevel.name} →` : 'TAKE ASSIGNMENT →';
        take.addEventListener('click', () => hooks.onTakeAssignment?.(featuredLevel.id));
        body.appendChild(take);
      }

      card.append(poster, body);
      rewardsHost().appendChild(card);
      assignmentCard = card;
    }

    const banner = document.createElement('section');
    banner.className = 'summary-promotion';
    banner.dataset.promotionRank = String(last.rank.rank);
    banner.setAttribute('aria-label', 'HR Promotion Approved');
    promotionBanner = banner;

    const head = document.createElement('div');
    head.className = 'summary-promotion-head';
    const stamp = document.createElement('span');
    stamp.className = 'summary-promotion-stamp';
    stamp.textContent = 'HR PROMOTION APPROVED';
    const bonus = document.createElement('b');
    bonus.className = 'summary-promotion-bonus';
    bonus.textContent = `+${totalBonus} ★`;
    head.append(stamp, bonus);

    const title = document.createElement('div');
    title.className = 'summary-promotion-title';
    title.textContent = `R${prevRank.rank} → R${last.rank.rank}: ${last.rank.title}`;

    const payLine = document.createElement('div');
    payLine.className = 'summary-promotion-rate';
    const rankIrony =
      last.rank.id === 'temporal-auditor'
        ? ' · Promoted into the department investigating you'
        : last.rank.id === 'field-director'
          ? ' · Formal investigation remains open concurrently'
          : '';
    payLine.textContent =
      `Stipend ${prevRank.payGradeMultiplier.toFixed(2)}× → ${last.rank.payGradeMultiplier.toFixed(2)}×` +
      (latestPromotions.length > 1
        ? ` · ${latestPromotions.length} ranks promoted`
        : rankIrony);

    banner.append(head, title, payLine);

    const unlockChips: string[] = [];
    for (const promo of latestPromotions) {
      if (promo.unlockedLevelId) {
        const code = caseNumberForLevel(promo.unlockedLevelId);
        const name = getLevel(promo.unlockedLevelId)?.name ?? promo.unlockedLevelId;
        unlockChips.push(code ? `${code} Opened: ${name}` : `Case Opened: ${name}`);
      }
      if (promo.unlockedPower) {
        unlockChips.push(`Equipment Issued: ${PROMO_POWER_LABELS[promo.unlockedPower]}`);
      }
      if (promo.unlockedSprintLevelId) {
        const name = getLevel(promo.unlockedSprintLevelId)?.name ?? promo.unlockedSprintLevelId;
        unlockChips.push(`Sunset Sprint Unlocked: ${name}`);
      }
    }
    if (unlockChips.length > 0) {
      const chips = document.createElement('div');
      chips.className = 'summary-promotion-chips';
      for (const text of unlockChips) {
        const chip = document.createElement('span');
        chip.className = 'summary-promotion-chip';
        chip.textContent = text;
        chips.appendChild(chip);
      }
      banner.appendChild(chips);
    }

    const host = rewardsHost();
    if (typeof host.prepend === 'function') host.prepend(banner);
    else host.appendChild(banner);
  }

  if (latestStipend && latestStipend.total > 0) {
    const stipend = document.createElement('section');
    stipend.className = 'summary-stipend';
    stipend.setAttribute('aria-label', 'Heaven HR Stipend');
    stipendStrip = stipend;

    const head = document.createElement('div');
    head.className = 'summary-stipend-head';
    const label = document.createElement('span');
    label.className = 'summary-stipend-label';
    label.textContent = 'HR Stipend';
    const total = document.createElement('b');
    total.className = 'summary-stipend-total';
    total.textContent = `+${latestStipend.total} ★ Earned`;
    head.append(label, total);

    const chips = document.createElement('div');
    chips.className = 'summary-stipend-chips';
    latestStipend.items.forEach((item) => {
      const chip = document.createElement('span');
      chip.className = 'summary-stipend-chip';
      const amount = document.createElement('b');
      amount.textContent = `+${item.stars}`;
      chip.append(`${item.label} `, amount);
      chips.appendChild(chip);
    });
    stipend.append(head, chips);

    if (!latestUnlocks.length) {
      const footer = document.createElement('div');
      footer.className = 'summary-stipend-footer';
      const openLocker = document.createElement('button');
      openLocker.type = 'button';
      openLocker.className = 'summary-wardrobe-btn summary-locker-link';
      openLocker.textContent = 'Open Locker';
      openLocker.addEventListener('click', () => hooks.onOpenWardrobe());
      footer.appendChild(openLocker);
      stipend.appendChild(footer);
    }

    rewardsHost().appendChild(stipend);
  }

  const renderAffordable = () => {
    if (newlyAffordable.length <= 0 || typeof root.appendChild !== 'function') return;
    const box = document.createElement('section');
    box.className = 'summary-affordable-strip';
    box.setAttribute('aria-label', 'Newly affordable Locker items');
    const head = document.createElement('div');
    head.className = 'summary-affordable-head';
    const title = document.createElement('b');
    title.textContent = newlyAffordable.length === 1
      ? 'Now affordable in Locker'
      : `${newlyAffordable.length} items now affordable in Locker`;
    head.appendChild(title);
    const list = document.createElement('div');
    list.className = 'summary-affordable-list';
    for (const item of newlyAffordable.slice(0, 3)) {
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = 'summary-affordable-chip';
      chip.textContent = `${item.label} · ★ ${item.price}`;
      chip.addEventListener('click', () => hooks.onOpenWardrobe(item.focus));
      list.appendChild(chip);
    }
    box.append(head, list);
    rewardsHost().appendChild(box);
    affordableStrip = box;
  };

  if (!latestUnlocks.length) {
    renderAffordable();
    return { promotionBanner, assignmentCard, earnedStrip, affordableStrip, stipendStrip, unlockStrip };
  }
  const strip = document.createElement('section');
  strip.className = 'summary-unlocks';
  strip.setAttribute('aria-label', 'New Heaven HR Citations');
  unlockStrip = strip;
  const heading = document.createElement('b');
  heading.className = 'summary-unlocks-title';
  heading.textContent = latestUnlocks.length === 1 ? 'New Heaven HR Citation!' : 'New Heaven HR Citations!';
  strip.appendChild(heading);

  const equippedSkinNow = hooks.getEquippedSkin?.();
  const equippedShrineNow = hooks.getEquippedShrine?.();
  const cards: HTMLElement[] = [];
  for (const id of latestUnlocks) {
    const citation = CITATIONS.find((entry) => entry.id === id);
    if (!citation) continue;
    const trophyName = citationTrophyLabel(citation);
    const card = document.createElement('div');
    card.className = 'summary-unlock-card';
    card.dataset.citationId = id;
    const trophy = citation.trophyReward;
    const badge = document.createElement('span');
    badge.className = 'award-art';
    badge.setAttribute('aria-hidden', 'true');
    if (trophy?.kind === 'skin') {
      const skin = GARY_SKIN_META[trophy.id];
      badge.innerHTML = renderSkinTileIcon(skin.hatIcon, skin.swatch);
    } else if (trophy?.kind === 'chrono') {
      const skin = CHRONO_SKINS.find(item => item.id === trophy.id);
      if (skin) badge.innerHTML = renderChronoSkinIcon(skin.id, skin.swatch);
    } else if (trophy?.kind === 'shrine') {
      const skin = SHRINE_MONUMENTS.find(item => item.id === trophy.id);
      if (skin) badge.innerHTML = renderShrineIcon(skin.id, skin.swatch);
    } else {
      badge.textContent = '★';
    }
    card.appendChild(badge);

    const copy = document.createElement('span');
    copy.className = 'summary-unlock-copy';
    const title = document.createElement('b');
    title.textContent = `${citation.title} · +${citation.rewardStars} ★`;
    const unlocked = document.createElement('small');
    unlocked.textContent = trophyName ? `Unlocked Trophy: ${trophyName}` : citation.description;
    copy.append(title, unlocked);
    card.appendChild(copy);

    if (citation.trophyReward?.kind === 'chrono' && hooks.onEquipChrono) {
      const id = citation.trophyReward.id;
      const equip = document.createElement('button');
      equip.type = 'button';
      equip.className = 'settings-mini-btn summary-equip-btn';
      equip.dataset.equipChronoSkin = id;
      equip.setAttribute('aria-label', `Equip ${trophyName ?? id}`);
      equip.addEventListener('click', () => {
        if (hooks.onEquipChrono?.(id)) ctx.syncEquippedChrono(id);
      });
      chronoEquipButtons.set(id, equip);
      ctx.syncEquippedChrono(hooks.getEquippedChrono?.() ?? 'classic');
      card.appendChild(equip);
    } else if (citation.trophyReward?.kind === 'skin') {
      const skinId = citation.trophyReward.id;
      const equip = document.createElement('button');
      equip.type = 'button';
      equip.className = 'settings-mini-btn summary-equip-btn';
      equip.dataset.equipSkin = skinId;
      const alreadyEquipped = equippedSkinNow === skinId;
      equip.textContent = alreadyEquipped ? 'Equipped ✓' : 'Equip';
      equip.disabled = alreadyEquipped;
      equip.setAttribute('aria-label', `Equip ${trophyName ?? skinId}`);
      equip.addEventListener('click', () => {
        if (hooks.onEquipSkin(skinId)) {
          ctx.syncEquippedSkin(skinId);
        }
      });
      equipButtons.push({ skinId, button: equip });
      card.appendChild(equip);
    } else if (citation.trophyReward?.kind === 'shrine' && hooks.onEquipShrine) {
      const shrineId = citation.trophyReward.id;
      const equip = document.createElement('button');
      equip.type = 'button';
      equip.className = 'settings-mini-btn summary-equip-btn';
      equip.dataset.equipShrine = shrineId;
      const alreadyEquipped = equippedShrineNow === shrineId;
      equip.textContent = alreadyEquipped ? 'Equipped ✓' : 'Equip';
      equip.disabled = alreadyEquipped;
      equip.setAttribute('aria-label', `Equip ${trophyName ?? shrineId}`);
      equip.addEventListener('click', () => {
        if (hooks.onEquipShrine?.(shrineId)) {
          ctx.syncEquippedShrine(shrineId);
        }
      });
      shrineEquipButtons.push({ shrineId, button: equip });
      card.appendChild(equip);
    }

    cards.push(card);
    if (hooks.onOpenCareer || trophy) {
      const links = document.createElement('div');
      links.className = 'summary-unlock-links';
      if (hooks.onOpenCareer) {
        const inspect = document.createElement('button');
        inspect.type = 'button';
        inspect.className = 'summary-inline-link';
        inspect.dataset.inspectCitation = id;
        inspect.textContent = 'Citation ›';
        inspect.addEventListener('click', () =>
          hooks.onOpenCareer?.({ tab: 'citations', citationId: id, citationFilter: 'all' }));
        links.appendChild(inspect);
      }
      if (trophy) {
        const focus: LockerFocusTarget = trophy.kind === 'skin'
          ? { tab: 'gary', skinId: trophy.id, filter: 'owned' }
          : trophy.kind === 'chrono'
            ? { tab: 'powers', powerSubtab: 'chrono', chronoSkinId: trophy.id, filter: 'owned' }
            : { tab: 'shrines', shrineId: trophy.id, filter: 'owned' };
        const viewBtn = document.createElement('button');
        viewBtn.type = 'button';
        viewBtn.className = 'summary-inline-link';
        viewBtn.dataset.viewLockerItem = trophy.id;
        viewBtn.textContent = 'Locker ›';
        viewBtn.addEventListener('click', () => hooks.onOpenWardrobe(focus));
        links.appendChild(viewBtn);
      }
      copy.appendChild(links);
    }
    strip.appendChild(card);
  }

  // Large hauls should never push the next-climb controls out of reach.
  const perPage = 2;
  if (cards.length > perPage) {
    const pager = document.createElement('div');
    pager.className = 'citation-pager';
    const count = Math.ceil(cards.length / perPage);
    let page = 0;
    const label = document.createElement('span');
    label.setAttribute('aria-live', 'polite');
    const turn = (step: number, userInitiated = false) => {
      page = (page + step + count) % count;
      label.textContent = `${page + 1} / ${count}`;
      cards.forEach((card, index) => { card.hidden = Math.floor(index / perPage) !== page; });
      if (userInitiated) hooks.onCue?.('paper');
      hooks.onLayoutChange?.();
    };
    for (const step of [-1, 1]) {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = step < 0 ? 'Previous' : 'Next';
      button.addEventListener('click', () => turn(step, true));
      pager.appendChild(button);
      if (step < 0) pager.appendChild(label);
    }
    turn(0);
    strip.appendChild(pager);
  }

  const locker = document.createElement('button');
  locker.type = 'button';
  locker.className = 'pause-action summary-wardrobe-btn';
  locker.textContent = 'Open Locker';
  locker.addEventListener('click', () => hooks.onOpenWardrobe());
  strip.appendChild(locker);
  rewardsHost().appendChild(strip);
  renderAffordable();
  return { promotionBanner, assignmentCard, earnedStrip, affordableStrip, stipendStrip, unlockStrip };
}
