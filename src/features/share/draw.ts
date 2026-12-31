/**
 * Desenha o cartão numa imagem de 1080 por 1920, o formato de uma story.
 *
 * O Instagram tapa o topo com o nome da conta e o fundo com a caixa de
 * resposta. Por isso nada de importante fica nos primeiros 260 píxeis nem nos
 * últimos 320 — é a diferença entre uma story e uma captura de ecrã.
 */

import type { ShareCard } from './card';
import { fromKey, WEEKDAYS_SHORT } from '../../core/utils/date';
import { locale } from '../../i18n';

export const SHARE_WIDTH = 1080;
export const SHARE_HEIGHT = 1920;

export type ShareStyle = 'noite' | 'cor' | 'claro';

const FONT = '-apple-system, BlinkMacSystemFont, "SF Pro Display", "Segoe UI Variable Display", "Segoe UI", Roboto, Arial, sans-serif';
const EMOJI = '"Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif';

interface Ink { main: string; soft: string; faint: string; chip: string }

function inkFor(style: ShareStyle): Ink {
  if (style === 'claro') {
    return { main: '#131418', soft: '#4C4F57', faint: '#8A8D95', chip: 'rgba(19,20,24,0.07)' };
  }
  const chip = style === 'cor' ? 'rgba(255,255,255,0.2)' : 'rgba(255,255,255,0.09)';
  return { main: '#FFFFFF', soft: 'rgba(255,255,255,0.84)', faint: 'rgba(255,255,255,0.62)', chip };
}

function background(ctx: CanvasRenderingContext2D, card: ShareCard, style: ShareStyle): void {
  const [light, deep] = card.tint;
  if (style === 'cor') {
    const fill = ctx.createLinearGradient(0, 0, SHARE_WIDTH * 0.6, SHARE_HEIGHT);
    fill.addColorStop(0, light);
    fill.addColorStop(1, deep);
    ctx.fillStyle = fill;
    ctx.fillRect(0, 0, SHARE_WIDTH, SHARE_HEIGHT);
    // O texto é branco: um véu garante que se lê também sobre um amarelo.
    ctx.fillStyle = 'rgba(0,0,0,0.24)';
    ctx.fillRect(0, 0, SHARE_WIDTH, SHARE_HEIGHT);
  } else {
    ctx.fillStyle = style === 'claro' ? '#F7F6F3' : '#08080B';
    ctx.fillRect(0, 0, SHARE_WIDTH, SHARE_HEIGHT);
  }
  // A luz por trás do desenho.
  const glow = ctx.createRadialGradient(540, 600, 0, 540, 600, 760);
  glow.addColorStop(0, style === 'cor' ? '#FFFFFF' : light);
  glow.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.save();
  ctx.globalAlpha = style === 'claro' ? 0.26 : style === 'cor' ? 0.22 : 0.42;
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, SHARE_WIDTH, SHARE_HEIGHT);
  ctx.restore();
}

/** Texto espaçado letra a letra: `letterSpacing` ainda não existe em todo o lado. */
function spaced(
  ctx: CanvasRenderingContext2D, text: string, x: number, y: number, gap: number,
): void {
  const letters = [...text];
  const total = letters.reduce((sum, letter) => sum + ctx.measureText(letter).width, 0)
    + gap * (letters.length - 1);
  let cursor = x - total / 2;
  ctx.textAlign = 'left';
  for (const letter of letters) {
    ctx.fillText(letter, cursor, y);
    cursor += ctx.measureText(letter).width + gap;
  }
  ctx.textAlign = 'center';
}

