"""DemoKart: the demo shop BreakMyApp attacks. It has 13 deliberately planted bugs.

The agent is never told about these bugs and never reads planted_bugs.json; only
tools/score.py does, after a run, to count what was found.

Every bug has a fix switch. Turn bugs off while the shop runs with
`python demo_shop/fix.py B01`, or POST /__demo/fix/B01 (and /__demo/reset).
Switches live in demo_shop/fixes.json, which is read on every request.

Bugs (see planted_bugs.json for the rule each one breaks):
  B01 negative quantity gives a negative total        B07 a 10,000-character review crashes the page
  B02 GET /api/products/{pid} crashes for a bad id    B08 a huge quantity shows NaN in the cart
  B03 "Today's Deals" leads to a missing page         B09 checkout with an empty cart throws a JS error
  B04 double-clicking Place order makes two orders    B10 POST /api/cart crashes when quantity is text
  B05 a coupon can be applied again and again         B11 POST /api/cart trusts a price sent by the client
  B06 sign-up accepts an empty form                   B12 a product image is missing
  B13 the banner promises free delivery above ₹999, but delivery is charged until ₹1,499

Run:  uvicorn demo_shop.app:app --port 8000
"""
from __future__ import annotations

import html
import json
import re
import uuid
from datetime import datetime
from pathlib import Path

from fastapi import FastAPI, HTTPException, Request
from fastapi.responses import HTMLResponse, RedirectResponse, Response
from pydantic import BaseModel

from . import campus, duel_monitor as duel

FIXES_FILE = Path(__file__).with_name("fixes.json")
BUG_IDS = [f"B{n:02d}" for n in range(1, 14)]


def fixed(bug: str) -> bool:
    try:
        return bug in json.loads(FIXES_FILE.read_text(encoding="utf-8"))
    except (FileNotFoundError, json.JSONDecodeError):
        return False


def set_fixes(fixes: set[str]) -> None:
    FIXES_FILE.write_text(json.dumps(sorted(fixes)), encoding="utf-8")


PRODUCTS = {
    1: {"id": 1, "name": "Wireless Earbuds", "price": 1499, "image": "/static/img/earbuds.svg",
        "blurb": "30-hour battery, deep bass and a pocket-sized case."},
    2: {"id": 2, "name": "Smart Watch", "price": 3999, "image": "/static/img/watch.svg",
        "blurb": "Heart rate, sleep tracking and a week of battery."},
    3: {"id": 3, "name": "Power Bank 20000mAh", "price": 1299, "image": "/static/img/powerbank.svg",
        "blurb": "Charges a phone four times. Fast-charge ready."},
    4: {"id": 4, "name": "Bluetooth Speaker", "price": 2499, "image": "/static/img/speaker.svg",
        "blurb": "Waterproof, loud, and it floats."},
}
COUPON = {"code": "WELCOME500", "amount": 500, "min_order": 999}
DELIVERY = {"fee": 49, "free_above": 999}   # what the banner promises


def delivery_fee(subtotal) -> int:
    """BUG B13: the code uses ₹1,499 as the free-delivery threshold instead of the ₹999 the banner promises."""
    threshold = DELIVERY["free_above"] if fixed("B13") else 1499
    return 0 if subtotal <= 0 or subtotal >= threshold else DELIVERY["fee"]

SESSIONS: dict[str, dict] = {}   # sid -> {"cart": {pid: {"qty", "price"}}, "coupons": [...], "reviews": {pid: [...]}}
ORDERS: list[dict] = []
ACCOUNTS: list[dict] = []
# A test account for trying "test behind a login" (demo data, not a real person).
TEST_ACCOUNT = {"name": "Demo Tester", "email": "tester@demokart.test", "password": "demokart-test-1"}

app = FastAPI(title="DemoKart API", version="2.0",
              description="A small shop with deliberately planted bugs, used to test BreakMyApp.")


