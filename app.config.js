// BASE_URL yalnız GitHub Pages derlemesinde verilir (ör. /flightcomputersim)
module.exports = ({ config }) =>
  process.env.BASE_URL ? { ...config, experiments: { ...config.experiments, baseUrl: process.env.BASE_URL } } : config;
