import { readFileSync } from 'node:fs';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { renderPricePreview } from './scripts/price-preview.mjs';

const pricePreview = {
  name: 'uniqlo-price-preview',
  transformIndexHtml(html) {
    const data = JSON.parse(readFileSync(new URL('./public/data/products.json', import.meta.url), 'utf8'));
    return html.replace('<!-- price-comparison-preview -->', () => renderPricePreview(data));
  },
};

export default defineConfig({
  base: './',
  plugins: [react(), pricePreview],
});
