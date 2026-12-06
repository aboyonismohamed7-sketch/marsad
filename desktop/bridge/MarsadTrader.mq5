//+------------------------------------------------------------------+
//|                                                MarsadTrader.mq5  |
//|  "Execution employee" for Marsad HQ Pro.                         |
//|  It opens trades ONLY for the strong signals the office sends    |
//|  (high team agreement), with the signal's stop and target.       |
//|                                                                  |
//|  Safety:                                                         |
//|   - Demo accounts only, unless you set InpAllowReal = true.      |
//|   - Does nothing until you switch it ON inside the Marsad office.|
//|   - Risk per trade, max open trades and a daily loss stop.       |
//|   - Touches ONLY its own trades (its own magic number), never    |
//|     your other bots' trades.                                     |
//|  Attach it to any ONE chart. Algo Trading must be enabled.       |
//+------------------------------------------------------------------+
#property copyright   "Marsad"
#property version     "1.51"
#property description "Marsad execution employee: trades the office's strong signals on this account (demo by default)."

#include <Trade\Trade.mqh>

input bool   InpAllowReal   = false;  // Allow a REAL account (false = demo only)
input double InpRiskPct     = 1.0;    // Risk per trade (% of balance) when the office doesn't send one
input double InpMaxRisk     = 2.0;    // Hard cap: the office can ask for more on very strong signals, never above this
input int    InpMaxOpen     = 3;      // Max open Marsad trades at the same time
input double InpDailyLoss   = 3.0;    // Stop for the day after losing this % of balance
input int    InpMaxAgeSec   = 120;    // Ignore signals older than this (seconds)
input long   InpMagic       = 770077; // Magic number of Marsad trades
input bool   InpManageStops = true;   // Move stop to entry at 50% and lock profit at 80%
input bool   InpSmartExit   = true;   // Close a winning trade early when the candles turn against it

CTrade  trade;
string  g_done[];
string  g_log[];
string  g_msg = "starting";
string  g_flatId = "";
string  g_gold = "", g_eur = "";
double  g_dayStart = 0;
int     g_day = -1;

void Log(const string s)
  {
   int n = ArraySize(g_log);
   if(n >= 20)
     {
      for(int i = 0; i < n - 1; i++)
         g_log[i] = g_log[i + 1];
      n--;
      ArrayResize(g_log, n);
     }
   ArrayResize(g_log, n + 1);
   g_log[n] = IntegerToString((long)TimeGMT()) + "|" + s;
   Print("Marsad: ", s);
  }

string JsonEsc(string s)
  {
   StringReplace(s, "\\", "\\\\");
   StringReplace(s, "\"", "\\\"");
   StringReplace(s, "\r", " ");
   StringReplace(s, "\n", " ");
   return(s);
  }

bool IsDone(const string id)
  {
   for(int i = 0; i < ArraySize(g_done); i++)
      if(g_done[i] == id)
         return(true);
   return(false);
  }

void MarkDone(const string id)
  {
   int n = ArraySize(g_done);
   if(n >= 300)
     {
      for(int i = 0; i < n - 1; i++)
         g_done[i] = g_done[i + 1];
      n--;
      ArrayResize(g_done, n);
     }
   ArrayResize(g_done, n + 1);
   g_done[n] = id;
  }

void FindSymbols()
  {
   int n = SymbolsTotal(false);
   for(int i = 0; i < n; i++)
     {
      string s = SymbolName(i, false);
      string u = s;
      StringToUpper(u);
      if(g_gold == "" && ((StringFind(u, "XAU") >= 0 && StringFind(u, "USD") >= 0) || StringFind(u, "GOLD") >= 0))
         g_gold = s;
      if(g_eur == "" && StringFind(u, "EURUSD") >= 0)
         g_eur = s;
     }
   if(g_gold != "")
      SymbolSelect(g_gold, true);
   if(g_eur != "")
      SymbolSelect(g_eur, true);
  }

