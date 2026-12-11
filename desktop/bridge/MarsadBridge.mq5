//+------------------------------------------------------------------+
//|                                                MarsadBridge.mq5  |
//|  Read-only bridge for "Marsad HQ Pro" (MT5 bot room).            |
//|  Every few seconds it writes the account state, the open         |
//|  positions and the recent deals to:                              |
//|     <Common Files>\marsad_mt5.json                               |
//|  It NEVER opens, modifies or closes any trade, and it does not   |
//|  interfere with your own bot. Attach it to any one chart.        |
//+------------------------------------------------------------------+
#property copyright   "Marsad"
#property version     "1.32"
#property description "Marsad HQ Pro bridge: read-only status export (does not trade)."

input int InpSeconds   = 2;    // (old setting, kept for compatibility)
input int InpMillis    = 300;  // Update every N milliseconds (live screens)
input int InpDealsDays = 7;    // History window (days)
input int InpMaxDeals  = 40;   // Recent deals to export

//--- escape a string for JSON
string JsonEsc(string s)
  {
   StringReplace(s, "\\", "\\\\");
   StringReplace(s, "\"", "\\\"");
   StringReplace(s, "\r", " ");
   StringReplace(s, "\n", " ");
   StringReplace(s, "\t", " ");
   return(s);
  }

string Num(const double v, const int digits)
  {
   return(DoubleToString(v, digits));
  }

string Bool(const bool b)
  {
   return(b ? "true" : "false");
  }

int SymDigits(const string sym)
  {
   int dg = (int)SymbolInfoInteger(sym, SYMBOL_DIGITS);
   if(dg <= 0)
      dg = 5;
   return(dg);
  }

string PositionsJson()
  {
   string j = "[";
   int total = PositionsTotal();
   int n = 0;
   for(int i = 0; i < total; i++)
     {
      ulong ticket = PositionGetTicket(i);   // also selects the position
      if(ticket == 0)
         continue;
      string sym = PositionGetString(POSITION_SYMBOL);
      int dg = SymDigits(sym);
      bool isBuy = (PositionGetInteger(POSITION_TYPE) == POSITION_TYPE_BUY);
      if(n > 0)
         j += ",";
      n++;
      j += "{\"ticket\":" + IntegerToString((long)ticket);
      j += ",\"symbol\":\"" + JsonEsc(sym) + "\"";
      j += ",\"type\":\"" + (isBuy ? "BUY" : "SELL") + "\"";
      j += ",\"volume\":" + Num(PositionGetDouble(POSITION_VOLUME), 2);
      j += ",\"open\":" + Num(PositionGetDouble(POSITION_PRICE_OPEN), dg);
      j += ",\"price\":" + Num(PositionGetDouble(POSITION_PRICE_CURRENT), dg);
      j += ",\"sl\":" + Num(PositionGetDouble(POSITION_SL), dg);
      j += ",\"tp\":" + Num(PositionGetDouble(POSITION_TP), dg);
      j += ",\"profit\":" + Num(PositionGetDouble(POSITION_PROFIT) + PositionGetDouble(POSITION_SWAP), 2);
      j += ",\"time\":" + IntegerToString((long)PositionGetInteger(POSITION_TIME));
      j += ",\"magic\":" + IntegerToString(PositionGetInteger(POSITION_MAGIC));
      j += ",\"comment\":\"" + JsonEsc(PositionGetString(POSITION_COMMENT)) + "\"}";
     }
   j += "]";
   return(j);
  }

string DealsJson()
  {
   string j = "[";
   datetime to   = TimeCurrent() + 3600;
   datetime from = to - InpDealsDays * 86400;
   int n = 0;
   if(HistorySelect(from, to))
     {
      int total = HistoryDealsTotal();
      for(int k = total - 1; k >= 0 && n < InpMaxDeals; k--)
        {
         ulong d = HistoryDealGetTicket(k);
         if(d == 0)
            continue;
         long dtype = HistoryDealGetInteger(d, DEAL_TYPE);
         if(dtype != DEAL_TYPE_BUY && dtype != DEAL_TYPE_SELL)
            continue;
         long entry = HistoryDealGetInteger(d, DEAL_ENTRY);
         string ent = "in";
         if(entry == DEAL_ENTRY_OUT)
            ent = "out";
         else
            if(entry == DEAL_ENTRY_INOUT)
               ent = "inout";
            else
               if(entry == DEAL_ENTRY_OUT_BY)
                  ent = "outby";
         string sym = HistoryDealGetString(d, DEAL_SYMBOL);
         int dg = SymDigits(sym);
         double pnl = HistoryDealGetDouble(d, DEAL_PROFIT) + HistoryDealGetDouble(d, DEAL_SWAP) + HistoryDealGetDouble(d, DEAL_COMMISSION);
         if(n > 0)
            j += ",";
         n++;
         j += "{\"ticket\":" + IntegerToString((long)d);
         j += ",\"time\":" + IntegerToString(HistoryDealGetInteger(d, DEAL_TIME));
         j += ",\"symbol\":\"" + JsonEsc(sym) + "\"";
         j += ",\"type\":\"" + (dtype == DEAL_TYPE_BUY ? "BUY" : "SELL") + "\"";
         j += ",\"entry\":\"" + ent + "\"";
         j += ",\"volume\":" + Num(HistoryDealGetDouble(d, DEAL_VOLUME), 2);
         j += ",\"price\":" + Num(HistoryDealGetDouble(d, DEAL_PRICE), dg);
         j += ",\"profit\":" + Num(pnl, 2);
         j += ",\"magic\":" + IntegerToString(HistoryDealGetInteger(d, DEAL_MAGIC));
         j += ",\"comment\":\"" + JsonEsc(HistoryDealGetString(d, DEAL_COMMENT)) + "\"}";
        }
     }
   j += "]";
   return(j);
  }


