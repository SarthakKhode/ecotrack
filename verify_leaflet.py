import os
p = r'C:\Users\Rishiraj Jhawar\.gemini\antigravity-ide\scratch\ecotrack\templates\index.html'
c = open(p, encoding='utf-8').read()
sz = round(os.path.getsize(p)/1024, 1)
checks = {
    'File size KB': sz,
    'Leaflet 1.9.4 CSS': 'leaflet@1.9.4/dist/leaflet.css' in c,
    'Leaflet 1.9.4 JS': 'leaflet@1.9.4/dist/leaflet.js' in c,
    'leaflet-map div id': 'leaflet-map' in c,
    'initLeafletMap fn': 'function initLeafletMap' in c,
    'BIN_COORDS Indore': 'BIN_COORDS' in c,
    'ZONE_POLYGONS': 'ZONE_POLYGONS' in c,
    'CITIZEN_REPORTS': 'CITIZEN_REPORTS' in c,
    'Layer toggle': 'control.layers' in c,
    'Recenter button': 'RecenterControl' in c,
    'Map legend': 'map-legend' in c,
    'Truck animation': 'truckBounce' in c,
    'focusMapBin': 'function focusMapBin' in c,
    'markCollected': 'function markCollected' in c,
    'Dark popup CSS': 'leaflet-popup-content-wrapper' in c,
    '15s map poll': 'updateMapMarkers' in c,
    'CartoDB dark tiles': 'cartocdn.com/dark_all' in c,
}
for k, v in checks.items():
    print(f'{k}: {v}')
