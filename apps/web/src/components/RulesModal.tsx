import React, { useEffect, useState } from 'react';
import { BookOpen, Scale, ShieldCheck, Trophy, X } from 'lucide-react';
import { RANK_TIERS, type GameType } from '@dots/engine';
import type { BoardTheme, Lang } from '../i18n';

export type RulesModalTab = 'rules' | 'series' | 'legal';

interface RulesModalProps {
  gameType: GameType;
  initialTab?: RulesModalTab;
  theme: BoardTheme;
  lang: Lang;
  onClose: () => void;
}

interface GameGuide {
  id: GameType;
  tabAr: string;
  tabEn: string;
  titleAr: string;
  titleEn: string;
  bulletsAr: string[];
  bulletsEn: string[];
  scoringAr: Array<[string, string]>;
  scoringEn: Array<[string, string]>;
  tipAr: string;
  tipEn: string;
}

const GAME_GUIDES: Record<GameType, GameGuide> = {
  dots: {
    id: 'dots',
    tabAr: 'المربعات',
    tabEn: 'Dots',
    titleAr: 'قوانين النقاط والمربعات (Dots & Boxes)',
    titleEn: 'Dots & Boxes Laws',
    bulletsAr: [
      'ارسم خطاً واحداً في دورك بين نقطتين متجاورتين أفقياً أو عمودياً.',
      'إغلاق الضلع الرابع لأي مربع يكتب حرفك بداخله، يمنحك +1 نقطة، ويمنحك دوراً إضافياً إجبارياً.',
      'إغلاق مربعين بضربة واحدة يمنحك +2 نقطة ودوراً إضافياً ويرفع سلسلة الكومبو (Combo ×N).',
      'عند نفاد مؤقت الدور (إن فُعّل) يُرسم خط عشوائي تلقائياً؛ وعند نفاد الوقت الكلي يفوز الخصم.',
    ],
    bulletsEn: [
      'Draw one horizontal or vertical line between two adjacent dots on your turn.',
      'Completing the 4th side claims the box (+1 point) and grants a mandatory extra turn.',
      'Closing two boxes in one stroke awards +2 points and boosts your Combo Streak.',
      'Turn-timer expiry auto-draws a line; total player clock expiry forfeits the round.',
    ],
    scoringAr: [
      ['إغلاق مربع واحد', '+1 نقطة + دور إضافي'],
      ['إغلاق مربعين بضربة', '+2 نقطة + كومبو متصاعد'],
      ['الفوز بالجولة', 'أكبر عدد مربعات عند امتلاء اللوحة'],
    ],
    scoringEn: [
      ['Close 1 box', '+1 pt + Extra Turn'],
      ['Double-box stroke', '+2 pts + Combo boost'],
      ['Round victory', 'Most boxes when grid is full'],
    ],
    tipAr: 'تجنّب رسم الضلع الثالث لأي مربع إلا عند الضرورة حتى لا تهدي سلسلة مربعات للخصم.',
    tipEn: 'Avoid drawing the 3rd side of any box unless forced so you do not open a chain for your opponent.',
  },
  xo: {
    id: 'xo',
    tabAr: 'X - O',
    tabEn: 'X - O',
    titleAr: 'قوانين لعبة X - O والأنماط الأربعة',
    titleEn: 'X - O & Ultimate 9×9 Laws',
    bulletsAr: [
      'كلاسيكي 3×3: أول من يكوّن 3 رموز متتالية (أفقياً أو عمودياً أو قطرياً) يفوز.',
      'اللانهائي (Infinity): الحد الأقصى 3 رموز لكل لاعب؛ عند وضع الرابع يختفي أقدم رمز باهت تلقائياً (بلا تعادل!).',
      'تكتيكي 5×5: أول من يصل 4 رموز متتالية على أي خط يفوز.',
      'الخارقة 9×9 (Ultimate): موقع الخانة المختارة داخل اللوحة المصغرة يُجبر خصمك على اللعب في اللوحة الكبرى المقابلة؛ وإذا كانت محسومة أو ممتلئة يلعب بحرية في أي لوحة مفتوحة.',
    ],
    bulletsEn: [
      'Classic 3×3: First to align 3 marks horizontally, vertically, or diagonally wins.',
      'Infinity Mode: Max 3 marks per player; placing a 4th vanishes your oldest faded mark (no draws!).',
      'Tactical 5×5: Connect 4 consecutive marks in any direction.',
      'Ultimate 9×9: Your local cell sends your opponent to the matching macro sub-board (free choice if that sub-board is closed).',
    ],
    scoringAr: [
      ['تبديل الرموز في السلسلة', 'يتبادل اللاعبان X و O في كل جولة'],
      ['الرموز في Infinity', 'بحد أقصى 3 رموز نشطة لكل لاعب'],
      ['حسم الخارقة 9×9', 'الفوز بـ 3 لوحات مصغرة على خط واحد'],
    ],
    scoringEn: [
      ['Series rotation', 'Players swap X and O every round'],
      ['Infinity cap', 'Max 3 active marks per player'],
      ['Ultimate 9×9 win', 'Claim 3 sub-boards in a line'],
    ],
    tipAr: 'في الخارقة 9×9 حاول السيطرة على اللوحة الوسطى ولا تُرسل خصمك إلى لوحة منتهية!',
    tipEn: 'In Ultimate 9×9, control the center sub-board and avoid sending opponents to closed boards!',
  },
  chess: {
    id: 'chess',
    tabAr: 'الشطرنج',
    tabEn: 'Chess',
    titleAr: 'قوانين الشطرنج الدولية (FIDE)',
    titleEn: 'Official FIDE Chess Laws',
    bulletsAr: [
      'تُطبّق جميع قوانين الاتحاد الدولي FIDE: التبييت (القصير والطويل)، الأخذ بالتجاوز (En Passant)، وترقية البيدق للوزير أو الرخ أو الفيل أو الحصان.',
      'يدعم التحريك بالنقر (قطعة ثم هدف) أو بالسحب والإفلات (Drag & Drop).',
      'التعادل الرسمي: جمود الملك (Stalemate)، التكرار الثلاثي، عدم كفاية القطع، قاعدة 50 نقلة، أو التعادل بالاتفاق 🤝.',
      'عند انتهاء ساعة الشطرنج (3+2، 5+0، 10+0) يُحسب الفوز تلقائياً للطرف الآخر.',
    ],
    bulletsEn: [
      'Full official FIDE laws: castling, en passant, pawn promotion, check, and checkmate.',
      'Supports both tap-to-move and smooth Drag & Drop.',
      'Official draws: stalemate, threefold repetition, insufficient material, 50-move rule, or agreed draw 🤝.',
      'Clock expiration (3+2, 5+0, 10+0) awards immediate victory on time.',
    ],
    scoringAr: [
      ['البيدق (Pawn)', '1 نقطة'],
      ['الحصان / الفيل', '3 نقاط'],
      ['الرخ (Rook)', '5 نقاط'],
      ['الوزير (Queen)', '9 نقاط'],
    ],
    scoringEn: [
      ['Pawn', '1 pt'],
      ['Knight / Bishop', '3 pts'],
      ['Rook', '5 pts'],
      ['Queen', '9 pts'],
    ],
    tipAr: 'في كل جولة جديدة من السلسلة يتبادل اللاعبان الأبيض والأسود تلقائياً لضمان العدالة التامة.',
    tipEn: 'White and Black swap automatically on every new rematch round for complete fairness.',
  },
  snakes: {
    id: 'snakes',
    tabAr: 'السلم والثعبان',
    tabEn: 'Snakes',
    titleAr: 'قوانين السلم والثعبان (10×10)',
    titleEn: 'Snakes & Ladders Laws',
    bulletsAr: [
      'يبدأ جميع اللاعبين من خارج اللوحة (المربع 0) ويتسابقون للوصول إلى مربع 100.',
      'اللوحة تحتوي على 8 سلالم تصعد بك للأعلى و8 ثعابين تُنزلك لأسفل (أطولها ثعبان 99 → 41).',
      'رمية الرقم 6 تمنحك دوراً إضافياً فوراً! ومع تفعيل قاعدة الـ 3 ستات، الرمية الثالثة السادسة تُلغى وتنقل الدور.',
      'مع تفعيل «الارتداد عند 100»: إذا تجاوزت 100 ترتد للخلف بمقدار الزيادة (مثلاً من 98 برمية 5 تصل إلى 97).',
    ],
    bulletsEn: [
      'All players start off-board (Square 0) and race to reach Square 100.',
      'The board features 8 upward ladders and 8 downward snakes (longest: 99 → 41).',
      'Rolling a 6 grants a bonus turn! With Triple-6 enabled, a 3rd consecutive 6 forfeits that roll.',
      'With Exact-100 Bounce enabled, overshooting 100 bounces backward by the excess.',
    ],
    scoringAr: [
      ['عدد السلالم', '8 سلالم صاعدة'],
      ['عدد الثعابين', '8 ثعابين هابطة'],
      ['رمية 6', 'دور إضافي (بحد أقصى 2 متتالية)'],
    ],
    scoringEn: [
      ['Ladders', '8 upward climbs'],
      ['Snakes', '8 downward slides'],
      ['Rolling 6', 'Bonus roll (max 2 consecutive)'],
    ],
    tipAr: 'السلم 80 → 96 يقودك مباشرةً لبوابة الفوز — لكن احذر من الثعبان 99!',
    tipEn: 'Ladder 80 → 96 rockets you near victory—just dodge the dreaded 99 snake!',
  },
  uno: {
    id: 'uno',
    tabAr: 'أونو',
    tabEn: 'UNO',
    titleAr: 'قوانين لعبة ورق أونو الرسمية (Mattel 108)',
    titleEn: 'Official Mattel UNO Laws (108 Cards)',
    bulletsAr: [
      'تتكون الشدة من 108 أوراق رسمية ويبدأ كل لاعب بـ 7 أوراق.',
      'تكديس أوراق السحب (مفعّل افتراضياً): يمكنك رمي (+2) فوق (+2) بأي لون لتصبح (+4، +6...)، أو رمي (+4) فوق (+2) أو (+4) لتصبح (+6، +8، +12...) وتمريرها للتالي! (ولا يمكن رمي +2 فوق +4).',
      'قاعدة اللاعبين (2P): ورقة العكس (⇄) تعمل كورقة منع (⊘) وتعيد الدور إليك فوراً.',
      'قانون UNO!: يجب الضغط على زر UNO! قبل البقاء بورقة واحدة، وإلا يحق للخصم الضغط على «اكشفه! (+2)» لمعاقبتك بورقتين.',
      'قانون تحدّي Wild +4: يُسمح بلعب +4 قانونياً فقط إذا لم تملك اللون النشط؛ إذا تحدّاك الخصم وكنت غشاشاً تسحب أنت 4 أوراق، وإن كنت بريئاً يسحب المتحدّي 6 أوراق!',
      'عند سحب ورقة واحدة صالحة للعب يمكنك لعبها فوراً أو تمرير الدور.',
    ],
    bulletsEn: [
      'Official 108-card deck; each player starts with 7 cards.',
      'Draw Stacking (enabled by default): Stack +2 on any +2 (+4, +6...), or +4 on +2/+4 (+6, +8, +12...) to pass the penalty! (+2 cannot counter +4).',
      'Official 2-player rule: Reverse (⇄) acts like Skip (⊘), keeping your turn.',
      'UNO! Law: Press UNO! before dropping to 1 card, or opponents can Catch you for +2 penalty cards.',
      'Wild +4 Challenge: Only legal when holding no cards of the active color. Guilty = offender draws 4; innocent = challenger draws 6.',
      'If a single drawn card is immediately playable, you may play it right away or pass.',
    ],
    scoringAr: [
      ['الأرقام (0 – 9)', 'بقيمة الرقم'],
      ['منع ⊘ / عكس ⇄ / سحب +2', '20 نقطة'],
      ['تغيير لون ✦ / سحب +4', '50 نقطة'],
    ],
    scoringEn: [
      ['Number cards (0–9)', 'Face value'],
      ['Skip / Reverse / Draw +2', '20 pts'],
      ['Wild / Wild +4', '50 pts'],
    ],
    tipAr: 'خيار تكديس (+2 على +2 و+4 على +4) مفعّل تلقائياً — ويمكنك إيقافه من إعدادات الغرفة إذا أردت القواعد الصارمة بدون تكديس!',
    tipEn: 'Stacking (+2 on +2, +4 on +2/+4) is ON by default — toggle it off in setup for strict no-stacking play!',
  },
  rummy51: {
    id: 'rummy51',
    tabAr: 'ورق 51',
    tabEn: 'Rummy 51',
    titleAr: 'قوانين لعبة ورق 51 (هاند) العربية المعتمدة',
    titleEn: 'Authentic Arabic Rummy 51 (Hand) Laws',
    bulletsAr: [
      'تُستخدم 106 أوراق (شدّتان كاملتان + جوكران 🃏). يبدأ اللاعب الأول بـ 15 ورقة (يرمي مباشرةً) والبقية بـ 14 ورقة.',
      'تسلسل الدور: (1) اسحب ورقة من الكومة أو الأرض، (2) أنزل مجموعات أو ركّب/استرجع جوكر، (3) ارمِ ورقة واحدة للأرض.',
      'المجموعات الصالحة: «سيريا» (3+ أوراق متتالية نفس النوع: A-2-3 أو Q-K-A) أو «ترس» (3–4 أوراق بنفس الرقم وأنواع مختلفة).',
      'شرط النزول الأول (51 نقطة): يجب أن يبلغ مجموع نقاط مجموعاتك النازلة معاً 51 نقطة على الأقل! استخدم زر «+ أضف مجموعة» لتجميع أكثر من مجموعة معاً.',
      'بعد النزول يحق لك التركيب على أي مجموعة على الطاولة أو استرجاع الجوكر 🃏 بالورقة الحقيقية التي يحلّ محلّها.',
      'قانون الهاند (×2): إغلاق كامل اليد في دور واحد دون نزول مسبق يضاعف نقاط الخصوم ويمنح الفائز مكافأة (-30).',
    ],
    bulletsEn: [
      '106 cards (2 standard 52-card decks + 2 Jokers 🃏). Player 1 starts with 15 cards; others with 14.',
      'Turn flow: (1) Draw from Stock or Discard, (2) Meld / Lay-off / Swap Joker, (3) Discard 1 card.',
      'Valid Melds: Run (3+ consecutive same suit: A-2-3 or Q-K-A) or Set (3–4 same rank, distinct suits).',
      '51-Point Opening: First meld(s) must total at least 51 pts. Use "Stage Group" to combine multiple groups together.',
      'After opening, tap a glowing table meld with 1 card selected to Lay-off or Retrieve a Joker 🃏.',
      'HAND (×2): Going out in one turn with zero prior opening doubles opponents’ penalty points and awards -30 bonus.',
    ],
    scoringAr: [
      ['الأرقام (2 – 10)', 'بقيمتها (2 – 10)'],
      ['الصور (J / Q / K)', '10 نقاط'],
      ['الآس (A)', '11 (في Q-K-A والترس) أو 1 (في A-2-3)'],
      ['الجوكر (في اليد عند الخسارة)', '25 نقطة عقوبة'],
      ['مكافأة الفوز (عادي / هاند)', '-10 عادي / -30 هاند (×2 للخصوم)'],
    ],
    scoringEn: [
      ['Numbers (2–10)', 'Face value'],
      ['Face cards (J/Q/K)', '10 pts'],
      ['Ace (A)', '11 (Q-K-A / Set) or 1 (A-2-3)'],
      ['Joker deadwood', '25 pts penalty'],
      ['Win bonus (Normal / Hand)', '-10 Normal / -30 Hand (×2 penalty)'],
    ],
    tipAr: 'اضغط على أي ورقة في يدك ثم استخدم أسهم ◀ ▶ لترتيب مجموعاتك يدوياً قبل النزول!',
    tipEn: 'Select any card and use ◀ ▶ arrows to manually organize melds in your hand before opening!',
  },
  ludo: {
    id: 'ludo',
    tabAr: 'لودو',
    tabEn: 'Ludo',
    titleAr: 'قوانين لعبة لودو الكلاسيكية والسريعة',
    titleEn: 'Official Ludo Classic & Quick Laws',
    bulletsAr: [
      'لوحة 15×15 بمسار خارجي من 52 مربعاً، لكل لاعب 4 قطع تبدأ في القاعدة وتتسابق للوصول إلى قلب اللوحة 🏆.',
      'تحتاج رمية «6» لإخراج قطعة من القاعدة إلى مربع البداية، وتمنحك كل رمية 6 دوراً إضافياً.',
      'قانون الثلاث ستات: رمي 6 ثلاث مرات متتالية يُلغي الرمية الثالثة وينقل الدور للاعب التالي.',
      'مربعات الأمان (★ والمربعات الملونة للبداية): لا يمكن أكل أي قطعة واقفة عليها.',
      'الأكل (الطرد): الوقوف على قطعة خصم في مربع عادي يُعيدها إلى قاعدتها ويمنحك رمية إضافية ⚔️!',
      'الوضع السريع: يبدأ كل لاعب بقطعة جاهزة على المسار، ويكفي إيصال قطعتين للقلب للفوز!',
    ],
    bulletsEn: [
      'Classic 15×15 board with 52 outer cells; race your 4 pawns into the center Home Crown 🏆.',
      'Roll a 6 to move a pawn out of your Yard onto your colored start square (and earn a bonus roll).',
      'Triple-6 Rule: Rolling three 6s in a row forfeits the 3rd roll and passes the turn.',
      'Safe Squares (★ Stars & colored Starts): Pawns on safe squares cannot be captured.',
      'Captures: Landing on a rival pawn on a regular square sends it back to base and grants a bonus roll ⚔️!',
      'Quick Mode: Starts 1 pawn already on the track and requires only 2 pawns home to win!',
    ],
    scoringAr: [
      ['الكلاسيكي', 'إيصال 4 قطع إلى القلب'],
      ['الوضع السريع', 'إيصال قطعتين (1 تبدأ بالخارج)'],
      ['مكافآت الدور الإضافي', 'رمي 6 • أكل خصم • دخول القلب'],
    ],
    scoringEn: [
      ['Classic Mode', 'Get all 4 pawns Home'],
      ['Quick Mode', 'Get 2 pawns Home (1 starts out)'],
      ['Bonus Roll Triggers', 'Roll 6 • Capture rival • Reach Home'],
    ],
    tipAr: 'احتمِ بمربعات النجوم ★ عندما يكون خصمك خلفك بمسافة 1 إلى 6 خطوات!',
    tipEn: 'Park on ★ Safe Stars whenever a rival token is 1–6 steps behind you!',
  },
};

