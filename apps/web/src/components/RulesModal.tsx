import React from 'react';
import { HelpCircle, X } from 'lucide-react';
import type { GameType } from '@dots/engine';
import type { BoardTheme, Lang } from '../i18n';

interface RulesModalProps {
  gameType: GameType;
  theme: BoardTheme;
  lang: Lang;
  onClose: () => void;
}

interface GameGuide {
  titleAr: string;
  titleEn: string;
  bulletsAr: string[];
  bulletsEn: string[];
  tipAr: string;
  tipEn: string;
}

const GAME_GUIDES: Record<GameType, GameGuide> = {
  dots: {
    titleAr: 'قواعد النقاط والمربعات',
    titleEn: 'Dots & Boxes Rules',
    bulletsAr: [
      'ارسم خطاً واحداً في دورك بين نقطتين متجاورتين أفقياً أو عمودياً.',
      'عند إغلاق الضلع الرابع لأي مربع يُكتب حرفك بداخله وتكسب نقطة + دوراً إضافياً فوراً!',
      'يمكنك إغلاق عدة مربعات متتالية بنفس الدور لتحقيق سلسلة كومبو نارية (Combo ×3, ×5).',
      'الفائز هو صاحب أكبر عدد من المربعات عند اكتمال اللوحة.',
    ],
    bulletsEn: [
      'Draw one horizontal or vertical line between two adjacent dots on your turn.',
      'Completing the 4th side of any box stamps your letter inside, scores +1, and grants an extra turn!',
      'Chain multiple boxes in a row to trigger a hot Combo Streak.',
      'Whoever owns the most boxes when the grid fills wins.',
    ],
    tipAr: 'تلميح تكتيكي: تجنّب رسم الضلع الثالث لأي مربع حتى لا تهديه مجاناً للخصم!',
    tipEn: 'Pro tip: Avoid drawing the 3rd side of a box unless forced—it hands the box to your opponent!',
  },
  xo: {
    titleAr: 'قواعد لعبة X - O والأنماط الأربعة',
    titleEn: 'X - O & Ultimate 9×9 Rules',
    bulletsAr: [
      'كلاسيكي 3×3: كوّن 3 رموز متتالية أفقياً أو عمودياً أو قطرياً.',
      'الوضع اللانهائي (Infinity): يحتفظ كل لاعب بـ 3 رموز فقط — عند وضع الرابع يختفي أقدم رمز (لا تعادل!).',
      'تكتيكي 5×5: وصّل 4 رموز متتالية في شبكة واسعة.',
      'الخارقة 9×9 (Ultimate): الخانة التي تلعبها داخل اللوحة الصغيرة تُجبر خصمك على اللعب في اللوحة المقابلة لها. اربح 3 لوحات صغيرة على خط واحد للفوز!',
    ],
    bulletsEn: [
      'Classic 3×3: Align 3 marks horizontally, vertically, or diagonally.',
      'Infinity Mode: Each player keeps max 3 marks—placing a 4th vanishes your oldest faded mark (no draws!).',
      'Tactical 5×5: Connect 4 marks in a row on a 5×5 board.',
      'Ultimate 9×9: The square you pick sends your opponent to the matching sub-board. Win 3 sub-boards in a line!',
    ],
    tipAr: 'في الخارقة 9×9: إذا أُرسل خصمك إلى لوحة محسومة أو ممتلئة يحصل على حرية اختيار أي لوحة مفتوحة!',
    tipEn: 'Ultimate tip: Never send your opponent to an already-won sub-board—it gives them a free choice anywhere!',
  },
  chess: {
    titleAr: 'قواعد الشطرنج (FIDE)',
    titleEn: 'FIDE Chess Rules',
    bulletsAr: [
      'تُطبّق جميع قوانين الاتحاد الدولي: التبييت، الأخذ بالتجاوز (En Passant)، وترقية البيدق للوزير أو غيره.',
      'حرّك القطع بالنقر (قطعة ثم مربع) أو بالسحب والإفلات (Drag & Drop).',
      'تنتهي المباراة بـ: كش مات، انسحاب، انتهاء ساعة الشطرنج، أو التعادل (جمود ملك / تكرار ثلاثي / اتفاق).',
      'بعد انتهاء المباراة اضغط «مراجعة النقلات» لاستعراض كل نقلة خطوة بخطوة.',
    ],
    bulletsEn: [
      'Full official FIDE rules: castling, en passant, pawn promotion, and checkmate.',
      'Move pieces by tapping or dragging and dropping onto highlighted legal squares.',
      'Games end by checkmate, resignation, clock timeout, or draw (stalemate, threefold, 50-move, agreement).',
      'Use Review Moves after any match to step through the entire game history.',
    ],
    tipAr: 'تلميح: سيطر على المربعات الأربعة الوسطى (e4, d4, e5, d5) وبيّت ملكك مبكراً!',
    tipEn: 'Pro tip: Control the center squares (e4, d4, e5, d5) and castle early to protect your king!',
  },
  snakes: {
    titleAr: 'قواعد السلم والثعبان',
    titleEn: 'Snakes & Ladders Rules',
    bulletsAr: [
      'ارمِ النرد الثلاثي الأبعاد وتقدّم من المربع 1 نحو المربع 100.',
      'الوقوف على قاعدة سلم 🪜 يرفعك فوراً للأعلى، والوقوف على رأس ثعبان 🐍 يُنزلك لذيله.',
      'رمية الرقم 6 تمنحك دوراً إضافياً! (لكن 3 ستات متتالية تُلغي الرمية الثالثة وتنقل الدور).',
      'مع تفعيل «الارتداد عند 100»: إذا تجاوزت 100 ترتد للخلف بمقدار الزيادة.',
    ],
    bulletsEn: [
      'Roll the 3D dice and race from square 1 to square 100.',
      'Landing on a ladder base climbs up; landing on a snake head slides down to its tail.',
      'Rolling a 6 grants an extra turn (3 consecutive 6s forfeit the 3rd roll when enabled).',
      'With Exact 100 Bounce enabled, overshooting 100 bounces your token backward.',
    ],
    tipAr: 'احذر المربع 99 — هناك أطول ثعبان على اللوحة يُعيدك إلى 41!',
    tipEn: 'Watch out for square 99—the longest snake on the board slides all the way back to 41!',
  },
  uno: {
    titleAr: 'قواعد لعبة ورق أونو الرسمية (108 ورقة)',
    titleEn: 'Official UNO Rules (108 Cards)',
    bulletsAr: [
      'العب ورقة تطابق اللون النشط أو الرقم/الرمز للورقة الوسطى، أو العب ورقة متعددة الألوان (Wild / +4).',
      'في اللعب الثنائي (لاعبان): ورقة العكس (⇄) تعمل كورقة منع (⊘) وتمنحك دوراً إضافياً فوراً!',
      'عندما تتبقى لديك ورقتان أو ورقة واحدة اضغط زر UNO! وإلا يمكن لخصمك الضغط على «اكشفه! (+2)» لتسحب ورقتين عقوبة.',
      'تحدّي +4: إذا لعب خصمك (+4) ضدك يمكنك تحدّيه! إن كان يملك اللون السابق يسحب هو 4 أوراق، وإن كان بريئاً تسحب أنت 6 أوراق.',
      'إذا سحبت ورقة وكانت صالحة للعب يمكنك لعبها فوراً أو تمرير الدور.',
    ],
    bulletsEn: [
      'Play a card matching the active color, number, or symbol—or play a Wild / Wild +4 card.',
      '2-Player official rule: Reverse (⇄) acts like Skip (⊘), giving you another turn immediately.',
      'Press UNO! when dropping to 1 card—otherwise opponents can Catch you for a +2 penalty!',
      'Wild +4 Challenge: Challenge if you suspect a bluff! Guilty offender draws 4; innocent means challenger draws 6.',
      'If a card you draw is immediately playable, you may play it right away or pass.',
    ],
    tipAr: 'احتفظ بأوراق Wild و+4 للّحظة الحاسمة عندما تنفد ألوانك!',
    tipEn: 'Pro tip: Save Wild and Wild +4 cards for moments when you have no matching colors left!',
  },
  rummy51: {
    titleAr: 'قواعد لعبة ورق 51 (هاند) العربية',
    titleEn: 'Arabic Rummy 51 (Hand) Rules',
    bulletsAr: [
      'تُستخدم 106 أوراق (شدّتان + جوكران 🃏). يبدأ اللاعب الأول بـ 15 ورقة والبقية بـ 14 ورقة.',
      'في دورك: (1) اسحب ورقة من الكومة أو الأرض، (2) أنزل مجموعات أو ركّب، (3) ارمِ ورقة واحدة للأرض.',
      'المجموعات الصالحة: «سيريا» (3+ أوراق متتالية من نفس النوع مثل Q-K-A أو A-2-3) أو «ترس» (3–4 أوراق بنفس الرقم وأنواع مختلفة).',
      'شرط النزول الأول: يجب أن يبلغ مجموع نقاط مجموعاتك النازلة 51 نقطة فأكثر! (الأرقام بقيمتها، الصور J/Q/K = 10، الآس = 11 عالياً أو 1 منخفضاً).',
      'بعد النزول: يمكنك التركيب على أي مجموعة على الطاولة، أو استرجاع الجوكر 🃏 بالورقة الحقيقية التي يمثلها!',
      'الهاند (×2): إذا أغلقت كل أوراقك في دور واحد دون نزول مسبق تضاعف نقاط الخصوم وتنال مكافأة -30 🔥.',
    ],
    bulletsEn: [
      'Played with 106 cards (2 standard decks + 2 Jokers). Player 1 starts with 15 cards; others with 14.',
      'Each turn: (1) Draw 1 card from Stock or Discard, (2) Meld/Lay-off/Swap Joker, (3) Discard 1 card.',
      'Valid Melds: Run (3+ consecutive same suit: A-2-3 or Q-K-A) or Set (3–4 same rank, distinct suits).',
      '51-Point Opening: Your first meld(s) must total at least 51 pts (2–10 face value, J/Q/K = 10, Ace = 11 high / 1 low).',
      'Once opened, click a glowing table meld with 1 card selected to Lay-off or Swap a Joker!',
      'HAND (×2): Going out in a single turn without prior opening doubles all opponents’ deadwood penalties!',
    ],
    tipAr: 'استخدم أزرار ◀ ▶ لتحريك أي ورقة داخل يدك، وزر «+ أضف مجموعة» لتجميع عدة مجموعات للوصول إلى 51 نقطة معاً!',
    tipEn: 'Tip: Use ◀ ▶ to arrange cards manually, and "Stage Group" to combine multiple melds toward 51 pts!',
  },
};

