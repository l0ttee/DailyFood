// ---- Helpers ----
const idag = () => new Date().toISOString().slice(0, 10);
const tidNaa = () => new Date().toTimeString().slice(0, 5);

function escHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function formatDato(dato) {
  const [y, m, d] = dato.split('-');
  return `${d}.${m}.${y}`;
}

function norskMaaned(idx) {
  return ['Januar','Februar','Mars','April','Mai','Juni','Juli','August','September','Oktober','November','Desember'][idx];
}

function norskDagLang(idx) {
  return ['Mandag','Tirsdag','Onsdag','Torsdag','Fredag','Lørdag','Søndag'][idx];
}

function hentTekst(m) {
  const navn = m.navn || m.beskrivelse || 'Uten navn';
  const beskrivelse = m.navn ? m.beskrivelse : '';
  return { navn, beskrivelse };
}

// ---- State ----
let aktivView = 'logg';
let periode = 'maaned';
let kursor = new Date();

// ---- Elements ----
const datoLabel = document.getElementById('dato-label');
const maaltidInput = document.getElementById('maaltid-input');
const beskrivelseInput = document.getElementById('beskrivelse-input');
const tidInput = document.getElementById('tid-input');
const leggTilBtn = document.getElementById('legg-til-btn');
const dagListe = document.getElementById('dag-liste');
const dagensTeller = document.getElementById('dagens-teller').querySelector('.teller-tall');

// ---- View switching ----
document.querySelectorAll('.nav-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.nav-btn').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');

    aktivView = btn.dataset.view;

    document.querySelectorAll('.view').forEach(v => v.classList.remove('active'));
    document.getElementById(`view-${aktivView}`).classList.add('active');

    if (aktivView === 'kalender') renderKalender();
  });
});

// ---- Logg view ----
function settDatoLabel() {
  const naa = new Date();
  const dager = ['søndag','mandag','tirsdag','onsdag','torsdag','fredag','lørdag'];
  datoLabel.textContent = `${dager[naa.getDay()]} ${formatDato(idag())}`;
}

async function lastDagensListe() {
  const dato = idag();
  const maaltider = await window.matlogg.hentMaaltider({ fra: dato, til: dato });

  renderDagListe(maaltider);
  dagensTeller.textContent = maaltider.length;
}

function renderDagListe(maaltider) {
  dagListe.innerHTML = '';

  if (!maaltider.length) {
    dagListe.innerHTML = '<li class="tom-melding">Ingen måltider logget ennå i dag.</li>';
    return;
  }

  maaltider.forEach(m => {
    const { navn, beskrivelse } = hentTekst(m);

    const li = document.createElement('li');
    li.className = 'maaltid-item';

    li.innerHTML = `
      <span class="maaltid-tid">${escHtml(m.tidspunkt)}</span>

      <div class="maaltid-info">
        <span class="maaltid-tekst">${escHtml(navn)}</span>
        ${beskrivelse ? `<div class="maaltid-beskrivelse">${escHtml(beskrivelse)}</div>` : ''}
      </div>

      <button class="slett-btn" title="Slett">✕</button>
    `;

    li.querySelector('.slett-btn').addEventListener('click', async () => {
      await window.matlogg.slettMaaltid(m.id);
      await lastDagensListe();

      if (aktivView === 'kalender') {
        await renderKalender();
      }
    });

    dagListe.appendChild(li);
  });
}

tidInput.value = tidNaa();

leggTilBtn.addEventListener('click', async () => {
  const navn = maaltidInput.value.trim();
  const beskrivelse = beskrivelseInput.value.trim();

  if (!navn) {
    maaltidInput.focus();
    return;
  }

  const tid = tidInput.value || tidNaa();

  await window.matlogg.leggTilMaaltid({
    navn,
    beskrivelse,
    tidspunkt: tid,
    dato: idag(),
  });

  maaltidInput.value = '';
  beskrivelseInput.value = '';
  maaltidInput.focus();

  await lastDagensListe();
});

maaltidInput.addEventListener('keydown', e => {
  if (e.key === 'Enter') leggTilBtn.click();
});

// ---- Kalender controls ----
document.querySelectorAll('.periode-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.periode-btn').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');

    periode = btn.dataset.periode;
    kursor = new Date();

    renderKalender();
  });
});

document.getElementById('forrige-btn').addEventListener('click', () => naviger(-1));
document.getElementById('neste-btn').addEventListener('click', () => naviger(1));

