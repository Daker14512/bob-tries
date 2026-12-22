"""Upload one Maple Corner episode to YouTube (Short + long).  python3 upload.py ep001 [--privacy public|unlisted|private]
Needs env vars YT_CLIENT_ID, YT_CLIENT_SECRET, YT_REFRESH_TOKEN (OAuth, scope youtube.upload). Stdlib only."""
import json, os, sys, urllib.request, urllib.parse

def token():
    body = urllib.parse.urlencode({'client_id': os.environ['YT_CLIENT_ID'], 'client_secret': os.environ['YT_CLIENT_SECRET'],
                                   'refresh_token': os.environ['YT_REFRESH_TOKEN'], 'grant_type': 'refresh_token'}).encode()
    return json.load(urllib.request.urlopen('https://oauth2.googleapis.com/token', body))['access_token']

def upload(tok, path, meta):
    data = open(path, 'rb').read()
    req = urllib.request.Request('https://www.googleapis.com/upload/youtube/v3/videos?uploadType=resumable&part=snippet,status',
        json.dumps(meta).encode(), {'Authorization': 'Bearer ' + tok, 'Content-Type': 'application/json; charset=UTF-8',
        'X-Upload-Content-Type': 'video/mp4', 'X-Upload-Content-Length': str(len(data))})
    loc = urllib.request.urlopen(req).headers['Location']
    # shortcut: whole file in one PUT, no resume on a dropped connection; fine for <100 MB episodes
    r = urllib.request.urlopen(urllib.request.Request(loc, data, {'Content-Type': 'video/mp4'}, method='PUT'))
    return json.load(r)['id']

def meta(E, fmt, privacy, long_id=None):
    n = int(E['id'][2:]); title = E['title']
    desc = (f"Maple Corner · What If #{n}: {title}\n\n{E.get('logline', '')}\n\n{E['next']}\nNew episode every day.\n\n"
            "#whatif #animation #cartoon #funny" + (' #Shorts' if fmt == 'short' else ''))
    if long_id: desc = f"Full story: https://youtu.be/{long_id}\n\n" + desc
    return {'snippet': {'title': (f"{title} #Shorts" if fmt == 'short' else f"{title} | Maple Corner, What If #{n}")[:100],
                        'description': desc, 'tags': ['animation', 'cartoon', 'funny', 'short story', 'Maple Corner'], 'categoryId': '23'},
            'status': {'privacyStatus': privacy, 'selfDeclaredMadeForKids': False}}

if __name__ == '__main__':
    ep = sys.argv[1]; privacy = sys.argv[sys.argv.index('--privacy') + 1] if '--privacy' in sys.argv else 'public'
    here = os.path.dirname(os.path.abspath(__file__)); E = json.load(open(f'{here}/episodes/{ep}.json'))
    out = f'{here}/episodes/{ep}/out'; log = f'{here}/episodes/{ep}/uploaded.json'
    if os.path.exists(log): sys.exit(f'{ep} already uploaded: {open(log).read()}')  # never post the same day twice
    tok = token()
    lid = upload(tok, f'{out}/{ep}_long.mp4', meta(E, 'long', privacy))
    sid = upload(tok, f'{out}/{ep}_short.mp4', meta(E, 'short', privacy, lid))
    json.dump({'long': lid, 'short': sid}, open(log, 'w'))
    print(f'long https://youtu.be/{lid}\nshort https://youtube.com/shorts/{sid}')
