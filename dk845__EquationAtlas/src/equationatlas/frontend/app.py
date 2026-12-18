import html, json, platform, shutil, subprocess

import fitz
import pandas as pd
import streamlit as st
import streamlit.components.v1 as components

from src.frontend import core

st.set_page_config(page_title="EquationAtlas", layout="wide")
core.init()
state = st.session_state
state.setdefault("page", "Overview")
state.setdefault("open", True)

PAGES = {
    "Overview": "dashboard", "Research Library": "library_books", "Paper Explorer": "article",
    "Knowledge Atlas": "hub", "Equation Intelligence": "function",
    "Research Assistant": "forum", "Research Gap Intelligence": "travel_explore",
    "Data Pipeline": "account_tree", "Evaluation": "fact_check", "Settings": "settings",
}
width = 250 if state.open else 76

st.markdown(f"""<style>
h1,h2,h3 {{font-family:Georgia,'Times New Roman',serif!important;color:#174B38}}
header[data-testid="stHeader"] {{display:none}}
.block-container {{max-width:100%;padding:1.5rem {width + 32}px 3rem 2rem}}
.st-key-nav {{position:fixed;top:0;right:0;bottom:0;width:{width}px!important;background:#E8EFEA;
 border-left:1px solid #D9DFDA;padding:1rem .6rem;overflow-y:auto;z-index:100;gap:.3rem}}
.st-key-nav button {{justify-content:flex-start;border:0;background:transparent;border-radius:3px}}
.st-key-nav button[kind="primary"] {{background:#174B38;color:#fff}}
.brand {{font:700 1.7rem Georgia,serif;color:#174B38;border-bottom:3px double #174B38;
 padding-bottom:.4rem;margin-bottom:1rem}}
</style>""", unsafe_allow_html=True)


def go(page, doc=None, number=None):
    state.page = page
    if doc:
        state.doc = doc
        state.pg = max(number or 1, 1)


def toggle():
    state.open = not state.open


with st.container(key="nav"):
    st.button("Collapse" if state.open else "", icon=":material/menu:", on_click=toggle,
              key="toggle", width="stretch", help="Collapse or expand navigation")
    for name, icon in PAGES.items():
        st.button(name if state.open else "", icon=f":material/{icon}:", key=f"nav_{name}",
                  help=name, on_click=go, args=(name,), width="stretch",
                  type="primary" if state.page == name else "secondary")

docs = core.query("SELECT * FROM docs ORDER BY added DESC")
titles = {d["id"]: d["title"] for d in docs}

left, right = st.columns([2, 3], vertical_alignment="center")
left.markdown('<div class="brand">EquationAtlas</div>', unsafe_allow_html=True)
term = right.text_input("Search", placeholder="Search all indexed papers",
                        label_visibility="collapsed")
failed = sum(d["status"] == "Failed" for d in docs)
st.caption(f"{len(docs)} documents indexed. " +
           (f"{failed} failed, see Data Pipeline." if failed else "No processing failures."))


def cite(row, key):
    """A source line with a button that opens the passage."""
    where = f"page {row['page']}" if row["page"] else "dataset record, no page"
    st.button(f"{titles.get(row['doc'], '?')}, {where}", key=key, on_click=go,
              args=("Paper Explorer", row["doc"], row["page"]), type="tertiary")


def items(kind, doc=None):
    sql, args = "SELECT * FROM items WHERE kind=?", [kind]
    if doc:
        sql, args = sql + " AND doc=?", args + [doc]
    return core.query(sql, args)


def pick(label="Paper"):
    if state.get("doc") not in titles:
        state.doc = next(iter(titles))
    return st.selectbox(label, list(titles), format_func=titles.get, key="doc")