@app.middleware("http")
async def duel_watch(request: Request, call_next):
    """During a duel: rate-limit phones and note planted bugs that show up as crashes or missing pages."""
    if duel.too_fast(request):
        return Response("Slow down a little", status_code=429)
    path = request.url.path
    if request.method == "GET" and path == "/checkout" and not fixed("B09") and request.cookies.get("sid") \
            and not SESSIONS.get(request.cookies["sid"], {}).get("cart"):
        duel.hit(request, "B09")
    response = await call_next(request)
    if response.status_code >= 500:
        if re.fullmatch(r"/api/products/[^/]+", path):
            duel.hit(request, "B02")
        elif path == "/api/cart":
            duel.hit(request, "B10")
        elif re.fullmatch(r"/products/\d+", path):
            duel.hit(request, "B07")
    elif response.status_code == 404 and path == "/deals":
        duel.hit(request, "B03")
    elif response.status_code == 404 and path == "/static/img/watch-hero.png":
        duel.hit(request, "B12")
    return response


def observe(request: Request, view: dict) -> dict:
    """During a duel: note planted bugs visible in a cart."""
    if not duel.active():
        return view
    lines = view["items"]
    if any(i["quantity"] < 1 for i in lines) or (isinstance(view["total"], (int, float)) and view["total"] < 0):
        duel.hit(request, "B01")
    if any(isinstance(view[k], str) for k in ("subtotal", "total")):
        duel.hit(request, "B08")
    if any(i["price"] != PRODUCTS[i["product_id"]]["price"] for i in lines):
        duel.hit(request, "B11")
    if len(view["coupons"]) > 1:
        duel.hit(request, "B05")
    sub = view["subtotal"]
    if lines and view["delivery"] and isinstance(sub, (int, float)) and sub >= DELIVERY["free_above"]:
        duel.hit(request, "B13")
    return view


@app.middleware("http")
async def session_cookie(request: Request, call_next):
    sid = request.cookies.get("sid") or uuid.uuid4().hex
    request.state.sid = sid
    response = await call_next(request)
    if request.cookies.get("sid") != sid:
        response.set_cookie("sid", sid, httponly=True, samesite="lax")
    return response


def session(request: Request) -> dict:
    return SESSIONS.setdefault(request.state.sid, {"cart": {}, "coupons": [], "reviews": {}})


def amount(value):
    """How the API sends money. BUG B08: amounts of a crore or more become text like "15000.0 Cr"."""
    if not fixed("B08") and abs(value) >= 10_000_000:
        return f"{value / 10_000_000:.1f} Cr"
    return value


def cart_view(sess: dict) -> dict:
    items, subtotal = [], 0
    for pid, line in sess["cart"].items():
        product = PRODUCTS[pid]
        line_total = line["price"] * line["qty"]
        subtotal += line_total
        items.append({"product_id": pid, "name": product["name"], "image": product["image"],
                      "price": line["price"], "quantity": line["qty"], "line_total": amount(line_total)})
    discount = COUPON["amount"] * len(sess["coupons"])
    delivery = delivery_fee(subtotal) if items else 0
    total = (max(0, subtotal - discount) if discount else subtotal) + delivery
    return {"items": items, "subtotal": amount(subtotal), "discount": amount(discount), "delivery": delivery,
            "total": amount(total), "coupons": sess["coupons"]}


async def read_json(request: Request) -> dict:
    try:
        body = await request.json()
    except Exception:
        raise HTTPException(400, "Body must be JSON")
    if not isinstance(body, dict):
        raise HTTPException(400, "Body must be a JSON object")
    return body


def is_int(value) -> bool:
    return isinstance(value, int) and not isinstance(value, bool)


# ------------------------------------------------------------------ API

class CouponIn(BaseModel):
    code: str


class OrderIn(BaseModel):
    name: str
    address: str
    phone: str


class SignupIn(BaseModel):
    name: str
    email: str
    password: str


class ReviewIn(BaseModel):
    text: str


@app.get("/api/products")
def list_products():
    return list(PRODUCTS.values())


@app.get("/api/products/{pid}")
def get_product(pid: int):
    if fixed("B02") and pid not in PRODUCTS:
        raise HTTPException(404, "No such product")
    return PRODUCTS[pid]  # BUG B02: KeyError -> 500 for an id that doesn't exist


CART_BODY = {"content": {"application/json": {"schema": {
    "type": "object", "required": ["product_id", "quantity"],
    "properties": {"product_id": {"type": "integer"}, "quantity": {"type": "integer"},
                   "price": {"type": "integer", "description": "Unit price in rupees, as shown on the page"}}}}},
    "required": True}