string ReadFile(const string name)
  {
   int h = FileOpen(name, FILE_READ | FILE_TXT | FILE_ANSI | FILE_COMMON | FILE_SHARE_READ | FILE_SHARE_WRITE, 0, CP_UTF8);
   if(h == INVALID_HANDLE)
      return("");
   string out = "";
   while(!FileIsEnding(h))
      out += FileReadString(h) + "\n";
   FileClose(h);
   return(out);
  }

bool SwitchedOn()
  {
   string c = ReadFile("marsad_trader_ctl.txt");
   StringTrimLeft(c);
   StringTrimRight(c);
   return(StringFind(c, "on") == 0);
  }

bool AccountAllowed()
  {
   bool demo = (AccountInfoInteger(ACCOUNT_TRADE_MODE) == ACCOUNT_TRADE_MODE_DEMO);
   return(demo || InpAllowReal);
  }

int OpenCount()
  {
   int n = 0;
   for(int i = PositionsTotal() - 1; i >= 0; i--)
     {
      ulong t = PositionGetTicket(i);
      if(t != 0 && PositionGetInteger(POSITION_MAGIC) == InpMagic)
         n++;
     }
   return(n);
  }

bool HasComment(const string cm)
  {
   for(int i = PositionsTotal() - 1; i >= 0; i--)
     {
      ulong t = PositionGetTicket(i);
      if(t != 0 && PositionGetInteger(POSITION_MAGIC) == InpMagic && PositionGetString(POSITION_COMMENT) == cm)
         return(true);
     }
   return(false);
  }

//--- day loss guard: equity versus the balance at the start of the day
// Friday evening (GMT): no new trades, and Marsad's own trades are closed before the weekend gap
bool NearWeekend(const int hourGMT)
  {
   MqlDateTime g;
   TimeToStruct(TimeGMT(), g);
   return(g.day_of_week == 5 && g.hour >= hourGMT);
  }

bool DayBlocked()
  {
   MqlDateTime d;
   TimeToStruct(TimeCurrent(), d);
   if(d.day_of_year != g_day)
     {
      g_day = d.day_of_year;
      g_dayStart = AccountInfoDouble(ACCOUNT_BALANCE);
     }
   if(g_dayStart <= 0)
      return(false);
   // only Marsad's own trades count: the user's other bots on the same account must not stop (or hide losses from) Sami
   return(OwnDayPnl() <= -g_dayStart * InpDailyLoss / 100.0);
  }

double OwnDayPnl()
  {
   MqlDateTime d;
   TimeToStruct(TimeCurrent(), d);
   d.hour = 0; d.min = 0; d.sec = 0;
   double p = 0;
   if(HistorySelect(StructToTime(d), TimeCurrent() + 60))
     {
      int total = HistoryDealsTotal();
      for(int k = 0; k < total; k++)
        {
         ulong t = HistoryDealGetTicket(k);
         if(t == 0 || HistoryDealGetInteger(t, DEAL_MAGIC) != InpMagic || HistoryDealGetInteger(t, DEAL_ENTRY) != DEAL_ENTRY_OUT)
            continue;
         p += HistoryDealGetDouble(t, DEAL_PROFIT) + HistoryDealGetDouble(t, DEAL_SWAP) + HistoryDealGetDouble(t, DEAL_COMMISSION);
        }
     }
   for(int i = PositionsTotal() - 1; i >= 0; i--)
     {
      ulong t = PositionGetTicket(i);
      if(t != 0 && PositionGetInteger(POSITION_MAGIC) == InpMagic)
         p += PositionGetDouble(POSITION_PROFIT) + PositionGetDouble(POSITION_SWAP);
     }
   return(p);
  }

