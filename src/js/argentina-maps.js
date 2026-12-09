const $ = id => document.getElementById(id);

const escapeHtml = value =>
  String(value).replace(/[&<>"']/g, character => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[character]);

const normalize = value => String(value ?? "")
  .normalize("NFD")
  .replace(/[\u0300-\u036f]/g, "")
  .toLowerCase()
  .trim();

// Nomes alternativos comuns -> nome canônico (já normalizado).
const ALIASES = {
  "caba": "ciudad autonoma de buenos aires",
  "ciudad de buenos aires": "ciudad autonoma de buenos aires",
  "capital federal": "ciudad autonoma de buenos aires",
  "provincia de buenos aires": "buenos aires",
  "tierra del fuego": "tierra del fuego, antartida e islas del atlantico sur"
};
const canon = value => { const n = normalize(value); return ALIASES[n] ?? n; };
const stripZeros = value => /^\d+$/.test(String(value)) ? String(Number(value)) : String(value);

const ID_KEYS = ["id", "codigo", "code", "in1", "IN1", "cod_prov", "provincia_id"];
const NAME_KEYS = ["nombre", "nam", "NAM", "name", "NAME", "gna", "provincia"];
const pick = (props, keys) => { for (const key of keys) if (props?.[key] != null && props[key] !== "") return props[key]; return undefined; };

// Recorte padrão: Argentina continental + Terra do Fogo + ilhas próximas [lngMin, latMin, lngMax, latMax].
// Sem isso, polígonos da Antártida/Geórgias do Sul esticam o enquadramento e o mapa fica minúsculo.
// Use bounds: null para desenhar tudo.
export const DEFAULT_BOUNDS = [-74, -56, -53, -21];

const ringCenter = ring => [ring.reduce((s, p) => s + p[0], 0) / ring.length, ring.reduce((s, p) => s + p[1], 0) / ring.length];
const getPolygons = (geometry, bounds) => {
  const all = geometry?.type === "Polygon" ? [geometry.coordinates]
    : geometry?.type === "MultiPolygon" ? geometry.coordinates : [];
  if (!bounds) return all;
  return all.filter(polygon => {
    if (!polygon[0]?.length) return false;
    const [x, y] = ringCenter(polygon[0]);
    return x >= bounds[0] && x <= bounds[2] && y >= bounds[1] && y <= bounds[3];
  });
};

function buildProjection(features, width, height, padding, bounds) {
  const points = [];
  features.forEach(feature => getPolygons(feature.geometry, bounds).forEach(polygon =>
    polygon.forEach(ring => ring.forEach(point => points.push(point)))
  ));
  if (!points.length) throw new Error("O GeoJSON não contém coordenadas válidas (dentro do recorte).");

  const latitude = points.reduce((sum, point) => sum + point[1], 0) / points.length;
  const project = ([longitude, lat]) => [longitude * Math.cos(latitude * Math.PI / 180), lat];

  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  points.forEach(point => {
    const [x, y] = project(point);
    minX = Math.min(minX, x); maxX = Math.max(maxX, x);
    minY = Math.min(minY, y); maxY = Math.max(maxY, y);
  });

  const spanX = Math.max(maxX - minX, 0.0001);
  const spanY = Math.max(maxY - minY, 0.0001);
  const scale = Math.min((width - 2 * padding) / spanX, (height - 2 * padding) / spanY);
  const offsetX = (width - spanX * scale) / 2;
  const offsetY = (height - spanY * scale) / 2;

  return point => {
    const [x, y] = project(point);
    return [offsetX + (x - minX) * scale, height - offsetY - (y - minY) * scale];
  };
}

function featurePath(geometry, toSvg, bounds) {
  return getPolygons(geometry, bounds).map(polygon => polygon.map(ring =>
    ring.map((point, index) => {
      const [x, y] = toSvg(point);
      return (index ? "L" : "M") + x.toFixed(2) + " " + y.toFixed(2);
    }).join(" ") + " Z"
  ).join(" ")).join(" ");
}

/**
 * Desenha uma camada GeoJSON argentina.
 * resultsByRegion pode ser indexado por id (com ou sem zeros à esquerda) ou por nome da região
 * (acentos, maiúsculas e apelidos como CABA/Tierra del Fuego são tolerados).
 * Devolve { total, matched, unmatched } para diagnóstico. Os resultados são simulados.
 */
export function renderArgentinaGeoMap({
  geojson,
  resultsByRegion,
  regionId = feature => pick(feature.properties, ID_KEYS) ?? feature.id,
  regionName = feature => pick(feature.properties, NAME_KEYS) ?? "Região sem nome",
  title = "Argentina · mapa eleitoral",
  round = 1,
  bounds = DEFAULT_BOUNDS
}) {
  if (typeof geojson?.then === "function")
    throw new Error("geojson é uma Promise: use await (ex.: await fetch(url).then(r => r.json())).");

  const els = {
    municipalMapCanvas: $("municipalMapCanvas"), municipalMapLegend: $("municipalMapLegend"),
    municipalMapDetail: $("municipalMapDetail"), municipalMapSummary: $("municipalMapSummary")
  };
  const missing = Object.keys(els).filter(key => !els[key]);
  if (missing.length) {
    console.warn("renderArgentinaGeoMap: elementos ausentes no HTML: " + missing.join(", "));
    return null;
  }
  const map = els.municipalMapCanvas, legend = els.municipalMapLegend, detail = els.municipalMapDetail, summary = els.municipalMapSummary;
  const heading = $("municipalMapTitle"), roundLabel = $("municipalMapRoundLabel");

  const features = (geojson?.features ?? []).filter(feature =>
    feature.geometry && ["Polygon", "MultiPolygon"].includes(feature.geometry.type)
  );
  if (!features.length) {
    console.warn("renderArgentinaGeoMap: sem polígonos. Tipo recebido: " + (geojson?.type ?? typeof geojson) +
      " (TopoJSON precisa ser convertido para GeoJSON).");
    map.innerHTML = '<p class="empty">A camada geográfica argentina não contém regiões válidas.</p>';
    return null;
  }

  // Índice tolerante: id literal, id sem zeros, nome normalizado e apelidos.
  const lookup = new Map();
  Object.entries(resultsByRegion ?? {}).forEach(([key, value]) => {
    [key, stripZeros(key), canon(key)].forEach(variant => { if (!lookup.has(variant)) lookup.set(variant, value); });
  });
  const findResult = (id, name) => lookup.get(id) ?? lookup.get(stripZeros(id)) ?? lookup.get(canon(name));

  const width = 900, height = 900;
  const toSvg = buildProjection(features, width, height, 14, bounds);
  const rows = features.map((feature, index) => {
    const raw = regionId(feature);
    const id = raw == null ? "regiao-" + index : String(raw); // nunca "undefined": ids duplicados quebram o clique
    const name = regionName(feature);
    return { feature, id, name, result: findResult(id, name) };
  });

  if (heading) heading.textContent = title;
  if (roundLabel) roundLabel.textContent = "MAPA · " + round + "º TURNO";

  map.innerHTML = '<svg viewBox="0 0 ' + width + " " + height +
    '" role="group" aria-label="' + escapeHtml(title) + '">' +
    rows.map(({ feature, id, name, result }) => {
      const winner = result?.rows?.[0];
      const fill = winner?.color || "#64748b";
      // style="fill" vence qualquer regra de CSS; o atributo fill perderia para ela.
      return '<path class="municipality-shape" fill-rule="evenodd" d="' + featurePath(feature.geometry, toSvg, bounds) +
        '" style="fill:' + escapeHtml(fill) + '" data-region-id="' + escapeHtml(id) +
        '" tabindex="0" role="button" aria-label="' + escapeHtml(name) +
        (winner ? ": " + escapeHtml(winner.name) + " venceu" : ": sem resultado") +
        '"><title>' + escapeHtml(name) + (winner ? " — " + escapeHtml(winner.name) : " — sem resultado") +
        "</title></path>";
    }).join("") + "</svg>";

  const winners = new Map();
  rows.forEach(({ result }) => {
    const winner = result?.rows?.[0];
    if (winner) winners.set(winner.id ?? winner.name, winner);
  });
  legend.innerHTML = [...winners.values()].map(winner =>
    '<span class="map-legend-item"><i style="background:' + escapeHtml(winner.color) +
    '"></i>' + escapeHtml(winner.name) + " (" + escapeHtml(winner.party || "IND") + ")</span>"
  ).join("") || '<span class="empty">Ainda não há resultados para colorir o mapa.</span>';

  const showRegion = id => {
    const row = rows.find(item => item.id === id);
    if (!row) return;
    const result = row.result;
    if (!result) {
      detail.innerHTML = "<h3>" + escapeHtml(row.name) + "</h3><p class=\"empty\">Sem resultado associado a esta região.</p>";
    } else {
      detail.innerHTML = "<h3>" + escapeHtml(row.name) + "</h3>" +
        '<p class="state-detail-total">' + Number(result.total || 0).toLocaleString("pt-BR") +
        " votos simulados</p>" + (result.rows || []).map(candidate =>
          '<div class="state-result-row"><span><i style="background:' +
          escapeHtml(candidate.color || "#64748b") + '"></i>' + escapeHtml(candidate.name) +
          " · " + escapeHtml(candidate.party || "IND") + "</span><strong>" +
          Number(candidate.votes || 0).toLocaleString("pt-BR") + " · " +
          Number(candidate.percent || 0).toFixed(1).replace(".", ",") + "%</strong></div>"
        ).join("");
    }
    map.querySelectorAll("[data-region-id]").forEach(path =>
      path.classList.toggle("is-selected", path.dataset.regionId === id)
    );
  };

  map.querySelectorAll("[data-region-id]").forEach(path => {
    path.addEventListener("click", () => showRegion(path.dataset.regionId));
    path.addEventListener("keydown", event => {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        showRegion(path.dataset.regionId);
      }
    });
  });

  const withResults = rows.filter(row => row.result);
  const unmatched = rows.filter(row => !row.result).map(row => row.name);
  if (unmatched.length) console.warn("renderArgentinaGeoMap: " + unmatched.length + " região(ões) sem resultado associado: " + unmatched.join(", "));
  summary.innerHTML = "<h3>Resumo geográfico</h3><p>" +
    withResults.length.toLocaleString("pt-BR") + " de " +
    rows.length.toLocaleString("pt-BR") +
    " regiões possuem resultados associados.</p>" +
    '<p class="municipal-summary-note">Resultados fictícios do simulador. As divisões territoriais dependem da camada geográfica utilizada.</p>';

  return { total: rows.length, matched: withResults.length, unmatched };
}

export function normalizeArgentinaRegionName(value) {
  return normalize(value);
}
