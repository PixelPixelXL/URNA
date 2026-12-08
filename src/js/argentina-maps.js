const $ = id => document.getElementById(id);

const escapeHtml = value =>
  String(value).replace(/[&<>"']/g, character => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[character]);

const getPolygons = geometry => {
  if (geometry?.type === "Polygon") return [geometry.coordinates];
  if (geometry?.type === "MultiPolygon") return geometry.coordinates;
  return [];
};

const normalize = value => String(value ?? "")
  .normalize("NFD")
  .replace(/[\u0300-\u036f]/g, "")
  .toLowerCase()
  .trim();

function buildProjection(features, width, height, padding) {
  const points = [];
  features.forEach(feature => getPolygons(feature.geometry).forEach(polygon =>
    polygon.forEach(ring => ring.forEach(point => points.push(point)))
  ));
  if (!points.length) throw new Error("O GeoJSON não contém coordenadas válidas.");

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

function featurePath(geometry, toSvg) {
  return getPolygons(geometry).map(polygon => polygon.map(ring =>
    ring.map((point, index) => {
      const [x, y] = toSvg(point);
      return (index ? "L" : "M") + x.toFixed(2) + " " + y.toFixed(2);
    }).join(" ") + " Z"
  ).join(" ")).join(" ");
}

/**
 * Desenha uma camada GeoJSON argentina.
 * A propriedade "regionId" deve corresponder à chave usada em resultsByRegion.
 * Os resultados recebidos são simulados pelo URNA; não são dados eleitorais oficiais.
 */
export function renderArgentinaGeoMap({
  geojson,
  resultsByRegion,
  regionId = feature => feature.properties?.id ?? feature.properties?.codigo ?? feature.properties?.IN1,
  regionName = feature => feature.properties?.nombre ?? feature.properties?.nam ?? feature.properties?.name ?? "Região sem nome",
  title = "Argentina · mapa eleitoral",
  round = 1
}) {
  const map = $("municipalMapCanvas");
  const legend = $("municipalMapLegend");
  const detail = $("municipalMapDetail");
  const summary = $("municipalMapSummary");
  const heading = $("municipalMapTitle");
  const roundLabel = $("municipalMapRoundLabel");

  if (!map || !legend || !detail || !summary) return;
  const features = (geojson?.features ?? []).filter(feature =>
    feature.geometry && ["Polygon", "MultiPolygon"].includes(feature.geometry.type)
  );

  if (!features.length) {
    map.innerHTML = '<p class="empty">A camada geográfica argentina não contém regiões válidas.</p>';
    return;
  }

  const width = 900, height = 900;
  const toSvg = buildProjection(features, width, height, 14);
  const rows = features.map(feature => {
    const id = String(regionId(feature));
    const result = resultsByRegion?.[id] ?? resultsByRegion?.[normalize(regionName(feature))];
    return { feature, id, name: regionName(feature), result };
  });

  if (heading) heading.textContent = title;
  if (roundLabel) roundLabel.textContent = "MAPA · " + round + "º TURNO";

  map.innerHTML = '<svg viewBox="0 0 ' + width + " " + height +
    '" role="group" aria-label="' + escapeHtml(title) + '">' +
    rows.map(({ feature, id, name, result }) => {
      const winner = result?.rows?.[0];
      const fill = winner?.color || "#64748b";
      return '<path class="municipality-shape" d="' + featurePath(feature.geometry, toSvg) +
        '" fill="' + escapeHtml(fill) + '" data-region-id="' + escapeHtml(id) +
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
  summary.innerHTML = "<h3>Resumo geográfico</h3><p>" +
    withResults.length.toLocaleString("pt-BR") + " de " +
    rows.length.toLocaleString("pt-BR") +
    " regiões possuem resultados associados.</p>" +
    '<p class="municipal-summary-note">Resultados fictícios do simulador. As divisões territoriais dependem da camada geográfica utilizada.</p>';
}

export function normalizeArgentinaRegionName(value) {
  return normalize(value);
}
