// Course colors are picked by the user, so badge text has to adapt: white on
// dark colors, near-black on light ones, whichever has more contrast (WCAG).

const HEX = /^#[0-9a-fA-F]{6}$/;
const DARK_TEXT = '#212529';
const LIGHT_TEXT = '#ffffff';

// WCAG relative luminance of a #rrggbb color.
function luminance(hex) {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrastRatio(a, b) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

// The text color to use on `background`.
function readableText(background) {
  if (!HEX.test(background || '')) return LIGHT_TEXT;
  return contrastRatio(background, LIGHT_TEXT) >= contrastRatio(background, DARK_TEXT) ? LIGHT_TEXT : DARK_TEXT;
}

// Inline style for a course badge: its color and readable text on top.
function courseStyle(color) {
  const background = HEX.test(color || '') ? color : '#0d6efd';
  return `--course-color: ${background}; --course-text: ${readableText(background)}`;
}

module.exports = { luminance, contrastRatio, readableText, courseStyle };
