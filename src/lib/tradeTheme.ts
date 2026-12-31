// Trade surfaces follow the same appearance setting as the other tabs.
export const tradeColors = {
  bg: '#F6F8FC', surface: '#FFFFFF', raised: '#EDF2FA', text: '#102039',
  sub: '#51637C', border: '#D4DDEC', grid: '#E1E8F3', primary: '#1B4BB7',
  onPrimary: '#FFFFFF', accent: '#2459D3', selection: '#EAF1FF', onSelection: '#163E98',
  up: '#137249', down: '#B53042', average: '#97611A', sell: '#E5EBF5', sellText: '#132C50',
  positiveTint: '#EAF1FF', negativeTint: '#FFE9EC', overlay: '#07173255',
};
export const darkTradeColors: typeof tradeColors = {
  bg: '#091427', surface: '#11213A', raised: '#1A3050', text: '#F2F6FF',
  sub: '#B2C2D9', border: '#304563', grid: '#243B58', primary: '#95B9FF',
  onPrimary: '#091427', accent: '#95B9FF', selection: '#1B3767', onSelection: '#D5E4FF',
  up: '#5FDCAC', down: '#FF90A0', average: '#F4BE75', sell: '#223957', sellText: '#F2F6FF',
  positiveTint: '#1B3767', negativeTint: '#422636', overlay: '#02060CB3',
};

export const tradeSpace = { xs: 8, sm: 16, md: 24, lg: 32, xl: 40 } as const;
export const tradeRadii = { pill: 999, card: 24, control: 14 } as const;
export const tradeType = { caption: 11, label: 12, body: 14, title: 22, hero: 56 } as const;