@app.post("/api/cart", openapi_extra={"requestBody": CART_BODY})
async def add_to_cart(request: Request):
    body = await read_json(request)
    pid = body.get("product_id")
    if not is_int(pid):
        raise HTTPException(422, "product_id must be a whole number")
    if pid not in PRODUCTS:
        raise HTTPException(404, "No such product")
    if fixed("B10"):
        if not is_int(body.get("quantity")):
            raise HTTPException(422, "quantity must be a whole number")
        qty = body["quantity"]
    else:
        qty = int(body["quantity"])  # BUG B10: "abc", null or a missing quantity crash with a 500
    if fixed("B01") and qty < 1:
        raise HTTPException(422, "Quantity must be at least 1")
    price = PRODUCTS[pid]["price"]
    client_price = body.get("price")
    if not fixed("B11") and is_int(client_price):
        price = client_price  # BUG B11: the server believes the price the browser sends
    sess = session(request)
    line = sess["cart"].setdefault(pid, {"qty": 0, "price": price})
    line["qty"] += qty
    line["price"] = price
    return observe(request, cart_view(sess))


@app.get("/api/cart")
def get_cart(request: Request):
    return observe(request, cart_view(session(request)))


@app.post("/api/cart/coupon")
def apply_coupon(body: CouponIn, request: Request):
    sess = session(request)
    code = body.code.strip().upper()
    if code != COUPON["code"]:
        raise HTTPException(400, "That coupon code isn't valid")
    subtotal = sum(line["price"] * line["qty"] for line in sess["cart"].values())
    if subtotal < COUPON["min_order"]:
        raise HTTPException(400, f"{COUPON['code']} needs an order of ₹{COUPON['min_order']} or more")
    if fixed("B05") and code in sess["coupons"]:
        raise HTTPException(409, "This coupon is already applied")
    sess["coupons"].append(code)  # BUG B05: no check for a coupon that's already applied
    return observe(request, cart_view(sess))


@app.post("/api/orders", status_code=201)
def place_order(body: OrderIn, request: Request):
    if not (body.name.strip() and body.address.strip() and body.phone.strip()):
        raise HTTPException(422, "Name, address and phone are required")
    sess = session(request)
    if not sess["cart"]:
        raise HTTPException(400, "Your cart is empty")
    view = cart_view(sess)
    order = {"id": uuid.uuid4().hex[:8].upper(), "sid": request.state.sid, "name": body.name,
             "address": body.address, "phone": body.phone, "items": view["items"], "total": view["total"],
             "created": datetime.now().isoformat(timespec="seconds")}
    if not fixed("B04") and any(o["sid"] == request.state.sid and o["items"] == order["items"] for o in ORDERS):
        duel.hit(request, "B04")
    ORDERS.append(order)
    if fixed("B04"):
        sess["cart"], sess["coupons"] = {}, []
    # BUG B04: without the fix the cart is never emptied, so a second click places a second order
    return {"order_id": order["id"], "total": order["total"]}


@app.get("/api/orders")
def list_orders(request: Request):
    return [{"id": o["id"], "total": o["total"], "items": len(o["items"]), "created": o["created"]}
            for o in ORDERS if o["sid"] == request.state.sid]


@app.post("/api/signup", status_code=201)
def signup(body: SignupIn, request: Request):
    if fixed("B06") and not (body.name.strip() and re.fullmatch(r"[^@\s]+@[^@\s]+\.[^@\s]+", body.email.strip())
                             and len(body.password) >= 8):
        raise HTTPException(422, "Enter your name, a valid email and a password of 8+ characters")
    if not (body.name.strip() and body.email.strip() and body.password):
        duel.hit(request, "B06")
    ACCOUNTS.append({"name": body.name, "email": body.email, "password": body.password})  # BUG B06: empty fields are accepted
    return {"message": f"Welcome, {body.name}! Your account is ready."}


class LoginIn(BaseModel):
    email: str = ""
    password: str = ""


class AccountIn(BaseModel):
    display_name: str = ""


def user_of(request: Request) -> dict | None:
    return session(request).get("user")


@app.post("/api/login")
def login(body: LoginIn, request: Request):
    """The members area is built carefully on purpose: it adds pages to test, not planted bugs."""
    email = body.email.strip().lower()
    match = next((a for a in [TEST_ACCOUNT, *ACCOUNTS] if a["email"].strip().lower() == email and email
                  and a.get("password") and a["password"] == body.password), None)
    if not match:
        raise HTTPException(401, "That email and password don't match an account")
    session(request)["user"] = {"name": match["name"] or "there", "email": match["email"]}
    return {"message": f"Signed in as {match['email']}"}


