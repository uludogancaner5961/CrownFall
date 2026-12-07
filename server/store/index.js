const path = require('path');
// MONGODB_URI tanımlıysa MongoDB, yoksa JSON dosyası kullanılır.
module.exports = function createStore({ env = process.env, dir, mongoose, log } = {}) {
  if (env.MONGODB_URI) return require('./mongo-store')({ uri: env.MONGODB_URI, mongoose, jsonFile: path.join(dir, 'db.json'), log: log || console });
  return require('./json-store')({ dir });
};
