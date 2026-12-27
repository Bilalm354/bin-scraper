"""Temporary: which date API does the council's own page call now?"""
import re, requests
from urllib.parse import urljoin
s = requests.Session()
PAT = re.compile(r"(azure-api|collectiondate|nextcollection|alloy|subscription-key|\$\.ajax|fetch\()", re.I)
def look(url, **k):
    try:
        r = s.get(url, timeout=30, **k)
    except Exception as e:
        print("##", url, type(e).__name__); return ""
    print("##", r.status_code, r.url[:160], len(r.text))
    return r.text
def hits(t):
    seen = set()
    for m in PAT.finditer(t):
        seg = re.sub(r"\s+", " ", t[max(0, m.start()-120):m.end()+220])
        if m.start() // 300 in seen: continue
        seen.add(m.start() // 300); print("  >", seg)
        if len(seen) > 14: break
u = "https://bristolcouncil.powerappsportals.com/completedynamicformunauth/?servicetypeid=7dce896c-b3ba-ea11-a812-000d3a7f1cdc"
t = look(u); hits(t)
for src in re.findall(r'<script[^>]+src="([^"]+)"', t):
    f = urljoin(u, src)
    if re.search(r"jquery|bootstrap|appinsights|polyfill", f, re.I): continue
    j = look(f); hits(j)
for u in ["https://bristolwastecompany.co.uk/household/bins-and-recycling-collection-days/", "https://bristolwastecompany.co.uk/household/festive/", "https://www.bristol.gov.uk/residents/bins-and-recycling/bins-and-recycling-collection-dates"]:
    t = look(u)
    print("  title", re.findall(r"<title>(.*?)</title>", t, re.S)[:1])
    for l in sorted(set(re.findall(r'(?:href|src|action)="([^"]*(?:collection|calendar|portal|api|widget|form)[^"]*)"', t, re.I)))[:25]: print("  link", l[:200])
    txt = re.sub(r"\s+", " ", re.sub(r"<script.*?</script>|<style.*?</style>|<[^>]+>", " ", t, flags=re.S))
    for m in list(re.finditer(r"(maintenance|unavailable|new (?:system|calendar|website|tool)|collection calendar|check your)", txt, re.I))[:6]: print("  text", txt[max(0,m.start()-120):m.end()+200])
