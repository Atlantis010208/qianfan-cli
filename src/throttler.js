function randomDelay(min = 1000, max = 3000) {
  const ms = Math.floor(Math.random() * (max - min + 1)) + min;
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function fixedDelay(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

module.exports = {
  randomDelay,
  fixedDelay,
};
