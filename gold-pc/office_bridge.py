# -*- coding: utf-8 -*-
"""
جسر مكتب الذهب: بياخد أسعار الذهب من ميتاتريدر 5 وبيفتح التطبيق على الكمبيوتر والتلفون.
- بيقرأ بس الأسعار (ما بيفتح ولا بيسكّر صفقات).
- على الكمبيوتر: http://localhost:8765
- على التلفون (نفس شبكة الواي فاي): العنوان اللي بيطلع لما يشتغل.
"""
import atexit, json, os, socket, subprocess, sys, time
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from urllib.parse import urlparse, parse_qs

PORT = 8765
BRIDGE_VER = 2026122201
RELAY = "https://ntfy.sh/gold-7jgaaf4yb4w71gvkslqeqa"  # بينشر سعر ميتاتريدر للتلفون وين ما كان
RAW = "https://raw.githubusercontent.com/aboyonismohamed7-sketch/marsad/gold-office/"
HERE = os.path.dirname(os.path.abspath(__file__))

try:
    import MetaTrader5 as mt5
except ImportError:
    try:
        with open(os.path.join(HERE, "office.log"), "a", encoding="utf-8") as f:
            f.write("لازم تنزل مكتبة MetaTrader5:  py -3.13 -m pip install MetaTrader5\n")
        print("لازم تنزل مكتبة MetaTrader5:  py -3.13 -m pip install MetaTrader5")
        input("اضغط Enter للخروج")
    except Exception:
        pass
    sys.exit(3)

SYMBOL = None
SETTINGS = os.path.join(HERE, "office_settings.json")
AIFILE = os.path.join(HERE, "office_ai.json")
LIVEFILE = os.path.join(HERE, "office_live.json")
import threading as _th
RELAY_NOW = _th.Event()  # لما تنفتح أو تسكر صفقة، بنبعت للتلفون فوراً
GIST_NOW = _th.Event()
LOG = os.path.join(HERE, "office.log")
SECRET = ("tok", "chat", "gk", "ghtok")
GIST_DESC = "gold-office-live"


def log(*a):
    msg = time.strftime("%Y-%m-%d %H:%M:%S ") + " ".join(str(x) for x in a)
    try:
        print(msg)
    except Exception:
        pass
    try:
        with open(LOG, "a", encoding="utf-8") as f:
            f.write(msg + "\n")
    except Exception:
        pass


def read_json(path, default):
    try:
        with open(path, encoding="utf-8") as f:
            return json.load(f)
    except Exception:
        return default


def write_json(path, obj):
    tmp = path + ".tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(obj, f, ensure_ascii=False)
    os.replace(tmp, path)


def connect():
    global SYMBOL
    if not mt5.initialize():
        log("ما قدرت أتصل بميتاتريدر 5. تأكد إنه مفتوح ومسجّل دخول.", mt5.last_error())
        return False
    if SYMBOL is None:
        names = [s.name for s in (mt5.symbols_get("*XAU*") or [])] + [s.name for s in (mt5.symbols_get("*GOLD*") or [])]
        pref = [n for n in names if n.upper().startswith("XAUUSD")] or [n for n in names if "USD" in n.upper()] or names
        if not pref:
            log("ما لقيت رمز الذهب عند البروكر.")
            return False
        SYMBOL = sorted(pref, key=len)[0]
        mt5.symbol_select(SYMBOL, True)
        log("رمز الذهب:", SYMBOL)
    return True


TF = {"5m": (mt5.TIMEFRAME_M5, 300), "15m": (mt5.TIMEFRAME_M15, 900), "30m": (mt5.TIMEFRAME_M30, 1800), "1h": (mt5.TIMEFRAME_H1, 3600), "4h": (mt5.TIMEFRAME_H4, 14400)}


USD = None


