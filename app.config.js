const { withAndroidAds } = require('./plugins/adConfig.cjs');

module.exports = ({ config }) => withAndroidAds(config, process.env);