double LotsFor(const string sym, const double slDist, const double riskPct)
  {
   double tv = SymbolInfoDouble(sym, SYMBOL_TRADE_TICK_VALUE_LOSS);
   if(tv <= 0)
      tv = SymbolInfoDouble(sym, SYMBOL_TRADE_TICK_VALUE);
   double ts = SymbolInfoDouble(sym, SYMBOL_TRADE_TICK_SIZE);
   double mn = SymbolInfoDouble(sym, SYMBOL_VOLUME_MIN);
   double mx = SymbolInfoDouble(sym, SYMBOL_VOLUME_MAX);
   double st = SymbolInfoDouble(sym, SYMBOL_VOLUME_STEP);
   if(tv <= 0 || ts <= 0 || slDist <= 0 || st <= 0)
      return(0);
   double lossPerLot = slDist / ts * tv;
   double risk = AccountInfoDouble(ACCOUNT_BALANCE) * riskPct / 100.0;
   double lots = MathFloor(risk / lossPerLot / st) * st;
   if(lots < mn)
     {
      if(mn * lossPerLot <= risk * 2.0)
         lots = mn;     // smallest lot is still close to the chosen risk
      else
         return(0);     // too risky for this balance: skip
     }
   if(lots > mx)
      lots = mx;
   return(NormalizeDouble(lots, 2));
  }

//--- one order line: id;mk;side;slDist;tpDist;durMin;tsSec
void Execute(const string line)
  {
   string p[];
   if(StringSplit(line, ';', p) < 7)
      return;
   string id = p[0];
   if(id == "" || IsDone(id))
      return;
   MarkDone(id);
   long ts = StringToInteger(p[6]);
   if((long)TimeGMT() - ts > InpMaxAgeSec)
      return;                                   // old signal (e.g. after a restart)
   string sym = (p[1] == "gold") ? g_gold : g_eur;
   string tag = (p[1] == "gold") ? "gold" : "eur";
   string cm = StringSubstr("M" + p[5] + "_" + id, 0, 31);
   if(sym == "")
     {
      Log(id + "|skip|ما لقيت رمز " + tag + " بهالحساب");
      return;
     }
   if(HasComment(cm))
      return;
   if(OpenCount() >= InpMaxOpen)
     {
      Log(id + "|skip|في " + IntegerToString(InpMaxOpen) + " صفقات مفتوحة — الحد الأقصى");
      return;
     }
   if(DayBlocked())
     {
      Log(id + "|skip|وصلنا حد الخسارة اليومي — موقف لبكرا");
      return;
     }
   if(NearWeekend(19))
     {
      Log(id + "|skip|آخر الجمعة — ما بفتح صفقات قبل الويكند");
      return;
     }
   bool buy = (p[2] == "BUY");
   double slD = StringToDouble(p[3]), tpD = StringToDouble(p[4]);
   MqlTick t;
   if(!SymbolInfoTick(sym, t) || t.bid <= 0)
      return;
   double point = SymbolInfoDouble(sym, SYMBOL_POINT);
   double minD = (double)SymbolInfoInteger(sym, SYMBOL_TRADE_STOPS_LEVEL) * point;
   double spread = t.ask - t.bid;
   if(slD < minD + spread)
      slD = minD + spread;
   if(tpD < minD + spread)
      tpD = minD + spread;
   int dg = (int)SymbolInfoInteger(sym, SYMBOL_DIGITS);
   double price = buy ? t.ask : t.bid;
   double sl = NormalizeDouble(buy ? price - slD : price + slD, dg);
   double tp = NormalizeDouble(buy ? price + tpD : price - tpD, dg);
   double rk = InpRiskPct;
   if(ArraySize(p) >= 8)
     {
      double q = StringToDouble(p[7]);
      if(q > 0)
         rk = MathMax(0.25, MathMin(InpMaxRisk, q));
     }
   double lots = LotsFor(sym, slD, rk);
   if(lots <= 0)
     {
      Log(id + "|skip|الرصيد صغير على أصغر لوت مع هالوقف");
      return;
     }
   trade.SetExpertMagicNumber(InpMagic);
   trade.SetTypeFillingBySymbol(sym);
   trade.SetDeviationInPoints(30);
   bool ok = buy ? trade.Buy(lots, sym, price, sl, tp, cm) : trade.Sell(lots, sym, price, sl, tp, cm);
   if(ok && (trade.ResultRetcode() == TRADE_RETCODE_DONE || trade.ResultRetcode() == TRADE_RETCODE_PLACED))
      Log(id + "|open|" + (buy ? "شراء " : "بيع ") + sym + " " + DoubleToString(lots, 2) + " لوت (مخاطرة " + DoubleToString(rk, 2) + "%) @ " + DoubleToString(trade.ResultPrice(), dg) + " وقف " + DoubleToString(sl, dg) + " هدف " + DoubleToString(tp, dg));
   else
      Log(id + "|fail|ما انفتحت: " + trade.ResultRetcodeDescription());
  }

