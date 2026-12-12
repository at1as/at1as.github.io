// The HTML list remains readable even when the map cannot load.
async function initTravelMap() {
  const element = document.getElementById('travel-map');
  if (!window.L) {
    element.hidden = true;
    return;
  }

  const buttons = [...document.querySelectorAll('.country-item[data-country]')];
  const byCode = new Map(buttons.map(button => [button.dataset.country, button]));
  const colors = getComputedStyle(element);
  const lived = colors.getPropertyValue('--lived').trim();
  const visited = colors.getPropertyValue('--visited').trim();
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

  const response = await fetch('/assets/data/travel-world.json');
  if (!response.ok) throw new Error('Country outlines unavailable');
  const world = await response.json();

  const map = L.map(element, {
    zoomControl: false,
    attributionControl: false,
    zoomAnimation: !reducedMotion.matches,
    fadeAnimation: !reducedMotion.matches,
    scrollWheelZoom: false,
    zoomSnap: 0.01,
    maxZoom: 18,
    maxBounds: [[-85, -180], [85, 180]],
    maxBoundsViscosity: 1
  });
  L.control.zoom({ position: 'bottomleft' }).addTo(map);
  const credits = L.control.attribution({ prefix: false }).addTo(map);
  credits.addAttribution('<a href="https://www.naturalearthdata.com/">Natural Earth</a>');

  const reset = L.DomUtil.create('button', 'leaflet-bar reset-map');
  reset.type = 'button';
  reset.textContent = 'Reset view';
  L.DomEvent.disableClickPropagation(reset);
  const resetControl = L.control({ position: 'topright' });
  resetControl.onAdd = () => reset;
  resetControl.addTo(map);

  // Keep the fitted view as the starting point. A further 0.2 Leaflet zoom
  // levels gives about 15% more room without showing a second copy of Earth.
  const overview = L.latLng(18, 0);
  const extraZoomOut = 0.2;
  function worldZoom() {
    const width = map.getSize().x * 0.97;
    return Math.floor(Math.log2(width / 256) * 100) / 100;
  }

  let overviewZoom = worldZoom();
  function minimumZoom() {
    const snap = map.options.zoomSnap;
    return Math.round((overviewZoom - extraZoomOut) / snap) * snap;
  }

  function showWorld() {
    map.closePopup();
    map.setView(overview, overviewZoom, { animate: false });
  }

  map.setMinZoom(minimumZoom());
  showWorld();
  reset.addEventListener('click', () => {
    showWorld();
    element.focus({ preventScroll: true });
  });
  map.on('resize', () => {
    if (!map.getSize().x) return;
    const zoom = map.getZoom();
    const offset = Math.min(0, zoom - overviewZoom);
    const wasOverview = zoom < overviewZoom + 0.005;
    overviewZoom = worldZoom();
    // Lower the limit before zooming out, raise it after zooming in.
    if (minimumZoom() < map.getMinZoom()) map.setMinZoom(minimumZoom());
    if (wasOverview || zoom < overviewZoom) {
      map.setView(overview, overviewZoom + offset, { animate: false });
    }
    map.setMinZoom(minimumZoom());
  });

  // Keep the overview independent of tile requests. Reveal street-level detail
  // only when the reader zooms in, with lighter country fills over the tiles.
  const streets = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
    maxZoom: 18,
    noWrap: true
  });
  const grid = L.layerGroup();
  const gridStyle = { interactive: false, weight: 1, color: '#d4e6f0' };
  for (let lng = -180; lng <= 180; lng += 30) {
    L.polyline([[-85, lng], [85, lng]], gridStyle).addTo(grid);
  }
  for (let lat = -60; lat <= 60; lat += 30) {
    L.polyline([[lat, -180], [lat, 180]], gridStyle).addTo(grid);
  }
  const labels = L.layerGroup();
  for (const [ocean, lat, lng] of [['Pacific', -14, -121], ['Atlantic', 14, -40], ['Indian', -24, 77]]) {
    L.marker([lat, lng], {
      icon: L.divIcon({ className: 'ocean-label', html: ocean + '<br>Ocean', iconSize: [88, 36] }),
      interactive: false,
      keyboard: false
    }).addTo(labels);
  }

  function addHomeLabel(button, point) {
    const label = document.createElement('span');
    label.textContent = button.querySelector('.country-name').textContent;
    const leader = button.dataset.country === 'NLD' ? ' leader' : '';
    // Keep the text clear of Hudson Bay and the Atlantic coast.
    const positions = { CAN: [56, -111], USA: [39, -99] };
    L.marker(positions[button.dataset.country] || point, {
      icon: L.divIcon({ className: 'home-label' + leader, html: label, iconSize: [120, 20] }),
      interactive: false,
      keyboard: false
    }).addTo(labels);
  }

  let detailed = false;
  let compact = map.getSize().x < 720;
  function style(feature) {
    const button = byCode.get(feature.id);
    if (!button) {
      return {
        interactive: false, fillColor: '#fbfcfe', color: '#b7cbd6',
        fillOpacity: detailed ? 0 : 1, weight: detailed ? 0 : 0.8
      };
    }
    const color = button.closest('.lived') ? lived : visited;
    return {
      color: detailed || (compact && color === visited) ? color : '#fff', fillColor: color,
      fillOpacity: detailed ? 0.23 : 1,
      weight: detailed ? 1.5 : compact ? 0.55 : 0.85
    };
  }

  function bindPlace(button, layer) {
    const name = button.querySelector('.country-name').textContent;
    const flag = button.querySelector('.country-flag').textContent;
    const popup = document.createElement('div');
    popup.setAttribute('role', 'status');
    const title = document.createElement('strong');
    title.textContent = flag + ' ' + name;
    const status = document.createElement('span');
    status.textContent = button.closest('.lived') ? 'Lived here' : 'Visited';
    popup.append(title, status);

    button.disabled = false;
    button.title = 'Focus ' + name + ' on map';
    const point = layer.feature ? layer.feature.properties.label : layer.getLatLng();
    if (button.closest('.lived')) addHomeLabel(button, point);
    layer.bindTooltip(name, { sticky: true, direction: 'top' });
    layer.on('mouseover', () => {
      if (layer.feature) layer.setStyle({ color: '#344563', weight: 2, fillOpacity: detailed ? 0.35 : 0.88 });
    });
    layer.on('mouseout', () => {
      if (layer.feature) layer.setStyle(style(layer.feature));
    });

    function focusPlace() {
      map.closePopup();
      layer.closeTooltip();
      if (layer.feature) layer.setStyle(style(layer.feature));
      if (layer.getBounds) {
        // The Aleutians cross the date line. Frame the contiguous US rather
        // than zooming out to the entire world. Polygons are largest first.
        const bounds = button.dataset.country === 'USA'
          ? L.latLngBounds(layer.getLatLngs()[0][0])
          : layer.getBounds();
        map.fitBounds(bounds, {
          paddingTopLeft: [24, 62], paddingBottomRight: [24, 20],
          maxZoom: 6, animate: false
        });
      } else {
        map.setView(layer.getLatLng(), 6, { animate: false });
      }
      button.setAttribute('aria-current', 'location');
      L.popup({ autoPanPaddingTopLeft: [8, 52] }).setLatLng(point).setContent(popup)
        .on('remove', () => button.removeAttribute('aria-current')).openOn(map);
    }

    layer.on('click', focusPlace);
    button.addEventListener('click', () => {
      const rect = element.getBoundingClientRect();
      if (rect.top < 64 || rect.bottom > window.innerHeight) {
        element.scrollIntoView({ block: 'center', behavior: reducedMotion.matches ? 'instant' : 'smooth' });
      }
      focusPlace();
    });
  }

  grid.addTo(map);
  const countries = L.geoJSON(world, {
    style, smoothFactor: 0.3,
    onEachFeature(feature, layer) {
      const button = byCode.get(feature.id);
      if (button) bindPlace(button, layer);
    }
  }).addTo(map);

  // Singapore and Vatican City are tiny at this map scale. Put them on
  // their own pane so their neighbours never intercept their clicks.
  map.createPane('small-countries').style.zIndex = 450;
  for (const button of buttons.filter(button => button.dataset.lat)) {
    const marker = L.circleMarker([+button.dataset.lat, +button.dataset.lng], {
      pane: 'small-countries', radius: 4, weight: 1.5,
      color: 'white', fillColor: visited, fillOpacity: 1
    }).addTo(map);
    bindPlace(button, marker);
  }

  let wasWider = false;
  function updateView() {
    const zoom = map.getZoom();
    const atDefaultScale = Math.abs(zoom - overviewZoom) < 0.005;
    const atWorld = atDefaultScale || zoom < overviewZoom;
    const offset = map.latLngToContainerPoint(overview).distanceTo(map.getSize().divideBy(2));
    // On narrow phones Leaflet centers the wider world on the equator.
    if (wasWider && atDefaultScale && offset >= 3) {
      wasWider = false;
      map.panTo(overview, { animate: false });
      return;
    }
    reset.hidden = atDefaultScale && offset < 3;
    // One press of + from the wider view should restore the original scale.
    wasWider = atWorld && !atDefaultScale;
    map.options.zoomDelta = wasWider ? overviewZoom - zoom : 1;
    if (atWorld) map.scrollWheelZoom.disable();
    else map.scrollWheelZoom.enable();
    if (window.matchMedia('(pointer: coarse)').matches) {
      if (atWorld) map.dragging.disable();
      else map.dragging.enable();
    }

    const showStreets = zoom >= 3.5;
    const isCompact = map.getSize().x < 720 || map.options.crs.scale(zoom) < 690;
    if (showStreets !== detailed || compact !== isCompact) {
      compact = isCompact;
      detailed = showStreets;
      if (detailed) {
        grid.remove();
        streets.addTo(map);
      } else {
        streets.remove();
        grid.addTo(map);
        countries.bringToFront();
      }
      countries.setStyle(style);
    }
    // Simplified borders cease to match street-level geography.
    if (zoom > 6.5) countries.remove();
    else countries.addTo(map);
    if (atWorld && !compact) labels.addTo(map);
    else labels.remove();
  }
  map.on('moveend resize', updateView);
  updateView();
  element.removeAttribute('aria-busy');
}

initTravelMap().catch(error => {
  console.warn('Travel map unavailable', error);
  document.getElementById('travel-map').hidden = true;
  document.querySelectorAll('.country-item').forEach(button => {
    button.disabled = true;
    button.removeAttribute('title');
  });
});