const ALL_GAMES: GameType[] = ['dots', 'ludo', 'xo', 'chess', 'snakes', 'uno', 'rummy51'];

export const RulesModal: React.FC<RulesModalProps> = ({
  gameType,
  initialTab = 'rules',
  theme,
  lang,
  onClose,
}) => {
  const isChalk = theme === 'chalkboard';
  const [activeTab, setActiveTab] = useState<RulesModalTab>(initialTab);
  const [selectedGame, setSelectedGame] = useState<GameType>(gameType);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const guide = GAME_GUIDES[selectedGame];
  const bullets = lang === 'ar' ? guide.bulletsAr : guide.bulletsEn;
  const scoring = lang === 'ar' ? guide.scoringAr : guide.scoringEn;

  const tabBtn = (active: boolean) =>
    active
      ? isChalk
        ? 'border-amber-300 bg-amber-300/20 text-amber-100 font-extrabold'
        : 'border-blue-600 bg-blue-600 text-white font-extrabold'
      : isChalk
        ? 'border-white/15 bg-white/5 text-white/75 hover:bg-white/10'
        : 'border-slate-200 bg-slate-100 text-slate-700 hover:bg-slate-200/70';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={lang === 'ar' ? 'القوانين، السلسلة، والأحكام' : 'Rules, Series & Terms'}
      data-testid="rules-modal"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-3 sm:p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className={`w-full max-w-lg max-h-[88dvh] flex flex-col overflow-hidden rounded-2xl border shadow-2xl ${
          isChalk
            ? 'border-amber-200/30 bg-[#1c3129] text-white'
            : 'border-slate-300 bg-[#fcfdfd] text-slate-900'
        }`}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b px-5 py-3.5 border-current/10 shrink-0">
          <div className="flex items-center gap-2">
            <Scale className={`h-5 w-5 ${isChalk ? 'text-amber-300' : 'text-blue-600'}`} />
            <h2 className="text-base font-extrabold">
              {lang === 'ar' ? 'القوانين، السلسلة، والأحكام' : 'Rules, Series & Terms'}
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

        {/* 3 Main Tabs */}
        <div className="grid grid-cols-3 gap-1.5 px-5 pt-3 shrink-0">
          <button
            type="button"
            data-testid="rules-tab-rules"
            onClick={() => setActiveTab('rules')}
            className={`inline-flex items-center justify-center gap-1.5 rounded-xl border px-2 py-2 text-xs transition cursor-pointer ${tabBtn(activeTab === 'rules')}`}
          >
            <BookOpen className="h-3.5 w-3.5" />
            <span>{lang === 'ar' ? 'قوانين الألعاب' : 'Game Laws'}</span>
          </button>
          <button
            type="button"
            data-testid="rules-tab-series"
            onClick={() => setActiveTab('series')}
            className={`inline-flex items-center justify-center gap-1.5 rounded-xl border px-2 py-2 text-xs transition cursor-pointer ${tabBtn(activeTab === 'series')}`}
          >
            <Trophy className="h-3.5 w-3.5" />
            <span>{lang === 'ar' ? 'السلسلة و ELO' : 'Series & ELO'}</span>
          </button>
          <button
            type="button"
            data-testid="rules-tab-legal"
            onClick={() => setActiveTab('legal')}
            className={`inline-flex items-center justify-center gap-1.5 rounded-xl border px-2 py-2 text-xs transition cursor-pointer ${tabBtn(activeTab === 'legal')}`}
          >
            <ShieldCheck className="h-3.5 w-3.5" />
            <span>{lang === 'ar' ? 'الأحكام والخصوصية' : 'Terms & Privacy'}</span>
          </button>
        </div>

        {/* Scrollable Content Body */}
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
          {activeTab === 'rules' && (
            <>
              {/* 6-game quick switcher inside modal */}
              <div className="flex flex-wrap gap-1.5">
                {ALL_GAMES.map((gid) => {
                  const g = GAME_GUIDES[gid];
                  const active = selectedGame === gid;
                  return (
                    <button
                      key={gid}
                      type="button"
                      onClick={() => setSelectedGame(gid)}
                      className={`rounded-lg border px-2.5 py-1 text-[11px] font-bold transition cursor-pointer ${
                        active
                          ? isChalk
                            ? 'border-amber-300 bg-amber-300/20 text-amber-100'
                            : 'border-blue-600 bg-blue-50 text-blue-800'
                          : isChalk
                            ? 'border-white/15 bg-black/20 text-white/75'
                            : 'border-slate-200 bg-white text-slate-600'
                      }`}
                    >
                      {lang === 'ar' ? g.tabAr : g.tabEn}
                    </button>
                  );
                })}
              </div>

              <h3 className="text-sm font-extrabold">
                {lang === 'ar' ? guide.titleAr : guide.titleEn}
              </h3>

              <ul className="space-y-2 text-xs sm:text-sm leading-relaxed">
                {bullets.map((b, i) => (
                  <li key={i} className="flex items-start gap-2">
                    <span
                      className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] font-black ${
                        isChalk ? 'bg-amber-300/20 text-amber-200' : 'bg-blue-100 text-blue-700'
                      }`}
                    >
                      {i + 1}
                    </span>
                    <span>{b}</span>
                  </li>
                ))}
              </ul>

              {/* Official Scoring & Points Reference Table */}
              <div
                className={`rounded-xl border overflow-hidden ${
                  isChalk ? 'border-white/15 bg-black/25' : 'border-slate-200 bg-slate-50'
                }`}
              >
                <div className="border-b border-current/10 px-3 py-1.5 text-[11px] font-extrabold opacity-80">
                  {lang === 'ar' ? '📊 جدول الحساب والنقاط الرسمي' : '📊 Official Scoring Table'}
                </div>
                <div className="divide-y divide-current/10 text-xs">
                  {scoring.map(([k, v], i) => (
                    <div key={i} className="flex items-center justify-between gap-2 px-3 py-2">
                      <span className="font-bold opacity-85">{k}</span>
                      <span className="font-extrabold text-end">{v}</span>
                    </div>
                  ))}
                </div>
              </div>

              <div
                className={`rounded-xl border px-3.5 py-2.5 text-xs font-bold leading-relaxed ${
                  isChalk
                    ? 'border-amber-300/40 bg-amber-300/15 text-amber-100'
                    : 'border-amber-300 bg-amber-50 text-amber-900'
                }`}
              >
                💡 {lang === 'ar' ? guide.tipAr : guide.tipEn}
              </div>
            </>
          )}

          {activeTab === 'series' && (
            <div className="space-y-4 text-xs sm:text-sm leading-relaxed">
              <div
                className={`rounded-xl border p-3.5 space-y-2 ${
                  isChalk ? 'border-white/15 bg-black/20' : 'border-slate-200 bg-white'
                }`}
              >
                <h3 className="font-extrabold text-sm">
                  {lang === 'ar' ? '🔁 نظام سلسلة اللعب المتواصلة (Continuous Series)' : '🔁 Continuous Play Series'}
                </h3>
                <ul className="space-y-1.5 opacity-90 list-disc ps-4">
                  <li>
                    {lang === 'ar'
                      ? 'تُحسب جميع الجولات المتواصلة (#1، #2، #3...) تلقائياً في شريط السلسلة مع تتويج المتصدّر الحالي بتاج 👑.'
                      : 'All consecutive rounds (#1, #2, #3...) accumulate automatically with a live 👑 leader crown.'}
                  </li>
                  <li>
                    {lang === 'ar'
                      ? 'عدالة البداية: عند كل «لعب مرة أخرى» يتم تبديل دور البداية تلقائياً (والأبيض/الأسود في الشطرنج و X/O في إكس أو).'
                      : 'Fair Rotation: Every Rematch automatically rotates who starts first (and swaps White/Black or X/O).'}
                  </li>
                  <li>
                    {lang === 'ar'
                      ? 'البطولات المصغّرة: اختر «الأفضل من 3» (فوزان) أو «الأفضل من 5» (3 انتصارات) لرفع كأس البطولة 🏆.'
                      : 'Mini-Tournaments: Choose Best of 3 (2 wins) or Best of 5 (3 wins) to lift the trophy 🏆.'}
                  </li>
                  <li>
                    {lang === 'ar'
                      ? 'قانون الفائز يبقى (Winner Stays): في الغرف الممتلئة، المُشاهد المسجّل بالطابور يدخل تلقائياً مكان الخاسر في الجولة التالية!'
                      : 'Winner Stays Rotation: Queued spectators automatically replace the loser on the next round!'}
                  </li>
                </ul>
              </div>

              <div
                className={`rounded-xl border p-3.5 space-y-2.5 ${
                  isChalk ? 'border-white/15 bg-black/20' : 'border-slate-200 bg-white'
                }`}
              >
                <h3 className="font-extrabold text-sm">
                  {lang === 'ar' ? '🏅 نظام التصنيف والرتب (ELO Rating)' : '🏅 ELO Rating & Rank Tiers'}
                </h3>
                <p className="text-xs opacity-80">
                  {lang === 'ar'
                    ? 'يبدأ كل لاعب برصيد 1200 نقطة مستقل لكل لعبة، وترتفع نقاطك مع كل فوز حسب نظام ELO الدولي:'
                    : 'Every player starts at 1200 ELO per game and climbs through 6 competitive rank tiers:'}
                </p>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {RANK_TIERS.map((tier) => (
                    <div
                      key={tier.id}
                      className={`rounded-lg border px-2.5 py-2 text-center ${
                        isChalk ? 'border-white/15 bg-black/30' : 'border-slate-200 bg-slate-50'
                      }`}
                    >
                      <div className="text-base">{tier.icon}</div>
                      <div className="text-xs font-extrabold">
                        {lang === 'ar' ? tier.labelAr : tier.labelEn}
                      </div>
                      <div className="text-[10px] font-mono opacity-75">
                        {tier.minElo === 0 ? '< 1150' : `${tier.minElo}+`}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {activeTab === 'legal' && (
            <div className="space-y-3.5 text-xs sm:text-sm leading-relaxed">
              <div
                className={`rounded-xl border p-3.5 space-y-1.5 ${
                  isChalk ? 'border-white/15 bg-black/20' : 'border-slate-200 bg-white'
                }`}
              >
                <h3 className="font-extrabold text-sm">
                  {lang === 'ar' ? '📜 الشروط والأحكام (Terms of Use)' : '📜 Terms of Use'}
                </h3>
                <p className="opacity-85">
                  {lang === 'ar'
                    ? 'باستخدامك لمنصة «ألعاب الدفتر والقلم» فإنك توافق على اللعب بروح رياضية، وعدم استخدام أي أسماء أو رسائل مسيئة في الدردشة، وعدم محاولة تعطيل الغرف أو استغلال ثغرات الاتصال.'
                    : 'By playing on Pen & Paper Arcade you agree to play fairly, keep room chat respectful, and refrain from abusing rooms or tampering with game traffic.'}
                </p>
              </div>

              <div
                className={`rounded-xl border p-3.5 space-y-1.5 ${
                  isChalk ? 'border-white/15 bg-black/20' : 'border-slate-200 bg-white'
                }`}
              >
                <h3 className="font-extrabold text-sm">
                  {lang === 'ar' ? '🛡️ ميثاق اللعب العادل ومكافحة الغش' : '🛡️ Fair Play & Anti-Cheat'}
                </h3>
                <ul className="space-y-1 opacity-85 list-disc ps-4">
                  <li>
                    {lang === 'ar'
                      ? 'جميع النقلات تُفحص بقوانين المحرك النقية ويُرفض أي لعب خارج الدور أو ورقة غير قانونية.'
                      : 'Every move is validated against strict game engine laws; out-of-turn or illegal actions are rejected.'}
                  </li>
                  <li>
                    {lang === 'ar'
                      ? 'تقييد معدّل الطلبات (Rate Limiting) وتعقيم نصوص الدردشة (XSS Protection) مفعّلان لحماية اللاعبين.'
                      : 'Rate limiting and strict XSS sanitization protect rooms and player chat.'}
                  </li>
                  <li>
                    {lang === 'ar'
                      ? 'في اللعب المحلي لألعاب الورق (أونو و51) تُفعَّل شاشة الخصوصية تلقائياً عند كل دور.'
                      : 'Local Pass & Play card games automatically engage a privacy curtain on every handoff.'}
                  </li>
                </ul>
              </div>

              <div
                className={`rounded-xl border p-3.5 space-y-1.5 ${
                  isChalk ? 'border-white/15 bg-black/20' : 'border-slate-200 bg-white'
                }`}
              >
                <h3 className="font-extrabold text-sm">
                  {lang === 'ar' ? '🔒 سياسة الخصوصية (Privacy Policy)' : '🔒 Privacy Policy'}
                </h3>
                <ul className="space-y-1 opacity-85 list-disc ps-4">
                  <li>
                    {lang === 'ar'
                      ? 'بدون تسجيل دخول: يُحفظ اسمك وإحصائياتك وأوسمتك محلياً على جهازك فقط (localStorage) ويمكنك مسحها في أي وقت.'
                      : 'Zero Login: Your guest profile, stats, and badges are stored locally on your device and can be cleared anytime.'}
                  </li>
                  <li>
                    {lang === 'ar'
                      ? 'الغرف الخاصة مؤقتة وتنتهي تلقائياً بعد ساعتين من الخمول ولا تُشارك بياناتك مع أي جهة إعلانية.'
                      : 'Private rooms are ephemeral (auto-expiring after 2 hours of inactivity) with zero third-party ad tracking.'}
                  </li>
                  <li>
                    {lang === 'ar'
                      ? 'المحادثة الصوتية (WebRTC) اختيارية بالكامل ولا يُفتح المايكروفون إلا بموافقتك الصريحة ويمكنك كتمه أو إغلاقه بضغطة واحدة.'
                      : 'Voice chat (WebRTC) is strictly opt-in; the microphone is only accessed when you press Join Voice and can be muted/closed anytime.'}
                  </li>
                </ul>
              </div>
            </div>
          )}
        </div>

        {/* Footer Action */}
        <div className="border-t px-5 py-3 border-current/10 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="w-full rounded-xl bg-blue-600 py-2.5 text-sm font-extrabold text-white shadow-xs transition hover:bg-blue-700 cursor-pointer"
          >
            {lang === 'ar' ? 'حسناً، العودة للّعب' : 'Got it, Back to Play'}
          </button>
        </div>
      </div>
    </div>
  );
};