//--- manage our own trades: protect profit, close when the signal's time is over
void Manage()
  {
   for(int i = PositionsTotal() - 1; i >= 0; i--)
     {
      ulong tk = PositionGetTicket(i);
      if(tk == 0 || PositionGetInteger(POSITION_MAGIC) != InpMagic)
         continue;
      string sym = PositionGetString(POSITION_SYMBOL);
      string cm = PositionGetString(POSITION_COMMENT);
      bool buy = (PositionGetInteger(POSITION_TYPE) == POSITION_TYPE_BUY);
      double op = PositionGetDouble(POSITION_PRICE_OPEN), sl = PositionGetDouble(POSITION_SL), tp = PositionGetDouble(POSITION_TP);
      double cur = PositionGetDouble(POSITION_PRICE_CURRENT);
      int dg = (int)SymbolInfoInteger(sym, SYMBOL_DIGITS);
      if(NearWeekend(20))
        {
         int ux = StringFind(cm, "_");
         if(trade.PositionClose(tk))
            Log((ux > 0 ? StringSubstr(cm, ux + 1) : IntegerToString((long)tk)) + "|time|آخر الجمعة — سكّرت قبل الويكند");
         continue;
        }
      // time limit from the comment "M<minutes>_<id>"
      int us = StringFind(cm, "_");
      if(StringSubstr(cm, 0, 1) == "M" && us > 1)
        {
         long dur = StringToInteger(StringSubstr(cm, 1, us - 1));
         datetime opened = (datetime)PositionGetInteger(POSITION_TIME);
         if(dur > 0 && TimeCurrent() - opened >= dur * 60)
           {
            if(trade.PositionClose(tk))
               Log(StringSubstr(cm, us + 1) + "|time|خلصت مدة الصفقة — سكّرتها");
            continue;
           }
        }
      if(!InpManageStops || tp <= 0)
         continue;
      double full = MathAbs(tp - op);
      if(full <= 0)
         continue;
      double prog = (buy ? cur - op : op - cur) / full;
      if(InpSmartExit)
        {
         string why = SmartExitWhy(tk, sym, buy, prog);
         if(why != "" && trade.PositionClose(tk))
           {
            Log(StringSubstr(cm, us + 1) + "|smart|سكّرت على ربح قبل ما يرجع — " + why);
            continue;
           }
        }
      double want = 0;
      if(prog >= 0.8)
         want = buy ? op + full * 0.4 : op - full * 0.4;
      else
         if(prog >= 0.5)
            want = buy ? op + full * 0.03 : op - full * 0.03;
      if(want == 0)
         continue;
      want = NormalizeDouble(want, dg);
      bool better = buy ? (sl == 0 || want > sl + SymbolInfoDouble(sym, SYMBOL_POINT)) : (sl == 0 || want < sl - SymbolInfoDouble(sym, SYMBOL_POINT));
      if(better && trade.PositionModify(tk, want, tp))
         Log(StringSubstr(cm, us + 1) + "|protect|" + (prog >= 0.8 ? "ثبّتت جزء من الربح" : "نقلت الوقف للدخول"));
     }
  }

