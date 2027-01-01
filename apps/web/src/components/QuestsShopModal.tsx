import React, { useState } from 'react';
import { Check, Coins, Flame, Gift, Lock, Palette, Sparkles, X } from 'lucide-react';
import {
  ARENA_SKIN_CATALOG,
  AVATAR_FRAME_CATALOG,
  CARD_BACK_CATALOG,
  STREAK_REWARDS,
  getAvatarFrameRingClass,
  getTodayDateKey,
  type DailyQuestKind,
  type GuestProfile,
} from '../guestProfile';
import type { BoardTheme, Lang } from '../i18n';
import { UnoCardBackSvg } from './UnoCardArtwork';
import { RummyCardBackSvg } from './RummyCardArtwork';

interface QuestsShopModalProps {
  profile: GuestProfile;
  theme: BoardTheme;
  lang: Lang;
  initialTab?: 'quests' | 'shop';
  onClaimDailyLogin: () => void;
  onClaimQuest: (questId: DailyQuestKind) => void;
  onPurchaseOrEquip: (category: 'cardBack' | 'frame' | 'arena', id: string) => {
    ok: boolean;
    reason?: string;
  };
  onClose: () => void;
}

export const QuestsShopModal: React.FC<QuestsShopModalProps> = ({
  profile,
  theme,
  lang,
  initialTab = 'quests',
  onClaimDailyLogin,
  onClaimQuest,
  onPurchaseOrEquip,
  onClose,
}) => {
  const isChalk = theme === 'chalkboard';
  const [tab, setTab] = useState<'quests' | 'shop'>(initialTab);
  const [toast, setToast] = useState<string | null>(null);

  const today = getTodayDateKey();
  const loginClaimedToday = profile.loginStreak.lastClaimDate === today;
  const currentDayIdx = loginClaimedToday
    ? ((Math.max(1, profile.loginStreak.count) - 1) % STREAK_REWARDS.length)
    : (profile.loginStreak.count % STREAK_REWARDS.length);

  const showNotice = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(null), 2000);
  };

  const handleShopClick = (category: 'cardBack' | 'frame' | 'arena', id: string) => {
    const res = onPurchaseOrEquip(category, id);
    if (!res.ok && res.reason === 'INSUFFICIENT_COINS') {
      showNotice(
        lang === 'ar'
          ? 'رصيدك لا يكفي بعد — أكمل مهمة أو العب جولة لجمع العملات! 🪙'
          : 'Not enough coins yet — play a match or claim quests! 🪙',
      );
    } else if (res.ok) {
      showNotice(lang === 'ar' ? 'تم التفعيل بنجاح ✨' : 'Equipped! ✨');
    }
  };

  const cardSurface = isChalk
    ? 'border-white/15 bg-black/25'
    : 'border-slate-200 bg-white';

  return (
    <div
      data-testid="quests-shop-modal"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-3.5"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className={`animate-modal-in w-full max-w-lg max-h-[88dvh] overflow-y-auto rounded-2xl border p-4 sm:p-5 shadow-2xl space-y-4 ${
          isChalk
            ? 'border-amber-200/30 bg-[#1c3129] text-white'
            : 'border-slate-300 bg-[#fcfdfd] text-slate-900'
        }`}
      >
        {/* Header with Live Coin Balance */}
        <div className="flex items-center justify-between gap-2 border-b pb-3 border-current/10">
          <div className="flex items-center gap-2">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-amber-400 to-orange-500 text-white shadow">
              <Gift className="h-5 w-5" />
            </span>
            <div>
              <h2 className="text-base font-extrabold">
                {lang === 'ar' ? 'المهام والمتجر المجاني' : 'Daily Quests & Free Shop'}
              </h2>
              <p className="text-[11px] opacity-70">
                {lang === 'ar'
                  ? 'اكسب عملات من اللعب وافتح أظهر ورق وإطارات مجاناً'
                  : 'Earn coins by playing & unlock card backs & frames for free'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <span
              data-testid="shop-coin-balance"
              className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-black tabular-nums ${
                isChalk
                  ? 'bg-amber-400/20 text-amber-200 border border-amber-300/40'
                  : 'bg-amber-100 text-amber-900 border border-amber-300'
              }`}
            >
              <Coins className="h-3.5 w-3.5 text-amber-500" />
              {profile.coins}
            </span>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close"
              className={`rounded-lg border p-1.5 cursor-pointer ${
                isChalk
                  ? 'border-white/20 bg-white/10 hover:bg-white/20'
                  : 'border-slate-300 bg-white hover:bg-slate-100'
              }`}
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Tab Switcher */}
        <div
          className={`grid grid-cols-2 gap-1.5 rounded-xl p-1 ${
            isChalk ? 'bg-black/30' : 'bg-slate-100'
          }`}
        >
          <button
            type="button"
            data-testid="tab-quests"
            onClick={() => setTab('quests')}
            className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-extrabold transition cursor-pointer ${
              tab === 'quests'
                ? isChalk
                  ? 'bg-amber-400 text-slate-950 shadow'
                  : 'bg-white text-blue-700 shadow-xs'
                : 'opacity-70 hover:opacity-100'
            }`}
          >
            <Gift className="h-3.5 w-3.5" />
            {lang === 'ar' ? 'المهام والمكافأة اليومية' : 'Daily Quests & Streak'}
          </button>
          <button
            type="button"
            data-testid="tab-shop"
            onClick={() => setTab('shop')}
            className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-extrabold transition cursor-pointer ${
              tab === 'shop'
                ? isChalk
                  ? 'bg-amber-400 text-slate-950 shadow'
                  : 'bg-white text-blue-700 shadow-xs'
                : 'opacity-70 hover:opacity-100'
            }`}
          >
            <Palette className="h-3.5 w-3.5" />
            {lang === 'ar' ? 'متجر التخصيص' : 'Cosmetics Shop'}
          </button>
        </div>

        {toast && (
          <div
            role="status"
            className="rounded-xl bg-emerald-600 px-3 py-2 text-center text-xs font-extrabold text-white shadow"
          >
            {toast}
          </div>
        )}

        {/* TAB 1: DAILY LOGIN STREAK + 3 DAILY QUESTS */}
        {tab === 'quests' && (
          <div className="space-y-4">
            {/* 7-Day Login Streak */}
            <section className={`rounded-2xl border p-3.5 space-y-3 ${cardSurface}`}>
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <Flame className="h-4 w-4 text-orange-500" />
                  <h3 className="text-xs sm:text-sm font-extrabold">
                    {lang === 'ar' ? 'سلسلة الدخول اليومي (7 أيام)' : '7-Day Login Streak'}
                  </h3>
                </div>
                <span className="rounded-full bg-orange-500/15 px-2.5 py-0.5 text-[11px] font-black text-orange-500">
                  {lang === 'ar'
                    ? `${profile.loginStreak.count} يوم`
                    : `${profile.loginStreak.count}d streak`}
                </span>
              </div>

              <div className="grid grid-cols-7 gap-1.5">
                {STREAK_REWARDS.map((amt, idx) => {
                  const past = loginClaimedToday ? idx <= currentDayIdx : idx < currentDayIdx;
                  const isTodaySlot = !loginClaimedToday && idx === currentDayIdx;
                  return (
                    <div
                      key={idx}
                      className={`flex flex-col items-center justify-center rounded-xl border py-2 px-1 text-center transition ${
                        isTodaySlot
                          ? 'border-amber-400 bg-amber-400/20 ring-2 ring-amber-400/60 scale-105'
                          : past
                            ? 'border-emerald-500/40 bg-emerald-500/15 opacity-80'
                            : isChalk
                              ? 'border-white/10 bg-black/20 opacity-60'
                              : 'border-slate-200 bg-slate-50 opacity-65'
                      }`}
                    >
                      <span className="text-[9px] font-bold opacity-75">
                        {lang === 'ar' ? `ي${idx + 1}` : `D${idx + 1}`}
                      </span>
                      <span className="text-[11px] font-black tabular-nums mt-0.5">
                        {past ? '✓' : `+${amt}`}
                      </span>
                    </div>
                  );
                })}
              </div>

              <button
                type="button"
                data-testid="claim-daily-login-btn"
                disabled={loginClaimedToday}
                onClick={() => {
                  onClaimDailyLogin();
                  showNotice(
                    lang === 'ar'
                      ? `تم استلام +${STREAK_REWARDS[currentDayIdx]} عملة! 🪙`
                      : `Claimed +${STREAK_REWARDS[currentDayIdx]} coins! 🪙`,
                  );
                }}
                className={`w-full rounded-xl py-2.5 text-xs font-extrabold transition cursor-pointer ${
                  loginClaimedToday
                    ? 'bg-emerald-600/20 text-emerald-600 dark:text-emerald-300 cursor-default'
                    : 'btn-game-success'
                }`}
              >
                {loginClaimedToday
                  ? lang === 'ar'
                    ? '✓ استلمت مكافأة اليوم — عُد غداً لمكافأة أكبر!'
                    : '✓ Today’s reward claimed — come back tomorrow!'
                  : lang === 'ar'
                    ? `🎁 استلم مكافأة اليوم (+${STREAK_REWARDS[currentDayIdx]} عملة)`
                    : `🎁 Claim Today’s Reward (+${STREAK_REWARDS[currentDayIdx]} coins)`}
              </button>
            </section>

            {/* 3 Daily Quests */}
            <section className="space-y-2">
              <div className="flex items-center justify-between text-xs font-extrabold opacity-80">
                <span className="inline-flex items-center gap-1">
                  <Sparkles className="h-3.5 w-3.5 text-amber-500" />
                  {lang === 'ar' ? 'مهام اليوم (تتجدد يومياً)' : 'Today’s Quests'}
                </span>
                <span className="text-[11px] opacity-70">{profile.dailyQuests.date}</span>
              </div>

              {profile.dailyQuests.quests.map((q) => {
                const pct = Math.min(100, Math.round((q.progress / q.target) * 100));
                const ready = !q.claimed && q.progress >= q.target;
                return (
                  <div
                    key={q.id}
                    data-testid={`daily-quest-${q.id}`}
                    className={`rounded-xl border p-3 flex items-center justify-between gap-3 ${cardSurface}`}
                  >
                    <div className="flex-1 min-w-0 space-y-1.5">
                      <div className="flex items-center gap-2 text-xs font-extrabold">
                        <span className="text-base">{q.icon}</span>
                        <span className="truncate">{lang === 'ar' ? q.titleAr : q.titleEn}</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <div className="h-2 flex-1 overflow-hidden rounded-full bg-current/10">
                          <div
                            className={`h-full rounded-full transition-all duration-300 ${
                              q.claimed
                                ? 'bg-emerald-500'
                                : ready
                                  ? 'bg-amber-400'
                                  : 'bg-blue-500'
                            }`}
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                        <span className="text-[10px] font-black tabular-nums opacity-75">
                          {q.progress}/{q.target}
                        </span>
                      </div>
                    </div>

                    <button
                      type="button"
                      disabled={!ready}
                      onClick={() => {
                        onClaimQuest(q.id);
                        showNotice(
                          lang === 'ar'
                            ? `ممتاز! +${q.rewardCoins} عملة 🪙`
                            : `Awesome! +${q.rewardCoins} coins 🪙`,
                        );
                      }}
                      className={`shrink-0 rounded-xl px-3 py-2 text-[11px] font-extrabold transition ${
                        q.claimed
                          ? 'bg-emerald-500/15 text-emerald-600 cursor-default'
                          : ready
                            ? 'btn-game-primary cursor-pointer animate-pulse'
                            : 'bg-current/10 opacity-60 cursor-default'
                      }`}
                    >
                      {q.claimed
                        ? '✓'
                        : ready
                          ? lang === 'ar'
                            ? `استلم +${q.rewardCoins}`
                            : `Claim +${q.rewardCoins}`
                          : `+${q.rewardCoins} 🪙`}
                    </button>
                  </div>
                );
              })}
            </section>
          </div>
        )}

        {/* TAB 2: FREE COSMETICS SHOP */}
        {tab === 'shop' && (
          <div className="space-y-5">
            {/* Section A: Card Back Skins (Live SVG Previews!) */}
            <section className="space-y-2">
              <h3 className="text-xs font-extrabold opacity-80">
                🃏 {lang === 'ar' ? 'أظهر أوراق اللعب (أونو وهاند 51)' : 'Card Back Skins (UNO & 51)'}
              </h3>
              <div className="grid grid-cols-2 gap-2.5">
                {CARD_BACK_CATALOG.map((item) => {
                  const owned = profile.cosmetics.ownedCardBacks.includes(item.id);
                  const equipped = profile.cosmetics.equippedCardBack === item.id;
                  return (
                    <div
                      key={item.id}
                      data-testid={`shop-cardback-${item.id}`}
                      className={`rounded-xl border p-2.5 flex flex-col justify-between gap-2.5 ${
                        equipped
                          ? 'border-amber-400 ring-2 ring-amber-400/40 ' + cardSurface
                          : cardSurface
                      }`}
                    >
                      <div className="flex items-center justify-center gap-2 py-1">
                        <div className="w-10 h-15 rounded-md overflow-hidden shadow">
                          <UnoCardBackSvg skin={item.id} />
                        </div>
                        <div className="w-10 h-15 rounded-md overflow-hidden shadow">
                          <RummyCardBackSvg skin={item.id} />
                        </div>
                      </div>
                      <div className="text-center">
                        <div className="text-xs font-extrabold">
                          {lang === 'ar' ? item.titleAr : item.titleEn}
                        </div>
                        <div className="text-[10px] opacity-70 leading-tight mt-0.5">
                          {lang === 'ar' ? item.descAr : item.descEn}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleShopClick('cardBack', item.id)}
                        className={`w-full rounded-lg py-1.5 text-[11px] font-extrabold inline-flex items-center justify-center gap-1 cursor-pointer ${
                          equipped
                            ? 'bg-emerald-600 text-white'
                            : owned
                              ? 'bg-blue-600 text-white hover:bg-blue-700'
                              : profile.coins >= item.price
                                ? 'bg-amber-400 text-slate-950 hover:bg-amber-300'
                                : 'bg-current/10 opacity-60'
                        }`}
                      >
                        {equipped ? (
                          <>
                            <Check className="h-3.5 w-3.5" />
                            {lang === 'ar' ? 'مُفعّل' : 'Equipped'}
                          </>
                        ) : owned ? (
                          lang === 'ar' ? 'تفعيل' : 'Equip'
                        ) : (
                          <>
                            {profile.coins < item.price && <Lock className="h-3 w-3" />}
                            {item.price} 🪙
                          </>
                        )}
                      </button>
                    </div>
                  );
                })}
              </div>
            </section>

            {/* Section B: Avatar Frames */}
            <section className="space-y-2">
              <h3 className="text-xs font-extrabold opacity-80">
                ✨ {lang === 'ar' ? 'إطارات الأفاتار' : 'Avatar Frames'}
              </h3>
              <div className="grid grid-cols-2 gap-2.5">
                {AVATAR_FRAME_CATALOG.map((item) => {
                  const owned = profile.cosmetics.ownedFrames.includes(item.id);
                  const equipped = profile.cosmetics.equippedFrame === item.id;
                  return (
                    <div
                      key={item.id}
                      data-testid={`shop-frame-${item.id}`}
                      className={`rounded-xl border p-2.5 flex flex-col items-center gap-2 ${
                        equipped
                          ? 'border-amber-400 ring-2 ring-amber-400/40 ' + cardSurface
                          : cardSurface
                      }`}
                    >
                      <span
                        className={`mt-1 flex h-11 w-11 items-center justify-center rounded-2xl text-base font-extrabold text-white font-hand-ar ${getAvatarFrameRingClass(item.id)}`}
                        style={{ backgroundColor: profile.color }}
                      >
                        {profile.initial || (profile.name ? Array.from(profile.name)[0] : '★')}
                      </span>
                      <div className="text-center">
                        <div className="text-xs font-extrabold">
                          {lang === 'ar' ? item.titleAr : item.titleEn}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleShopClick('frame', item.id)}
                        className={`w-full rounded-lg py-1.5 text-[11px] font-extrabold inline-flex items-center justify-center gap-1 cursor-pointer ${
                          equipped
                            ? 'bg-emerald-600 text-white'
                            : owned
                              ? 'bg-blue-600 text-white hover:bg-blue-700'
                              : profile.coins >= item.price
                                ? 'bg-amber-400 text-slate-950 hover:bg-amber-300'
                                : 'bg-current/10 opacity-60'
                        }`}
                      >
                        {equipped
                          ? lang === 'ar'
                            ? '✓ مُفعّل'
                            : '✓ Equipped'
                          : owned
                            ? lang === 'ar'
                              ? 'تفعيل'
                              : 'Equip'
                            : `${item.price} 🪙`}
                      </button>
                    </div>
                  );
                })}
              </div>
            </section>

            {/* Section C: Card Arena Table Skins */}
            <section className="space-y-2">
              <h3 className="text-xs font-extrabold opacity-80">
                🏟️ {lang === 'ar' ? 'طاولات ألعاب الورق' : 'Card Table Arenas'}
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                {ARENA_SKIN_CATALOG.map((item) => {
                  const owned = profile.cosmetics.ownedArenaSkins.includes(item.id);
                  const equipped = profile.cosmetics.equippedArenaSkin === item.id;
                  return (
                    <div
                      key={item.id}
                      data-testid={`shop-arena-${item.id}`}
                      className={`rounded-xl border p-2.5 flex flex-col justify-between gap-2 ${
                        equipped
                          ? 'border-amber-400 ring-2 ring-amber-400/40 ' + cardSurface
                          : cardSurface
                      }`}
                    >
                      <div
                        className={`h-11 w-full rounded-lg bg-gradient-to-br ${item.previewGradient} border border-white/15 shadow-inner`}
                      />
                      <div className="text-center">
                        <div className="text-xs font-extrabold">
                          {lang === 'ar' ? item.titleAr : item.titleEn}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleShopClick('arena', item.id)}
                        className={`w-full rounded-lg py-1.5 text-[11px] font-extrabold cursor-pointer ${
                          equipped
                            ? 'bg-emerald-600 text-white'
                            : owned
                              ? 'bg-blue-600 text-white hover:bg-blue-700'
                              : profile.coins >= item.price
                                ? 'bg-amber-400 text-slate-950 hover:bg-amber-300'
                                : 'bg-current/10 opacity-60'
                        }`}
                      >
                        {equipped
                          ? lang === 'ar'
                            ? '✓ مُفعّل'
                            : '✓ Equipped'
                          : owned
                            ? lang === 'ar'
                              ? 'تفعيل'
                              : 'Equip'
                            : `${item.price} 🪙`}
                      </button>
                    </div>
                  );
                })}
              </div>
            </section>
          </div>
        )}
      </div>
    </div>
  );
};