def graph(nodes, edges, flow):
    colors = {"Paper": "#174B38", "Concept": "#69736D", "Equation": "#A63232"}
    data_n = [{"id": i, "label": label, "title": tip, "group": group,
               "color": colors.get(group, "#174B38")} for i, label, group, tip in nodes]
    data_e = [{"from": a, "to": b, "label": text, "arrows": "to"} for a, b, text in edges]
    layout = {"hierarchical": {"direction": "UD", "sortMethod": "directed"}} if flow else {}
    options = {"layout": layout, "interaction": {"hover": True}, "physics": {"enabled": not flow},
               "nodes": {"shape": "box", "font": {"color": "#fff"}},
               "edges": {"color": "#69736D", "font": {"size": 10}}}
    safe = lambda x: json.dumps(x).replace("</", "<\\/")
    components.html(f"""<script src="https://cdn.jsdelivr.net/npm/vis-network@9.1.9/standalone/umd/vis-network.min.js"></script>
<div id="g" style="height:540px;border:1px solid #D9DFDA;background:#fff"></div>
<script>new vis.Network(document.getElementById('g'),
{{nodes:new vis.DataSet({safe(data_n)}),edges:new vis.DataSet({safe(data_e)})}},{safe(options)});</script>""",
                    height=550)


page = state.page
if term:
    st.header(f"Results for “{term}”")
    hits = core.search(term, top=8)
    for n, hit in enumerate(hits):
        st.write(hit["text"][:350])
        cite(hit, f"s{n}")
    if not hits:
        st.info("No matching passages. Try other words, or clear the search box.")
    st.stop()

st.header(page)
if not docs and page not in ("Research Library", "Settings", "Evaluation"):
    st.info("No papers yet. Add a PDF or a CSV sample to get started.")
    st.button("Open Research Library", on_click=go, args=("Research Library",))
    st.stop()

if page == "Overview":
    for col, label, value in zip(st.columns(4), ["Papers", "Equation candidates", "Passages",
                                                 "Limitation statements"],
                                 [len(docs), len(items("equation")), len(items("passage")),
                                  len(items("limitation"))]):
        col.metric(label, value)
    frame = pd.DataFrame(docs)
    a, b = st.columns([3, 2])
    a.subheader("Recently processed")
    a.dataframe(frame[["title", "domain", "status", "added"]].head(10), hide_index=True)
    b.subheader("Domains")
    b.bar_chart(frame.domain.value_counts(), color="#174B38")

elif page == "Research Library":
    domain = st.selectbox("Domain for new documents", ["Computer Science", "Mathematics", "Biology"])
    upload, dataset = st.tabs(["Upload PDFs", "Import CSV sample"])
    with upload:
        files = st.file_uploader("PDF files", type="pdf", accept_multiple_files=True)
        if st.button("Process files", disabled=not files, type="primary"):
            bar = st.progress(0.0)
            for n, f in enumerate(files, 1):
                core.add_pdf(f.name, f.getvalue(), domain)
                bar.progress(n / len(files))
            st.rerun()
    with dataset:
        found = sorted((core.ROOT / "data" / "raw").rglob("*.csv"))
        path = st.selectbox("CSV file", found, format_func=lambda p: str(p.relative_to(core.ROOT)))
        limit = st.number_input("Rows to import", 1, 500, 25)
        if st.button("Import rows", disabled=not found):
            try:
                with st.spinner("Importing"):
                    core.add_csv(path, domain, limit)
                st.rerun()
            except ValueError as exc:
                st.error(str(exc))
    if docs:
        frame = pd.DataFrame(docs)
        chosen = st.multiselect("Filter by domain", sorted(frame.domain.unique()))
        if chosen:
            frame = frame[frame.domain.isin(chosen)]
        st.dataframe(frame[["title", "domain", "pages", "status", "added"]], hide_index=True)
        target = pick("Manage document")
        a, b = st.columns(2)
        a.button("Open in Paper Explorer", on_click=go, args=("Paper Explorer", target, 1))
        if b.checkbox("Confirm deletion") and b.button("Delete document"):
            core.delete(target)
            st.rerun()