//--- smart exit: read the last closed candles like a trader and take the profit before it turns
ulong  g_pkT[20];
double g_pkV[20];
double PeakProg(const ulong tk, const double prog)
  {
   int slot = -1, idx = -1;
   for(int i = 0; i < 20; i++)
     {
      if(g_pkT[i] == tk)
        {
         idx = i;
         break;
        }
     }
   if(idx < 0)
     {
      for(int i = 0; i < 20 && slot < 0; i++)
         if(g_pkT[i] == 0 || !PositionSelectByTicket(g_pkT[i]))
            slot = i;
      if(slot < 0)
         slot = 0;
      g_pkT[slot] = tk;
      g_pkV[slot] = prog;
      idx = slot;
     }
   if(prog > g_pkV[idx])
      g_pkV[idx] = prog;
   PositionSelectByTicket(tk);
   return(g_pkV[idx]);
  }

double RsiOf(const double &c[], const int from, const int n)
  {
   // c[] is a series array (0 = newest); RSI of the candles from 'from' back n bars
   double up = 0, dn = 0;
   for(int i = from; i < from + n; i++)
     {
      double d = c[i] - c[i + 1];
      if(d > 0)
         up += d;
      else
         dn -= d;
     }
   if(up + dn <= 0)
      return(50);
   return(100.0 * up / (up + dn));
  }

string SmartExitWhy(const ulong tk, const string sym, const bool buy, const double prog)
  {
   double peak = PeakProg(tk, prog);
   if(prog < 0.4)
      return("");
   // 1) it gave back a big part of the best profit it reached
   if(peak >= 0.6 && prog <= peak * 0.6)
      return("رجع " + IntegerToString((int)MathRound((1.0 - prog / peak) * 100)) + "% من أعلى ربح");
   MqlRates r[];
   ArraySetAsSeries(r, true);
   if(CopyRates(sym, PERIOD_M5, 0, 20, r) < 20)
      return("");
   // r[1] = last closed 5m candle, r[2] = the one before
   double body1 = MathAbs(r[1].close - r[1].open), rng1 = r[1].high - r[1].low;
   bool against1 = buy ? r[1].close < r[1].open : r[1].close > r[1].open;
   bool with2 = buy ? r[2].close > r[2].open : r[2].close < r[2].open;
   // 2) engulfing candle against the trade
   if(against1 && with2 && body1 > MathAbs(r[2].close - r[2].open) * 1.1 && rng1 > 0)
      return("شمعة ابتلاعية عكس الصفقة على 5 دقايق");
   // 3) long rejection wick at the top (buy) / bottom (sell)
   if(rng1 > 0)
     {
      double wick = buy ? r[1].high - MathMax(r[1].open, r[1].close) : MathMin(r[1].open, r[1].close) - r[1].low;
      if(prog >= 0.55 && wick >= rng1 * 0.6)
         return("ذيل رفض طويل — السعر ما قدر يكمّل");
     }
   // 4) momentum fading after being stretched
   double c[];
   ArraySetAsSeries(c, true);
   if(CopyClose(sym, PERIOD_M5, 0, 20, c) >= 18)
     {
      double now = RsiOf(c, 1, 14), before = RsiOf(c, 2, 14);
      if(buy && before >= 70 && now < 65 && prog >= 0.5)
         return("الزخم بلّش يضعف (RSI نزل من فوق 70)");
      if(!buy && before <= 30 && now > 35 && prog >= 0.5)
         return("الزخم بلّش يضعف (RSI طلع من تحت 30)");
     }
   return("");
  }