//--- live quotes of gold and EUR/USD from this broker (read-only), so the office uses real spot prices
string QuotesJson()
  {
   string j = "[";
   int n = SymbolsTotal(true), k = 0;
   for(int i = 0; i < n && k < 12; i++)
     {
      string s = SymbolName(i, true);
      string u = s; StringToUpper(u);
      bool gold = StringFind(u, "XAU") >= 0 || StringFind(u, "GOLD") >= 0;
      bool eur = StringFind(u, "EURUSD") >= 0;
      bool usd = StringFind(u, "USDX") >= 0 || StringFind(u, "DXY") >= 0 || StringFind(u, "USDIDX") >= 0 || StringFind(u, "DOLLAR") >= 0;
      bool y10 = StringFind(u, "US10") >= 0 || StringFind(u, "UST10") >= 0 || StringFind(u, "TNOTE") >= 0 || StringFind(u, "10YNOTE") >= 0;
      if(!gold && !eur && !usd && !y10)
         continue;
      MqlTick t;
      if(!SymbolInfoTick(s, t) || t.bid <= 0)
         continue;
      int dg = (int)SymbolInfoInteger(s, SYMBOL_DIGITS);
      if(k > 0)
         j += ",";
      j += "{\"s\":\"" + JsonEsc(s) + "\",\"k\":\"" + (usd ? "usd" : y10 ? "y10" : gold ? "gold" : "eur") + "\",\"b\":" + Num(t.bid, dg) + ",\"a\":" + Num(t.ask, dg) + ",\"t\":" + IntegerToString((long)t.time) + "}";
      k++;
     }
   j += "]";
   return(j);
  }

void WriteState(const bool alive)
  {
   string j = "{\"v\":1";
   j += ",\"ts\":" + IntegerToString((long)TimeGMT());
   j += ",\"srvOff\":" + IntegerToString((long)(TimeTradeServer() - TimeGMT()));
   j += ",\"alive\":" + Bool(alive);
   j += ",\"connected\":" + Bool(TerminalInfoInteger(TERMINAL_CONNECTED) != 0);
   j += ",\"algo\":" + Bool(TerminalInfoInteger(TERMINAL_TRADE_ALLOWED) != 0);
   j += ",\"login\":" + IntegerToString(AccountInfoInteger(ACCOUNT_LOGIN));
   j += ",\"server\":\"" + JsonEsc(AccountInfoString(ACCOUNT_SERVER)) + "\"";
   j += ",\"company\":\"" + JsonEsc(AccountInfoString(ACCOUNT_COMPANY)) + "\"";
   j += ",\"currency\":\"" + JsonEsc(AccountInfoString(ACCOUNT_CURRENCY)) + "\"";
   j += ",\"demo\":" + Bool(AccountInfoInteger(ACCOUNT_TRADE_MODE) == ACCOUNT_TRADE_MODE_DEMO);
   j += ",\"balance\":" + Num(AccountInfoDouble(ACCOUNT_BALANCE), 2);
   j += ",\"equity\":" + Num(AccountInfoDouble(ACCOUNT_EQUITY), 2);
   j += ",\"profit\":" + Num(AccountInfoDouble(ACCOUNT_PROFIT), 2);
   j += ",\"margin_level\":" + Num(AccountInfoDouble(ACCOUNT_MARGIN_LEVEL), 1);
   j += ",\"positions\":" + PositionsJson();
   static string dj = "[]";
   static ulong djAt = 0;
   if(GetTickCount64() - djAt > 3000 || djAt == 0) // history is slow to read: refresh it every 3 s, prices every write
     {
      dj = DealsJson();
      djAt = GetTickCount64();
     }
   j += ",\"deals\":" + dj;
   j += ",\"quotes\":" + QuotesJson();
   j += "}";

   int h = FileOpen("marsad_mt5.tmp", FILE_WRITE | FILE_TXT | FILE_ANSI | FILE_COMMON, 0, CP_UTF8);
   if(h == INVALID_HANDLE)
      return;
   FileWriteString(h, j);
   FileClose(h);
   FileMove("marsad_mt5.tmp", FILE_COMMON, "marsad_mt5.json", FILE_COMMON | FILE_REWRITE);
   if(alive)
      GlobalVariableSet("MarsadBridgeT", (double)TimeLocal()); // MarsadTrader 1.60+ then leaves this file to the bridge
   else
      GlobalVariableDel("MarsadBridgeT");
  }

int OnInit()
  {
   int ms = InpMillis;
   if(ms < 200)
      ms = 200;
   EventSetMillisecondTimer(ms);
   WriteState(true);
   return(INIT_SUCCEEDED);
  }

void OnDeinit(const int reason)
  {
   EventKillTimer();
   WriteState(false);
  }

void OnTimer()
  {
   WriteState(true);
  }

void OnTick()
  {
   static ulong last = 0;
   ulong now = GetTickCount64();
   if(now - last >= 150) // a new price is written right away (at most ~6 times a second)
     {
      last = now;
      WriteState(true);
     }
  }
//+------------------------------------------------------------------+
