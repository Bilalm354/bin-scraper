"""Temporary: what does Bristol's API answer now? Uses City Hall only."""
import json, requests
H = {"Ocp-Apim-Subscription-Key": "47ffd667d69c4a858f92fc38dc24b150",
     "Origin": "https://bristolcouncil.powerappsportals.com",
     "Referer": "https://bristolcouncil.powerappsportals.com/"}
B = "https://bcprdapidyna002.azure-api.net/"
def show(n, r):
    print("==", n, r.status_code, dict((k, v) for k, v in r.headers.items() if k.lower() in ("content-type", "server", "retry-after", "www-authenticate")))
    print(r.text[:1500])
def post(path, body):
    try:
        return requests.post(B + path, headers=H, json=body, timeout=40)
    except Exception as e:
        print("==", path, type(e).__name__); return None
r = requests.get("https://bristolcouncil.powerappsportals.com/completedynamicformunauth/", params={"servicetypeid": "7dce896c-b3ba-ea11-a812-000d3a7f1cdc"}, timeout=40)
print("portal", r.status_code, len(r.text))
r = post("bcprdfundyna001-llpg/LLPGService", {"postcode": "BS1 5TR"})
uprns = []
if r is not None:
    print("llpg", r.status_code)
    try:
        d = r.json(); rows = d.get("data", d) if isinstance(d, dict) else d
        uprns = [str(x.get("UPRN") or x.get("GAZ_ID") or "").replace("UPRN", "") for x in rows][:3]; print("rows", len(rows), "keys", list(rows[0]))
    except Exception as e:
        print(type(e).__name__, r.text[:300])
for u in ["116638"] + uprns[:1]:
    for v in {u, u.lstrip("0")}:
        r = post("bcprdfundyna001-alloy/NextCollectionDates", {"uprn": v})
        if r is not None: show("dates len %d" % len(v), r)