//--- closed trades of today (to report wins / losses)
void ReportCloses()
  {
   static long lastDeal = 0;
   static bool first = true;
   static datetime t0 = 0;
   if(t0 == 0)
      t0 = TimeCurrent(); // closes before the EA started are old news, even if MT5 loads its history late (weekend / reconnect)
   if(!HistorySelect(TimeCurrent() - 86400 * 2, TimeCurrent() + 3600))
      return;
   int total = HistoryDealsTotal();
   if(first)
     {
      // old closes are not news: start reporting from now
      for(int q = 0; q < total; q++)
        {
         ulong dq = HistoryDealGetTicket(q);
         if((long)dq > lastDeal)
            lastDeal = (long)dq;
        }
      first = false;
      return;
     }
   for(int k = 0; k < total; k++)
     {
      ulong d = HistoryDealGetTicket(k);
      if(d == 0 || (long)d <= lastDeal)
         continue;
      if(HistoryDealGetInteger(d, DEAL_MAGIC) != InpMagic || HistoryDealGetInteger(d, DEAL_ENTRY) != DEAL_ENTRY_OUT)
        {
         continue;
        }
      lastDeal = (long)d;
      if((datetime)HistoryDealGetInteger(d, DEAL_TIME) < t0 - 5)
         continue;
      double pnl = HistoryDealGetDouble(d, DEAL_PROFIT) + HistoryDealGetDouble(d, DEAL_SWAP) + HistoryDealGetDouble(d, DEAL_COMMISSION);
      // the closing deal's comment is set by the broker ([sl]/[tp]); find our id through the position
      long pid = HistoryDealGetInteger(d, DEAL_POSITION_ID);
      string id = "";
      for(int j = 0; j < total; j++)
        {
         ulong d2 = HistoryDealGetTicket(j);
         if(d2 != 0 && HistoryDealGetInteger(d2, DEAL_POSITION_ID) == pid && HistoryDealGetInteger(d2, DEAL_ENTRY) == DEAL_ENTRY_IN)
           {
            string c2 = HistoryDealGetString(d2, DEAL_COMMENT);
            int u = StringFind(c2, "_");
            id = u > 0 ? StringSubstr(c2, u + 1) : c2;
            break;
           }
        }
      Log(id + "|close|" + (pnl >= 0 ? "ربح " : "خسارة ") + DoubleToString(pnl, 2) + " " + AccountInfoString(ACCOUNT_CURRENCY));
     }
  }

void WriteState(const bool alive, const bool on)
  {
   double dayPnl = AccountInfoDouble(ACCOUNT_EQUITY) - g_dayStart;
   string j = "{\"v\":1,\"ts\":" + IntegerToString((long)TimeGMT());
   j += ",\"alive\":" + (alive ? "true" : "false");
   j += ",\"on\":" + (on ? "true" : "false");
   j += ",\"demo\":" + (AccountInfoInteger(ACCOUNT_TRADE_MODE) == ACCOUNT_TRADE_MODE_DEMO ? "true" : "false");
   j += ",\"allowed\":" + (AccountAllowed() ? "true" : "false");
   j += ",\"algo\":" + (TerminalInfoInteger(TERMINAL_TRADE_ALLOWED) != 0 && MQLInfoInteger(MQL_TRADE_ALLOWED) != 0 ? "true" : "false");
   j += ",\"login\":" + IntegerToString(AccountInfoInteger(ACCOUNT_LOGIN));
   j += ",\"gold\":\"" + JsonEsc(g_gold) + "\",\"eur\":\"" + JsonEsc(g_eur) + "\"";
   j += ",\"open\":" + IntegerToString(OpenCount());
   j += ",\"risk\":" + DoubleToString(InpRiskPct, 2) + ",\"maxOpen\":" + IntegerToString(InpMaxOpen) + ",\"dayLoss\":" + DoubleToString(InpDailyLoss, 2);
   j += ",\"dayPnl\":" + DoubleToString(dayPnl, 2) + ",\"myDay\":" + DoubleToString(OwnDayPnl(), 2) + ",\"blocked\":" + (DayBlocked() ? "true" : "false");
   j += ",\"currency\":\"" + JsonEsc(AccountInfoString(ACCOUNT_CURRENCY)) + "\"";
   j += ",\"msg\":\"" + JsonEsc(g_msg) + "\",\"log\":[";
   for(int i = 0; i < ArraySize(g_log); i++)
      j += (i > 0 ? "," : "") + "\"" + JsonEsc(g_log[i]) + "\"";
   j += "]}";
   int h = FileOpen("marsad_trader.tmp", FILE_WRITE | FILE_TXT | FILE_ANSI | FILE_COMMON, 0, CP_UTF8);
   if(h == INVALID_HANDLE)
      return;
   FileWriteString(h, j);
   FileClose(h);
   FileMove("marsad_trader.tmp", FILE_COMMON, "marsad_trader.json", FILE_COMMON | FILE_REWRITE);
  }