function naviger(retning) {
  if (periode === 'maaned') {
    kursor.setMonth(kursor.getMonth() + retning);
  } else if (periode === 'uke') {
    kursor.setDate(kursor.getDate() + retning * 7);
  } else if (periode === 'aar') {
    kursor.setFullYear(kursor.getFullYear() + retning);
  }

  renderKalender();
}

async function renderKalender() {
  if (periode === 'maaned') await renderMaaned();
  else if (periode === 'uke') await renderUke();
  else if (periode === 'aar') await renderAar();
}

// ---- Månedvisning ----
async function renderMaaned() {
  const aar = kursor.getFullYear();
  const maaned = kursor.getMonth();

  document.getElementById('periode-label').textContent = `${norskMaaned(maaned)} ${aar}`;

  const fraDato = `${aar}-${String(maaned + 1).padStart(2, '0')}-01`;
  const sisteDag = new Date(aar, maaned + 1, 0).getDate();
  const tilDato = `${aar}-${String(maaned + 1).padStart(2, '0')}-${String(sisteDag).padStart(2, '0')}`;

  const maaltider = await window.matlogg.hentMaaltider({ fra: fraDato, til: tilDato });

  const perDag = {};
  maaltider.forEach(m => {
    if (!perDag[m.dato]) perDag[m.dato] = [];
    perDag[m.dato].push(m);
  });

  const forsteDagUkedag = new Date(aar, maaned, 1).getDay();
  const offset = (forsteDagUkedag + 6) % 7;

  let html = '<div class="maaned-grid">';

  ['Man','Tir','Ons','Tor','Fre','Lør','Søn'].forEach(d => {
    html += `<div class="dag-navn">${d}</div>`;
  });

  const forrigeSiste = new Date(aar, maaned, 0).getDate();

  for (let i = offset - 1; i >= 0; i--) {
    html += `<div class="dag-celle annen-maaned"><span class="dag-nummer">${forrigeSiste - i}</span></div>`;
  }

  const idagStr = idag();

  for (let dag = 1; dag <= sisteDag; dag++) {
    const datoStr = `${aar}-${String(maaned + 1).padStart(2, '0')}-${String(dag).padStart(2, '0')}`;
    const maal = perDag[datoStr] || [];
    const harData = maal.length > 0;
    const erIdag = datoStr === idagStr;

    let ekstra = harData ? ' har-data' : '';
    if (erIdag) ekstra += ' i-dag';

    let prikker = '';
    const antallPrikker = Math.min(maal.length, 6);

    for (let p = 0; p < antallPrikker; p++) {
      prikker += '<div class="dag-prikk"></div>';
    }

    html += `
      <div class="dag-celle${ekstra}" data-dato="${datoStr}">
        <span class="dag-nummer">${dag}</span>
        ${harData ? `<div class="dag-prikker">${prikker}</div><div class="dag-antall">${maal.length} måltid${maal.length !== 1 ? 'er' : ''}</div>` : ''}
      </div>
    `;
  }

  const totaltCeller = Math.ceil((offset + sisteDag) / 7) * 7;
  let neste = 1;

  for (let i = offset + sisteDag; i < totaltCeller; i++, neste++) {
    html += `<div class="dag-celle annen-maaned"><span class="dag-nummer">${neste}</span></div>`;
  }

  html += '</div>';
  document.getElementById('kalender-innhold').innerHTML = html;

  document.querySelectorAll('.dag-celle.har-data').forEach(celle => {
    celle.addEventListener('click', () => {
      const dato = celle.dataset.dato;
      visDagPanel(dato, perDag[dato] || []);
    });
  });
}

