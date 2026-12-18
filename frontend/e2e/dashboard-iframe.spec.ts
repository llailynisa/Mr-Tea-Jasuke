import { test, expect } from '@playwright/test';
import { masukSebagai } from './helpers';

test.describe('Dasbor pemilik - iframe Streamlit', () => {
  test.beforeEach(async ({ page }) => {
    await masukSebagai(page, 'owner');
  });

  test('iframe Streamlit tidak blank, konten ada, tidak ada CSS blocked origin null', async ({ page }) => {
    const consoleErrs: string[] = [];
    page.on('console', (msg) => {
      const t = msg.text();
      if (
        t.includes('blocked') ||
        t.includes("from origin 'null'") ||
        t.includes("Refused to apply stylesheet") ||
        t.includes('net::ERR')
      ) {
        consoleErrs.push(`${msg.type()}: ${t}`);
      }
    });

    await page.goto('/pemilik/dasbor');
    await expect(page.getByRole('heading', { name: 'Dasbor', exact: true })).toBeVisible();

    // Tunggu iframe selesai load dan menampilkan konten.
    const frame = page.frameLocator('iframe[title="Dasbor analisis Mr. Tea & Jasuke"]');
    const body = frame.locator('body');

    await expect(body).not.toBeEmpty({ timeout: 60_000 });
    await expect(body).toHaveCount(1);
    const innerHtml = await body.innerHTML();
    if (!innerHtml.trim()) {
      throw new Error('iframe body kosong setelah load');
    }

    // Konsol bebas dari error CSS blocked origin null.
    expect(consoleErrs, `Console error terdeteksi: ${consoleErrs.join(' | ')}`).toHaveLength(0);

    // Tangkapan layar sebagai bukti pasca-fix.
    await page.screenshot({ path: '.qa/dasbor-iframe-5180.png', fullPage: true });
  });
});