// news shield: the office asks to close Marsad's own trades a few minutes before a big release
void CheckFlat()
  {
   string c = ReadFile("marsad_trader_flat.txt");
   StringTrimLeft(c);
   StringTrimRight(c);
   if(c == "" || c == g_flatId)
      return;
   g_flatId = c;
   long ts = StringToInteger(c);
   if(ts <= 0 || MathAbs((double)((long)TimeGMT() - ts)) > 600)
      return; // stale request
   for(int i = PositionsTotal() - 1; i >= 0; i--)
     {
      ulong tk = PositionGetTicket(i);
      if(tk == 0 || PositionGetInteger(POSITION_MAGIC) != InpMagic)
         continue;
      string cm = PositionGetString(POSITION_COMMENT);
      int us = StringFind(cm, "_");
      if(trade.PositionClose(tk))
         Log((us > 0 ? StringSubstr(cm, us + 1) : IntegerToString((long)tk)) + "|smart|درع الأخبار — سكّرت قبل الخبر القوي");
     }
  }

void Step()
  {
   CheckFlat();
   bool on = SwitchedOn();
   if(!AccountAllowed())
      g_msg = "حساب حقيقي — موقف (مسموح بس ديمو)";
   else
      if(!on)
         g_msg = "مطفي من المكتب";
      else
         if(TerminalInfoInteger(TERMINAL_TRADE_ALLOWED) == 0 || MQLInfoInteger(MQL_TRADE_ALLOWED) == 0)
            g_msg = "شغّل Algo Trading بـ MT5";
         else
            g_msg = DayBlocked() ? "وصل حد الخسارة اليومي" : "شغّال ومستني إشارة قوية";
   string orders = ReadFile("marsad_orders.txt");
   string lines[];
   int n = StringSplit(orders, '\n', lines);
   for(int i = 0; i < n; i++)
     {
      string l = lines[i];
      StringTrimLeft(l);
      StringTrimRight(l);
      if(l == "")
         continue;
      string p[];
      if(StringSplit(l, ';', p) < 7)
         continue;
      if(on && AccountAllowed() && TerminalInfoInteger(TERMINAL_TRADE_ALLOWED) != 0 && MQLInfoInteger(MQL_TRADE_ALLOWED) != 0)
         Execute(l);
      else
         MarkDone(p[0]);   // while off, signals are skipped (never opened later)
     }
   Manage();
   ReportCloses();
   WriteState(true, on);
  }

int OnInit()
  {
   FindSymbols();
   g_flatId = ReadFile("marsad_trader_flat.txt"); // an old request is not repeated after a restart
   StringTrimLeft(g_flatId);
   StringTrimRight(g_flatId);
   MqlDateTime d;
   TimeToStruct(TimeCurrent(), d);
   g_day = d.day_of_year;
   g_dayStart = AccountInfoDouble(ACCOUNT_BALANCE);
   // signals already in the file when we start are old: never open them
   string orders = ReadFile("marsad_orders.txt");
   string lines[];
   int n = StringSplit(orders, '\n', lines);
   for(int i = 0; i < n; i++)
     {
      string p[];
      if(StringSplit(lines[i], ';', p) >= 7)
         MarkDone(p[0]);
     }
   Log("init|start|موظف التنفيذ اشتغل — ذهب: " + (g_gold == "" ? "—" : g_gold) + " · يورو: " + (g_eur == "" ? "—" : g_eur));
   EventSetTimer(1);
   Step();
   return(INIT_SUCCEEDED);
  }

void OnDeinit(const int reason)
  {
   EventKillTimer();
   g_msg = "انشال من الشارت";
   WriteState(false, false);
  }

void OnTimer()
  {
   Step();
  }

void OnTick()
  {
  }
//+------------------------------------------------------------------+
