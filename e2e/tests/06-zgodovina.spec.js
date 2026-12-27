// Tok 6 (US-10): izposoja se odda, odobri, izda in vrne s poškodbo. Skrbnik jo vidi v zgodovini
// opreme z oznako "Poškodba", član razdelka ne vidi.
import { test, expect } from '@playwright/test';
import { prijava, odjava, odpriOpremo, oddajZahtevek, vrstica, oznaka, CLAN, SKRBNIK } from './pomocnik.js';

const NAZIV = 'Arduino Uno R3';

// V seznamu izbranega stanja skrbnik za dano vrstico odpre obrazec in shrani zapis stanja
async function shraniZapis(page, namen, { zavihek, povezava, ocena, opomba, potrdi }) {
  await page.getByRole('button', { name: zavihek }).click();
  await vrstica(page, namen).getByRole('link', { name: povezava }).click();
  await page.getByLabel(ocena, { exact: true }).check();
  await page.getByLabel(/^Opomba/).fill(opomba);
  await page.getByRole('button', { name: potrdi }).click();
  await expect(page.getByRole('heading', { name: 'Zahtevki za izposojo' })).toBeVisible();
}

test('skrbnik vidi poškodbo v zgodovini opreme, član razdelka ne vidi', async ({ page }) => {
  const namen = oznaka('E2E zgodovina');
  const opombaOb = oznaka('Ob izdaji');
  const opombaPo = oznaka('Po vrnitvi');

  await prijava(page, CLAN);
  await odpriOpremo(page, NAZIV);
  await oddajZahtevek(page, namen);
  await expect(page.getByRole('heading', { name: 'Zgodovina' })).toHaveCount(0);
  await odjava(page);

  await prijava(page, SKRBNIK);
  await page.getByRole('link', { name: 'Zahtevki' }).click();
  await vrstica(page, namen).getByRole('button', { name: 'Odobri' }).click();
  await expect(vrstica(page, namen)).toHaveCount(0);
  await shraniZapis(page, namen, {
    zavihek: 'Odobreni', povezava: 'Izdaj', ocena: 'Brez poškodb', opomba: opombaOb, potrdi: 'Potrdi izdajo',
  });
  await shraniZapis(page, namen, {
    zavihek: 'Izdani', povezava: 'Vrni', ocena: 'Poškodovano', opomba: opombaPo, potrdi: 'Potrdi vrnitev',
  });

  await odpriOpremo(page, NAZIV);
  await expect(page.getByRole('heading', { name: 'Zgodovina' })).toBeVisible();
  const izposoja = vrstica(page, opombaPo);
  await expect(izposoja).toContainText('Cene Član');
  await expect(izposoja).toContainText('Vrnjena');
  await expect(izposoja).toContainText('Brez poškodb');
  await expect(izposoja).toContainText('Poškodovano');
  await expect(izposoja).toContainText(opombaOb);
  await expect(izposoja.getByText('Poškodba', { exact: true })).toBeVisible();
});
