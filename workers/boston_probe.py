"""Temporary: can an undisguised client use Boston's checker? Prints no addresses."""
import re
import requests
from urllib.parse import urljoin
from bs4 import BeautifulSoup

URL = "https://www.boston.gov.uk/findwastecollections"

def show(step, r):
    title = re.search(r"<title>(.*?)</title>", r.text, re.S)
    print(step, r.status_code, "server:", r.headers.get("server"),
          "cf-mitigated:", r.headers.get("cf-mitigated"),
          "title:", title.group(1).strip()[:60] if title else None)

s = requests.Session()
r = s.get("https://www.boston.gov.uk/robots.txt", timeout=30)
show("robots", r)
if r.ok:
    print(r.text[:1200])
r = s.get(URL, timeout=30)
show("form", r)
form = BeautifulSoup(r.text, "html.parser").find("form", action=re.compile("processsubmission"))
print("form found:", bool(form))
if form:
    f = {i["name"]: i.get("value") or "" for i in form.find_all("input")
         if i.get("name") and i.get("type") in ("hidden", "text")}
    key = next(k for k in f if k.endswith("_COLLECTIONS_SEARCHPOSTCODE"))
    f[key] = "PE21 8QR"  # The council's own offices.
    b = form.find("button", attrs={"name": re.compile("_FORMACTION_NEXT$")})
    f[b["name"]] = b["value"]
    r = s.post(urljoin(URL, form["action"]), data=f, headers={"Referer": URL}, timeout=30)
    show("search", r)
    sel = BeautifulSoup(r.text, "html.parser").find("select", id=re.compile("_ADDRESS_ADDRESSUPRN$"))
    print("address list found:", bool(sel), "options:", len(sel.find_all("option")) if sel else 0)
