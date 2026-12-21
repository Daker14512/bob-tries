"""Download the CC0 Poly Haven assets the corner is built from → assets/ (models as glTF 1k, textures 1k, one HDRI).
python3 -I tools/fetch_assets.py <project dir>"""
import json, os, sys, urllib.request
D = os.path.join(sys.argv[1], 'assets'); os.makedirs(D, exist_ok=True)
MODELS = ['street_lamp_01', 'painted_wooden_bench', 'fire_hydrant', 'metal_trash_can', 'potted_plant_02', 'planter_box_01',
          'outdoor_table_chair_set_01', 'wooden_crate_01', 'utility_box_01']
TEX = ['asphalt_02', 'brick_pavement_02', 'brick_wall_09', 'clay_roof_tiles_02', 'clay_plaster', 'blue_plaster_wall', 'wood_planks', 'leafy_grass']
HDRI = 'kloofendal_48d_partly_cloudy_puresky'
get = lambda u: urllib.request.urlopen(urllib.request.Request(u, headers={'User-Agent': 'corner3d-asset-fetch'}), timeout=120).read()
def save(url, path):
    if os.path.exists(path): return
    os.makedirs(os.path.dirname(path), exist_ok=True); open(path, 'wb').write(get(url)); print('↓', os.path.relpath(path, D))
for m in MODELS:
    f = json.loads(get(f'https://api.polyhaven.com/files/{m}'))['gltf']['1k']['gltf']
    save(f['url'], f'{D}/{m}/{m}.gltf')
    for rel, inc in f.get('include', {}).items(): save(inc['url'], f'{D}/{m}/{rel}')
for t in TEX:
    f = json.loads(get(f'https://api.polyhaven.com/files/{t}'))
    for key, name in (('Diffuse', 'diff'), ('nor_gl', 'nor'), ('Rough', 'rough')):
        if key in f: save(f[key]['1k']['jpg']['url'], f'{D}/tex/{t}_{name}.jpg')
save(json.loads(get(f'https://api.polyhaven.com/files/{HDRI}'))['hdri']['2k']['hdr']['url'], f'{D}/sky.hdr')
