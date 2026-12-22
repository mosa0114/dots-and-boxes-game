import type { GameType, PlayerInfo } from '@dots/engine';
import type { Lang } from './i18n';
import type { SeriesPlayerStats } from './socket';

export interface ResultCardData {
  lang: Lang;
  gameType: GameType;
  gameTitle: string;
  headline: string;
  subtitle?: string | null;
  roundNumber: number;
  players: PlayerInfo[];
  scores: Record<string, number>;
  winnerIds: string[];
  seriesStats?: Record<string, SeriesPlayerStats>;
  tournamentChampionName?: string | null;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

export async function generateResultCardBlob(data: ResultCardData): Promise<Blob | null> {
  const W = 1080;
  const H = 1350;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const isAr = data.lang === 'ar';
  ctx.direction = isAr ? 'rtl' : 'ltr';

  // 1. Warm wooden desk background
  const deskGrad = ctx.createLinearGradient(0, 0, W, H);
  deskGrad.addColorStop(0, '#D7AA68');
  deskGrad.addColorStop(1, '#C18B43');
  ctx.fillStyle = deskGrad;
  ctx.fillRect(0, 0, W, H);

  // 2. White spiral notebook sheet
  const sx = 64;
  const sy = 88;
  const sw = W - 128;
  const sh = H - 152;
  ctx.save();
  ctx.shadowColor = 'rgba(48, 29, 8, 0.32)';
  ctx.shadowBlur = 32;
  ctx.shadowOffsetY = 16;
  ctx.fillStyle = '#FCFDFD';
  drawRoundedRect(ctx, sx, sy, sw, sh, 34);
  ctx.fill();
  ctx.restore();

  // Ruled horizontal notebook lines
  ctx.save();
  drawRoundedRect(ctx, sx, sy, sw, sh, 34);
  ctx.clip();
  ctx.strokeStyle = 'rgba(160, 198, 229, 0.35)';
  ctx.lineWidth = 2;
  for (let y = sy + 90; y < sy + sh; y += 44) {
    ctx.beginPath();
    ctx.moveTo(sx, y);
    ctx.lineTo(sx + sw, y);
    ctx.stroke();
  }
  // Red margin rule
  const marginX = isAr ? sx + sw - 34 : sx + 34;
  ctx.strokeStyle = 'rgba(225, 112, 112, 0.35)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(marginX, sy);
  ctx.lineTo(marginX, sy + sh);
  ctx.stroke();
  ctx.restore();

  // Blue spiral rings at top
  const ringCount = 12;
  const ringSpan = sw - 120;
  for (let i = 0; i < ringCount; i++) {
    const rx = sx + 60 + (ringSpan / (ringCount - 1)) * i;
    ctx.fillStyle = 'rgba(30, 41, 59, 0.35)';
    ctx.beginPath();
    ctx.arc(rx, sy + 20, 11, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = '#2563EB';
    ctx.lineWidth = 9;
    ctx.beginPath();
    ctx.roundRect(rx - 10, sy - 24, 20, 48, 10);
    ctx.stroke();
  }

  // 3. Header
  ctx.textAlign = 'center';
  ctx.fillStyle = '#64748B';
  ctx.font = 'bold 30px Tajawal, system-ui, sans-serif';
  ctx.fillText(
    `${data.gameTitle}  •  ${isAr ? `الجولة #${data.roundNumber}` : `Round #${data.roundNumber}`}`,
    W / 2,
    sy + 115,
  );

  // Trophy medallion
  const isDraw = data.winnerIds.length > 1;
  const topWinner = data.players.find((p) => data.winnerIds.includes(p.id)) ?? data.players[0];
  ctx.fillStyle = isDraw ? '#64748B' : topWinner?.color || '#1D4ED8';
  drawRoundedRect(ctx, W / 2 - 64, sy + 148, 128, 128, 32);
  ctx.fill();
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '64px system-ui, sans-serif';
  ctx.fillText('🏆', W / 2, sy + 234);

  // Headline
  ctx.fillStyle = '#0F172A';
  ctx.font = '800 54px Tajawal, system-ui, sans-serif';
  ctx.fillText(data.headline, W / 2, sy + 345);

  if (data.subtitle) {
    ctx.fillStyle = '#1D4ED8';
    ctx.font = 'bold 30px Tajawal, system-ui, sans-serif';
    ctx.fillText(data.subtitle, W / 2, sy + 398);
  }

  if (data.tournamentChampionName) {
    ctx.fillStyle = '#FEF3C7';
    drawRoundedRect(ctx, sx + 90, sy + 422, sw - 180, 66, 20);
    ctx.fill();
    ctx.strokeStyle = '#F59E0B';
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.fillStyle = '#92400E';
    ctx.font = '800 30px Tajawal, system-ui, sans-serif';
    ctx.fillText(
      isAr
        ? `🏆 بطل البطولة: ${data.tournamentChampionName}!`
        : `🏆 Tournament Champion: ${data.tournamentChampionName}!`,
      W / 2,
      sy + 466,
    );
  }

  // 4. Scoreboard Cards
  const isWinBased = data.gameType === 'xo' || data.gameType === 'chess';
  const sorted = [...data.players].sort((a, b) => {
    if (isWinBased) {
      const aw = data.winnerIds.includes(a.id) ? 1 : 0;
      const bw = data.winnerIds.includes(b.id) ? 1 : 0;
      if (bw !== aw) return bw - aw;
    }
    return (data.scores[b.id] ?? 0) - (data.scores[a.id] ?? 0);
  });

  let cardY = sy + (data.tournamentChampionName ? 520 : 455);
  for (const p of sorted) {
    const isWin = data.winnerIds.includes(p.id);
    ctx.fillStyle = isWin ? '#EFF6FF' : '#F8FAFC';
    drawRoundedRect(ctx, sx + 70, cardY, sw - 140, 102, 22);
    ctx.fill();
    ctx.strokeStyle = isWin ? p.color : '#CBD5E1';
    ctx.lineWidth = isWin ? 4 : 2;
    ctx.stroke();

    // Player color badge
    const badgeX = isAr ? sx + sw - 165 : sx + 95;
    ctx.fillStyle = p.color;
    drawRoundedRect(ctx, badgeX, cardY + 17, 68, 68, 16);
    ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    ctx.textAlign = 'center';
    ctx.font = 'bold 34px Tajawal, system-ui, sans-serif';
    ctx.fillText(p.initial, badgeX + 34, cardY + 62);

    // Player name
    ctx.fillStyle = '#0F172A';
    ctx.textAlign = isAr ? 'right' : 'left';
    ctx.font = 'bold 34px Tajawal, system-ui, sans-serif';
    ctx.fillText(p.name, isAr ? badgeX - 22 : badgeX + 90, cardY + 62);

    // Score value
    const scoreLabel = isWinBased
      ? isWin
        ? isDraw
          ? isAr
            ? 'تعادل'
            : 'Draw'
          : isAr
            ? 'الفائز!'
            : 'Winner!'
        : '—'
      : `${data.scores[p.id] ?? 0} ${isAr ? 'مربع' : 'boxes'}`;
    ctx.fillStyle = isWin ? p.color : '#475569';
    ctx.textAlign = isAr ? 'left' : 'right';
    ctx.font = '800 34px Tajawal, system-ui, sans-serif';
    ctx.fillText(scoreLabel, isAr ? sx + 100 : sx + sw - 100, cardY + 62);

    cardY += 120;
  }

  // 5. Series Summary Box if available
  const hasSeries = Boolean(
    data.seriesStats && Object.values(data.seriesStats).some((s) => s.gamesPlayed >= 1),
  );
  if (hasSeries && data.seriesStats && cardY < sy + sh - 220) {
    const boxY = cardY + 14;
    const boxH = 74 + sorted.length * 46;
    ctx.fillStyle = '#FFFBEB';
    drawRoundedRect(ctx, sx + 70, boxY, sw - 140, boxH, 22);
    ctx.fill();
    ctx.strokeStyle = '#FCD34D';
    ctx.lineWidth = 2.5;
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.fillStyle = '#92400E';
    ctx.font = '800 26px Tajawal, system-ui, sans-serif';
    ctx.fillText(
      isAr ? '🏅 مجموع الجولات المتواصلة' : '🏅 Continuous Series Total',
      W / 2,
      boxY + 42,
    );

    let rowY = boxY + 86;
    for (const p of sorted) {
      const st = data.seriesStats[p.id] ?? { wins: 0, draws: 0, totalBoxes: 0, gamesPlayed: 0 };
      const line = isWinBased
        ? `${p.name}: ${st.wins} ${isAr ? 'فوز' : 'wins'}`
        : `${p.name}: ${st.totalBoxes} ${isAr ? 'مربع' : 'boxes'} (${st.wins} ${isAr ? 'فوز' : 'wins'})`;
      ctx.fillStyle = '#78350F';
      ctx.font = 'bold 26px Tajawal, system-ui, sans-serif';
      ctx.fillText(line, W / 2, rowY);
      rowY += 44;
    }
  }

  // 6. Footer brand & link
  ctx.textAlign = 'center';
  ctx.fillStyle = '#64748B';
  ctx.font = 'bold 26px Tajawal, system-ui, sans-serif';
  ctx.fillText(
    isAr
      ? '✏️ ألعاب الدفتر والقلم — mosa0114.github.io/dots-and-boxes-game'
      : '✏️ Pen & Paper Arcade — mosa0114.github.io/dots-and-boxes-game',
    W / 2,
    sy + sh - 38,
  );

  return new Promise((resolve) => canvas.toBlob((blob) => resolve(blob), 'image/png'));
}

export async function shareOrDownloadResultCard(data: ResultCardData): Promise<'shared' | 'downloaded' | 'failed'> {
  const blob = await generateResultCardBlob(data);
  if (!blob) return 'failed';

  const fileName = `notebook-arcade-${data.gameType}-r${data.roundNumber}.png`;
  const file = new File([blob], fileName, { type: 'image/png' });

  if (
    typeof navigator !== 'undefined' &&
    typeof navigator.share === 'function' &&
    typeof navigator.canShare === 'function' &&
    navigator.canShare({ files: [file] })
  ) {
    try {
      await navigator.share({
        title: data.gameTitle,
        text: data.headline,
        files: [file],
      });
      return 'shared';
    } catch {
      // Fallback to direct download if user cancelled or platform rejected file share
    }
  }

  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 4000);
  return 'downloaded';
}
