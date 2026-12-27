import 'dotenv/config'; // mora biti prvi, preden se ustvari bazen povezav
import { test, after } from 'node:test';
import assert from 'node:assert';
import app from '../src/app.js';
import { oddajZahtevek, odobri, izdaj, vrni, preklici, zgodovinaOpreme } from '../src/services/izposoje.js';
import { ustvariOpremo, pocisti, cez, prijava } from './pomocnik.js';

after(pocisti);

const SKRBNIK = { id: 2, vloga: 'skrbnik' };
const CLAN = { id: 3, vloga: 'clan' };

function zahtevek(opremaId, dan) {
  return oddajZahtevek(CLAN.id, { opremaId, od: cez(dan), do: cez(dan + 1), namen: 'Testni namen' });
}

// Odda, odobri, izda in vrne izposojo z danima ocenama; vrne njen id
async function vrnjena(opremaId, dan, ocenaIzdaje, ocenaVrnitve) {
  const { id } = await zahtevek(opremaId, dan);
  await odobri(id, SKRBNIK.id);
  await izdaj(id, SKRBNIK.id, { ocena: ocenaIzdaje, opomba: 'Ob izdaji' });
  await vrni(id, SKRBNIK.id, { ocena: ocenaVrnitve, opomba: 'Ob vrnitvi' });
  return id;
}

test('zgodovina vsebuje vse izposoje te opreme, najnovejši termin najprej', async () => {
  const opremaId = await ustvariOpremo();
  const prva = await vrnjena(opremaId, 1, 'brez_poskodb', 'brez_poskodb');
  const preklicana = await zahtevek(opremaId, 3);
  await preklici(preklicana.id, CLAN);
  const cakajoca = await zahtevek(opremaId, 5);
  await zahtevek(await ustvariOpremo(), 1); // izposoja druge opreme

  const zgodovina = await zgodovinaOpreme(opremaId);

  assert.deepStrictEqual(
    zgodovina.map((i) => [i.id, i.status]),
    [[cakajoca.id, 'zahtevana'], [preklicana.id, 'preklicana'], [prva, 'vrnjena']]
  );
  assert.strictEqual(zgodovina[0].clan, 'Cene Član');
  assert.deepStrictEqual(zgodovina[0].termin_od, cakajoca.termin_od);
  assert.deepStrictEqual(zgodovina[0].termin_do, cakajoca.termin_do);
  assert.strictEqual(zgodovina[0].ocena_izdaja, null);
  assert.strictEqual(zgodovina[0].ocena_vrnitev, null);
  assert.strictEqual(zgodovina[0].poskodba, null);
});

test('vrnjena izposoja ima obe oceni in opombi, slabša ocena ob vrnitvi pomeni poškodbo', async () => {
  const opremaId = await ustvariOpremo();
  await vrnjena(opremaId, 1, 'brez_poskodb', 'poskodovano');

  const [izposoja] = await zgodovinaOpreme(opremaId);

  assert.strictEqual(izposoja.ocena_izdaja, 'brez_poskodb');
  assert.strictEqual(izposoja.opomba_izdaja, 'Ob izdaji');
  assert.strictEqual(izposoja.ocena_vrnitev, 'poskodovano');
  assert.strictEqual(izposoja.opomba_vrnitev, 'Ob vrnitvi');
  assert.strictEqual(izposoja.poskodba, true);
});

test('enaka ali boljša ocena ob vrnitvi ni poškodba', async () => {
  const opremaId = await ustvariOpremo();
  const enaka = await vrnjena(opremaId, 1, 'manjse_poskodbe', 'manjse_poskodbe');
  const boljsa = await vrnjena(opremaId, 3, 'manjse_poskodbe', 'brez_poskodb');

  const zgodovina = await zgodovinaOpreme(opremaId);

  assert.deepStrictEqual(zgodovina.map((i) => [i.id, i.poskodba]), [[boljsa, false], [enaka, false]]);
});

test('oprema brez izposoj ima prazno zgodovino', async () => {
  assert.deepStrictEqual(await zgodovinaOpreme(await ustvariOpremo()), []);
});

test('HTTP: skrbnik dobi 200, član 403, neobstoječa oprema 404', async () => {
  const opremaId = await ustvariOpremo('arhivirana');
  const streznik = app.listen(0);
  const naslov = `http://127.0.0.1:${streznik.address().port}/api`;

  async function preveri(piskotek, id, status, koda) {
    const odgovor = await fetch(`${naslov}/oprema/${id}/zgodovina`, { headers: { Cookie: piskotek } });
    assert.strictEqual(odgovor.status, status);
    const telo = await odgovor.json();
    assert.strictEqual(telo.napaka?.koda, koda);
    return telo;
  }

  try {
    await preveri('', opremaId, 401, 'NI_PRIJAVE');

    const skrbnik = await prijava(naslov, 'skrbnik@sposodimsi.si');
    assert.deepStrictEqual(await preveri(skrbnik, opremaId, 200), []);
    await preveri(skrbnik, 999999999, 404, 'NI_NAJDENO');
    await preveri(skrbnik, 'abc', 400, 'NEVELJAVEN_VNOS');

    const clan = await prijava(naslov, 'clan@sposodimsi.si');
    await preveri(clan, opremaId, 403, 'NI_DOVOLJENJA');
    await preveri(clan, 999999999, 404, 'NI_NAJDENO'); // vrstni red 404 → 403
  } finally {
    streznik.close();
  }
});
