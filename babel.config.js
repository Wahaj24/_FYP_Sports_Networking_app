module.exports = function (api) {
  api.cache(true);
  return {
    presets: ['babel-preset-expo'],
    // babel-preset-expo automatically adds `react-native-worklets/plugin`
    // (for react-native-reanimated 4) and inlines EXPO_PUBLIC_* env vars,
    // so no additional plugins are required here.
  };
};
