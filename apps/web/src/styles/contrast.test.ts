import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const css = readFileSync('src/styles/index.css', 'utf8');

function token(name: string): string {
  const match = css.match(new RegExp(`--color-${name}:\\s*(#[0-9a-fA-F]{6})`));
  if (!match) throw new Error(`Missing colour token --color-${name}`);
  return match[1]!;
}

function relativeLuminance(hex: string): number {
  const channels = hex
    .slice(1)
    .match(/../g)!
    .map((pair) => Number.parseInt(pair, 16) / 255)
    .map((value) => (value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4));
  return 0.2126 * channels[0]! + 0.7152 * channels[1]! + 0.0722 * channels[2]!;
}

function contrast(foreground: string, background: string): number {
  const first = relativeLuminance(foreground);
  const second = relativeLuminance(background);
  return (Math.max(first, second) + 0.05) / (Math.min(first, second) + 0.05);
}

describe('design token colour contrast', () => {
  const textPairs: Array<[string, string, string]> = [
    ['ink', 'surface', 'body text on panels'],
    ['ink-muted', 'surface', 'secondary text on panels'],
    ['ink', 'canvas', 'body text on page canvas'],
    ['ink-muted', 'canvas', 'secondary text on page canvas'],
    ['brand-700', 'brand-50', 'danger text on danger tint'],
    ['brand-900', 'brand-100', 'selected text on brand tint'],
    ['surface', 'brand-600', 'primary button label'],
    ['surface', 'brand-700', 'hovered primary button label'],
  ];

  it.each(textPairs)('%s on %s (%s) meets WCAG AA normal text', (foreground, background) => {
    expect(contrast(token(foreground), token(background))).toBeGreaterThanOrEqual(4.5);
  });
});