@app.post("/api/account")
def update_account(body: AccountIn, request: Request):
    user = user_of(request)
    if not user:
        raise HTTPException(401, "Sign in first")
    name = body.display_name.strip()
    if not 1 <= len(name) <= 40:
        raise HTTPException(422, "Your display name must be 1 to 40 characters")
    user["name"] = name
    return {"message": "Saved"}


@app.get("/api/account")
def get_account(request: Request):
    user = user_of(request)
    if not user:
        raise HTTPException(401, "Sign in first")
    return user


@app.post("/api/products/{pid}/reviews", status_code=201)
def add_review(pid: int, body: ReviewIn, request: Request):
    if pid not in PRODUCTS:
        raise HTTPException(404, "No such product")
    text = body.text.strip()
    if not text:
        raise HTTPException(422, "Write something in your review")
    if fixed("B07") and len(text) > 2000:
        raise HTTPException(422, "Reviews can be up to 2,000 characters")
    session(request)["reviews"].setdefault(pid, []).append(text)
    return {"message": "Thanks! Your review is posted."}


# ------------------------------------------------------------------ demo controls (never scanned)

@app.post("/__demo/fix/{bug_id}", include_in_schema=False)
def demo_fix(bug_id: str):
    bug_id = bug_id.upper()
    if bug_id not in BUG_IDS:
        raise HTTPException(404, "Unknown bug")
    current = set(json.loads(FIXES_FILE.read_text(encoding="utf-8"))) if FIXES_FILE.exists() else set()
    set_fixes(current | {bug_id})
    return demo_status()


@app.post("/__demo/reset", include_in_schema=False)
def demo_reset():
    set_fixes(set())
    SESSIONS.clear()
    ORDERS.clear()
    ACCOUNTS.clear()
    campus.reset()
    return demo_status()


@app.post("/__demo/duel/start", include_in_schema=False)
def duel_start(seconds: int = 60):
    demo_reset()
    return duel.start(max(10, min(seconds, 600)))


@app.post("/__demo/duel/reset", include_in_schema=False)
def duel_reset():
    return duel.reset()


@app.get("/__demo/duel", include_in_schema=False)
def duel_state():
    return duel.state()


@app.get("/play", response_class=HTMLResponse, include_in_schema=False)
def play(n: str | None = None):
    """Duel entry page for phones: pick a nickname, then try to break the shop."""
    if n and n.strip():
        resp = HTMLResponse(f'<meta http-equiv="refresh" content="0;url=/">')
        resp.set_cookie("nick", n.strip()[:20], samesite="lax")
        return resp
    return page("Join the duel", """<div class="hero"><h1>Can you break this shop before the AI does?</h1>
<p>You have 60 seconds. Try anything: odd quantities, coupons, empty forms, double clicks.</p></div>
<div class="card"><form method="get" action="/play" class="stack"><label for="n">Your nickname</label>
<input id="n" name="n" maxlength="20" required placeholder="e.g. Priya"><button style="margin-top:14px">Start breaking</button></form></div>""")


@app.get("/__demo/status", include_in_schema=False)
def demo_status():
    return {bug: fixed(bug) for bug in BUG_IDS}


# ------------------------------------------------------------------ images

IMAGES = {"earbuds": ("🎧", "#dbeafe"), "watch": ("⌚", "#fce7f3"), "powerbank": ("🔋", "#dcfce7"),
          "speaker": ("🔊", "#fef3c7"), "hero": ("🛍️", "#e0e7ff")}


@app.get("/static/img/{name}.svg", include_in_schema=False)
def image(name: str):
    if name not in IMAGES:
        raise HTTPException(404, "Not found")
    emoji, bg = IMAGES[name]
    svg = (f'<svg xmlns="http://www.w3.org/2000/svg" width="400" height="300" viewBox="0 0 400 300">'
           f'<rect width="400" height="300" rx="24" fill="{bg}"/>'
           f'<text x="200" y="185" font-size="120" text-anchor="middle">{emoji}</text></svg>')
    return Response(svg, media_type="image/svg+xml")


