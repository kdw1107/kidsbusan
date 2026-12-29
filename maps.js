// 지도를 그리는 부분. 네이버 지도와 내장 지도(Leaflet)가 같은 함수를 갖는다. 좌표는 [위도, 경도].
// on.moved: 지도가 움직이거나 크기가 바뀐 뒤, on.tapped: 빈 곳을 눌렀을 때
const PAD = { top: 60, right: 70, bottom: 40, left: 40 };
const box = lls => { const a = lls.map(l => l[0]), b = lls.map(l => l[1]); return [[Math.min(...a), Math.min(...b)], [Math.max(...a), Math.max(...b)]]; };

function leafletMap(el, M, on) {
  const [w, s, e, n] = M.b, ext = L.latLngBounds([s, w], [n, e]);
  const css = v => { const i = document.createElement('i'); i.style.color = `var(--${v})`; document.body.append(i); const c = getComputedStyle(i).color; i.remove(); return c; };
  const map = L.map(el, { preferCanvas: true, zoomControl: false, maxBounds: ext, maxBoundsViscosity: 1, maxZoom: 16, zoomSnap: .5, attributionControl: false });
  L.control.attribution({ prefix: false }).addAttribution('© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap 기여자</a>, <a href="https://overturemaps.org">Overture Maps</a>').addTo(map);
  L.control.scale({ imperial: false, position: 'bottomright' }).addTo(map);
  const dec = a => { const o = []; for (let i = 0; i < a.length; i += 2) o.push([M.o[1] + a[i + 1] / 1e4, M.o[0] + a[i] / 1e4]); return o; };
  const ground = {
    wood: L.polygon(M.wood.map(p => p.map(dec)), { stroke: false, fillOpacity: 1 }),
    sea: L.polygon(M.sea.map(p => p.map(dec)), { stroke: false, fillOpacity: 1 }),
    r3: L.polyline(M.r3.map(dec)), r2: L.polyline(M.r2.map(dec)), r1: L.polyline(M.r1.map(dec)) };
  for (const g of Object.values(ground)) { g.options.interactive = false; g.options.smoothFactor = 1.2; }
  const line = L.polyline([], { color: '#f2619b', weight: 4, dashArray: '2 8', interactive: false });
  const marks = L.layerGroup().addTo(map);
  const theme = () => { for (const k in ground) ground[k].setStyle({ color: css(k), fillColor: css(k) }); };
  const weights = () => {
    const z = map.getZoom();
    ground.r1.setStyle({ weight: z < 11 ? 1.4 : z < 13 ? 2.4 : 5 }); ground.r2.setStyle({ weight: z < 11 ? .8 : z < 13 ? 1.6 : 3.5 });
    if (z >= 11.5) { ground.r3.setStyle({ weight: z < 13 ? .8 : 2.2 }); if (!map.hasLayer(ground.r3)) { ground.r3.addTo(map); ground.r2.bringToFront(); ground.r1.bringToFront(); line.bringToFront(); } } else ground.r3.remove();
  };
  const floor = () => { if (map.getSize().x) map.setMinZoom(Math.max(9.5, map.getBoundsZoom(ext, true))); };
  map.setView([35.17, 129.07], 11);
  theme(); for (const k of ['wood', 'sea', 'r2', 'r1']) ground[k].addTo(map);
  floor(); weights();
  map.on('resize', floor).on('zoomend', weights).on('moveend', on.moved).on('click', on.tapped);
  return {
    theme,
    size: () => map.getSize(), zoom: () => map.getZoom(), px: ll => map.latLngToContainerPoint(ll),
    has: (ll, edge = 0) => map.getBounds().pad(-edge).contains(ll),
    fit: (lls, maxZoom) => map.fitBounds(box(lls), { paddingTopLeft: [PAD.left, PAD.top], paddingBottomRight: [PAD.right, PAD.bottom], maxZoom, animate: false }),
    pan: ll => map.panTo(ll), by: d => map.setZoom(map.getZoom() + d),
    clear: () => marks.clearLayers(),
    mark(ll, { html, size, anchor, cls, title, z = 0, click }) {
      const m = L.marker(ll, { icon: L.divIcon({ html, iconSize: size, iconAnchor: anchor, className: cls }), title, alt: title, zIndexOffset: z, interactive: !!click, keyboard: !!click }).addTo(marks);
      if (click) m.on('click', click);
    },
    route(lls) { line.setLatLngs(lls); lls.length ? line.addTo(map) : line.remove(); },
    resize: () => map.invalidateSize({ pan: false }),
    destroy: () => map.remove()
  };
}

