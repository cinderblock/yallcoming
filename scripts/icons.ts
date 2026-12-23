/** Draws the app icons: `bun scripts/icons.ts`. */
import sharp from 'sharp';

const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <rect width="512" height="512" fill="#be4bdb"/>
  <path d="M256 104 L372 384 Q256 432 140 384 Z" fill="#fff"/>
  <path d="M209 217 L330 283 L349 328 L183 280 Z" fill="#ffd43b"/>
  <circle cx="256" cy="104" r="34" fill="#ffd43b"/>
</svg>`;

for (const size of [192, 512]) {
  await sharp(Buffer.from(svg)).resize(size, size).png().toFile(`public/icon-${size}.png`);
}
