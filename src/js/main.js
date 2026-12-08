import { getSecondRoundEligibility, hasArgentinaFirstRoundVictory } from "./election.js";
import { simulateStateResults } from "./state-results.js";
import { getGovernorCandidates2026 } from "./governor-candidates-2026.js";
import { getFederalDeputyCandidates2026 } from "./federal-deputy-candidates-2026.js";
import { renderMunicipalMap } from "./municipal-maps.js";
import { renderPresidentialMunicipalMap } from "./municipal-maps.js";
import { renderArgentinaGeoMap } from "./argentina-maps.js";
(() => {
  "use strict";

  const state = {
    type: "presidencial",
    country: "BR",
    place: "Brasil",
    year: 2026,
    electorate: 100000,
    turnout: 0.82,
    parties: [
      { id: "preset-pt", name: "Partido dos Trabalhadores", acronym: "PT", color: "#e32636" },
      { id: "preset-pl", name: "Partido Liberal", acronym: "PL", color: "#244a9b" },
      { id: "preset-missao", name: "Missão", acronym: "MISSÃO", color: "#f2c230" },
      { id: "preset-psd", name: "Partido Social Democrático", acronym: "PSD", color: "#168a54" },
      { id: "preset-avante", name: "Avante", acronym: "AVANTE", color: "#1687b8" },
      { id: "preset-novo", name: "Partido Novo", acronym: "NOVO", color: "#f28c28" },
      { id: "preset-dc", name: "Democracia Cristã", acronym: "DC", color: "#2855a6" },
      { id: "preset-up", name: "Unidade Popular", acronym: "UP", color: "#d52b2b" },
      { id: "preset-pstu", name: "Partido Socialista dos Trabalhadores Unificado", acronym: "PSTU", color: "#b51f2b" },
      { id: "preset-pcb", name: "Partido Comunista Brasileiro", acronym: "PCB", color: "#b82c2c" },
      { id: "preset-pco", name: "Partido da Causa Operária", acronym: "PCO", color: "#c62828" },
      { id: "preset-democrata", name: "Democrata", acronym: "DEMOCRATA", color: "#5b6f91" }
    ],
    candidates: [
      { id: "preset-lula", name: "Luiz Inácio Lula da Silva", partyId: "preset-pt", ballotNumber: "13", platform: "Educação e saúde" },
      { id: "preset-flavio", name: "Flávio Bolsonaro", partyId: "preset-pl", ballotNumber: "22", platform: "Segurança pública" },
      { id: "preset-renan", name: "Renan Santos", partyId: "preset-missao", platform: "Emprego e economia" },
      { id: "preset-caiado", name: "Ronaldo Caiado", partyId: "preset-psd", platform: "Emprego e economia" },
      { id: "preset-augusto-cury", name: "Augusto Cury", partyId: "preset-avante", ballotNumber: "70", platform: "Terceira via; propostas a definir" },
      { id: "preset-zema", name: "Romeu Zema", partyId: "preset-novo", ballotNumber: "30", platform: "Propostas a definir" },
      { id: "preset-clariana", name: "Clariana Barão", partyId: "preset-dc", ballotNumber: "27", platform: "Propostas a definir" },
      { id: "preset-samara", name: "Samara Martins", partyId: "preset-up", ballotNumber: "80", platform: "Movimentos sociais e pautas de esquerda" },
      { id: "preset-hertz", name: "Hertz Dias", partyId: "preset-pstu", ballotNumber: "16", platform: "Propostas socialistas" },
      { id: "preset-edmilson", name: "Edmilson Costa", partyId: "preset-pcb", ballotNumber: "21", platform: "Propostas comunistas" },
      { id: "preset-rui", name: "Rui Costa Pimenta", partyId: "preset-pco", ballotNumber: "29", platform: "Causa operária" },
      { id: "preset-wilson", name: "Wilson Grassi", partyId: "preset-democrata", ballotNumber: "35", platform: "Bem-estar e defesa dos animais" }
    ],
    countingStarted: false,
    percent: 0,
    votes: {},
    finalVotes: {},
    debateDone: false,
    catalogMode: true,
    round: 1,
    roundCandidates: null,
    firstRoundResults: null,
    stateMapResults: [],
    chartCandidates: [],
    chartHistory: []
  };

  const $ = id => document.getElementById(id);
  let stateMapGeoPromise = null;
  let argentinaGeoPromise = null;
  const escapeHtml = value => String(value).replace(/[&<>"']/g, char => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  }[char]));

  function toast(message) {
    const el = $("toast");
    if (!el) return;
    el.textContent = message;
    el.classList.add("show");
    clearTimeout(toast.timer);
    toast.timer = setTimeout(() => el.classList.remove("show"), 2400);
  }

  function showView(id) {
    document.querySelectorAll(".view").forEach(el => el.classList.toggle("active", el.id === id));
    document.querySelectorAll(".tab").forEach(el => el.classList.toggle("active", el.dataset.view === id));
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function resetCounting(silent = true, newElection = false) {
    state.countingStarted = false;
    if (newElection) {
      state.round = 1;
      state.roundCandidates = null;
      state.firstRoundResults = null;
      state.stateMapResults = [];
      state.debateDone = false;
      if ($("runDebate")) $("runDebate").textContent = "Iniciar rodada de debate →";
      if ($("stateMapRoundLabel")) $("stateMapRoundLabel").textContent = "MAPA · 1º TURNO";
      renderStateMap();
    }
    state.percent = 0;
    state.votes = {};
    state.finalVotes = {};
    state.chartCandidates = [];
    state.chartHistory = [];
    renderApurationChart();
    const secondRoundButton = $("startSecondRound");
    if (secondRoundButton) { secondRoundButton.hidden = true; secondRoundButton.disabled = true; }
    if ($("roundMessage")) $("roundMessage").textContent = "A eleição começa no 1º turno. A possibilidade de 2º turno será avaliada ao fim da apuração.";

    if ($("percentCounted")) $("percentCounted").textContent = "0%";
    if ($("progressBar")) $("progressBar").style.width = "0%";
    if ($("startCount")) {
      $("startCount").disabled = false;
      $("startCount").textContent = state.round === 2 ? "Iniciar apuração do 2º turno" : "Iniciar apuração fictícia";
    }
    if ($("nextBatch")) $("nextBatch").disabled = true;
    if ($("resetCount")) $("resetCount").disabled = true;
    if ($("countingTitle")) $("countingTitle").textContent = "Aguardando início";
    if ($("countingSubtitle")) $("countingSubtitle").textContent = "Configure a eleição e cadastre candidatos.";
    if ($("resultsList")) $("resultsList").innerHTML = '<p class="empty">A apuração ainda não começou.</p>';
    if (!silent) toast("Apuração reiniciada.");
  }

  // Distribui uma quantidade inteira e garante que a soma seja exatamente total.
  function allocateVotes(total, weights) {
    const safeWeights = weights.map(weight => Math.max(0, Number(weight) || 0));
    const weightSum = safeWeights.reduce((sum, weight) => sum + weight, 0);
    if (total <= 0 || !safeWeights.length) return safeWeights.map(() => 0);

    const quotas = safeWeights.map(weight => weightSum > 0 ? total * weight / weightSum : total / safeWeights.length);
    const allocated = quotas.map(Math.floor);
    let remaining = total - allocated.reduce((sum, votes) => sum + votes, 0);
    const order = quotas.map((quota, index) => ({ index, fraction: quota - allocated[index] }))
      .sort((a, b) => b.fraction - a.fraction);

    for (let i = 0; i < remaining; i++) allocated[order[i % order.length].index]++;
    return allocated;
  }

  // Distribui um lote com variação entre etapas, sem ultrapassar o total final de cada candidato.
  function allocateCappedVotes(total, capacities, weights) {
    const allocated = capacities.map(() => 0);
    let remaining = total;

    while (remaining > 0) {
      const active = capacities.map((capacity, index) => index)
        .filter(index => allocated[index] < capacities[index]);
      if (!active.length) break;

      const proposals = allocateVotes(
        remaining,
        active.map(index => Math.max(0.0001, weights[index]))
      );
      let distributed = 0;
      active.forEach((index, position) => {
        const amount = Math.min(proposals[position], capacities[index] - allocated[index]);
        allocated[index] += amount;
        distributed += amount;
      });

      if (distributed === 0) {
        active.forEach(index => {
          if (remaining > 0 && allocated[index] < capacities[index]) {
            allocated[index]++;
            remaining--;
          }
        });
      } else {
        remaining -= distributed;
      }
    }

    return allocated;
  }

  document.querySelectorAll(".tab").forEach(button => {
    button.addEventListener("click", () => showView(button.dataset.view));
  });
  document.querySelectorAll("[data-goto]").forEach(button => {
    button.addEventListener("click", () => showView(button.dataset.goto));
  });

  $("country").addEventListener("change", () => {
    const isArgentina = $("country").value === "AR";
    const presidential = document.querySelector('input[name="electionType"][value="presidencial"]');
    document.querySelectorAll('input[name="electionType"]').forEach(input => {
      input.disabled = isArgentina && input.value !== "presidencial";
    });
    if (isArgentina && presidential) presidential.checked = true;
    state.country = isArgentina ? "AR" : "BR";
    state.type = "presidencial";
    $("placeName").value = isArgentina ? "Argentina" : "Brasil";
    $("placeName").disabled = isArgentina;
    if (isArgentina) {
      loadArgentina2027Preset();
      $("candidateContextNote").textContent = "Argentina · referência para as eleições legislativas de 2027. Os nomes são líderes/representantes partidários informados até agora, não candidaturas presidenciais confirmadas. Cadeiras listadas são da eleição anterior; resultados da simulação são fictícios.";
    } else {
      loadPresidential2026Preset();
      $("candidateContextNote").textContent = "Participantes pré-carregados para a simulação presidencial de 2026. Esta seleção é para o jogo, não uma confirmação de candidaturas oficialmente registradas.";
    }
    state.catalogMode = true;
    resetCounting(true, true);
    renderPeople();
    document.querySelector('.tab[data-view="stateMap"]').hidden = isArgentina;
    document.querySelector('.tab[data-view="municipalMap"]').hidden = false;
    document.querySelector('.tab[data-view="municipalMap"]').textContent = isArgentina
      ? "06 · Mapa por província"
      : "06 · Mapa municipal";
    const mapIntro = document.querySelector("#municipalMap .map-intro");
    if (mapIntro) mapIntro.textContent = isArgentina
      ? "Mapa das 23 províncias argentinas e da Cidade Autônoma de Buenos Aires (CABA). As cores indicam o partido/candidato mais votado em cada unidade na simulação."
      : "No modo presidencial, o mapa reúne os municípios dos 26 estados e do Distrito Federal. No modo governador, mostra o estado selecionado. As cores indicam o vencedor fictício em cada município; selecione uma área para consultar os votos simulados.";
    const mapSource = document.querySelector("#municipalMap .map-source");
    if (mapSource) mapSource.textContent = isArgentina
      ? "Geometria: Servicio de Normalización de Datos Geográficos de Argentina (GeoRef). Resultados fictícios do URNA."
      : "Malha municipal: IBGE · API de Malhas Territoriais · qualidade mínima. Votos simulados.";
    if (isArgentina) showView("municipalMap");
  });

  document.querySelectorAll('input[name="electionType"]').forEach(input => {
    input.addEventListener("change", () => {
      state.type = input.value;
      const choiceRow = document.querySelector(".choice-row");
      if (choiceRow) choiceRow.setAttribute("aria-label", input.value);
      const placeLabel = $("placeLabel");
      if (placeLabel) placeLabel.firstChild.textContent = input.value === "governador" ? "Estado da disputa" : input.value === "municipal" ? "Nome da cidade" : input.value === "deputado-federal" ? "Abrangência da disputa" : "Nome do país";
      if (input.value === "deputado-federal") $("placeName").value = "Brasil";
      $("placeName").disabled = input.value === "deputado-federal";
      const note = $("candidateContextNote");
      if (note) note.textContent = input.value === "governador" ? "Modo governador: o catálogo de 2026 carrega automaticamente os candidatos de 17 estados/DF. Os resultados são fictícios." : input.value === "municipal" ? "Modo municipal: cadastre os candidatos da cidade escolhida. O catálogo presidencial não será reutilizado." : input.value === "deputado-federal" ? "Catálogo de 705 candidatos carregado em uma única lista nacional, sem separação por estado. Dados da lista enviada; resultados fictícios." : "Participantes pré-carregados para a simulação presidencial de 2026. Esta seleção é para o jogo, não uma confirmação de candidaturas oficialmente registradas."; 
    });
  });

  function loadPresidential2026Preset() {
    state.parties = [
      { id: "preset-pt", name: "Partido dos Trabalhadores", acronym: "PT", color: "#e32636" },
      { id: "preset-pl", name: "Partido Liberal", acronym: "PL", color: "#244a9b" },
      { id: "preset-missao", name: "Missão", acronym: "MISSÃO", color: "#f2c230" },
      { id: "preset-psd", name: "Partido Social Democrático", acronym: "PSD", color: "#168a54" },
      { id: "preset-avante", name: "Avante", acronym: "AVANTE", color: "#1687b8" },
      { id: "preset-novo", name: "Partido Novo", acronym: "NOVO", color: "#f28c28" },
      { id: "preset-dc", name: "Democracia Cristã", acronym: "DC", color: "#2855a6" },
      { id: "preset-up", name: "Unidade Popular", acronym: "UP", color: "#d52b2b" },
      { id: "preset-pstu", name: "Partido Socialista dos Trabalhadores Unificado", acronym: "PSTU", color: "#b51f2b" },
      { id: "preset-pcb", name: "Partido Comunista Brasileiro", acronym: "PCB", color: "#b82c2c" },
      { id: "preset-pco", name: "Partido da Causa Operária", acronym: "PCO", color: "#c62828" },
      { id: "preset-democrata", name: "Democrata", acronym: "DEMOCRATA", color: "#5b6f91" }
    ];
    state.candidates = [
      { id: "preset-lula", name: "Luiz Inácio Lula da Silva", partyId: "preset-pt", ballotNumber: "13", platform: "Educação e saúde" },
      { id: "preset-flavio", name: "Flávio Bolsonaro", partyId: "preset-pl", ballotNumber: "22", platform: "Segurança pública" },
      { id: "preset-renan", name: "Renan Santos", partyId: "preset-missao", platform: "Emprego e economia" },
      { id: "preset-caiado", name: "Ronaldo Caiado", partyId: "preset-psd", platform: "Emprego e economia" },
      { id: "preset-augusto-cury", name: "Augusto Cury", partyId: "preset-avante", ballotNumber: "70", platform: "Terceira via; propostas a definir" },
      { id: "preset-zema", name: "Romeu Zema", partyId: "preset-novo", ballotNumber: "30", platform: "Propostas a definir" },
      { id: "preset-clariana", name: "Clariana Barão", partyId: "preset-dc", ballotNumber: "27", platform: "Propostas a definir" },
      { id: "preset-samara", name: "Samara Martins", partyId: "preset-up", ballotNumber: "80", platform: "Movimentos sociais e pautas de esquerda" },
      { id: "preset-hertz", name: "Hertz Dias", partyId: "preset-pstu", ballotNumber: "16", platform: "Propostas socialistas" },
      { id: "preset-edmilson", name: "Edmilson Costa", partyId: "preset-pcb", ballotNumber: "21", platform: "Propostas comunistas" },
      { id: "preset-rui", name: "Rui Costa Pimenta", partyId: "preset-pco", ballotNumber: "29", platform: "Causa operária" },
      { id: "preset-wilson", name: "Wilson Grassi", partyId: "preset-democrata", ballotNumber: "35", platform: "Bem-estar e defesa dos animais" }
    ];
  }

  function loadArgentina2027Preset() {
    const parties = [
      { id: "ar-lla", name: "La Libertad Avanza", acronym: "LLA", color: "#7b4bd1", seats: 64 },
      { id: "ar-fuerza-patria", name: "Fuerza Patria", acronym: "FP", color: "#2876c7", seats: 47 },
      { id: "ar-pu", name: "Provincias Unidas", acronym: "PU", color: "#279b87", seats: 8 },
      { id: "ar-fit-unidad", name: "Frente de Izquierda y de Trabajadores - Unidad", acronym: "FIT-U", color: "#c83d3d", seats: 3 },
      { id: "ar-innovacion", name: "Innovación Federal", acronym: "IF", color: "#d49b35", seats: 2 },
      { id: "ar-defendamos", name: "Defendamos Córdoba", acronym: "DC", color: "#6c8eae", seats: 1 },
      { id: "ar-san-juan", name: "Por San Juan", acronym: "PSJ", color: "#3b9a62", seats: 1 },
      { id: "ar-neuquinidad", name: "La Neuquinidad", acronym: "LN", color: "#8a7b65", seats: 0 }
    ];
    state.parties = parties;
    state.candidates = [
      { id: "ar-milei", name: "Javier Milei", partyId: "ar-lla", platform: "Líder partidário informado; 64 cadeiras na referência da eleição anterior" },
      { id: "ar-kicillof", name: "Axel Kicillof", partyId: "ar-fuerza-patria", platform: "Líder partidário informado; 47 cadeiras na referência da eleição anterior" },
      { id: "ar-schiaretti", name: "Juan Schiaretti", partyId: "ar-pu", platform: "Líder partidário informado; 8 cadeiras na referência da eleição anterior" },
      { id: "ar-bregman", name: "Myriam Bregman", partyId: "ar-fit-unidad", platform: "Líder partidária informada; 3 cadeiras na referência da eleição anterior" },
      { id: "ar-calletti", name: "Pamela Calletti", partyId: "ar-innovacion", platform: "Líder partidária informada; 2 cadeiras na referência da eleição anterior" },
      { id: "ar-dela-sota", name: "Natalia de la Sota", partyId: "ar-defendamos", platform: "Líder partidária informada; 1 cadeira na referência da eleição anterior" },
      { id: "ar-martin", name: "Fabián Martín", partyId: "ar-san-juan", platform: "Líder partidário informado; 1 cadeira na referência da eleição anterior" }
    ];
  }

  let abroadMap = null;
  let abroadCountriesLayer = null;
  let abroadCountryNames = [];

  function initAbroadMap() {
    const container = $("abroadWorldMap");
    if (!container || !window.L || abroadMap) return;
    abroadMap = L.map(container, {
      zoomControl: true,
      scrollWheelZoom: false,
      worldCopyJump: true,
      minZoom: 1,
      maxZoom: 6
    }).setView([18, 5], 1.35);

    const aliases = {
      "United States of America": "Estados Unidos",
      "United States": "Estados Unidos",
      "United Kingdom": "Reino Unido",
      "Russian Federation": "Rússia",
      "South Korea": "Coreia do Sul",
      "North Korea": "Coreia do Norte",
      "Türkiye": "Turquia",
      "Czechia": "Tchéquia",
      "Ivory Coast": "Costa do Marfim",
      "Côte d'Ivoire": "Costa do Marfim"
    };
    const displayName = feature => {
      const properties = feature.properties || {};
      const name = properties.ADMIN || properties.name || properties.NAME || "País";
      return aliases[name] || name;
    };
    const styleCountry = feature => ({
      color: "#526783",
      weight: 0.7,
      opacity: 0.9,
      fillColor: "#3f91e8",
      fillOpacity: 0.82
    });
    fetch("https://raw.githubusercontent.com/datasets/geo-countries/master/data/countries.geojson")
      .then(response => {
  if (!response.ok) throw new Error("Falha ao carregar os países");
  return response.json();
      })
      .then(geojson => {
  abroadCountryNames = [...new Set(geojson.features.map(displayName))].sort((a, b) => a.localeCompare(b, "pt-BR"));
  abroadCountriesLayer = L.geoJSON(geojson, {
    style: styleCountry,
    onEachFeature: (feature, layer) => {
      const name = displayName(feature);
      layer.bindTooltip(name, { sticky: true, direction: "top" });
      layer.on({
        mouseover: event => event.target.setStyle({ weight: 1.5, color: "#e8f3ff", fillOpacity: 1 }),
        mouseout: () => layer.setStyle(styleCountry(feature)),
        click: () => {
          $("abroadMapStatus").textContent = name + " — participa da simulação junto com todos os demais países.";
        }
      });
    }
  }).addTo(abroadMap);
  $("abroadMapStatus").textContent = abroadCountryNames.length + " países e territórios carregados. Todos participam automaticamente da simulação.";
  abroadMap.fitWorld();
      })
      .catch(() => {
  $("abroadMapStatus").textContent = "Não foi possível carregar o mapa. Verifique a conexão e recarregue a página.";
      });

    document.querySelector('[data-view="abroadVoting"]')?.addEventListener("click", () => {
      requestAnimationFrame(() => abroadMap && abroadMap.invalidateSize());
    });
  }

  function runAbroadVoting() {
    if (state.type !== "presidencial") {
      toast("O voto no exterior está disponível somente no modo presidencial.");
      return;
    }
    if (!state.candidates.length) {
      toast("Cadastre candidatos antes de simular a votação.");
      return;
    }
    const countries = abroadCountryNames;
    if (!countries.length) {
      toast("O mapa ainda está carregando. Aguarde alguns segundos e tente novamente.");
      return;
    }
    const requestedTotal = Math.min(5000000, Math.max(1000, Number($("abroadElectorate").value) || 500000));
    const electorateByCountry = allocateVotes(requestedTotal, countries.map(() => 1));
    const totals = Object.fromEntries(state.candidates.map(candidate => [candidate.id, 0]));
    const rows = countries.map((country, index) => {
      const electorate = electorateByCountry[index];
      const turnout = 0.55 + Math.random() * 0.35;
      const validVotes = Math.floor(electorate * turnout);
      const weights = state.candidates.map(() => 0.2 + Math.random());
      const votes = allocateVotes(validVotes, weights);
      const results = state.candidates.map((candidate, candidateIndex) => {
  const count = votes[candidateIndex];
  totals[candidate.id] += count;
  const party = state.parties.find(item => item.id === candidate.partyId);
  return { name: candidate.name, party: party ? party.acronym : "IND", votes: count, percent: validVotes ? count / validVotes * 100 : 0 };
      }).sort((a, b) => b.votes - a.votes);
      return { country, electorate, validVotes, results };
    });
    const totalVotes = Object.values(totals).reduce((sum, value) => sum + value, 0);
    const overall = state.candidates.map(candidate => {
      const party = state.parties.find(item => item.id === candidate.partyId);
      const votes = totals[candidate.id] || 0;
      return { name: candidate.name, party: party ? party.acronym : "IND", votes, percent: totalVotes ? votes / totalVotes * 100 : 0 };
    }).sort((a, b) => b.votes - a.votes);
    $("abroadSummary").innerHTML = '<div class="abroad-summary-grid"><div class="municipal-summary-card"><strong>' + totalVotes.toLocaleString("pt-BR") + '</strong><span>VOTOS VÁLIDOS SIMULADOS</span></div><div class="municipal-summary-card"><strong>' + countries.length + '</strong><span>PAÍSES INCLUÍDOS</span></div><div class="municipal-summary-card"><strong>' + (overall[0]?.name || "—") + '</strong><span>MAIS VOTADO NO EXTERIOR</span></div></div><h3 class="municipal-summary-heading">Totalização mundial no exterior</h3>' + overall.map(item => '<div class="abroad-result-row"><span><strong>' + escapeHtml(item.name) + '</strong><small>' + escapeHtml(item.party) + '</small></span><b>' + item.votes.toLocaleString("pt-BR") + ' · ' + item.percent.toFixed(1).replace(".", ",") + '%</b></div>').join("");
    $("abroadCountryCount").textContent = countries.length + (countries.length === 1 ? " país" : " países");
    $("abroadResults").innerHTML = rows.map(row => '<details class="abroad-country"><summary><strong>' + escapeHtml(row.country) + '</strong><span>' + row.validVotes.toLocaleString("pt-BR") + ' votos válidos</span></summary>' + row.results.map(item => '<div class="abroad-result-row"><span>' + escapeHtml(item.name) + '<small>' + escapeHtml(item.party) + '</small></span><b>' + item.votes.toLocaleString("pt-BR") + ' · ' + item.percent.toFixed(1).replace(".", ",") + '%</b></div>').join("") + '</details>').join("");
    toast("Votação no exterior simulada!");
  }

  initAbroadMap();
  $("runAbroadCount").addEventListener("click", runAbroadVoting);
  document.querySelectorAll('input[name="electionType"]').forEach(input => {
    input.addEventListener("change", () => {
      $("runAbroadCount").disabled = input.value !== "presidencial";
      $("abroadSummary").innerHTML = input.value === "presidencial" ? '<p class="empty">Configure os países e inicie a simulação para ver os resultados.</p>' : '<p class="empty">Este módulo funciona apenas para eleições presidenciais.</p>';
    });
  });



  $("saveElection").addEventListener("click", () => {
    const checkedInput = document.querySelector('input[name="electionType"]:checked');
    state.country = $("country").value;
    state.type = state.country === "AR" ? "presidencial" : (checkedInput ? checkedInput.value : "municipal");
    state.place = state.country === "AR" ? "Argentina" : ($("placeName").value.trim() || "Local fictício");
    state.year = Math.min(2100, Math.max(2026, Number($("electionYear").value) || 2028));
    state.electorate = Math.min(10000000, Math.max(1000, Number($("electorate").value) || 100000));
    state.turnout = Math.min(1, Math.max(0, Number($("turnout").value) || 0.82));

    if (state.country === "AR") {
      state.place = "Argentina";
      // Preserve the current participant list when saving. Load defaults only
      // if the Argentina preset has not been populated yet.
      if (!state.parties.length || !state.candidates.length) {
        loadArgentina2027Preset();
        state.catalogMode = true;
      }
      $("candidateContextNote").textContent = "Argentina · referência para as eleições legislativas de 2027. Os nomes são líderes/representantes partidários informados até agora, não candidaturas presidenciais confirmadas. Cadeiras listadas são da eleição anterior; resultados da simulação são fictícios.";
      renderPeople();
    } else if (state.catalogMode) {
      if (state.type === "presidencial" && state.year === 2026) {

  loadPresidential2026Preset();
      } else if (state.type === "deputado-federal" && state.year === 2026) {
        state.place = "Brasil";
        const federalCatalog = getFederalDeputyCandidates2026();
        state.parties = federalCatalog.parties;
        state.candidates = federalCatalog.candidates;
      } else if (state.type === "governador" && state.year === 2026) {
        const governorCatalog = getGovernorCandidates2026(state.place);
        if (governorCatalog) {
          state.place = governorCatalog.uf;
          state.parties = governorCatalog.parties;
          state.candidates = governorCatalog.candidates;
        } else {
          state.parties = [];
          state.candidates = [];
          toast("Catálogo automático disponível para 17 estados/DF. Informe a UF ou o nome do estado.");
        }
      } else {
        // Catálogos estaduais e municipais são específicos da região escolhida.
        state.parties = [];
        state.candidates = [];
      }
      renderPeople();
    }

    state.round = 1;
    $("runDebate").textContent = "Iniciar rodada de debate →";
    state.roundCandidates = null;
    state.firstRoundResults = null;
    state.stateMapResults = [];
    $("stateMapRoundLabel").textContent = "MAPA · 1º TURNO";
    renderStateMap();
    resetCounting(true);
    const electionLabel = state.type === "municipal" ? "municipal" : state.type === "governador" ? "para governador" : state.type === "deputado-federal" ? "para deputado federal" : "presidencial";
    $("setupMessage").textContent = "Eleição " + electionLabel +
      " configurada para " + state.place + ", " + state.year + ". Tudo pronto para montar a disputa.";
    $("countingTitle").textContent = "Eleição de " + state.year + " · " + state.place;
    $("countingSubtitle").textContent = state.electorate.toLocaleString("pt-BR") +
      " eleitores cadastrados na simulação.";
    $("turnoutStat").textContent = Math.round(state.turnout * 100) + "%";
    if (state.type === "municipal" && state.year === 2020) {
      $("setupMessage").textContent = "Eleição municipal de 2020 selecionada. As candidaturas reais dependem do município; escolha a cidade e carregue os participantes correspondentes antes de iniciar.";
    } else if (state.country === "AR") {
      $("setupMessage").textContent = "Eleição presidencial da Argentina configurada. Cadastre partidos e pelo menos dois candidatos fictícios para iniciar a simulação.";
    } else if (state.type === "presidencial" && state.year === 2026) {
      $("setupMessage").textContent = "Catálogo presidencial de 2026 carregado para simulação. Os nomes pré-cadastrados não significam confirmação de registro oficial no TSE.";
    }
    toast("Configuração salva!");
  });

  function renderApurationChart() {
    const container = $("apurationChart");
    if (!container) return;
    if (!state.countingStarted || !state.chartCandidates.length || !state.chartHistory.length) {
      container.innerHTML = '<p class="empty">O gráfico aparecerá quando a apuração começar.</p>';
      return;
    }

    const width = 760, height = 310;
    const left = 58, right = 710, top = 24, bottom = 248;
    const x = percent => left + (percent / 100) * (right - left);
    const y = percent => bottom - (percent / 100) * (bottom - top);
    const grid = [0, 25, 50, 75, 100].map(value =>
      '<line class="chart-grid" x1="' + left + '" y1="' + y(value) +
      '" x2="' + right + '" y2="' + y(value) + '"></line>' +
      '<text class="chart-axis-label" x="' + (left - 12) + '" y="' + (y(value) + 4) +
      '" text-anchor="end">' + value + '%</text>'
    ).join("");
    const ticks = [0, 25, 50, 75, 100].map(value =>
      '<text class="chart-axis-label" x="' + x(value) + '" y="' + (bottom + 23) +
      '" text-anchor="middle">' + value + '%</text>'
    ).join("");
    const lines = state.chartCandidates.map((candidate, index) => {
      const party = state.parties.find(item => item.id === candidate.partyId);
      const color = party ? party.color : (index ? "#f16b78" : "#6da2ff");
      const points = state.chartHistory.map(point =>
        x(point.percent).toFixed(1) + "," + y(point.shares[candidate.id] || 0).toFixed(1)
      ).join(" ");
      const latest = state.chartHistory[state.chartHistory.length - 1];
      const latestShare = latest.shares[candidate.id] || 0;
      return '<polyline class="chart-line" points="' + points + '" stroke="' + color + '"></polyline>' +
        '<circle cx="' + x(latest.percent) + '" cy="' + y(latestShare) +
        '" r="5" fill="' + color + '" class="chart-point"></circle>' +
        '<text class="chart-end-label" x="' + (x(latest.percent) + 10) + '" y="' +
        (y(latestShare) + (index ? 15 : -9)) + '" fill="' + color + '">' +
        escapeHtml(candidate.name.length > 22 ? candidate.name.slice(0, 20) + "…" : candidate.name) +
        ' · ' + latestShare.toFixed(1).replace(".", ",") + '%</text>';
    }).join("");
    const legend = state.chartCandidates.map((candidate, index) => {
      const party = state.parties.find(item => item.id === candidate.partyId);
      const color = party ? party.color : (index ? "#f16b78" : "#6da2ff");
      return '<span class="chart-legend-item"><i style="background:' + color + '"></i>' +
        escapeHtml(candidate.name) + '</span>';
    }).join("");

    container.innerHTML = '<div class="chart-meta"><span>Participação nos votos apurados</span>' +
      '<strong>' + state.percent + '% das seções</strong></div>' +
      '<svg class="apuration-svg" viewBox="0 0 ' + width + ' ' + height +
      '" role="img" aria-label="Gráfico da evolução percentual dos dois candidatos mais votados na simulação">' +
      grid + ticks + '<line class="chart-axis" x1="' + left + '" y1="' + top +
      '" x2="' + left + '" y2="' + bottom + '"></line>' +
      '<line class="chart-axis" x1="' + left + '" y1="' + bottom +
      '" x2="' + right + '" y2="' + bottom + '"></line>' + lines +
      '<text class="chart-axis-title" x="' + ((left + right) / 2) + '" y="' + (height - 8) +
      '" text-anchor="middle">Seções apuradas</text></svg>' +
      '<div class="chart-legend">' + legend + '</div>';
  }

  $("partyForm").addEventListener("submit", event => {
    event.preventDefault();
    const name = $("partyName").value.trim();
    const acronym = $("partyAcronym").value.trim().toUpperCase();

    if (!name || !acronym) {
      toast("Preencha o nome e a sigla do partido.");
      return;
    }
    if (state.parties.some(p => p.acronym === acronym)) {
      toast("Essa sigla já está sendo usada.");
      return;
    }

    state.catalogMode = false;
    state.parties.push({
      id: crypto.randomUUID(),
      name,
      acronym,
      color: $("partyColor").value
    });
    $("partyForm").reset();
    $("partyColor").value = "#3978e8";
    renderPeople();
    toast("Partido criado!");
  });

  $("candidateForm").addEventListener("submit", event => {
    event.preventDefault();
    const name = $("candidateName").value.trim();
    const partyId = $("candidateParty").value;

    if (!partyId) {
      toast("Crie ou selecione um partido primeiro.");
      return;
    }
    if (!name) {
      toast("Digite o nome do candidato.");
      return;
    }
    if (state.candidates.some(c => c.name.toLocaleLowerCase() === name.toLocaleLowerCase())) {
      toast("Já existe um candidato com esse nome.");
      return;
    }

    state.catalogMode = false;
    state.candidates.push({
      id: crypto.randomUUID(),
      name,
      partyId,
      office: state.type === "governador" ? "governor" : state.type === "presidencial" ? "president" : state.type === "deputado-federal" ? "federal-deputy" : "mayor",
      region: state.type === "presidencial" ? "Brasil" : state.place,
      platform: $("candidatePlatform").value.trim() || "Sem propostas específicas."
    });
    $("candidateName").value = "";
    renderPeople();
    toast("Candidato registrado!");
  });

  function renderPeople() {
    const partySelect = $("candidateParty");
    const previous = partySelect.value;

    partySelect.innerHTML = state.parties.length
      ? state.parties.map(p => '<option value="' + p.id + '">' + escapeHtml(p.acronym) +
          " — " + escapeHtml(p.name) + "</option>").join("")
      : '<option value="">Crie um partido primeiro</option>';

    if (state.parties.some(p => p.id === previous)) partySelect.value = previous;

    $("partyListCount").textContent = state.parties.length;
    $("candidateListCount").textContent = state.candidates.length;
    $("partyCount").textContent = state.parties.length;
    $("candidateCount").textContent = state.candidates.length;

    $("partyList").innerHTML = state.parties.length
      ? state.parties.map(p => '<div class="party-card"><span class="color-dot" style="background:' + p.color +
          '"></span><div class="item-info"><strong>' + escapeHtml(p.acronym) + " · " + escapeHtml(p.name) +
          "</strong><small>" + state.candidates.filter(c => c.partyId === p.id).length +
          ' candidato(s)</small></div><button class="remove-btn" data-remove-party="' + p.id + '">Excluir</button></div>').join("")
      : '<p class="empty">Seus partidos aparecerão aqui.</p>';

    $("candidateList").innerHTML = state.candidates.length
      ? state.candidates.map(c => {
          const party = state.parties.find(p => p.id === c.partyId);
          return '<div class="candidate-card"><span class="color-dot" style="background:' +
            (party ? party.color : "#68758b") + '"></span><div class="item-info"><strong>' +
            escapeHtml(c.name) + "</strong><small>" +
            (c.ballotNumber ? "Nº " + escapeHtml(c.ballotNumber) + " · " : "") +
            escapeHtml(party ? party.acronym + " · " + party.name : "Sem partido") +
            (c.office === "governor" ? " · Governador · " + escapeHtml(c.region) : c.office === "mayor" ? " · Prefeito · " + escapeHtml(c.region) : c.office === "federal-deputy" ? " · Deputado federal" : "") +
            " · Proposta: " + escapeHtml(c.platform) +
            '</small></div><button class="remove-btn" data-remove-candidate="' + c.id + '">Excluir</button></div>';
        }).join("")
      : '<p class="empty">Seus candidatos aparecerão aqui.</p>';

    document.querySelectorAll("[data-remove-party]").forEach(button => {
      button.addEventListener("click", () => {
        const id = button.dataset.removeParty;
        if (state.candidates.some(c => c.partyId === id)) {
          toast("Remova os candidatos desse partido primeiro.");
          return;
        }
        state.catalogMode = false;
        state.parties = state.parties.filter(p => p.id !== id);
        renderPeople();
      });
    });

    document.querySelectorAll("[data-remove-candidate]").forEach(button => {
      button.addEventListener("click", () => {
        state.catalogMode = false;
        state.candidates = state.candidates.filter(c => c.id !== button.dataset.removeCandidate);
        resetCounting(true);
        renderPeople();
      });
    });
  }

  const talkingPoints = {
    "Educação e saúde": [
      "defende ampliar o acesso aos serviços públicos e avaliar resultados com transparência",
      "propõe priorizar a qualidade do atendimento e a formação de profissionais"
    ],
    "Emprego e economia": [
      "prioriza apoiar pequenos negócios, qualificação profissional e geração de oportunidades",
      "defende planejamento econômico, responsabilidade nos gastos e incentivo à inovação"
    ],
    "Segurança pública": [
      "propõe prevenção, integração de serviços e políticas baseadas em evidências",
      "prioriza iluminação, espaços públicos seguros e cooperação entre instituições"
    ],
    "Infraestrutura e transporte": [
      "defende manutenção, acessibilidade e transporte mais eficiente",
      "propõe planejar obras com metas públicas e ouvir as comunidades"
    ],
    "Meio ambiente": [
      "prioriza áreas verdes, prevenção de riscos e gestão responsável de resíduos",
      "defende ações ambientais com acompanhamento de resultados e participação popular"
    ]
  };

  $("runDebate").addEventListener("click", () => {
    const participants = getRoundCandidates();
    if (participants.length < 2) {
      toast("Cadastre pelo menos dois candidatos para o debate.");
      return;
    }

    const topic = $("debateTopic").value;
    const shuffled = [...participants].sort(() => Math.random() - 0.5);
    const speeches = shuffled.map(candidate => {
      const party = state.parties.find(p => p.id === candidate.partyId);
      const options = talkingPoints[topic] || talkingPoints["Educação e saúde"];
      const argument = options[Math.floor(Math.random() * options.length)];
      return '<article class="speech"><strong>' + escapeHtml(candidate.name) +
        ' <span style="color:' + (party ? party.color : "#8aa") + '">(' +
        escapeHtml(party ? party.acronym : "IND") + ")</span></strong><p>Sobre " +
        escapeHtml(topic.toLowerCase()) + ", " + argument + ". A proposta de campanha é " +
        escapeHtml(candidate.platform.toLowerCase()) +
        ", com prestação de contas à população.</p></article>";
    });

    const moments = [
      "O mediador interrompe para lembrar que cada candidato tem o mesmo tempo de resposta.",
      "Um candidato pede direito de resposta após uma crítica; o mediador concede uma réplica curta.",
      "Os dois candidatos apresentam propostas diferentes e precisam explicar como seriam financiadas.",
      "O mediador faz uma pergunta direta aos dois: qual seria a primeira medida do governo?",
      "Um candidato reconhece um ponto válido na fala do adversário, mas discorda da solução apresentada.",
      "O tempo termina durante uma resposta, e o mediador passa a palavra ao próximo candidato."
    ];
    const moment = moments[Math.floor(Math.random() * moments.length)];
    const roundLabel = state.round === 2 ? "Debate do 2º turno" : "Debate do 1º turno";
    const momentTitle = state.round === 2 ? "Momento decisivo do segundo debate" : "Momento do debate";
    $("debateResults").innerHTML =
      '<div class="speech"><strong>' + roundLabel + ' · ' + escapeHtml(topic) +
      '</strong><p>' + momentTitle + ': ' + moment + '</p></div>' + speeches.join("");

    state.debateDone = true;
    toast(roundLabel + " concluído!");
  });

  $("startCount").addEventListener("click", () => {
    if (getRoundCandidates().length < 2) {
      toast("Cadastre pelo menos dois candidatos para esta disputa antes da apuração.");
      showView("people");
      return;
    }

    state.countingStarted = true;
    state.percent = 0;
    const totalVotes = Math.round(state.electorate * state.turnout);
    const participants = getRoundCandidates();
    const weights = participants.map(candidate => {
      const party = state.parties.find(item => item.id === candidate.partyId);
      const acronym = party ? party.acronym.toUpperCase() : "";
      // Governador e deputado federal usam pesos neutros:
      // nenhum partido recebe vantagem automática na apuração.
      if (state.type === "governador" || state.type === "deputado-federal") {
        return 0.5 + Math.random();
      }
      // A preferência por PT e PL permanece somente nos modos gerais restantes.
      return (acronym === "PT" || acronym === "PL" ? 5 : 0.35) + Math.random() * (acronym === "PT" || acronym === "PL" ? 1.2 : 0.9);
    });
    const allocated = allocateVotes(totalVotes, weights);

    state.finalVotes = {};
    state.votes = {};
    participants.forEach((candidate, index) => {
      state.finalVotes[candidate.id] = allocated[index];
      state.votes[candidate.id] = 0;
    });
    state.chartCandidates = [...participants]
      .sort((a, b) => state.finalVotes[b.id] - state.finalVotes[a.id])
      .slice(0, 2);
    state.chartHistory = [{ percent: 0, shares: Object.fromEntries(state.chartCandidates.map(candidate => [candidate.id, 0])) }];

    $("startCount").disabled = true;
    $("nextBatch").disabled = false;
    $("resetCount").disabled = false;
    $("countingTitle").textContent = (state.round === 1 ? "1º turno · " : "2º turno · ") + state.place;
    $("countingSubtitle").textContent = "Apuração fictícia iniciada. Avance lote a lote para revelar os votos.";
    $("percentCounted").textContent = "0%";
    $("progressBar").style.width = "0%";
    renderResults();
    renderApurationChart();
    toast("Apuração iniciada!");
  });

  $("nextBatch").addEventListener("click", () => {
    if (!state.countingStarted || state.percent >= 100) return;

    const previousPercent = state.percent;
    state.percent = Math.min(100, state.percent + 25);
    const totalVotes = Math.round(state.electorate * state.turnout);
    const previousCounted = Math.round(totalVotes * previousPercent / 100);
    const currentCounted = Math.round(totalVotes * state.percent / 100);
    const batchSize = currentCounted - previousCounted;

    const participants = getRoundCandidates();
    const remainingVotes = participants.map(candidate =>
      Math.max(0, state.finalVotes[candidate.id] - (state.votes[candidate.id] || 0))
    );
    const batchWeights = remainingVotes.map(votes => votes * (0.55 + Math.random() * 0.9));
    const batchAllocation = allocateCappedVotes(batchSize, remainingVotes, batchWeights);

    participants.forEach((candidate, index) => {
      state.votes[candidate.id] = (state.votes[candidate.id] || 0) + batchAllocation[index];
    });

    $("percentCounted").textContent = state.percent + "%";
    $("progressBar").style.width = state.percent + "%";
    $("countingSubtitle").textContent = currentCounted.toLocaleString("pt-BR") +
      " votos fictícios contabilizados de " + totalVotes.toLocaleString("pt-BR") +
      " votantes estimados.";
    renderResults();
    const countedVotes = Object.values(state.votes).reduce((sum, votes) => sum + votes, 0);
    state.chartHistory.push({
      percent: state.percent,
      shares: Object.fromEntries(state.chartCandidates.map(candidate => [
        candidate.id,
        countedVotes ? (state.votes[candidate.id] || 0) / countedVotes * 100 : 0
      ]))
    });
    renderApurationChart();

    if (state.percent === 100) {
      state.countingStarted = false;
      $("nextBatch").disabled = true;
      $("resetCount").disabled = false;
      finishRound(totalVotes);
      toast("Apuração fictícia concluída!");
    } else {
      toast("Lote apurado: " + state.percent + "%");
    }
  });

  $("resetCount").addEventListener("click", () => resetCounting(false, true));

  function getRoundCandidates() {
    if (state.roundCandidates) return state.roundCandidates;
    if (state.type === "deputado-federal") {
      return state.candidates.filter(candidate => candidate.office === "federal-deputy");
    }
    if (state.type === "governador") {
      return state.candidates.filter(candidate => candidate.office === "governor" &&
        String(candidate.region || "").toLocaleLowerCase("pt-BR") === state.place.toLocaleLowerCase("pt-BR"));
    }
    if (state.type === "deputado-federal") {
      return state.candidates.filter(candidate => candidate.office === "federal-deputy");
    }
    if (state.type === "municipal") {
      return state.candidates.filter(candidate => candidate.office === "mayor" &&
        String(candidate.region || "").toLocaleLowerCase("pt-BR") === state.place.toLocaleLowerCase("pt-BR"));
    }
    return state.candidates.filter(candidate => candidate.office !== "governor" && candidate.office !== "mayor");
  }

  async function renderArgentinaResultsMap({ candidates, parties, votes, round }) {
    const map = $("municipalMapCanvas");
    const legend = $("municipalMapLegend");
    const detail = $("municipalMapDetail");
    const summary = $("municipalMapSummary");
    if (!map || !legend || !detail || !summary || !candidates?.length) return;

    $("municipalMapTitle").textContent = "Argentina · resultados por província";
    $("municipalMapRoundLabel").textContent = "MAPA · " + round + "º TURNO";
    map.innerHTML = '<p class="empty">Carregando as províncias argentinas…</p>';
    legend.innerHTML = "";
    detail.innerHTML = "";
    summary.innerHTML = "";

    try {
      if (!argentinaGeoPromise) {
        argentinaGeoPromise = fetch("https://infra.datos.gob.ar/georef/provincias.ndjson")
          .then(response => {
            if (!response.ok) throw new Error("O arquivo geográfico do GeoRef não respondeu corretamente.");
            return response.text();
          })
          .then(source => {
            const records = source.trim().split(/\\r?\\n/).slice(1).map(line => JSON.parse(line));
            return {
              type: "FeatureCollection",
              features: records.map(record => ({
                type: "Feature",
                properties: { id: record.id, nombre: record.nombre },
                geometry: record.geometria
              }))
            };
          });
      }
      const geojson = await argentinaGeoPromise;
      if (!Array.isArray(geojson.features) || geojson.features.length !== 24 ||
          geojson.features.some(feature => !feature.geometry ||
            !["Polygon", "MultiPolygon"].includes(feature.geometry.type))) {
        throw new Error("A fonte geográfica não retornou as 24 geometrias provinciais esperadas.");
      }

      const resultsByRegion = {};
      const hashValue = value => {
        let hash = 2166136261;
        for (const character of String(value)) {
          hash ^= character.charCodeAt(0);
          hash = Math.imul(hash, 16777619);
        }
        return hash >>> 0;
      };

      geojson.features.forEach(feature => {
        const properties = feature.properties || {};
        const id = String(properties.id ?? properties.codigo ?? properties.IN1 ?? "");
        if (!id) return;
        const weights = candidates.map(candidate =>
          Math.max(0.01, (Number(votes[candidate.id]) || 0) *
            (0.72 + (hashValue(id + candidate.id) % 5600) / 10000))
        );
        const total = 12000 + (hashValue(id + "urnaturnout") % 88001);
        const allocated = allocateVotes(total, weights);
        const rows = candidates.map((candidate, index) => {
          const party = parties.find(item => item.id === candidate.partyId);
          return {
            id: candidate.id,
            name: candidate.name,
            party: party?.acronym || "IND",
            color: party?.color || "#718096",
            votes: allocated[index],
            percent: allocated[index] / total * 100
          };
        }).sort((a, b) => b.votes - a.votes);
        resultsByRegion[id] = { total, rows };
      });

      renderArgentinaGeoMap({
        geojson,
        resultsByRegion,
        regionId: feature => feature.properties?.id ?? feature.properties?.codigo ?? feature.properties?.IN1,
        regionName: feature => feature.properties?.nombre ?? feature.properties?.name ?? "Unidade sem nome",
        round
      });
    } catch (error) {
      argentinaGeoPromise = null;
      map.innerHTML = '<p class="empty">Não foi possível carregar o mapa argentino: ' +
        escapeHtml(error.message) + '</p>';
      legend.innerHTML = '<span class="empty">Mapa indisponível. Tente novamente ao recarregar a página.</span>';
    }
  }

  function finishRound(totalVotes) {
    const participants = getRoundCandidates();
    const sorted = [...participants].sort((a, b) => (state.votes[b.id] || 0) - (state.votes[a.id] || 0));
    const validVotes = sorted.reduce((sum, candidate) => sum + (state.votes[candidate.id] || 0), 0);
    $("countingTitle").textContent = "Apuração do " + (state.round === 1 ? "1º" : "2º") + " turno finalizada · " + state.place;
    $("countingSubtitle").textContent = "Total apurado: " + totalVotes.toLocaleString("pt-BR") + " votos fictícios. Resultado exclusivo da simulação.";
    if (state.type === "deputado-federal") {
      $("roundMessage").textContent = "Apuração nacional simulada concluída. Os 705 candidatos concorreram em uma única lista, sem divisão estadual. A classificação representa apenas votos fictícios do jogo.";
      return;
    }
    if (state.round === 2) {
      const winner = sorted[0];
      if (state.type === "presidencial" && state.country === "BR") {
        state.stateMapResults = simulateStateResults(participants, state.parties, state.votes);
        $("stateMapRoundLabel").textContent = "MAPA · 2º TURNO";
        renderStateMap();
        renderPresidentialMunicipalMap({ candidates: participants, parties: state.parties, votes: state.votes, round: 2 });
      }
      if (state.type === "presidencial" && state.country === "AR") {
        renderArgentinaResultsMap({ candidates: participants, parties: state.parties, votes: state.votes, round: 2 });
      }
      if (state.type === "governador") renderMunicipalMap({ place: state.place, candidates: participants, parties: state.parties, votes: state.votes, round: 2 });
      $("roundMessage").textContent = "Vencedor simulado do 2º turno: " + winner.name + " (" + (validVotes ? ((state.votes[winner.id] / validVotes) * 100).toFixed(1).replace(".", ",") : "0,0") + "% dos votos válidos).";
      return;
    }
    state.firstRoundResults = sorted.map(candidate => ({ ...candidate, votes: state.votes[candidate.id] || 0 }));
    if (state.type === "presidencial" && state.country === "BR") {
      state.stateMapResults = simulateStateResults(participants, state.parties, state.votes);
      $("stateMapRoundLabel").textContent = "MAPA · 1º TURNO";
      renderStateMap();
      renderPresidentialMunicipalMap({ candidates: participants, parties: state.parties, votes: state.votes, round: 1 });
    }
    if (state.type === "presidencial" && state.country === "AR") {
      renderArgentinaResultsMap({ candidates: participants, parties: state.parties, votes: state.votes, round: 1 });
    }
    if (state.type === "governador") renderMunicipalMap({ place: state.place, candidates: participants, parties: state.parties, votes: state.votes, round: 1 });
    const winner = sorted[0];
    const winnerVotes = state.votes[winner.id] || 0;
    const runnerUpVotes = sorted[1] ? (state.votes[sorted[1].id] || 0) : 0;
    const winnerShare = validVotes ? winnerVotes / validVotes : 0;

    if (state.type === "presidencial" && state.country === "AR") {
      if (hasArgentinaFirstRoundVictory(winnerVotes, runnerUpVotes, validVotes)) {
        const percent = (winnerShare * 100).toFixed(1).replace(".", ",");
        const margin = validVotes ? ((winnerVotes - runnerUpVotes) / validVotes * 100).toFixed(1).replace(".", ",") : "0,0";
        $("roundMessage").textContent = winner.name + " venceu no 1º turno com " + percent + "% dos votos válidos e vantagem de " + margin + " pontos percentuais. Não haverá balotaje.";
        return;
      }
    } else if (winnerShare > 0.5) {
      $("roundMessage").textContent = winner.name + " venceu no 1º turno com mais de 50% dos votos válidos nesta simulação. Não haverá 2º turno.";
      return;
    }
    const secondRoundAllowed = getSecondRoundEligibility(state.type, state.electorate);
    if (!secondRoundAllowed) {
      $("roundMessage").textContent = "Não há 2º turno para esta eleição municipal simulada: o município tem eleitorado de até 200 mil pessoas.";
      return;
    }
    if (sorted.length < 2) {
      $("roundMessage").textContent = "São necessários pelo menos dois candidatos para realizar o 2º turno.";
      return;
    }
    $("roundMessage").textContent = state.country === "AR" ? "Nenhum candidato atingiu os requisitos para vencer no 1º turno. Classificados para o balotaje: " + sorted[0].name + " e " + sorted[1].name + "." : "Sem maioria absoluta no 1º turno. Classificados para o 2º turno: " + sorted[0].name + " e " + sorted[1].name + ".";
    const button = $("startSecondRound");
    button.hidden = false;
    button.disabled = false;
  }

  $("startSecondRound").addEventListener("click", () => {
    if (state.round !== 1 || !state.firstRoundResults || state.firstRoundResults.length < 2) return;
    state.roundCandidates = state.firstRoundResults.slice(0, 2).map(candidate => ({ ...candidate }));
    state.round = 2;
    resetCounting(true);
    $("runDebate").textContent = "Iniciar debate do 2º turno →";
    $("countingTitle").textContent = "2º turno · " + state.place;
    $("countingSubtitle").textContent = "Disputa simulada entre " + state.roundCandidates.map(candidate => candidate.name).join(" e ") + ".";
    $("roundMessage").textContent = "O 2º turno foi liberado. Inicie uma nova apuração para os dois finalistas.";
    $("startSecondRound").hidden = true;
    $("startCount").textContent = "Iniciar apuração do 2º turno";
    showView("counting");
  });

  async function renderStateMap() {
    const map = $("stateCartogram");
    const legend = $("stateMapLegend");
    if (!map || !legend) return;

    if (!stateMapGeoPromise) {
      stateMapGeoPromise = fetch("https://raw.githubusercontent.com/codeforgermany/click_that_hood/48ba05ad4c6969e3b3c25735492169227ae411f1/public/data/brazil-states.geojson")
        .then(response => {
          if (!response.ok) throw new Error("Não foi possível carregar os limites estaduais.");
          return response.json();
        });
    }

    let geo;
    try {
      geo = await stateMapGeoPromise;
    } catch (error) {
      map.innerHTML = '<p class="empty">Não foi possível carregar o mapa geográfico. Verifique sua conexão e tente atualizar a página.</p>';
      legend.innerHTML = '<span class="empty">Mapa indisponível no momento.</span>';
      return;
    }

    const ufByName = new Map([
      ["acre","AC"],["alagoas","AL"],["amapa","AP"],["amazonas","AM"],
      ["bahia","BA"],["ceara","CE"],["distrito federal","DF"],["espirito santo","ES"],
      ["goias","GO"],["maranhao","MA"],["mato grosso","MT"],["mato grosso do sul","MS"],
      ["minas gerais","MG"],["para","PA"],["paraiba","PB"],["parana","PR"],
      ["pernambuco","PE"],["piaui","PI"],["rio de janeiro","RJ"],
      ["rio grande do norte","RN"],["rio grande do sul","RS"],["rondonia","RO"],
      ["roraima","RR"],["santa catarina","SC"],["sao paulo","SP"],
      ["sergipe","SE"],["tocantins","TO"]
    ]);
    const normalize = value => String(value || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
    const resultByUF = new Map(state.stateMapResults.map(result => [result.uf, result]));
    const features = (geo.features || []).map(feature => {
      const props = feature.properties || {};
      const name = props.name || props.NAME_1 || props.name_en || "";
      return { feature, name, uf: ufByName.get(normalize(name)) };
    }).filter(item => item.uf && item.feature.geometry);

    if (features.length < 27) {
      map.innerHTML = '<p class="empty">A fonte geográfica não retornou todas as 27 unidades federativas.</p>';
      legend.innerHTML = '<span class="empty">Mapa incompleto.</span>';
      return;
    }

    const getPolygons = geometry => geometry.type === "Polygon"
      ? [geometry.coordinates]
      : geometry.type === "MultiPolygon" ? geometry.coordinates : [];

    const rawPoints = [];
    features.forEach(({feature}) => getPolygons(feature.geometry).forEach(polygon => {
      (polygon[0] || []).forEach(point => rawPoints.push(point));
    }));
    const lat0 = -14;
    const project = ([lon, lat]) => [lon * Math.cos(lat0 * Math.PI / 180), lat];
    const projected = rawPoints.map(project);
    const minX = Math.min(...projected.map(point => point[0]));
    const maxX = Math.max(...projected.map(point => point[0]));
    const minY = Math.min(...projected.map(point => point[1]));
    const maxY = Math.max(...projected.map(point => point[1]));
    const width = 760, height = 720, padding = 18;
    const scale = Math.min((width - padding * 2) / (maxX - minX), (height - padding * 2) / (maxY - minY));
    const offsetX = (width - (maxX - minX) * scale) / 2;
    const offsetY = (height - (maxY - minY) * scale) / 2;
    const toScreen = point => {
      const [x,y] = project(point);
      return [offsetX + (x - minX) * scale, height - offsetY - (y - minY) * scale];
    };
    const ringPath = ring => ring.map((point,index) => {
      const [x,y] = toScreen(point);
      return (index ? "L" : "M") + x.toFixed(1) + " " + y.toFixed(1);
    }).join(" ") + " Z";
    const pathFor = geometry => getPolygons(geometry).map(polygon =>
      polygon.map(ringPath).join(" ")
    ).join(" ");

    const pathMarkup = features.map(({feature,name,uf}) => {
      const result = resultByUF.get(uf);
      const winner = result && result.votes[0];
      const fill = winner ? winner.color : "#34445f";
      const labelPoints = getPolygons(feature.geometry).flatMap(polygon => polygon[0] || []);
      const average = labelPoints.reduce((sum,point) => {
        const p = toScreen(point); sum[0] += p[0]; sum[1] += p[1]; return sum;
      },[0,0]);
      const center = labelPoints.length ? [average[0]/labelPoints.length,average[1]/labelPoints.length] : [0,0];
      const label = '<text class="state-map-label" x="' + center[0].toFixed(1) + '" y="' + center[1].toFixed(1) + '">' + uf + '</text>';
      return '<path class="state-map-shape' + (result ? ' is-result' : '') + '" d="' + pathFor(feature.geometry) +
        '" fill="' + fill + '" data-state-uf="' + uf + '" data-state-name="' + escapeHtml(name) +
        '" tabindex="' + (result ? "0" : "-1") + '" role="' + (result ? "button" : "img") +
        '" aria-label="' + escapeHtml(name) + (winner ? ': ' + escapeHtml(winner.name) + ' venceu' : '') + '"></path>' + label;
    }).join("");

    map.innerHTML = '<svg class="brazil-state-svg" viewBox="0 0 ' + width + ' ' + height +
      '" role="group" aria-label="Mapa do Brasil dividido em 26 estados e Distrito Federal">' + pathMarkup + '</svg>';

    if (!state.stateMapResults.length) {
      legend.innerHTML = '<span class="empty">Finalize a apuração presidencial para colorir os estados por vencedor.</span>';
      $("stateDetail").innerHTML = '<p class="empty">Depois da apuração, clique em um estado para consultar os votos simulados.</p>';
      return;
    }

    const winners = [...new Map(state.stateMapResults.map(item => [item.winnerId, item.votes[0]])).values()];
    legend.innerHTML = winners.map(candidate =>
      '<span class="map-legend-item"><i style="background:' + candidate.color + '"></i>' +
      escapeHtml(candidate.name) + ' (' + escapeHtml(candidate.partyAcronym) + ')</span>'
    ).join("");

    const showState = uf => {
      const result = resultByUF.get(uf);
      if (!result) return;
      $("stateDetail").innerHTML = '<h3>' + escapeHtml(result.name) + ' (' + result.uf +
        ')</h3><p class="state-detail-total">' + result.totalVotes.toLocaleString("pt-BR") +
        ' votos simulados</p>' + result.votes.map(candidate =>
          '<div class="state-result-row"><span><i style="background:' + candidate.color +
          '"></i>' + escapeHtml(candidate.name) + ' · ' + escapeHtml(candidate.partyAcronym) +
          '</span><strong>' + candidate.votes.toLocaleString("pt-BR") + ' · ' +
          candidate.percent.toFixed(1).replace(".", ",") + '%</strong></div>'
        ).join("");
      map.querySelectorAll("[data-state-uf]").forEach(path => {
        path.classList.toggle("is-selected", path.dataset.stateUf === uf);
      });
    };
    map.querySelectorAll(".state-map-shape.is-result").forEach(shape => {
      shape.addEventListener("click", () => showState(shape.dataset.stateUf));
      shape.addEventListener("keydown", event => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          showState(shape.dataset.stateUf);
        }
      });
    });
  }

  function renderResults() {
    const results = $("resultsList");
    if (!results) return;

    const participants = getRoundCandidates();
    const counted = Object.values(state.votes).reduce((sum, votes) => sum + votes, 0);
    const sorted = [...participants].sort((a, b) =>
      (state.votes[b.id] || 0) - (state.votes[a.id] || 0)
    );

    results.innerHTML = sorted.map(candidate => {
      const party = state.parties.find(p => p.id === candidate.partyId);
      const votes = state.votes[candidate.id] || 0;
      const share = counted > 0 ? votes / counted * 100 : 0;
      return '<div class="result-card"><div class="result-name">' + escapeHtml(candidate.name) +
        '<small style="display:block;color:#94a6c2;font-weight:400;margin-top:5px">' +
        escapeHtml(party ? party.acronym : "IND") +
        '</small></div><div class="bar"><span style="width:' + Math.min(100, share) +
        '%;background:' + (party ? party.color : "#6da2ff") +
        '"></span></div><div class="result-votes"><strong>' +
        votes.toLocaleString("pt-BR") +
        '</strong><small style="display:block;color:#91a3be;margin-top:4px">' +
        share.toFixed(1).replace(".", ",") + '%</small></div></div>';
    }).join("") || '<p class="empty">Cadastre candidatos para ver a apuração.</p>';
  }

  loadPresidential2026Preset();
  renderPeople();
  renderStateMap();
})();