elif page == "Paper Explorer":
    doc = pick()
    record = next(d for d in docs if d["id"] == doc)
    viewer, extracted = st.columns([1, 1])
    pdf_path = core.PDF_DIR / f"{doc}.pdf"
    with viewer:
        if pdf_path.exists() and record["pages"]:
            state.pg = min(max(state.get("pg", 1), 1), record["pages"])
            number = st.number_input("Page", 1, record["pages"], key="pg")
            with fitz.open(pdf_path) as pdf:
                st.image(pdf[number - 1].get_pixmap(dpi=120).tobytes("png"), width="stretch")
        else:
            st.info("This document came from a dataset record, so there is no PDF to show.")
    with extracted:
        passages = items("passage", doc)
        sections = list(dict.fromkeys(p["section"] for p in passages))
        section = st.selectbox("Section", sections) if sections else None
        with st.container(height=650):
            for n, p in enumerate([p for p in passages if p["section"] == section]):
                st.write(p["text"])
                if p["page"]:
                    st.button(f"Show page {p['page']}", key=f"p{n}", on_click=go,
                              args=(page, doc, p["page"]), type="tertiary")

elif page == "Knowledge Atlas":
    doc = pick()
    mode = st.radio("View", ["Reading flow", "Dependency graph"], horizontal=True)
    if mode == "Reading flow":
        first = {}
        for p in items("passage", doc):
            first.setdefault(p["section"], p)
        order = ["Abstract", "Problem", "Methodology", "Experiment", "Results",
                 "Limitations", "Conclusion"]
        found = [s for s in order if s in first]
        graph([(s, s, s, first[s]["text"][:300]) for s in found],
              [(a, b, "then") for a, b in zip(found, found[1:])], True)
        for s in found:
            st.markdown(f"**{s}**")
            cite(first[s], f"f{s}")
    else:
        passages, equations = items("passage", doc), items("equation", doc)[:15]
        nodes, edges = [("paper", titles[doc][:40], "Paper", titles[doc])], []
        for c in core.concepts(doc):
            nodes.append((c, c, "Concept", c))
            edges.append(("paper", c, "mentions"))
        for n, eq in enumerate(equations):
            nodes.append((f"e{n}", eq["text"][:30], "Equation", f"Page {eq['page']}: {eq['text']}"))
            near = " ".join(p["text"] for p in passages if p["page"] == eq["page"]).lower()
            linked = [c for c, _, g, _ in nodes if g == "Concept" and c in near][:2]
            edges += [(c, f"e{n}", "same page") for c in linked] or [("paper", f"e{n}", "contains")]
        show = st.multiselect("Node types", ["Concept", "Equation"], ["Concept", "Equation"])
        keep = [x for x in nodes if x[2] in show + ["Paper"]]
        ids = {x[0] for x in keep}
        graph(keep, [e for e in edges if e[0] in ids and e[1] in ids], False)
        st.caption("Links show co-occurrence, not a proven mathematical dependency.")

elif page == "Equation Intelligence":
    needle = st.text_input("Filter equations")
    found = [e for e in items("equation") if needle.lower() in e["text"].lower()]
    st.caption(f"{len(found)} candidates detected from text. PDF extraction can distort symbols, "
               "so check each against the source page.")
    for n, eq in enumerate(found[:30]):
        with st.expander(eq["text"]):
            st.code(eq["text"], language=None)
            context = [p for p in items("passage", eq["doc"])
                       if p["page"] == eq["page"] and eq["text"] in p["text"]]
            if context:
                st.write(context[0]["text"])
            tex = st.text_input("Corrected LaTeX", key=f"tex{n}")
            if tex:
                st.latex(tex)
            cite(eq, f"e{n}")

elif page == "Research Assistant":
    st.caption("Answers are passages retrieved from your papers. No language model is connected yet.")
    chosen = st.multiselect("Limit to papers", list(titles), format_func=titles.get)
    question = st.chat_input("Ask about your papers")
    if question:
        state.question = question
    if state.get("question"):
        st.chat_message("user").write(state.question)
        hits = core.search(state.question, chosen)
        with st.chat_message("assistant"):
            if not hits:
                st.write("I found no supporting passage in the selected papers.")
            for n, hit in enumerate(hits):
                st.markdown(f"<blockquote>{html.escape(hit['text'][:600])}</blockquote>",
                            unsafe_allow_html=True)
                cite(hit, f"a{n}")