// ---- Ukevisning ----
async function renderUke() {
  const dag = kursor.getDay();
  const diff = (dag + 6) % 7;

  const mandag = new Date(kursor);
  mandag.setDate(kursor.getDate() - diff);

  const sondag = new Date(mandag);
  sondag.setDate(mandag.getDate() + 6);

  const fraDato = mandag.toISOString().slice(0, 10);
  const tilDato = sondag.toISOString().slice(0, 10);

  document.getElementById('periode-label').textContent = `${formatDato(fraDato)} – ${formatDato(tilDato)}`;

  const maaltider = await window.matlogg.hentMaaltider({ fra: fraDato, til: tilDato });

  const perDag = {};
  maaltider.forEach(m => {
    if (!perDag[m.dato]) perDag[m.dato] = [];
    perDag[m.dato].push(m);
  });

  const idagStr = idag();
  let html = '<div class="uke-liste">';

  for (let i = 0; i < 7; i++) {
    const d = new Date(mandag);
    d.setDate(mandag.getDate() + i);

    const datoStr = d.toISOString().slice(0, 10);
    const maal = perDag[datoStr] || [];
    const harData = maal.length > 0;
    const erIdag = datoStr === idagStr;

    let klasse = 'uke-dag-rad';
    if (harData) klasse += ' har-data';
    if (erIdag) klasse += ' i-dag';

    const dagNavn = norskDagLang(i);
    const [, mnd, dagNum] = datoStr.split('-');
    const label = `${dagNavn} ${parseInt(dagNum)}.${mnd}`;

    let chips = '';

    if (maal.length === 0) {
      chips = '<span class="ingen-chip">Ingen måltider</span>';
    } else {
      maal.forEach(m => {
        const { navn, beskrivelse } = hentTekst(m);

        chips += `
          <span class="maaltid-chip">
            ${escHtml(m.tidspunkt)} · ${escHtml(navn)}
            ${beskrivelse ? ` – ${escHtml(beskrivelse)}` : ''}
          </span>
        `;
      });
    }

    html += `
      <div class="${klasse}" data-dato="${datoStr}">
        <div class="uke-dag-label">${label}</div>
        <div class="uke-dag-maaltider">${chips}</div>
      </div>
    `;
  }

  html += '</div>';
  document.getElementById('kalender-innhold').innerHTML = html;

  document.querySelectorAll('.uke-dag-rad.har-data').forEach(rad => {
    rad.addEventListener('click', () => {
      const dato = rad.dataset.dato;
      visDagPanel(dato, perDag[dato] || []);
    });
  });
}

// ---- Årsvisning ----
async function renderAar() {
  const aar = kursor.getFullYear();

  document.getElementById('periode-label').textContent = `${aar}`;

  const fraDato = `${aar}-01-01`;
  const tilDato = `${aar}-12-31`;

  const maaltider = await window.matlogg.hentMaaltider({ fra: fraDato, til: tilDato });

  const harData = new Set(maaltider.map(m => m.dato));
  const idagStr = idag();

  let html = '<div class="aar-grid">';

  for (let maaned = 0; maaned < 12; maaned++) {
    const sisteDag = new Date(aar, maaned + 1, 0).getDate();
    const forsteDagUkedag = new Date(aar, maaned, 1).getDay();
    const offset = (forsteDagUkedag + 6) % 7;

    html += `
      <div class="mini-maaned">
        <div class="mini-maaned-tittel">${norskMaaned(maaned)}</div>
        <div class="mini-grid">
    `;

    for (let blank = 0; blank < offset; blank++) {
      html += '<div class="mini-dag tom"></div>';
    }

    for (let d = 1; d <= sisteDag; d++) {
      const datoStr = `${aar}-${String(maaned + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;

      let klasse = 'mini-dag';

      if (datoStr === idagStr) klasse += ' i-dag';
      else if (harData.has(datoStr)) klasse += ' har-data';

      html += `<div class="${klasse}" title="${formatDato(datoStr)}"></div>`;
    }

    html += '</div></div>';
  }

  html += '</div>';
  document.getElementById('kalender-innhold').innerHTML = html;
}

// ---- Dag-panel ----
function visDagPanel(dato, maaltider) {
  const panel = document.getElementById('dag-panel');
  const liste = document.getElementById('dag-panel-liste');

  document.getElementById('dag-panel-tittel').textContent = formatDato(dato);
  liste.innerHTML = '';

  if (!maaltider.length) {
    liste.innerHTML = '<li style="color:var(--text-muted);font-size:13px;font-style:italic">Ingen måltider</li>';
  } else {
    maaltider.forEach(m => {
      const { navn, beskrivelse } = hentTekst(m);

      const li = document.createElement('li');
      li.innerHTML = `
        <span class="pt">${escHtml(m.tidspunkt)}</span>
        <span class="pb">
          ${escHtml(navn)}
          ${beskrivelse ? `<br><small>${escHtml(beskrivelse)}</small>` : ''}
        </span>
      `;

      liste.appendChild(li);
    });
  }

  panel.classList.remove('skjult');
}

document.getElementById('lukk-dag-panel').addEventListener('click', () => {
  document.getElementById('dag-panel').classList.add('skjult');
});

// ---- Init ----
settDatoLabel();
lastDagensListe();

setInterval(() => {
  tidInput.value = tidNaa();
}, 60000);