def usd_symbol():
    """رمز الدولار عند البروكر: مؤشر الدولار إذا موجود، وإلا EURUSD (بنقلبه)."""
    global USD
    if USD is not None:
        return USD
    names = [x.name for x in (mt5.symbols_get() or [])]
    up = {n.upper(): n for n in names}
    for key in ("DXY", "USDX", "DX", "USDINDEX"):
        hit = [n for u, n in up.items() if u.startswith(key)]
        if hit:
            USD = (sorted(hit, key=len)[0], False)
            break
    else:
        hit = [n for u, n in up.items() if u.startswith("EURUSD")]
        USD = (sorted(hit, key=len)[0], True) if hit else ("", False)
    if USD[0]:
        mt5.symbol_select(USD[0], True)
        log("رمز الدولار:", USD[0], "(مقلوب)" if USD[1] else "")
    return USD


OFFFILE = os.path.join(HERE, "server_offset.json")
SOFF = [None, 0]


def soff():
    """ميتاتريدر بيعطي الوقت بساعة السيرفر (عادة UTC+2 أو +3). منحسب الفرق ومنرجعه لوقت حقيقي."""
    if SOFF[0] is None:
        SOFF[0] = int(read_json(OFFFILE, {}).get("off", 0))
    if time.time() - SOFF[1] < 300:
        return SOFF[0]
    SOFF[1] = time.time()
    try:
        tk = mt5.symbol_info_tick(SYMBOL)
        if tk is not None and tk.time:
            d = int(tk.time) - time.time()
            c = int(round(d / 1800.0)) * 1800
            if abs(d - c) < 90 and abs(c) <= 14 * 3600:
                if c != SOFF[0]:
                    log("فرق ساعة السيرفر عن الوقت الحقيقي:", c // 60, "دقيقة")
                    write_json(OFFFILE, {"off": c})
                SOFF[0] = c
    except Exception:
        pass
    return SOFF[0]


def usd_rows(tf, n):
    name, inv = usd_symbol()
    if not name:
        return None
    code, sec = TF.get(tf, TF["5m"])
    rates = mt5.copy_rates_from_pos(name, code, 0, max(50, min(n, 20000)))
    if rates is None:
        return None
    o = soff()
    return {"sym": name, "inv": inv, "rows": [[int(r["time"]) - o, round(float(r["close"]), 6)] for r in rates]}


def klines(tf, n):
    code, sec = TF.get(tf, TF["5m"])
    rates = mt5.copy_rates_from_pos(SYMBOL, code, 0, max(50, min(n, 20000)))
    if rates is None:
        if not connect():
            return None
        rates = mt5.copy_rates_from_pos(SYMBOL, code, 0, max(50, min(n, 20000)))
        if rates is None:
            return None
    out, o = [], soff()
    for r in rates:
        t = (int(r["time"]) - o) * 1000
        out.append([t, float(r["open"]), float(r["high"]), float(r["low"]), float(r["close"]), float(r["tick_volume"]), t + sec * 1000 - 1])
    return out


def info():
    tk = mt5.symbol_info_tick(SYMBOL)
    if tk is None:
        return {"symbol": SYMBOL}
    return {"symbol": SYMBOL, "bid": tk.bid, "ask": tk.ask, "spread": round(tk.ask - tk.bid, 3), "time": (int(tk.time) - soff()) * 1000}


def account():
    a = mt5.account_info()
    si = mt5.symbol_info(SYMBOL)
    if a is None or si is None:
        return {}
    return {"balance": a.balance, "equity": a.equity, "currency": a.currency, "demo": a.trade_mode == 0,
            "tick_value": si.trade_tick_value, "tick_size": si.trade_tick_size,
            "vol_min": si.volume_min, "vol_step": si.volume_step, "contract": si.trade_contract_size}


def mytrades(days=120):
    """صفقات الذهب المسكّرة من سجل ميتاتريدر (قراءة بس)."""
    now = time.time()
    deals = mt5.history_deals_get(now - days * 86400, now + 86400) or []
    pos, o = {}, soff()
    for d in deals:
        if "XAU" not in d.symbol.upper() and "GOLD" not in d.symbol.upper():
            continue
        p = pos.setdefault(d.position_id, {"open": None, "close": None, "t0": None, "t1": None, "side": 0, "vol": 0.0, "net": 0.0, "magic": d.magic})
        p["net"] += d.profit + d.commission + d.swap + getattr(d, "fee", 0.0)
        if d.entry == 0:
            p["open"], p["t0"], p["side"], p["vol"] = d.price, (int(d.time) - o) * 1000, (1 if d.type == 0 else -1), d.volume
        elif d.entry in (1, 2, 3):
            p["close"], p["t1"] = d.price, (int(d.time) - o) * 1000
    return [p for p in pos.values() if p["t0"] and p["t1"]]


NEWS = [os.path.join(HERE, "news.json"), r"D:\Meta Trader 5\news.json"]


def news():
    for f in NEWS:
        try:
            with open(f, encoding="utf-8") as fh:
                raw = json.load(fh).get("raw", [])
            return [x for x in raw if x.get("country") == "USD" and x.get("impact") in ("High", "Medium")]
        except Exception:
            continue
    return []


class H(SimpleHTTPRequestHandler):
    def __init__(self, *a, **k):
        super().__init__(*a, directory=HERE, **k)

    def log_message(self, *a):
        pass

    def send_json(self, obj, code=200):
        b = json.dumps(obj).encode()
        self.send_response(code)
        self.send_header("Content-Type", "application/json")
        self.send_header("Cache-Control", "no-store")
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Content-Length", str(len(b)))
        self.end_headers()
        self.wfile.write(b)

    def local(self):
        return self.client_address[0] in ("127.0.0.1", "::1")

    def do_POST(self):
        u = urlparse(self.path)
        n = int(self.headers.get("Content-Length") or 0)
        try:
            body = json.loads(self.rfile.read(n) or b"{}")
        except Exception:
            return self.send_json({"error": "bad json"}, 400)
        if u.path.endswith("/api/settings"):
            if not self.local():
                return self.send_json({"error": "الإعدادات بتتغير من الكمبيوتر بس"}, 403)
            write_json(SETTINGS, body)
            return self.send_json({"ok": True})
        if u.path.endswith("/api/update"):
            if not self.local():
                return self.send_json({"error": "التحديث من الكمبيوتر بس"}, 403)
            try:
                return self.send_json(update())
            except Exception as e:
                log("التحديث ما زبط:", e)
                return self.send_json({"error": str(e)})
        if u.path.endswith("/api/ai"):
            if self.local():
                write_json(AIFILE, body)
            return self.send_json({"ok": True})
        if u.path.endswith("/api/live"):
            if self.local() and isinstance(body, list):
                if body[-300:] != read_json(LIVEFILE, []):
                    RELAY_NOW.set()
                    GIST_NOW.set()
                write_json(LIVEFILE, body[-300:])
            return self.send_json({"ok": True})
        if u.path.endswith("/api/log"):
            if self.local() and body.get("msg"):
                log("📋 " + str(body["msg"])[:400])
            return self.send_json({"ok": True})
        if u.path.endswith("/api/tg"):
            if not self.local():
                return self.send_json({"error": "local only"}, 403)
            return self.send_json(send_tg(str(body.get("text", ""))))
        return self.send_json({"error": "?"}, 404)

    def do_GET(self):
        u = urlparse(self.path)
        q = parse_qs(u.query)
        if u.path.endswith("/api/settings"):
            st = read_json(SETTINGS, {})
            if not self.local():
                st = {k: v for k, v in st.items() if k not in SECRET}
            return self.send_json(st)
        if u.path.endswith("/api/ai"):
            return self.send_json(read_json(AIFILE, {}))
        if u.path.endswith("/api/live"):
            return self.send_json(read_json(LIVEFILE, []))
        if u.path.endswith("/api/ping"):
            global LAST_PING
            out = {"ok": True, "bridge": BRIDGE_VER, "engine_alive": engine_alive()}
            if "engine" in q:
                eid, ev = q.get("id", ["?"])[0], int(q.get("v", ["0"])[0] or 0)
                out["leader"] = engine_seen(eid, ev)
                if out["leader"]:
                    LAST_PING = time.time()
                out["disk"] = disk_ver()
            return self.send_json(out)
        if u.path.endswith("/api/klines"):
            d = klines(q.get("tf", ["5m"])[0], int(q.get("n", ["1000"])[0]))
            return self.send_json(d if d is not None else {"error": "mt5"}, 200 if d is not None else 503)
        if u.path.endswith("/api/info"):
            return self.send_json(info())
        if u.path.endswith("/api/usd"):
            d = usd_rows(q.get("tf", ["5m"])[0], int(q.get("n", ["2000"])[0]))
            return self.send_json(d or {"sym": "", "rows": []})
        if u.path.endswith("/api/account"):
            return self.send_json(account())
        if u.path.endswith("/api/mytrades"):
            return self.send_json(mytrades())
        if u.path.endswith("/api/news"):
            return self.send_json(news())
        if u.path in ("/", "", "/index.html") and "engine" in q:
            global ENGINE_LOADS
            ENGINE_LOADS += 1
        if u.path in ("/", ""):
            self.path = "/index.html"
        return super().do_GET()


def lan_ip():
    try:
        s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        s.connect(("8.8.8.8", 80))
        ip = s.getsockname()[0]
        s.close()
        return ip
    except Exception:
        return "127.0.0.1"


def fetch(path):
    import urllib.request
    req = urllib.request.Request(RAW + path + "?t=%d" % time.time(), headers={"Cache-Control": "no-cache"})
    with urllib.request.urlopen(req, timeout=20) as r:
        return r.read()


def ver_of(data, key):
    import re
    m = re.search((key + r"\s*=\s*(\d+)").encode(), data)
    return int(m.group(1)) if m else 0


def update():
    """بينزّل آخر نسخة من GitHub. بيحفظ نسخة احتياطية (.bak) قبل ما يبدّل."""
    out = {"updated": False, "restart": False}
    html = fetch("gold/index.html")
    path = os.path.join(HERE, "index.html")
    old = open(path, "rb").read() if os.path.exists(path) else b""
    if ver_of(html, r"window\.GOLD_VER") > ver_of(old, r"window\.GOLD_VER"):
        if b"</html>" not in html:
            raise ValueError("الملف اللي نزل ناقص")
        open(path + ".bak", "wb").write(old)
        open(path, "wb").write(html)
        out["updated"] = True
        log("تحدّث التطبيق ✅")
    py = fetch("gold-pc/office_bridge.py")
    if ver_of(py, "BRIDGE_VER") > BRIDGE_VER:
        compile(py, "office_bridge.py", "exec")
        me = os.path.abspath(__file__)
        open(me + ".bak", "wb").write(open(me, "rb").read())
        open(me, "wb").write(py)
        out["updated"] = out["restart"] = True
        log("تحدّث الجسر ✅ عم بعيد تشغيله")
        import threading
        threading.Timer(1.5, restart).start()
    return out


def relay_loop():
    """كل دقيقة: بيبعت شموع الذهب من ميتاتريدر لقناة خاصة، عشان تطبيق التلفون ياخدها من أي مكان."""
    import urllib.request
    fails = 0
    while True:
        try:
            k5, k1 = klines("5m", 1200), klines("1h", 300)
            if k5 and k1:
                r = lambda rows: [[int(x[0] / 1000)] + [round(v, 2) for v in x[1:5]] + [int(x[5])] for x in rows]
                body = json.dumps({"v": 1, "t": int(time.time() * 1000), "info": info(), "k5": r(k5), "k1": r(k1), "live": read_json(LIVEFILE, [])[-60:]},
                                  separators=(",", ":")).encode()
                req = urllib.request.Request(RELAY, data=body, method="PUT",
                                             headers={"Filename": "gold.json", "Title": "gold", "X-Priority": "1"})
                urllib.request.urlopen(req, timeout=30).read()
                if fails:
                    log("رجع إرسال السعر للتلفون ✅")
                fails = 0
        except Exception as e:
            fails += 1
            if fails in (1, 10, 100):
                log("ما قدرت أبعت السعر للتلفون:", e)
        # القناة المجانية بتسمح بـ250 رسالة باليوم: كل 7 دقائق (حوالي 205 باليوم)، وفوراً لما تتغير صفقة
        RELAY_NOW.wait(420 if fails == 0 else 900)
        RELAY_NOW.clear()


def send_tg(text):
    """بيبعت رسالة تلجرام من الكمبيوتر نفسه، وبيكتب بالسجل إذا وصلت ولا لأ."""
    import urllib.request, urllib.parse, urllib.error
    st = read_json(SETTINGS, {})
    tok, chat = st.get("tok"), st.get("chat")
    first = text.split("\n")[0][:80]
    if not tok or not chat:
        log("📨 ما انبعتت (ما في توكن أو رقم شات):", first)
        return {"ok": False, "error": "no token"}
    data = urllib.parse.urlencode({"chat_id": chat, "text": text}).encode()
    try:
        with urllib.request.urlopen("https://api.telegram.org/bot%s/sendMessage" % tok, data=data, timeout=20) as r:
            r.read()
        log("📨 انبعتت على تلجرام ✅", first)
        return {"ok": True}
    except urllib.error.HTTPError as e:
        try:
            why = json.loads(e.read().decode()).get("description", "")
        except Exception:
            why = str(e)
        log("📨 تلجرام رفض الرسالة ❌", why, "|", first)
        return {"ok": False, "error": why}
    except Exception as e:
        log("📨 ما قدرت أوصل لتلجرام ❌", e)
        return {"ok": False, "error": str(e)}


def gh(method, path, tok, body=None):
    import urllib.request
    req = urllib.request.Request("https://api.github.com" + path, method=method,
                                 data=json.dumps(body).encode() if body is not None else None,
                                 headers={"Authorization": "token " + tok, "Accept": "application/vnd.github+json",
                                          "User-Agent": "gold-office", "Content-Type": "application/json"})
    with urllib.request.urlopen(req, timeout=30) as r:
        return json.loads(r.read() or b"{}")


def gist_loop():
    """مزامنة لايف مع التلفون عن طريق GitHub: live.json كل دقيقة، وhist.json كل ربع ساعة."""
    gid, last_hist, fails, ok_logged = None, 0, 0, False
    while True:
        try:
            st = read_json(SETTINGS, {})
            tok = (st.get("ghtok") or "").strip()
            if not tok:
                time.sleep(60)
                continue
            if not gid:
                gid = st.get("gist_id")
                if not gid:
                    for g in gh("GET", "/gists?per_page=100", tok):
                        if g.get("description") == GIST_DESC:
                            gid = g["id"]
                            break
                if not gid:
                    seed = json.dumps({"t": 0}).encode().decode()
                    gid = gh("POST", "/gists", tok, {"description": GIST_DESC, "public": True,
                                                     "files": {"live.json": {"content": seed}, "hist.json": {"content": seed}}})["id"]
                    log("عملت قناة GitHub للتلفون ✅")
                st["gist_id"] = gid
                write_json(SETTINGS, st)
            r = lambda rows: [[int(x[0] / 1000)] + [round(v, 2) for v in x[1:5]] + [int(x[5])] for x in rows]
            files = {}
            k5 = klines("5m", 40)
            if k5:
                u = usd_rows("5m", 60) or {}
                files["live.json"] = {"content": json.dumps({"t": int(time.time() * 1000), "info": info(), "k5": r(k5),
                                                             "u5": u.get("rows", []), "uinv": u.get("inv", False),
                                                             "live": read_json(LIVEFILE, [])[-60:]}, separators=(",", ":"))}
            if time.time() - last_hist > 900:
                h5, h1 = klines("5m", 1200), klines("1h", 300)
                if h5 and h1:
                    u = usd_rows("5m", 1200) or {}
                    files["hist.json"] = {"content": json.dumps({"t": int(time.time() * 1000), "k5": r(h5), "k1": r(h1),
                                                                 "u5": u.get("rows", []), "uinv": u.get("inv", False)}, separators=(",", ":"))}
            if files:
                gh("PATCH", "/gists/" + gid, tok, {"files": files})
                if "hist.json" in files:
                    last_hist = time.time()
                if not ok_logged or fails:
                    log("المزامنة مع التلفون عن طريق GitHub شغالة ✅")
                    ok_logged = True
                fails = 0
        except Exception as e:
            fails += 1
            if fails in (1, 10, 100):
                msg = str(e)
                try:
                    msg = e.read().decode()[:200]
                except Exception:
                    pass
                log("مزامنة GitHub ما زبطت:", msg)
            if fails >= 3:
                gid = None
        GIST_NOW.wait(60)
        GIST_NOW.clear()


def restart():
    exe = sys.executable
    w = os.path.join(os.path.dirname(exe), "pythonw.exe")
    if os.path.exists(w):
        exe = w
    kill_engines()
    subprocess.Popen([exe, os.path.abspath(__file__), "--hidden", "--wait"], cwd=HERE,
                     creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0))
    os._exit(0)


