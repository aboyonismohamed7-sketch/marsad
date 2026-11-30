export type Market = 'stocks' | 'fx' | 'cmd';
export type Timeframe = '1h' | '4h' | '1day';

export const TIMEFRAMES: Timeframe[] = ['1h', '4h', '1day'];

export type Instrument = {
  /** Shown in the UI */
  symbol: string;
  /** Symbol sent to the data provider (Twelve Data format) */
  providerSymbol: string;
  market: Market;
  /** Rough starting price for the demo data generator only */
  demoBase: number;
};

// Edit this list to add or remove instruments.
export const INSTRUMENTS: Instrument[] = [
  { symbol: 'AAPL', providerSymbol: 'AAPL', market: 'stocks', demoBase: 200 },
  { symbol: 'NVDA', providerSymbol: 'NVDA', market: 'stocks', demoBase: 150 },
  { symbol: 'SPY', providerSymbol: 'SPY', market: 'stocks', demoBase: 600 },
  { symbol: 'EUR/USD', providerSymbol: 'EUR/USD', market: 'fx', demoBase: 1.1 },
  { symbol: 'GBP/USD', providerSymbol: 'GBP/USD', market: 'fx', demoBase: 1.3 },
  { symbol: 'USD/JPY', providerSymbol: 'USD/JPY', market: 'fx', demoBase: 150 },
  { symbol: 'XAU/USD', providerSymbol: 'XAU/USD', market: 'cmd', demoBase: 2500 },
  { symbol: 'XAG/USD', providerSymbol: 'XAG/USD', market: 'cmd', demoBase: 30 },
  { symbol: 'WTI/USD', providerSymbol: 'WTI/USD', market: 'cmd', demoBase: 70 },
];
