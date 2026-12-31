// Trade surfaces follow the same appearance setting as the other tabs.
export const tradeColors = {
  bg: '#F7F5EF',
  surface: '#FFFFFF',
  raised: '#ECEFE6',
  text: '#202622',
  sub: '#62695F',
  border: '#DDE2D7',
  grid: '#E8ECE3',
  primary: '#C8F169',
  onPrimary: '#202622',
  mint: '#D7EEDD',
  lime: '#C8F169',
  up: '#18754D',
  down: '#B33F48',
  average: '#8A641B',
  sell: '#ECEFE6',
  sellText: '#202622',
  positiveTint: '#EAF4D8',
  negativeTint: '#FAE6E2',
  overlay: '#20262233',
  accent: '#18754D', selection: '#EAF4D8', onSelection: '#202622',
};
export const darkTradeColors: typeof tradeColors = {
  ...tradeColors, bg: '#0D1011', surface: '#161A1B', raised: '#1D2224', text: '#F4F3EF',
  sub: '#A3AAA7', border: '#2A3032', grid: '#29332D', primary: '#C8F169', onPrimary: '#0D1011',
  accent: '#6EE7BE', selection: '#1C3026', onSelection: '#F4F3EF', up: '#6EE7BE', down: '#FF9DA5',
  average: '#EFCC88', sell: '#1D2224', sellText: '#F4F3EF', positiveTint: '#1C3026', negativeTint: '#482529',
};

export const tradeSpace = { xs: 8, sm: 16, md: 24, lg: 32, xl: 40 } as const;
export const tradeRadii = { pill: 999, card: 24, control: 14 } as const;
export const tradeType = { caption: 11, label: 12, body: 14, title: 22, hero: 56 } as const;