ENGINE = None
ENGINE_AT = 0.0
LAST_PING = 0.0


class Server(ThreadingHTTPServer):
    allow_reuse_address = False  # نسخة وحدة بس من الجسر

    def server_bind(self):
        if hasattr(socket, "SO_EXCLUSIVEADDRUSE"):
            self.socket.setsockopt(socket.SOL_SOCKET, socket.SO_EXCLUSIVEADDRUSE, 1)
        super().server_bind()


def kill_engines():
    """بيسكّر أي مكتب مخفي قديم، عشان ما يصير في نسختين بيبعتوا نفس الصفقة."""
    if os.name != "nt":
        return
    ps = ("Get-CimInstance Win32_Process | Where-Object { $_.CommandLine -like '*engine_profile*' -and $_.ProcessId -ne $PID } | "
          "ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }")
    try:
        ps2 = "$n=0; " + ps.replace("Stop-Process", "$n++; Stop-Process") + "; Write-Output $n"
        r = subprocess.run(["powershell", "-NoProfile", "-Command", ps2], timeout=40, capture_output=True, text=True,
                           creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0))
        n = (r.stdout or "").strip().splitlines()[-1:] or ["?"]
        if n[0] not in ("0", "?"):
            log("سكّرت %s عملية من المكتب المخفي القديم" % n[0])
    except Exception as e:
        log("ما قدرت أسكّر المكتب القديم:", e)


