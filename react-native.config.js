const { androidAds } = require('./plugins/adConfig.cjs');

module.exports = {
  dependencies: {
    'react-native-google-mobile-ads': {
      platforms: {
        ios: null,
        ...(androidAds(process.env).mode === 'off' ? { android: null } : {}),
      },
    },
  },
};