# ------------------------------------------------------------------ pages

STYLE = """
*{box-sizing:border-box}body{margin:0;font-family:system-ui,'Segoe UI',sans-serif;background:#f6f7fb;color:#1d2433}
a{color:#4f46e5}header{display:flex;justify-content:space-between;align-items:center;padding:14px 32px;background:#1d2433}
header a{color:#fff;text-decoration:none;margin-left:22px;font-size:15px}.logo{font-weight:800;font-size:21px;margin:0}
.logo span{color:#ff7a00}main{max-width:980px;margin:28px auto;padding:0 16px}
.grid{display:grid;grid-template-columns:repeat(4,1fr);gap:16px}.card{background:#fff;border-radius:14px;padding:20px;box-shadow:0 1px 3px #0001}
.card a{color:inherit;text-decoration:none}.card img{width:100%;border-radius:10px}.price{font-weight:700;color:#0a7d4f}
.hero{background:linear-gradient(120deg,#1d2433,#3b2f7a);color:#fff;border-radius:18px;padding:36px;margin-bottom:24px}
.hero b{color:#ffb347}button{background:#ff7a00;color:#fff;border:0;border-radius:8px;padding:10px 18px;font-size:15px;cursor:pointer}
button:disabled{opacity:.5}input,textarea{padding:9px;font-size:15px;border:1px solid #ccd;border-radius:8px;font-family:inherit}
label{display:block;font-weight:600;margin:12px 0 6px}.row{display:flex;gap:10px;align-items:center}
table{width:100%;border-collapse:collapse}td,th{padding:10px;border-bottom:1px solid #eee;text-align:left}
.sums{text-align:right;margin-top:14px;line-height:1.8}.total{font-size:21px;font-weight:800}.msg{min-height:22px;margin-top:10px}
.detail{display:grid;grid-template-columns:1fr 1fr;gap:28px}.review{border-top:1px solid #eee;padding:10px 0;overflow-wrap:anywhere}
form.stack input,form.stack textarea{width:100%}
"""

FMT_JS = "const fmt = v => '₹' + Number(v).toLocaleString('en-IN');"


def esc(value) -> str:
    return html.escape(str(value))


def embed(data) -> str:
    return json.dumps(data).replace("</", "<\\/")


def page(title: str, body: str, status: int = 200) -> HTMLResponse:
    return HTMLResponse(f"""<!DOCTYPE html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>{esc(title)} · DemoKart</title>
<link rel="icon" href="data:,"><style>{STYLE}</style></head><body>
<header><a class="logo" href="/">Demo<span>Kart</span></a><nav><a href="/products">Products</a>
<a href="/deals">Today's Deals</a><a href="/signup">Sign up</a><a href="/account">My account</a><a href="/cart">Cart</a></nav></header>
<main>{body}</main></body></html>""", status_code=status)


def product_card(p: dict) -> str:
    return (f'<div class="card" data-name="{esc(p["name"].lower())}"><a href="/products/{p["id"]}">'
            f'<img src="{p["image"]}" alt="{esc(p["name"])}"><h3>{esc(p["name"])}</h3>'
            f'<div class="price">₹{p["price"]:,}</div></a></div>')


@app.get("/", response_class=HTMLResponse, include_in_schema=False)
def home():
    cards = "".join(product_card(p) for p in PRODUCTS.values())
    return page("Shop", f"""<div class="hero"><h1>Gadgets you'll actually use</h1>
<p>New here? Use code <b>{COUPON['code']}</b> for ₹{COUPON['amount']} off orders over ₹{COUPON['min_order']}.</p>
<p>Free delivery on orders above ₹{DELIVERY['free_above']:,}.</p>
<p><a href="/deals" style="color:#fff">See today's deals →</a></p></div>
<h2>Featured</h2><div class="grid">{cards}</div>""")


@app.get("/products", response_class=HTMLResponse, include_in_schema=False)
def products():
    cards = "".join(product_card(p) for p in PRODUCTS.values())
    return page("Products", f"""<h1>All products</h1>
<div class="row"><label for="search" style="margin:0">Search products</label>
<input id="search" type="search" placeholder="Try 'watch'"><button id="search-btn">Search</button></div>
<p id="count" class="msg"></p><div class="grid" id="grid">{cards}</div>
<script>
document.getElementById('search-btn').onclick = () => {{
  const q = document.getElementById('search').value.trim().toLowerCase();
  let shown = 0;
  document.querySelectorAll('#grid .card').forEach(c => {{
    const hit = c.dataset.name.includes(q); c.style.display = hit ? '' : 'none'; shown += hit;
  }});
  document.getElementById('count').textContent = shown + ' product(s) found';
}};
</script>""")