def find_browsers():
    pf = [os.environ.get(k, "") for k in ("LOCALAPPDATA", "ProgramFiles", "ProgramFiles(x86)")]
    out = []
    for n in (r"Google\Chrome\Application\chrome.exe", r"Microsoft\Edge\Application\msedge.exe"):
        for b in pf:
            p = os.path.join(b, n)
            if b and os.path.exists(p) and p not in out:
                out.append(p)
    return out


ENGINE_LOADS = 0
ENGINES = {}


def disk_ver():
    try:
        return ver_of(open(os.path.join(HERE, "index.html"), "rb").read(), r"window\.GOLD_VER")
    except Exception:
        return 0


def engine_seen(eid, ver):
    """بيسجّل كل مكتب مخفي شغال. واحد بس (الأحدث) بيبعت الصفقات، والباقي بيسكتوا."""
    now = time.time()
    if eid not in ENGINES:
        log("مكتب مخفي اتصل (نسخة %s)" % ver)
    ENGINES[eid] = (ver, ENGINES.get(eid, (0, 0, now))[2] if eid in ENGINES else now, now)
    ENGINES[eid] = (ver, ENGINES[eid][1], now)
    for k in [k for k, v in ENGINES.items() if now - v[2] > 150]:
        del ENGINES[k]
    leader = sorted(ENGINES.items(), key=lambda kv: (-kv[1][0], kv[1][1]))[0][0]
    if len(ENGINES) > 1 and not getattr(engine_seen, "warned", False):
        engine_seen.warned = True
        log("في %d مكاتب مخفية شغالة. واحد بس رح يبعت الصفقات." % len(ENGINES))
    return eid == leader


