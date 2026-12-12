// Badge text is white on dark course colors and dark on light ones

const HEX = /^#[0-9a-fA-F]{6}$/;
const DARK_TEXT = "#212529";
const LIGHT_TEXT = "#ffffff";


// WCAG luminance of a #rrggbb color
function luminance(hex) {
    const channels = [];
    for (let i = 1; i < 7; i += 2) {
        const c = parseInt(hex.slice(i, i + 2), 16) / 255;
        if (c <= 0.03928) {
            channels.push(c / 12.92);
        } else {
            channels.push(((c + 0.055) / 1.055) ** 2.4);
        }
    }
    return 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2];
}


function contrastRatio(a, b) {
    const hi = Math.max(luminance(a), luminance(b));
    const lo = Math.min(luminance(a), luminance(b));
    return (hi + 0.05) / (lo + 0.05);
}


// Text color with the most contrast on the background
function readableText(background) {
    if (!HEX.test(background || "")) {
        return LIGHT_TEXT;
    }
    if (contrastRatio(background, LIGHT_TEXT) >= contrastRatio(background, DARK_TEXT)) {
        return LIGHT_TEXT;
    }
    return DARK_TEXT;
}


// Inline style for a course badge
function courseStyle(color) {
    const background = HEX.test(color || "") ? color : "#0d6efd";
    return `--course-color: ${background}; --course-text: ${readableText(background)}`;
}


module.exports = { luminance, contrastRatio, readableText, courseStyle };
