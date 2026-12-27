"""Temporary: where does the council send people for dates now?"""
import re, requests
from urllib.parse import urljoin
s = requests.Session()
def look(url):
    try:
        r = s.get(url, timeout=20)
    except Exception as e:
        print("##", url, type(e).__name__); return "", url
    print("##", r.status_code, r.url[:200], len(r.text), r.headers.get("server"), r.headers.get("cf-mitigated"))
    return r.text, r.url
def text(t): return re.sub(r"\s+", " ", re.sub(r"<script.*?</script>|<style.*?</style>|<[^>]+>", " ", t, flags=re.S))
t, u = look("https://www.bristol.gov.uk/residents/bins-and-recycling/bins-and-recycling-collection-dates")
i = t.find("<h1"); print(text(t[i:])[:2500])
for h, l in re.findall(r'<a[^>]+href="([^"]+)"[^>]*>(.*?)</a>', t[i:], re.S)[:40]: print("  link", h[:200], "|", text(l)[:80])
for u0 in ["https://waste.bristol.gov.uk/robots.txt", "https://waste.bristol.gov.uk/", "https://waste.bristol.gov.uk/christmas-tree-collection"]:
    t, u = look(u0); print(text(t)[:900])
    for h in sorted(set(re.findall(r'(?:href|src|action)="([^"]+)"', t)))[:40]: print("  ref", h[:200])
    for f in re.findall(r"<form.*?</form>", t, re.S)[:3]: print("  form", re.sub(r"\s+", " ", f)[:1200])
