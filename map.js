
document.addEventListener("DOMContentLoaded", function () {
  const map = L.map('map').setView([45.2, 19.8], 8);

  // Alaptérkép
  L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19
  }).addTo(map);

  L.control.scale().addTo(map);
    
   map.pm.addControls({
    position: 'topright',
    drawCircle: true,
    drawPolygon: true,
    drawMarker: false,
    drawPolyline: true,
    editMode: true,
    dragMode: true,
    cutPolygon: false,
    removalMode: true
  });

  function calculateLength(latlngs) {
  let total = 0;
  for (let i = 1; i < latlngs.length; i++) {
    total += latlngs[i - 1].distanceTo(latlngs[i]);
  }
  return total;
}

function updateTooltip(layer) {
  let content = "";
  let latlng;

  if (layer instanceof L.Circle) {
    const radius = layer.getRadius();
    const area = Math.PI * radius * radius;
    content = `Sugár: ${radius.toFixed(2)} m<br>Terület: ${area.toFixed(2)} m²`;
    latlng = layer.getLatLng();
  } else if (layer instanceof L.Polygon) {
    const area = L.GeometryUtil.geodesicArea(layer.getLatLngs()[0]);
    content = `Terület: ${area.toFixed(2)} m²`;
    latlng = layer.getBounds().getCenter();
  } else if (layer instanceof L.Polyline) {
    const latlngs = layer.getLatLngs();
    const length = calculateLength(latlngs);
    content = `Hossz: ${length.toFixed(2)} m`;
    latlng = latlngs[Math.floor(latlngs.length / 2)];
  }

  if (!layer._tooltip) {
    layer._tooltip = L.tooltip({
      permanent: true,
      direction: 'center',
      className: 'length-tooltip'
    }).setContent(content).setLatLng(latlng).addTo(layer._map);
  } else {
    layer._tooltip.setContent(content).setLatLng(latlng);
  }
}

// Minden új rajzolásnál alkalmazzuk
map.on('pm:create', e => {
  const layer = e.layer;
  updateTooltip(layer);

  layer.on('pm:edit', () => updateTooltip(layer));
  layer.on('pm:drag', () => updateTooltip(layer));
  layer.on('pm:remove', () => {
    if (layer._tooltip) {
      map.removeLayer(layer._tooltip);
      layer._tooltip = null;
    }
  });
});
 
  // Land cover és védett területek
  const landCover = L.tileLayer.wms("http://localhost:8081/geoserver/projekt/wms", {
    layers: "projekt:RasterReclass",
    format: "image/png",
    transparent: true,
    attribution: "Land cover"
  }).addTo(map);

  const protectedAreas = L.tileLayer.wms("http://localhost:8081/geoserver/projekt/wms", {
    layers: "projekt:pad-serbia",
    format: "image/png",
    transparent: true,
    attribution: "Védett területek"
  }).addTo(map);

  // Rétegkapcsoló
  const overlayMaps = {
    "Felszínborítás": landCover,
    "Védett területek": protectedAreas
  };
  L.control.layers(null, overlayMaps).addTo(map);

  // Legenda
  const legend = document.getElementById('legend');
  if (legend) {
    if (map.hasLayer(landCover)) legend.style.display = 'block';

    map.on('overlayadd', function(e) {
      if (e.name === 'Felszínborítás') legend.style.display = 'block';
    });
    map.on('overlayremove', function(e) {
      if (e.name === 'Felszínborítás') legend.style.display = 'none';
    });
  }

  // Város alapú WFS lekérdezés
  let geojsonLayer = null;
  const citySelector = document.getElementById('citySelector');
  if (citySelector) {
    citySelector.addEventListener('change', function () {
      const selectedCity = this.value;

      if (geojsonLayer) {
        map.removeLayer(geojsonLayer);
        geojsonLayer = null;
      }

      let wfsUrl = `http://localhost:8081/geoserver/projekt/ows?service=WFS&version=1.0.0&request=GetFeature&typeName=projekt:helyszinek_varosnevvel&outputFormat=application/json`;

      if (selectedCity !== "all") {
        wfsUrl += `&cql_filter=varosnev='${selectedCity}'`;
      }

      fetch(wfsUrl)
        .then(response => {
          if (!response.ok) throw new Error("Nem sikerült lekérni a WFS adatokat.");
          return response.json();
        })
        .then(data => {
          if (!data.features || data.features.length === 0) {
            alert("Nincs találat a kiválasztott városra.");
            return;
          }

          geojsonLayer = L.geoJSON(data, {
            onEachFeature: function (feature, layer) {
              const gyar = feature.properties.gyar_nev || "Nincs adat";
              const varos = feature.properties.varosnev || "Nincs adat";
              const szenny = feature.properties.szennyezodesek || "Nincs adat";
              layer.bindPopup(`<b>Gyár:</b> ${gyar}<br><b>Város:</b> ${varos}<br><b>Szennyeződések:</b> ${szenny}`);
            },
            pointToLayer: function (feature, latlng) {
              return L.circleMarker(latlng, {
                radius: 8,
                fillColor: "#f30606ff",
                color: "#000",
                weight: 1,
                opacity: 1,
                fillOpacity: 0.8
              });
            }
          }).addTo(map);

          const bounds = geojsonLayer.getBounds();
          if (bounds.isValid()) {
            map.fitBounds(bounds);
          }
        })
        .catch(error => {
          console.error("Hiba történt a WFS lekérdezés során:", error);
          alert("Nem sikerült lekérni az adatokat.");
        });
    });
  }
});