def review_html(text: str) -> str:
    if len(text) > 5000 and not fixed("B07"):
        words = text.split()
        text = " ".join(words[:400]) + " … " + words[400]  # BUG B07: IndexError when a long review has few words
    return f'<div class="review">{esc(text)}</div>'


@app.get("/products/{pid}", response_class=HTMLResponse, include_in_schema=False)
def product_page(pid: int, request: Request):
    p = PRODUCTS.get(pid)
    if not p:
        return page("Not found", "<h1>Product not found</h1>", status=404)
    image_src = "/static/img/watch-hero.png" if pid == 2 and not fixed("B12") else p["image"]  # BUG B12
    reviews = "".join(review_html(t) for t in session(request)["reviews"].get(pid, [])) \
        or '<p class="review">No reviews yet.</p>'
    return page(p["name"], f"""<div class="detail"><img src="{image_src}" alt="{esc(p['name'])}" style="width:100%;border-radius:14px">
<div class="card"><h1>{esc(p['name'])}</h1><p>{esc(p['blurb'])}</p><p class="price" style="font-size:22px">₹{p['price']:,}</p>
<div class="buy"><label for="qty">Quantity</label><div class="row">
<input id="qty" name="qty" type="number" min="1" value="1" style="width:90px">
<button id="add-to-cart">Add to cart</button></div></div><p id="msg" class="msg"></p>
<a href="/cart">Go to cart →</a></div></div>
<div class="card" style="margin-top:20px"><h2>Reviews</h2>{reviews}
<div class="review-form"><label for="review">Your review</label>
<textarea id="review" name="review" rows="3" style="width:100%" required></textarea>
<button id="post-review" style="margin-top:8px">Post review</button><p id="review-msg" class="msg"></p></div></div>
<script>
const PRODUCT = {embed({"id": p["id"], "price": p["price"]})};
document.getElementById('add-to-cart').onclick = async () => {{
  const quantity = parseInt(document.getElementById('qty').value, 10);
  const msg = document.getElementById('msg');
  if (Number.isNaN(quantity)) {{ msg.textContent = 'Enter a quantity'; return; }}
  // BUG B01 lives on the server: nothing stops a negative quantity.
  const r = await fetch('/api/cart', {{method: 'POST', headers: {{'Content-Type': 'application/json'}},
    body: JSON.stringify({{product_id: PRODUCT.id, quantity, price: PRODUCT.price}})}});
  const d = await r.json();
  msg.textContent = r.ok ? 'Added to cart ✓' : 'Could not add: ' + d.detail;
}};
document.getElementById('post-review').onclick = async () => {{
  const text = document.getElementById('review').value;
  const r = await fetch('/api/products/' + PRODUCT.id + '/reviews', {{method: 'POST',
    headers: {{'Content-Type': 'application/json'}}, body: JSON.stringify({{text}})}});
  const d = await r.json();
  document.getElementById('review-msg').textContent = r.ok ? d.message : d.detail;
}};
</script>""")


