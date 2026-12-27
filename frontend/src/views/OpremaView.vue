<script setup>
import { ref, computed, onMounted } from 'vue'
import { useRoute } from 'vue-router'
import { api } from '../api.js'
import { uporabnik } from '../uporabnik.js'
import { lepDatum, STANJA, OCENE, STATUSI_OPREME, NASTAVLJIVI_STATUSI } from '../oblika.js'

const route = useRoute()

const oprema = ref(null)
const napakaNalaganja = ref('')

// Polja obrazca
const od = ref('')
const doCas = ref('')
const namen = ref('')

const napakePolj = ref({}) // { od: '...', do: '...', namen: '...' }
const napaka = ref('') // napaka API-ja, npr. termin zaseden
const uspeh = ref(false)

// US-11: skrbnik in admin lahko spremenita status opreme
const jeOsebje = computed(() => ['skrbnik', 'admin'].includes(uporabnik.value?.vloga))
const novStatus = ref('')
const sporociloStatusa = ref('')
const napakaStatusa = ref('')

// US-10: zgodovina izposoj te opreme, vidi jo samo osebje
const zgodovina = ref(null)
const napakaZgodovine = ref('')

onMounted(async () => {
  try {
    oprema.value = await api('/oprema/' + route.params.id)
    novStatus.value = oprema.value.status
  } catch (e) {
    napakaNalaganja.value = e.message
    return
  }
  await naloziZgodovino()
})

async function naloziZgodovino() {
  if (!jeOsebje.value) return
  napakaZgodovine.value = ''
  try {
    zgodovina.value = await api(`/oprema/${oprema.value.id}/zgodovina`)
  } catch (e) {
    napakaZgodovine.value = e.message
  }
}

async function shraniStatus() {
  sporociloStatusa.value = ''
  napakaStatusa.value = ''
  try {
    const posodobljena = await api(`/oprema/${oprema.value.id}/status`, {
      method: 'POST',
      body: JSON.stringify({ status: novStatus.value }),
    })
    oprema.value.status = posodobljena.status
    sporociloStatusa.value = `Status je spremenjen v "${STATUSI_OPREME[posodobljena.status]}".`
  } catch (e) {
    napakaStatusa.value = e.message
  }
}

// Ista pravila kot na backendu, da uporabnik napako vidi takoj ob polju
function preveriObrazec() {
  const napake = {}
  if (!od.value) napake.od = 'Vnesi čas Od'
  else if (new Date(od.value) < new Date()) napake.od = 'Termin Od ne sme biti v preteklosti'
  if (!doCas.value) napake.do = 'Vnesi čas Do'
  else if (od.value && new Date(doCas.value) <= new Date(od.value)) napake.do = 'Termin Do mora biti za terminom Od'
  if (namen.value.trim().length < 5) napake.namen = 'Namen mora imeti vsaj 5 znakov'
  napakePolj.value = napake
  return Object.keys(napake).length === 0
}

async function oddaj() {
  napaka.value = ''
  uspeh.value = false
  if (!preveriObrazec()) return

  try {
    await api('/izposoje', {
      method: 'POST',
      body: JSON.stringify({
        opremaId: oprema.value.id,
        od: new Date(od.value).toISOString(),
        do: new Date(doCas.value).toISOString(),
        namen: namen.value.trim(),
      }),
    })
    uspeh.value = true
    od.value = ''
    doCas.value = ''
    namen.value = ''
    await naloziZgodovino()
  } catch (e) {
    napaka.value = e.message
  }
}
</script>