export const RulesModal: React.FC<RulesModalProps> = ({ gameType, theme, lang, onClose }) => {
  const isChalk = theme === 'chalkboard';
  const guide = GAME_GUIDES[gameType];
  const bullets = lang === 'ar' ? guide.bulletsAr : guide.bulletsEn;

  return (
    <div
      data-testid="rules-modal"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className={`w-full max-w-md max-h-[86dvh] overflow-y-auto rounded-2xl border p-5 shadow-2xl space-y-4 ${
          isChalk
            ? 'border-amber-200/30 bg-[#1c3129] text-white'
            : 'border-slate-300 bg-[#fcfdfd] text-slate-900'
        }`}
      >
        <div className="flex items-center justify-between border-b pb-3 border-current/10">
          <div className="flex items-center gap-2">
            <HelpCircle className={`h-5 w-5 ${isChalk ? 'text-amber-300' : 'text-blue-600'}`} />
            <h2 className="text-base font-extrabold">
              {lang === 'ar' ? guide.titleAr : guide.titleEn}
            </h2>
          </div>
          <button
            type="button"
            aria-label="Close rules"
            onClick={onClose}
            className={`rounded-lg border p-1.5 transition cursor-pointer ${
              isChalk
                ? 'border-white/20 bg-white/10 hover:bg-white/20'
                : 'border-slate-300 bg-white hover:bg-slate-100'
            }`}
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <ul className="space-y-2.5 text-xs sm:text-sm leading-relaxed">
          {bullets.map((b, i) => (
            <li key={i} className="flex items-start gap-2">
              <span
                className={`mt-1 flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] font-black ${
                  isChalk ? 'bg-amber-300/20 text-amber-200' : 'bg-blue-100 text-blue-700'
                }`}
              >
                {i + 1}
              </span>
              <span>{b}</span>
            </li>
          ))}
        </ul>

        <div
          className={`rounded-xl border px-3.5 py-2.5 text-xs font-bold leading-relaxed ${
            isChalk
              ? 'border-amber-300/40 bg-amber-300/15 text-amber-100'
              : 'border-amber-300 bg-amber-50 text-amber-900'
          }`}
        >
          💡 {lang === 'ar' ? guide.tipAr : guide.tipEn}
        </div>

        <button
          type="button"
          onClick={onClose}
          className="w-full rounded-xl bg-blue-600 py-2.5 text-sm font-extrabold text-white shadow-xs transition hover:bg-blue-700 cursor-pointer"
        >
          {lang === 'ar' ? 'فهمت، لنكمل اللعب!' : 'Got it, back to game!'}
        </button>
      </div>
    </div>
  );
};