@app.get("/cart", response_class=HTMLResponse, include_in_schema=False)
def cart_page(request: Request):
    view = observe(request, cart_view(session(request)))
    if not view["items"]:
        return page("Cart", '<h1>Your cart</h1><div class="card">Your cart is empty. <a href="/products">Keep shopping</a></div>')
    return page("Cart", f"""<h1>Your cart</h1><div class="card">
<table><thead><tr><th>Item</th><th>Qty</th><th>Price</th><th>Line total</th></tr></thead><tbody id="lines"></tbody></table>
<div class="sums" id="sums"></div>
<div class="coupon"><label for="coupon">Coupon code</label><div class="row">
<input id="coupon" name="coupon" placeholder="e.g. {COUPON['code']}"><button id="apply-coupon">Apply</button></div></div>
<p id="msg" class="msg"></p><p><a href="/checkout">Proceed to checkout →</a></p></div>
<script>
const CART = {embed(view)};
{FMT_JS}
document.getElementById('lines').innerHTML = CART.items.map(i =>
  `<tr><td>${{i.name}}</td><td>${{i.quantity}}</td><td>${{fmt(i.price)}}</td><td>${{fmt(i.line_total)}}</td></tr>`).join('');
document.getElementById('sums').innerHTML = `Subtotal: ${{fmt(CART.subtotal)}}<br>` +
  (CART.coupons.length ? `Discount (${{CART.coupons.join(', ')}}): ${{fmt(CART.discount)}}<br>` : '') +
  `Delivery: ${{CART.delivery ? fmt(CART.delivery) : 'Free'}}<br>` +
  `<span class="total">Total: ${{fmt(CART.total)}}</span>`;
document.getElementById('apply-coupon').onclick = async () => {{
  const code = document.getElementById('coupon').value;
  const r = await fetch('/api/cart/coupon', {{method: 'POST', headers: {{'Content-Type': 'application/json'}},
    body: JSON.stringify({{code}})}});
  const d = await r.json();
  if (r.ok) location.reload(); else document.getElementById('msg').textContent = d.detail;
}};
</script>""")


@app.get("/checkout", response_class=HTMLResponse, include_in_schema=False)
def checkout_page(request: Request):
    view = cart_view(session(request))
    guard = ("if (!CART.items.length) { document.getElementById('summary').textContent = 'Your cart is empty.';"
             " document.getElementById('checkout-form').style.display = 'none'; } else {") if fixed("B09") else "{"
    disable = "btn.disabled = true;" if fixed("B04") else ""
    return page("Checkout", f"""<h1>Checkout</h1><div class="card"><p id="summary"></p>
<div id="checkout-form"><form class="stack" onsubmit="return false">
<label for="name">Full name</label><input id="name" name="name" required>
<label for="address">Address</label><input id="address" name="address" required>
<label for="phone">Phone</label><input id="phone" name="phone" type="tel" required>
<button id="place-order" type="button" style="margin-top:16px">Place order</button></form>
<p id="msg" class="msg"></p></div></div>
<script>
const CART = {embed(view)};
{FMT_JS}
{guard}
  const first = CART.items[0];  // BUG B09: with an empty cart this is undefined and the next line throws
  document.getElementById('summary').textContent =
    `${{CART.items.length}} item(s), starting with ${{first.name}} · Total ${{fmt(CART.total)}}`;
  const btn = document.getElementById('place-order');
  btn.onclick = async () => {{
    {disable}
    const body = {{name: document.getElementById('name').value, address: document.getElementById('address').value,
                  phone: document.getElementById('phone').value}};
    const r = await fetch('/api/orders', {{method: 'POST', headers: {{'Content-Type': 'application/json'}},
      body: JSON.stringify(body)}});
    const d = await r.json();
    if (r.ok) setTimeout(() => location.href = '/order/' + d.order_id, 400);
    else {{ btn.disabled = false; document.getElementById('msg').textContent = d.detail || 'Please fill in every field'; }}
  }};
}}
</script>""")


@app.get("/order/{oid}", response_class=HTMLResponse, include_in_schema=False)
def order_page(oid: str, request: Request):
    order = next((o for o in ORDERS if o["id"] == oid and o["sid"] == request.state.sid), None)
    if not order:
        return page("Not found", "<h1>Order not found</h1>", status=404)
    lines = "".join(f"<li>{esc(i['name'])} × {esc(i['quantity'])}</li>" for i in order["items"])
    return page("Order placed", f"""<h1>Thanks, {esc(order['name'])}!</h1><div class="card">
<p>Order <b>{esc(order['id'])}</b> is confirmed and will ship to {esc(order['address'])}.</p><ul>{lines}</ul>
<p class="total" id="order-total"></p></div>
<script>{FMT_JS} document.getElementById('order-total').textContent = 'Total: ' + fmt({embed(order['total'])});</script>""")