def engine_alive():
    return time.time() - LAST_PING < 180


def start_engine():
    """بيشغّل المكتب مخفي (بدون شباك). بيجرب Chrome وEdge، وبيتأكد إنه فعلاً اشتغل."""
    global ENGINE, ENGINE_AT
    tries = [(br, flag) for br in find_browsers() for flag in ("--headless=new", "--headless")]
    if not tries:
        log("ما لقيت Chrome أو Edge. افتح http://localhost:%d وخليها مفتوحة، وهي بتبعت الصفقات." % PORT)
        return
    for br, flag in tries:
        kill_engines()
        prof = os.path.join(HERE, "engine_profile")
        try:
            ENGINE = subprocess.Popen([br, flag, "--disable-gpu", "--no-first-run", "--no-default-browser-check",
                                       "--disable-background-timer-throttling", "--disable-renderer-backgrounding",
                                       "--user-data-dir=" + prof, "http://localhost:%d/?engine=1" % PORT],
                                      stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
                                      creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0))
        except Exception as e:
            log("ما زبط تشغيل", os.path.basename(br), e)
            continue
        ENGINE_AT = time.time()
        for _ in range(45):
            time.sleep(1)
            if time.time() - LAST_PING < 60:
                log("الموظفين شغالين بالخلفية ✅ (%s)" % os.path.basename(br))
                return
        log("ما رد المكتب المخفي مع %s %s (فتح الصفحة %d مرة)، بجرب غيره" % (os.path.basename(br), flag, ENGINE_LOADS))
    log("الموظفين ما قدروا يشتغلوا بالخلفية. افتح http://localhost:%d وخليها مفتوحة، وهي بتبعت الصفقات." % PORT)