elif page == "Research Gap Intelligence":
    doc = pick()
    stated = items("limitation", doc)
    st.caption("Limitations matched by wording in this paper, compared only with your indexed papers.")
    if not stated:
        st.info("No limitation wording detected. This does not mean the paper has no limitations.")
    for n, gap in enumerate(stated):
        with st.expander(gap["text"][:130]):
            st.write(gap["text"])
            cite(gap, f"g{n}")
            st.markdown("**Closest passages in other papers**")
            related = core.search(gap["text"], exclude=doc, top=3)
            for m, hit in enumerate(related):
                st.write(f"{hit['text'][:300]} (text similarity {hit['score']:.2f})")
                cite(hit, f"g{n}_{m}")
            if not related:
                st.write("None found in this corpus. That is not evidence of novelty.")
            st.markdown("**Question to investigate**")
            st.write("What experiment would test whether this limitation can be removed?")
            key = f"{doc}:{gap['text']}"
            saved = core.query("SELECT status FROM reviews WHERE key=?", (key,))
            options = ["Unverified", "Confirmed open", "Addressed elsewhere", "Not a gap"]
            status = st.selectbox("Your verdict", options, key=f"v{doc}{n}",
                                  index=options.index(saved[0]["status"]) if saved else 0)
            core.query("INSERT OR REPLACE INTO reviews VALUES(?,?)", (key, status))

elif page == "Data Pipeline":
    frame = pd.DataFrame(docs)
    a, b, c = st.columns(3)
    a.metric("Bronze: raw text saved", len(list(core.BRONZE.glob("*.json"))))
    b.metric("Silver: structured", int((frame.status == "Processed").sum()))
    c.metric("Gold: verified gap reviews", len(core.query(
        "SELECT * FROM reviews WHERE status!='Unverified'")))
    st.dataframe(frame[["title", "status", "seconds", "error", "added"]], hide_index=True)
    target = pick("Reprocess document")
    if st.button("Reprocess"):
        record = next(d for d in docs if d["id"] == target)
        raw = core.BRONZE / f"{target}.json"
        pdf_path = core.PDF_DIR / f"{target}.pdf"
        pages = core.read_pdf(pdf_path) if pdf_path.exists() else json.loads(raw.read_text("utf-8"))
        core.save(target, record["title"], record["domain"], record["source"], pages)
        st.rerun()

elif page == "Evaluation":
    st.write("Upload hand-annotated results: a CSV with columns `gold` and `predicted`, "
             "using 1 for yes and 0 for no.")
    f = st.file_uploader("Annotations", type="csv")
    if f:
        data = pd.read_csv(f)
        if {"gold", "predicted"} <= set(data.columns):
            tp = int(((data.gold == 1) & (data.predicted == 1)).sum())
            a, b = st.columns(2)
            a.metric("Precision", f"{tp / max(int((data.predicted == 1).sum()), 1):.1%}")
            b.metric("Recall", f"{tp / max(int((data.gold == 1).sum()), 1):.1%}")
            st.caption(f"Based on {len(data)} annotated rows.")
        else:
            st.error("The CSV needs columns named gold and predicted.")
    else:
        st.info("Not evaluated yet.")

elif page == "Settings":
    gpu = "Not detected (running on CPU)"
    if shutil.which("nvidia-smi"):
        result = subprocess.run(["nvidia-smi", "--query-gpu=name,memory.total",
                                 "--format=csv,noheader"], capture_output=True, text=True)
        gpu = result.stdout.strip() or gpu
    st.table(pd.DataFrame({"Value": [gpu, platform.python_version(), str(core.DB),
                                     str(core.PDF_DIR), "TF-IDF retrieval, no local LLM"]},
                          index=["GPU", "Python", "Database", "PDF folder", "Models"]))
