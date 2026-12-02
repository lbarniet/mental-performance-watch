"""Collecte bibliographique MVP — sources ouvertes uniquement."""
import json, os, re, time, hashlib
from pathlib import Path
from datetime import datetime, timedelta, timezone
import requests

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "site" / "articles.json"
TOPICS = json.loads((ROOT / "data/topics.json").read_text(encoding="utf-8"))
JOURNALS = json.loads((ROOT / "data/journals.json").read_text(encoding="utf-8"))
YEARS_BACK = int(os.getenv("YEARS_BACK", "5"))
MAILTO = os.getenv("CROSSREF_MAILTO", "")

def norm(s):
    return re.sub(r"\W+", " ", (s or "").lower()).strip()

def abstract_from_openalex(inv):
    if not inv: return ""
    words = []
    for word, positions in inv.items():
        for p in positions:
            words.append((p, word))
    return " ".join(w for _, w in sorted(words))

def match_topics(title, abstract):
    text = norm(title + " " + abstract)
    matches = []
    for topic in TOPICS:
        if any(norm(k) in text for k in topic["keywords"]):
            matches.append(topic["id"])
    return matches

def request_json(url, params=None):
    try:
        r = requests.get(url, params=params, timeout=30, headers={"User-Agent":"MentalPerformanceWatch/0.1 (academic literature monitoring)"})
        r.raise_for_status()
        return r.json()
    except Exception as e:
        print(f"[WARN] {url}: {e}")
        return {}

def from_openalex(date_from):
    params = {"search":"sport athlete psychology","filter":f"from_publication_date:{date_from},type:article|review","per-page":100,"sort":"publication_date:desc"}
    data = request_json("https://api.openalex.org/works", params)
    out = []
    for x in data.get("results", []):
        title = x.get("title") or ""
        abstract = abstract_from_openalex(x.get("abstract_inverted_index"))
        cats = match_topics(title, abstract)
        # Keep relevant items only; journal title and topic matching are both accepted.
        source = (x.get("primary_location") or {}).get("source") or {}
        journal = source.get("display_name","")
        if cats or journal in JOURNALS:
            out.append({
                "title":title, "authors":[a.get("author",{}).get("display_name","") for a in x.get("authorships",[])[:12]],
                "year":x.get("publication_year"), "date":x.get("publication_date"),
                "journal":journal, "doi":x.get("doi"), "url":x.get("doi") or x.get("id"),
                "abstract":abstract, "source":"OpenAlex", "topic_ids":cats,
                "type":x.get("type"), "open_access":(x.get("open_access") or {}).get("is_oa",False)
            })
    return out

def from_crossref(date_from):
    params={"filter":f"from-pub-date:{date_from},type:journal-article","rows":100,"sort":"published","order":"desc"}
    if MAILTO: params["mailto"]=MAILTO
    data=request_json("https://api.crossref.org/works",params).get("message",{}).get("items",[])
    out=[]
    journal_norm={norm(j):j for j in JOURNALS}
    for x in data:
        title=(x.get("title") or [""])[0]
        journal=(x.get("container-title") or [""])[0]
        abstract=re.sub("<[^>]+>"," ",x.get("abstract",""))
        cats=match_topics(title,abstract)
        if cats or norm(journal) in journal_norm:
            date_parts=(x.get("published-online") or x.get("published-print") or {}).get("date-parts",[[None]])
            year=(date_parts[0][0] if date_parts and date_parts[0] else None)
            doi=x.get("DOI")
            out.append({
                "title":title,"authors":[a.get("given","")+" "+a.get("family","") for a in x.get("author",[])[:12]],
                "year":year,"date":str(year) if year else None,"journal":journal,"doi":("https://doi.org/"+doi if doi else None),
                "url":("https://doi.org/"+doi if doi else x.get("URL")),"abstract":abstract,
                "source":"Crossref","topic_ids":cats,"type":x.get("type"),"open_access":None
            })
    return out

def from_europe_pmc(date_from):
    q=f'(EXT_ID:*) AND FIRST_PDATE:[{date_from} TO 3000-12-31] AND (TITLE_ABS:athlete OR TITLE_ABS:sport OR TITLE_ABS:psycholog*)'
    data=request_json("https://www.ebi.ac.uk/europepmc/webservices/rest/search",{"query":q,"format":"json","pageSize":100,"sort_date":"FIRST_PDATE desc"})
    out=[]
    for x in data.get("resultList",{}).get("result",[]):
        title=x.get("title",""); abstract=x.get("abstractText","")
        cats=match_topics(title,abstract)
        journal=x.get("journalTitle","")
        if cats or norm(journal) in {norm(j) for j in JOURNALS}:
            doi=x.get("doi")
            out.append({"title":title,"authors":[a.get("fullName","") for a in x.get("authorList",{}).get("author",[])[:12]],
                "year":x.get("pubYear"),"date":x.get("firstPublicationDate"),"journal":journal,
                "doi":("https://doi.org/"+doi if doi else None),"url":("https://doi.org/"+doi if doi else x.get("pmid") and "https://pubmed.ncbi.nlm.nih.gov/"+x["pmid"]),
                "abstract":abstract,"source":"Europe PMC","topic_ids":cats,"type":x.get("pubType"),"open_access":x.get("isOpenAccess")=="Y"})
    return out

def deduplicate(items):
    result={}
    for item in items:
        key=norm(item.get("doi") or "") or norm(item.get("title") or "")
        if not key: continue
        if key not in result: result[key]=item
        else:
            old=result[key]
            old["sources"]=sorted(set(old.get("sources",[old.get("source")]) + [item.get("source")]))
            old["topic_ids"]=sorted(set(old.get("topic_ids",[]) + item.get("topic_ids",[])))
            if len(item.get("abstract","")) > len(old.get("abstract","")): old["abstract"]=item["abstract"]
            if not old.get("doi") and item.get("doi"): old["doi"]=item["doi"]
    return list(result.values())

def main():
    date_from=(datetime.now(timezone.utc)-timedelta(days=365*YEARS_BACK)).date().isoformat()
    items=[]
    for fn in (from_openalex,from_crossref,from_europe_pmc):
        print(f"[INFO] Collecting from {fn.__name__}")
        items.extend(fn(date_from))
        time.sleep(1)
    items=deduplicate(items)
    for x in items:
        x.setdefault("sources",[x.get("source","")])
        x["category_ids"]=sorted({t["category"] for t in TOPICS if t["id"] in x.get("topic_ids",[])})
        x["detected_at"]=datetime.now(timezone.utc).isoformat()
        x["reading_note"]={"status":"not_generated","method":"","results":"","discussion":"","limitations":"","perspectives":""}
    OUT.parent.mkdir(parents=True,exist_ok=True)
    OUT.write_text(json.dumps(sorted(items,key=lambda z:z.get("date") or "",reverse=True),ensure_ascii=False,indent=2),encoding="utf-8")
    print(f"[DONE] {len(items)} publications written to {OUT}")

if __name__=="__main__": main()