@app.get("/signup", response_class=HTMLResponse, include_in_schema=False)
def signup_page():
    return page("Sign up", """<h1>Create your account</h1><div class="card" style="max-width:460px">
<form class="stack" onsubmit="return false">
<label for="su-name">Name</label><input id="su-name" name="name" required>
<label for="su-email">Email</label><input id="su-email" name="email" type="email" required>
<label for="su-password">Password</label><input id="su-password" name="password" type="password" required>
<button id="create-account" type="button" style="margin-top:16px">Create account</button></form>
<p id="msg" class="msg"></p></div>
<script>
document.getElementById('create-account').onclick = async () => {
  const body = {name: document.getElementById('su-name').value, email: document.getElementById('su-email').value,
                password: document.getElementById('su-password').value};
  const r = await fetch('/api/signup', {method: 'POST', headers: {'Content-Type': 'application/json'},
    body: JSON.stringify(body)});
  const d = await r.json();
  document.getElementById('msg').textContent = r.ok ? d.message : (typeof d.detail === 'string' ? d.detail : 'Please check the form');
};
</script>""")


@app.get("/login", response_class=HTMLResponse, include_in_schema=False)
def login_page(next: str = "/account"):
    target = next if next.startswith("/") and not next.startswith("//") else "/account"
    return page("Sign in", f"""<h1>Sign in</h1><div class="card" style="max-width:460px">
<form class="stack" id="login-form">
<label for="li-email">Email</label><input id="li-email" name="email" type="email" autocomplete="username" required>
<label for="li-password">Password</label><input id="li-password" name="password" type="password" autocomplete="current-password" required>
<button id="sign-in" type="submit" style="margin-top:16px">Sign in</button></form>
<p id="msg" class="msg"></p><p>New here? <a href="/signup">Create an account</a></p></div>
<script>
document.getElementById('login-form').onsubmit = async (e) => {{
  e.preventDefault();
  const r = await fetch('/api/login', {{method: 'POST', headers: {{'Content-Type': 'application/json'}},
    body: JSON.stringify({{email: document.getElementById('li-email').value, password: document.getElementById('li-password').value}})}});
  const d = await r.json();
  if (r.ok) location.href = {json.dumps(target)};
  else document.getElementById('msg').textContent = d.detail || 'Something went wrong';
}};
</script>""")


@app.get("/logout", include_in_schema=False)
def logout(request: Request):
    session(request).pop("user", None)
    return RedirectResponse("/", 303)


@app.get("/account", response_class=HTMLResponse, include_in_schema=False)
def account_page(request: Request):
    user = user_of(request)
    if not user:
        return RedirectResponse("/login?next=/account", 303)
    mine = [o for o in ORDERS if o.get("sid") == request.state.sid]
    rows = "".join(f"<li>Order #{esc(str(o['id']))}: {esc(str(o.get('total', '')))}</li>" for o in mine) or "<li>No orders yet.</li>"
    return page("My account", f"""<h1>Hi, {esc(user['name'])}</h1><div class="card"><p>Signed in as {esc(user['email'])}</p>
<h2>Your orders</h2><ul>{rows}</ul>
<p><a href="/account/settings">Account settings</a> · <a href="/logout">Sign out</a></p></div>""")


@app.get("/account/settings", response_class=HTMLResponse, include_in_schema=False)
def account_settings(request: Request):
    user = user_of(request)
    if not user:
        return RedirectResponse("/login?next=/account/settings", 303)
    return page("Account settings", f"""<h1>Account settings</h1><div class="card" style="max-width:460px">
<form class="stack" onsubmit="return false">
<label for="as-name">Display name</label><input id="as-name" name="display_name" maxlength="40" value="{esc(user['name'])}" required>
<button id="save-account" type="button" style="margin-top:16px">Save</button></form><p id="msg" class="msg"></p></div>
<script>
document.getElementById('save-account').onclick = async () => {{
  const r = await fetch('/api/account', {{method: 'POST', headers: {{'Content-Type': 'application/json'}},
    body: JSON.stringify({{display_name: document.getElementById('as-name').value}})}});
  const d = await r.json();
  document.getElementById('msg').textContent = r.ok ? 'Saved' : (d.detail || 'Something went wrong');
}};
</script>""")


@app.get("/deals", response_class=HTMLResponse, include_in_schema=False)
def deals():
    if not fixed("B03"):
        raise HTTPException(404, "Not Found")  # BUG B03: the page was never built
    return page("Today's Deals", "<h1>Today's Deals</h1><div class=\"card\">No deals today. Check back tomorrow!</div>")


# DemoCampus, the second demo app (a student portal), at /campus/. Kept out of DemoKart's API description.
app.include_router(campus.router, include_in_schema=False)