def watch_engine():
    # المتصفح على ويندوز ممكن يسكّر البرنامج اللي شغّلناه ويضل شغال، فبنراقب نبضة المكتب نفسه
    while True:
        time.sleep(60)
        if ENGINE is not None and time.time() - max(LAST_PING, ENGINE_AT) > 600:
            log("المكتب المخفي ما بيرد من 10 دقائق، عم بشغله من جديد")
            start_engine()


if __name__ == "__main__":
    hidden = "--hidden" in sys.argv
    if "--wait" in sys.argv:
        time.sleep(5)
    srv = None
    for attempt in range(12):
        try:
            srv = Server(("0.0.0.0", PORT), H)
            break
        except OSError:
            # يمكن نسخة ثانية شغالة، ويمكن المنفذ لسا مسكّر من شوي. بنتأكد قبل ما نطلع
            try:
                import urllib.request
                urllib.request.urlopen("http://127.0.0.1:%d/api/ping" % PORT, timeout=3).read()
                break
            except Exception:
                time.sleep(5)
    if srv is None:
        log("المكتب شغال أصلاً.")
        if not hidden:
            try:
                os.startfile("http://localhost:%d" % PORT)
            except Exception:
                pass
        sys.exit(0)
    while not connect():
        log("بحاول كمان 10 ثواني…")
        time.sleep(10)
    ip = lan_ip()
    log("مكتب الذهب شغال ✅")
    log("على الكمبيوتر:  http://localhost:%d" % PORT)
    log("على التلفون (نفس الواي فاي):  http://%s:%d" % (ip, PORT))
    log("الموظفين بيشتغلوا لحالهم وبيبعتولك الصفقات على تلجرام. إذا سكّرت هالشباك بيوقفوا.")
    import threading
    threading.Thread(target=lambda: (time.sleep(2), start_engine()), daemon=True).start()
    threading.Thread(target=watch_engine, daemon=True).start()
    threading.Thread(target=relay_loop, daemon=True).start()
    threading.Thread(target=gist_loop, daemon=True).start()
    if not hidden:
        try:
            os.startfile("http://localhost:%d" % PORT)
        except Exception:
            pass
    srv.serve_forever()