function naverMap(el, M, on) {
  const N = naver.maps, at = ll => new N.LatLng(ll[0], ll[1]);
  const map = new N.Map(el, { center: at([35.17, 129.07]), zoom: 11, minZoom: 8, mapTypeControl: true, mapTypeControlOptions: { position: N.Position.TOP_LEFT, style: N.MapTypeControlStyle.DROPDOWN }, logoControlOptions: { position: N.Position.BOTTOM_RIGHT }, scaleControlOptions: { position: N.Position.BOTTOM_RIGHT }, mapDataControlOptions: { position: N.Position.BOTTOM_RIGHT } });
  const size = () => ({ x: el.clientWidth, y: el.clientHeight });
  // 오프셋의 원점은 끌어서 옮기면 달라지므로 화면 왼쪽 위를 기준으로 잰다
  const px = ll => { const p = map.getProjection(), b = map.getBounds(), a = p.fromCoordToOffset(at(ll)), o = p.fromCoordToOffset(new N.LatLng(b.getNE().lat(), b.getSW().lng())); return { x: a.x - o.x, y: a.y - o.y }; };
  const resize = () => { const s = size(), m = map.getSize(); if (s.x && (s.x !== m.width || s.y !== m.height)) map.setSize(new N.Size(s.x, s.y)); };
  const watch = new ResizeObserver(() => { if (size().x) { resize(); on.moved(); } }); watch.observe(el);
  N.Event.addListener(map, 'idle', on.moved); N.Event.addListener(map, 'click', on.tapped);
  const traffic = new N.TrafficLayer({ interval: 300000 });
  let marks = [], line = null;
  return {
    named: true, size, px, resize, theme() {}, zoom: () => map.getZoom(),
    has(ll, edge = 0) { const p = px(ll), s = size(); return p.x >= s.x * edge && p.y >= s.y * edge && p.x <= s.x * (1 - edge) && p.y <= s.y * (1 - edge); },
    fit(lls, maxZoom) { const [a, b] = box(lls); map.fitBounds(new N.LatLngBounds(at(a), at(b)), { ...PAD, maxZoom }); },
    pan: ll => map.panTo(at(ll)), by: d => map.setZoom(map.getZoom() + d, true),
    clear() { for (const m of marks) m.setMap(null); marks = []; },
    mark(ll, { html, size: [w, h], anchor, cls, title, z = 0, click }) {
      const m = new N.Marker({ map, position: at(ll), title, clickable: !!click, zIndex: 1000 + z, icon: { content: `<div class="${cls}" style="width:${w}px;height:${h}px">${html}</div>`, size: new N.Size(w, h), anchor: new N.Point(...anchor) } });
      if (click) N.Event.addListener(m, 'click', click);
      marks.push(m);
    },
    route(lls) { line?.setMap(null); line = lls.length ? new N.Polyline({ map, path: lls.map(at), strokeColor: '#e0397c', strokeWeight: 5, strokeStyle: 'shortdash', clickable: false }) : null; },
    traffic: show => traffic.setMap(show ? map : null),
    destroy() { watch.disconnect(); map.destroy(); }
  };
}

// 네이버 스크립트를 불러온다. 막히거나 늦으면 실패로 끝난다
const loadNaver = id => new Promise((ok, no) => {
  const s = document.createElement('script');
  s.src = 'https://oapi.map.naver.com/openapi/v3/maps.js?ncpKeyId=' + encodeURIComponent(id);
  s.onload = () => window.naver?.maps?.Map ? ok() : no(new Error('네이버 지도 초기화 실패'));
  s.onerror = () => no(new Error('네이버 지도 스크립트를 불러오지 못함'));
  setTimeout(no, 5000, new Error('네이버 지도 응답 없음'));
  document.head.append(s);
});