<template>
  <RouterLink to="/">← Nazaj na katalog</RouterLink>

  <div v-if="napakaNalaganja" class="alert theme-danger mt-3">{{ napakaNalaganja }}</div>

  <div v-else-if="oprema" class="row g-4 mt-1">
    <div class="md:col-5">
      <h1>{{ oprema.naziv }}</h1>
      <p>{{ oprema.kategorija }} · inv. št. {{ oprema.inventarna_st }}</p>
      <p v-if="oprema.opis">{{ oprema.opis }}</p>
      <p v-if="oprema.status !== 'na_voljo'" class="alert theme-secondary">
        Oprema trenutno ni izposodljiva ({{ STATUSI_OPREME[oprema.status] }}).
      </p>

      <div v-if="jeOsebje && oprema.status !== 'arhivirana'" class="card mt-3">
        <div class="card-body">
          <h2 class="h5">Status opreme</h2>
          <form class="d-flex gap-2" @submit.prevent="shraniStatus">
            <select id="status" v-model="novStatus" class="form-select" aria-label="Status opreme">
              <option v-for="s in NASTAVLJIVI_STATUSI" :key="s" :value="s">{{ STATUSI_OPREME[s] }}</option>
            </select>
            <button type="submit" class="btn-solid theme-primary text-nowrap">Shrani status</button>
          </form>
          <div v-if="sporociloStatusa" class="alert theme-success mt-2">{{ sporociloStatusa }}</div>
          <div v-if="napakaStatusa" class="alert theme-danger mt-2">{{ napakaStatusa }}</div>
        </div>
      </div>
    </div>

    <div class="md:col-7">
      <h2 class="h4">Zahtevek za izposojo</h2>

      <form novalidate @submit.prevent="oddaj">
        <div class="mb-3">
          <label for="od" class="form-label">Od</label>
          <input id="od" v-model="od" type="datetime-local" class="form-control">
          <div v-if="napakePolj.od" class="fg-danger">{{ napakePolj.od }}</div>
        </div>

        <div class="mb-3">
          <label for="do" class="form-label">Do</label>
          <input id="do" v-model="doCas" type="datetime-local" class="form-control">
          <div v-if="napakePolj.do" class="fg-danger">{{ napakePolj.do }}</div>
        </div>

        <div class="mb-3">
          <label for="namen" class="form-label">Namen</label>
          <textarea id="namen" v-model="namen" class="form-control" rows="3"></textarea>
          <div v-if="napakePolj.namen" class="fg-danger">{{ napakePolj.namen }}</div>
        </div>

        <button type="submit" class="btn-solid theme-primary">Oddaj zahtevek</button>
      </form>

      <div v-if="napaka" class="alert theme-warning mt-3">{{ napaka }}</div>
      <div v-if="uspeh" class="alert theme-success mt-3">
        Zahtevek je oddan in čaka na odobritev skrbnika.
      </div>
    </div>

    <section v-if="jeOsebje" class="col-12" aria-labelledby="zgodovina">
      <h2 id="zgodovina" class="h4">Zgodovina</h2>

      <div v-if="napakaZgodovine" class="alert theme-danger">{{ napakaZgodovine }}</div>
      <p v-else-if="zgodovina?.length === 0">Ta oprema še nima izposoj.</p>

      <div v-else-if="zgodovina" class="table-responsive">
        <table class="table align-top">
          <thead>
            <tr>
              <th>Član</th>
              <th>Termin</th>
              <th>Stanje</th>
              <th>Ob izdaji</th>
              <th>Ob vrnitvi</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="i in zgodovina" :key="i.id">
              <td>{{ i.clan }}</td>
              <td>{{ lepDatum(i.termin_od) }} – {{ lepDatum(i.termin_do) }}</td>
              <td>
                {{ STANJA[i.status] }}
                <span v-if="i.poskodba" class="badge theme-danger ms-1">Poškodba</span>
              </td>
              <td>
                <template v-if="i.ocena_izdaja">
                  {{ OCENE[i.ocena_izdaja] }}
                  <div class="small">Opomba: {{ i.opomba_izdaja || '–' }}</div>
                </template>
                <template v-else>–</template>
              </td>
              <td>
                <template v-if="i.ocena_vrnitev">
                  {{ OCENE[i.ocena_vrnitev] }}
                  <div class="small">Opomba: {{ i.opomba_vrnitev || '–' }}</div>
                </template>
                <template v-else>–</template>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>
  </div>
</template>