function pill(
  ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number,
): void {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/** Parte um título em linhas e escolhe o maior corpo em que cabe, até duas. */
function fitTitle(
  ctx: CanvasRenderingContext2D, text: string, max: number,
): { lines: string[]; size: number } {
  const words = text.trim().split(/\s+/);
  for (let size = 168; size >= 60; size -= 6) {
    ctx.font = `600 ${size}px ${FONT}`;
    const lines: string[] = [];
    let line = '';
    for (const word of words) {
      const next = line ? `${line} ${word}` : word;
      if (line && ctx.measureText(next).width > max) { lines.push(line); line = word; } else line = next;
    }
    lines.push(line);
    if (lines.length <= 2 && lines.every((entry) => ctx.measureText(entry).width <= max)) {
      return { lines, size };
    }
  }
  // Um nome sem fim corta-se, com reticências, em vez de sair da imagem.
  let cut = text;
  while (cut.length > 1 && ctx.measureText(`${cut}…`).width > max) cut = cut.slice(0, -1);
  return { lines: [cut === text ? text : `${cut.trimEnd()}…`], size: 60 };
}

/** O mês em quadrados, de segunda a domingo: a cor é de um dia em que se fez alguma coisa. */
function calendar(
  ctx: CanvasRenderingContext2D, card: ShareCard, days: NonNullable<ShareCard['month']>, style: ShareStyle, ink: Ink,
): void {
  const cell = 68;
  const step = 80;
  const lead = ((fromKey(days[0]?.date)?.getDay() ?? 1) + 6) % 7;
  const rows = Math.ceil((lead + days.length) / 7);
  const left = 540 - (step * 6 + cell) / 2;
  const top = 600 - (step * (rows - 1) + cell) / 2;
  days.forEach((day, index) => {
    const x = left + ((lead + index) % 7) * step;
    const y = top + Math.floor((lead + index) / 7) * step;
    const fill = ctx.createLinearGradient(x, y, x + cell, y + cell);
    fill.addColorStop(0, card.tint[0]);
    fill.addColorStop(1, card.tint[1]);
    ctx.fillStyle = day.active ? (style === 'cor' ? '#FFFFFF' : fill) : ink.chip;
    ctx.globalAlpha = day.active || day.counts ? 1 : 0.45;
    pill(ctx, x, y, cell, cell, 22);
    ctx.fill();
  });
  ctx.globalAlpha = 1;
}

/** O desenho vetorial que está no ecrã, passado a imagem. */
export async function rasterize(svg: SVGSVGElement, size: number): Promise<HTMLImageElement> {
  const copy = svg.cloneNode(true) as SVGSVGElement;
  copy.setAttribute('width', String(size));
  copy.setAttribute('height', String(size));
  // Fora da página, as variáveis de CSS deixam de existir: vão escritas.
  const live = getComputedStyle(svg);
  const names = ['--art-ink-1', '--art-ink-2', '--flame-o1', '--flame-o2', '--flame-m1',
    '--flame-m2', '--flame-c1', '--flame-c2'];
  const vars = names
    .map((name) => [name, live.getPropertyValue(name).trim()] as const)
    .filter(([, value]) => value !== '')
    .map(([name, value]) => `${name}:${value}`)
    .join(';');
  // Alguns gestos sobem acima da tela do desenho; sem isto, vinham cortados.
  copy.setAttribute('style', `overflow:visible;${vars}`);
  const source = new XMLSerializer().serializeToString(copy);
  const image = new Image();
  image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(source)}`;
  await image.decode();
  return image;
}

export async function drawShareCard(
  card: ShareCard, style: ShareStyle, svg: SVGSVGElement | null,
): Promise<Blob> {
  const canvas = document.createElement('canvas');
  canvas.width = SHARE_WIDTH;
  canvas.height = SHARE_HEIGHT;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Este browser não desenha imagens.');

  const ink = inkFor(style);
  background(ctx, card, style);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';

  ctx.fillStyle = ink.faint;
  ctx.font = `600 38px ${FONT}`;
  spaced(ctx, card.eyebrow.toLocaleUpperCase(locale()), 540, 310, 9);

  if (card.month) {
    calendar(ctx, card, card.month, style, ink);
  } else if (svg) {
    const art = await rasterize(svg, 470);
    ctx.drawImage(art, 305, 365, 470, 470);
  } else if (card.emoji) {
    ctx.font = `400 400px ${EMOJI}`;
    ctx.textBaseline = 'middle';
    ctx.fillText(card.emoji, 540, 610);
    ctx.textBaseline = 'alphabetic';
  }

  let y: number;
  ctx.fillStyle = ink.main;
  if (card.unit) {
    ctx.font = `600 300px ${FONT}`;
    ctx.fillText(card.big, 540, 1095);
    ctx.fillStyle = ink.soft;
    ctx.font = `500 62px ${FONT}`;
    ctx.fillText(card.unit, 540, 1182);
    y = 1182;
  } else {
    const { lines, size } = fitTitle(ctx, card.big, 900);
    ctx.font = `600 ${size}px ${FONT}`;
    y = 1020;
    lines.forEach((line, index) => {
      if (index > 0) y += size * 1.06;
      ctx.fillText(line, 540, y);
    });
  }

  if (card.line) {
    y += 76;
    ctx.fillStyle = ink.soft;
    ctx.font = `400 46px ${FONT}`;
    ctx.fillText(card.line, 540, y);
  }

  if (card.week) {
    y += 66;
    const step = 118;
    card.week.forEach((day, index) => {
      const x = 540 + (index - 3) * step;
      ctx.beginPath();
      ctx.arc(x, y + 42, 42, 0, Math.PI * 2);
      const on = day.kept || day.rested;
      const fill = ctx.createLinearGradient(x, y, x, y + 84);
      fill.addColorStop(0, card.tint[0]);
      fill.addColorStop(1, card.tint[1]);
      ctx.fillStyle = on ? (style === 'cor' ? '#FFFFFF' : fill) : ink.chip;
      ctx.globalAlpha = day.rested ? 0.45 : 1;
      ctx.fill();
      ctx.globalAlpha = 1;
      if (day.kept) {
        ctx.strokeStyle = style === 'cor' ? card.tint[1] : '#FFFFFF';
        ctx.lineWidth = 8;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.beginPath();
        ctx.moveTo(x - 16, y + 43);
        ctx.lineTo(x - 4, y + 55);
        ctx.lineTo(x + 17, y + 30);
        ctx.stroke();
      }
      ctx.fillStyle = ink.faint;
      ctx.font = `500 30px ${FONT}`;
      ctx.fillText(WEEKDAYS_SHORT[day.weekday] ?? '', x, y + 130);
    });
  }

  if (card.stats?.length) {
    y += 74;
    const gap = 24;
    const width = Math.min(420, (900 - gap * (card.stats.length - 1)) / card.stats.length);
    const total = width * card.stats.length + gap * (card.stats.length - 1);
    card.stats.forEach((stat, index) => {
      const x = 540 - total / 2 + index * (width + gap);
      ctx.fillStyle = ink.chip;
      pill(ctx, x, y, width, 168, 40);
      ctx.fill();
      ctx.fillStyle = ink.main;
      let size = 58;
      do { ctx.font = `600 ${size}px ${FONT}`; size -= 2; }
      while (ctx.measureText(stat.value).width > width - 40 && size > 28);
      ctx.fillText(stat.value, x + width / 2, y + 84);
      ctx.fillStyle = ink.faint;
      size = 32;
      do { ctx.font = `500 ${size}px ${FONT}`; size -= 1; }
      while (ctx.measureText(stat.label).width > width - 24 && size > 20);
      ctx.fillText(stat.label, x + width / 2, y + 134);
    });
  }

  ctx.fillStyle = ink.soft;
  ctx.font = `400 52px ${FONT}`;
  spaced(ctx, 'PACE', 540, 1580, 22);

  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error('A imagem não foi criada.'))),
      'image/png',
    );
  });
}
